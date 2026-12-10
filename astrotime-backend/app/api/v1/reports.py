"""Saved astrology reports and Cloudflare R2 signed media endpoints (/api/v1/reports)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status

from app.core.exceptions import AppError
from app.core.responses import ok
from app.core.security import get_current_user
from app.db.mongodb import get_mongo_db
from app.models.postgres.base import UserRole
from app.models.postgres.user import User
from app.schemas.chat import PresignedUploadRequest
from app.services.storage_service import create_presigned_download, create_presigned_upload

router = APIRouter(prefix="/reports", tags=["Reports & Media"])


@router.get("", summary="List saved astrology reports owned by current user")
async def list_reports(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    mongo = get_mongo_db()
    uid = str(current_user.id)
    total = await mongo["astrology_reports"].count_documents({"user_id": uid})
    items = (
        await mongo["astrology_reports"]
        .find({"user_id": uid}, {"_id": 0})
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
        .to_list(length=limit)
    )
    return ok(items, meta={"page": page, "limit": limit, "total": int(total)})


@router.get("/{report_id}", summary="Get a saved astrology report by ID (owner only)")
async def get_report(report_id: str, current_user: User = Depends(get_current_user)):
    mongo = get_mongo_db()
    doc = await mongo["astrology_reports"].find_one({"report_id": report_id, "user_id": str(current_user.id)}, {"_id": 0})
    if doc is None:
        raise AppError("Report not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    return ok(doc)


@router.post("/media/upload-url", summary="Generate a short-lived Cloudflare R2 presigned upload URL")
async def request_media_upload(
    payload: PresignedUploadRequest,
    current_user: User = Depends(get_current_user),
):
    data = await create_presigned_upload(
        owner_id=str(current_user.id),
        category=payload.category,
        filename=payload.filename,
        content_type=payload.content_type,
        size_bytes=payload.size_bytes,
        consultation_id=payload.consultation_id,
    )
    return ok(data)


@router.get("/media/download-url", summary="Generate a short-lived Cloudflare R2 presigned download URL")
async def request_media_download(
    object_key: str = Query(..., min_length=3, max_length=512),
    current_user: User = Depends(get_current_user),
):
    is_admin = current_user.role in (UserRole.ADMIN, UserRole.SUPER_ADMIN)
    data = await create_presigned_download(object_key, str(current_user.id), is_admin=is_admin)
    return ok(data)
