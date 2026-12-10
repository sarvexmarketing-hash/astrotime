# AstroTime PostgreSQL Database Schema

PostgreSQL is the single source of truth for all financial, identity, booking, billing, and audit records. Every table uses UUID primary keys, explicit foreign key constraints, `NUMERIC`/`DECIMAL` precision for currency, and ACID transaction boundaries.

## Tables Implemented

1. **`users`** — Relational identity (`id`, `firebase_uid`, `email`, `phone`, `full_name`, `role` [`CUSTOMER|ASTROLOGER|ADMIN|SUPER_ADMIN`], `status` [`ACTIVE|SUSPENDED|DELETED`], `is_verified`, `suspended_reason`, `last_login_at`).
2. **`user_sessions`** — Active/revoked device sessions (`user_id`, `jti`, `device_id`, `device_name`, `platform`, `ip_address`, `expires_at`, `revoked_at`).
3. **`astrologer_profiles`** — Verification status, per-minute rates (`chat_rate_per_min`, `call_rate_per_min`, `video_rate_per_min`), online/busy flags, languages, specializations, ratings.
4. **`wallets`** — One wallet per user (`balance >= 0`, `locked_balance >= 0`, `currency`, optimistic `version`), locked via `SELECT ... FOR UPDATE` on every mutation.
5. **`wallet_transactions`** — Immutable append-only ledger (`entry_type` [`CREDIT|DEBIT`], `amount > 0`, `balance_before`, `balance_after`, `purpose`, `reference_type`, `reference_id`, unique `idempotency_key`).
6. **`orders`** — Purchase/recharge order headers (`order_number`, `order_type`, `subtotal`, `tax_amount`, `total_amount`, `items`, unique `idempotency_key`).
7. **`payments`** — Razorpay payment intents (`order_id`, `gateway_order_id`, `gateway_payment_id`, `amount`, `purpose`, `status`, unique `idempotency_key`). Never stores card numbers or CVV.
8. **`payment_transactions`** — Gateway state transition history with redacted payloads (`raw_payload_redacted`).
9. **`refunds`** — Admin-initiated Razorpay refunds (`payment_id`, `gateway_refund_id`, `amount`, `reason`, `status`, `processed_by`, unique `idempotency_key`).
10. **`payment_webhook_events`** — Idempotent webhook log keyed by unique `event_id` with `signature_verified` and `payload_hash`.
11. **`subscription_plans`** — Plan catalog (`code`, `price`, `interval_days`, `features`).
12. **`subscriptions`** — User subscriptions (`plan_id`, `status`, `current_period_start`, `current_period_end`, `cancel_at_period_end`).
13. **`subscription_payments`** — Billing cycle payment records linked to `subscriptions` and `payments`.
14. **`invoices`** — Issued invoices linked 1:1 to `orders` (`invoice_number`, `pdf_r2_key`).
15. **`consultation_bookings`** — Authoritative consultation state machine (`REQUESTED -> ACCEPTED -> ACTIVE -> ENDED`, `billable_seconds`, `billed_minutes`, `total_charged`).
16. **`astrologer_earnings`** — Per-consultation net payout breakdown (`gross_amount`, `commission_rate`, `platform_fee`, `net_amount`).
17. **`payout_accounts`** — Masked bank account / UPI payout destinations (`account_number_masked`, `ifsc_code`, `upi_id`).
18. **`astrologer_withdrawals`** — Idempotent astrologer withdrawal requests (`amount`, `status`, `processed_by`).
19. **`platform_commissions`** — Platform commission ledger linked 1:1 to `consultation_bookings` and `astrologer_earnings`.
20. **`audit_logs`** — Immutable security & admin audit trail.
21. **`platform_configs`** — Key-value JSONB configuration entries.

## Migration Management
- Initial migration: `alembic/versions/20261210_0001_initial_schema.py`
- Run migrations: `alembic upgrade head`
