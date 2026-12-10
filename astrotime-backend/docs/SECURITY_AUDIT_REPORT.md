# AstroTime Backend Security Audit Report

**Scope:** `astrotime-backend/` (FastAPI API, Worker, PostgreSQL models & Alembic migrations, MongoDB collections, Redis integration, Razorpay, Firebase Auth, Agora/ZegoCloud RTC, Cloudflare R2 media).

## Security Controls Implemented

1. **Authentication & Session Revocation (`app/core/security.py`, `app/services/auth_service.py`)**
   - Firebase ID tokens are verified server-side via `firebase_admin.auth.verify_id_token(..., check_revoked=True)`.
   - Role self-escalation is blocked on signup (`FirebaseAuthRequest.role` restricted to `CUSTOMER` | `ASTROLOGER`; `ADMIN` and `SUPER_ADMIN` can never be self-assigned).
   - Backend session JWTs carry a unique `jti` tracked in PostgreSQL (`user_sessions`) and revoked immediately in both PostgreSQL and Redis on logout, session deletion, or admin suspension.
   - Suspended or deleted accounts are blocked from authenticated APIs (`HTTP 403`).

2. **Financial & Payment Integrity (`app/services/wallet_service.py`, `app/services/razorpay_service.py`, `app/services/billing_service.py`)**
   - No client-supplied wallet balance updates exist; `GET /api/v1/wallet` is strictly read-only.
   - All wallet mutations acquire PostgreSQL row-level `SELECT ... FOR UPDATE` locks, enforce `balance >= 0` check constraints, and write immutable append-only `wallet_transactions` ledger rows with unique `idempotency_key`.
   - Razorpay checkout verification validates the HMAC-SHA256 signature **and** confirms capture status and amount directly with Razorpay's API before crediting wallets or activating subscriptions.
   - Razorpay webhooks validate `X-Razorpay-Signature` with constant-time `hmac.compare_digest` and deduplicate via `payment_webhook_events.event_id`.
   - Card numbers and CVVs are never stored anywhere in PostgreSQL, MongoDB, or logs.

3. **Authorization & Injection Protection**
   - Ownership checks are enforced on consultation bookings, chat history, WebSocket rooms, call sessions, saved Kundlis, astrology reports, and R2 media download URLs.
   - SQL injection is prevented via SQLAlchemy 2.0 parameterized ORM queries; MongoDB queries use explicit dict filters and validated Pydantic v2 schemas.
   - Filenames for R2 presigned uploads are sanitized (`os.path.basename` + character allowlist) to prevent path traversal, and `content_type` is restricted per media category.
   - Provider secrets (`AGORA_APP_CERTIFICATE`, `ZEGO_SERVER_SECRET`, `RAZORPAY_KEY_SECRET`, `R2_SECRET_ACCESS_KEY`) never leave the backend.

4. **Transport, Middleware & Logging (`app/main.py`, `app/core/logging.py`, `app/core/config.py`)**
   - Production startup validator fails fast if `APP_ENV=production` is paired with `DEBUG=true`, weak `JWT_SECRET`, `RAZORPAY_MODE=test`, missing Razorpay/Firebase config, or wildcard CORS origins.
   - Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cache-Control: no-store`) and `TrustedHostMiddleware` (in production) are enabled.
   - Request payload size is capped (`MAX_REQUEST_BODY_BYTES`, returning `413`), and Redis-backed sliding-window rate limiting is enforced (`429`).
   - Structured JSON logging automatically redacts tokens, secrets, passwords, and card-like patterns.
   - `.gitignore` excludes `.env*` (except `.env.example`), `.pem`, `.key`, and Firebase service account JSON files.
