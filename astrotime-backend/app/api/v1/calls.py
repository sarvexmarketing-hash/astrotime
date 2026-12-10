"""Audio and video call session endpoints (/api/v1/calls)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import ok
from app.core.security import get_current_user
from app.db.postgres import get_db
from app.models.postgres.user import User
from app.schemas.chat import CallActionRequest, CallSessionCreateRequest
from app.services.call_service import (
    accept_call_session,
    create_call_session,
    end_call_session,
    list_call_history,
    reconnect_call_session,
    reject_call_session,
)

router = APIRouter(prefix="/calls", tags=["Calls"])


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create an audio/video call session with server-side token")
async def create_call(
    payload: CallSessionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    data = await create_call_session(payload.consultation_id, payload.call_type, current_user, db)
    return ok(data)


@router.post("/{call_id}/accept", summary="Accept an incoming call and receive a fresh RTC token")
async def accept_call(
    call_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return ok(await accept_call_session(call_id, current_user, db))


@router.post("/{call_id}/reject", summary="Reject an incoming call")
async def reject_call(
    call_id: str,
    payload: CallActionRequest = CallActionRequest(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return ok(await reject_call_session(call_id, current_user, payload.reason, db))


@router.post("/{call_id}/reconnect", summary="Recover dropped call connection with balance check and fresh token")
async def reconnect_call(
    call_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return ok(await reconnect_call_session(call_id, current_user, db))


@router.post("/{call_id}/end", summary="End call and atomically settle consultation billing")
async def end_call(
    call_id: str,
    payload: CallActionRequest = CallActionRequest(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return ok(
        await end_call_session(
            call_id,
            current_user,
            db,
            duration_seconds=payload.duration_seconds,
            recording_r2_key=payload.recording_r2_key,
        )
    )


@router.get("/history", summary="Get paginated audio/video call history for current user")
async def call_history(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    items = await list_call_history(str(current_user.id), page=page, limit=limit)
    return ok(items, meta={"page": page, "limit": limit})
