"""Tests for Railway production, database, Alembic, and startup configuration safety guards."""

from __future__ import annotations

import configparser
from pathlib import Path

import pytest
from pydantic import ValidationError
from sqlalchemy.engine import make_url

from app.core.config import Settings, get_settings, redact_url
from app.core.startup_check import run_startup_validation

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _valid_prod_kwargs(**overrides):
    base = {
        "APP_ENV": "production",
        "DEBUG": False,
        "DATABASE_URL": "postgresql://postgres:super_secret_pw@postgres.railway.internal:5432/railway",
        "MONGODB_URI": "mongodb://mongo:super_secret_pw@mongodb.railway.internal:27017/astrotime",
        "REDIS_URL": "redis://default:super_secret_pw@redis.railway.internal:6379/0",
        "JWT_SECRET": "a" * 48,
        "RAZORPAY_MODE": "live",
        "RAZORPAY_KEY_ID": "rzp_live_123",
        "RAZORPAY_KEY_SECRET": "sec",
        "RAZORPAY_WEBHOOK_SECRET": "whsec",
        "FIREBASE_PROJECT_ID": "astrotime-19307",
    }
    base.update(overrides)
    return base


def test_production_config_fails_fast_on_unsafe_settings():
    with pytest.raises(ValidationError):
        Settings(
            APP_ENV="production",
            DEBUG=False,
            JWT_SECRET="dev-only-insecure-secret",
            RAZORPAY_MODE="test",
        )

    with pytest.raises(ValidationError):
        Settings(**_valid_prod_kwargs(RAZORPAY_MODE="test"))


def test_deployed_runtime_rejects_missing_or_localhost_databases(monkeypatch):
    for var in ("DATABASE_URL", "DATABASE_PRIVATE_URL", "POSTGRES_URL", "POSTGRESQL_URL", "PGHOST"):
        monkeypatch.delenv(var, raising=False)

    # Missing DATABASE_URL fails fast even in staging
    with pytest.raises(ValidationError, match="DATABASE_URL"):
        Settings(
            APP_ENV="staging",
            MONGODB_URI="mongodb://mongo.railway.internal:27017/astrotime",
            REDIS_URL="redis://redis.railway.internal:6379/0",
        )

    # SQLite forbidden in deployed runtime
    with pytest.raises(ValidationError, match="PostgreSQL URL"):
        Settings(**_valid_prod_kwargs(DATABASE_URL="sqlite+aiosqlite:///./prod.db"))

    # Localhost PostgreSQL rejected in production/staging
    with pytest.raises(ValidationError, match="localhost/loopback"):
        Settings(**_valid_prod_kwargs(DATABASE_URL="postgresql://user:pass@localhost:5432/astrotime"))

    with pytest.raises(ValidationError, match="localhost/loopback"):
        Settings(**_valid_prod_kwargs(DATABASE_URL="postgresql://user:pass@127.0.0.1:5432/astrotime"))

    with pytest.raises(ValidationError, match="localhost/loopback"):
        Settings(**_valid_prod_kwargs(MONGODB_URI="mongodb://127.0.0.1:27017/astrotime"))

    with pytest.raises(ValidationError, match="localhost/loopback"):
        Settings(**_valid_prod_kwargs(REDIS_URL="redis://localhost:6379/0"))

    # Railway env marker rejects localhost even if APP_ENV defaults to development
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "production")
    with pytest.raises(ValidationError, match="DATABASE_URL"):
        Settings(APP_ENV="development")


def test_railway_postgres_url_normalization_and_ssl_compatibility():
    s = Settings(
        APP_ENV="development",
        DATABASE_URL="postgres://user:secret_pass@postgres.railway.internal:5432/railway?sslmode=require",
    )
    assert s.DATABASE_URL.startswith("postgresql+asyncpg://")
    assert s.sync_database_url.startswith("postgresql+psycopg2://")
    assert "sslmode=require" in s.sync_database_url

    async_url, connect_args = s.async_engine_target()
    assert async_url.startswith("postgresql+asyncpg://")
    assert "sslmode" not in async_url
    assert connect_args == {"ssl": "require"}

    # Validate SQLAlchemy parses both URLs cleanly
    assert make_url(async_url).drivername == "postgresql+asyncpg"
    assert make_url(s.sync_database_url).drivername == "postgresql+psycopg2"


def test_railway_env_aliases_resolved(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("DATABASE_PRIVATE_URL", "postgresql://pguser:pgpass@postgres.railway.internal:5432/railway")
    monkeypatch.setenv("MONGO_URL", "mongodb://mongouser:mongopass@mongodb.railway.internal:27017/astrotime")
    monkeypatch.setenv("REDIS_PRIVATE_URL", "redis://default:redispass@redis.railway.internal:6379/0")
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "production")

    s = Settings(APP_ENV="staging")
    assert s.DATABASE_URL == "postgresql+asyncpg://pguser:pgpass@postgres.railway.internal:5432/railway"
    assert s.sync_database_url == "postgresql+psycopg2://pguser:pgpass@postgres.railway.internal:5432/railway"
    assert "mongodb.railway.internal" in s.MONGODB_URI
    assert "redis.railway.internal" in s.REDIS_URL


def test_alembic_ini_has_no_localhost_fallback():
    parser = configparser.ConfigParser()
    parser.read(BACKEND_ROOT / "alembic.ini")
    assert parser["alembic"].get("sqlalchemy.url", "").strip() == ""


def test_redact_url_hides_credentials():
    redacted = redact_url("postgresql+psycopg2://admin:TopSecret123!@postgres.railway.internal:5432/railway")
    assert "TopSecret123!" not in redacted
    assert "admin:***@postgres.railway.internal:5432/railway" in redacted


def test_startup_check_fails_safely_without_leaking_secrets(monkeypatch, caplog):
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "production")
    monkeypatch.setenv("APP_ENV", "staging")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_PRIVATE_URL", raising=False)
    monkeypatch.delenv("POSTGRES_URL", raising=False)
    monkeypatch.delenv("POSTGRESQL_URL", raising=False)
    monkeypatch.delenv("PGHOST", raising=False)
    monkeypatch.setenv("MONGODB_URI", "mongodb://mongo:SecretMongoPass@mongodb.railway.internal:27017/astrotime")
    monkeypatch.setenv("REDIS_URL", "redis://default:SecretRedisPass@redis.railway.internal:6379/0")
    get_settings.cache_clear()

    code = run_startup_validation(require_all_databases=True)
    assert code == 1
    assert "SecretMongoPass" not in caplog.text
    assert "SecretRedisPass" not in caplog.text

    monkeypatch.setenv("DATABASE_URL", "postgresql://pg:SecretPgPass@postgres.railway.internal:5432/railway")
    get_settings.cache_clear()
    code_ok = run_startup_validation(require_all_databases=True, check_connectivity=False)
    assert code_ok == 0
    assert "SecretPgPass" not in caplog.text
    get_settings.cache_clear()


def test_localhost_source_identified_and_dotenv_disabled_on_railway(monkeypatch, tmp_path):
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "production")
    monkeypatch.setenv("DATABASE_URL", "postgresql://postgres:SecretPg@localhost:5432/astrotime")
    monkeypatch.setenv("MONGODB_URI", "mongodb://mongo:SecretMg@mongodb.railway.internal:27017/astrotime")
    monkeypatch.setenv("REDIS_URL", "redis://default:SecretRd@redis.railway.internal:6379/0")

    with pytest.raises(ValidationError) as exc_info:
        Settings(APP_ENV="staging")
    err_msg = str(exc_info.value)
    assert "source=env:DATABASE_URL" in err_msg
    assert "host=localhost" in err_msg
    assert "SecretPg" not in err_msg

    # Test PGHOST=localhost source attribution
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_PRIVATE_URL", raising=False)
    monkeypatch.setenv("PGHOST", "127.0.0.1")
    monkeypatch.setenv("PGUSER", "postgres")
    monkeypatch.setenv("PGDATABASE", "astrotime")
    with pytest.raises(ValidationError) as pg_exc:
        Settings(APP_ENV="staging")
    assert "source=env:PGHOST/PGUSER/PGDATABASE" in str(pg_exc.value)
    assert "host=127.0.0.1" in str(pg_exc.value)


def test_pre_migration_connectivity_check_runs_on_valid_db(monkeypatch, tmp_path):
    from sqlalchemy import create_engine, text
    from app.core.startup_check import inspect_postgres_schema

    db_file = tmp_path / "preflight.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.delenv("RAILWAY_ENVIRONMENT", raising=False)
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file}")
    get_settings.cache_clear()

    # 1. Empty database passes preflight cleanly
    info_empty = inspect_postgres_schema(f"sqlite:///{db_file}")
    assert info_empty["table_count"] == 0
    assert info_empty["alembic_revisions"] == []
    assert run_startup_validation(require_all_databases=False, check_connectivity=True) == 0

    # 2. Existing table WITHOUT alembic_version aborts safely to avoid duplicate table creation
    eng = create_engine(f"sqlite:///{db_file}")
    with eng.begin() as conn:
        conn.execute(text("CREATE TABLE users (id TEXT PRIMARY KEY)"))
    eng.dispose()
    assert run_startup_validation(require_all_databases=False, check_connectivity=True) == 1

    # 3. With alembic_version present, preflight inspects revision cleanly and passes
    eng = create_engine(f"sqlite:///{db_file}")
    with eng.begin() as conn:
        conn.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL PRIMARY KEY)"))
        conn.execute(text("INSERT INTO alembic_version (version_num) VALUES ('20261210_0001')"))
    eng.dispose()
    info_versioned = inspect_postgres_schema(f"sqlite:///{db_file}")
    assert info_versioned["alembic_revisions"] == ["20261210_0001"]
    assert run_startup_validation(require_all_databases=False, check_connectivity=True) == 0
    get_settings.cache_clear()
