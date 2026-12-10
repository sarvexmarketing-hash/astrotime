"""Pydantic v2 schemas for Astrology (Kundli, Horoscope, Compatibility, Reports) and Admin APIs."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class BirthDetailsRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    gender: Literal["male", "female", "other"] = "other"
    birth_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    birth_time: str = Field(..., pattern=r"^\d{2}:\d{2}(:\d{2})?$")
    birth_place: str = Field(..., min_length=1, max_length=255)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    timezone_offset_hours: float = Field(default=5.5, ge=-12.0, le=14.0)
    ayanamsha: Literal["LAHIRI", "RAMAN", "KP"] = "LAHIRI"
    save_record: bool = True


class CompatibilityRequest(BaseModel):
    person_a: BirthDetailsRequest
    person_b: BirthDetailsRequest
    save_report: bool = True


class HoroscopeQueryRequest(BaseModel):
    sign: Literal[
        "aries", "taurus", "gemini", "cancer", "leo", "virgo",
        "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
    ]
    period_type: Literal["daily", "weekly", "monthly"] = "daily"
    target_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class AdminUserStatusRequest(BaseModel):
    status: Literal["ACTIVE", "SUSPENDED"]
    reason: Optional[str] = Field(default=None, max_length=500)


class AdminAstrologerVerifyRequest(BaseModel):
    verification_status: Literal["PENDING", "UNDER_REVIEW", "APPROVED", "REJECTED"]
    notes: Optional[str] = Field(default=None, max_length=500)


class PlatformConfigUpdateRequest(BaseModel):
    value: dict[str, Any]
