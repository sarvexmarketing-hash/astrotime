"""Pydantic v2 schemas for Wallet, Payments, Subscriptions, and Consultation Bookings."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class CreatePaymentOrderRequest(BaseModel):
    amount: Decimal = Field(..., gt=Decimal("0"), le=Decimal("500000"))
    currency: str = Field(default="INR", pattern="^[A-Z]{3}$")
    purpose: Literal["WALLET_RECHARGE", "CONSULTATION", "SUBSCRIPTION", "ORDER"]
    idempotency_key: str = Field(..., min_length=8, max_length=128)
    reference_id: Optional[str] = Field(default=None, max_length=128)
    items: list[dict[str, Any]] = Field(default_factory=list)


class VerifyPaymentRequest(BaseModel):
    razorpay_order_id: str = Field(..., min_length=5, max_length=128)
    razorpay_payment_id: str = Field(..., min_length=5, max_length=128)
    razorpay_signature: str = Field(..., min_length=10, max_length=256)


class RefundCreateRequest(BaseModel):
    payment_id: str
    amount: Optional[Decimal] = Field(default=None, gt=Decimal("0"))
    reason: str = Field(..., min_length=3, max_length=500)
    idempotency_key: str = Field(..., min_length=8, max_length=128)


class SubscriptionCreateRequest(BaseModel):
    plan_code: str = Field(..., min_length=2, max_length=64)
    idempotency_key: str = Field(..., min_length=8, max_length=128)


class BookingCreateRequest(BaseModel):
    astrologer_id: str
    consultation_type: Literal["CHAT", "AUDIO", "VIDEO"]
    scheduled_at: Optional[datetime] = None
    idempotency_key: str = Field(..., min_length=8, max_length=128)


class BookingEndRequest(BaseModel):
    billable_seconds: Optional[int] = Field(default=None, ge=0, le=86400)
    idempotency_key: Optional[str] = Field(default=None, min_length=8, max_length=128)
