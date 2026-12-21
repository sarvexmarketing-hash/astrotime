"""Application configuration with Railway-friendly environment parsing and production guards."""

from __future__ import annotations

import os
from functools import lru_cache
from typing import Any, Literal, Tuple, Type
from urllib.parse import parse_qsl, quote, urlencode, urlsplit, urlunsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, PydanticBaseSettingsSource, SettingsConfigDict

_LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1", "0.0.0.0"})
_RAILWAY_MARKER_VARS = (
    "RAILWAY_ENVIRONMENT",
    "RAILWAY_ENVIRONMENT_NAME",
    "RAILWAY_PROJECT_ID",
    "RAILWAY_SERVICE_ID",
    "RAILWAY_PUBLIC_DOMAIN",
    "RAILWAY_PRIVATE_DOMAIN",
)


def is_railway_runtime() -> bool:
    """Return True when executing inside a Railway deployment container."""
    return any(bool(os.getenv(var, "").strip()) for var in _RAILWAY_MARKER_VARS)


def _extract_host(url: str) -> str:
    """Extract lowercase hostname from a database/service URL without exposing credentials."""
    if not url:
        return ""
    try:
        parsed = urlsplit(url)
        return (parsed.hostname or "").strip().lower()
    except ValueError:
        return ""


def is_local_host_url(url: str) -> bool:
    """Return True if URL targets localhost or a loopback address."""
    host = _extract_host(url)
    return host in _LOCAL_HOSTS


def redact_url(url: str) -> str:
    """Return a URL string with any password replaced by '***' for safe diagnostics."""
    if not url:
        return "<unset>"
    try:
        parsed = urlsplit(url)
        if not parsed.netloc:
            return f"{parsed.scheme}://<invalid>" if parsed.scheme else "<invalid>"
        host_part = parsed.hostname or ""
        if ":" in host_part and not host_part.startswith("["):
            host_part = f"[{host_part}]"
        if parsed.port is not None:
            host_part = f"{host_part}:{parsed.port}"
        user_part = f"{parsed.username}:***@" if parsed.username is not None else ""
        return urlunsplit((parsed.scheme, f"{user_part}{host_part}", parsed.path, "", ""))
    except ValueError:
        return "<invalid-url>"


def describe_database_env_sources() -> str:
    """Summarize which PostgreSQL env vars are set and their hosts without exposing credentials."""
    parts: list[str] = []
    for var in ("DATABASE_URL", "DATABASE_PRIVATE_URL", "POSTGRES_URL", "POSTGRESQL_URL"):
        raw = os.getenv(var, "").strip()
        if raw:
            parts.append(f"{var}=set(host={_extract_host(raw) or 'unknown'})")
        else:
            parts.append(f"{var}=unset")
    pghost = os.getenv("PGHOST", "").strip()
    parts.append(f"PGHOST={pghost}" if pghost else "PGHOST=unset")
    parts.append(f"RAILWAY_ENVIRONMENT={os.getenv('RAILWAY_ENVIRONMENT', '').strip() or 'unset'}")
    parts.append(f"APP_ENV={os.getenv('APP_ENV', '').strip() or 'unset'}")
    return ", ".join(parts)


def _normalize_postgres_scheme(url: str, driver: Literal["asyncpg", "psycopg2"]) -> str:
    """Normalize PostgreSQL URL scheme for the requested SQLAlchemy driver."""
    trimmed = url.strip()
    if not trimmed:
        return ""
    target_prefix = f"postgresql+{driver}://"
    for prefix in ("postgres://", "postgresql://", "postgresql+asyncpg://", "postgresql+psycopg2://"):
        if trimmed.startswith(prefix):
            return target_prefix + trimmed[len(prefix):]
    return trimmed


def _build_postgres_url_from_pg_env() -> str:
    """Construct a PostgreSQL URL from PG* variables when present."""
    pghost = os.getenv("PGHOST", "").strip()
    pguser = os.getenv("PGUSER", "").strip()
    pgpassword = os.getenv("PGPASSWORD", "").strip()
    pgport = os.getenv("PGPORT", "5432").strip() or "5432"
    pgdatabase = os.getenv("PGDATABASE", "").strip()
    if not (pghost and pguser and pgdatabase):
        return ""
    auth = quote(pguser, safe="")
    if pgpassword:
        auth = f"{auth}:{quote(pgpassword, safe='')}"
    return f"postgresql://{auth}@{pghost}:{pgport}/{quote(pgdatabase, safe='')}"


class Settings(BaseSettings):
    """Central configuration for the AstroTime FastAPI backend and worker."""

    model_config = SettingsConfigDict(
        env_file=(".env", ".env.development", ".env.local"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: Type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> Tuple[PydanticBaseSettingsSource, ...]:
        """Never load .env files when running on Railway or in staging/production/test."""
        init_kwargs = getattr(init_settings, "init_kwargs", {}) or {}
        effective_env = str(init_kwargs.get("APP_ENV") or os.getenv("APP_ENV") or "development").strip().lower()
        if is_railway_runtime() or effective_env != "development":
            return (init_settings, env_settings, file_secret_settings)
        return (init_settings, env_settings, dotenv_settings, file_secret_settings)

    # Application
    APP_NAME: str = "AstroTime Backend"
    APP_ENV: Literal["development", "staging", "production", "test"] = "development"
    DEBUG: bool = False
    PORT: int = 8000
    BASE_URL: str = "http://localhost:8000"
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003,https://astrotime.global,https://www.astrotime.global,https://astrotimeglobalvendor.com,https://www.astrotimeglobalvendor.com"
    TRUSTED_HOSTS: str = "localhost,127.0.0.1,*.railway.app,testserver"

    # PostgreSQL (must be configured explicitly via DATABASE_URL / env file; never hardcoded localhost fallback)
    DATABASE_URL: str = ""
    DATABASE_URL_SOURCE: str = "unset"
    DATABASE_POOL_SIZE: int = 10
    DATABASE_MAX_OVERFLOW: int = 20

    # MongoDB (must be configured explicitly via MONGODB_URI / env file)
    MONGODB_URI: str = ""
    MONGODB_DB_NAME: str = "astrotime"

    # Redis (must be configured explicitly via REDIS_URL / env file)
    REDIS_URL: str = ""

    # Security & Business Rules
    JWT_SECRET: str = Field(default="dev-only-insecure-secret-change-in-production-32chars")
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_EXPIRE_MINUTES: int = 60
    PLATFORM_COMMISSION_RATE: float = 0.20
    MIN_WITHDRAWAL_AMOUNT: float = 500.0
    PAID_CHAT_DEFAULT_RATE: float = 1.0
    PAID_CHAT_BILLING_UNIT: Literal["per_message", "per_minute", "per_session"] = "per_message"
    STORE_WHATSAPP_NUMBER: str = ""
    ANDROID_APP_URL: str = ""
    IOS_APP_URL: str = ""
    BOOTSTRAP_ADMIN_EMAIL: str = ""
    BOOTSTRAP_ADMIN_PASSWORD: str = ""

    # Firebase
    FIREBASE_PROJECT_ID: str = ""
    FIREBASE_CREDENTIALS_JSON: str = ""
    FIREBASE_CLIENT_EMAIL: str = ""
    FIREBASE_PRIVATE_KEY: str = ""

    # Razorpay
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_WEBHOOK_SECRET: str = ""
    RAZORPAY_MODE: Literal["test", "live"] = "test"

    # Calling (Agora / ZegoCloud)
    CALL_PROVIDER: Literal["agora", "zego"] = "agora"
    AGORA_APP_ID: str = ""
    AGORA_APP_CERTIFICATE: str = ""
    ZEGO_APP_ID: str = ""
    ZEGO_SERVER_SECRET: str = ""
    CALL_TOKEN_TTL_SECONDS: int = 3600

    # Cloudflare R2
    R2_ACCOUNT_ID: str = ""
    R2_ENDPOINT_URL: str = ""
    R2_ACCESS_KEY_ID: str = ""
    R2_SECRET_ACCESS_KEY: str = ""
    R2_BUCKET_NAME: str = "astrotime-media"
    R2_PRESIGNED_URL_TTL_SECONDS: int = 900

    # Astrology Engine
    ASTROLOGY_API_PROVIDER: str = "builtin"
    ASTROLOGY_API_BASE_URL: str = ""
    ASTROLOGY_API_KEY: str = ""

    # Rate limits & payload limits
    RATE_LIMIT_DEFAULT_PER_MINUTE: int = 120
    RATE_LIMIT_AUTH_PER_MINUTE: int = 30
    MAX_REQUEST_BODY_BYTES: int = 2 * 1024 * 1024  # 2 MiB

    @model_validator(mode="before")
    @classmethod
    def resolve_railway_service_aliases(cls, data: Any) -> Any:
        """Resolve standard Railway PostgreSQL, MongoDB, and Redis aliases and record URL source."""
        if not isinstance(data, dict):
            return data
        updated = dict(data)

        if str(updated.get("DATABASE_URL") or "").strip():
            if os.getenv("DATABASE_URL", "").strip() == str(updated.get("DATABASE_URL")).strip():
                updated.setdefault("DATABASE_URL_SOURCE", "env:DATABASE_URL")
            elif is_railway_runtime():
                updated.setdefault("DATABASE_URL_SOURCE", "runtime:DATABASE_URL")
            else:
                updated.setdefault("DATABASE_URL_SOURCE", "config_or_dotenv:DATABASE_URL")
        else:
            for alias in ("DATABASE_PRIVATE_URL", "POSTGRES_URL", "POSTGRESQL_URL"):
                val = os.getenv(alias, "").strip()
                if val:
                    updated["DATABASE_URL"] = val
                    updated["DATABASE_URL_SOURCE"] = f"env:{alias}"
                    break
            else:
                pg_url = _build_postgres_url_from_pg_env()
                if pg_url:
                    updated["DATABASE_URL"] = pg_url
                    updated["DATABASE_URL_SOURCE"] = "env:PGHOST/PGUSER/PGDATABASE"

        if not str(updated.get("MONGODB_URI") or "").strip():
            for alias in ("MONGO_URL", "MONGO_PRIVATE_URL", "MONGODB_URL"):
                val = os.getenv(alias, "").strip()
                if val:
                    updated["MONGODB_URI"] = val
                    break

        if not str(updated.get("REDIS_URL") or "").strip():
            for alias in ("REDIS_PRIVATE_URL",):
                val = os.getenv(alias, "").strip()
                if val:
                    updated["REDIS_URL"] = val
                    break

        return updated

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_async_postgres_url(cls, value: str) -> str:
        """Normalize Railway/standard PostgreSQL URLs to postgresql+asyncpg:// for SQLAlchemy async."""
        if not isinstance(value, str):
            return value
        return _normalize_postgres_scheme(value, "asyncpg")

    @property
    def sync_database_url(self) -> str:
        """Return synchronous psycopg2 URL matching DATABASE_URL for Alembic migrations."""
        url = _normalize_postgres_scheme(self.DATABASE_URL, "psycopg2")
        if url.startswith("sqlite+aiosqlite://"):
            return url.replace("sqlite+aiosqlite://", "sqlite://", 1)
        if not url or url.startswith("sqlite"):
            return url
        try:
            parsed = urlsplit(url)
            q_items = parse_qsl(parsed.query, keep_blank_values=True)
            normalized_q: list[tuple[str, str]] = []
            has_sslmode = any(k == "sslmode" for k, _ in q_items)
            for k, v in q_items:
                if k == "ssl" and not has_sslmode:
                    mapped = "require" if v.lower() in ("true", "1", "require") else v
                    normalized_q.append(("sslmode", mapped))
                else:
                    normalized_q.append((k, v))
            return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode(normalized_q), parsed.fragment))
        except ValueError:
            return url

    def async_engine_target(self, override_url: str | None = None) -> tuple[str, dict[str, Any]]:
        """Return (async_url, connect_args) translating libpq sslmode query params safely for asyncpg."""
        raw = override_url or self.require_database_url()
        url = _normalize_postgres_scheme(raw, "asyncpg")
        if url.startswith("sqlite"):
            return url, {}
        parsed = urlsplit(url)
        q_items = parse_qsl(parsed.query, keep_blank_values=True)
        filtered_q: list[tuple[str, str]] = []
        connect_args: dict[str, Any] = {}
        for k, v in q_items:
            if k == "sslmode":
                mode = v.strip().lower()
                if mode in ("require", "verify-ca", "verify-full"):
                    connect_args["ssl"] = mode
                elif mode == "disable":
                    connect_args["ssl"] = False
            else:
                filtered_q.append((k, v))
        clean_url = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode(filtered_q), parsed.fragment))
        return clean_url, connect_args

    def require_database_url(self) -> str:
        """Return validated async DATABASE_URL or raise a credential-free configuration error."""
        url = (self.DATABASE_URL or "").strip()
        if not url:
            raise ValueError(
                "DATABASE_URL is not configured. In Railway, ensure astrotime-postgres is attached and set "
                "DATABASE_URL=${{astrotime-postgres.DATABASE_URL}} (or ${{Postgres.DATABASE_URL}}) on astrotime-api. "
                f"Detected env state: [{describe_database_env_sources()}]"
            )
        allowed_schemes = (
            ("postgresql+asyncpg://", "sqlite")
            if (self.APP_ENV == "test" and not is_railway_runtime())
            else ("postgresql+asyncpg://",)
        )
        if not url.startswith(allowed_schemes):
            raise ValueError(
                f"DATABASE_URL has unsupported scheme '{url.split(':', 1)[0]}' (source={self.DATABASE_URL_SOURCE}). "
                "Expected a PostgreSQL URL."
            )
        if self.is_deployed_runtime and is_local_host_url(url):
            raise ValueError(
                f"DATABASE_URL points to localhost/loopback in a deployed or staging/production runtime "
                f"(source={self.DATABASE_URL_SOURCE}, host={_extract_host(url)}). "
                "Check Railway Service Variables and Shared Variables so DATABASE_URL is not overridden with localhost; "
                "set DATABASE_URL=${{astrotime-postgres.DATABASE_URL}}. "
                f"Detected env state: [{describe_database_env_sources()}]"
            )
        return url

    def require_sync_database_url(self) -> str:
        """Return validated psycopg2 URL for Alembic migrations without leaking credentials."""
        self.require_database_url()
        return self.sync_database_url

    @property
    def is_deployed_runtime(self) -> bool:
        return is_railway_runtime() or self.APP_ENV in ("production", "staging")

    def validate_runtime_databases(self, *, require_all_services: bool | None = None) -> None:
        """Validate required database configuration without logging or exposing credentials."""
        strict = self.is_deployed_runtime if require_all_services is None else require_all_services
        self.require_database_url()
        if not strict:
            return

        mongo_uri = (self.MONGODB_URI or "").strip()
        if not mongo_uri:
            raise ValueError(
                "MONGODB_URI is required in deployed/staging/production runtime. "
                "Link MONGODB_URI=${{astrotime-mongodb.MONGO_URL}} (or ${{MongoDB.MONGO_URL}}) in Railway Variables."
            )
        if not mongo_uri.startswith(("mongodb://", "mongodb+srv://")):
            raise ValueError("MONGODB_URI must use mongodb:// or mongodb+srv://.")
        if is_local_host_url(mongo_uri):
            raise ValueError("MONGODB_URI cannot point to localhost/loopback in deployed/staging/production runtime.")

        redis_url = (self.REDIS_URL or "").strip()
        if not redis_url:
            raise ValueError(
                "REDIS_URL is required in deployed/staging/production runtime. "
                "Link REDIS_URL=${{astrotime-redis.REDIS_URL}} (or ${{Redis.REDIS_URL}}) in Railway Variables."
            )
        if not redis_url.startswith(("redis://", "rediss://")):
            raise ValueError("REDIS_URL must use redis:// or rediss://.")
        if is_local_host_url(redis_url):
            raise ValueError("REDIS_URL cannot point to localhost/loopback in deployed/staging/production runtime.")

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]
        if "*" not in origins:
            for default_origin in (
                "https://astrotime.global",
                "https://www.astrotime.global",
                "https://astrotimeglobalvendor.com",
                "https://www.astrotimeglobalvendor.com",
            ):
                if default_origin not in origins:
                    origins.append(default_origin)
        return origins

    @property
    def trusted_host_list(self) -> list[str]:
        return [h.strip() for h in self.TRUSTED_HOSTS.split(",") if h.strip()]

    @model_validator(mode="after")
    def validate_production_safety(self) -> "Settings":
        """Fail fast if deployed/production runs with unsafe defaults, missing secrets, or localhost DBs."""
        if self.is_deployed_runtime:
            self.validate_runtime_databases(require_all_services=True)

        if self.APP_ENV == "production":
            if self.DEBUG:
                raise ValueError("DEBUG must be false in production.")
            if len(self.JWT_SECRET) < 32 or "dev-only" in self.JWT_SECRET or "replace-with" in self.JWT_SECRET:
                raise ValueError("JWT_SECRET must be a strong secret (>=32 chars) in production.")
            if self.RAZORPAY_MODE != "live":
                raise ValueError("RAZORPAY_MODE must be 'live' in production.")
            if not self.RAZORPAY_KEY_ID or not self.RAZORPAY_KEY_SECRET or not self.RAZORPAY_WEBHOOK_SECRET:
                raise ValueError("Razorpay live credentials and webhook secret are required in production.")
            if "*" in self.cors_origin_list:
                raise ValueError("Wildcard CORS origins are forbidden in production.")
            if not self.FIREBASE_PROJECT_ID:
                raise ValueError("FIREBASE_PROJECT_ID is required in production.")
        if not (0.0 <= self.PLATFORM_COMMISSION_RATE <= 0.5):
            raise ValueError("PLATFORM_COMMISSION_RATE must be between 0.0 and 0.5.")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
