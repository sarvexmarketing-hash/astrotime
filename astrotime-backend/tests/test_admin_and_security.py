"""Security & Admin RBAC tests: access control, audit logs, SQLi/NoSQLi validation, secret redaction."""

from __future__ import annotations

from decimal import Decimal

import pytest

from app.core.logging import redact_value
from app.models.postgres.base import UserRole
from tests.conftest import create_test_user


@pytest.mark.asyncio
async def test_admin_controls_audit_logs_and_injection_guards(client):
    cust, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER, balance=Decimal("100.00"))
    astro, astro_token, _ = await create_test_user(role=UserRole.ASTROLOGER, verified_astrologer=False)
    _, admin_token, _ = await create_test_user(role=UserRole.ADMIN)

    cust_h = {"Authorization": f"Bearer {cust_token}"}
    astro_h = {"Authorization": f"Bearer {astro_token}"}
    admin_h = {"Authorization": f"Bearer {admin_token}"}

    # Unverified astrologer cannot go online
    go_online = await client.put("/api/v1/astrologers/me/status", headers=astro_h, json={"is_online": True})
    assert go_online.status_code == 403

    # Non-admin blocked from admin endpoints
    assert (await client.put(f"/api/v1/admin/astrologers/{astro.id}/verify", headers=cust_h, json={"verification_status": "APPROVED"})).status_code == 403
    assert (await client.get("/api/v1/admin/audit-logs", headers=astro_h)).status_code == 403

    # Admin verifies astrologer -> audit log created -> astrologer can now go online
    verify = await client.put(
        f"/api/v1/admin/astrologers/{astro.id}/verify",
        headers=admin_h,
        json={"verification_status": "APPROVED", "notes": "Certificates checked"},
    )
    assert verify.status_code == 200
    assert verify.json()["data"]["is_verified"] is True

    go_online_ok = await client.put("/api/v1/astrologers/me/status", headers=astro_h, json={"is_online": True})
    assert go_online_ok.status_code == 200
    assert go_online_ok.json()["data"]["is_online"] is True

    # SQL injection payload in search query is safely parameterized
    sqli = await client.get("/api/v1/astrologers?search=' OR 1=1; --", headers=cust_h)
    assert sqli.status_code == 200
    assert sqli.json()["data"] == []

    # Admin suspends customer -> customer's existing JWT is immediately rejected
    susp = await client.put(
        f"/api/v1/admin/users/{cust.id}/status",
        headers=admin_h,
        json={"status": "SUSPENDED", "reason": "Policy violation"},
    )
    assert susp.status_code == 200
    assert (await client.get("/api/v1/wallet", headers=cust_h)).status_code == 401

    logs = await client.get("/api/v1/admin/audit-logs", headers=admin_h)
    assert logs.status_code == 200
    actions = [entry["action"] for entry in logs.json()["data"]]
    assert "ASTROLOGER_VERIFICATION_APPROVED" in actions
    assert "USER_STATUS_SUSPENDED" in actions


def test_secret_and_card_redaction():
    sample = {
        "authorization": "Bearer eyJhbGciOiJIUzI1NiJ9.secret.sig",
        "razorpay_key_secret": "rzp_live_secret_xyz",
        "nested": {"cvv": "123", "note": "Bearer mytoken123"},
    }
    redacted = redact_value(sample)
    assert redacted["authorization"] == "[REDACTED]"
    assert redacted["razorpay_key_secret"] == "[REDACTED]"
    assert redacted["nested"]["cvv"] == "[REDACTED]"
    assert "mytoken123" not in redacted["nested"]["note"]


@pytest.mark.asyncio
async def test_oversized_payload_rejected_and_rate_limit_enforced(client):
    big = await client.post(
        "/api/v1/auth/firebase",
        headers={"Content-Length": str(10 * 1024 * 1024)},
        json={"id_token": "z" * 30},
    )
    assert big.status_code == 413

    from app.core.rate_limit import check_rate_limit
    from app.core.exceptions import AppError

    for _ in range(3):
        await check_rate_limit("pytest-rl-key", limit=3, window_seconds=60)
    with pytest.raises(AppError) as exc:
        await check_rate_limit("pytest-rl-key", limit=3, window_seconds=60)
    assert exc.value.status_code == 429
