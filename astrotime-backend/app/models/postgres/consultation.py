"""PostgreSQL models for ConsultationBookings, AstrologerEarnings, Withdrawals, and Commissions."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, Enum, ForeignKey, Index, Integer, Numeric, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.postgres import Base
from app.models.postgres.base import (
    ConsultationState,
    ConsultationType,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
    WithdrawalStatus,
    utcnow,
)


class ConsultationBooking(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "consultation_bookings"

    customer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    astrologer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    consultation_type: Mapped[ConsultationType] = mapped_column(
        Enum(ConsultationType, native_enum=False, length=16), nullable=False
    )
    state: Mapped[ConsultationState] = mapped_column(
        Enum(ConsultationState, native_enum=False, length=32),
        default=ConsultationState.REQUESTED,
        nullable=False,
        index=True,
    )
    rate_per_minute: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    scheduled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    accepted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    billable_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    billed_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_charged: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)

    __table_args__ = (
        CheckConstraint("rate_per_minute >= 0", name="ck_booking_rate_non_negative"),
        CheckConstraint("total_charged >= 0", name="ck_booking_total_non_negative"),
        Index("ix_booking_customer_created", "customer_id", "created_at"),
        Index("ix_booking_astrologer_created", "astrologer_id", "created_at"),
    )


class AstrologerEarning(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "astrologer_earnings"

    astrologer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    consultation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("consultation_bookings.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
        index=True,
    )
    gross_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    commission_rate: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    platform_fee: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    net_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="AVAILABLE", nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class PayoutAccount(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "payout_accounts"

    astrologer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    account_type: Mapped[str] = mapped_column(String(32), nullable=False)  # BANK_ACCOUNT | UPI
    account_holder_name: Mapped[str] = mapped_column(String(255), nullable=False)
    account_number_masked: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    ifsc_code: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    upi_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class AstrologerWithdrawal(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "astrologer_withdrawals"

    astrologer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    payout_account_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("payout_accounts.id", ondelete="RESTRICT"), nullable=True
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR", nullable=False)
    status: Mapped[WithdrawalStatus] = mapped_column(
        Enum(WithdrawalStatus, native_enum=False, length=32),
        default=WithdrawalStatus.PENDING,
        nullable=False,
        index=True,
    )
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    gateway_payout_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    processed_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    __table_args__ = (CheckConstraint("amount > 0", name="ck_withdrawal_amount_positive"),)


class PlatformCommission(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "platform_commissions"

    consultation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("consultation_bookings.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
        index=True,
    )
    earning_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("astrologer_earnings.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )
    commission_rate: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    gross_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    commission_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class PaidChatCharge(UUIDPrimaryKeyMixin, Base):
    """Per-message or per-session paid chat billing ledger entry (defaults to ₹1/message)."""

    __tablename__ = "paid_chat_charges"

    consultation_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    astrologer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    message_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    billing_unit: Mapped[str] = mapped_column(String(32), default="per_message", nullable=False)
    gross_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    commission_rate: Mapped[Decimal] = mapped_column(Numeric(5, 4), default=Decimal("0.2000"), nullable=False)
    platform_fee: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    vendor_net_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR", nullable=False)
    payment_method: Mapped[str] = mapped_column(String(32), default="WALLET", nullable=False)
    payment_status: Mapped[str] = mapped_column(String(32), default="PAID", nullable=False, index=True)
    gateway_payment_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    __table_args__ = (
        CheckConstraint("gross_amount >= 0", name="ck_paid_chat_gross_non_negative"),
        CheckConstraint("platform_fee >= 0", name="ck_paid_chat_fee_non_negative"),
        CheckConstraint("vendor_net_amount >= 0", name="ck_paid_chat_vendor_non_negative"),
    )
