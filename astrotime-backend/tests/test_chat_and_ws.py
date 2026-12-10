"""Tests for MongoDB chat ownership, pagination, read receipts, transcripts, and WebSocket messaging."""

from __future__ import annotations

from decimal import Decimal

import pytest
from starlette.testclient import TestClient

from app.main import create_app
from app.models.postgres.base import UserRole
from tests.conftest import create_test_user


@pytest.mark.asyncio
async def test_chat_permissions_pagination_and_receipts(client):
    cust, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("200.00"))
    astro, astro_token, _ = await create_test_user(role=UserRole.ASTROLOGER)
    _, outsider_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("100.00"))

    cust_h = {"Authorization": f"Bearer {cust_token}"}
    astro_h = {"Authorization": f"Bearer {astro_token}"}
    out_h = {"Authorization": f"Bearer {outsider_token}"}

    booking_resp = await client.post(
        "/api/v1/bookings",
        headers=cust_h,
        json={"astrologer_id": str(astro.id), "consultation_type": "CHAT", "idempotency_key": "chat-book-1"},
    )
    assert booking_resp.status_code == 201
    cid = booking_resp.json()["data"]["id"]

    # Outsider cannot read or send messages
    assert (await client.get(f"/api/v1/chat/messages/{cid}", headers=out_h)).status_code == 403
    assert (
        await client.post("/api/v1/chat/send", headers=out_h, json={"consultation_id": cid, "content": "intrude"})
    ).status_code == 403

    # Send 3 messages and paginate
    for i in range(3):
        send_resp = await client.post(
            "/api/v1/chat/send",
            headers=cust_h,
            json={"consultation_id": cid, "content": f"Hello Acharya {i}"},
        )
        assert send_resp.status_code == 201

    page1 = await client.get(f"/api/v1/chat/messages/{cid}?page=1&limit=2", headers=astro_h)
    assert page1.status_code == 200
    assert len(page1.json()["data"]) == 2
    assert page1.json()["meta"]["total"] == 3

    msg_ids = [m["message_id"] for m in page1.json()["data"]]
    read_resp = await client.post(
        f"/api/v1/chat/{cid}/read",
        headers=astro_h,
        json={"message_ids": msg_ids},
    )
    assert read_resp.status_code == 200
    assert read_resp.json()["data"]["marked_read"] == 2

    # Transcript requires explicit consent
    no_consent = await client.post(
        f"/api/v1/chat/{cid}/transcript",
        headers=cust_h,
        json={"speaker_role": "CUSTOMER", "text": "test", "consent_granted": False},
    )
    assert no_consent.status_code == 403
    with_consent = await client.post(
        f"/api/v1/chat/{cid}/transcript",
        headers=cust_h,
        json={"speaker_role": "CUSTOMER", "text": "Please record this advice.", "consent_granted": True},
    )
    assert with_consent.status_code == 200


@pytest.mark.asyncio
async def test_websocket_connectivity_and_authorization(clean_state):
    _, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("200.00"))
    astro, astro_token, _ = await create_test_user(role=UserRole.ASTROLOGER)
    _, outsider_token, _ = await create_test_user(role=UserRole.CUSTOMER)

    app = create_app()
    with TestClient(app) as sync_client:
        booking = sync_client.post(
            "/api/v1/bookings",
            headers={"Authorization": f"Bearer {cust_token}"},
            json={"astrologer_id": str(astro.id), "consultation_type": "CHAT", "idempotency_key": "ws-book-1"},
        ).json()["data"]
        cid = booking["id"]

        # Unauthenticated WS rejected
        with pytest.raises(Exception):
            with sync_client.websocket_connect(f"/api/v1/chat/ws/{cid}"):
                pass

        # Outsider WS rejected
        with pytest.raises(Exception):
            with sync_client.websocket_connect(f"/api/v1/chat/ws/{cid}?token={outsider_token}"):
                pass

        # Customer & Astrologer WS exchange typing + message
        with sync_client.websocket_connect(f"/api/v1/chat/ws/{cid}?token={cust_token}") as ws_cust:
            with sync_client.websocket_connect(f"/api/v1/chat/ws/{cid}?token={astro_token}") as ws_astro:
                # Consume initial presence event on customer socket
                presence_evt = ws_cust.receive_json()
                assert presence_evt["event"] == "presence"

                ws_cust.send_json({"event": "typing", "is_typing": True})
                typing_evt = ws_astro.receive_json()
                assert typing_evt["event"] == "typing"
                assert typing_evt["data"]["is_typing"] is True

                ws_cust.send_json({"event": "message", "content": "Namaste via WS"})
                msg_evt = ws_astro.receive_json()
                assert msg_evt["event"] == "message"
                assert msg_evt["data"]["content"] == "Namaste via WS"
