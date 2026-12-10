"""Atomic PostgreSQL wallet service with row-level locking and immutable double-entry ledger."""

from __future__ import annotations

import uuid
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.models.postgres.base import LedgerEntryType
from app.models.postgres.wallet import Wallet, WalletTransaction


def _quantize(amount: Decimal) -> Decimal:
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def get_or_create_wallet(user_id: uuid.UUID, db: AsyncSession, lock: bool = False) -> Wallet:
    """Fetch user wallet, optionally acquiring a PostgreSQL row-level FOR UPDATE lock."""
    stmt = select(Wallet).where(Wallet.user_id == user_id)
    if lock:
        stmt = stmt.with_for_update()
    wallet = (await db.execute(stmt)).scalar_one_or_none()
    if wallet is None:
        wallet = Wallet(user_id=user_id, balance=Decimal("0.00"), locked_balance=Decimal("0.00"), currency="INR")
        db.add(wallet)
        await db.flush()
        if lock:
            wallet = (
                await db.execute(select(Wallet).where(Wallet.id == wallet.id).with_for_update())
            ).scalar_one()
    return wallet


async def credit_wallet_atomic(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    amount: Decimal,
    purpose: str,
    idempotency_key: str,
    reference_type: Optional[str] = None,
    reference_id: Optional[str] = None,
    description: Optional[str] = None,
) -> tuple[Wallet, WalletTransaction, bool]:
    """Atomically credit wallet inside caller's transaction; idempotent on idempotency_key."""
    amt = _quantize(Decimal(amount))
    if amt <= Decimal("0.00"):
        raise AppError("Credit amount must be positive.", status.HTTP_400_BAD_REQUEST, "INVALID_AMOUNT")

    existing_tx = (
        await db.execute(select(WalletTransaction).where(WalletTransaction.idempotency_key == idempotency_key))
    ).scalar_one_or_none()
    if existing_tx is not None:
        if existing_tx.user_id != user_id:
            raise AppError("Idempotency key belongs to another user.", status.HTTP_409_CONFLICT, "IDEMPOTENCY_CONFLICT")
        wallet = await get_or_create_wallet(user_id, db, lock=False)
        return wallet, existing_tx, False

    wallet = await get_or_create_wallet(user_id, db, lock=True)
    before = _quantize(Decimal(wallet.balance))
    after = _quantize(before + amt)
    wallet.balance = after
    wallet.version += 1

    tx = WalletTransaction(
        wallet_id=wallet.id,
        user_id=user_id,
        entry_type=LedgerEntryType.CREDIT,
        amount=amt,
        balance_before=before,
        balance_after=after,
        currency=wallet.currency,
        purpose=purpose,
        reference_type=reference_type,
        reference_id=reference_id,
        idempotency_key=idempotency_key,
        description=description,
    )
    db.add(tx)
    await db.flush()
    return wallet, tx, True


async def debit_wallet_atomic(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    amount: Decimal,
    purpose: str,
    idempotency_key: str,
    reference_type: Optional[str] = None,
    reference_id: Optional[str] = None,
    description: Optional[str] = None,
    allow_partial_up_to_balance: bool = False,
) -> tuple[Wallet, Optional[WalletTransaction], Decimal]:
    """Atomically debit wallet inside caller's transaction; prevents negative balances."""
    amt = _quantize(Decimal(amount))
    if amt <= Decimal("0.00"):
        raise AppError("Debit amount must be positive.", status.HTTP_400_BAD_REQUEST, "INVALID_AMOUNT")

    existing_tx = (
        await db.execute(select(WalletTransaction).where(WalletTransaction.idempotency_key == idempotency_key))
    ).scalar_one_or_none()
    if existing_tx is not None:
        if existing_tx.user_id != user_id:
            raise AppError("Idempotency key belongs to another user.", status.HTTP_409_CONFLICT, "IDEMPOTENCY_CONFLICT")
        wallet = await get_or_create_wallet(user_id, db, lock=False)
        return wallet, existing_tx, Decimal(existing_tx.amount)

    wallet = await get_or_create_wallet(user_id, db, lock=True)
    before = _quantize(Decimal(wallet.balance))
    if before < amt:
        if not allow_partial_up_to_balance:
            raise AppError("Insufficient wallet balance.", status.HTTP_402_PAYMENT_REQUIRED, "INSUFFICIENT_BALANCE")
        if before <= Decimal("0.00"):
            return wallet, None, Decimal("0.00")
        amt = before

    after = _quantize(before - amt)
    wallet.balance = after
    wallet.version += 1

    tx = WalletTransaction(
        wallet_id=wallet.id,
        user_id=user_id,
        entry_type=LedgerEntryType.DEBIT,
        amount=amt,
        balance_before=before,
        balance_after=after,
        currency=wallet.currency,
        purpose=purpose,
        reference_type=reference_type,
        reference_id=reference_id,
        idempotency_key=idempotency_key,
        description=description,
    )
    db.add(tx)
    await db.flush()
    return wallet, tx, amt
