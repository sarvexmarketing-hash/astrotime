"""Pydantic v2 schemas for Chat, Calls, Media, and Notifications."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class SendMessageRequest(BaseModel):
    consultation_id: str
    content: str = Field(default="", max_length=4000)
    message_type: Literal["text", "image"] = "text"
    attachment_r2_key: Optional[str] = Field(default=None, max_length=512)


class ReadReceiptRequest(BaseModel):
    message_ids: list[str] = Field(..., min_length=1, max_length=200)


class TranscriptSegmentRequest(BaseModel):
    speaker_role: Literal["CUSTOMER", "ASTROLOGER"]
    text: str = Field(..., min_length=1, max_length=4000)
    consent_granted: bool = False


class CallSessionCreateRequest(BaseModel):
    consultation_id: str
    call_type: Literal["audio", "video"]


class CallActionRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=255)
    duration_seconds: Optional[int] = Field(default=None, ge=0, le=86400)
    recording_r2_key: Optional[str] = Field(default=None, max_length=512)


class PresignedUploadRequest(BaseModel):
    category: Literal[
        "profile_image",
        "astrologer_image",
        "video_recording",
        "audio_recording",
        "chat_attachment",
        "astrology_report",
    ]
    filename: str = Field(..., min_length=1, max_length=255)
    content_type: str = Field(..., min_length=3, max_length=128)
    size_bytes: int = Field(..., gt=0, le=104857600)  # max 100 MiB
    consultation_id: Optional[str] = None


class NotificationBroadcastRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    body: str = Field(..., min_length=1, max_length=2000)
    target_role: Literal["ALL", "CUSTOMER", "ASTROLOGER"] = "ALL"
    data: dict[str, Any] = Field(default_factory=dict)
