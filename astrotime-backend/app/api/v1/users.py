"""User profile, preferences, FCM tokens, activity, and account deletion (/api/v1/users)."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import ok
from app.core.security import get_current_user
from app.db.mongodb import get_mongo_db
from app.db.postgres import get_db
from app.models.mongo.documents import UserActivityDoc
from app.models.postgres.base import UserStatus
from app.models.postgres.user import User
from app.schemas.user import FcmTokenRequest, UserProfileUpdateRequest
from app.services.auth_service import revoke_all_sessions

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/profile", summary="Get current user's profile from MongoDB & PostgreSQL")
async def get_profile(current_user: User = Depends(get_current_user)):
    mongo = get_mongo_db()
    doc = await mongo["user_profiles"].find_one({"user_id": str(current_user.id)}, {"_id": 0, "fcm_tokens": 0})
    return ok(
        {
            "id": str(current_user.id),
            "email": current_user.email,
            "phone": current_user.phone,
            "full_name": current_user.full_name,
            "role": current_user.role.value,
            "status": current_user.status.value,
            "profile": doc or {"user_id": str(current_user.id), "full_name": current_user.full_name or ""},
        }
    )


@router.put("/profile", summary="Update current user's profile and birth/preference details")
async def update_profile(
    payload: UserProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    updates = payload.model_dump(exclude_none=True)
    if "full_name" in updates:
        current_user.full_name = updates["full_name"]
        await db.commit()

    updates["updated_at"] = datetime.now(timezone.utc)
    mongo = get_mongo_db()
    await mongo["user_profiles"].update_one(
        {"user_id": str(current_user.id)},
        {"$set": updates, "$setOnInsert": {"user_id": str(current_user.id)}},
        upsert=True,
    )
    activity = UserActivityDoc(user_id=str(current_user.id), event_type="PROFILE_UPDATED", metadata={"fields": list(updates.keys())})
    await mongo["user_activity"].insert_one(activity.model_dump())

    doc = await mongo["user_profiles"].find_one({"user_id": str(current_user.id)}, {"_id": 0, "fcm_tokens": 0})
    return ok(doc)


@router.post("/fcm-token", summary="Register a Firebase Cloud Messaging device token")
async def register_fcm_token(
    payload: FcmTokenRequest,
    current_user: User = Depends(get_current_user),
):
    mongo = get_mongo_db()
    await mongo["user_profiles"].update_one(
        {"user_id": str(current_user.id)},
        {
            "$addToSet": {"fcm_tokens": payload.fcm_token},
            "$set": {"updated_at": datetime.now(timezone.utc)},
            "$setOnInsert": {"user_id": str(current_user.id)},
        },
        upsert=True,
    )
    return ok({"registered": True})


@router.get("/activity", summary="Get paginated activity log for the current user")
async def get_activity(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    mongo = get_mongo_db()
    skip = (page - 1) * limit
    cursor = (
        mongo["user_activity"]
        .find({"user_id": str(current_user.id)}, {"_id": 0})
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
    )
    items = await cursor.to_list(length=limit)
    return ok(items, meta={"page": page, "limit": limit})


@router.delete("/me", status_code=status.HTTP_200_OK, summary="Soft-delete current user account and revoke sessions")
async def delete_my_account(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    current_user.status = UserStatus.DELETED
    await db.commit()
    revoked = await revoke_all_sessions(current_user, db)
    return ok({"deleted": True, "revoked_sessions": revoked})
