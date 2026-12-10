# AstroTime Backend Deployment & Verification Report

## 1. Deployment Status

**STATUS: READY FOR PROVISIONING — NOT DEPLOYED TO RAILWAY**

Railway CLI (`railway`), Railway account/project credentials, live MongoDB URI, and third-party production credentials (Firebase Admin SDK, Razorpay Live, Agora/ZegoCloud, Cloudflare R2) are not present in this environment. Per policy, no credentials were invented and no production deployment is claimed without live verification.

## 2. Local Verification Summary (Observed)

- **Alembic PostgreSQL 16 Migration**:
  - Command: `DATABASE_URL=postgresql+asyncpg://postgres@localhost:5439/astrotime_test ./.venv/bin/alembic upgrade head`
  - Result: Applied revision `20261210_0001` cleanly against local PostgreSQL 16 (`21` tables, UUID PKs, foreign keys, `NUMERIC` columns, check constraints, and indexes).
- **Automated Test Suite (`pytest`)**:
  - Command: `TEST_DATABASE_URL=postgresql+asyncpg://postgres@localhost:5439/astrotime_test TEST_REDIS_URL=redis://localhost:6389/0 ./.venv/bin/pytest -v --cov=app --cov-report=term-missing`
  - Result: **21 passed, 0 failed, 0 errors** in 12.05s.
  - **Code Coverage**: **88%** across `app/` (`3281` statements, `397` missed).
  - **Real Services Exercised**: PostgreSQL 16 (`asyncpg`), Redis (`redis.asyncio`), FastAPI HTTP & WebSocket endpoints.
  - **Mocked / In-Memory Dependencies in Tests**: MongoDB (`mongomock-motor` used because `mongod` is not installed locally), Firebase ID token verification, Razorpay HTTP API (`unittest.mock.MagicMock`), and Cloudflare R2 boto3 presigned URL client.

## 3. Railway Provisioning Checklist (`ASTROTIME-PRODUCTION`)

1. Create Railway project `ASTROTIME-PRODUCTION` with 5 services:
   - `astrotime-postgres` (PostgreSQL with persistent volume)
   - `astrotime-mongodb` (MongoDB 7/8 with persistent volume)
   - `astrotime-redis` (Redis with persistent volume)
   - `astrotime-api` (uses `astrotime-backend/railway.json` and `astrotime-backend/Dockerfile`, healthcheck `/health`)
   - `astrotime-worker` (uses `astrotime-backend/railway.worker.json` and `astrotime-backend/Dockerfile`)
2. Set Railway reference variables on `astrotime-api` and `astrotime-worker`:
   - `DATABASE_URL=${{astrotime-postgres.DATABASE_URL}}`
   - `MONGODB_URI=${{astrotime-mongodb.MONGO_URL}}`
   - `REDIS_URL=${{astrotime-redis.REDIS_URL}}`
3. Supply external provider secrets in Railway (never commit to Git):
   - `JWT_SECRET` (random >= 32 chars)
   - `APP_ENV=production`, `DEBUG=false`, `RAZORPAY_MODE=live`
   - `CORS_ORIGINS`, `TRUSTED_HOSTS`, `BASE_URL`
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CREDENTIALS_JSON` (or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`)
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - `AGORA_APP_ID` + `AGORA_APP_CERTIFICATE` (or `ZEGO_APP_ID` + `ZEGO_SERVER_SECRET` with `CALL_PROVIDER=zego`)
   - `R2_ACCOUNT_ID`, `R2_ENDPOINT_URL`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
4. Configure automated database backups on `astrotime-postgres` and `astrotime-mongodb` volumes in Railway.
5. After deploy, verify live endpoints:
   - `GET https://<astrotime-api-domain>/health` -> `HTTP 200`
   - `GET https://<astrotime-api-domain>/ready` -> `HTTP 200` with `postgresql: up`, `mongodb: up`, `redis: up`
   - `GET https://<astrotime-api-domain>/api/v1/health` -> `HTTP 200`
