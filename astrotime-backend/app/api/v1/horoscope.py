"""Horoscope API endpoints (/api/v1/horoscope)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.core.responses import ok
from app.core.security import get_current_user
from app.db.mongodb import get_mongo_db
from app.models.postgres.user import User
from app.schemas.astrology import HoroscopeQueryRequest
from app.services.astrology_service import generate_horoscope

router = APIRouter(prefix="/horoscope", tags=["Horoscope"])


@router.post("/generate", summary="Generate daily, weekly, or monthly horoscope with computed transits")
async def get_horoscope(
    payload: HoroscopeQueryRequest,
    current_user: User = Depends(get_current_user),
):
    data = await generate_horoscope(
        user_id=str(current_user.id),
        sign=payload.sign,
        period_type=payload.period_type,
        target_date=payload.target_date,
    )
    return ok(data)


@router.get("/history", summary="Get paginated horoscope history for current user")
async def horoscope_history(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    mongo = get_mongo_db()
    uid = str(current_user.id)
    total = await mongo["horoscope_history"].count_documents({"user_id": uid})
    items = (
        await mongo["horoscope_history"]
        .find({"user_id": uid}, {"_id": 0})
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
        .to_list(length=limit)
    )
    return ok(items, meta={"page": page, "limit": limit, "total": int(total)})
