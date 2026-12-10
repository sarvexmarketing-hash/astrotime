"""Tests for Firebase Auth verification, RBAC permissions, suspension, and session revocation."""

from __future__ import annotations

from unittest.mock import patch

import pytest

from app.models.postgres.base import UserRole, UserStatus
from tests.conftest import create_test_user


@pytest.mark.asyncio
async def test_firebase_login_creates_customer_and_wallet(client):
    fake_claims = {
        "uid": "firebase-user-123",
        "email": "seeker@astrotime.app",
        "email_verified": True,
        "name": "Seeker One",
    }
    with patch("app.services.auth_service.verify_firebase_id_token", return_value=fake_claims):
        resp = await client.post(
            "/api/v1/auth/firebase",
            json={"id_token": "x" * 30, "role": "CUSTOMER", "device_name": "Web"},
        )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["user"]["role"] == "CUSTOMER"
    token = data["access_token"]

    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["data"]["email"] == "seeker@astrotime.app"

    wallet = await client.get("/api/v1/wallet", headers={"Authorization": f"Bearer {token}"})
    assert wallet.status_code == 200
    assert wallet.json()["data"]["balance"] == 0.0


@pytest.mark.asyncio
async def test_role_escalation_blocked_on_firebase_signup(client):
    with patch(
        "app.services.auth_service.verify_firebase_id_token",
        return_value={"uid": "fb-hacker", "email": "hacker@test.com"},
    ):
        resp = await client.post(
            "/api/v1/auth/firebase",
            json={"id_token": "y" * 30, "role": "ADMIN"},
        )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_logout_revokes_session_immediately(client):
    _, token, _ = await create_test_user(role=UserRole.CUSTOMER)
    headers = {"Authorization": f"Bearer {token}"}

    ok_resp = await client.get("/api/v1/auth/me", headers=headers)
    assert ok_resp.status_code == 200

    logout_resp = await client.post("/api/v1/auth/logout", headers=headers)
    assert logout_resp.status_code == 200

    after = await client.get("/api/v1/auth/me", headers=headers)
    assert after.status_code == 401


@pytest.mark.asyncio
async def test_suspended_user_and_non_admin_rbac(client):
    _, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER)
    resp = await client.get("/api/v1/admin/analytics", headers={"Authorization": f"Bearer {cust_token}"})
    assert resp.status_code == 403

    _, susp_token, _ = await create_test_user(role=UserRole.CUSTOMER, status=UserStatus.SUSPENDED)
    resp2 = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {susp_token}"})
    assert resp2.status_code == 403
