"""Shared platform configuration, WhatsApp validation, and configurable paid-chat billing helpers."""

from __future__ import annotations

import re
import uuid
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.models.postgres.base import utcnow
from app.models.postgres.consultation import PaidChatCharge
from app.models.postgres.order import PlatformConfig
from app.models.postgres.user import AuditLog, User
from app.services.wallet_service import debit_wallet_atomic, get_or_create_wallet

_WA_STRIP_RE = re.compile(r"[^\d+]")
_WA_DIGITS_RE = re.compile(r"^\d{10,15}$")


def normalize_whatsapp_number(raw: Optional[str], *, strict: bool = False) -> Optional[str]:
    """Normalize a WhatsApp number to E.164-like digits (e.g. +919876543210) or return None if empty."""
    cleaned = _WA_STRIP_RE.sub("", (raw or "").strip())
    if not cleaned:
        return None
    has_plus = cleaned.startswith("+")
    digits = cleaned.lstrip("+")
    if len(digits) == 10 and not has_plus:
        digits = f"91{digits}"
    if not _WA_DIGITS_RE.match(digits):
        if strict:
            raise AppError(
                "Please enter a valid WhatsApp number with 10 to 15 digits (including country code).",
                status.HTTP_400_BAD_REQUEST,
                "INVALID_WHATSAPP_NUMBER",
            )
        return None
    return f"+{digits}"


def default_platform_configs() -> dict[str, dict[str, Any]]:
    settings = get_settings()
    store_wa = normalize_whatsapp_number(settings.STORE_WHATSAPP_NUMBER) or ""
    return {
        "store_whatsapp": {
            "whatsapp_number": store_wa,
            "default_message": "Hello, I am interested in your astrology services on Astrotime Global.",
            "enabled": bool(store_wa),
        },
        "app_downloads": {
            "android_url": (settings.ANDROID_APP_URL or "").strip(),
            "ios_url": (settings.IOS_APP_URL or "").strip(),
            "android_coming_soon": not bool((settings.ANDROID_APP_URL or "").strip()),
            "ios_coming_soon": not bool((settings.IOS_APP_URL or "").strip()),
        },
        "paid_chat_pricing": {
            "amount": float(settings.PAID_CHAT_DEFAULT_RATE),
            "currency": "INR",
            "billing_unit": settings.PAID_CHAT_BILLING_UNIT,
            "commission_rate": float(settings.PLATFORM_COMMISSION_RATE),
            "enabled": True,
        },
        "supported_languages": {
            "languages": [
                {"code": "en", "label": "English", "native_label": "English"},
                {"code": "hi", "label": "Hindi", "native_label": "हिन्दी"},
                {"code": "te", "label": "Telugu", "native_label": "తెలుగు"},
                {"code": "ta", "label": "Tamil", "native_label": "தமிழ்"},
            ]
        },
    }


async def get_merged_platform_configs(db: AsyncSession) -> dict[str, dict[str, Any]]:
    """Return PlatformConfig entries from PostgreSQL merged over sensible defaults."""
    merged = default_platform_configs()
    rows = (await db.execute(select(PlatformConfig))).scalars().all()
    for row in rows:
        if isinstance(row.value, dict):
            base = dict(merged.get(row.key, {}))
            base.update(row.value)
            merged[row.key] = base
    # Keep derived flags consistent
    store_num = normalize_whatsapp_number(str(merged["store_whatsapp"].get("whatsapp_number") or ""))
    merged["store_whatsapp"]["whatsapp_number"] = store_num or ""
    merged["store_whatsapp"]["enabled"] = bool(store_num)
    merged["app_downloads"]["android_coming_soon"] = not bool(
        str(merged["app_downloads"].get("android_url") or "").strip()
    )
    merged["app_downloads"]["ios_coming_soon"] = not bool(
        str(merged["app_downloads"].get("ios_url") or "").strip()
    )
    return merged


async def save_platform_config_sections(
    updates: dict[str, dict[str, Any]],
    admin_user: Optional[User],
    db: AsyncSession,
) -> dict[str, dict[str, Any]]:
    """Validate and persist platform config keys into PostgreSQL platform_configs."""
    current = await get_merged_platform_configs(db)

    if "store_whatsapp" in updates and isinstance(updates["store_whatsapp"], dict):
        raw_num = str(updates["store_whatsapp"].get("whatsapp_number") or "").strip()
        norm_num = normalize_whatsapp_number(raw_num, strict=bool(raw_num)) if raw_num else ""
        msg = str(
            updates["store_whatsapp"].get("default_message")
            or current["store_whatsapp"]["default_message"]
        ).strip()
        val = {
            "whatsapp_number": norm_num or "",
            "default_message": msg,
            "enabled": bool(norm_num),
        }
        await _upsert_key(db, "store_whatsapp", val, admin_user)

    if "app_downloads" in updates and isinstance(updates["app_downloads"], dict):
        android_url = str(updates["app_downloads"].get("android_url") or "").strip()
        ios_url = str(updates["app_downloads"].get("ios_url") or "").strip()
        for url in (android_url, ios_url):
            if url and not url.startswith(("https://", "http://")):
                raise AppError("Store URLs must start with https:// or http://.", status.HTTP_400_BAD_REQUEST, "INVALID_URL")
        val = {
            "android_url": android_url,
            "ios_url": ios_url,
            "android_coming_soon": not bool(android_url),
            "ios_coming_soon": not bool(ios_url),
        }
        await _upsert_key(db, "app_downloads", val, admin_user)

    if "paid_chat_pricing" in updates and isinstance(updates["paid_chat_pricing"], dict):
        p = updates["paid_chat_pricing"]
        try:
            amount = float(p.get("amount", current["paid_chat_pricing"]["amount"]))
        except (TypeError, ValueError) as exc:
            raise AppError("Paid chat price must be a valid number.", status.HTTP_400_BAD_REQUEST, "INVALID_PRICE") from exc
        if amount < 0:
            raise AppError("Paid chat price cannot be negative.", status.HTTP_400_BAD_REQUEST, "INVALID_PRICE")
        unit = str(p.get("billing_unit") or current["paid_chat_pricing"]["billing_unit"]).strip().lower()
        if unit not in ("per_message", "per_minute", "per_session"):
            raise AppError(
                "billing_unit must be per_message, per_minute, or per_session.",
                status.HTTP_400_BAD_REQUEST,
                "INVALID_BILLING_UNIT",
            )
        try:
            comm = float(p.get("commission_rate", current["paid_chat_pricing"]["commission_rate"]))
        except (TypeError, ValueError) as exc:
            raise AppError("Commission rate must be a valid number.", status.HTTP_400_BAD_REQUEST, "INVALID_COMMISSION") from exc
        if not (0.0 <= comm <= 0.5):
            raise AppError("Commission rate must be between 0.0 and 0.5.", status.HTTP_400_BAD_REQUEST, "INVALID_COMMISSION")
        val = {
            "amount": round(amount, 2),
            "currency": "INR",
            "billing_unit": unit,
            "commission_rate": round(comm, 4),
            "enabled": bool(p.get("enabled", current["paid_chat_pricing"]["enabled"])),
        }
        await _upsert_key(db, "paid_chat_pricing", val, admin_user)

    if admin_user is not None:
        db.add(
            AuditLog(
                actor_id=admin_user.id,
                actor_role=admin_user.role.value,
                action="PLATFORM_CONFIG_BATCH_UPDATED",
                resource_type="platform_config",
                details={"keys": list(updates.keys())},
            )
        )
    await db.commit()
    return await get_merged_platform_configs(db)


async def _upsert_key(db: AsyncSession, key: str, value: dict[str, Any], admin_user: Optional[User]) -> None:
    cfg = (await db.execute(select(PlatformConfig).where(PlatformConfig.key == key))).scalar_one_or_none()
    if cfg is None:
        cfg = PlatformConfig(
            key=key,
            value=value,
            updated_by=admin_user.id if admin_user else None,
            updated_at=utcnow(),
        )
        db.add(cfg)
    else:
        cfg.value = value
        cfg.updated_by = admin_user.id if admin_user else None
        cfg.updated_at = utcnow()


def _q2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def charge_paid_chat_atomic(
    db: AsyncSession,
    *,
    consultation_id: str,
    customer_id: uuid.UUID,
    astrologer_id: uuid.UUID,
    message_id: Optional[str],
    idempotency_key: str,
    payment_method: str = "WALLET",
    gateway_payment_id: Optional[str] = None,
) -> dict[str, Any]:
    """Charge customer wallet atomically for a paid chat unit (e.g. ₹1/message) and record vendor earnings."""
    configs = await get_merged_platform_configs(db)
    pricing = configs["paid_chat_pricing"]
    if not pricing.get("enabled", True) or float(pricing.get("amount", 0)) <= 0:
        wallet = await get_or_create_wallet(customer_id, db, lock=False)
        return {
            "charged": False,
            "payment_status": "FREE",
            "billing_unit": pricing.get("billing_unit", "per_message"),
            "gross_amount": 0.0,
            "platform_fee": 0.0,
            "vendor_net_amount": 0.0,
            "remaining_balance": float(wallet.balance),
        }

    existing = (
        await db.execute(select(PaidChatCharge).where(PaidChatCharge.idempotency_key == idempotency_key))
    ).scalar_one_or_none()
    if existing is not None:
        wallet = await get_or_create_wallet(customer_id, db, lock=False)
        return {
            "charged": False,
            "charge_id": str(existing.id),
            "payment_status": existing.payment_status,
            "billing_unit": existing.billing_unit,
            "gross_amount": float(existing.gross_amount),
            "platform_fee": float(existing.platform_fee),
            "vendor_net_amount": float(existing.vendor_net_amount),
            "remaining_balance": float(wallet.balance),
        }

    gross = _q2(Decimal(str(pricing["amount"])))
    comm_rate = Decimal(str(pricing.get("commission_rate", 0.20)))
    platform_fee = _q2(gross * comm_rate)
    vendor_net = _q2(gross - platform_fee)
    billing_unit = str(pricing.get("billing_unit") or "per_message")

    wallet, _, _ = await debit_wallet_atomic(
        db,
        user_id=customer_id,
        amount=gross,
        purpose=f"PAID_CHAT_{billing_unit.upper()}",
        idempotency_key=f"wallet:{idempotency_key}",
        reference_type="consultation",
        reference_id=consultation_id,
        description=f"Paid AstroChat charge (₹{gross} {billing_unit.replace('_', ' ')})",
    )

    charge = PaidChatCharge(
        consultation_id=consultation_id,
        customer_id=customer_id,
        astrologer_id=astrologer_id,
        message_id=message_id,
        billing_unit=billing_unit,
        gross_amount=gross,
        commission_rate=comm_rate,
        platform_fee=platform_fee,
        vendor_net_amount=vendor_net,
        currency="INR",
        payment_method=payment_method,
        payment_status="PAID",
        gateway_payment_id=gateway_payment_id,
        idempotency_key=idempotency_key,
    )
    db.add(charge)
    await db.flush()

    return {
        "charged": True,
        "charge_id": str(charge.id),
        "payment_status": charge.payment_status,
        "billing_unit": billing_unit,
        "gross_amount": float(gross),
        "platform_fee": float(platform_fee),
        "vendor_net_amount": float(vendor_net),
        "remaining_balance": float(wallet.balance),
    }
