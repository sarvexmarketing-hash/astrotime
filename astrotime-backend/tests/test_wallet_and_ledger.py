"""Tests for atomic PostgreSQL wallet mutations, negative balance prevention, and ledger consistency."""

from __future__ import annotations

from decimal import Decimal

import pytest
from sqlalchemy import select

from app.core.exceptions import AppError
from app.db.postgres import get_session_factory
from app.models.postgres.base import UserRole
from app.models.postgres.wallet import WalletTransaction
from app.services.wallet_service import credit_wallet_atomic, debit_wallet_atomic
from tests.conftest import create_test_user


@pytest.mark.asyncio
async def test_wallet_credit_debit_idempotency_and_ledger_consistency(clean_state):
    user, _, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("100.00"))
    factory = get_session_factory()

    async with factory() as db:
        w1, _, created1 = await credit_wallet_atomic(
            db,
            user_id=user.id,
            amount=Decimal("250.00"),
            purpose="WALLET_RECHARGE",
            idempotency_key="credit-idem-1",
        )
        await db.commit()
        assert created1 is True
        assert w1.balance == Decimal("350.00")

        # Duplicate idempotency key must not double-credit
        w2, _, created2 = await credit_wallet_atomic(
            db,
            user_id=user.id,
            amount=Decimal("250.00"),
            purpose="WALLET_RECHARGE",
            idempotency_key="credit-idem-1",
        )
        await db.commit()
        assert created2 is False
        assert w2.balance == Decimal("350.00")

        # Debit 125.00
        w3, _, debited = await debit_wallet_atomic(
            db,
            user_id=user.id,
            amount=Decimal("125.00"),
            purpose="CONSULTATION_CHAT",
            idempotency_key="debit-idem-1",
        )
        await db.commit()
        assert debited == Decimal("125.00")
        assert w3.balance == Decimal("225.00")

        # Over-debit must fail with INSUFFICIENT_BALANCE
        with pytest.raises(AppError) as exc_info:
            await debit_wallet_atomic(
                db,
                user_id=user.id,
                amount=Decimal("500.00"),
                purpose="CONSULTATION_CHAT",
                idempotency_key="debit-idem-fail",
            )
        assert exc_info.value.status_code == 402
        await db.rollback()

        rows = (
            await db.execute(
                select(WalletTransaction)
                .where(WalletTransaction.user_id == user.id)
                .order_by(WalletTransaction.created_at.asc())
            )
        ).scalars().all()
        assert len(rows) == 2
        assert rows[0].balance_before == Decimal("100.00")
        assert rows[0].balance_after == Decimal("350.00")
        assert rows[1].balance_before == Decimal("350.00")
        assert rows[1].balance_after == Decimal("225.00")
