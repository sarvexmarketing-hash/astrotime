"""Redis-backed sliding-window rate limiting middleware and route dependencies."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque

from fastapi import status
from starlette.requests import HTTPConnection

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.db.redis import get_redis

_LOCAL_WINDOWS: dict[str, Deque[float]] = defaultdict(deque)


async def check_rate_limit(key: str, limit: int, window_seconds: int = 60) -> None:
    """Enforce a per-key rate limit using Redis sorted sets, with local fallback if Redis is down."""
    now = time.time()
    window_start = now - window_seconds
    redis_key = f"rl:{key}"
    try:
        client = get_redis()
        pipe = client.pipeline(transaction=True)
        pipe.zremrangebyscore(redis_key, 0, window_start)
        pipe.zadd(redis_key, {f"{now}": now})
        pipe.zcard(redis_key)
        pipe.expire(redis_key, window_seconds + 5)
        results = await pipe.execute()
        count = int(results[2])
    except Exception:
        dq = _LOCAL_WINDOWS[key]
        while dq and dq[0] <= window_start:
            dq.popleft()
        dq.append(now)
        count = len(dq)

    if count > limit:
        raise AppError(
            "Rate limit exceeded. Please retry shortly.",
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            code="RATE_LIMITED",
        )


def client_ip(conn: HTTPConnection) -> str:
    forwarded = conn.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return conn.client.host if conn.client else "unknown"


async def enforce_default_rate_limit(conn: HTTPConnection) -> None:
    settings = get_settings()
    ip = client_ip(conn)
    limit = settings.RATE_LIMIT_AUTH_PER_MINUTE if conn.url.path.startswith("/api/v1/auth") else settings.RATE_LIMIT_DEFAULT_PER_MINUTE
    await check_rate_limit(f"{ip}:{conn.url.path.split('/')[3] if len(conn.url.path.split('/')) > 3 else 'root'}", limit, 60)
