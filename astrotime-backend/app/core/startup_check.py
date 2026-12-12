"""Safe pre-migration and startup configuration validator for Railway and local environments."""

from __future__ import annotations

import argparse
import logging
import sys
from typing import Any

from sqlalchemy import create_engine, inspect, text

from app.core.config import describe_database_env_sources, get_settings, is_railway_runtime, redact_url

logger = logging.getLogger("astrotime.startup")


def inspect_postgres_schema(sync_url: str) -> dict[str, Any]:
    """Verify database connectivity and inspect existing schema and Alembic revision safely (read-only)."""
    connect_args = {"connect_timeout": 5} if not sync_url.startswith("sqlite") else {}
    engine = create_engine(sync_url, pool_pre_ping=True, connect_args=connect_args)
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            db_name = "sqlite"
            if not sync_url.startswith("sqlite"):
                db_name = str(conn.execute(text("SELECT current_database()")).scalar() or "unknown")
            inspector = inspect(conn)
            tables = sorted(inspector.get_table_names())
            alembic_revisions: list[str] = []
            if "alembic_version" in tables:
                rows = conn.execute(text("SELECT version_num FROM alembic_version")).fetchall()
                alembic_revisions = [str(r[0]) for r in rows]
        return {
            "database": db_name,
            "table_count": len(tables),
            "tables": tables,
            "alembic_revisions": alembic_revisions,
        }
    finally:
        engine.dispose()


def verify_postgres_connectivity(sync_url: str) -> None:
    """Verify live PostgreSQL TCP & SQL connectivity before running Alembic migrations."""
    inspect_postgres_schema(sync_url)


def run_startup_validation(*, require_all_databases: bool = True, check_connectivity: bool = False) -> int:
    """Validate configuration and optionally inspect live PostgreSQL schema without leaking secrets."""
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
            schema_info = inspect_postgres_schema(sync_url)
        except Exception as exc:
            logger.error(
                "PostgreSQL pre-migration connectivity check failed for %s (source=%s): %s. Env state: [%s]",
                redact_url(sync_url),
                settings.DATABASE_URL_SOURCE,
                type(exc).__name__,
                describe_database_env_sources(),
            )
            return 1

        table_count = schema_info["table_count"]
        revs = schema_info["alembic_revisions"]
        db_name = schema_info["database"]
        if table_count == 0:
            logger.info(
                "PostgreSQL database '%s' is empty (0 tables, no alembic_version); proceeding safely with Alembic migrations.",
                db_name,
            )
        elif "alembic_version" in schema_info["tables"] and revs:
            logger.info(
                "PostgreSQL database '%s' inspected: %d existing table(s), current Alembic revision(s)=%s.",
                db_name,
                table_count,
                revs,
            )
        else:
            logger.error(
                "PostgreSQL database '%s' already contains %d table(s) without an alembic_version revision; "
                "refusing blind migration to avoid duplicate table creation or destructive changes.",
                db_name,
                table_count,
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
        help="Execute SELECT 1 and inspect existing tables/alembic_version before running migrations.",
    )
    args = parser.parse_args()
    return run_startup_validation(
        require_all_databases=args.require_db or True,
        check_connectivity=args.ping_db,
    )


if __name__ == "__main__":
    sys.exit(main())
