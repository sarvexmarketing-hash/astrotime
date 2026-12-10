# AstroTime Backend Environment Variables

Use Railway service reference variables in `ASTROTIME-PRODUCTION` so credentials are never hardcoded.

| Variable | Service | Required in Prod | Description |
| --- | --- | --- | --- |
| `APP_ENV` | `api`, `worker` | Yes | Set to `production` on Railway |
| `PORT` | `api` | Auto | Provided by Railway |
| `BASE_URL` | `api` | Yes | Public HTTPS URL of `astrotime-api` |
| `CORS_ORIGINS` | `api` | Yes | Comma-separated AstroTime web origins (no `*` in prod) |
| `TRUSTED_HOSTS` | `api` | Yes | Comma-separated allowed Host headers |
| `DATABASE_URL` | `api`, `worker` | Yes | `${{astrotime-postgres.DATABASE_URL}}` |
| `MONGODB_URI` | `api`, `worker` | Yes | `${{astrotime-mongodb.MONGO_URL}}` |
| `MONGODB_DB_NAME` | `api`, `worker` | Yes | `astrotime` |
| `REDIS_URL` | `api`, `worker` | Yes | `${{astrotime-redis.REDIS_URL}}` |
| `JWT_SECRET` | `api`, `worker` | Yes | Random >= 32 char secret |
| `FIREBASE_PROJECT_ID` | `api`, `worker` | Yes | AstroTime Firebase project ID |
| `FIREBASE_CREDENTIALS_JSON` | `api`, `worker` | Yes* | Single-line Firebase service account JSON (*or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`) |
| `RAZORPAY_KEY_ID` | `api` | Yes | Live key `rzp_live_...` |
| `RAZORPAY_KEY_SECRET` | `api` | Yes | Live key secret |
| `RAZORPAY_WEBHOOK_SECRET` | `api` | Yes | Razorpay webhook signing secret |
| `RAZORPAY_MODE` | `api` | Yes | Must be `live` in production |
| `CALL_PROVIDER` | `api` | Yes | `agora` or `zego` |
| `AGORA_APP_ID` / `AGORA_APP_CERTIFICATE` | `api` | If `agora` | Agora RTC credentials |
| `ZEGO_APP_ID` / `ZEGO_SERVER_SECRET` | `api` | If `zego` | ZegoCloud credentials |
| `R2_ACCOUNT_ID`, `R2_ENDPOINT_URL`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | `api` | Yes | Cloudflare R2 S3 credentials |
| `ASTROLOGY_API_PROVIDER` | `api` | Optional | `builtin` (default) or `external` |
