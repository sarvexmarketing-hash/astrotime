"""MongoDB-backed consultation chat service with ownership verification and pagination."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.db.mongodb import get_mongo_db
from app.db.redis import enqueue_job
from app.models.mongo.documents import ChatConversationDoc, ChatMessageDoc, ConsultationTranscriptDoc
from app.models.postgres.base import ConsultationState, UserRole
from app.models.postgres.consultation import ConsultationBooking
from app.models.postgres.user import User


async def verify_consultation_participant(
    consultation_id: str,
    user: User,
    db: AsyncSession,
    allow_admin: bool = False,
) -> ConsultationBooking:
    """Validate consultation exists and user is customer, astrologer, or optionally admin."""
    try:
        cid = uuid.UUID(consultation_id)
    except ValueError as exc:
        raise AppError("Invalid consultation_id.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    booking = (await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == cid))).scalar_one_or_none()
    if booking is None:
        raise AppError("Consultation not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    is_participant = user.id in (booking.customer_id, booking.astrologer_id)
    is_admin = allow_admin and user.role in (UserRole.ADMIN, UserRole.SUPER_ADMIN)
    if not (is_participant or is_admin):
        raise AppError("Not authorized for this consultation.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    return booking


async def ensure_conversation(booking: ConsultationBooking) -> dict[str, Any]:
    """Get or create the MongoDB chat conversation for an authorized consultation."""
    mongo = get_mongo_db()
    cid = str(booking.id)
    existing = await mongo["chat_conversations"].find_one({"consultation_id": cid}, {"_id": 0})
    if existing is not None:
        return existing
    doc = ChatConversationDoc(
        consultation_id=cid,
        customer_id=str(booking.customer_id),
        astrologer_id=str(booking.astrologer_id),
        status="ACTIVE" if booking.state in (ConsultationState.ACTIVE, ConsultationState.ACCEPTED, ConsultationState.REQUESTED) else "ENDED",
    )
    payload = doc.model_dump()
    await mongo["chat_conversations"].insert_one(dict(payload))
    return payload


async def send_chat_message(
    booking: ConsultationBooking,
    sender: User,
    content: str,
    message_type: str = "text",
    attachment_r2_key: Optional[str] = None,
) -> dict[str, Any]:
    """Persist a chat message in MongoDB and enqueue a push notification for the recipient."""
    if booking.state in (ConsultationState.CANCELLED, ConsultationState.EXPIRED, ConsultationState.REFUNDED):
        raise AppError("Cannot send messages to a closed consultation.", status.HTTP_409_CONFLICT, "CONSULTATION_CLOSED")
    if message_type == "text" and not content.strip():
        raise AppError("Message content cannot be empty.", status.HTTP_400_BAD_REQUEST, "EMPTY_MESSAGE")
    if message_type == "image" and not attachment_r2_key:
        raise AppError("attachment_r2_key is required for image messages.", status.HTTP_400_BAD_REQUEST, "MISSING_ATTACHMENT")

    conv = await ensure_conversation(booking)
    recipient_id = str(booking.astrologer_id) if sender.id == booking.customer_id else str(booking.customer_id)
    now = datetime.now(timezone.utc)

    msg = ChatMessageDoc(
        conversation_id=conv["conversation_id"],
        consultation_id=str(booking.id),
        sender_id=str(sender.id),
        sender_role=sender.role.value,
        recipient_id=recipient_id,
        message_type=message_type,  # type: ignore[arg-type]
        content=content.strip(),
        attachment_r2_key=attachment_r2_key,
        delivery_status="SENT",
        created_at=now,
    )
    msg_dict = msg.model_dump()
    mongo = get_mongo_db()
    await mongo["chat_messages"].insert_one(dict(msg_dict))
    await mongo["chat_conversations"].update_one(
        {"conversation_id": conv["conversation_id"]},
        {"$set": {"last_message_preview": content.strip()[:120] or "[Image]", "last_message_at": now}},
    )

    await enqueue_job(
        "notifications",
        {
            "user_id": recipient_id,
            "title": "New Message",
            "body": content.strip()[:100] or "Sent an attachment",
            "category": "new_chat",
            "data": {"consultation_id": str(booking.id), "message_id": msg.message_id},
        },
    )
    return msg_dict


async def list_chat_messages(
    consultation_id: str,
    page: int = 1,
    limit: int = 50,
) -> tuple[list[dict[str, Any]], int]:
    """Return paginated messages ordered oldest-to-newest within the requested slice."""
    mongo = get_mongo_db()
    total = await mongo["chat_messages"].count_documents({"consultation_id": consultation_id})
    skip = (page - 1) * limit
    cursor = (
        mongo["chat_messages"]
        .find({"consultation_id": consultation_id}, {"_id": 0})
        .sort("created_at", 1)
        .skip(skip)
        .limit(limit)
    )
    items = await cursor.to_list(length=limit)
    return items, int(total)


async def mark_messages_read(consultation_id: str, reader_id: str, message_ids: list[str]) -> int:
    """Mark messages addressed to reader_id as READ."""
    mongo = get_mongo_db()
    now = datetime.now(timezone.utc)
    res = await mongo["chat_messages"].update_many(
        {
            "consultation_id": consultation_id,
            "recipient_id": reader_id,
            "message_id": {"$in": message_ids},
        },
        {"$set": {"delivery_status": "READ", "read_at": now}},
    )
    return int(res.modified_count)


async def append_consented_transcript(
    booking: ConsultationBooking,
    actor: User,
    speaker_role: str,
    text: str,
    consent_granted: bool,
) -> dict[str, Any]:
    """Store consultation transcript segment only when consent is recorded."""
    if not consent_granted:
        raise AppError("Explicit participant consent is required to store transcripts.", status.HTTP_403_FORBIDDEN, "CONSENT_REQUIRED")
    mongo = get_mongo_db()
    cid = str(booking.id)
    now = datetime.now(timezone.utc)
    existing = await mongo["consultation_transcripts"].find_one({"consultation_id": cid}, {"_id": 0})
    segment = {"speaker_role": speaker_role, "actor_id": str(actor.id), "text": text, "timestamp": now}
    if existing is None:
        doc = ConsultationTranscriptDoc(
            consultation_id=cid,
            customer_id=str(booking.customer_id),
            astrologer_id=str(booking.astrologer_id),
            consent_customer=(actor.id == booking.customer_id),
            consent_astrologer=(actor.id == booking.astrologer_id),
            segments=[segment],
        )
        data = doc.model_dump()
        await mongo["consultation_transcripts"].insert_one(dict(data))
        return data

    consent_field = "consent_customer" if actor.id == booking.customer_id else "consent_astrologer"
    await mongo["consultation_transcripts"].update_one(
        {"consultation_id": cid},
        {"$set": {consent_field: True}, "$push": {"segments": segment}},
    )
    updated = await mongo["consultation_transcripts"].find_one({"consultation_id": cid}, {"_id": 0})
    assert updated is not None
    return updated
