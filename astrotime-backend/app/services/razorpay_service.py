"""Razorpay order creation, HMAC signature verification, idempotent webhook processing, and refunds."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional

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
