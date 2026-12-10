"""Kundli and Compatibility endpoints (/api/v1/kundli)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status

from app.core.exceptions import AppError
from app.core.responses import ok
from app.core.security import get_current_user
from app.db.mongodb import get_mongo_db
from app.models.postgres.user import User
from app.schemas.astrology import BirthDetailsRequest, CompatibilityRequest
from app.services.astrology_service import generate_compatibility, generate_kundli

router = APIRouter(prefix="/kundli", tags=["Kundli"])


@router.post("/generate", summary="Compute Kundli chart from birth details")
async def create_kundli(
    payload: BirthDetailsRequest,
    current_user: User = Depends(get_current_user),
):
    data = await generate_kundli(str(current_user.id), payload)
    return ok(data)


@router.post("/compatibility", summary="Compute compatibility report between two birth charts")
async def compute_compatibility(
    payload: CompatibilityRequest,
    current_user: User = Depends(get_current_user),
):
    data = await generate_compatibility(
        user_id=str(current_user.id),
        person_a=payload.person_a,
        person_b=payload.person_b,
        save_report=payload.save_report,
    )
    return ok(data)


@router.get("/saved", summary="List saved Kundlis owned by current user")
async def list_saved_kundlis(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    mongo = get_mongo_db()
    uid = str(current_user.id)
    total = await mongo["kundli_records"].count_documents({"user_id": uid})
    items = (
        await mongo["kundli_records"]
        .find({"user_id": uid}, {"_id": 0})
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
        .to_list(length=limit)
    )
    return ok(items, meta={"page": page, "limit": limit, "total": int(total)})


@router.get("/saved/{kundli_id}", summary="Get a saved Kundli by ID (owner only)")
async def get_saved_kundli(kundli_id: str, current_user: User = Depends(get_current_user)):
    mongo = get_mongo_db()
    doc = await mongo["kundli_records"].find_one({"kundli_id": kundli_id, "user_id": str(current_user.id)}, {"_id": 0})
    if doc is None:
        raise AppError("Kundli record not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    return ok(doc)
