# AstroTime Next.js Frontend API Integration Guide

## 1. Base URL & WebSocket Configuration

Set in Next.js `.env.local` (Customer, Astrologer, and Admin apps):

```env
NEXT_PUBLIC_API_URL=https://<your-astrotime-api-domain>/api/v1
NEXT_PUBLIC_WS_URL=wss://<your-astrotime-api-domain>/api/v1
```

## 2. Standard Response & Error Envelope

All REST endpoints return:
```json
{
  "success": true,
  "data": { ... },
  "error": null,
  "meta": { "page": 1, "limit": 20, "total": 100 }
}
```
Errors return HTTP `4xx`/`5xx` with `"success": false` and `"error": { "code": "...", "message": "...", "request_id": "..." }`.

## 3. Authentication Flow (Firebase -> Backend Session JWT)

1. Sign in via Firebase Web SDK (`signInWithPhoneNumber` or `signInWithPopup` in `src/lib/firebase.ts`).
2. Obtain Firebase ID token: `const idToken = await userCredential.user.getIdToken();`
3. Exchange with backend:
   ```ts
   POST /api/v1/auth/firebase
   { "id_token": idToken, "role": "CUSTOMER", "device_name": "Web Browser", "platform": "web" }
   ```
4. Store the returned `data.access_token` and pass `Authorization: Bearer <access_token>` on all API calls.
5. On logout, call `POST /api/v1/auth/logout` so the session `jti` is revoked in PostgreSQL and Redis.

## 4. Wallet & Razorpay Payment Flow

1. Fetch wallet balance (read-only): `GET /api/v1/wallet` and ledger: `GET /api/v1/wallet/transactions?page=1&limit=20`.
2. Create order with a unique client `idempotency_key`:
   ```ts
   POST /api/v1/payments/orders
   { "amount": 500, "currency": "INR", "purpose": "WALLET_RECHARGE", "idempotency_key": crypto.randomUUID() }
   ```
3. Open Razorpay Checkout using `data.key_id` and `data.gateway_order_id`.
4. In Razorpay `handler(response)`, verify server-side:
   ```ts
   POST /api/v1/payments/verify
   {
     "razorpay_order_id": response.razorpay_order_id,
     "razorpay_payment_id": response.razorpay_payment_id,
     "razorpay_signature": response.razorpay_signature
   }
   ```
   The backend verifies the HMAC signature **and** fetches payment capture status directly from Razorpay before crediting the wallet.

## 5. Bookings & Real-Time Chat (REST + WebSockets)

1. Book consultation: `POST /api/v1/bookings` with `{ astrologer_id, consultation_type: "CHAT" | "AUDIO" | "VIDEO", idempotency_key }`.
2. Connect WebSocket:
   ```ts
   const ws = new WebSocket(`${process.env.NEXT_PUBLIC_WS_URL}/chat/ws/${consultationId}?token=${accessToken}`);
   ```
3. Send events:
   - Typing indicator: `ws.send(JSON.stringify({ event: "typing", is_typing: true }))`
   - Chat message: `ws.send(JSON.stringify({ event: "message", content: "Namaste", message_type: "text" }))`
   - Read receipt: `ws.send(JSON.stringify({ event: "read_receipt", message_ids: [msgId] }))`
4. Paginated history: `GET /api/v1/chat/messages/${consultationId}?page=1&limit=50`.
5. Image attachments: request a presigned URL via `POST /api/v1/reports/media/upload-url`, `PUT` the file directly to R2, then pass `attachment_r2_key` when sending the message.

## 6. Audio & Video Calls (Agora / ZegoCloud)

1. Create call session: `POST /api/v1/calls` `{ "consultation_id": id, "call_type": "audio" | "video" }`.
2. Join channel using `data.rtc.app_id`, `data.rtc.channel_name`, and `data.rtc.token` (provider secrets never leave the backend).
3. Accept/Reject/Reconnect/End:
   - `POST /api/v1/calls/{callId}/accept`
   - `POST /api/v1/calls/{callId}/reject`
   - `POST /api/v1/calls/{callId}/reconnect` (re-issues token on transient disconnect after checking balance)
   - `POST /api/v1/calls/{callId}/end` (triggers authoritative backend duration & atomic wallet/commission settlement)

## 7. Astrology Endpoints

- `POST /api/v1/kundli/generate` (returns `calculated_data` and `interpretation` separately)
- `POST /api/v1/kundli/compatibility`
- `GET /api/v1/kundli/saved`
- `POST /api/v1/horoscope/generate`
- `GET /api/v1/reports`
