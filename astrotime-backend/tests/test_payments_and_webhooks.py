"""Tests for Razorpay order creation, signature verification, webhook idempotency, and refunds."""

from __future__ import annotations

import hashlib
import hmac
import json
from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest

from app.core.config import get_settings
from app.models.postgres.base import UserRole
from tests.conftest import create_test_user


def _sign(body: str, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).hexdigest()


@pytest.mark.asyncio
async def test_payment_order_verify_webhook_idempotency_and_refund(client):
    _, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("0.00"))
    _, admin_token, _ = await create_test_user(role=UserRole.ADMIN)
    headers = {"Authorization": f"Bearer {cust_token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    mock_rzp = MagicMock()
    mock_rzp.order.create.return_value = {"id": "order_rzp_001", "amount": 50000, "currency": "INR"}
    mock_rzp.payment.fetch.return_value = {
        "id": "pay_rzp_001",
        "order_id": "order_rzp_001",
        "status": "captured",
        "amount": 50000,
    }
    mock_rzp.payment.refund.return_value = {"id": "rfnd_rzp_001", "amount": 50000, "status": "processed"}

    with patch("app.services.razorpay_service._get_razorpay_client", return_value=mock_rzp):
        create_resp = await client.post(
            "/api/v1/payments/orders",
            headers=headers,
            json={
                "amount": "500.00",
                "currency": "INR",
                "purpose": "WALLET_RECHARGE",
                "idempotency_key": "idem-order-500-1",
            },
        )
        assert create_resp.status_code == 201
        order_data = create_resp.json()["data"]
        assert order_data["gateway_order_id"] == "order_rzp_001"

        # Same idempotency key returns same order without calling Razorpay again
        dup_resp = await client.post(
            "/api/v1/payments/orders",
            headers=headers,
            json={
                "amount": "500.00",
                "currency": "INR",
                "purpose": "WALLET_RECHARGE",
                "idempotency_key": "idem-order-500-1",
            },
        )
        assert dup_resp.status_code == 201
        assert mock_rzp.order.create.call_count == 1

        # Forged signature must fail
        bad_verify = await client.post(
            "/api/v1/payments/verify",
            headers=headers,
            json={
                "razorpay_order_id": "order_rzp_001",
                "razorpay_payment_id": "pay_rzp_001",
                "razorpay_signature": "bad_signature_value",
            },
        )
        assert bad_verify.status_code == 400

        # Valid signature settles wallet once
        good_sig = _sign("order_rzp_001|pay_rzp_001", get_settings().RAZORPAY_KEY_SECRET)
        good_verify = await client.post(
            "/api/v1/payments/verify",
            headers=headers,
            json={
                "razorpay_order_id": "order_rzp_001",
                "razorpay_payment_id": "pay_rzp_001",
                "razorpay_signature": good_sig,
            },
        )
        assert good_verify.status_code == 200
        assert good_verify.json()["data"]["wallet_balance"] == 500.0

        # Webhook for same payment must be idempotent and NOT double-credit wallet
        webhook_payload = json.dumps(
            {
                "id": "evt_rzp_1",
                "event": "payment.captured",
                "payload": {"payment": {"entity": {"id": "pay_rzp_001", "order_id": "order_rzp_001", "amount": 50000}}},
            }
        )
        wh_sig = _sign(webhook_payload, get_settings().RAZORPAY_WEBHOOK_SECRET)
        wh_resp = await client.post(
            "/api/v1/payments/webhook/razorpay",
            content=webhook_payload,
            headers={"X-Razorpay-Signature": wh_sig, "X-Razorpay-Event-Id": "evt_rzp_1", "Content-Type": "application/json"},
        )
        assert wh_resp.status_code == 200

        # Duplicate webhook event ID must be ignored
        wh_dup = await client.post(
            "/api/v1/payments/webhook/razorpay",
            content=webhook_payload,
            headers={"X-Razorpay-Signature": wh_sig, "X-Razorpay-Event-Id": "evt_rzp_1", "Content-Type": "application/json"},
        )
        assert wh_dup.status_code == 200
        assert wh_dup.json()["data"]["status"] == "duplicate_ignored"

        # Invalid webhook signature must be rejected
        wh_bad = await client.post(
            "/api/v1/payments/webhook/razorpay",
            content=webhook_payload,
            headers={"X-Razorpay-Signature": "invalid", "X-Razorpay-Event-Id": "evt_rzp_bad", "Content-Type": "application/json"},
        )
        assert wh_bad.status_code == 400

        wallet_after = await client.get("/api/v1/wallet", headers=headers)
        assert wallet_after.json()["data"]["balance"] == 500.0

        # Admin refund reverses wallet balance atomically
        refund_resp = await client.post(
            "/api/v1/payments/refunds",
            headers=admin_headers,
            json={"payment_id": order_data["payment_id"], "reason": "Customer requested refund", "idempotency_key": "rfnd-idem-1"},
        )
        assert refund_resp.status_code == 200
        assert refund_resp.json()["data"]["status"] == "PROCESSED"

        wallet_refunded = await client.get("/api/v1/wallet", headers=headers)
        assert wallet_refunded.json()["data"]["balance"] == 0.0
