"""Admin dashboard, moderation, analytics, monitoring, and audit endpoints (/api/v1/admin)."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.responses import ok
from app.core.security import require_roles
from app.db.postgres import get_db
from app.models.postgres.base import UserRole, WithdrawalStatus
from app.models.postgres.consultation import (
    AstrologerWithdrawal,
    ConsultationBooking,
    PlatformCommission,
)
from app.models.postgres.order import PlatformConfig
from app.models.postgres.payment import Payment, Refund
from app.models.postgres.user import AstrologerProfile, AuditLog, User
from app.models.postgres.wallet import Wallet
from app.schemas.astrology import (
    AdminAstrologerVerifyRequest,
    AdminUserStatusRequest,
    PlatformConfigUpdateRequest,
)
from app.schemas.chat import NotificationBroadcastRequest
from app.schemas.payment import RefundCreateRequest
from app.services.admin_service import (
    broadcast_admin_notification,
    get_revenue_analytics,
    monitor_sessions_mongo,
    update_user_status,
    upsert_platform_config,
    verify_astrologer,
)
from app.services.razorpay_service import process_refund

admin_guard = require_roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(admin_guard)])


@router.get("/analytics", summary="Platform revenue, commission, and consultation analytics")
async def analytics(db: AsyncSession = Depends(get_db)):
    return ok(await get_revenue_analytics(db))


@router.get("/users", summary="List platform users with pagination")
async def list_users(
    role: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User)
    count_stmt = select(func.count(User.id))
    if role:
        r_enum = UserRole(role.upper())
        stmt = stmt.where(User.role == r_enum)
        count_stmt = count_stmt.where(User.role == r_enum)

    total = (await db.execute(count_stmt)).scalar_one()
    rows = (
        await db.execute(stmt.order_by(User.created_at.desc()).offset((page - 1) * limit).limit(limit))
    ).scalars().all()
    items = [
        {
            "id": str(u.id),
            "email": u.email,
            "phone": u.phone,
            "full_name": u.full_name,
            "role": u.role.value,
            "status": u.status.value,
            "is_verified": u.is_verified,
            "created_at": u.created_at.isoformat(),
        }
        for u in rows
    ]
    return ok(items, meta={"page": page, "limit": limit, "total": int(total)})


@router.put("/users/{user_id}/status", summary="Suspend or reactivate a user account")
async def set_user_status(
    user_id: str,
    payload: AdminUserStatusRequest,
    current_user: User = Depends(admin_guard),
    db: AsyncSession = Depends(get_db),
):
    target = await update_user_status(user_id, payload.status, payload.reason, current_user, db)
    return ok({"id": str(target.id), "status": target.status.value, "suspended_reason": target.suspended_reason})


@router.get("/astrologers", summary="List all astrologer profiles including pending approvals")
async def list_astrologers_admin(
    verification_status: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(AstrologerProfile)
    if verification_status:
        stmt = stmt.where(AstrologerProfile.verification_status == verification_status.upper())
    rows = (
        await db.execute(stmt.order_by(AstrologerProfile.created_at.desc()).offset((page - 1) * limit).limit(limit))
    ).scalars().all()
    return ok(
        [
            {
                "id": str(p.user_id),
                "profile_id": str(p.id),
                "display_name": p.display_name,
                "verification_status": p.verification_status.value,
                "is_verified": p.is_verified,
                "is_online": p.is_online,
                "chat_rate_per_min": float(p.chat_rate_per_min),
                "call_rate_per_min": float(p.call_rate_per_min),
                "total_consultations": p.total_consultations,
            }
            for p in rows
        ],
        meta={"page": page, "limit": limit},
    )


@router.put("/astrologers/{astrologer_id}/verify", summary="Approve, reject, or review an astrologer")
async def verify_astrologer_admin(
    astrologer_id: str,
    payload: AdminAstrologerVerifyRequest,
    current_user: User = Depends(admin_guard),
    db: AsyncSession = Depends(get_db),
):
    p = await verify_astrologer(astrologer_id, payload.verification_status, payload.notes, current_user, db)
    return ok({"id": str(p.user_id), "verification_status": p.verification_status.value, "is_verified": p.is_verified})


@router.get("/payments", summary="Monitor platform payments")
async def list_payments_admin(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(Payment).order_by(Payment.created_at.desc()).offset((page - 1) * limit).limit(limit))
    ).scalars().all()
    return ok(
        [
            {
                "id": str(r.id),
                "user_id": str(r.user_id),
                "amount": float(r.amount),
                "currency": r.currency,
                "purpose": r.purpose,
                "status": r.status.value,
                "gateway_order_id": r.gateway_order_id,
                "gateway_payment_id": r.gateway_payment_id,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        meta={"page": page, "limit": limit},
    )


@router.post("/refunds", summary="Issue a refund via Razorpay and reconcile ledger")
async def admin_refund(
    payload: RefundCreateRequest,
    current_user: User = Depends(admin_guard),
    db: AsyncSession = Depends(get_db),
):
    return ok(await process_refund(current_user, payload, db))


@router.get("/refunds", summary="List platform refunds")
async def list_refunds_admin(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(Refund).order_by(Refund.created_at.desc()).offset((page - 1) * limit).limit(limit))
    ).scalars().all()
    return ok(
        [
            {
                "id": str(r.id),
                "payment_id": str(r.payment_id),
                "user_id": str(r.user_id),
                "amount": float(r.amount),
                "status": r.status,
                "reason": r.reason,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        meta={"page": page, "limit": limit},
    )


@router.get("/wallets", summary="Monitor user wallet balances")
async def list_wallets_admin(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(Wallet).order_by(Wallet.balance.desc()).offset((page - 1) * limit).limit(limit))
    ).scalars().all()
    return ok(
        [
            {
                "id": str(w.id),
                "user_id": str(w.user_id),
                "balance": float(w.balance),
                "locked_balance": float(w.locked_balance),
                "currency": w.currency,
                "updated_at": w.updated_at.isoformat(),
            }
            for w in rows
        ],
        meta={"page": page, "limit": limit},
    )


@router.get("/commissions", summary="Commission report across settled consultations")
async def list_commissions_admin(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(PlatformCommission).order_by(PlatformCommission.created_at.desc()).offset((page - 1) * limit).limit(limit)
        )
    ).scalars().all()
    return ok(
        [
            {
                "id": str(c.id),
                "consultation_id": str(c.consultation_id),
                "gross_amount": float(c.gross_amount),
                "commission_rate": float(c.commission_rate),
                "commission_amount": float(c.commission_amount),
                "created_at": c.created_at.isoformat(),
            }
            for c in rows
        ],
        meta={"page": page, "limit": limit},
    )


@router.get("/withdrawals", summary="List astrologer withdrawal requests")
async def list_withdrawals_admin(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(AstrologerWithdrawal).order_by(AstrologerWithdrawal.created_at.desc()).limit(100))).scalars().all()
    return ok(
        [
            {
                "id": str(w.id),
                "astrologer_id": str(w.astrologer_id),
                "amount": float(w.amount),
                "status": w.status.value,
                "created_at": w.created_at.isoformat(),
            }
            for w in rows
        ]
    )


@router.put("/withdrawals/{withdrawal_id}/status", summary="Approve/complete or reject an astrologer withdrawal")
async def update_withdrawal_status(
    withdrawal_id: str,
    new_status: str = Query(..., pattern="^(PROCESSING|COMPLETED|REJECTED)$"),
    current_user: User = Depends(admin_guard),
    db: AsyncSession = Depends(get_db),
):
    try:
        wid = uuid.UUID(withdrawal_id)
    except ValueError as exc:
        raise AppError("Invalid withdrawal_id.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc
    w = (await db.execute(select(AstrologerWithdrawal).where(AstrologerWithdrawal.id == wid))).scalar_one_or_none()
    if w is None:
        raise AppError("Withdrawal not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    w.status = WithdrawalStatus(new_status)
    w.processed_by = current_user.id
    db.add(
        AuditLog(
            actor_id=current_user.id,
            actor_role=current_user.role.value,
            action=f"WITHDRAWAL_{new_status}",
            resource_type="astrologer_withdrawal",
            resource_id=str(w.id),
        )
    )
    await db.commit()
    return ok({"id": str(w.id), "status": w.status.value})


@router.get("/consultations", summary="Monitor consultations")
async def monitor_consultations(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(ConsultationBooking).order_by(ConsultationBooking.created_at.desc()).offset((page - 1) * limit).limit(limit)
        )
    ).scalars().all()
    return ok(
        [
            {
                "id": str(b.id),
                "customer_id": str(b.customer_id),
                "astrologer_id": str(b.astrologer_id),
                "type": b.consultation_type.value,
                "state": b.state.value,
                "total_charged": float(b.total_charged),
                "created_at": b.created_at.isoformat(),
            }
            for b in rows
        ],
        meta={"page": page, "limit": limit},
    )


@router.get("/sessions/monitor", summary="Monitor MongoDB chat and call sessions")
async def monitor_communication_sessions(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
):
    return ok(await monitor_sessions_mongo(page=page, limit=limit))


@router.get("/config", summary="List platform configuration keys")
async def list_configs(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(PlatformConfig))).scalars().all()
    return ok({r.key: r.value for r in rows})


@router.put("/config/{key}", summary="Update a platform configuration entry")
async def set_config(
    key: str,
    payload: PlatformConfigUpdateRequest,
    current_user: User = Depends(admin_guard),
    db: AsyncSession = Depends(get_db),
):
    cfg = await upsert_platform_config(key, payload.value, current_user, db)
    return ok({"key": cfg.key, "value": cfg.value})


@router.post("/notifications/broadcast", summary="Broadcast notification to users")
async def broadcast(
    payload: NotificationBroadcastRequest,
    current_user: User = Depends(admin_guard),
    db: AsyncSession = Depends(get_db),
):
    sent = await broadcast_admin_notification(
        payload.title, payload.body, payload.target_role, payload.data, current_user, db
    )
    return ok({"queued_recipients": sent})


@router.get("/audit-logs", summary="Query immutable admin & security audit logs")
async def list_audit_logs(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).offset((page - 1) * limit).limit(limit))
    ).scalars().all()
    return ok(
        [
            {
                "id": str(a.id),
                "actor_id": str(a.actor_id) if a.actor_id else None,
                "actor_role": a.actor_role,
                "action": a.action,
                "resource_type": a.resource_type,
                "resource_id": a.resource_id,
                "details": a.details,
                "created_at": a.created_at.isoformat(),
            }
            for a in rows
        ],
        meta={"page": page, "limit": limit},
    )
