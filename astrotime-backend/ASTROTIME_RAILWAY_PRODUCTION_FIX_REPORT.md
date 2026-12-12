# ASTROTIME — RAILWAY PRODUCTION DATABASE FIX REPORT

**Project:** `luminous-youthfulness` (`production`)  
**Services:** `astrotime` (FastAPI backend), `Postgres` (PostgreSQL), `MongoDB`, `Redis`  
**Repository:** `git@github.com:sarvexmarketing-hash/astrotime.git` (`main`)

---

## 1. Original Root Cause

1. **Application Defaults & Hardcoded Alembic Fallback (Resolved in Code)**:
   - Initially, `astrotime-backend/app/core/config.py` defined hardcoded localhost defaults (`DATABASE_URL = "postgresql+asyncpg://postgres:postgres@localhost:5432/astrotime"`, `MONGODB_URI = "mongodb://localhost:27017/astrotime"`, `REDIS_URL = "redis://localhost:6379/0"`), and `astrotime-backend/alembic.ini` contained `sqlalchemy.url = postgresql+psycopg2://postgres:postgres@localhost:5432/astrotime`.
   - When deployed to Railway without an active PostgreSQL reference variable on the backend service, Alembic attempted to connect to `localhost:5432` and crashed with `psycopg2.OperationalError: connection to server at "localhost" (127.0.0.1), port 5432 failed: Connection refused`.
2. **Stale / Misconfigured `DATABASE_URL` in Railway Environment (Why `localhost` Still Triggered Validation)**:
   - After removing all hardcoded `localhost` defaults from `config.py` and `alembic.ini` and disabling `.env*` file loading on Railway (`Settings.settings_customise_sources()`), the error:
     `Startup configuration validation failed: DATABASE_URL points to localhost/loopback in a deployed or staging/production runtime.`
     occurs **only** when a Railway Service Variable or Shared Variable (`DATABASE_URL`, `DATABASE_PRIVATE_URL`, `POSTGRES_URL`, `POSTGRESQL_URL`, or `PGHOST`) injected into the Railway container explicitly contains `localhost` / `127.0.0.1` (for example, pasted from `.env.example` rather than referenced via `${{Postgres.DATABASE_URL}}`).

---

## 2. Configuration Problems Discovered

1. `app/core/config.py` originally defaulted `DATABASE_URL`, `MONGODB_URI`, and `REDIS_URL` to `localhost` and only validated secrets under `APP_ENV == "production"`, skipping `staging` and Railway runtime detection (`RAILWAY_ENVIRONMENT`, `RAILWAY_PROJECT_ID`, etc.).
2. `alembic.ini` contained a fallback `sqlalchemy.url` pointing to `postgres:postgres@localhost:5432/astrotime`.
3. `Settings` previously did not disable `dotenv_settings` cleanly via `settings_customise_sources()` when running in deployed/non-development modes, did not resolve Railway service aliases (`DATABASE_PRIVATE_URL`, `POSTGRES_URL`, `PG*`, `MONGO_URL`, `REDIS_PRIVATE_URL`), and did not report which exact variable supplied `localhost`.
4. `app/db/postgres.py` passed `DATABASE_URL` directly to `create_async_engine()` without translating `?sslmode=require` into `asyncpg`-compatible `connect_args={"ssl": "require"}`.
5. `start.sh` ran `alembic upgrade head` directly without first testing PostgreSQL connectivity or inspecting existing tables / `alembic_version` state.

---

## 3. Files Inspected

- `astrotime-backend/app/core/config.py`
- `astrotime-backend/app/core/exceptions.py`
- `astrotime-backend/app/db/postgres.py`
- `astrotime-backend/app/db/mongodb.py`
- `astrotime-backend/app/db/redis.py`
- `astrotime-backend/app/main.py`
- `astrotime-backend/app/worker.py`
- `astrotime-backend/app/api/v1/health.py`
- `astrotime-backend/alembic.ini`
- `astrotime-backend/alembic/env.py`
- `astrotime-backend/alembic/versions/20261210_0001_initial_schema.py`
- `astrotime-backend/Dockerfile`
- `astrotime-backend/railway.json`
- `astrotime-backend/railway.worker.json`
- `astrotime-backend/start.sh`
- `astrotime-backend/requirements.txt`
- `astrotime-backend/.env.example`
- `astrotime-backend/.gitignore`
- `astrotime-backend/.dockerignore`
- `astrotime-backend/tests/conftest.py`
- `astrotime-backend/tests/test_production_config.py`
- `astrotime-backend/tests/test_health_and_dbs.py`

---

## 4. Files Modified & Added

| File | Change Summary |
| :--- | :--- |
| `astrotime-backend/app/core/config.py` | Removed `localhost` DB defaults; added `settings_customise_sources()` to disable `.env*` files on Railway/staging/production/test; added `DATABASE_URL_SOURCE` & `describe_database_env_sources()` (credential-free); added `async_engine_target()` (`sslmode` -> `connect_args["ssl"]` for `asyncpg`) and `sync_database_url` (`ssl=` -> `sslmode=` for `psycopg2`); rejected missing, `localhost`/loopback, and SQLite DB URLs in deployed runtimes; added Railway alias resolution (`DATABASE_PRIVATE_URL`, `POSTGRES_URL`, `POSTGRESQL_URL`, `PG*`, `MONGO_URL`, `REDIS_PRIVATE_URL`). |
| `astrotime-backend/app/core/startup_check.py` *(new)* | Added pre-migration CLI & Python checks (`python -m app.core.startup_check --require-db --ping-db`): validates config, executes `SELECT 1`, inspects existing tables and `alembic_version`, logs redacted URLs (`redact_url()`), and refuses blind `CREATE TABLE` if unversioned tables already exist. |
| `astrotime-backend/app/db/postgres.py` | Updated `init_postgres()` to consume `settings.async_engine_target()` for safe SSL and driver normalization. |
| `astrotime-backend/app/db/mongodb.py` & `app/db/redis.py` | Enforced explicit non-empty URI/URL validation on client initialization. |
| `astrotime-backend/app/main.py` & `app/worker.py` | Added `settings.validate_runtime_databases(...)` during application lifespan and worker boot. |
| `astrotime-backend/alembic.ini` & `alembic/env.py` | Cleared hardcoded `sqlalchemy.url` in `alembic.ini`; updated `get_sync_url()` to call `settings.require_sync_database_url()` and log redacted host. |
| `astrotime-backend/start.sh` | Runs `python -m app.core.startup_check --require-db --ping-db` before `alembic upgrade head` (when `RUN_MIGRATIONS=true`), then launches `gunicorn` with `UvicornWorker`. |
| `astrotime-backend/.env.example`, `.env.development.example` *(new)*, `.gitignore`, `.dockerignore` | Separated local dev configuration template (`.env.development.example`) while keeping `.env*` excluded from Git and Docker images. |
| `astrotime-backend/tests/test_production_config.py` | Added tests for deployed runtime DB validation, source attribution, alias resolution, `sslmode` compatibility, `alembic.ini` check, URL redaction, and pre-migration schema/connectivity checks. |

---

## 5. Railway Environment Variables Required (`astrotime` Service)

On Railway project **`luminous-youthfulness`** (`production` environment), inspect both **Project Shared Variables** and the **`astrotime` -> Variables** tab, remove any variable containing `localhost` or `127.0.0.1`, and configure:

```env
DATABASE_URL=${{Postgres.DATABASE_URL}}
MONGODB_URI=${{MongoDB.MONGO_URL}}
MONGODB_DB_NAME=astrotime
REDIS_URL=${{Redis.REDIS_URL}}
APP_ENV=staging
DEBUG=false
JWT_SECRET=<32+ character cryptographically random string>
FIREBASE_PROJECT_ID=astrotime-19307
WEB_CONCURRENCY=1
CORS_ORIGINS=http://localhost:3001,http://localhost:3002,http://localhost:3003
```

> **Note on `APP_ENV=production` vs `APP_ENV=staging`:**  
> `APP_ENV=production` strictly requires `RAZORPAY_MODE=live`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` (enforced by `Settings.validate_production_safety()`). Use `APP_ENV=staging` while testing until live Razorpay keys are configured.

---

## 6. Database Connectivity Results

- **Local Verification**:
  - `inspect_postgres_schema()` and `run_startup_validation(check_connectivity=True)` verified:
    - Empty DB: passes cleanly (`table_count == 0`, `alembic_revisions == []`).
    - Existing table without `alembic_version`: fails fast (`exit 1`) without dropping or altering data.
    - Versioned schema (`alembic_version = ['20261210_0001']`): passes cleanly (`exit 0`).
  - `Settings.async_engine_target()` + `Settings.sync_database_url` verified cleanly against Railway internal URLs (`postgres.railway.internal:5432`) with and without `?sslmode=require`.
- **Live Railway PostgreSQL (`postgres.railway.internal`)**:
  - **Not directly verified from this machine.** Neither `railway` CLI nor Chrome remote debugging (`DevToolsActivePort`) is available in this environment to inspect or update Railway Variables and view live Railway Deploy logs.

---

## 7. Migration Results

- **Alembic Offline SQL Check (`alembic upgrade head --sql`)**:
  - Verified using `RAILWAY_ENVIRONMENT=production`, `APP_ENV=staging`, and `DATABASE_URL=postgresql://pguser:pgpass@postgres.railway.internal:5432/railway?sslmode=require`.
  - Resolved target: `postgresql+psycopg2://pguser:***@postgres.railway.internal:5432/railway` (password redacted in logs).
  - Successfully compiled migration `20261210_0001` (`Initial AstroTime PostgreSQL financial & transactional schema`, 21 tables).
- **Live Railway Migration Execution**:
  - **Pending manual Railway variable update** (`DATABASE_URL=${{Postgres.DATABASE_URL}}`) and redeploy on Railway.

---

## 8. Security Audit Results

- **No Hardcoded DB Credentials**: Removed `postgres:postgres@localhost` from `app/core/config.py` and `alembic.ini`.
- **Log Redaction**: `redact_url()` strips passwords (`user:***@host`) in `startup_check.py` and `alembic/env.py`; verified by `test_redact_url_hides_credentials` and `test_startup_check_fails_safely_without_leaking_secrets`.
- **Strict Production Isolation**: `.env*` files are disabled in `Settings.settings_customise_sources()` on Railway / `staging` / `production` / `test` and excluded from Docker images via `.dockerignore`.
- **Connection Pooling & Health Checks**: `pool_pre_ping=True`, `pool_size=10`, `max_overflow=20`, and `sslmode` -> `asyncpg` SSL `connect_args` configured in `app/db/postgres.py`.
- **Public Error & Health Responses**: `app/core/exceptions.py` masks internal `500` tracebacks; `app/api/v1/health.py` returns status flags with zero secrets (`test_health_endpoints_expose_no_secrets` passed).

---

## 9. Automated Test & API Health Verification

- **Pytest Suite (`./.venv/bin/pytest -v`)**: **28 passed, 0 failed** (local test suite using SQLite + `mongomock-motor` + fake Redis in `APP_ENV=test`), including `/health`, `/ready`, `/api/v1/health` (all HTTP `200` with no leaked secrets) and all 9 configuration/startup tests in `tests/test_production_config.py`.
- **Live Railway HTTP Health Check**: **Pending** — requires Railway `DATABASE_URL=${{Postgres.DATABASE_URL}}` binding, redeploy, and public domain check.

---

## 10. Remaining Blockers

1. **Railway Environment Access Required**: `railway` CLI is not installed locally and Chrome remote debugging (`chrome://inspect/#remote-debugging`) is not enabled, so Railway service variables on `luminous-youthfulness` -> `astrotime` could not be edited or verified remotely.
2. **Manual Railway Action Required**:
   - Open Railway project `luminous-youthfulness` (`production`) -> inspect **Shared Variables** and **`astrotime` -> Variables**.
   - Delete any `localhost` `DATABASE_URL` / `DATABASE_PRIVATE_URL` / `POSTGRES_URL` / `PGHOST` override and set `DATABASE_URL=${{Postgres.DATABASE_URL}}` (plus `MONGODB_URI`, `REDIS_URL`, `APP_ENV`, `JWT_SECRET`, `FIREBASE_PROJECT_ID`, `WEB_CONCURRENCY`).
   - Click **Deploy**, verify in **View logs** that `startup_check` reports `PostgreSQL pre-migration connectivity check succeeded`, `alembic upgrade head` finishes, and `GET https://<your-domain>.up.railway.app/health` and `/ready` return HTTP `200`.

---

## 11. Final Production Readiness Assessment

- **Codebase & Migration Tooling (`astrotime-backend`)**: **Ready** — all localhost fallbacks removed, source-tracing and read-only schema/connectivity preflight added, SQLAlchemy/asyncpg/psycopg2 URL normalization verified, and `28/28` pytest checks passing.
- **Live Railway Deployment Status**: **Blocked on Manual Railway Variable Configuration & Live Verification** — cannot be marked deployed/verified until `DATABASE_URL=${{Postgres.DATABASE_URL}}` is confirmed in the Railway dashboard and live `/health` + `/ready` return HTTP `200`.
