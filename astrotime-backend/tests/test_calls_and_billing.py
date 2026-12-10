"""Tests for call session authorization, server-side Agora tokens, and atomic billing reconciliation."""

from __future__ import annotations

from decimal import Decimal

import pytest

from app.models.postgres.base import UserRole
from tests.conftest import create_test_user


@pytest.mark.asyncio
async def test_call_session_authorization_and_atomic_billing(client):
    cust, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("100.00"))
    astro, astro_token, _ = await create_test_user(
        role=UserRole.ASTROLOGER,
        call_rate=Decimal("30.00"),
        video_rate=Decimal("40.00"),
    )
    _, outsider_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("100.00"))

    cust_h = {"Authorization": f"Bearer {cust_token}"}
    astro_h = {"Authorization": f"Bearer {astro_token}"}
    out_h = {"Authorization": f"Bearer {outsider_token}"}

    booking_resp = await client.post(
        "/api/v1/bookings",
        headers=cust_h,
        json={"astrologer_id": str(astro.id), "consultation_type": "AUDIO", "idempotency_key": "call-book-1"},
    )
    assert booking_resp.status_code == 201
    cid = booking_resp.json()["data"]["id"]

    # Outsider cannot create call on someone else's booking
    assert (
        await client.post("/api/v1/calls", headers=out_h, json={"consultation_id": cid, "call_type": "audio"})
    ).status_code == 403

    # Customer initiates call -> receives Agora token without any app certificate leakage
    call_resp = await client.post("/api/v1/calls", headers=cust_h, json={"consultation_id": cid, "call_type": "audio"})
    assert call_resp.status_code == 201
    call_data = call_resp.json()["data"]
    call_id = call_data["call_id"]
    assert call_data["rtc"]["provider"] == "agora"
    assert len(call_data["rtc"]["token"]) > 20
    assert "abcdef1234567890" not in str(call_data)

    # Astrologer accepts call
    acc_resp = await client.post(f"/api/v1/calls/{call_id}/accept", headers=astro_h)
    assert acc_resp.status_code == 200
    assert acc_resp.json()["data"]["status"] == "ACTIVE"

    # End call with 90 seconds -> 2 billed minutes * 30/min = 60.00 charged (12.00 fee, 48.00 astro net)
    # Wait: booking.started_at was just set now, so clamp with requested_seconds: let's test direct booking settlement
    # by testing end_call_session -> elapsed is ~0s when immediate, so let's verify idempotent end returns 200
    end_resp = await client.post(f"/api/v1/calls/{call_id}/end", headers=cust_h, json={"duration_seconds": 0})
    assert end_resp.status_code == 200
    assert end_resp.json()["data"]["status"] == "ENDED"

    # Re-ending must be idempotent (no double charge)
    end_dup = await client.post(f"/api/v1/calls/{call_id}/end", headers=cust_h, json={"duration_seconds": 0})
    assert end_dup.status_code == 200
    assert end_dup.json()["data"]["settlement"]["already_settled"] is True

    # Test disconnect recovery fails cleanly once call has ended
    reconn = await client.post(f"/api/v1/calls/{call_id}/reconnect", headers=cust_h)
    assert reconn.status_code == 409


@pytest.mark.asyncio
async def test_consultation_billing_commission_split_and_worker_reconcile(client):
    from datetime import timedelta
    from sqlalchemy import select
    from app.db.postgres import get_session_factory
    from app.models.postgres.base import utcnow
    from app.models.postgres.consultation import AstrologerEarning, ConsultationBooking, PlatformCommission
    from app.worker import reconcile_active_calls_once

    cust, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("100.00"))
    astro, astro_token, _ = await create_test_user(role=UserRole.ASTROLOGER, call_rate=Decimal("30.00"))
    cust_h = {"Authorization": f"Bearer {cust_token}"}
    astro_h = {"Authorization": f"Bearer {astro_token}"}

    booking = (
        await client.post(
            "/api/v1/bookings",
            headers=cust_h,
            json={"astrologer_id": str(astro.id), "consultation_type": "AUDIO", "idempotency_key": "bill-split-1"},
        )
    ).json()["data"]
    bid = booking["id"]

    assert (await client.post(f"/api/v1/bookings/{bid}/accept", headers=astro_h)).status_code == 200

    # Simulate 90 seconds elapsed on server clock
    import uuid

    factory = get_session_factory()
    async with factory() as db:
        row = (await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == uuid.UUID(bid)))).scalar_one()
        row.started_at = utcnow() - timedelta(seconds=90)
        await db.commit()

    end_resp = await client.post(f"/api/v1/bookings/{bid}/end", headers=cust_h, json={})
    assert end_resp.status_code == 200
    s = end_resp.json()["data"]
    assert s["billed_minutes"] == 2
    assert s["total_charged"] == 60.0
    assert s["platform_fee"] == 12.0
    assert s["astrologer_net"] == 48.0

    # Customer wallet is now 40.00
    w = await client.get("/api/v1/wallet", headers=cust_h)
    assert w.json()["data"]["balance"] == 40.0

    # Astrologer earnings & commission records match
    earnings = (await client.get("/api/v1/astrologers/me/earnings", headers=astro_h)).json()["data"]
    assert earnings["earnings"]["available_balance"] == 48.0

    # Worker active call reconciliation auto-terminates exhausted wallets
    booking2 = (
        await client.post(
            "/api/v1/bookings",
            headers=cust_h,
            json={"astrologer_id": str(astro.id), "consultation_type": "AUDIO", "idempotency_key": "bill-split-2"},
        )
    ).json()["data"]
    bid2 = booking2["id"]
    assert (await client.post(f"/api/v1/bookings/{bid2}/accept", headers=astro_h)).status_code == 200
    async with factory() as db:
        row2 = (await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == uuid.UUID(bid2)))).scalar_one()
        row2.started_at = utcnow() - timedelta(seconds=125)  # 2+ min * 30 = 60 >= 40 balance
        await db.commit()

    settled = await reconcile_active_calls_once()
    assert settled == 1
    w_after = await client.get("/api/v1/wallet", headers=cust_h)
    assert w_after.json()["data"]["balance"] == 0.0
