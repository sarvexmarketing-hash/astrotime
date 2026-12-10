"""Cloudflare R2 S3-compatible signed URL generation and MongoDB media metadata tracking."""

from __future__ import annotations

import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import boto3
from botocore.config import Config
from fastapi import status

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.db.mongodb import get_mongo_db
from app.models.mongo.documents import MediaMetadataDoc

ALLOWED_CONTENT_TYPES: dict[str, set[str]] = {
    "profile_image": {"image/jpeg", "image/png", "image/webp"},
    "astrologer_image": {"image/jpeg", "image/png", "image/webp"},
    "chat_attachment": {"image/jpeg", "image/png", "image/webp", "application/pdf"},
    "audio_recording": {"audio/webm", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/wav"},
    "video_recording": {"video/webm", "video/mp4"},
    "astrology_report": {"application/pdf", "application/json"},
}

RETENTION_DAYS_BY_CATEGORY: dict[str, int] = {
    "profile_image": 1095,
    "astrologer_image": 1095,
    "chat_attachment": 365,
    "audio_recording": 180,
    "video_recording": 180,
    "astrology_report": 730,
}


def _get_r2_client():
    settings = get_settings()
    endpoint = settings.R2_ENDPOINT_URL or (
        f"https://{settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com" if settings.R2_ACCOUNT_ID else ""
    )
    if not endpoint or not settings.R2_ACCESS_KEY_ID or not settings.R2_SECRET_ACCESS_KEY:
        raise AppError(
            "Cloudflare R2 storage credentials are not configured.",
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "R2_NOT_CONFIGURED",
        )
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=settings.R2_ACCESS_KEY_ID,
        aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


def _sanitize_filename(filename: str) -> str:
    base = os.path.basename(filename)
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned[:120] or "file.bin"


async def create_presigned_upload(
    owner_id: str,
    category: str,
    filename: str,
    content_type: str,
    size_bytes: int,
    consultation_id: Optional[str] = None,
) -> dict[str, Any]:
    """Validate file policy, store metadata in MongoDB, and issue a short-lived R2 PUT URL."""
    allowed = ALLOWED_CONTENT_TYPES.get(category, set())
    if content_type not in allowed:
        raise AppError(
            f"Unsupported content_type '{content_type}' for category '{category}'.",
            status.HTTP_400_BAD_REQUEST,
            "UNSUPPORTED_MEDIA_TYPE",
        )

    settings = get_settings()
    client = _get_r2_client()
    safe_name = _sanitize_filename(filename)
    media_id = str(uuid.uuid4())
    object_key = f"{category}/{owner_id}/{media_id}_{safe_name}"
    retention_days = RETENTION_DAYS_BY_CATEGORY.get(category, 365)
    now = datetime.now(timezone.utc)

    upload_url = client.generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": settings.R2_BUCKET_NAME,
            "Key": object_key,
            "ContentType": content_type,
        },
        ExpiresIn=settings.R2_PRESIGNED_URL_TTL_SECONDS,
    )

    doc = MediaMetadataDoc(
        media_id=media_id,
        owner_id=owner_id,
        category=category,  # type: ignore[arg-type]
        object_key=object_key,
        content_type=content_type,
        size_bytes=size_bytes,
        retention_days=retention_days,
        consultation_id=consultation_id,
        created_at=now,
        expires_at=now + timedelta(days=retention_days),
    )
    mongo = get_mongo_db()
    await mongo["media_metadata"].insert_one(doc.model_dump())

    return {
        "media_id": media_id,
        "object_key": object_key,
        "upload_url": upload_url,
        "expires_in_seconds": settings.R2_PRESIGNED_URL_TTL_SECONDS,
        "retention_days": retention_days,
    }


async def create_presigned_download(object_key: str, requester_id: str, is_admin: bool = False) -> dict[str, Any]:
    """Validate ownership in MongoDB and issue a short-lived R2 GET signed URL."""
    mongo = get_mongo_db()
    meta = await mongo["media_metadata"].find_one({"object_key": object_key}, {"_id": 0})
    if meta is None:
        raise AppError("Media object not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    if not is_admin and meta.get("owner_id") != requester_id:
        # Allow consultation counterpart for shared chat attachments / recordings
        consultation_id = meta.get("consultation_id")
        if consultation_id:
            conv = await mongo["chat_conversations"].find_one({"consultation_id": consultation_id})
            allowed_users = {conv.get("customer_id"), conv.get("astrologer_id")} if conv else set()
            if requester_id not in allowed_users:
                raise AppError("Not authorized to access this media object.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
        else:
            raise AppError("Not authorized to access this media object.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    settings = get_settings()
    client = _get_r2_client()
    url = client.generate_presigned_url(
        ClientMethod="get_object",
        Params={"Bucket": settings.R2_BUCKET_NAME, "Key": object_key},
        ExpiresIn=settings.R2_PRESIGNED_URL_TTL_SECONDS,
    )
    return {"object_key": object_key, "download_url": url, "expires_in_seconds": settings.R2_PRESIGNED_URL_TTL_SECONDS}
