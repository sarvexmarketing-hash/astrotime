"""Async Redis client for caching, session revocation, rate limiting, and job queues."""

from __future__ import annotations

import json
import logging
from typing import Any, Optional

import redis.asyncio as aioredis

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_redis_client: Optional[aioredis.Redis] = None


def init_redis(redis_url: Optional[str] = None, client: Optional[Any] = None) -> Any:
    """Initialize async Redis client."""
    global _redis_client
    if client is not None:
        _redis_client = client
        return _redis_client
    settings = get_settings()
    resolved_url = (redis_url or settings.REDIS_URL or "").strip()
    if not resolved_url:
        raise ValueError(
            "REDIS_URL is not configured. Link REDIS_URL=${{Redis.REDIS_URL}} in Railway Variables "
            "or set REDIS_URL in your local .env file."
        )
    _redis_client = aioredis.from_url(
        resolved_url,
        encoding="utf-8",
        decode_responses=True,
        socket_connect_timeout=5,
        socket_timeout=5,
    )
    return _redis_client


def get_redis() -> aioredis.Redis:
    if _redis_client is None:
        return init_redis()
    return _redis_client


async def check_redis_health() -> bool:
    """Verify live Redis connectivity via PING."""
    try:
        client = get_redis()
        return bool(await client.ping())
    except Exception as exc:
        logger.warning("Redis health check failed: %s", exc)
        return False


async def revoke_token_jti(jti: str, ttl_seconds: int = 86400) -> None:
    """Record revoked session/token ID in Redis until natural expiry."""
    try:
        client = get_redis()
        await client.setex(f"revoked:jti:{jti}", max(ttl_seconds, 60), "1")
    except Exception as exc:
        logger.warning("Failed to revoke token in Redis: %s", exc)


async def is_token_revoked(jti: str) -> bool:
    """Check whether a session/token ID has been revoked."""
    try:
        client = get_redis()
        return bool(await client.exists(f"revoked:jti:{jti}"))
    except Exception as exc:
        logger.warning("Failed to check token revocation in Redis: %s", exc)
        return False


async def enqueue_job(queue_name: str, payload: dict[str, Any]) -> bool:
    """Push JSON job payload onto a Redis FIFO queue for astrotime-worker."""
    try:
        client = get_redis()
        await client.lpush(f"queue:{queue_name}", json.dumps(payload, default=str))
        return True
    except Exception as exc:
        logger.error("Failed to enqueue job to %s: %s", queue_name, exc)
        return False


async def close_redis() -> None:
    """Close Redis connection pool on shutdown."""
    global _redis_client
    if _redis_client is not None:
        try:
            await _redis_client.aclose()
        except RuntimeError:
            pass
        _redis_client = None
