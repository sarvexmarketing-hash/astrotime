"""Razorpay order creation, HMAC signature verification, idempotent webhook processing, and refunds."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Callable, Optional, TypeVar

import razorpay
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.logging import redact_value
from app.core.security import verify_hmac_sha256
from app.db.redis import enqueue_job
from app.models.postgres.base import PaymentStatus, utcnow
from app.models.postgres.order import Invoice, Order
from app.models.postgres.payment import Payment, PaymentTransaction, PaymentWebhookEvent, Refund
from app.models.postgres.subscription import Subscription, SubscriptionPayment, SubscriptionPlan
from app.models.postgres.user import AuditLog, User
from app.schemas.payment import CreatePaymentOrderRequest, RefundCreateRequest, VerifyPaymentRequest
from app.services.wallet_service import credit_wallet_atomic, debit_wallet_atomic

logger = logging.getLogger(__name__)


def _get_razorpay_client() -> razorpay.Client:
    settings = get_settings()
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        raise AppError(
            "Razorpay gateway credentials are not configured.",
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "RAZORPAY_NOT_CONFIGURED",
        )
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


def _to_paise(amount: Decimal) -> int:
    return int((amount * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def verify_razorpay_payment_signature(order_id: str, payment_id: str, signature: str, secret: str) -> bool:
    """Verify Razorpay checkout HMAC-SHA256 signature for order_id|payment_id."""
    msg = f"{order_id}|{payment_id}".encode("utf-8")
    return verify_hmac_sha256(msg, signature, secret)


async def create_payment_order(
    user: User,
    payload: CreatePaymentOrderRequest,
    db: AsyncSession,
) -> dict[str, Any]:
    """Create an idempotent Order + Payment + Razorpay Order inside an ACID transaction."""
    existing = (
        await db.execute(select(Payment).where(Payment.idempotency_key == payload.idempotency_key))
    ).scalar_one_or_none()
    if existing is not None:
        if existing.user_id != user.id:
            raise AppError("Idempotency key conflict.", status.HTTP_409_CONFLICT, "IDEMPOTENCY_CONFLICT")
        return {
            "payment_id": str(existing.id),
            "order_id": str(existing.order_id) if existing.order_id else None,
            "gateway_order_id": existing.gateway_order_id,
            "amount": float(existing.amount),
            "currency": existing.currency,
            "status": existing.status.value,
            "key_id": get_settings().RAZORPAY_KEY_ID,
        }

    client = _get_razorpay_client()
    amount = payload.amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    order_number = f"AT-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}"

    order = Order(
        user_id=user.id,
        order_number=order_number,
        order_type=payload.purpose,
        subtotal=amount,
        tax_amount=Decimal("0.00"),
        total_amount=amount,
        currency=payload.currency,
        status="PENDING",
        items=payload.items,
        idempotency_key=f"order:{payload.idempotency_key}",
    )
    db.add(order)
    await db.flush()

    try:
        rzp_order = client.order.create(
            {
                "amount": _to_paise(amount),
                "currency": payload.currency,
                "receipt": order_number,
                "notes": {"user_id": str(user.id), "purpose": payload.purpose, "order_id": str(order.id)},
            }
        )
    except Exception as exc:
        await db.rollback()
        logger.error("Razorpay order creation failed: %s", exc)
        raise AppError("Payment gateway order creation failed.", status.HTTP_502_BAD_GATEWAY, "GATEWAY_ERROR") from exc

    payment = Payment(
        user_id=user.id,
        order_id=order.id,
        idempotency_key=payload.idempotency_key,
        gateway="razorpay",
        gateway_order_id=rzp_order["id"],
        amount=amount,
        currency=payload.currency,
        purpose=payload.purpose,
        status=PaymentStatus.CREATED,
        metadata_json={"reference_id": payload.reference_id} if payload.reference_id else {},
    )
    db.add(payment)
    await db.flush()

    db.add(
        PaymentTransaction(
            payment_id=payment.id,
            event_type="ORDER_CREATED",
            gateway_transaction_id=rzp_order["id"],
            amount=amount,
            currency=payload.currency,
            status="CREATED",
            raw_payload_redacted=redact_value(rzp_order),
        )
    )
    await db.commit()

    return {
        "payment_id": str(payment.id),
        "order_id": str(order.id),
        "order_number": order.order_number,
        "gateway_order_id": payment.gateway_order_id,
        "amount": float(amount),
        "amount_paise": _to_paise(amount),
        "currency": payload.currency,
        "status": payment.status.value,
        "key_id": get_settings().RAZORPAY_KEY_ID,
    }


async def _settle_captured_payment(
    payment: Payment,
    gateway_payment_id: str,
    event_source: str,
    raw_payload: dict[str, Any],
    db: AsyncSession,
) -> dict[str, Any]:
    """Idempotently mark payment CAPTURED, issue invoice, and credit wallet / activate subscription."""
    locked_payment = (
        await db.execute(select(Payment).where(Payment.id == payment.id).with_for_update())
    ).scalar_one()

    if locked_payment.status == PaymentStatus.CAPTURED:
        await db.commit()
        return {"already_processed": True, "payment_id": str(locked_payment.id), "status": locked_payment.status.value}

    if locked_payment.status in (PaymentStatus.REFUNDED, PaymentStatus.FAILED):
        raise AppError("Payment cannot be captured in its current state.", status.HTTP_409_CONFLICT, "INVALID_STATE")

    locked_payment.gateway_payment_id = gateway_payment_id
    locked_payment.status = PaymentStatus.CAPTURED

    db.add(
        PaymentTransaction(
            payment_id=locked_payment.id,
            event_type=event_source,
            gateway_transaction_id=gateway_payment_id,
            amount=locked_payment.amount,
            currency=locked_payment.currency,
            status="CAPTURED",
            raw_payload_redacted=redact_value(raw_payload),
        )
    )

    if locked_payment.order_id:
        order = (
            await db.execute(select(Order).where(Order.id == locked_payment.order_id).with_for_update())
        ).scalar_one_or_none()
        if order:
            order.status = "PAID"
            existing_inv = (
                await db.execute(select(Invoice).where(Invoice.order_id == order.id))
            ).scalar_one_or_none()
            if existing_inv is None:
                db.add(
                    Invoice(
                        order_id=order.id,
                        payment_id=locked_payment.id,
                        user_id=locked_payment.user_id,
                        invoice_number=f"INV-{order.order_number}",
                        subtotal=order.subtotal,
                        tax_amount=order.tax_amount,
                        total_amount=order.total_amount,
                        currency=order.currency,
                    )
                )

    wallet_balance = None
    if locked_payment.purpose == "WALLET_RECHARGE":
        wallet, _, _ = await credit_wallet_atomic(
            db,
            user_id=locked_payment.user_id,
            amount=Decimal(locked_payment.amount),
            purpose="WALLET_RECHARGE",
            idempotency_key=f"wallet_credit:payment:{locked_payment.id}",
            reference_type="payment",
            reference_id=str(locked_payment.id),
            description=f"Razorpay wallet recharge ({gateway_payment_id})",
        )
        wallet_balance = float(wallet.balance)
    elif locked_payment.purpose == "SUBSCRIPTION":
        sub_id = (locked_payment.metadata_json or {}).get("reference_id")
        if sub_id:
            try:
                sub_uuid = uuid.UUID(str(sub_id))
                sub = (
                    await db.execute(select(Subscription).where(Subscription.id == sub_uuid).with_for_update())
                ).scalar_one_or_none()
                if sub:
                    plan = (
                        await db.execute(select(SubscriptionPlan).where(SubscriptionPlan.id == sub.plan_id))
                    ).scalar_one()
                    now = utcnow()
                    end = now + timedelta(days=plan.interval_days)
                    sub.status = "ACTIVE"
                    sub.current_period_start = now
                    sub.current_period_end = end
                    db.add(
                        SubscriptionPayment(
                            subscription_id=sub.id,
                            payment_id=locked_payment.id,
                            user_id=locked_payment.user_id,
                            amount=locked_payment.amount,
                            currency=locked_payment.currency,
                            billing_period_start=now,
                            billing_period_end=end,
                            status="CAPTURED",
                        )
                    )
            except ValueError:
                pass

    await db.commit()

    await enqueue_job(
        "notifications",
        {
            "user_id": str(locked_payment.user_id),
            "title": "Payment Confirmed",
            "body": f"Payment of {locked_payment.currency} {locked_payment.amount} succeeded.",
            "category": "wallet_recharge" if locked_payment.purpose == "WALLET_RECHARGE" else "payment_confirmation",
            "data": {"payment_id": str(locked_payment.id), "purpose": locked_payment.purpose},
        },
    )

    return {
        "already_processed": False,
        "payment_id": str(locked_payment.id),
        "status": locked_payment.status.value,
        "wallet_balance": wallet_balance,
    }


async def verify_checkout_payment(user: User, payload: VerifyPaymentRequest, db: AsyncSession) -> dict[str, Any]:
    """Verify Razorpay client callback signature AND confirm payment status directly with Razorpay API."""
    settings = get_settings()
    if not settings.RAZORPAY_KEY_SECRET:
        raise AppError("Razorpay secret not configured.", status.HTTP_503_SERVICE_UNAVAILABLE, "RAZORPAY_NOT_CONFIGURED")

    if not verify_razorpay_payment_signature(
        payload.razorpay_order_id,
        payload.razorpay_payment_id,
        payload.razorpay_signature,
        settings.RAZORPAY_KEY_SECRET,
    ):
        raise AppError("Invalid payment signature.", status.HTTP_400_BAD_REQUEST, "INVALID_SIGNATURE")

    payment = (
        await db.execute(
            select(Payment).where(
                Payment.gateway_order_id == payload.razorpay_order_id,
                Payment.user_id == user.id,
            )
        )
    ).scalar_one_or_none()
    if payment is None:
        raise AppError("Payment order not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    # Never mark successful on frontend response alone: verify captured/authorized state with Razorpay API
    client = _get_razorpay_client()
    try:
        gw_payment = client.payment.fetch(payload.razorpay_payment_id)
    except Exception as exc:
        raise AppError("Unable to verify payment with Razorpay.", status.HTTP_502_BAD_GATEWAY, "GATEWAY_ERROR") from exc

    if gw_payment.get("order_id") != payload.razorpay_order_id:
        raise AppError("Payment order mismatch.", status.HTTP_400_BAD_REQUEST, "ORDER_MISMATCH")
    if gw_payment.get("status") not in ("captured", "authorized"):
        raise AppError("Payment is not captured at gateway.", status.HTTP_402_PAYMENT_REQUIRED, "PAYMENT_NOT_CAPTURED")
    if int(gw_payment.get("amount", 0)) != _to_paise(Decimal(payment.amount)):
        raise AppError("Payment amount mismatch.", status.HTTP_400_BAD_REQUEST, "AMOUNT_MISMATCH")

    return await _settle_captured_payment(
        payment=payment,
        gateway_payment_id=payload.razorpay_payment_id,
        event_source="CHECKOUT_VERIFIED",
        raw_payload=gw_payment,
        db=db,
    )


async def process_razorpay_webhook(
    raw_body: bytes,
    signature: str,
    event_id: Optional[str],
    db: AsyncSession,
) -> dict[str, Any]:
    """Verify Razorpay webhook HMAC signature and process payment/refund events idempotently."""
    settings = get_settings()
    if not settings.RAZORPAY_WEBHOOK_SECRET:
        raise AppError(
            "Razorpay webhook secret not configured.",
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "WEBHOOK_NOT_CONFIGURED",
        )

    if not verify_hmac_sha256(raw_body, signature, settings.RAZORPAY_WEBHOOK_SECRET):
        raise AppError("Invalid webhook signature.", status.HTTP_400_BAD_REQUEST, "INVALID_WEBHOOK_SIGNATURE")

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception as exc:
        raise AppError("Malformed webhook JSON.", status.HTTP_400_BAD_REQUEST, "INVALID_JSON") from exc

    payload_hash = hashlib.sha256(raw_body).hexdigest()
    derived_event_id = event_id or payload.get("id") or payload_hash
    event_type = str(payload.get("event") or "unknown")

    existing_evt = (
        await db.execute(select(PaymentWebhookEvent).where(PaymentWebhookEvent.event_id == derived_event_id))
    ).scalar_one_or_none()
    if existing_evt is not None:
        return {"status": "duplicate_ignored", "event_id": derived_event_id}

    webhook_row = PaymentWebhookEvent(
        provider="razorpay",
        event_id=derived_event_id,
        event_type=event_type,
        signature_verified=True,
        payload_hash=payload_hash,
        raw_payload_redacted=redact_value(payload),
        processing_status="RECEIVED",
    )
    db.add(webhook_row)
    await db.flush()

    try:
        entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        gateway_order_id = entity.get("order_id")
        gateway_payment_id = entity.get("id")

        if event_type in ("payment.captured", "order.paid") and gateway_order_id and gateway_payment_id:
            payment = (
                await db.execute(select(Payment).where(Payment.gateway_order_id == gateway_order_id))
            ).scalar_one_or_none()
            if payment is not None:
                webhook_row.processing_status = "PROCESSED"
                webhook_row.processed_at = utcnow()
                await _settle_captured_payment(
                    payment=payment,
                    gateway_payment_id=gateway_payment_id,
                    event_source=f"WEBHOOK:{event_type}",
                    raw_payload=payload,
                    db=db,
                )
                return {"status": "processed", "event_id": derived_event_id}

        if event_type == "payment.failed" and gateway_order_id:
            payment = (
                await db.execute(select(Payment).where(Payment.gateway_order_id == gateway_order_id).with_for_update())
            ).scalar_one_or_none()
            if payment is not None and payment.status == PaymentStatus.CREATED:
                payment.status = PaymentStatus.FAILED
                db.add(
                    PaymentTransaction(
                        payment_id=payment.id,
                        event_type="WEBHOOK:payment.failed",
                        gateway_transaction_id=gateway_payment_id,
                        amount=payment.amount,
                        currency=payment.currency,
                        status="FAILED",
                        raw_payload_redacted=redact_value(payload),
                    )
                )

        webhook_row.processing_status = "PROCESSED"
        webhook_row.processed_at = utcnow()
        await db.commit()
        return {"status": "processed", "event_id": derived_event_id}
    except Exception as exc:
        await db.rollback()
        logger.error("Webhook processing error for %s: %s", derived_event_id, exc)
        raise


async def process_refund(
    actor: User,
    payload: RefundCreateRequest,
    db: AsyncSession,
) -> dict[str, Any]:
    """Process an idempotent refund via Razorpay and reconcile PostgreSQL payment/wallet state."""
    existing = (
        await db.execute(select(Refund).where(Refund.idempotency_key == payload.idempotency_key))
    ).scalar_one_or_none()
    if existing is not None:
        return {
            "refund_id": str(existing.id),
            "payment_id": str(existing.payment_id),
            "amount": float(existing.amount),
            "status": existing.status,
        }

    try:
        payment_uuid = uuid.UUID(payload.payment_id)
    except ValueError as exc:
        raise AppError("Invalid payment_id.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    payment = (
        await db.execute(select(Payment).where(Payment.id == payment_uuid).with_for_update())
    ).scalar_one_or_none()
    if payment is None:
        raise AppError("Payment not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    if payment.status not in (PaymentStatus.CAPTURED, PaymentStatus.PARTIALLY_REFUNDED):
        raise AppError("Only captured payments can be refunded.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYMENT_STATUS")
    if not payment.gateway_payment_id:
        raise AppError("Payment missing gateway_payment_id.", status.HTTP_400_BAD_REQUEST, "MISSING_GATEWAY_ID")

    refund_amount = (payload.amount or Decimal(payment.amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if refund_amount > Decimal(payment.amount):
        raise AppError("Refund amount exceeds payment amount.", status.HTTP_400_BAD_REQUEST, "REFUND_EXCEEDS_PAYMENT")

    # If refunding a wallet recharge, verify sufficient unspent balance before calling gateway
    if payment.purpose == "WALLET_RECHARGE":
        await debit_wallet_atomic(
            db,
            user_id=payment.user_id,
            amount=refund_amount,
            purpose="WALLET_RECHARGE_REFUND",
            idempotency_key=f"wallet_debit:refund:{payload.idempotency_key}",
            reference_type="payment",
            reference_id=str(payment.id),
            description=f"Refund reversal: {payload.reason}",
        )

    client = _get_razorpay_client()
    try:
        gw_refund = client.payment.refund(
            payment.gateway_payment_id,
            {"amount": _to_paise(refund_amount), "notes": {"reason": payload.reason, "payment_id": str(payment.id)}},
        )
    except Exception as exc:
        await db.rollback()
        raise AppError("Razorpay refund request failed.", status.HTTP_502_BAD_GATEWAY, "GATEWAY_ERROR") from exc

    refund = Refund(
        payment_id=payment.id,
        user_id=payment.user_id,
        gateway_refund_id=gw_refund.get("id"),
        amount=refund_amount,
        currency=payment.currency,
        reason=payload.reason,
        status="PROCESSED",
        idempotency_key=payload.idempotency_key,
        processed_by=actor.id,
    )
    db.add(refund)
    payment.status = (
        PaymentStatus.REFUNDED if refund_amount == Decimal(payment.amount) else PaymentStatus.PARTIALLY_REFUNDED
    )
    db.add(
        PaymentTransaction(
            payment_id=payment.id,
            event_type="REFUND_PROCESSED",
            gateway_transaction_id=gw_refund.get("id"),
            amount=refund_amount,
            currency=payment.currency,
            status="REFUNDED",
            raw_payload_redacted=redact_value(gw_refund),
        )
    )
    db.add(
        AuditLog(
            actor_id=actor.id,
            actor_role=actor.role.value,
            action="REFUND_PROCESSED",
            resource_type="refund",
            resource_id=str(refund.id),
            details={"payment_id": str(payment.id), "amount": str(refund_amount), "reason": payload.reason},
        )
    )
    await db.commit()
    await db.refresh(refund)

    await enqueue_job(
        "notifications",
        {
            "user_id": str(payment.user_id),
            "title": "Refund Processed",
            "body": f"Refund of {payment.currency} {refund_amount} has been initiated.",
            "category": "refund",
            "data": {"refund_id": str(refund.id), "payment_id": str(payment.id)},
        },
    )

    return {
        "refund_id": str(refund.id),
        "gateway_refund_id": refund.gateway_refund_id,
        "payment_id": str(payment.id),
        "amount": float(refund.amount),
        "status": refund.status,
    }


# ---------------------------------------------------------------------------
# Razorpay Standard Web Checkout (/api/create-order, /api/verify-payment, /api/order-status)
# ---------------------------------------------------------------------------

_T = TypeVar("_T")
_ISO_CURRENCY_RE = re.compile(r"^[A-Z]{3}$")

# Authoritative server-side catalog pricing (in INR rupees; converted to paise server-side)
SERVER_ITEM_CATALOG: dict[str, dict[str, Any]] = {
    "10000000-0000-0000-0000-000000000001": {"name": "Maha Ganapati Pooja", "price_inr": Decimal("1500.00"), "purpose": "ORDER"},
    "10000000-0000-0000-0000-000000000002": {"name": "Navagraha Shanti Havan", "price_inr": Decimal("3100.00"), "purpose": "ORDER"},
    "10000000-0000-0000-0000-000000000003": {"name": "Rudrabhishek Pooja", "price_inr": Decimal("2500.00"), "purpose": "ORDER"},
    "10000000-0000-0000-0000-000000000004": {"name": "Lakshmi Kuber Wealth Pooja", "price_inr": Decimal("2100.00"), "purpose": "ORDER"},
    "30000000-0000-0000-0000-000000000001": {"name": "Natural Yellow Sapphire (Pukhraj) - Lab Certified", "price_inr": Decimal("4500.00"), "purpose": "ORDER"},
    "30000000-0000-0000-0000-000000000002": {"name": "Royal Blue Sapphire (Neelam) - Certified Natural", "price_inr": Decimal("5999.00"), "purpose": "ORDER"},
    "30000000-0000-0000-0000-000000000003": {"name": "Natural Burmese Ruby (Manikya) - Astrologer Certified", "price_inr": Decimal("3999.00"), "purpose": "ORDER"},
    "30000000-0000-0000-0000-000000000004": {"name": "Natural Zambian Emerald (Panna) - Certified Grade", "price_inr": Decimal("3499.00"), "purpose": "ORDER"},
    "30000000-0000-0000-0000-000000000010": {"name": "Raw Pyrite Golden Wealth Cluster - Money Magnet", "price_inr": Decimal("999.00"), "purpose": "ORDER"},
    "30000000-0000-0000-0000-000000000013": {"name": "5-Mukhi Authentic Rudraksha Japa Mala (108+1 Beads)", "price_inr": Decimal("599.00"), "purpose": "ORDER"},
    "30000000-0000-0000-0000-000000000015": {"name": "Shree Sampoorna Maha Laxmi Yantra - Gold Plated", "price_inr": Decimal("1199.00"), "purpose": "ORDER"},
}


def _require_checkout_client() -> tuple[razorpay.Client, str, str]:
    """Fail fast with HTTP 500 if Razorpay environment variables are missing or empty."""
    settings = get_settings()
    key_id = (settings.RAZORPAY_KEY_ID or "").strip()
    key_secret = (settings.RAZORPAY_KEY_SECRET or "").strip()
    missing = [name for name, val in (("RAZORPAY_KEY_ID", key_id), ("RAZORPAY_KEY_SECRET", key_secret)) if not val]
    if missing:
        logger.error("Razorpay configuration missing environment variable(s): %s", ", ".join(missing))
        raise AppError("payment provider misconfigured", status.HTTP_500_INTERNAL_SERVER_ERROR, "PAYMENT_PROVIDER_MISCONFIGURED")
    return razorpay.Client(auth=(key_id, key_secret)), key_id, key_secret


def _call_razorpay_with_retry(fn: Callable[[], _T]) -> _T:
    """Execute a synchronous Razorpay SDK call with proper 400/401 mapping and bounded 5xx/timeout retry."""
    rzp_errors = getattr(razorpay, "errors", None)
    bad_request_cls = getattr(rzp_errors, "BadRequestError", None)
    server_err_cls = getattr(rzp_errors, "ServerError", None)
    gateway_err_cls = getattr(rzp_errors, "GatewayError", None)

    backoffs = (0.25, 0.6)
    last_exc: Optional[Exception] = None
    for attempt in range(len(backoffs) + 1):
        try:
            return fn()
        except Exception as exc:
            last_exc = exc
            msg = str(exc)
            lower_msg = msg.lower()
            status_code = getattr(exc, "status_code", None) or getattr(getattr(exc, "response", None), "status_code", None)

            if status_code == 401 or "401" in lower_msg or "authentication failed" in lower_msg or "unauthorized" in lower_msg:
                logger.error("Razorpay returned 401 Unauthorized: check RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET configuration")
                raise AppError("payment provider misconfigured", status.HTTP_500_INTERNAL_SERVER_ERROR, "PAYMENT_PROVIDER_MISCONFIGURED") from exc

            if (bad_request_cls and isinstance(exc, bad_request_cls)) or status_code == 400:
                logger.warning("Razorpay BadRequestError: %s", redact_value(msg))
                raise AppError(msg or "Invalid payment order parameters.", status.HTTP_400_BAD_REQUEST, "BAD_REQUEST_ERROR") from exc

            is_transient = (
                (server_err_cls and isinstance(exc, server_err_cls))
                or (gateway_err_cls and isinstance(exc, gateway_err_cls))
                or (status_code is not None and int(status_code) >= 500)
                or "timeout" in lower_msg
                or "timed out" in lower_msg
                or "connection" in lower_msg
            )
            if is_transient and attempt < len(backoffs):
                time.sleep(backoffs[attempt])
                continue
            if is_transient:
                logger.error("Razorpay transient/5xx failure after retries: %s", redact_value(msg))
                raise AppError("Payment gateway temporarily unavailable. Please retry.", status.HTTP_503_SERVICE_UNAVAILABLE, "GATEWAY_UNAVAILABLE") from exc

            logger.error("Razorpay integration error: %s", redact_value(msg))
            raise AppError("Payment gateway request failed.", status.HTTP_502_BAD_GATEWAY, "GATEWAY_ERROR") from exc

    raise AppError("Payment gateway temporarily unavailable.", status.HTTP_503_SERVICE_UNAVAILABLE, "GATEWAY_UNAVAILABLE") from last_exc


def _compute_server_amount_paise(
    payload: dict[str, Any],
    existing_order: Optional[Order] = None,
) -> tuple[int, Decimal, str, list[dict[str, Any]]]:
    """Resolve authoritative amount (integer subunits >= 100) strictly server-side."""
    if existing_order is not None:
        total_rupees = Decimal(existing_order.total_amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        paise = _to_paise(total_rupees)
        if paise < 100:
            raise AppError("Order amount must be at least 100 subunits.", status.HTTP_400_BAD_REQUEST, "INVALID_AMOUNT")
        return paise, total_rupees, existing_order.order_type, list(existing_order.items or [])

    purpose = str(payload.get("purpose") or "ORDER").strip().upper()
    if purpose not in ("WALLET_RECHARGE", "ORDER", "CONSULTATION", "SUBSCRIPTION"):
        raise AppError("Invalid order purpose.", status.HTTP_400_BAD_REQUEST, "INVALID_PURPOSE")

    product_id = str(payload.get("product_id") or payload.get("service_id") or "").strip()
    if product_id:
        catalog_item = SERVER_ITEM_CATALOG.get(product_id)
        if catalog_item is None:
            raise AppError("Unknown catalog item.", status.HTTP_400_BAD_REQUEST, "INVALID_ITEM")
        try:
            quantity = int(payload.get("quantity") if payload.get("quantity") is not None else 1)
        except (TypeError, ValueError) as exc:
            raise AppError("Quantity must be a positive integer.", status.HTTP_400_BAD_REQUEST, "INVALID_QUANTITY") from exc
        if quantity < 1 or quantity > 50:
            raise AppError("Quantity must be between 1 and 50.", status.HTTP_400_BAD_REQUEST, "INVALID_QUANTITY")
        total_rupees = (catalog_item["price_inr"] * Decimal(quantity)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        paise = _to_paise(total_rupees)
        return paise, total_rupees, catalog_item["purpose"], [{"product_id": product_id, "name": catalog_item["name"], "quantity": quantity, "unit_price": float(catalog_item["price_inr"])}]

    if purpose == "WALLET_RECHARGE":
        raw_pack = payload.get("pack_amount") if payload.get("pack_amount") is not None else payload.get("amount")
        try:
            pack_rupees = Decimal(str(raw_pack)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except Exception as exc:
            raise AppError("Wallet recharge pack amount must be a valid number.", status.HTTP_400_BAD_REQUEST, "INVALID_AMOUNT") from exc
        paise = _to_paise(pack_rupees)
        if paise < 100 or pack_rupees > Decimal("500000.00"):
            raise AppError("Recharge amount must be at least 100 paise (₹1.00) and at most ₹5,00,000.", status.HTTP_400_BAD_REQUEST, "INVALID_AMOUNT")
        return paise, pack_rupees, "WALLET_RECHARGE", [{"type": "wallet_credit", "amount": float(pack_rupees)}]

    raise AppError("Provide an existing order_id, catalog product_id, or WALLET_RECHARGE pack.", status.HTTP_400_BAD_REQUEST, "MISSING_ORDER_SOURCE")


async def create_standard_checkout_order(
    user: User,
    payload: dict[str, Any],
    db: AsyncSession,
) -> dict[str, Any]:
    """Create a Razorpay Standard Web Checkout order via Orders API with server-side amount calculation."""
    client, key_id, _key_secret = _require_checkout_client()

    currency = str(payload.get("currency") or "INR").strip().upper()
    if not _ISO_CURRENCY_RE.match(currency):
        raise AppError("currency must be a valid 3-letter ISO 4217 code (e.g. INR).", status.HTTP_400_BAD_REQUEST, "INVALID_CURRENCY")

    existing_order: Optional[Order] = None
    raw_order_id = str(payload.get("order_id") or payload.get("internal_order_id") or "").strip()
    if raw_order_id:
        try:
            order_uuid = uuid.UUID(raw_order_id)
        except ValueError as exc:
            raise AppError("Invalid order_id format.", status.HTTP_400_BAD_REQUEST, "INVALID_ORDER_ID") from exc
        existing_order = (await db.execute(select(Order).where(Order.id == order_uuid))).scalar_one_or_none()
        if existing_order is None or existing_order.user_id != user.id:
            raise AppError("Order not found.", status.HTTP_404_NOT_FOUND, "ORDER_NOT_FOUND")
        if existing_order.status == "PAID":
            raise AppError("Order is already paid.", status.HTTP_409_CONFLICT, "ORDER_ALREADY_PAID")

    amount_paise, amount_rupees, purpose, items = _compute_server_amount_paise(payload, existing_order=existing_order)

    if existing_order is None:
        receipt = f"AT-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}"[:40]
        order = Order(
            user_id=user.id,
            order_number=receipt,
            order_type=purpose,
            subtotal=amount_rupees,
            tax_amount=Decimal("0.00"),
            total_amount=amount_rupees,
            currency=currency,
            status="PENDING",
            items=items,
            idempotency_key=f"chk:{user.id}:{uuid.uuid4().hex}",
        )
        db.add(order)
        await db.flush()
    else:
        order = existing_order
        receipt = (order.order_number or f"AT-{str(order.id).replace('-', '')[:12].upper()}")[:40]

    rzp_notes = {
        "order_id": str(order.id),
        "user_id": str(user.id),
        "purpose": purpose,
    }
    rzp_order = _call_razorpay_with_retry(
        lambda: client.order.create(
            {
                "amount": amount_paise,
                "currency": currency,
                "receipt": receipt,
                "notes": rzp_notes,
            }
        )
    )
    if not isinstance(rzp_order, dict) or not rzp_order.get("id"):
        logger.error("Razorpay order creation contract mismatch: missing id in gateway response")
        raise AppError("Payment gateway returned malformed order response.", status.HTTP_502_BAD_GATEWAY, "GATEWAY_CONTRACT_MISMATCH")

    payment = Payment(
        user_id=user.id,
        order_id=order.id,
        idempotency_key=f"pay:{order.id}:{uuid.uuid4().hex[:12]}",
        gateway="razorpay",
        gateway_order_id=str(rzp_order["id"]),
        amount=amount_rupees,
        currency=currency,
        purpose=purpose,
        status=PaymentStatus.CREATED,
        metadata_json={"receipt": receipt, "notes": rzp_notes},
    )
    db.add(payment)
    await db.flush()

    db.add(
        PaymentTransaction(
            payment_id=payment.id,
            event_type="ORDER_CREATED",
            gateway_transaction_id=str(rzp_order["id"]),
            amount=amount_rupees,
            currency=currency,
            status="CREATED",
            raw_payload_redacted=redact_value(rzp_order),
        )
    )
    await db.commit()

    return {
        "order_id": str(rzp_order["id"]),
        "amount": amount_paise,
        "currency": currency,
        "key_id": key_id,
        "internal_order_id": str(order.id),
        "receipt": receipt,
    }


async def verify_standard_checkout_payment(
    payload: dict[str, Any],
    db: AsyncSession,
) -> dict[str, Any]:
    """Verify Razorpay Standard Web Checkout signature in constant time before any idempotency check."""
    _client, _key_id, key_secret = _require_checkout_client()

    razorpay_order_id = str(payload.get("razorpay_order_id") or "").strip()
    razorpay_payment_id = str(payload.get("razorpay_payment_id") or "").strip()
    razorpay_signature = str(payload.get("razorpay_signature") or "").strip()

    if not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
        raise AppError(
            "razorpay_order_id, razorpay_payment_id, and razorpay_signature are all required.",
            status.HTTP_400_BAD_REQUEST,
            "MISSING_SIGNATURE_FIELDS",
        )

    # CRITICAL: Verify HMAC-SHA256 signature BEFORE any already-paid short-circuit
    if not verify_razorpay_payment_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature, key_secret):
        raise AppError("Invalid payment signature.", status.HTTP_400_BAD_REQUEST, "INVALID_SIGNATURE")

    payment = (
        await db.execute(select(Payment).where(Payment.gateway_order_id == razorpay_order_id))
    ).scalar_one_or_none()
    if payment is None:
        raise AppError("Payment order not found.", status.HTTP_404_NOT_FOUND, "ORDER_NOT_FOUND")

    settlement = await _settle_captured_payment(
        payment=payment,
        gateway_payment_id=razorpay_payment_id,
        event_source="STANDARD_CHECKOUT_VERIFIED",
        raw_payload={"razorpay_order_id": razorpay_order_id, "razorpay_payment_id": razorpay_payment_id},
        db=db,
    )
    return {
        "verified": True,
        "order_id": razorpay_order_id,
        "payment_id": razorpay_payment_id,
        "internal_order_id": str(payment.order_id) if payment.order_id else None,
        "already_paid": bool(settlement.get("already_processed")),
        "status": "PAID",
        "wallet_balance": settlement.get("wallet_balance"),
    }


async def get_razorpay_order_status(order_id: str, db: AsyncSession) -> dict[str, Any]:
    """Fallback route to inspect gateway payments for a Razorpay Order ID."""
    clean_order_id = (order_id or "").strip()
    if not clean_order_id:
        raise AppError("order_id is required.", status.HTTP_400_BAD_REQUEST, "INVALID_ORDER_ID")

    client, _key_id, _key_secret = _require_checkout_client()
    gw_resp = _call_razorpay_with_retry(lambda: client.order.payments(clean_order_id))

    items = gw_resp.get("items", []) if isinstance(gw_resp, dict) else []
    payment = (
        await db.execute(select(Payment).where(Payment.gateway_order_id == clean_order_id))
    ).scalar_one_or_none()

    return {
        "order_id": clean_order_id,
        "internal_order_id": str(payment.order_id) if payment and payment.order_id else None,
        "internal_status": payment.status.value if payment else None,
        "count": len(items),
        "payments": [
            {
                "id": item.get("id"),
                "status": item.get("status"),
                "amount": item.get("amount"),
                "currency": item.get("currency"),
                "method": item.get("method"),
                "created_at": item.get("created_at"),
            }
            for item in items
            if isinstance(item, dict)
        ],
    }
