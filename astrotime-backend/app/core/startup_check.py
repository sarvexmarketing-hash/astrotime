"""Safe pre-migration and startup configuration validator for Railway and local environments."""

from __future__ import annotations

import argparse
import logging
import sys

from app.core.config import get_settings, is_railway_runtime, redact_url

logger = logging.getLogger("astrotime.startup")


def run_startup_validation(*, require_all_databases: bool = True) -> int:
    """Validate configuration and log sanitized database targets without leaking secrets."""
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

    logger.info(
        "Database configuration validated (env=%s, railway=%s, postgres=%s, mongodb=%s, redis=%s)",
        settings.APP_ENV,
        is_railway_runtime(),
        redact_url(settings.sync_database_url),
        redact_url(settings.MONGODB_URI),
        redact_url(settings.REDIS_URL),
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate AstroTime database and environment settings.")
    parser.add_argument(
        "--require-db",
        action="store_true",
        help="Validate PostgreSQL (and MongoDB/Redis in deployed runtime) before running migrations.",
    )
    args = parser.parse_args()
    return run_startup_validation(require_all_databases=args.require_db or True)


if __name__ == "__main__":
    sys.exit(main())
