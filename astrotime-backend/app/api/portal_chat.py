"""Portal consultation & real-time chat compatibility endpoints backed by MongoDB, PostgreSQL PaidChatCharge, and ws_manager."""

from __future__ import annotations

import json
import uuid
from typing import Any, Optional

from fastapi import APIRouter, Depends, Request, WebSocket, WebSocketDisconnect, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.security import authenticate_bearer_token
from app.db.mongodb import get_mongo_db
from app.db.postgres import get_db
from app.models.postgres.base import UserRole, utcnow
from app.models.postgres.user import User
from app.services.platform_service import charge_paid_chat_atomic, get_merged_platform_configs
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["Portal Chat"])

# Ephemeral fallback stores only used if MongoDB is unavailable during non-production/offline runs
_MEM_CONSULTATIONS: dict[str, dict[str, Any]] = {}
_MEM_MESSAGES: dict[str, list[dict[str, Any]]] = {}


async def _optional_portal_user(request: Request, db: AsyncSession) -> Optional[User]:
    auth_header = (request.headers.get("authorization") or "").strip()
    if not auth_header.lower().startswith("bearer "):
        return None
    token_val = auth_header.split(" ", 1)[1].strip()
    if not token_val or token_val.startswith("demo_"):
        return None
    try:
        user, _claims = await authenticate_bearer_token(token_val, db)
        return user
    except Exception:
        return None


def _try_uuid(val: Optional[str]) -> Optional[uuid.UUID]:
    if not val:
        return None
    try:
        return uuid.UUID(str(val).strip())
    except ValueError:
        return None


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


def _authorize_participant(doc: dict[str, Any], actor_user: Optional[User], fallback_role: str = "") -> None:
    if actor_user is None:
        return
    if actor_user.role in (UserRole.ADMIN, UserRole.SUPER_ADMIN):
        return
    uid = str(actor_user.id)
    allowed = {str(doc.get("customer_id") or ""), str(doc.get("user_id") or ""), str(doc.get("astrologer_id") or "")}
    if uid not in allowed and fallback_role != "astrologer":
        raise AppError("You are not authorized to access this chat session.", status.HTTP_403_FORBIDDEN, "FORBIDDEN_CHAT")


@router.post("/consultations", status_code=status.HTTP_201_CREATED)
async def create_portal_consultation(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    if not isinstance(body, dict):
        raise AppError("Invalid JSON body.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")

    actor = await _optional_portal_user(request, db)
    configs = await get_merged_platform_configs(db)
    pricing = configs.get("paid_chat_pricing") or {"rate": 1.0, "billing_unit": "per_message", "commission_rate": 0.2, "enabled": True}

    now = utcnow().isoformat()
    cons_id = f"cons_{uuid.uuid4().hex[:12]}"
    customer_id = str(actor.id) if actor else str(body.get("customerId") or request.headers.get("X-Actor-Id") or "customer")
    customer_name = (actor.full_name if actor else None) or str(body.get("customerName") or body.get("customer_name") or "Seeker")
    astrologer_id = str(body.get("astrologerId") or body.get("astrologer_id") or "")
    astrologer_name = str(body.get("astrologerName") or body.get("astrologer_name") or "Astrologer")
    cons_type = str(body.get("type") or "chat")

    charge_summary: Optional[dict[str, Any]] = None
    if cons_type == "chat" and pricing.get("enabled", True) and pricing.get("billing_unit") == "per_session":
        cust_uuid = _try_uuid(customer_id)
        astro_uuid = _try_uuid(astrologer_id)
        if cust_uuid and astro_uuid:
            charge_summary = await charge_paid_chat_atomic(
                db,
                consultation_id=cons_id,
                customer_id=cust_uuid,
                astrologer_id=astro_uuid,
                message_id=None,
                idempotency_key=f"chat-session:{cons_id}",
            )
            await db.commit()

    doc = {
        "id": cons_id,
        "user_id": customer_id,
        "customer_id": customer_id,
        "customer_name": customer_name,
        "astrologer_id": astrologer_id,
        "astrologer_name": astrologer_name,
        "type": cons_type,
        "state": "ACTIVE",
        "rate_per_minute": float(body.get("ratePerMinute") or pricing.get("amount") or pricing.get("rate") or 1.0),
        "paid_chat_pricing": pricing,
        "session_charge": charge_summary,
        "start_time": now,
        "astrologer_joined_at": now,
        "created_at": now,
    }
    await _save_consultation(doc)

    welcome = {
        "id": f"msg_{uuid.uuid4().hex[:10]}",
        "consultationId": cons_id,
        "senderId": astrologer_id,
        "senderRole": "astrologer",
        "content": f"Namaste {customer_name}! I am {astrologer_name}. Please share your birth details or question so I can guide you.",
        "text": f"Namaste {customer_name}! I am {astrologer_name}. Please share your birth details or question so I can guide you.",
        "messageType": "text",
        "paymentStatus": "FREE_WELCOME",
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
async def get_portal_chat_messages(cons_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    actor = await _optional_portal_user(request, db)
    doc = await _get_consultation(cons_id)
    if doc is not None:
        _authorize_participant(doc, actor, request.headers.get("X-Actor-Role", ""))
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
async def send_portal_chat_message(cons_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    if not isinstance(body, dict):
        raise AppError("Invalid JSON body.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")
    actor = await _optional_portal_user(request, db)
    doc = await _get_consultation(cons_id)
    role = str(body.get("senderRole") or request.headers.get("X-Actor-Role") or "customer").strip().lower()
    if doc is not None:
        _authorize_participant(doc, actor, role)

    sender_id = str(actor.id) if actor else str(body.get("senderId") or request.headers.get("X-Actor-Id") or role)
    content = str(body.get("content") or body.get("text") or "").strip()
    if not content and not body.get("mediaUrl"):
        raise AppError("Message content cannot be empty.", status.HTTP_400_BAD_REQUEST, "EMPTY_MESSAGE")

    msg_id = f"msg_{uuid.uuid4().hex[:12]}"
    configs = await get_merged_platform_configs(db)
    pricing = configs.get("paid_chat_pricing") or {"rate": 1.0, "billing_unit": "per_message", "commission_rate": 0.2, "enabled": True}

    charge_info: Optional[dict[str, Any]] = None
    payment_status = "FREE"
    astro_uuid = _try_uuid((doc or {}).get("astrologer_id") or body.get("astrologerId"))
    if role == "customer" and pricing.get("enabled", True) and astro_uuid is not None:
        if actor is None:
            raise AppError(
                f"Please sign in to send paid chat messages (₹{pricing.get('rate', 1.0)} {pricing.get('billing_unit', 'per_message').replace('_', ' ')}).",
                status.HTTP_401_UNAUTHORIZED,
                "AUTHENTICATION_REQUIRED",
            )
        if pricing.get("billing_unit", "per_message") == "per_message":
            charge_info = await charge_paid_chat_atomic(
                db,
                consultation_id=cons_id,
                customer_id=actor.id,
                astrologer_id=astro_uuid,
                message_id=msg_id,
                idempotency_key=f"chat-msg:{cons_id}:{msg_id}",
            )
            await db.commit()
            payment_status = "PAID"
        else:
            payment_status = "SESSION_COVERED"

    now = utcnow().isoformat()
    msg = {
        "id": msg_id,
        "consultationId": cons_id,
        "senderId": sender_id,
        "senderRole": role,
        "content": content,
        "text": content,
        "mediaUrl": body.get("mediaUrl"),
        "messageType": str(body.get("messageType") or "text"),
        "paymentStatus": payment_status,
        "chargedAmount": charge_info["gross_amount"] if charge_info else 0.0,
        "remainingBalance": charge_info["remaining_balance"] if charge_info else None,
        "billingUnit": pricing.get("billing_unit", "per_message"),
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
    return {"success": True, "data": msg, "charge": charge_info}


@router.websocket("/ws/{consultation_id}")
async def portal_chat_websocket(websocket: WebSocket, consultation_id: str, db: AsyncSession = Depends(get_db)):
    user_id = websocket.query_params.get("userId") or websocket.query_params.get("role") or uuid.uuid4().hex[:8]
    token_param = (websocket.query_params.get("token") or "").strip()
    ws_user: Optional[User] = None
    if token_param and not token_param.startswith("demo_"):
        try:
            ws_user, _claims = await authenticate_bearer_token(token_param, db)
            user_id = str(ws_user.id)
        except Exception:
            ws_user = None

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
                role = str(data.get("senderRole") or "customer").strip().lower()
                msg_id = f"msg_{uuid.uuid4().hex[:12]}"
                charge_info: Optional[dict[str, Any]] = None
                payment_status = "FREE"

                configs = await get_merged_platform_configs(db)
                pricing = configs.get("paid_chat_pricing") or {"rate": 1.0, "billing_unit": "per_message", "enabled": True}
                if role == "customer" and pricing.get("enabled", True):
                    if ws_user is None:
                        await websocket.send_text(
                            json.dumps({"event": "error", "code": "AUTHENTICATION_REQUIRED", "message": "Login required for paid chat."})
                        )
                        continue
                    if pricing.get("billing_unit", "per_message") == "per_message":
                        doc = await _get_consultation(target_room)
                        astro_uuid = _try_uuid((doc or {}).get("astrologer_id") or data.get("astrologerId"))
                        if astro_uuid is None:
                            await websocket.send_text(
                                json.dumps({"event": "error", "code": "INVALID_ASTROLOGER", "message": "Missing astrologer recipient."})
                            )
                            continue
                        try:
                            charge_info = await charge_paid_chat_atomic(
                                db,
                                consultation_id=target_room,
                                customer_id=ws_user.id,
                                astrologer_id=astro_uuid,
                                message_id=msg_id,
                                idempotency_key=f"chat-ws:{target_room}:{msg_id}",
                            )
                            await db.commit()
                            payment_status = "PAID"
                        except AppError as exc:
                            await websocket.send_text(
                                json.dumps({"event": "error", "code": exc.code, "message": exc.message})
                            )
                            continue

                now = utcnow().isoformat()
                saved = {
                    "id": msg_id,
                    "consultationId": target_room,
                    "senderId": str(ws_user.id) if ws_user else str(data.get("senderId") or user_id),
                    "senderRole": role,
                    "content": str(data.get("content") or data.get("text") or ""),
                    "text": str(data.get("content") or data.get("text") or ""),
                    "mediaUrl": data.get("mediaUrl"),
                    "messageType": str(data.get("messageType") or "text"),
                    "paymentStatus": payment_status,
                    "chargedAmount": charge_info["gross_amount"] if charge_info else 0.0,
                    "remainingBalance": charge_info["remaining_balance"] if charge_info else None,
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
