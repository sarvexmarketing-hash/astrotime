"""Tests for CORS outermost headers, portal astrologer onboarding -> admin approval -> login, and customer chat bridge."""

from __future__ import annotations

import pytest


def _sample_application(email: str = "moksha@gmail.com") -> dict:
    return {
        "fullName": "Moksha Sharma",
        "displayName": "Acharya Moksha",
        "email": email,
        "phone": "+916301524134",
        "password": "StrongPassword123",
        "profilePhoto": "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
        "skills": ["Vedic Astrology", "Kundli", "Muhurtham"],
        "languages": ["Telugu", "English", "Hindi"],
        "yearsOfExperience": 6,
        "bio": "Vedic astrologer and Kundli specialist.",
        "location": "Hyderabad, India",
        "aadhaarNumber": "123456789012",
        "panNumber": "ABCDE1234F",
        "bankName": "State Bank of India",
        "accountHolderName": "Moksha Sharma",
        "accountNumber": "12345678901234",
        "ifscCode": "SBIN0001234",
        "upiId": "moksha@okicici",
        "documentNames": ["Aadhaar Card"],
        "documents": ["data:image/png;base64,iVBORw0KGgo="],
        "certificateNames": ["Jyotish Cert"],
        "certificates": [],
        "isConfirmed": True,
    }


@pytest.mark.asyncio
async def test_cors_outermost_headers_for_astrotime_global(client):
    preflight = await client.options(
        "/astrologer-applications",
        headers={
            "Origin": "https://astrotime.global",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == "https://astrotime.global"

    # Even 413 responses from request_guard_middleware must carry CORS headers
    oversized = await client.post(
        "/api/v1/auth/firebase",
        headers={
            "Origin": "https://astrotime.global",
            "Content-Length": str(10 * 1024 * 1024),
        },
        json={"id_token": "x" * 30},
    )
    assert oversized.status_code == 413
    assert oversized.headers.get("access-control-allow-origin") == "https://astrotime.global"

    vendor_preflight = await client.options(
        "/auth/login",
        headers={
            "Origin": "https://www.astrotimeglobalvendor.com",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization",
        },
    )
    assert vendor_preflight.status_code == 200
    assert vendor_preflight.headers.get("access-control-allow-origin") == "https://www.astrotimeglobalvendor.com"


@pytest.mark.asyncio
async def test_astrologer_onboarding_admin_approval_and_login_flow(client):
    # 1. Apply for verification
    submit = await client.post(
        "/astrologer-applications",
        headers={"Origin": "https://astrotime.global"},
        json=_sample_application("moksha@gmail.com"),
    )
    assert submit.status_code == 201
    assert submit.headers.get("access-control-allow-origin") == "https://astrotime.global"
    submit_data = submit.json()["data"]
    assert submit_data["status"] == "SUBMITTED"
    assert "accessToken" not in submit_data
    app_id = submit_data["id"]

    # 2. Astrologer login blocked while pending Admin approval
    pending_login = await client.post(
        "/auth/login",
        json={"email": "moksha@gmail.com", "password": "StrongPassword123"},
    )
    assert pending_login.status_code == 403
    assert "pending Admin approval" in pending_login.json()["error"]["message"]

    # 3. Not listed publicly until approved
    pub_before = await client.get("/astrologers")
    assert pub_before.status_code == 200
    assert not any(a["email"] == "moksha@gmail.com" for a in pub_before.json()["data"])

    # 4. Visible in Admin Portal verification queue with masked KYC/bank & no password hash
    admin_list = await client.get("/astrologer-applications/admin?status=pending&search=moksha")
    assert admin_list.status_code == 200
    items = admin_list.json()["data"]
    assert len(items) == 1
    assert items[0]["aadhaar_number"] == "XXXX-XXXX-9012"
    assert items[0]["account_number"].endswith("1234")
    assert "password" not in items[0] and "password_hash" not in items[0]

    # 5. Admin approves application
    approve = await client.post(
        f"/astrologer-applications/admin/{app_id}/approve",
        json={"chatRate": 25, "callRate": 35, "isChatEnabled": True, "isCallEnabled": True},
    )
    assert approve.status_code == 200
    assert approve.json()["data"]["status"] == "APPROVED"

    # 6. Wrong password rejected; right password succeeds and issues JWT
    bad_login = await client.post(
        "/auth/login",
        json={"email": "moksha@gmail.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    ok_login = await client.post(
        "/auth/login",
        json={"email": "moksha@gmail.com", "password": "StrongPassword123"},
    )
    assert ok_login.status_code == 200
    token = ok_login.json()["data"]["accessToken"]
    assert token

    me = await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["data"]["isVerified"] is True
    assert me.json()["data"]["astrologerProfile"]["display_name"] == "Acharya Moksha"

    # 7. Now listed in public verified astrologers catalog
    pub_after = await client.get("/astrologers")
    assert pub_after.status_code == 200
    assert any(a["email"] == "moksha@gmail.com" for a in pub_after.json()["data"])


@pytest.mark.asyncio
async def test_customer_auth_and_portal_chat_flow(client):
    signup = await client.post(
        "/customer/auth/signup",
        json={"fullName": "Aarav Test", "email": "aarav.test@astrotime.global", "password": "CustomerPass123"},
    )
    assert signup.status_code == 201
    token = signup.json()["data"]["accessToken"]
    assert token

    login = await client.post(
        "/customer/auth/login",
        json={"email": "aarav.test@astrotime.global", "password": "CustomerPass123"},
    )
    assert login.status_code == 200

    cons = await client.post(
        "/consultations",
        json={"customerId": "cust-1", "customerName": "Aarav Test", "astrologerId": "astro-1", "astrologerName": "Acharya Moksha"},
    )
    assert cons.status_code == 201
    cons_id = cons.json()["data"]["id"]

    sent = await client.post(
        f"/chat/{cons_id}/send",
        json={"senderRole": "customer", "senderId": "cust-1", "content": "Namaste Acharya ji"},
    )
    assert sent.status_code == 201

    msgs = await client.get(f"/chat/{cons_id}/messages")
    assert msgs.status_code == 200
    assert len(msgs.json()["data"]) >= 1
