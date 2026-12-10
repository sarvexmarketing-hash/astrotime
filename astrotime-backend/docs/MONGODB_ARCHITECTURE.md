# AstroTime MongoDB Collection Architecture

MongoDB handles high-volume communication, flexible profiles, astrology computations, and media metadata without duplicating PostgreSQL financial ledgers.

## Collections & Indexes (`app/db/mongodb.py`)

1. **`user_profiles`**
   - Unique index: `user_id`
   - Stores profile metadata, birth details, preferences, `avatar_r2_key`, and `fcm_tokens`.
2. **`chat_conversations`**
   - Unique indexes: `conversation_id`, `consultation_id`
   - Compound indexes: `(customer_id, last_message_at DESC)`, `(astrologer_id, last_message_at DESC)`
3. **`chat_messages`**
   - Unique index: `message_id`
   - Compound indexes: `(conversation_id, created_at DESC)`, `(consultation_id, created_at ASC)`, `(sender_id, created_at DESC)`
4. **`audio_call_metadata`**
   - Unique index: `call_id`
   - Indexes: `consultation_id`, `(customer_id, created_at DESC)`, `(astrologer_id, created_at DESC)`
5. **`video_call_metadata`**
   - Unique index: `call_id`
   - Indexes: `consultation_id`, `(customer_id, created_at DESC)`, `(astrologer_id, created_at DESC)`
6. **`call_session_logs`**
   - Compound index: `(call_id, timestamp ASC)`, `(consultation_id, timestamp ASC)`
   - **TTL index**: `expires_at` (`expireAfterSeconds=0`, 90-day retention)
7. **`user_activity`**
   - Compound index: `(user_id, created_at DESC)`
   - **TTL index**: `expires_at` (`expireAfterSeconds=0`, 90-day retention)
8. **`astrology_reports`**
   - Unique index: `report_id`; compound: `(user_id, created_at DESC)`
9. **`kundli_records`**
   - Unique index: `kundli_id`; compound: `(user_id, created_at DESC)`
10. **`horoscope_history`**
    - Compound index: `(user_id, period_type, period_date DESC)`
    - **TTL index**: `expires_at` (`expireAfterSeconds=0`, 180-day retention)
11. **`notifications`**
    - Unique index: `notification_id`; compound: `(user_id, created_at DESC)`
    - **TTL index**: `expires_at` (`expireAfterSeconds=0`, 90-day retention)
12. **`media_metadata`**
    - Unique indexes: `media_id`, `object_key`; compound: `(owner_id, created_at DESC)`
    - **TTL index**: `expires_at` (`expireAfterSeconds=0`, retention policy per media category)
    - Stores Cloudflare R2 object keys and ownership; large binary files are never stored in MongoDB.
13. **`consultation_transcripts`**
    - Unique indexes: `transcript_id`, `consultation_id`; compound: `(customer_id, created_at DESC)`
    - Enforces explicit participant consent before storing transcript segments.
