"""Razorpay payment, webhook, invoice, and refund endpoints (/api/v1/payments)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Header, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.responses import ok
from app.core.security import get_current_user, require_roles
from app.db.postgres import get_db
from app.models.postgres.base import UserRole
from app.models.postgres.order import Invoice
from app.models.postgres.payment import Payment
from app.models.postgres.user import User
from app.schemas.payment import CreatePaymentOrderRequest, RefundCreateRequest, VerifyPaymentRequest
from app.services.razorpay_service import (
    create_payment_order,
    process_razorpay_webhook,
    process_refund,
    verify_checkout_payment,
)

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.post("/orders", status_code=status.HTTP_201_CREATED, summary="Create an idempotent Razorpay payment order")
async def create_order(
    payload: CreatePaymentOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    data = await create_payment_order(current_user, payload, db)
    return ok(data)


@router.post("/verify", summary="Verify Razorpay payment signature and confirm capture with gateway")
async def verify_payment(
    payload: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    data = await verify_checkout_payment(current_user, payload, db)
    return ok(data)


@router.post("/webhook/razorpay", summary="Handle signed Razorpay webhook callbacks idempotently")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str = Header(default="", alias="X-Razorpay-Signature"),
    x_razorpay_event_id: str | None = Header(default=None, alias="X-Razorpay-Event-Id"),
    db: AsyncSession = Depends(get_db),
):
    if not x_razorpay_signature:
        raise AppError("Missing X-Razorpay-Signature header.", status.HTTP_400_BAD_REQUEST, "MISSING_SIGNATURE")
    raw_body = await request.body()
    data = await process_razorpay_webhook(raw_body, x_razorpay_signature, x_razorpay_event_id, db)
    return ok(data)


@router.get("/history", summary="List authenticated user's payments")
async def list_my_payments(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    offset = (page - 1) * limit
    total = (await db.execute(select(func.count(Payment.id)).where(Payment.user_id == current_user.id))).scalar_one()
    rows = (
        await db.execute(
            select(Payment)
            .where(Payment.user_id == current_user.id)
            .order_by(Payment.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ).scalars().all()
    items = [
        {
            "id": str(r.id),
            "order_id": str(r.order_id) if r.order_id else None,
            "gateway": r.gateway,
            "gateway_order_id": r.gateway_order_id,
            "gateway_payment_id": r.gateway_payment_id,
            "amount": float(r.amount),
            "currency": r.currency,
            "purpose": r.purpose,
            "status": r.status.value,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
    return ok(items, meta={"page": page, "limit": limit, "total": int(total)})


@router.get("/invoices", summary="List authenticated user's invoices")
async def list_my_invoices(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(Invoice).where(Invoice.user_id == current_user.id).order_by(Invoice.issued_at.desc()))
    ).scalars().all()
    return ok(
        [
            {
                "id": str(r.id),
                "invoice_number": r.invoice_number,
                "order_id": str(r.order_id),
                "subtotal": float(r.subtotal),
                "tax_amount": float(r.tax_amount),
                "total_amount": float(r.total_amount),
                "currency": r.currency,
                "status": r.status,
                "issued_at": r.issued_at.isoformat(),
            }
            for r in rows
        ]
    )


@router.post("/refunds", summary="Process a refund (Admin / Super Admin only)")
async def create_refund(
    payload: RefundCreateRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    data = await process_refund(current_user, payload, db)
    return ok(data)
