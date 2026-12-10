"""Authentication endpoints (/api/v1/auth)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.rate_limit import client_ip
from app.core.responses import ok
from app.core.security import get_current_user
from app.db.postgres import get_db
from app.models.postgres.user import User, UserSession
from app.schemas.auth import AuthUserOut, FirebaseAuthRequest, SessionOut
from app.services.auth_service import authenticate_with_firebase, revoke_all_sessions, revoke_session

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/firebase", summary="Authenticate using a verified Firebase ID token")
async def firebase_login(
    payload: FirebaseAuthRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    data = await authenticate_with_firebase(
        payload=payload,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
        db=db,
    )
    return ok(data.model_dump(mode="json"))


@router.get("/me", summary="Get current authenticated user")
async def get_me(current_user: User = Depends(get_current_user)):
    out = AuthUserOut(
        id=str(current_user.id),
        firebase_uid=current_user.firebase_uid,
        email=current_user.email,
        phone=current_user.phone,
        full_name=current_user.full_name,
        role=current_user.role.value,
        status=current_user.status.value,
        is_verified=current_user.is_verified,
    )
    return ok(out.model_dump(mode="json"))


@router.post("/logout", summary="Revoke current session token")
async def logout(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    jti = getattr(request.state, "token_jti", "")
    if jti:
        await revoke_session(current_user, jti, db)
    return ok({"revoked": True})


@router.post("/logout-all", summary="Revoke all active device sessions")
async def logout_all(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    count = await revoke_all_sessions(current_user, db)
    return ok({"revoked_sessions": count})


@router.get("/sessions", summary="List active device sessions for current user")
async def list_sessions(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    current_jti = getattr(request.state, "token_jti", "")
    rows = (
        await db.execute(
            select(UserSession)
            .where(UserSession.user_id == current_user.id, UserSession.revoked_at.is_(None))
            .order_by(UserSession.last_seen_at.desc())
        )
    ).scalars().all()
    items = [
        SessionOut(
            id=str(r.id),
            device_id=r.device_id,
            device_name=r.device_name,
            platform=r.platform,
            ip_address=r.ip_address,
            last_seen_at=r.last_seen_at,
            expires_at=r.expires_at,
            is_current=(r.jti == current_jti),
        ).model_dump(mode="json")
        for r in rows
    ]
    return ok(items)


@router.delete("/sessions/{session_id}", summary="Revoke a specific device session")
async def delete_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        sid = uuid.UUID(session_id)
    except ValueError as exc:
        raise AppError("Invalid session ID.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    row = (
        await db.execute(select(UserSession).where(UserSession.id == sid, UserSession.user_id == current_user.id))
    ).scalar_one_or_none()
    if row is None:
        raise AppError("Session not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    await revoke_session(current_user, row.jti, db)
    return ok({"session_id": session_id, "revoked": True})
