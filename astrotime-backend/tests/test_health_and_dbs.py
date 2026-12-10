"""Tests for /health, /ready, /api/v1/health and PostgreSQL/MongoDB/Redis connectivity."""

from __future__ import annotations

import pytest


@pytest.mark.asyncio
async def test_health_endpoints_expose_no_secrets(client):
    resp = await client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "secret" not in str(body).lower()
    assert "password" not in str(body).lower()

    ready = await client.get("/ready")
    assert ready.status_code == 200
    rdata = ready.json()
    assert rdata["status"] == "ready"
    assert rdata["dependencies"]["postgresql"] == "up"
    assert rdata["dependencies"]["mongodb"] == "up"
    assert rdata["dependencies"]["redis"] == "up"

    v1 = await client.get("/api/v1/health")
    assert v1.status_code == 200
    assert v1.json()["status"] == "ready"
