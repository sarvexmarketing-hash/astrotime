"""Real-time consultation chat REST & WebSocket endpoints (/api/v1/chat)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.responses import ok
from app.core.security import authenticate_bearer_token, get_current_user
from app.db.mongodb import get_mongo_db
from app.db.postgres import get_db, get_session_factory
from app.models.postgres.consultation import ConsultationBooking
from app.models.postgres.user import User
from app.schemas.chat import ReadReceiptRequest, SendMessageRequest, TranscriptSegmentRequest
from app.services.chat_service import (
    append_consented_transcript,
    list_chat_messages,
    mark_messages_read,
    send_chat_message,
    verify_consultation_participant,
)
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/chat", tags=["Chat"])


@router.get("/conversations", summary="List chat conversations owned by the authenticated user")
async def list_conversations(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    mongo = get_mongo_db()
    uid = str(current_user.id)
    query = {"$or": [{"customer_id": uid}, {"astrologer_id": uid}]}
    total = await mongo["chat_conversations"].count_documents(query)
    items = (
        await mongo["chat_conversations"]
        .find(query, {"_id": 0})
        .sort("last_message_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
        .to_list(length=limit)
    )
    return ok(items, meta={"page": page, "limit": limit, "total": int(total)})


@router.get("/messages/{consultation_id}", summary="Get paginated chat history for an authorized consultation")
async def get_messages(
    consultation_id: str,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await verify_consultation_participant(consultation_id, current_user, db)
    items, total = await list_chat_messages(consultation_id, page=page, limit=limit)
    return ok(items, meta={"page": page, "limit": limit, "total": total})


@router.post("/send", status_code=status.HTTP_201_CREATED, summary="Send a text or image attachment message")
async def send_message(
    payload: SendMessageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    booking = await verify_consultation_participant(payload.consultation_id, current_user, db)
    msg = await send_chat_message(
        booking=booking,
        sender=current_user,
        content=payload.content,
        message_type=payload.message_type,
        attachment_r2_key=payload.attachment_r2_key,
    )
    await ws_manager.broadcast_room(
        payload.consultation_id,
        {"event": "message", "data": {**msg, "created_at": msg["created_at"].isoformat()}},
    )
    return ok(msg)


@router.post("/{consultation_id}/read", summary="Mark received messages as read")
async def mark_read(
    consultation_id: str,
    payload: ReadReceiptRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await verify_consultation_participant(consultation_id, current_user, db)
    modified = await mark_messages_read(consultation_id, str(current_user.id), payload.message_ids)
    await ws_manager.broadcast_room(
        consultation_id,
        {"event": "read_receipt", "data": {"reader_id": str(current_user.id), "message_ids": payload.message_ids}},
        exclude_user=str(current_user.id),
    )
    return ok({"marked_read": modified})


@router.get("/presence/{user_id}", summary="Check real-time online/offline status for a user")
async def get_presence(user_id: str, _: User = Depends(get_current_user)):
    online = await ws_manager.is_user_online(user_id)
    return ok({"user_id": user_id, "online": online})


@router.post("/{consultation_id}/transcript", summary="Append consented consultation transcript segment")
async def add_transcript_segment(
    consultation_id: str,
    payload: TranscriptSegmentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    booking = await verify_consultation_participant(consultation_id, current_user, db)
    doc = await append_consented_transcript(
        booking=booking,
        actor=current_user,
        speaker_role=payload.speaker_role,
        text=payload.text,
        consent_granted=payload.consent_granted,
    )
    return ok(doc)


@router.get("/{consultation_id}/transcript", summary="Retrieve consultation transcript (participant only)")
async def get_transcript(
    consultation_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await verify_consultation_participant(consultation_id, current_user, db)
    mongo = get_mongo_db()
    doc = await mongo["consultation_transcripts"].find_one({"consultation_id": consultation_id}, {"_id": 0})
    return ok(doc)


@router.websocket("/ws/{consultation_id}")
async def consultation_websocket(
    websocket: WebSocket,
    consultation_id: str,
    token: str | None = Query(default=None),
):
    """Authenticated WebSocket channel for real-time chat, typing indicators, and read receipts."""
    auth_header = websocket.headers.get("authorization", "")
    raw_token = token or (auth_header.split(" ", 1)[1].strip() if auth_header.lower().startswith("bearer ") else "")
    if not raw_token:
        await websocket.close(code=4401)
        return

    factory = get_session_factory()
    async with factory() as db:
        try:
            user, _ = await authenticate_bearer_token(raw_token, db)
            cid = uuid.UUID(consultation_id)
            booking = (await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == cid))).scalar_one_or_none()
            if booking is None or user.id not in (booking.customer_id, booking.astrologer_id):
                await websocket.close(code=4403)
                return
        except Exception:
            await websocket.close(code=4401)
            return

    uid = str(user.id)
    await ws_manager.connect(consultation_id, uid, websocket)
    await ws_manager.broadcast_room(
        consultation_id,
        {"event": "presence", "data": {"user_id": uid, "online": True}},
        exclude_user=uid,
    )
    try:
        while True:
            incoming = await websocket.receive_json()
            evt_type = incoming.get("event")
            if evt_type == "typing":
                await ws_manager.broadcast_room(
                    consultation_id,
                    {"event": "typing", "data": {"user_id": uid, "is_typing": bool(incoming.get("is_typing", True))}},
                    exclude_user=uid,
                )
            elif evt_type == "read_receipt":
                msg_ids = [str(m) for m in (incoming.get("message_ids") or [])][:200]
                if msg_ids:
                    await mark_messages_read(consultation_id, uid, msg_ids)
                    await ws_manager.broadcast_room(
                        consultation_id,
                        {"event": "read_receipt", "data": {"reader_id": uid, "message_ids": msg_ids}},
                        exclude_user=uid,
                    )
            elif evt_type == "message":
                content = str(incoming.get("content") or "")
                msg_type = incoming.get("message_type") or "text"
                attachment = incoming.get("attachment_r2_key")
                async with factory() as db_session:
                    refreshed_booking = (
                        await db_session.execute(select(ConsultationBooking).where(ConsultationBooking.id == uuid.UUID(consultation_id)))
                    ).scalar_one()
                    msg = await send_chat_message(
                        booking=refreshed_booking,
                        sender=user,
                        content=content,
                        message_type=msg_type,
                        attachment_r2_key=attachment,
                    )
                await ws_manager.broadcast_room(
                    consultation_id,
                    {"event": "message", "data": {**msg, "created_at": msg["created_at"].isoformat()}},
                )
    except WebSocketDisconnect:
        await ws_manager.disconnect(consultation_id, uid, websocket)
        await ws_manager.broadcast_room(
            consultation_id,
            {"event": "presence", "data": {"user_id": uid, "online": False}},
            exclude_user=uid,
        )
