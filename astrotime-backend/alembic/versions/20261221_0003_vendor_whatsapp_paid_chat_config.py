"""Add vendor WhatsApp/business/address/audit timestamps, user preferred_language, and paid_chat_charges table.

Revision ID: 20261221_0003
Revises: 20261212_0002
Create Date: 2026-12-21 10:15:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "20261221_0003"
down_revision = "20261212_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("preferred_language", sa.String(16), nullable=False, server_default="en"),
    )

    op.add_column("astrologer_profiles", sa.Column("whatsapp_number", sa.String(32), nullable=True))
    op.add_column("astrologer_profiles", sa.Column("business_name", sa.String(255), nullable=True))
    op.add_column("astrologer_profiles", sa.Column("address", sa.Text(), nullable=True))
    op.add_column("astrologer_profiles", sa.Column("location", sa.String(255), nullable=True))
    op.add_column("astrologer_profiles", sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("astrologer_profiles", sa.Column("suspended_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("astrologer_profiles", sa.Column("rejection_reason", sa.Text(), nullable=True))

    op.add_column("astrologer_applications", sa.Column("whatsapp_number", sa.String(32), nullable=True))
    op.add_column("astrologer_applications", sa.Column("business_name", sa.String(255), nullable=True))
    op.add_column("astrologer_applications", sa.Column("address", sa.Text(), nullable=True))

    op.create_table(
        "paid_chat_charges",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("consultation_id", sa.String(128), nullable=False),
        sa.Column("customer_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("astrologer_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("message_id", sa.String(128), nullable=True),
        sa.Column("billing_unit", sa.String(32), nullable=False, server_default="per_message"),
        sa.Column("gross_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("commission_rate", sa.Numeric(5, 4), nullable=False, server_default="0.2000"),
        sa.Column("platform_fee", sa.Numeric(12, 2), nullable=False),
        sa.Column("vendor_net_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("currency", sa.String(8), nullable=False, server_default="INR"),
        sa.Column("payment_method", sa.String(32), nullable=False, server_default="WALLET"),
        sa.Column("payment_status", sa.String(32), nullable=False, server_default="PAID"),
        sa.Column("gateway_payment_id", sa.String(128), nullable=True),
        sa.Column("idempotency_key", sa.String(128), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("gross_amount >= 0", name="ck_paid_chat_gross_non_negative"),
        sa.CheckConstraint("platform_fee >= 0", name="ck_paid_chat_fee_non_negative"),
        sa.CheckConstraint("vendor_net_amount >= 0", name="ck_paid_chat_vendor_non_negative"),
    )
    op.create_index("ix_paid_chat_charges_consultation_id", "paid_chat_charges", ["consultation_id"])
    op.create_index("ix_paid_chat_charges_customer_id", "paid_chat_charges", ["customer_id"])
    op.create_index("ix_paid_chat_charges_astrologer_id", "paid_chat_charges", ["astrologer_id"])
    op.create_index("ix_paid_chat_charges_message_id", "paid_chat_charges", ["message_id"])
    op.create_index("ix_paid_chat_charges_payment_status", "paid_chat_charges", ["payment_status"])
    op.create_index("ix_paid_chat_charges_created_at", "paid_chat_charges", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_paid_chat_charges_created_at", table_name="paid_chat_charges")
    op.drop_index("ix_paid_chat_charges_payment_status", table_name="paid_chat_charges")
    op.drop_index("ix_paid_chat_charges_message_id", table_name="paid_chat_charges")
    op.drop_index("ix_paid_chat_charges_astrologer_id", table_name="paid_chat_charges")
    op.drop_index("ix_paid_chat_charges_customer_id", table_name="paid_chat_charges")
    op.drop_index("ix_paid_chat_charges_consultation_id", table_name="paid_chat_charges")
    op.drop_table("paid_chat_charges")

    op.drop_column("astrologer_applications", "address")
    op.drop_column("astrologer_applications", "business_name")
    op.drop_column("astrologer_applications", "whatsapp_number")

    op.drop_column("astrologer_profiles", "rejection_reason")
    op.drop_column("astrologer_profiles", "suspended_at")
    op.drop_column("astrologer_profiles", "approved_at")
    op.drop_column("astrologer_profiles", "location")
    op.drop_column("astrologer_profiles", "address")
    op.drop_column("astrologer_profiles", "business_name")
    op.drop_column("astrologer_profiles", "whatsapp_number")

    op.drop_column("users", "preferred_language")
