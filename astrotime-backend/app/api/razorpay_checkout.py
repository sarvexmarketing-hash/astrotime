"""Razorpay Standard Web Checkout API routes (/api/create-order, /api/verify-payment, /api/order-status/:order_id)."""

from __future__ import annotations

import uuid
from typing import Any, Optional

from fastapi import APIRouter, Depends, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.security import authenticate_bearer_token
from app.db.postgres import get_db
from app.models.postgres.base import UserRole, UserStatus
from app.models.postgres.user import User
from app.services.razorpay_service import (
    create_standard_checkout_order,
    get_razorpay_order_status,
    verify_standard_checkout_payment,
)

router = APIRouter(prefix="/api", tags=["Razorpay Web Checkout"])


async def _resolve_checkout_user(request: Request, payload: dict[str, Any], db: AsyncSession) -> User:
    auth_header = (request.headers.get("authorization") or "").strip()
    if auth_header.lower().startswith("bearer "):
        token_val = auth_header.split(" ", 1)[1].strip()
        if token_val and not token_val.startswith("demo_"):
            user, _claims = await authenticate_bearer_token(token_val, db)
            return user

    # Store checkout fallback: bind to a customer record when buyer email/phone is supplied
    email = str(payload.get("customer_email") or payload.get("email") or "").strip().lower() or None
    phone = str(payload.get("customer_phone") or payload.get("phone") or "").strip() or None
    full_name = str(payload.get("customer_name") or payload.get("name") or "Astrotime Seeker").strip()

    if email:
        existing = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
        if existing is not None:
            return existing
    if phone:
        existing = (await db.execute(select(User).where(User.phone == phone))).scalar_one_or_none()
        if existing is not None:
            return existing

    guest_user = User(
        firebase_uid=f"checkout:{uuid.uuid4()}",
        email=email,
        phone=phone,
        full_name=full_name,
        role=UserRole.CUSTOMER,
        status=UserStatus.ACTIVE,
        is_verified=False,
    )
    db.add(guest_user)
    await db.flush()
    return guest_user


@router.post("/create-order")
async def api_create_order(request: Request, db: AsyncSession = Depends(get_db)):
    try:
        body = await request.json()
    except Exception as exc:
        raise AppError("Invalid JSON request body.", status.HTTP_400_BAD_REQUEST, "INVALID_JSON") from exc
    if not isinstance(body, dict):
        raise AppError("Request body must be a JSON object.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")

    user = await _resolve_checkout_user(request, body, db)
    data = await create_standard_checkout_order(user=user, payload=body, db=db)
    return data


@router.post("/verify-payment")
async def api_verify_payment(request: Request, db: AsyncSession = Depends(get_db)):
    try:
        body = await request.json()
    except Exception as exc:
        raise AppError("Invalid JSON request body.", status.HTTP_400_BAD_REQUEST, "INVALID_JSON") from exc
    if not isinstance(body, dict):
        raise AppError("Request body must be a JSON object.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")

    data = await verify_standard_checkout_payment(payload=body, db=db)
    return data


@router.get("/order-status/{order_id}")
async def api_order_status(order_id: str, db: AsyncSession = Depends(get_db)):
    return await get_razorpay_order_status(order_id=order_id, db=db)
