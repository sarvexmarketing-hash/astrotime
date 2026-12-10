"""Pydantic v2 schemas for authentication and session management."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class FirebaseAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=20, max_length=8192)
    role: Literal["CUSTOMER", "ASTROLOGER"] = "CUSTOMER"
    device_id: Optional[str] = Field(default=None, max_length=128)
    device_name: Optional[str] = Field(default=None, max_length=255)
    platform: Optional[str] = Field(default=None, max_length=64)
    full_name: Optional[str] = Field(default=None, max_length=255)


class SessionOut(BaseModel):
    id: str
    device_id: Optional[str] = None
    device_name: Optional[str] = None
    platform: Optional[str] = None
    ip_address: Optional[str] = None
    last_seen_at: datetime
    expires_at: datetime
    is_current: bool = False


class AuthUserOut(BaseModel):
    id: str
    firebase_uid: str
    email: Optional[str] = None
    phone: Optional[str] = None
    full_name: Optional[str] = None
    role: str
    status: str
    is_verified: bool


class AuthResponseData(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime
    session_id: str
    user: AuthUserOut
