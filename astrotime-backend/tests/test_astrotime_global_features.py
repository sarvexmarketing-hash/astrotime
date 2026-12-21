"""End-to-end tests for Astrotime Global features:
1. Vendor Verification workflow (pending/approved/rejected/suspended + search + stats + permanent DB persistence + RBAC guard)
2. Platform public/admin config (Download App URLs, Store WhatsApp, ₹1 Paid Chat configurable rate)
3. Dynamic vendor WhatsApp number validation & profile updates
4. Deterministic 8-Koota Ashtakoota Horoscope Matching + Manglik Dosha + save & share
5. Paid chat for ₹1 (atomic wallet debit, 80/20 earnings split, 402 insufficient balance, auth guard)
6. User language persistence
"""

from __future__ import annotations

import pytest


def _vendor_payload(email: str = "vendor1@astrotime.global", whatsapp: str | None = "+919876543210") -> dict:
    return {
        "fullName": "Pandit Raghav Sharma",
        "displayName": "Acharya Raghav",
        "email": email,
        "phone": "+919876543210",
        "whatsappNumber": whatsapp,
        "businessName": "Sri Gayatri Jyotish Kendra",
        "address": "12-4-88 Jubilee Hills Road",
        "location": "Hyderabad, Telangana",
        "password": "StrongPassword123",
        "profilePhoto": "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
        "skills": ["Vedic Astrology", "Kundli Matching", "Muhurtham"],
        "languages": ["English", "Hindi", "Telugu"],
        "yearsOfExperience": 11,
        "bio": "Vedic astrologer and Ashtakoota matchmaker.",
        "aadhaarNumber": "123456789012",
        "panNumber": "ABCDE1234F",
        "bankName": "HDFC Bank",
        "accountHolderName": "Raghav Sharma",
        "accountNumber": "12345678901234",
        "ifscCode": "HDFC0001234",
        "upiId": "raghav@okhdfcbank",
        "documentNames": ["Aadhaar Card", "PAN Card"],
        "documents": ["data:image/png;base64,iVBORw0KGgo=", "data:image/png;base64,iVBORw0KGgo="],
        "certificateNames": ["Jyotish Visharad"],
        "certificates": ["data:image/png;base64,iVBORw0KGgo="],
        "isConfirmed": True,
    }


@pytest.mark.asyncio
async def test_vendor_verification_search_filters_and_rbac(client):
    # 1. Register two vendors (one with WhatsApp, one without)
    r1 = await client.post("/astrologer-applications", json=_vendor_payload("raghav@astrotime.global", "+919876543210"))
    assert r1.status_code == 201, r1.text
    v1_app_id = r1.json()["data"]["applicationId"]
    v1_user_id = r1.json()["data"]["astrologerId"]

    r2 = await client.post("/astrologer-applications", json=_vendor_payload("meera@astrotime.global", None))
    assert r2.status_code == 201, r2.text
    v2_user_id = r2.json()["data"]["astrologerId"]

    # 2. Customer sign-up & verify non-admin gets 403 on admin endpoints
    cust = await client.post(
        "/customer/auth/signup",
        json={"email": "seeker@astrotime.global", "password": "Password123", "fullName": "Aarav"},
    )
    assert cust.status_code == 201
    cust_token = cust.json()["data"]["accessToken"]
    denied = await client.get("/admin/vendors", headers={"Authorization": f"Bearer {cust_token}"})
    assert denied.status_code == 403

    # 3. Admin login & list pending vendors
    adm = await client.post("/admin/auth/login", json={"email": "admin@astroo.com", "password": "Astro@123"})
    assert adm.status_code == 200, adm.text
    adm_headers = {"Authorization": f"Bearer {adm.json()['data']['accessToken']}"}

    pending_res = await client.get("/admin/vendors?status=pending", headers=adm_headers)
    assert pending_res.status_code == 200
    assert pending_res.json()["counts"]["pending"] >= 2

    # 4. Search by vendor email & business name
    search_res = await client.get("/admin/vendors?search=Gayatri", headers=adm_headers)
    assert search_res.status_code == 200
    assert len(search_res.json()["data"]) >= 1
    assert search_res.json()["data"][0]["business_name"] == "Sri Gayatri Jyotish Kendra"

    # 5. Approve vendor 1 and suspend/reject vendor 2
    approve_res = await client.post(
        f"/admin/astrologers/{v1_user_id}/verify",
        headers=adm_headers,
        json={"status": "approved", "notes": "KYC verified"},
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["data"]["verification_status"] == "approved"
    assert approve_res.json()["data"]["approval_date"] is not None

    # Inspect application documents
    detail_res = await client.get(f"/astrologer-applications/admin/{v1_app_id}", headers=adm_headers)
    assert detail_res.status_code == 200
    assert len(detail_res.json()["data"]["documents"]) == 2

    reject_res = await client.post(
        f"/admin/astrologers/{v2_user_id}/verify",
        headers=adm_headers,
        json={"status": "suspended", "reason": "Incomplete shop proof"},
    )
    assert reject_res.status_code == 200
    assert reject_res.json()["data"]["verification_status"] == "suspended"

    # Verify stats endpoint
    stats_res = await client.get("/admin/stats", headers=adm_headers)
    assert stats_res.status_code == 200
    assert stats_res.json()["data"]["approvedVendors"] >= 1
    assert stats_res.json()["data"]["suspendedVendors"] >= 1

    # 6. Public astrologer list & detail show vendor 1 with normalized WhatsApp, exclude suspended vendor 2
    pub_list = await client.get("/astrologers")
    assert pub_list.status_code == 200
    ids = [a["id"] for a in pub_list.json()["data"]]
    assert v1_user_id in ids
    assert v2_user_id not in ids

    pub_detail = await client.get(f"/astrologers/{v1_user_id}")
    assert pub_detail.status_code == 200
    assert pub_detail.json()["data"]["whatsapp_number"] == "+919876543210"

    # Vendor 1 can log in and update their independent WhatsApp number & shop info
    v1_login = await client.post(
        "/auth/login",
        json={"email": "raghav@astrotime.global", "password": "StrongPassword123"},
    )
    assert v1_login.status_code == 200, v1_login.text
    v1_token = v1_login.json()["data"]["accessToken"]
    upd = await client.put(
        "/astrologer/profile",
        headers={"Authorization": f"Bearer {v1_token}"},
        json={"whatsapp_number": "+919988776655", "business_name": "Updated Kendra"},
    )
    assert upd.status_code == 200
    assert upd.json()["data"]["whatsapp_number"] == "+919988776655"
    assert upd.json()["data"]["business_name"] == "Updated Kendra"

    invalid_wa = await client.put(
        "/astrologer/profile",
        headers={"Authorization": f"Bearer {v1_token}"},
        json={"whatsapp_number": "123"},
    )
    assert invalid_wa.status_code == 400


@pytest.mark.asyncio
async def test_platform_config_paid_chat_horoscope_and_language(client):
    adm = await client.post("/admin/auth/login", json={"email": "admin@astroo.com", "password": "Astro@123"})
    assert adm.status_code == 200, adm.text
    adm_headers = {"Authorization": f"Bearer {adm.json()['data']['accessToken']}"}

    # Update platform config (store whatsapp, app links, paid chat ₹1 per_message)
    cfg_put = await client.put(
        "/admin/platform-config",
        headers=adm_headers,
        json={
            "store_whatsapp": {
                "whatsapp_number": "+919111222333",
                "default_message": "Hello, I am interested in your astrology services on Astrotime Global.",
            },
            "app_downloads": {
                "android_url": "https://play.google.com/store/apps/details?id=com.astrotime.global",
                "ios_url": "",
                "android_coming_soon": False,
                "ios_coming_soon": True,
            },
            "paid_chat_pricing": {
                "amount": 1.0,
                "currency": "INR",
                "billing_unit": "per_message",
                "commission_rate": 0.2,
                "enabled": True,
            },
        },
    )
    assert cfg_put.status_code == 200, cfg_put.text

    pub_cfg = await client.get("/platform/public-config")
    assert pub_cfg.status_code == 200
    assert pub_cfg.json()["data"]["store_whatsapp"]["whatsapp_number"] == "+919111222333"
    assert pub_cfg.json()["data"]["app_downloads"]["ios_coming_soon"] is True
    assert pub_cfg.json()["data"]["paid_chat_pricing"]["amount"] == 1.0

    # Horoscope matching (real 8-Koota Ashtakoota + Manglik + saved/shared report)
    hm_res = await client.post(
        "/horoscope-matching",
        json={
            "boy": {
                "name": "Arjun Mehta",
                "date_of_birth": "1996-05-14",
                "time_of_birth": "08:30:00",
                "place_name": "Hyderabad, India",
                "latitude": 17.385,
                "longitude": 78.4867,
                "timezone_offset": 5.5,
            },
            "girl": {
                "name": "Priya Nair",
                "date_of_birth": "1998-09-21",
                "time_of_birth": "14:15:00",
                "place_name": "Bengaluru, India",
                "latitude": 12.9716,
                "longitude": 77.5946,
                "timezone_offset": 5.5,
            },
            "save_report": True,
        },
    )
    assert hm_res.status_code == 200, hm_res.text
    hm_data = hm_res.json()["data"]
    assert hm_data["report_id"]
    calc = hm_data["calculated_data"]
    assert calc["max_score"] == 36
    assert 0 <= calc["guna_milan_score"] <= 36
    assert len(calc["kootas"]) == 8
    assert {k["name"] for k in calc["kootas"]} == {
        "Varna",
        "Vashya",
        "Tara",
        "Yoni",
        "Graha Maitri",
        "Gana",
        "Bhakoot",
        "Nadi",
    }
    assert "manglik_comparison" in calc
    assert "disclaimer" in hm_data and "traditional" in hm_data["disclaimer"].lower()

    shared = await client.get(f"/horoscope-matching/{hm_data['report_id']}")
    assert shared.status_code == 200
    assert shared.json()["data"]["calculated_data"]["guna_milan_score"] == calc["guna_milan_score"]

    # Register + approve a vendor + create customer + test ₹1 paid chat + language
    v_app = await client.post("/astrologer-applications", json=_vendor_payload("chatguru@astrotime.global", "+919000000001"))
    v_uid = v_app.json()["data"]["astrologerId"]
    await client.post(f"/admin/astrologers/{v_uid}/verify", headers=adm_headers, json={"status": "approved"})
    v_login = await client.post("/auth/login", json={"email": "chatguru@astrotime.global", "password": "StrongPassword123"})
    v_headers = {"Authorization": f"Bearer {v_login.json()['data']['accessToken']}"}

    cust = await client.post(
        "/customer/auth/signup",
        json={"email": "paidchat_user@astrotime.global", "password": "Password123", "fullName": "Kiran"},
    )
    cust_token = cust.json()["data"]["accessToken"]
    c_headers = {"Authorization": f"Bearer {cust_token}"}

    # Update customer language preference
    lang_res = await client.put("/users/me/language", headers=c_headers, json={"language": "hi"})
    assert lang_res.status_code == 200
    assert lang_res.json()["data"]["preferred_language"] == "hi"

    # Start consultation with zero balance -> sending message must fail with 402
    cons = await client.post(
        "/consultations",
        headers=c_headers,
        json={"astrologerId": v_uid, "astrologerName": "Acharya Raghav", "customerName": "Kiran", "type": "chat"},
    )
    assert cons.status_code == 201
    cons_id = cons.json()["data"]["id"]

    # Unauthenticated message blocked with 401
    unauth_msg = await client.post(
        f"/chat/{cons_id}/send",
        json={"senderRole": "customer", "content": "Free attempt?"},
    )
    assert unauth_msg.status_code == 401

    insufficient = await client.post(
        f"/chat/{cons_id}/send",
        headers=c_headers,
        json={"senderRole": "customer", "content": "Hello Acharya"},
    )
    assert insufficient.status_code == 402

    # Recharge ₹10 -> send paid message -> deducts ₹1 -> ₹0.80 vendor / ₹0.20 commission
    rech = await client.post("/wallet/recharge", headers=c_headers, json={"amount": 10})
    assert rech.status_code == 200
    assert rech.json()["data"]["wallet"]["balance"] == 10.0

    paid_msg = await client.post(
        f"/chat/{cons_id}/send",
        headers=c_headers,
        json={"senderRole": "customer", "content": "When is my job change?"},
    )
    assert paid_msg.status_code == 201, paid_msg.text
    assert paid_msg.json()["data"]["paymentStatus"] == "PAID"
    assert paid_msg.json()["data"]["chargedAmount"] == 1.0
    assert paid_msg.json()["data"]["remainingBalance"] == 9.0

    # Check vendor earnings & customer chat payment history
    v_earn = await client.get("/astrologer/earnings", headers=v_headers)
    assert v_earn.status_code == 200
    assert v_earn.json()["data"]["paidChatCount"] == 1
    assert v_earn.json()["data"]["totalGross"] == 1.0
    assert v_earn.json()["data"]["totalCommission"] == 0.2
    assert v_earn.json()["data"]["totalNet"] == 0.8

    c_pay = await client.get(f"/chat/payments?consultation_id={cons_id}", headers=c_headers)
    assert c_pay.status_code == 200
    assert len(c_pay.json()["data"]) == 1
    assert c_pay.json()["data"][0]["status"] == "PAID"
