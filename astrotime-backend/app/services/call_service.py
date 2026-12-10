"""Audio & Video call orchestration, Agora/ZegoCloud short-lived server tokens, and billing reconciliation."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import struct
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Literal, Optional

from agora_token_builder import RtcTokenBuilder
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.db.mongodb import get_mongo_db
from app.db.redis import enqueue_job
from app.models.mongo.documents import CallMetadataDoc, CallSessionLogDoc
from app.models.postgres.base import ConsultationState, ConsultationType, utcnow
from app.models.postgres.consultation import ConsultationBooking
from app.models.postgres.user import User
from app.services.billing_service import settle_consultation_atomic
from app.services.wallet_service import get_or_create_wallet


def _generate_agora_token(channel_name: str, uid_int: int, ttl_seconds: int) -> tuple[str, str]:
    settings = get_settings()
    if not settings.AGORA_APP_ID or not settings.AGORA_APP_CERTIFICATE:
        raise AppError(
            "Agora App ID and Certificate are not configured.",
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "AGORA_NOT_CONFIGURED",
        )
    expire_ts = int(time.time()) + ttl_seconds
    role_publisher = 1
    token = RtcTokenBuilder.buildTokenWithUid(
        settings.AGORA_APP_ID,
        settings.AGORA_APP_CERTIFICATE,
        channel_name,
        uid_int,
        role_publisher,
        expire_ts,
    )
    return token, settings.AGORA_APP_ID


def _generate_zego_token04(user_id: str, room_id: str, ttl_seconds: int) -> tuple[str, str]:
    """Generate ZegoCloud Token04 server-side using AES-128-CBC without exposing server secret."""
    settings = get_settings()
    if not settings.ZEGO_APP_ID or not settings.ZEGO_SERVER_SECRET:
        raise AppError(
            "ZegoCloud App ID and Server Secret are not configured.",
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "ZEGO_NOT_CONFIGURED",
        )
    app_id = int(settings.ZEGO_APP_ID)
    secret = settings.ZEGO_SERVER_SECRET.encode("utf-8")
    if len(secret) != 32:
        secret = hashlib.sha256(secret).digest()  # normalize to 32 bytes for AES-256 or use 32-byte key

    now = int(time.time())
    payload_json = json.dumps(
        {
            "app_id": app_id,
            "user_id": user_id,
            "nonce": secrets.randbelow(2**31 - 1),
            "ctime": now,
            "expire": now + ttl_seconds,
            "payload": json.dumps({"room_id": room_id, "privilege": {"1": 1, "2": 1}, "stream_id_list": None}),
        },
        separators=(",", ":"),
    ).encode("utf-8")

    iv = os.urandom(16)
    padder = padding.PKCS7(128).padder()
    padded = padder.update(payload_json) + padder.finalize()
    cipher = Cipher(algorithms.AES(secret), modes.CBC(iv))
    encryptor = cipher.encryptor()
    ciphertext = encryptor.update(padded) + encryptor.finalize()

    expire_ts = now + ttl_seconds
    buf = struct.pack(">q", expire_ts) + struct.pack(">H", len(iv)) + iv + struct.pack(">H", len(ciphertext)) + ciphertext
    token = "04" + base64.b64encode(buf).decode("utf-8")
    return token, str(app_id)


def _uid_from_uuid(user_id: uuid.UUID) -> int:
    return (user_id.int % 2_000_000_000) + 1


def generate_call_token(channel_name: str, user_id: uuid.UUID) -> dict[str, Any]:
    """Generate short-lived provider token server-side; never returns secrets."""
    settings = get_settings()
    ttl = min(settings.CALL_TOKEN_TTL_SECONDS, 3600)
    uid_int = _uid_from_uuid(user_id)

    if settings.CALL_PROVIDER == "zego":
        token, app_id = _generate_zego_token04(str(user_id), channel_name, ttl)
        return {"provider": "zego", "app_id": app_id, "channel_name": channel_name, "user_id": str(user_id), "token": token, "expires_in": ttl}

    token, app_id = _generate_agora_token(channel_name, uid_int, ttl)
    return {"provider": "agora", "app_id": app_id, "channel_name": channel_name, "uid": uid_int, "token": token, "expires_in": ttl}


async def _append_call_log(call_id: str, consultation_id: str, actor_id: str, event_type: str, metadata: Optional[dict[str, Any]] = None) -> None:
    mongo = get_mongo_db()
    log = CallSessionLogDoc(
        call_id=call_id,
        consultation_id=consultation_id,
        actor_id=actor_id,
        event_type=event_type,
        metadata=metadata or {},
    )
    await mongo["call_session_logs"].insert_one(log.model_dump())


def _collection_for_type(call_type: str) -> str:
    return "video_call_metadata" if call_type == "video" else "audio_call_metadata"


async def create_call_session(
    consultation_id: str,
    call_type: Literal["audio", "video"],
    actor: User,
    db: AsyncSession,
) -> dict[str, Any]:
    """Validate booking ownership, balance, and create a call session with server-signed token."""
    try:
        cid = uuid.UUID(consultation_id)
    except ValueError as exc:
        raise AppError("Invalid consultation_id.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    booking = (await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == cid))).scalar_one_or_none()
    if booking is None:
        raise AppError("Consultation booking not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    if actor.id not in (booking.customer_id, booking.astrologer_id):
        raise AppError("Not authorized for this consultation.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    if booking.state in (ConsultationState.ENDED, ConsultationState.CANCELLED, ConsultationState.EXPIRED, ConsultationState.REFUNDED):
        raise AppError("Consultation is already closed.", status.HTTP_409_CONFLICT, "CONSULTATION_CLOSED")
    if booking.consultation_type == ConsultationType.CHAT:
        raise AppError("Audio/Video call is not permitted on a CHAT booking.", status.HTTP_400_BAD_REQUEST, "INVALID_CHANNEL")

    wallet = await get_or_create_wallet(booking.customer_id, db, lock=False)
    if Decimal(wallet.balance) < Decimal(booking.rate_per_minute):
        raise AppError("Insufficient wallet balance to initiate call.", status.HTTP_402_PAYMENT_REQUIRED, "INSUFFICIENT_BALANCE")

    max_affordable_minutes = int(Decimal(wallet.balance) // max(Decimal(booking.rate_per_minute), Decimal("1.00")))
    channel_name = f"astrotime_{str(booking.id).replace('-', '')[:20]}"
    token_bundle = generate_call_token(channel_name, actor.id)

    call_doc = CallMetadataDoc(
        consultation_id=str(booking.id),
        customer_id=str(booking.customer_id),
        astrologer_id=str(booking.astrologer_id),
        call_type=call_type,
        provider=get_settings().CALL_PROVIDER,
        channel_name=channel_name,
        status="RINGING",
    )
    mongo = get_mongo_db()
    col = _collection_for_type(call_type)
    await mongo[col].insert_one(call_doc.model_dump())
    await _append_call_log(
        call_doc.call_id,
        str(booking.id),
        str(actor.id),
        "CALL_INITIATED",
        {"call_type": call_type, "max_affordable_minutes": max_affordable_minutes},
    )

    callee_id = str(booking.astrologer_id) if actor.id == booking.customer_id else str(booking.customer_id)
    await enqueue_job(
        "notifications",
        {
            "user_id": callee_id,
            "title": f"Incoming {call_type.capitalize()} Call",
            "body": "Tap to join your AstroTime consultation call.",
            "category": "incoming_call",
            "data": {"call_id": call_doc.call_id, "consultation_id": str(booking.id), "call_type": call_type},
        },
    )

    return {
        "call_id": call_doc.call_id,
        "consultation_id": str(booking.id),
        "call_type": call_type,
        "status": call_doc.status,
        "max_affordable_minutes": max_affordable_minutes,
        "rtc": token_bundle,
    }


async def _find_call_doc(call_id: str) -> tuple[dict[str, Any], str]:
    mongo = get_mongo_db()
    for col in ("audio_call_metadata", "video_call_metadata"):
        doc = await mongo[col].find_one({"call_id": call_id}, {"_id": 0})
        if doc is not None:
            return doc, col
    raise AppError("Call session not found.", status.HTTP_404_NOT_FOUND, "CALL_NOT_FOUND")


async def accept_call_session(call_id: str, actor: User, db: AsyncSession) -> dict[str, Any]:
    doc, col = await _find_call_doc(call_id)
    if str(actor.id) not in (doc["customer_id"], doc["astrologer_id"]):
        raise AppError("Not authorized for this call.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    booking_uuid = uuid.UUID(doc["consultation_id"])
    booking = (
        await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == booking_uuid).with_for_update())
    ).scalar_one()
    now = utcnow()
    if booking.state == ConsultationState.REQUESTED:
        booking.state = ConsultationState.ACTIVE
        booking.accepted_at = now
        booking.started_at = now
    elif booking.started_at is None:
        booking.started_at = now
    await db.commit()

    mongo = get_mongo_db()
    await mongo[col].update_one({"call_id": call_id}, {"$set": {"status": "ACTIVE", "started_at": now}})
    await _append_call_log(call_id, doc["consultation_id"], str(actor.id), "CALL_ACCEPTED")

    token_bundle = generate_call_token(doc["channel_name"], actor.id)
    return {"call_id": call_id, "status": "ACTIVE", "rtc": token_bundle}


async def reject_call_session(call_id: str, actor: User, reason: Optional[str], db: AsyncSession) -> dict[str, Any]:
    doc, col = await _find_call_doc(call_id)
    if str(actor.id) not in (doc["customer_id"], doc["astrologer_id"]):
        raise AppError("Not authorized for this call.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    now = datetime.now(timezone.utc)
    mongo = get_mongo_db()
    await mongo[col].update_one({"call_id": call_id}, {"$set": {"status": "REJECTED", "ended_at": now}})
    await _append_call_log(call_id, doc["consultation_id"], str(actor.id), "CALL_REJECTED", {"reason": reason or "declined"})

    booking_uuid = uuid.UUID(doc["consultation_id"])
    booking = (
        await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == booking_uuid).with_for_update())
    ).scalar_one()
    if booking.state == ConsultationState.REQUESTED:
        booking.state = ConsultationState.CANCELLED
        booking.ended_at = now
        await db.commit()

    return {"call_id": call_id, "status": "REJECTED"}


async def reconnect_call_session(call_id: str, actor: User, db: AsyncSession) -> dict[str, Any]:
    """Recover from transient network drop by issuing a fresh short-lived RTC token if session is active."""
    doc, col = await _find_call_doc(call_id)
    if str(actor.id) not in (doc["customer_id"], doc["astrologer_id"]):
        raise AppError("Not authorized for this call.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    if doc["status"] in ("ENDED", "REJECTED", "MISSED"):
        raise AppError("Call session has already ended.", status.HTTP_409_CONFLICT, "CALL_ENDED")

    booking = (
        await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == uuid.UUID(doc["consultation_id"])))
    ).scalar_one()
    wallet = await get_or_create_wallet(booking.customer_id, db, lock=False)
    if Decimal(wallet.balance) <= Decimal("0.00"):
        settlement = await settle_consultation_atomic(booking.id, actor, db)
        return {"call_id": call_id, "status": "AUTO_TERMINATED", "reason": "INSUFFICIENT_BALANCE", "settlement": settlement}

    mongo = get_mongo_db()
    await mongo[col].update_one({"call_id": call_id}, {"$set": {"status": "ACTIVE"}})
    await _append_call_log(call_id, doc["consultation_id"], str(actor.id), "CALL_RECONNECTED")
    token_bundle = generate_call_token(doc["channel_name"], actor.id)
    return {"call_id": call_id, "status": "ACTIVE", "rtc": token_bundle}


async def end_call_session(
    call_id: str,
    actor: User,
    db: AsyncSession,
    *,
    duration_seconds: Optional[int] = None,
    recording_r2_key: Optional[str] = None,
) -> dict[str, Any]:
    """Terminate call session, log end event, and trigger atomic billing settlement."""
    doc, col = await _find_call_doc(call_id)
    if str(actor.id) not in (doc["customer_id"], doc["astrologer_id"]):
        raise AppError("Not authorized for this call.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    booking_uuid = uuid.UUID(doc["consultation_id"])
    settlement = await settle_consultation_atomic(booking_uuid, actor, db, requested_seconds=duration_seconds)

    now = datetime.now(timezone.utc)
    updates: dict[str, Any] = {
        "status": "ENDED",
        "ended_at": now,
        "duration_seconds": settlement.get("billable_seconds", 0),
    }
    if recording_r2_key:
        updates["recording_r2_key"] = recording_r2_key

    mongo = get_mongo_db()
    await mongo[col].update_one({"call_id": call_id}, {"$set": updates})
    await _append_call_log(call_id, doc["consultation_id"], str(actor.id), "CALL_ENDED", settlement)
    return {"call_id": call_id, "status": "ENDED", "settlement": settlement}


async def list_call_history(user_id: str, page: int = 1, limit: int = 20) -> list[dict[str, Any]]:
    mongo = get_mongo_db()
    query = {"$or": [{"customer_id": user_id}, {"astrologer_id": user_id}]}
    audio = await mongo["audio_call_metadata"].find(query, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(length=limit)
    video = await mongo["video_call_metadata"].find(query, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(length=limit)
    combined = sorted(audio + video, key=lambda x: x.get("created_at", datetime.min.replace(tzinfo=timezone.utc)), reverse=True)
    start = (page - 1) * limit
    return combined[start : start + limit]
