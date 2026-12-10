"""Tests for Railway production configuration safety guards."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_production_config_fails_fast_on_unsafe_settings():
    with pytest.raises(ValidationError):
        Settings(
            APP_ENV="production",
            DEBUG=False,
            JWT_SECRET="dev-only-insecure-secret",
            RAZORPAY_MODE="test",
        )

    with pytest.raises(ValidationError):
        Settings(
            APP_ENV="production",
            DEBUG=False,
            JWT_SECRET="a" * 48,
            RAZORPAY_MODE="test",
            RAZORPAY_KEY_ID="rzp_live_123",
            RAZORPAY_KEY_SECRET="sec",
            RAZORPAY_WEBHOOK_SECRET="whsec",
            FIREBASE_PROJECT_ID="proj",
        )


def test_railway_postgres_url_normalization():
    s = Settings(
        APP_ENV="development",
        DATABASE_URL="postgres://user:pass@postgres.railway.internal:5432/railway",
    )
    assert s.DATABASE_URL.startswith("postgresql+asyncpg://")
    assert s.sync_database_url.startswith("postgresql+psycopg2://")
