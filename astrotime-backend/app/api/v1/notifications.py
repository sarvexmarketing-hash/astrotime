"""User notification inbox and read-status endpoints (/api/v1/notifications)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.core.responses import ok
from app.core.security import get_current_user
from app.db.mongodb import get_mongo_db
from app.models.postgres.user import User

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", summary="List paginated notifications for the authenticated user")
async def list_notifications(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    mongo = get_mongo_db()
    uid = str(current_user.id)
    total = await mongo["notifications"].count_documents({"user_id": uid})
    unread = await mongo["notifications"].count_documents({"user_id": uid, "is_read": False})
    items = (
        await mongo["notifications"]
        .find({"user_id": uid}, {"_id": 0})
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
        .to_list(length=limit)
    )
    return ok(items, meta={"page": page, "limit": limit, "total": int(total), "unread_count": int(unread)})


@router.put("/{notification_id}/read", summary="Mark a single notification as read")
async def mark_notification_read(notification_id: str, current_user: User = Depends(get_current_user)):
    mongo = get_mongo_db()
    res = await mongo["notifications"].update_one(
        {"notification_id": notification_id, "user_id": str(current_user.id)},
        {"$set": {"is_read": True}},
    )
    return ok({"notification_id": notification_id, "updated": res.modified_count > 0})


@router.put("/read-all", summary="Mark all notifications as read for current user")
async def mark_all_read(current_user: User = Depends(get_current_user)):
    mongo = get_mongo_db()
    res = await mongo["notifications"].update_many(
        {"user_id": str(current_user.id), "is_read": False},
        {"$set": {"is_read": True}},
    )
    return ok({"marked_read": int(res.modified_count)})
