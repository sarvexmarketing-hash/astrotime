"""Astrologer directory, profile management, earnings, and withdrawals (/api/v1/astrologers)."""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.responses import ok
from app.core.security import get_current_user, require_roles
from app.db.postgres import get_db
from app.models.postgres.base import UserRole, WithdrawalStatus
from app.models.postgres.consultation import (
    AstrologerEarning,
    AstrologerWithdrawal,
    PayoutAccount,
)
from app.models.postgres.user import AstrologerProfile, AuditLog, User
from app.schemas.user import AstrologerStatusUpdateRequest, PayoutAccountCreateRequest, WithdrawalRequest

router = APIRouter(prefix="/astrologers", tags=["Astrologers"])


def _serialize_astrologer(profile: AstrologerProfile) -> dict:
    return {
        "id": str(profile.user_id),
        "profile_id": str(profile.id),
        "display_name": profile.display_name,
        "bio": profile.bio,
        "experience_years": profile.experience_years,
        "chat_rate_per_min": float(profile.chat_rate_per_min),
        "call_rate_per_min": float(profile.call_rate_per_min),
        "video_rate_per_min": float(profile.video_rate_per_min),
        "verification_status": profile.verification_status.value,
        "is_verified": profile.is_verified,
        "is_online": profile.is_online,
        "is_busy": profile.is_busy,
        "is_chat_enabled": profile.is_chat_enabled,
        "is_call_enabled": profile.is_call_enabled,
        "is_video_enabled": profile.is_video_enabled,
        "languages": profile.languages,
        "specializations": profile.specializations,
        "rating": float(profile.rating),
        "total_reviews": profile.total_reviews,
        "total_consultations": profile.total_consultations,
        "avatar_r2_key": profile.avatar_r2_key,
    }


@router.get("", summary="List verified astrologers with filtering and pagination")
async def list_astrologers(
    search: Optional[str] = Query(default=None, max_length=100),
    specialization: Optional[str] = Query(default=None, max_length=64),
    language: Optional[str] = Query(default=None, max_length=64),
    is_online: Optional[bool] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(AstrologerProfile).where(AstrologerProfile.is_verified.is_(True))
    if is_online is not None:
        stmt = stmt.where(AstrologerProfile.is_online.is_(is_online))
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(AstrologerProfile.display_name.ilike(pattern))

    rows = (await db.execute(stmt.order_by(AstrologerProfile.is_online.desc(), AstrologerProfile.rating.desc()))).scalars().all()

    if specialization:
        spec_lower = specialization.strip().lower()
        rows = [r for r in rows if any(spec_lower in str(s).lower() for s in (r.specializations or []))]
    if language:
        lang_lower = language.strip().lower()
        rows = [r for r in rows if any(lang_lower in str(l).lower() for l in (r.languages or []))]

    total = len(rows)
    start = (page - 1) * limit
    sliced = rows[start : start + limit]
    return ok([_serialize_astrologer(r) for r in sliced], meta={"page": page, "limit": limit, "total": total})


@router.get("/me/earnings", summary="Get authenticated astrologer earnings and withdrawal summary")
async def get_my_earnings(
    current_user: User = Depends(require_roles(UserRole.ASTROLOGER)),
    db: AsyncSession = Depends(get_db),
):
    gross_earned = (
        await db.execute(
            select(func.coalesce(func.sum(AstrologerEarning.net_amount), Decimal("0.00"))).where(
                AstrologerEarning.astrologer_id == current_user.id
            )
        )
    ).scalar_one()
    withdrawn = (
        await db.execute(
            select(func.coalesce(func.sum(AstrologerWithdrawal.amount), Decimal("0.00"))).where(
                AstrologerWithdrawal.astrologer_id == current_user.id,
                AstrologerWithdrawal.status == WithdrawalStatus.COMPLETED,
            )
        )
    ).scalar_one()
    pending = (
        await db.execute(
            select(func.coalesce(func.sum(AstrologerWithdrawal.amount), Decimal("0.00"))).where(
                AstrologerWithdrawal.astrologer_id == current_user.id,
                AstrologerWithdrawal.status.in_([WithdrawalStatus.PENDING, WithdrawalStatus.PROCESSING]),
            )
        )
    ).scalar_one()

    available = max(Decimal("0.00"), Decimal(gross_earned) - Decimal(withdrawn) - Decimal(pending))
    earnings_rows = (
        await db.execute(
            select(AstrologerEarning)
            .where(AstrologerEarning.astrologer_id == current_user.id)
            .order_by(AstrologerEarning.created_at.desc())
            .limit(50)
        )
    ).scalars().all()
    withdrawals = (
        await db.execute(
            select(AstrologerWithdrawal)
            .where(AstrologerWithdrawal.astrologer_id == current_user.id)
            .order_by(AstrologerWithdrawal.created_at.desc())
            .limit(50)
        )
    ).scalars().all()

    return ok(
        {
            "earnings": {
                "total_earned": float(gross_earned),
                "available_balance": float(available),
                "withdrawn_amount": float(withdrawn),
                "pending_payout_amount": float(pending),
            },
            "commissions": [
                {
                    "id": str(e.id),
                    "consultation_id": str(e.consultation_id),
                    "gross_amount": float(e.gross_amount),
                    "commission_rate": float(e.commission_rate),
                    "platform_fee": float(e.platform_fee),
                    "net_amount": float(e.net_amount),
                    "created_at": e.created_at.isoformat(),
                }
                for e in earnings_rows
            ],
            "withdrawals": [
                {
                    "id": str(w.id),
                    "amount": float(w.amount),
                    "status": w.status.value,
                    "created_at": w.created_at.isoformat(),
                }
                for w in withdrawals
            ],
        }
    )


@router.put("/me/status", summary="Update astrologer availability, rates, and profile")
async def update_astrologer_status(
    payload: AstrologerStatusUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.ASTROLOGER)),
    db: AsyncSession = Depends(get_db),
):
    profile = (
        await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == current_user.id))
    ).scalar_one_or_none()
    if profile is None:
        raise AppError("Astrologer profile not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    updates = payload.model_dump(exclude_none=True)
    if updates.get("is_online") and not profile.is_verified:
        raise AppError("Account must be verified by admin before going online.", status.HTTP_403_FORBIDDEN, "NOT_VERIFIED")

    for field, value in updates.items():
        setattr(profile, field, value)
    await db.commit()
    await db.refresh(profile)
    return ok(_serialize_astrologer(profile))


@router.get("/me/payout-accounts", summary="List payout accounts for authenticated astrologer")
async def list_payout_accounts(
    current_user: User = Depends(require_roles(UserRole.ASTROLOGER)),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(select(PayoutAccount).where(PayoutAccount.astrologer_id == current_user.id))
    ).scalars().all()
    return ok(
        [
            {
                "id": str(r.id),
                "account_type": r.account_type,
                "account_holder_name": r.account_holder_name,
                "account_number_masked": r.account_number_masked,
                "ifsc_code": r.ifsc_code,
                "upi_id": r.upi_id,
                "is_primary": r.is_primary,
                "is_verified": r.is_verified,
            }
            for r in rows
        ]
    )


@router.post("/me/payout-accounts", status_code=status.HTTP_201_CREATED, summary="Register a masked bank or UPI payout account")
async def add_payout_account(
    payload: PayoutAccountCreateRequest,
    current_user: User = Depends(require_roles(UserRole.ASTROLOGER)),
    db: AsyncSession = Depends(get_db),
):
    if payload.account_type == "BANK_ACCOUNT" and (not payload.account_number or not payload.ifsc_code):
        raise AppError("Bank account number and IFSC code are required.", status.HTTP_400_BAD_REQUEST, "INVALID_ACCOUNT")
    if payload.account_type == "UPI" and not payload.upi_id:
        raise AppError("UPI ID is required.", status.HTTP_400_BAD_REQUEST, "INVALID_ACCOUNT")

    masked = None
    if payload.account_number:
        masked = f"{'*' * max(0, len(payload.account_number) - 4)}{payload.account_number[-4:]}"

    account = PayoutAccount(
        astrologer_id=current_user.id,
        account_type=payload.account_type,
        account_holder_name=payload.account_holder_name,
        account_number_masked=masked,
        ifsc_code=payload.ifsc_code.upper() if payload.ifsc_code else None,
        upi_id=payload.upi_id,
    )
    db.add(account)
    await db.commit()
    await db.refresh(account)
    return ok(
        {
            "id": str(account.id),
            "account_type": account.account_type,
            "account_holder_name": account.account_holder_name,
            "account_number_masked": account.account_number_masked,
            "ifsc_code": account.ifsc_code,
            "upi_id": account.upi_id,
        }
    )


@router.post("/me/withdrawals", status_code=status.HTTP_201_CREATED, summary="Request an idempotent payout withdrawal")
async def request_withdrawal(
    payload: WithdrawalRequest,
    current_user: User = Depends(require_roles(UserRole.ASTROLOGER)),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    if payload.amount < Decimal(str(settings.MIN_WITHDRAWAL_AMOUNT)):
        raise AppError(
            f"Minimum withdrawal amount is {settings.MIN_WITHDRAWAL_AMOUNT}.",
            status.HTTP_400_BAD_REQUEST,
            "BELOW_MINIMUM_WITHDRAWAL",
        )

    existing = (
        await db.execute(
            select(AstrologerWithdrawal).where(AstrologerWithdrawal.idempotency_key == payload.idempotency_key)
        )
    ).scalar_one_or_none()
    if existing is not None:
        if existing.astrologer_id != current_user.id:
            raise AppError("Idempotency key conflict.", status.HTTP_409_CONFLICT, "IDEMPOTENCY_CONFLICT")
        return ok({"id": str(existing.id), "amount": float(existing.amount), "status": existing.status.value})

    # Lock astrologer earnings rows to compute authoritative available balance atomically
    await db.execute(
        select(AstrologerEarning).where(AstrologerEarning.astrologer_id == current_user.id).with_for_update()
    )
    gross = (
        await db.execute(
            select(func.coalesce(func.sum(AstrologerEarning.net_amount), Decimal("0.00"))).where(
                AstrologerEarning.astrologer_id == current_user.id
            )
        )
    ).scalar_one()
    reserved = (
        await db.execute(
            select(func.coalesce(func.sum(AstrologerWithdrawal.amount), Decimal("0.00"))).where(
                AstrologerWithdrawal.astrologer_id == current_user.id,
                AstrologerWithdrawal.status != WithdrawalStatus.REJECTED,
            )
        )
    ).scalar_one()
    available = Decimal(gross) - Decimal(reserved)
    if payload.amount > available:
        raise AppError("Insufficient available earnings for withdrawal.", status.HTTP_400_BAD_REQUEST, "INSUFFICIENT_EARNINGS")

    payout_account_uuid = None
    if payload.payout_account_id:
        try:
            payout_account_uuid = uuid.UUID(payload.payout_account_id)
        except ValueError as exc:
            raise AppError("Invalid payout_account_id.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc
        acct = (
            await db.execute(
                select(PayoutAccount).where(
                    PayoutAccount.id == payout_account_uuid, PayoutAccount.astrologer_id == current_user.id
                )
            )
        ).scalar_one_or_none()
        if acct is None:
            raise AppError("Payout account not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    withdrawal = AstrologerWithdrawal(
        astrologer_id=current_user.id,
        payout_account_id=payout_account_uuid,
        amount=payload.amount,
        status=WithdrawalStatus.PENDING,
        idempotency_key=payload.idempotency_key,
    )
    db.add(withdrawal)
    db.add(
        AuditLog(
            actor_id=current_user.id,
            actor_role=current_user.role.value,
            action="WITHDRAWAL_REQUESTED",
            resource_type="astrologer_withdrawal",
            resource_id=str(withdrawal.id),
            details={"amount": str(payload.amount)},
        )
    )
    await db.commit()
    await db.refresh(withdrawal)
    return ok({"id": str(withdrawal.id), "amount": float(withdrawal.amount), "status": withdrawal.status.value})


@router.get("/{astrologer_id}", summary="Get public profile for a verified astrologer")
async def get_astrologer_by_id(astrologer_id: str, db: AsyncSession = Depends(get_db)):
    try:
        uid = uuid.UUID(astrologer_id)
    except ValueError as exc:
        raise AppError("Invalid astrologer ID.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    profile = (
        await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == uid))
    ).scalar_one_or_none()
    if profile is None:
        raise AppError("Astrologer not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    return ok(_serialize_astrologer(profile))
