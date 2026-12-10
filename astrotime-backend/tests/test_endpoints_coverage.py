"""Comprehensive API & service coverage tests for users, subscriptions, payouts, admin, notifications, and Zego."""

from __future__ import annotations

import json
import uuid
from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest

from app.core.config import get_settings
from app.db.postgres import get_session_factory
from app.models.postgres.base import UserRole
from app.models.postgres.subscription import SubscriptionPlan
from app.services.call_service import generate_call_token
from app.worker import process_notification_job
from tests.conftest import create_test_user


@pytest.mark.asyncio
async def test_users_sessions_notifications_and_reports(client):
    user, token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("500.00"))
    h = {"Authorization": f"Bearer {token}"}

    # User profile & FCM token & activity
    assert (await client.get("/api/v1/users/profile", headers=h)).status_code == 200
    upd = await client.put(
        "/api/v1/users/profile",
        headers=h,
        json={"full_name": "Aarav Updated", "place_of_birth": "Jaipur", "latitude": 26.9124, "longitude": 75.7873},
    )
    assert upd.status_code == 200
    assert upd.json()["data"]["place_of_birth"] == "Jaipur"

    assert (await client.post("/api/v1/users/fcm-token", headers=h, json={"fcm_token": "fcm_token_abcdef12345"})).status_code == 200
    act = await client.get("/api/v1/users/activity", headers=h)
    assert act.status_code == 200
    assert len(act.json()["data"]) >= 1

    # Sessions list & logout-all
    sess = await client.get("/api/v1/auth/sessions", headers=h)
    assert sess.status_code == 200
    assert len(sess.json()["data"]) == 1
    sid = sess.json()["data"][0]["id"]
    assert (await client.delete(f"/api/v1/auth/sessions/{sid}", headers=h)).status_code == 200
    assert (await client.get("/api/v1/auth/me", headers=h)).status_code == 401

    # New user for notifications, horoscope history, reports, and soft-delete
    user2, token2, _ = await create_test_user(role=UserRole.CUSTOMER)
    h2 = {"Authorization": f"Bearer {token2}"}
    await process_notification_job(
        json.dumps({"user_id": str(user2.id), "title": "Welcome", "body": "Namaste", "category": "system"})
    )
    notifs = await client.get("/api/v1/notifications", headers=h2)
    assert notifs.status_code == 200
    assert notifs.json()["meta"]["unread_count"] == 1
    nid = notifs.json()["data"][0]["notification_id"]
    assert (await client.put(f"/api/v1/notifications/{nid}/read", headers=h2)).status_code == 200
    assert (await client.put("/api/v1/notifications/read-all", headers=h2)).status_code == 200

    await client.post("/api/v1/horoscope/generate", headers=h2, json={"sign": "aries", "period_type": "daily"})
    h_hist = await client.get("/api/v1/horoscope/history", headers=h2)
    assert h_hist.status_code == 200
    assert h_hist.json()["meta"]["total"] == 1

    reports = await client.get("/api/v1/reports", headers=h2)
    assert reports.status_code == 200
    assert (await client.get("/api/v1/reports/nonexistent", headers=h2)).status_code == 404

    assert (await client.delete("/api/v1/users/me", headers=h2)).status_code == 200
    assert (await client.get("/api/v1/auth/me", headers=h2)).status_code == 401


@pytest.mark.asyncio
async def test_subscriptions_payouts_wallet_history_and_admin_endpoints(client):
    cust, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("200.00"))
    astro, astro_token, _ = await create_test_user(role=UserRole.ASTROLOGER, call_rate=Decimal("100.00"))
    _, admin_token, _ = await create_test_user(role=UserRole.ADMIN)

    cust_h = {"Authorization": f"Bearer {cust_token}"}
    astro_h = {"Authorization": f"Bearer {astro_token}"}
    admin_h = {"Authorization": f"Bearer {admin_token}"}

    # Seed a subscription plan
    factory = get_session_factory()
    async with factory() as db:
        plan = SubscriptionPlan(
            code="GOLD_MONTHLY",
            name="Gold Monthly",
            description="Priority consultations",
            price=Decimal("499.00"),
            interval_days=30,
            features={"priority": True},
        )
        db.add(plan)
        await db.commit()

    plans = await client.get("/api/v1/subscriptions/plans")
    assert plans.status_code == 200
    assert len(plans.json()["data"]) == 1

    mock_rzp = MagicMock()
    mock_rzp.order.create.return_value = {"id": "order_sub_001", "amount": 49900, "currency": "INR"}
    with patch("app.services.razorpay_service._get_razorpay_client", return_value=mock_rzp):
        sub_resp = await client.post(
            "/api/v1/subscriptions",
            headers=cust_h,
            json={"plan_code": "GOLD_MONTHLY", "idempotency_key": "sub-idem-001"},
        )
    assert sub_resp.status_code == 201
    sub_id = sub_resp.json()["data"]["subscription_id"]
    assert (await client.get("/api/v1/subscriptions/me", headers=cust_h)).status_code == 200
    assert (await client.post(f"/api/v1/subscriptions/{sub_id}/cancel", headers=cust_h)).status_code == 200

    # Payment & wallet history & invoices
    assert (await client.get("/api/v1/payments/history", headers=cust_h)).status_code == 200
    assert (await client.get("/api/v1/payments/invoices", headers=cust_h)).status_code == 200
    assert (await client.get("/api/v1/wallet/transactions", headers=cust_h)).status_code == 200

    # Astrologer directory & payout accounts & withdrawal request
    astro_list = await client.get("/api/v1/astrologers?specialization=Vedic&language=Hindi")
    assert astro_list.status_code == 200
    assert len(astro_list.json()["data"]) == 1
    assert (await client.get(f"/api/v1/astrologers/{astro.id}")).status_code == 200

    acct_resp = await client.post(
        "/api/v1/astrologers/me/payout-accounts",
        headers=astro_h,
        json={
            "account_type": "BANK_ACCOUNT",
            "account_holder_name": "Acharya Test",
            "account_number": "123456789012",
            "ifsc_code": "HDFC0001234",
        },
    )
    assert acct_resp.status_code == 201
    assert acct_resp.json()["data"]["account_number_masked"].endswith("9012")
    assert (await client.get("/api/v1/astrologers/me/payout-accounts", headers=astro_h)).status_code == 200

    # Withdrawal fails with insufficient earnings
    wd_fail = await client.post(
        "/api/v1/astrologers/me/withdrawals",
        headers=astro_h,
        json={"amount": "600.00", "idempotency_key": "wd-fail-001"},
    )
    assert wd_fail.status_code == 400

    # Admin monitoring endpoints
    for ep in [
        "/api/v1/admin/analytics",
        "/api/v1/admin/users",
        "/api/v1/admin/astrologers",
        "/api/v1/admin/payments",
        "/api/v1/admin/refunds",
        "/api/v1/admin/wallets",
        "/api/v1/admin/commissions",
        "/api/v1/admin/withdrawals",
        "/api/v1/admin/consultations",
        "/api/v1/admin/sessions/monitor",
        "/api/v1/admin/config",
    ]:
        r = await client.get(ep, headers=admin_h)
        assert r.status_code == 200, f"Failed {ep}: {r.text}"

    cfg = await client.put(
        "/api/v1/admin/config/maintenance_mode",
        headers=admin_h,
        json={"value": {"enabled": False}},
    )
    assert cfg.status_code == 200

    bcast = await client.post(
        "/api/v1/admin/notifications/broadcast",
        headers=admin_h,
        json={"title": "Festival Offer", "body": "Special Muhurat", "target_role": "CUSTOMER"},
    )
    assert bcast.status_code == 200
    assert bcast.json()["data"]["queued_recipients"] == 1


@pytest.mark.asyncio
async def test_bookings_calls_reject_and_astrologer_withdrawal_flow(client):
    from datetime import timedelta
    from sqlalchemy import select
    from app.models.postgres.base import utcnow
    from app.models.postgres.consultation import ConsultationBooking

    cust, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("1000.00"))
    astro, astro_token, _ = await create_test_user(role=UserRole.ASTROLOGER, call_rate=Decimal("600.00"))
    _, admin_token, _ = await create_test_user(role=UserRole.ADMIN)

    cust_h = {"Authorization": f"Bearer {cust_token}"}
    astro_h = {"Authorization": f"Bearer {astro_token}"}
    admin_h = {"Authorization": f"Bearer {admin_token}"}

    # Booking list & get & call reject
    b1 = (
        await client.post(
            "/api/v1/bookings",
            headers=cust_h,
            json={"astrologer_id": str(astro.id), "consultation_type": "VIDEO", "idempotency_key": "bk-rej-1"},
        )
    ).json()["data"]
    assert (await client.get("/api/v1/bookings", headers=cust_h)).status_code == 200
    assert (await client.get(f"/api/v1/bookings/{b1['id']}", headers=cust_h)).status_code == 200
    c1 = (await client.post("/api/v1/calls", headers=cust_h, json={"consultation_id": b1["id"], "call_type": "video"})).json()["data"]
    assert (await client.post(f"/api/v1/calls/{c1['call_id']}/reject", headers=astro_h, json={"reason": "busy"})).status_code == 200
    assert (await client.get("/api/v1/calls/history", headers=cust_h)).status_code == 200

    # Settle a 1-min booking so astrologer earns 480 net, wait 600*1 = 600 gross, 480 net; do 2 mins -> 960 net -> withdraw 600
    b2 = (
        await client.post(
            "/api/v1/bookings",
            headers=cust_h,
            json={"astrologer_id": str(astro.id), "consultation_type": "AUDIO", "idempotency_key": "bk-wd-2001"},
        )
    ).json()["data"]
    assert (await client.post(f"/api/v1/bookings/{b2['id']}/accept", headers=astro_h)).status_code == 200
    factory = get_session_factory()
    async with factory() as db:
        row = (await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == uuid.UUID(b2["id"])))).scalar_one()
        row.started_at = utcnow() - timedelta(seconds=90)
        await db.commit()
    await client.post(f"/api/v1/bookings/{b2['id']}/end", headers=cust_h, json={})

    acct = (
        await client.post(
            "/api/v1/astrologers/me/payout-accounts",
            headers=astro_h,
            json={"account_type": "UPI", "account_holder_name": "Acharya", "upi_id": "acharya@upi"},
        )
    ).json()["data"]

    wd = await client.post(
        "/api/v1/astrologers/me/withdrawals",
        headers=astro_h,
        json={"amount": "500.00", "payout_account_id": acct["id"], "idempotency_key": "wd-ok-001"},
    )
    assert wd.status_code == 201
    wid = wd.json()["data"]["id"]
    # Idempotent withdrawal retry returns same withdrawal
    wd_dup = await client.post(
        "/api/v1/astrologers/me/withdrawals",
        headers=astro_h,
        json={"amount": "500.00", "payout_account_id": acct["id"], "idempotency_key": "wd-ok-001"},
    )
    assert wd_dup.status_code == 201
    assert wd_dup.json()["data"]["id"] == wid

    assert (await client.put(f"/api/v1/admin/withdrawals/{wid}/status?new_status=COMPLETED", headers=admin_h)).status_code == 200
    assert (await client.get("/api/v1/chat/conversations", headers=cust_h)).status_code == 200
    assert (await client.get(f"/api/v1/chat/presence/{astro.id}", headers=cust_h)).status_code == 200
    assert (await client.post("/api/v1/auth/logout-all", headers=cust_h)).status_code == 200


def test_zego_token_generation(monkeypatch):
    monkeypatch.setenv("CALL_PROVIDER", "zego")
    monkeypatch.setenv("ZEGO_APP_ID", "12345678")
    monkeypatch.setenv("ZEGO_SERVER_SECRET", "12345678901234567890123456789012")
    get_settings.cache_clear()
    bundle = generate_call_token("room_abc", uuid.uuid4())
    assert bundle["provider"] == "zego"
    assert bundle["token"].startswith("04")
    monkeypatch.delenv("CALL_PROVIDER", raising=False)
    get_settings.cache_clear()
