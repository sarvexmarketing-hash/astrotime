"""AstroTime FastAPI application entry point."""

from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.portal import router as portal_router
from app.api.portal_chat import router as portal_chat_router
from app.api.razorpay_checkout import router as razorpay_checkout_router
from app.api.v1.health import router as health_router
from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.rate_limit import enforce_default_rate_limit
from app.core.security import init_firebase
from app.db.mongodb import close_mongodb, ensure_mongo_indexes, init_mongodb
from app.db.postgres import close_postgres, init_postgres
from app.db.redis import close_redis, init_redis

logger = logging.getLogger(__name__)


from app.db import mongodb as mongo_db_mod, postgres as pg_db_mod, redis as redis_db_mod


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    configure_logging("DEBUG" if settings.DEBUG else "INFO")
    managed = pg_db_mod._engine is None
    if managed:
        settings.validate_runtime_databases(require_all_services=settings.is_deployed_runtime)
        init_postgres()
    if mongo_db_mod._mongo_client is None:
        init_mongodb()
    if redis_db_mod._redis_client is None:
        init_redis()
    init_firebase()
    try:
        await ensure_mongo_indexes()
    except Exception as exc:
        if settings.APP_ENV == "production":
            raise RuntimeError(f"MongoDB index initialization failed in production: {exc}") from exc
        logger.warning("MongoDB index bootstrap deferred: %s", exc)
    yield
    if managed:
        await close_redis()
        await close_mongodb()
        await close_postgres()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        docs_url="/docs" if settings.APP_ENV != "production" else None,
        redoc_url="/redoc" if settings.APP_ENV != "production" else None,
        openapi_url="/openapi.json" if settings.APP_ENV != "production" else None,
        lifespan=lifespan,
    )

    if settings.APP_ENV == "production":
        app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.trusted_host_list)

    @app.middleware("http")
    async def request_guard_middleware(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id

        max_body_bytes = (
            16 * 1024 * 1024
            if request.url.path.startswith("/astrologer-applications")
            else settings.MAX_REQUEST_BODY_BYTES
        )
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > max_body_bytes:
                    return JSONResponse(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        content={"success": False, "data": None, "error": {"code": "PAYLOAD_TOO_LARGE", "message": "Request body exceeds maximum allowed size."}},
                    )
            except ValueError:
                pass

        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Cache-Control"] = "no-store"
        return response

    # Register CORS outermost so even 400/413/429/500 responses include CORS headers.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-Request-ID",
            "X-Razorpay-Signature",
            "X-Razorpay-Event-Id",
            "X-Actor-Role",
            "X-Actor-Id",
            "X-Actor-Name",
        ],
    )

    register_exception_handlers(app)
    app.include_router(health_router)
    app.include_router(portal_router)
    app.include_router(portal_chat_router)
    app.include_router(razorpay_checkout_router)
    app.include_router(api_v1_router, dependencies=[Depends(enforce_default_rate_limit)])
    return app


app = create_app()
