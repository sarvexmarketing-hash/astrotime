"""Admin analytics, moderation, verification, monitoring, and audit services."""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any, Optional

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.db.mongodb import get_mongo_db
from app.models.postgres.base import ConsultationState, PaymentStatus, UserRole, UserStatus, VerificationStatus, utcnow
from app.models.postgres.consultation import (
    AstrologerEarning,
    AstrologerWithdrawal,
    ConsultationBooking,
    PlatformCommission,
)
from app.models.postgres.order import PlatformConfig
from app.models.postgres.payment import Payment, Refund
from app.models.postgres.user import AstrologerProfile, AuditLog, User
from app.models.postgres.wallet import Wallet
from app.services.auth_service import revoke_all_sessions
from app.services.notification_service import create_and_dispatch_notification


async def get_revenue_analytics(db: AsyncSession) -> dict[str, Any]:
    total_users = (await db.execute(select(func.count(User.id)))).scalar_one()
    total_astrologers = (await db.execute(select(func.count(AstrologerProfile.id)))).scalar_one()
    active_consultations = (
        await db.execute(
            select(func.count(ConsultationBooking.id)).where(ConsultationBooking.state == ConsultationState.ACTIVE)
        )
    ).scalar_one()
    total_captured_payments = (
        await db.execute(
            select(func.coalesce(func.sum(Payment.amount), Decimal("0.00"))).where(
                Payment.status == PaymentStatus.CAPTURED
            )
        )
    ).scalar_one()
    total_commissions = (
        await db.execute(select(func.coalesce(func.sum(PlatformCommission.commission_amount), Decimal("0.00"))))
    ).scalar_one()
    total_wallet_liability = (
        await db.execute(select(func.coalesce(func.sum(Wallet.balance), Decimal("0.00"))))
    ).scalar_one()

    return {
        "total_users": int(total_users),
        "total_astrologers": int(total_astrologers),
        "active_consultations": int(active_consultations),
        "total_captured_payments": float(total_captured_payments),
        "total_platform_commissions": float(total_commissions),
        "total_wallet_liability": float(total_wallet_liability),
    }


async def update_user_status(
    target_user_id: str,
    new_status: str,
    reason: Optional[str],
    admin_user: User,
    db: AsyncSession,
) -> User:
    try:
        uid = uuid.UUID(target_user_id)
    except ValueError as exc:
        raise AppError("Invalid user_id.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    target = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()
    if target is None:
        raise AppError("User not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    if target.role == UserRole.SUPER_ADMIN and admin_user.role != UserRole.SUPER_ADMIN:
        raise AppError("Only SUPER_ADMIN can modify a SUPER_ADMIN account.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    target.status = UserStatus(new_status)
    target.suspended_reason = reason if new_status == "SUSPENDED" else None
    db.add(
        AuditLog(
            actor_id=admin_user.id,
            actor_role=admin_user.role.value,
            action=f"USER_STATUS_{new_status}",
            resource_type="user",
            resource_id=str(target.id),
            details={"reason": reason},
        )
    )
    await db.commit()
    if target.status == UserStatus.SUSPENDED:
        await revoke_all_sessions(target, db)
    await db.refresh(target)
    return target


async def verify_astrologer(
    astrologer_user_id: str,
    verification_status: str,
    notes: Optional[str],
    admin_user: User,
    db: AsyncSession,
) -> AstrologerProfile:
    try:
        uid = uuid.UUID(astrologer_user_id)
    except ValueError as exc:
        raise AppError("Invalid astrologer user_id.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    profile = (await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == uid))).scalar_one_or_none()
    if profile is None:
        raise AppError("Astrologer profile not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    v_status = VerificationStatus(verification_status)
    profile.verification_status = v_status
    profile.is_verified = v_status == VerificationStatus.APPROVED
    if not profile.is_verified:
        profile.is_online = False

    db.add(
        AuditLog(
            actor_id=admin_user.id,
            actor_role=admin_user.role.value,
            action=f"ASTROLOGER_VERIFICATION_{v_status.value}",
            resource_type="astrologer_profile",
            resource_id=str(profile.id),
            details={"notes": notes, "astrologer_user_id": str(uid)},
        )
    )
    await db.commit()
    await db.refresh(profile)
    return profile


async def upsert_platform_config(key: str, value: dict[str, Any], admin_user: User, db: AsyncSession) -> PlatformConfig:
    cfg = (await db.execute(select(PlatformConfig).where(PlatformConfig.key == key))).scalar_one_or_none()
    if cfg is None:
        cfg = PlatformConfig(key=key, value=value, updated_by=admin_user.id, updated_at=utcnow())
        db.add(cfg)
    else:
        cfg.value = value
        cfg.updated_by = admin_user.id
        cfg.updated_at = utcnow()
    db.add(
        AuditLog(
            actor_id=admin_user.id,
            actor_role=admin_user.role.value,
            action="PLATFORM_CONFIG_UPDATED",
            resource_type="platform_config",
            resource_id=key,
            details={"value": value},
        )
    )
    await db.commit()
    await db.refresh(cfg)
    return cfg


async def broadcast_admin_notification(
    title: str,
    body: str,
    target_role: str,
    data: dict[str, Any],
    admin_user: User,
    db: AsyncSession,
) -> int:
    stmt = select(User.id).where(User.status == UserStatus.ACTIVE)
    if target_role != "ALL":
        stmt = stmt.where(User.role == UserRole(target_role))
    user_ids = (await db.execute(stmt)).scalars().all()
    for uid in user_ids:
        await create_and_dispatch_notification(
            user_id=str(uid),
            title=title,
            body=body,
            category="admin_broadcast",
            data=data,
        )
    db.add(
        AuditLog(
            actor_id=admin_user.id,
            actor_role=admin_user.role.value,
            action="ADMIN_BROADCAST_NOTIFICATION",
            resource_type="notification",
            details={"target_role": target_role, "recipient_count": len(user_ids)},
        )
    )
    await db.commit()
    return len(user_ids)


async def monitor_sessions_mongo(page: int = 1, limit: int = 20) -> dict[str, Any]:
    mongo = get_mongo_db()
    skip = (page - 1) * limit
    conversations = (
        await mongo["chat_conversations"].find({}, {"_id": 0}).sort("last_message_at", -1).skip(skip).limit(limit).to_list(length=limit)
    )
    audio_calls = (
        await mongo["audio_call_metadata"].find({}, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(length=limit)
    )
    video_calls = (
        await mongo["video_call_metadata"].find({}, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(length=limit)
    )
    return {"conversations": conversations, "audio_calls": audio_calls, "video_calls": video_calls}
