"""Authentication, Firebase user provisioning, session management, and token revocation."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.security import create_access_token, verify_firebase_id_token
from app.db.mongodb import get_mongo_db
from app.db.redis import revoke_token_jti
from app.models.postgres.base import UserRole, UserStatus, VerificationStatus, utcnow
from app.models.postgres.user import AstrologerProfile, AuditLog, User, UserSession
from app.models.postgres.wallet import Wallet
from app.schemas.auth import AuthResponseData, AuthUserOut, FirebaseAuthRequest


async def authenticate_with_firebase(
    payload: FirebaseAuthRequest,
    ip_address: Optional[str],
    user_agent: Optional[str],
    db: AsyncSession,
) -> AuthResponseData:
    """Verify Firebase ID token, provision User + Wallet if new, and issue a tracked session JWT."""
    decoded = verify_firebase_id_token(payload.id_token, check_revoked=True)
    firebase_uid = decoded.get("uid") or decoded.get("sub")
    if not firebase_uid:
        raise AppError("Firebase token missing uid.", status.HTTP_401_UNAUTHORIZED, "INVALID_FIREBASE_TOKEN")

    email = decoded.get("email")
    phone = decoded.get("phone_number")
    display_name = payload.full_name or decoded.get("name") or (email.split("@")[0] if email else "AstroTime User")
    is_verified = bool(decoded.get("email_verified") or phone)

    user = (await db.execute(select(User).where(User.firebase_uid == firebase_uid))).scalar_one_or_none()
    if user is None:
        requested_role = UserRole.ASTROLOGER if payload.role == "ASTROLOGER" else UserRole.CUSTOMER
        user = User(
            firebase_uid=firebase_uid,
            email=email,
            phone=phone,
            full_name=display_name,
            role=requested_role,
            status=UserStatus.ACTIVE,
            is_verified=is_verified,
            last_login_at=utcnow(),
        )
        db.add(user)
        await db.flush()

        wallet = Wallet(user_id=user.id, balance=Decimal("0.00"), locked_balance=Decimal("0.00"), currency="INR")
        db.add(wallet)

        if requested_role == UserRole.ASTROLOGER:
            profile = AstrologerProfile(
                user_id=user.id,
                display_name=display_name,
                verification_status=VerificationStatus.PENDING,
                is_verified=False,
            )
            db.add(profile)

        db.add(
            AuditLog(
                actor_id=user.id,
                actor_role=user.role.value,
                action="USER_REGISTERED",
                resource_type="user",
                resource_id=str(user.id),
                ip_address=ip_address,
                details={"role": user.role.value, "provider": "firebase"},
            )
        )
    else:
        if user.status == UserStatus.SUSPENDED:
            raise AppError("Account is suspended.", status.HTTP_403_FORBIDDEN, "ACCOUNT_SUSPENDED")
        if user.status == UserStatus.DELETED:
            raise AppError("Account has been deleted.", status.HTTP_403_FORBIDDEN, "ACCOUNT_DELETED")
        if email and not user.email:
            user.email = email
        if phone and not user.phone:
            user.phone = phone
        if is_verified and not user.is_verified:
            user.is_verified = True
        user.last_login_at = utcnow()

    jti = str(uuid.uuid4())
    token, expires_at = create_access_token(user, jti=jti)
    session = UserSession(
        user_id=user.id,
        jti=jti,
        device_id=payload.device_id,
        device_name=payload.device_name,
        platform=payload.platform,
        ip_address=ip_address,
        user_agent=user_agent[:512] if user_agent else None,
        expires_at=expires_at,
        last_seen_at=utcnow(),
    )
    db.add(session)
    await db.commit()
    await db.refresh(user)
    await db.refresh(session)

    # Ensure MongoDB profile exists without blocking if Mongo is temporarily unreachable in dev
    try:
        mongo = get_mongo_db()
        await mongo["user_profiles"].update_one(
            {"user_id": str(user.id)},
            {
                "$setOnInsert": {
                    "user_id": str(user.id),
                    "full_name": user.full_name or display_name,
                    "preferences": {"language": "en", "notifications_enabled": True},
                    "fcm_tokens": [],
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            upsert=True,
        )
    except Exception:
        pass

    return AuthResponseData(
        access_token=token,
        expires_at=expires_at,
        session_id=str(session.id),
        user=AuthUserOut(
            id=str(user.id),
            firebase_uid=user.firebase_uid,
            email=user.email,
            phone=user.phone,
            full_name=user.full_name,
            role=user.role.value,
            status=user.status.value,
            is_verified=user.is_verified,
        ),
    )


async def revoke_session(user: User, jti: str, db: AsyncSession) -> None:
    """Revoke the current token session in both PostgreSQL and Redis."""
    settings = get_settings()
    now = utcnow()
    await db.execute(
        update(UserSession)
        .where(UserSession.user_id == user.id, UserSession.jti == jti, UserSession.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    await db.commit()
    await revoke_token_jti(jti, ttl_seconds=settings.JWT_ACCESS_EXPIRE_MINUTES * 60)


async def revoke_all_sessions(user: User, db: AsyncSession) -> int:
    """Revoke every active session for a user across all devices."""
    settings = get_settings()
    rows = (
        await db.execute(
            select(UserSession).where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
        )
    ).scalars().all()
    now = utcnow()
    for row in rows:
        row.revoked_at = now
    await db.commit()
    for row in rows:
        await revoke_token_jti(row.jti, ttl_seconds=settings.JWT_ACCESS_EXPIRE_MINUTES * 60)
    return len(rows)
