"""Pydantic v2 schemas for user profile and astrologer directory/profile APIs."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Optional

from pydantic import BaseModel, Field


class UserProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=255)
    gender: Optional[str] = Field(default=None, max_length=32)
    date_of_birth: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_of_birth: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}(:\d{2})?$")
    place_of_birth: Optional[str] = Field(default=None, max_length=255)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    timezone_name: Optional[str] = Field(default=None, max_length=64)
    bio: Optional[str] = Field(default=None, max_length=2000)
    avatar_r2_key: Optional[str] = Field(default=None, max_length=512)
    preferences: Optional[dict[str, Any]] = None


class FcmTokenRequest(BaseModel):
    fcm_token: str = Field(..., min_length=10, max_length=1024)


class AstrologerStatusUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=255)
    bio: Optional[str] = Field(default=None, max_length=2000)
    experience_years: Optional[int] = Field(default=None, ge=0, le=80)
    chat_rate_per_min: Optional[Decimal] = Field(default=None, ge=Decimal("1.00"), le=Decimal("5000.00"))
    call_rate_per_min: Optional[Decimal] = Field(default=None, ge=Decimal("1.00"), le=Decimal("5000.00"))
    video_rate_per_min: Optional[Decimal] = Field(default=None, ge=Decimal("1.00"), le=Decimal("5000.00"))
    is_online: Optional[bool] = None
    is_busy: Optional[bool] = None
    is_chat_enabled: Optional[bool] = None
    is_call_enabled: Optional[bool] = None
    is_video_enabled: Optional[bool] = None
    languages: Optional[list[str]] = Field(default=None, max_length=20)
    specializations: Optional[list[str]] = Field(default=None, max_length=20)


class PayoutAccountCreateRequest(BaseModel):
    account_type: str = Field(..., pattern="^(BANK_ACCOUNT|UPI)$")
    account_holder_name: str = Field(..., min_length=2, max_length=255)
    account_number: Optional[str] = Field(default=None, min_length=6, max_length=32)
    ifsc_code: Optional[str] = Field(default=None, min_length=6, max_length=20)
    upi_id: Optional[str] = Field(default=None, min_length=3, max_length=128)


class WithdrawalRequest(BaseModel):
    amount: Decimal = Field(..., gt=Decimal("0"))
    payout_account_id: Optional[str] = None
    idempotency_key: str = Field(..., min_length=8, max_length=128)
