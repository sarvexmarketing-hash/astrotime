# ASTROTIME — RAILWAY PRODUCTION DEPLOYMENT REPORT

## 1. Component Status Classification

| Component | Classification | Notes |
| --- | --- | --- |
| `astrotime-backend` source & config | **Deployed but not verified** *(Committed locally / pending push & Railway deploy)* | Audited, locally tested (`21/21` pytest, `88%` coverage against local PostgreSQL 16 + Redis), clean of secrets |
| `ASTROTIME-PRODUCTION` project | **Blocked by missing credentials** | `railway_mcp` tools not bound/authenticated in session; `railway` CLI not installed |
| `astrotime-postgres` | **Blocked by missing credentials** | Requires Railway access to provision & mount persistent volume |
| `astrotime-mongodb` | **Blocked by missing credentials** | Requires Railway access to provision & mount persistent volume |
| `astrotime-redis` | **Blocked by missing credentials** | Requires Railway access to provision & mount persistent volume |
| `astrotime-api` | **Blocked by missing credentials** | Requires Railway access + Firebase, Razorpay, Agora/Zego, R2, CORS env vars |
| `astrotime-worker` | **Blocked by missing credentials** | Requires Railway access + Redis/Postgres/MongoDB/Firebase env vars |
| Firebase Auth & FCM | **Blocked by missing credentials** | Missing `FIREBASE_PROJECT_ID`, `FIREBASE_CREDENTIALS_JSON` (or client email + private key) |
| Razorpay Payments & Webhooks | **Blocked by missing credentials** | Missing `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| Agora / ZegoCloud Calling | **Blocked by missing credentials** | Missing `AGORA_APP_ID` / `AGORA_APP_CERTIFICATE` or `ZEGO_APP_ID` / `ZEGO_SERVER_SECRET` |
| Cloudflare R2 Media Storage | **Blocked by missing credentials** | Missing `R2_ACCOUNT_ID`, `R2_ENDPOINT_URL`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` |

## 2. Railway Project Details
- **Target Project Name:** `ASTROTIME-PRODUCTION`
- **Project Status:** **NOT CREATED**
- **Git Repository:** `https://github.com/Mokshavardhan/astrotime.git` (target branch: `main`, local commit prepared for `astrotime-backend/` only; pending push confirmation).

## 3. Services Created
None created on Railway yet. Service definitions ready in repository:
1. `astrotime-api` (`astrotime-backend/railway.json`, `Dockerfile`, `./start.sh`, `WEB_CONCURRENCY=1`, `RUN_MIGRATIONS=true`)
2. `astrotime-worker` (`astrotime-backend/railway.worker.json`, `Dockerfile`, `python -m app.worker`)
3. `astrotime-postgres` (Railway PostgreSQL + persistent volume)
4. `astrotime-mongodb` (Railway MongoDB + persistent volume)
5. `astrotime-redis` (Railway Redis + persistent volume)

## 4. Deployment Status
**NOT DEPLOYED** — Phase 1 source control audit and commit preparation completed; Phases 2–5 blocked pending Railway MCP/CLI authentication and missing third-party credentials.

## 5. Database Connectivity Status
- **Railway PostgreSQL / MongoDB / Redis:** Not provisioned.
- **Local Verification (non-production):** Alembic `20261210_0001` applied cleanly on local PostgreSQL 16; `21/21` pytest tests passed against local PostgreSQL 16 + Redis + `mongomock-motor`.

## 6. Migration Status
- **Production Railway PostgreSQL:** Pending first deployment (`alembic upgrade head` configured for single-replica startup in `start.sh`).

## 7. API Domain
- Not yet provisioned on Railway.

## 8. Health-Check Results
- `GET /health`: Not run (not deployed).
- `GET /ready`: Not run (not deployed).
- `GET /api/v1/health`: Not run (not deployed).

## 9. Integration Test Results
- Live Railway staging/production verification (auth, Razorpay test mode, webhook signature, wallet ledger, WebSocket chat, call tokens, R2 presigned URLs, worker execution): **Not executed** (blocked on Railway deployment & missing credentials).

## 10. Security Verification
- `.gitignore` verified for `.env`, `.venv/`, `.coverage`, `*.pem`, `*.key`, `serviceAccount*.json`, `firebase-*.json`.
- Secret scan of `astrotime-backend/` confirmed zero hardcoded secrets or `.env` files.
- `app/core/config.py` production guards verified (`APP_ENV=staging` required for Razorpay test mode before switching to `APP_ENV=production` + `RAZORPAY_MODE=live`).
- Live CORS, rate limiting, backups, and restart recovery: **Not executed** (not deployed).

## 11. Missing Credentials & Outstanding Blockers
1. **Railway Authentication:** `railway_mcp` tools are not exposed/authenticated in this session and `railway` CLI is not installed.
2. **GitHub Push Confirmation:** Local commit on `main` containing only `astrotime-backend/` must be reviewed and confirmed before `git push origin main`.
3. **Missing External Credentials:**
   - Firebase: `FIREBASE_PROJECT_ID`, `FIREBASE_CREDENTIALS_JSON` (or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`)
   - Razorpay (test mode for Phase 5 staging, live mode only after explicit approval): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - Calls: `CALL_PROVIDER` + `AGORA_APP_ID` / `AGORA_APP_CERTIFICATE` (or `ZEGO_APP_ID` / `ZEGO_SERVER_SECRET`)
   - Storage: `R2_ACCOUNT_ID`, `R2_ENDPOINT_URL`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
   - Routing: `CORS_ORIGINS`, `TRUSTED_HOSTS`
