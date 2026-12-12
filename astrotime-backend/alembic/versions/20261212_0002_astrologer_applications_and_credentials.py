"""Add User password_hash and astrologer_applications onboarding table.

Revision ID: 20261212_0002
Revises: 20261210_0001
Create Date: 2026-12-12 22:30:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "20261212_0002"
down_revision = "20261210_0001"
branch_labels = None
depends_on = None

_JSON = sa.JSON().with_variant(postgresql.JSONB(astext_type=None), "postgresql")


def upgrade() -> None:
    op.add_column("users", sa.Column("password_hash", sa.String(255), nullable=True))

    op.create_table(
        "astrologer_applications",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("application_code", sa.String(64), nullable=False, unique=True),
        sa.Column("user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("full_name", sa.String(255), nullable=False),
        sa.Column("display_name", sa.String(255), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("phone", sa.String(32), nullable=True),
        sa.Column("skills", _JSON, nullable=False, server_default="[]"),
        sa.Column("languages", _JSON, nullable=False, server_default="[]"),
        sa.Column("years_of_experience", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("bio", sa.Text(), nullable=True),
        sa.Column("location", sa.String(255), nullable=True),
        sa.Column("aadhaar_masked", sa.String(32), nullable=True),
        sa.Column("pan_masked", sa.String(32), nullable=True),
        sa.Column("bank_name", sa.String(255), nullable=True),
        sa.Column("account_holder_name", sa.String(255), nullable=True),
        sa.Column("account_number_masked", sa.String(64), nullable=True),
        sa.Column("ifsc_code", sa.String(32), nullable=True),
        sa.Column("upi_id", sa.String(255), nullable=True),
        sa.Column("avatar_data", sa.Text(), nullable=True),
        sa.Column("document_names", _JSON, nullable=False, server_default="[]"),
        sa.Column("certificate_names", _JSON, nullable=False, server_default="[]"),
        sa.Column("status", sa.String(32), nullable=False, server_default="SUBMITTED"),
        sa.Column("rejection_reason", sa.Text(), nullable=True),
        sa.Column("review_notes", sa.Text(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_astrologer_applications_application_code", "astrologer_applications", ["application_code"])
    op.create_index("ix_astrologer_applications_user_id", "astrologer_applications", ["user_id"])
    op.create_index("ix_astrologer_applications_email", "astrologer_applications", ["email"])
    op.create_index("ix_astrologer_applications_status", "astrologer_applications", ["status"])
    op.create_index("ix_astrologer_applications_submitted_at", "astrologer_applications", ["submitted_at"])


def downgrade() -> None:
    op.drop_index("ix_astrologer_applications_submitted_at", table_name="astrologer_applications")
    op.drop_index("ix_astrologer_applications_status", table_name="astrologer_applications")
    op.drop_index("ix_astrologer_applications_email", table_name="astrologer_applications")
    op.drop_index("ix_astrologer_applications_user_id", table_name="astrologer_applications")
    op.drop_index("ix_astrologer_applications_application_code", table_name="astrologer_applications")
    op.drop_table("astrologer_applications")
    op.drop_column("users", "password_hash")
