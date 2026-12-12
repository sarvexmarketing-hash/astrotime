"""Safe pre-migration and startup configuration validator for Railway and local environments."""

from __future__ import annotations

import argparse
import logging
import sys

from sqlalchemy import create_engine, text

from app.core.config import describe_database_env_sources, get_settings, is_railway_runtime, redact_url

logger = logging.getLogger("astrotime.startup")


def verify_postgres_connectivity(sync_url: str) -> None:
    """Verify live PostgreSQL TCP & SQL connectivity before running Alembic migrations."""
    engine = create_engine(sync_url, pool_pre_ping=True, connect_args={"connect_timeout": 5} if not sync_url.startswith("sqlite") else {})
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    finally:
        engine.dispose()


def run_startup_validation(*, require_all_databases: bool = True, check_connectivity: bool = False) -> int:
    """Validate configuration and optionally test PostgreSQL connectivity without leaking secrets."""
    logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s")
    try:
        settings = get_settings()
        if require_all_databases:
            settings.validate_runtime_databases(require_all_services=settings.is_deployed_runtime)
        else:
            settings.require_sync_database_url()
    except Exception as exc:
        logger.error("Startup configuration validation failed: %s", exc)
        return 1

    sync_url = settings.sync_database_url
    logger.info(
        "Database configuration validated (env=%s, railway=%s, pg_source=%s, postgres=%s, mongodb=%s, redis=%s)",
        settings.APP_ENV,
        is_railway_runtime(),
        settings.DATABASE_URL_SOURCE,
        redact_url(sync_url),
        redact_url(settings.MONGODB_URI),
        redact_url(settings.REDIS_URL),
    )

    if check_connectivity:
        try:
            verify_postgres_connectivity(sync_url)
            logger.info("PostgreSQL pre-migration connectivity check succeeded (%s)", redact_url(sync_url))
        except Exception as exc:
            logger.error(
                "PostgreSQL pre-migration connectivity check failed for %s (source=%s): %s. Env state: [%s]",
                redact_url(sync_url),
                settings.DATABASE_URL_SOURCE,
                type(exc).__name__,
                describe_database_env_sources(),
            )
            return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate AstroTime database and environment settings.")
    parser.add_argument(
        "--require-db",
        action="store_true",
        help="Validate PostgreSQL (and MongoDB/Redis in deployed runtime) before running migrations.",
    )
    parser.add_argument(
        "--ping-db",
        action="store_true",
        help="Execute SELECT 1 against PostgreSQL before running migrations.",
    )
    args = parser.parse_args()
    return run_startup_validation(
        require_all_databases=args.require_db or True,
        check_connectivity=args.ping_db,
    )


if __name__ == "__main__":
    sys.exit(main())
