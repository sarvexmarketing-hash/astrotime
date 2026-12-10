"""Wallet and immutable financial ledger endpoints (/api/v1/wallet)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import ok
from app.core.security import get_current_user
from app.db.postgres import get_db
from app.models.postgres.user import User
from app.models.postgres.wallet import WalletTransaction
from app.services.wallet_service import get_or_create_wallet

router = APIRouter(prefix="/wallet", tags=["Wallet"])


@router.get("", summary="Get authenticated user's wallet balance (read-only)")
async def get_wallet(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    wallet = await get_or_create_wallet(current_user.id, db, lock=False)
    await db.commit()
    return ok(
        {
            "id": str(wallet.id),
            "user_id": str(wallet.user_id),
            "balance": float(wallet.balance),
            "locked_balance": float(wallet.locked_balance),
            "currency": wallet.currency,
            "updated_at": wallet.updated_at.isoformat(),
        }
    )


@router.get("/transactions", summary="Get paginated wallet ledger history")
async def list_wallet_transactions(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    offset = (page - 1) * limit
    total = (
        await db.execute(
            select(func.count(WalletTransaction.id)).where(WalletTransaction.user_id == current_user.id)
        )
    ).scalar_one()
    rows = (
        await db.execute(
            select(WalletTransaction)
            .where(WalletTransaction.user_id == current_user.id)
            .order_by(WalletTransaction.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ).scalars().all()

    items = [
        {
            "id": str(r.id),
            "wallet_id": str(r.wallet_id),
            "entry_type": r.entry_type.value,
            "amount": float(r.amount),
            "balance_before": float(r.balance_before),
            "balance_after": float(r.balance_after),
            "currency": r.currency,
            "purpose": r.purpose,
            "reference_type": r.reference_type,
            "reference_id": r.reference_id,
            "description": r.description,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
    return ok(items, meta={"page": page, "limit": limit, "total": int(total)})
