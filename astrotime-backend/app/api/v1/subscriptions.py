"""Subscription plans and user subscription endpoints (/api/v1/subscriptions)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.responses import ok
from app.core.security import get_current_user
from app.db.postgres import get_db
from app.models.postgres.subscription import Subscription, SubscriptionPlan
from app.models.postgres.user import User
from app.schemas.payment import CreatePaymentOrderRequest, SubscriptionCreateRequest
from app.services.razorpay_service import create_payment_order

router = APIRouter(prefix="/subscriptions", tags=["Subscriptions"])


@router.get("/plans", summary="List active subscription plans")
async def list_plans(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(SubscriptionPlan).where(SubscriptionPlan.is_active.is_(True)))).scalars().all()
    return ok(
        [
            {
                "id": str(p.id),
                "code": p.code,
                "name": p.name,
                "description": p.description,
                "price": float(p.price),
                "currency": p.currency,
                "interval_days": p.interval_days,
                "features": p.features,
            }
            for p in rows
        ]
    )


@router.get("/me", summary="Get current user's subscriptions")
async def my_subscriptions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Subscription).where(Subscription.user_id == current_user.id).order_by(Subscription.created_at.desc())
        )
    ).scalars().all()
    return ok(
        [
            {
                "id": str(s.id),
                "plan_id": str(s.plan_id),
                "status": s.status,
                "current_period_start": s.current_period_start.isoformat() if s.current_period_start else None,
                "current_period_end": s.current_period_end.isoformat() if s.current_period_end else None,
                "cancel_at_period_end": s.cancel_at_period_end,
            }
            for s in rows
        ]
    )


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create a subscription and initiate Razorpay payment order")
async def create_subscription(
    payload: SubscriptionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    plan = (
        await db.execute(
            select(SubscriptionPlan).where(SubscriptionPlan.code == payload.plan_code, SubscriptionPlan.is_active.is_(True))
        )
    ).scalar_one_or_none()
    if plan is None:
        raise AppError("Subscription plan not found.", status.HTTP_404_NOT_FOUND, "PLAN_NOT_FOUND")

    sub = Subscription(user_id=current_user.id, plan_id=plan.id, status="PENDING")
    db.add(sub)
    await db.commit()
    await db.refresh(sub)

    order_info = await create_payment_order(
        user=current_user,
        payload=CreatePaymentOrderRequest(
            amount=plan.price,
            currency=plan.currency,
            purpose="SUBSCRIPTION",
            idempotency_key=f"sub:{payload.idempotency_key}",
            reference_id=str(sub.id),
            items=[{"plan_code": plan.code, "name": plan.name, "price": float(plan.price)}],
        ),
        db=db,
    )
    return ok({"subscription_id": str(sub.id), "status": sub.status, "payment_order": order_info})


@router.post("/{subscription_id}/cancel", summary="Cancel subscription at period end")
async def cancel_subscription(
    subscription_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        sid = uuid.UUID(subscription_id)
    except ValueError as exc:
        raise AppError("Invalid subscription ID.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    sub = (
        await db.execute(select(Subscription).where(Subscription.id == sid, Subscription.user_id == current_user.id))
    ).scalar_one_or_none()
    if sub is None:
        raise AppError("Subscription not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    sub.cancel_at_period_end = True
    await db.commit()
    return ok({"subscription_id": str(sub.id), "cancel_at_period_end": True})
