"""Application configuration with Railway-friendly environment parsing and production guards."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central configuration for the AstroTime FastAPI backend and worker."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    APP_NAME: str = "AstroTime Backend"
    APP_ENV: Literal["development", "staging", "production", "test"] = "development"
    DEBUG: bool = False
    PORT: int = 8000
    BASE_URL: str = "http://localhost:8000"
    CORS_ORIGINS: str = "http://localhost:3001,http://localhost:3002,http://localhost:3003"
    TRUSTED_HOSTS: str = "localhost,127.0.0.1,*.railway.app,testserver"

    # PostgreSQL
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/astrotime"
    DATABASE_POOL_SIZE: int = 10
    DATABASE_MAX_OVERFLOW: int = 20

    # MongoDB
    MONGODB_URI: str = "mongodb://localhost:27017/astrotime"
    MONGODB_DB_NAME: str = "astrotime"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # Security & Business Rules
    JWT_SECRET: str = Field(default="dev-only-insecure-secret-change-in-production-32chars")
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_EXPIRE_MINUTES: int = 60
    PLATFORM_COMMISSION_RATE: float = 0.20
    MIN_WITHDRAWAL_AMOUNT: float = 500.0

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

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_async_postgres_url(cls, value: str) -> str:
        """Normalize Railway postgresql:// URLs to postgresql+asyncpg:// for SQLAlchemy async."""
        if not isinstance(value, str):
            return value
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+asyncpg://", 1)
        if value.startswith("postgresql://") and "+asyncpg" not in value and "+psycopg2" not in value:
            return value.replace("postgresql://", "postgresql+asyncpg://", 1)
        return value

    @property
    def sync_database_url(self) -> str:
        """Return synchronous psycopg2 URL for Alembic migrations."""
        url = self.DATABASE_URL
        if "+asyncpg" in url:
            return url.replace("+asyncpg", "+psycopg2", 1)
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg2://", 1)
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def trusted_host_list(self) -> list[str]:
        return [h.strip() for h in self.TRUSTED_HOSTS.split(",") if h.strip()]

    @model_validator(mode="after")
    def validate_production_safety(self) -> "Settings":
        """Fail fast if production runs with unsafe defaults, missing secrets, or test mode."""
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
