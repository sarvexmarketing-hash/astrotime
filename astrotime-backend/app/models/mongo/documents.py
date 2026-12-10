"""Pydantic v2 document schemas for all 13 MongoDB collections."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Literal, Optional
import uuid

from pydantic import BaseModel, Field


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class UserProfileDoc(BaseModel):
    user_id: str
    full_name: str = ""
    avatar_r2_key: Optional[str] = None
    gender: Optional[str] = None
    date_of_birth: Optional[str] = None
    time_of_birth: Optional[str] = None
    place_of_birth: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    timezone_name: str = "Asia/Kolkata"
    bio: Optional[str] = None
    preferences: dict[str, Any] = Field(default_factory=lambda: {"language": "en", "notifications_enabled": True})
    fcm_tokens: list[str] = Field(default_factory=list)
    updated_at: datetime = Field(default_factory=utc_now)


class ChatConversationDoc(BaseModel):
    conversation_id: str = Field(default_factory=new_id)
    consultation_id: str
    customer_id: str
    astrologer_id: str
    status: Literal["ACTIVE", "ENDED", "ARCHIVED"] = "ACTIVE"
    last_message_preview: Optional[str] = None
    last_message_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utc_now)


class ChatMessageDoc(BaseModel):
    message_id: str = Field(default_factory=new_id)
    conversation_id: str
    consultation_id: str
    sender_id: str
    sender_role: str
    recipient_id: str
    message_type: Literal["text", "image", "system"] = "text"
    content: str = ""
    attachment_r2_key: Optional[str] = None
    delivery_status: Literal["SENT", "DELIVERED", "READ"] = "SENT"
    read_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utc_now)


class CallMetadataDoc(BaseModel):
    call_id: str = Field(default_factory=new_id)
    consultation_id: str
    customer_id: str
    astrologer_id: str
    call_type: Literal["audio", "video"]
    provider: Literal["agora", "zego"]
    channel_name: str
    status: Literal["INITIATED", "RINGING", "ACTIVE", "ENDED", "REJECTED", "MISSED", "DISCONNECTED"] = "INITIATED"
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    duration_seconds: int = 0
    recording_r2_key: Optional[str] = None
    created_at: datetime = Field(default_factory=utc_now)


class CallSessionLogDoc(BaseModel):
    call_id: str
    consultation_id: str
    actor_id: str
    event_type: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime = Field(default_factory=utc_now)
    expires_at: datetime = Field(default_factory=lambda: utc_now() + timedelta(days=90))


class UserActivityDoc(BaseModel):
    user_id: str
    event_type: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=utc_now)
    expires_at: datetime = Field(default_factory=lambda: utc_now() + timedelta(days=90))


class AstrologyReportDoc(BaseModel):
    report_id: str = Field(default_factory=new_id)
    user_id: str
    report_type: Literal["kundli", "compatibility", "horoscope", "muhurat"]
    title: str
    inputs: dict[str, Any]
    calculated_data: dict[str, Any]
    interpretation: dict[str, Any]
    calculation_source: str = "deterministic_astronomical_engine"
    interpretation_source: str = "rule_based_template"
    r2_object_key: Optional[str] = None
    created_at: datetime = Field(default_factory=utc_now)


class KundliRecordDoc(BaseModel):
    kundli_id: str = Field(default_factory=new_id)
    user_id: str
    name: str
    birth_details: dict[str, Any]
    ayanamsha: str = "LAHIRI"
    planetary_positions: list[dict[str, Any]]
    houses: list[dict[str, Any]]
    doshas: dict[str, Any]
    dashas: list[dict[str, Any]]
    calculation_source: str = "deterministic_astronomical_engine"
    created_at: datetime = Field(default_factory=utc_now)


class HoroscopeHistoryDoc(BaseModel):
    user_id: str
    sign: str
    period_type: Literal["daily", "weekly", "monthly"]
    period_date: str
    calculated_transits: dict[str, Any]
    interpretation: dict[str, Any]
    calculation_source: str = "deterministic_astronomical_engine"
    interpretation_source: str = "rule_based_template"
    created_at: datetime = Field(default_factory=utc_now)
    expires_at: datetime = Field(default_factory=lambda: utc_now() + timedelta(days=180))


class NotificationDoc(BaseModel):
    notification_id: str = Field(default_factory=new_id)
    user_id: str
    title: str
    body: str
    category: str
    data: dict[str, Any] = Field(default_factory=dict)
    is_read: bool = False
    delivery_status: Literal["QUEUED", "SENT", "FAILED", "IN_APP_ONLY"] = "QUEUED"
    created_at: datetime = Field(default_factory=utc_now)
    expires_at: datetime = Field(default_factory=lambda: utc_now() + timedelta(days=90))


class MediaMetadataDoc(BaseModel):
    media_id: str = Field(default_factory=new_id)
    owner_id: str
    category: Literal[
        "profile_image",
        "astrologer_image",
        "video_recording",
        "audio_recording",
        "chat_attachment",
        "astrology_report",
    ]
    object_key: str
    content_type: str
    size_bytes: int
    retention_days: int = 365
    consultation_id: Optional[str] = None
    created_at: datetime = Field(default_factory=utc_now)
    expires_at: Optional[datetime] = None


class ConsultationTranscriptDoc(BaseModel):
    transcript_id: str = Field(default_factory=new_id)
    consultation_id: str
    customer_id: str
    astrologer_id: str
    consent_customer: bool = False
    consent_astrologer: bool = False
    segments: list[dict[str, Any]] = Field(default_factory=list)
    r2_object_key: Optional[str] = None
    created_at: datetime = Field(default_factory=utc_now)
