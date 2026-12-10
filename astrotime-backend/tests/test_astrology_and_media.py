"""Tests for modular Astrology APIs and Cloudflare R2 signed media ownership."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest

from app.models.postgres.base import UserRole
from tests.conftest import create_test_user


@pytest.mark.asyncio
async def test_kundli_horoscope_compatibility_and_media_ownership(client):
    _, cust_token, _ = await create_test_user(role=UserRole.CUSTOMER)
    _, other_token, _ = await create_test_user(role=UserRole.CUSTOMER)
    headers = {"Authorization": f"Bearer {cust_token}"}
    other_headers = {"Authorization": f"Bearer {other_token}"}

    # Kundli generation separates calculated_data from interpretation
    kundli_resp = await client.post(
        "/api/v1/kundli/generate",
        headers=headers,
        json={
            "name": "Aarav",
            "gender": "male",
            "birth_date": "1995-08-15",
            "birth_time": "10:30",
            "birth_place": "New Delhi",
            "latitude": 28.6139,
            "longitude": 77.2090,
            "timezone_offset_hours": 5.5,
            "ayanamsha": "LAHIRI",
            "save_record": True,
        },
    )
    assert kundli_resp.status_code == 200
    kdata = kundli_resp.json()["data"]
    assert kdata["kundli_id"] is not None
    assert kdata["calculated_data"]["calculation_source"] == "deterministic_astronomical_engine_v1"
    assert kdata["interpretation"]["interpretation_source"] == "rule_based_template"
    assert len(kdata["calculated_data"]["planetary_positions"]) == 9

    # Owner can view saved Kundli; another user cannot
    saved_list = await client.get("/api/v1/kundli/saved", headers=headers)
    assert saved_list.json()["meta"]["total"] == 1
    assert (await client.get(f"/api/v1/kundli/saved/{kdata['kundli_id']}", headers=other_headers)).status_code == 404

    # Horoscope daily/weekly/monthly
    horo = await client.post(
        "/api/v1/horoscope/generate",
        headers=headers,
        json={"sign": "leo", "period_type": "weekly", "target_date": "2026-12-10"},
    )
    assert horo.status_code == 200
    assert horo.json()["data"]["calculated_transits"]["sun_sidereal_rashi"]["english"]

    # Compatibility report
    compat = await client.post(
        "/api/v1/kundli/compatibility",
        headers=headers,
        json={
            "person_a": {
                "name": "Aarav",
                "gender": "male",
                "birth_date": "1995-08-15",
                "birth_time": "10:30",
                "birth_place": "Delhi",
                "latitude": 28.6139,
                "longitude": 77.2090,
            },
            "person_b": {
                "name": "Meera",
                "gender": "female",
                "birth_date": "1997-03-22",
                "birth_time": "14:15",
                "birth_place": "Mumbai",
                "latitude": 19.0760,
                "longitude": 72.8777,
            },
        },
    )
    assert compat.status_code == 200
    assert 0 <= compat.json()["data"]["calculated_data"]["guna_milan_score"] <= 36

    # R2 signed media upload & ownership check
    mock_s3 = MagicMock()
    mock_s3.generate_presigned_url.side_effect = [
        "https://r2.example.com/upload-signed",
        "https://r2.example.com/download-signed",
    ]
    with patch("app.services.storage_service._get_r2_client", return_value=mock_s3):
        up = await client.post(
            "/api/v1/reports/media/upload-url",
            headers=headers,
            json={
                "category": "profile_image",
                "filename": "../evil/avatar.png",
                "content_type": "image/png",
                "size_bytes": 102400,
            },
        )
        assert up.status_code == 200
        obj_key = up.json()["data"]["object_key"]
        assert ".." not in obj_key

        # Other user cannot download private profile image
        denied = await client.get(f"/api/v1/reports/media/download-url?object_key={obj_key}", headers=other_headers)
        assert denied.status_code == 403

        # Owner can download
        allowed = await client.get(f"/api/v1/reports/media/download-url?object_key={obj_key}", headers=headers)
        assert allowed.status_code == 200
        assert allowed.json()["data"]["download_url"] == "https://r2.example.com/download-signed"
