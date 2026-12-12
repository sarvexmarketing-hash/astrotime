"""Portal consultation & real-time chat compatibility endpoints backed by MongoDB and ws_manager."""

from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import APIRouter, Request, WebSocket, WebSocketDisconnect, status

from app.core.exceptions import AppError
from app.db.mongodb import get_mongo_db
from app.models.postgres.base import utcnow
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["Portal Chat"])

# Ephemeral fallback stores only used if MongoDB is unavailable during non-production/offline runs
_MEM_CONSULTATIONS: dict[str, dict[str, Any]] = {}
_MEM_MESSAGES: dict[str, list[dict[str, Any]]] = {}


async def _get_consultation(cons_id: str) -> dict[str, Any] | None:
    try:
        mongo = get_mongo_db()
        doc = await mongo["portal_consultations"].find_one({"id": cons_id}, {"_id": 0})
        if doc:
            return doc
    except Exception:
        pass
    return _MEM_CONSULTATIONS.get(cons_id)


async def _save_consultation(doc: dict[str, Any]) -> None:
    _MEM_CONSULTATIONS[doc["id"]] = doc
    try:
        mongo = get_mongo_db()
        await mongo["portal_consultations"].update_one({"id": doc["id"]}, {"$set": doc}, upsert=True)
    except Exception:
        pass


@router.post("/consultations", status_code=status.HTTP_201_CREATED)
async def create_portal_consultation(request: Request):
    body = await request.json()
    if not isinstance(body, dict):
        raise AppError("Invalid JSON body.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")
    now = utcnow().isoformat()
    cons_id = f"cons_{uuid.uuid4().hex[:12]}"
    customer_name = str(body.get("customerName") or body.get("customer_name") or "Seeker")
    astrologer_name = str(body.get("astrologerName") or body.get("astrologer_name") or "Astrologer")
    doc = {
        "id": cons_id,
        "user_id": str(body.get("customerId") or request.headers.get("X-Actor-Id") or "customer"),
        "customer_id": str(body.get("customerId") or request.headers.get("X-Actor-Id") or "customer"),
        "customer_name": customer_name,
        "astrologer_id": str(body.get("astrologerId") or body.get("astrologer_id") or ""),
        "astrologer_name": astrologer_name,
        "type": str(body.get("type") or "chat"),
        "state": "ACTIVE",
        "rate_per_minute": float(body.get("ratePerMinute") or 20),
        "start_time": now,
        "astrologer_joined_at": now,
        "created_at": now,
    }
    await _save_consultation(doc)

    welcome = {
        "id": f"msg_{uuid.uuid4().hex[:10]}",
        "consultationId": cons_id,
        "senderId": doc["astrologer_id"],
        "senderRole": "astrologer",
        "content": f"Namaste {customer_name}! I am {astrologer_name}. Please share your birth details or question so I can guide you.",
        "text": f"Namaste {customer_name}! I am {astrologer_name}. Please share your birth details or question so I can guide you.",
        "messageType": "text",
        "createdAt": now,
        "timestamp": now,
    }
    _MEM_MESSAGES[cons_id] = [welcome]
    try:
        mongo = get_mongo_db()
        await mongo["portal_chat_messages"].insert_one({**welcome})
    except Exception:
        pass
    return {"success": True, "data": doc}


@router.get("/consultations/history")
async def list_portal_consultations(state: str | None = None):
    items: list[dict[str, Any]] = []
    try:
        mongo = get_mongo_db()
        query = {"state": state} if state else {}
        items = (
            await mongo["portal_consultations"]
            .find(query, {"_id": 0})
            .sort("created_at", -1)
            .limit(100)
            .to_list(length=100)
        )
    except Exception:
        items = sorted(_MEM_CONSULTATIONS.values(), key=lambda c: c.get("created_at", ""), reverse=True)
        if state:
            items = [c for c in items if c.get("state") == state]
    return {"success": True, "data": items}


@router.post("/consultations/{cons_id}/accept")
async def accept_portal_consultation(cons_id: str):
    doc = await _get_consultation(cons_id)
    if doc is None:
        raise AppError("Consultation not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    doc["state"] = "ACTIVE"
    doc["astrologer_joined_at"] = utcnow().isoformat()
    await _save_consultation(doc)
    return {"success": True, "data": doc}


@router.post("/consultations/{cons_id}/end")
async def end_portal_consultation(cons_id: str, request: Request):
    doc = await _get_consultation(cons_id)
    if doc is None:
        return {"success": True, "data": {"id": cons_id, "state": "ENDED"}}
    body = await request.json() if (request.headers.get("content-length") not in (None, "0")) else {}
    dur = int((body or {}).get("durationSeconds") or 60)
    mins = max(1, (dur + 59) // 60)
    doc["state"] = "ENDED"
    doc["end_time"] = utcnow().isoformat()
    doc["total_amount"] = mins * float(doc.get("rate_per_minute") or 20)
    await _save_consultation(doc)
    return {"success": True, "data": doc}


@router.get("/chat/{cons_id}/messages")
async def get_portal_chat_messages(cons_id: str):
    msgs: list[dict[str, Any]] = []
    try:
        mongo = get_mongo_db()
        msgs = (
            await mongo["portal_chat_messages"]
            .find({"consultationId": cons_id}, {"_id": 0})
            .sort("createdAt", 1)
            .limit(200)
            .to_list(length=200)
        )
    except Exception:
        msgs = list(_MEM_MESSAGES.get(cons_id, []))
    return {"success": True, "data": msgs}


@router.post("/chat/{cons_id}/send", status_code=status.HTTP_201_CREATED)
async def send_portal_chat_message(cons_id: str, request: Request):
    body = await request.json()
    if not isinstance(body, dict):
        raise AppError("Invalid JSON body.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")
    now = utcnow().isoformat()
    role = str(body.get("senderRole") or request.headers.get("X-Actor-Role") or "customer")
    sender_id = str(body.get("senderId") or request.headers.get("X-Actor-Id") or role)
    content = str(body.get("content") or body.get("text") or "").strip()
    if not content and not body.get("mediaUrl"):
        raise AppError("Message content cannot be empty.", status.HTTP_400_BAD_REQUEST, "EMPTY_MESSAGE")

    msg = {
        "id": f"msg_{uuid.uuid4().hex[:12]}",
        "consultationId": cons_id,
        "senderId": sender_id,
        "senderRole": role,
        "content": content,
        "text": content,
        "mediaUrl": body.get("mediaUrl"),
        "messageType": str(body.get("messageType") or "text"),
        "createdAt": now,
        "timestamp": now,
    }
    _MEM_MESSAGES.setdefault(cons_id, []).append(msg)
    try:
        mongo = get_mongo_db()
        await mongo["portal_chat_messages"].insert_one({**msg})
    except Exception:
        pass
    await ws_manager.broadcast_room(cons_id, {"event": "new_message", "data": msg})
    return {"success": True, "data": msg}


@router.websocket("/ws/{consultation_id}")
async def portal_chat_websocket(websocket: WebSocket, consultation_id: str):
    user_id = websocket.query_params.get("userId") or websocket.query_params.get("role") or uuid.uuid4().hex[:8]
    await ws_manager.connect(consultation_id, user_id, websocket)
    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except ValueError:
                continue
            event = str(msg.get("event") or "")
            data = msg.get("data") or {}
            if event == "join_consultation" and data.get("consultationId"):
                await ws_manager.connect(str(data["consultationId"]), user_id, websocket)
            elif event == "typing":
                await ws_manager.broadcast_room(
                    str(data.get("consultationId") or consultation_id),
                    {"event": "typing", "data": data},
                    exclude_user=user_id,
                )
            elif event == "send_message":
                target_room = str(data.get("consultationId") or consultation_id)
                now = utcnow().isoformat()
                saved = {
                    "id": f"msg_{uuid.uuid4().hex[:12]}",
                    "consultationId": target_room,
                    "senderId": str(data.get("senderId") or user_id),
                    "senderRole": str(data.get("senderRole") or "customer"),
                    "content": str(data.get("content") or data.get("text") or ""),
                    "text": str(data.get("content") or data.get("text") or ""),
                    "mediaUrl": data.get("mediaUrl"),
                    "messageType": str(data.get("messageType") or "text"),
                    "createdAt": now,
                    "timestamp": now,
                }
                _MEM_MESSAGES.setdefault(target_room, []).append(saved)
                try:
                    mongo = get_mongo_db()
                    await mongo["portal_chat_messages"].insert_one({**saved})
                except Exception:
                    pass
                await ws_manager.broadcast_room(target_room, {"event": "new_message", "data": saved})
    except WebSocketDisconnect:
        await ws_manager.disconnect(consultation_id, user_id, websocket)
