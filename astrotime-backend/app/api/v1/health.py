"""Health and readiness endpoints exposing zero secrets or internal credentials."""

from __future__ import annotations

from fastapi import APIRouter, Response, status

from app.core.config import get_settings
from app.db.mongodb import check_mongo_health
from app.db.postgres import check_postgres_health
from app.db.redis import check_redis_health

router = APIRouter(tags=["Health"])


@router.get("/health", summary="Liveness check")
async def health():
    settings = get_settings()
    return {"status": "ok", "service": "astrotime-api", "environment": settings.APP_ENV}


@router.get("/ready", summary="Readiness check verifying PostgreSQL, MongoDB, and Redis")
async def ready(response: Response):
    pg_ok = await check_postgres_health()
    mongo_ok = await check_mongo_health()
    redis_ok = await check_redis_health()

    all_ok = pg_ok and mongo_ok and redis_ok
    if not all_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return {
        "status": "ready" if all_ok else "degraded",
        "dependencies": {
            "postgresql": "up" if pg_ok else "down",
            "mongodb": "up" if mongo_ok else "down",
            "redis": "up" if redis_ok else "down",
        },
    }


@router.get("/api/v1/health", summary="Versioned health & dependency check")
async def api_v1_health(response: Response):
    return await ready(response)
