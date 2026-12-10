"""Authoritative consultation booking lifecycle and atomic wallet/commission billing."""

from __future__ import annotations

import math
import uuid
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.db.redis import enqueue_job
from app.models.postgres.base import ConsultationState, ConsultationType, utcnow
from app.models.postgres.consultation import AstrologerEarning, ConsultationBooking, PlatformCommission
from app.models.postgres.user import AstrologerProfile, User
from app.services.wallet_service import debit_wallet_atomic, get_or_create_wallet


def _quantize(v: Decimal) -> Decimal:
    return v.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def create_consultation_booking(
    customer: User,
    astrologer_id_str: str,
    consultation_type: ConsultationType,
    idempotency_key: str,
    db: AsyncSession,
    scheduled_at=None,
) -> ConsultationBooking:
    """Create a consultation booking after verifying astrologer availability and customer minimum balance."""
    existing = (
        await db.execute(select(ConsultationBooking).where(ConsultationBooking.idempotency_key == idempotency_key))
    ).scalar_one_or_none()
    if existing is not None:
        if existing.customer_id != customer.id:
            raise AppError("Idempotency key conflict.", status.HTTP_409_CONFLICT, "IDEMPOTENCY_CONFLICT")
        return existing

    try:
        astro_uuid = uuid.UUID(astrologer_id_str)
    except ValueError as exc:
        raise AppError("Invalid astrologer_id.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    if astro_uuid == customer.id:
        raise AppError("Cannot book a consultation with yourself.", status.HTTP_400_BAD_REQUEST, "INVALID_BOOKING")

    astro_profile = (
        await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == astro_uuid))
    ).scalar_one_or_none()
    if astro_profile is None or not astro_profile.is_verified:
        raise AppError("Verified astrologer not found.", status.HTTP_404_NOT_FOUND, "ASTROLOGER_NOT_FOUND")

    rate_map = {
        ConsultationType.CHAT: Decimal(astro_profile.chat_rate_per_min),
        ConsultationType.AUDIO: Decimal(astro_profile.call_rate_per_min),
        ConsultationType.VIDEO: Decimal(astro_profile.video_rate_per_min),
    }
    rate = rate_map[consultation_type]

    wallet = await get_or_create_wallet(customer.id, db, lock=False)
    if Decimal(wallet.balance) < rate:
        raise AppError(
            "Insufficient wallet balance for at least 1 minute of consultation.",
            status.HTTP_402_PAYMENT_REQUIRED,
            "INSUFFICIENT_BALANCE",
        )

    booking = ConsultationBooking(
        customer_id=customer.id,
        astrologer_id=astro_uuid,
        consultation_type=consultation_type,
        state=ConsultationState.REQUESTED,
        rate_per_minute=rate,
        scheduled_at=scheduled_at,
        idempotency_key=idempotency_key,
    )
    db.add(booking)
    await db.commit()
    await db.refresh(booking)

    await enqueue_job(
        "notifications",
        {
            "user_id": str(astro_uuid),
            "title": "New Consultation Request",
            "body": f"New {consultation_type.value} consultation request received.",
            "category": "consultation_booking",
            "data": {"consultation_id": str(booking.id), "type": consultation_type.value},
        },
    )
    return booking


async def accept_consultation(booking_id: uuid.UUID, actor: User, db: AsyncSession) -> ConsultationBooking:
    booking = (
        await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == booking_id).with_for_update())
    ).scalar_one_or_none()
    if booking is None:
        raise AppError("Consultation booking not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    if booking.astrologer_id != actor.id:
        raise AppError("Only the assigned astrologer can accept this consultation.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    if booking.state != ConsultationState.REQUESTED:
        raise AppError("Consultation is not in REQUESTED state.", status.HTTP_409_CONFLICT, "INVALID_STATE")

    now = utcnow()
    booking.state = ConsultationState.ACTIVE
    booking.accepted_at = now
    booking.started_at = now
    await db.commit()
    await db.refresh(booking)

    await enqueue_job(
        "notifications",
        {
            "user_id": str(booking.customer_id),
            "title": "Consultation Accepted",
            "body": "Your astrologer has joined the consultation.",
            "category": "consultation_booking",
            "data": {"consultation_id": str(booking.id)},
        },
    )
    return booking


async def settle_consultation_atomic(
    booking_id: uuid.UUID,
    actor: User,
    db: AsyncSession,
    *,
    requested_seconds: Optional[int] = None,
) -> dict[str, Any]:
    """Authoritatively end and settle consultation billing once, preventing double charges."""
    settings = get_settings()
    booking = (
        await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == booking_id).with_for_update())
    ).scalar_one_or_none()
    if booking is None:
        raise AppError("Consultation booking not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    if actor.id not in (booking.customer_id, booking.astrologer_id):
        raise AppError("Not authorized for this consultation.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    if booking.state == ConsultationState.ENDED:
        return {
            "already_settled": True,
            "consultation_id": str(booking.id),
            "state": booking.state.value,
            "billed_minutes": booking.billed_minutes,
            "total_charged": float(booking.total_charged),
        }

    if booking.state == ConsultationState.REQUESTED:
        booking.state = ConsultationState.CANCELLED
        booking.ended_at = utcnow()
        await db.commit()
        return {
            "already_settled": False,
            "consultation_id": str(booking.id),
            "state": booking.state.value,
            "billed_minutes": 0,
            "total_charged": 0.0,
        }

    now = utcnow()
    elapsed = 0
    if booking.started_at is not None:
        started = booking.started_at if booking.started_at.tzinfo else booking.started_at.replace(tzinfo=now.tzinfo)
        elapsed = max(0, int((now - started).total_seconds()))
    elif requested_seconds is not None:
        elapsed = max(0, requested_seconds)

    # Backend-authoritative duration: never trust higher client-claimed discounts over actual elapsed when active
    billable_seconds = max(elapsed, requested_seconds or 0) if booking.started_at is None else elapsed
    if requested_seconds is not None and booking.started_at is not None:
        # Clamp client-provided seconds to within actual server elapsed (+5s clock tolerance)
        billable_seconds = min(max(0, requested_seconds), elapsed + 5)

    billed_minutes = math.ceil(billable_seconds / 60) if billable_seconds > 0 else 0
    gross_due = _quantize(Decimal(billed_minutes) * Decimal(booking.rate_per_minute))

    charged = Decimal("0.00")
    if gross_due > Decimal("0.00"):
        _, _, charged = await debit_wallet_atomic(
            db,
            user_id=booking.customer_id,
            amount=gross_due,
            purpose=f"CONSULTATION_{booking.consultation_type.value}",
            idempotency_key=f"consultation_charge:{booking.id}",
            reference_type="consultation",
            reference_id=str(booking.id),
            description=f"Consultation {booking.consultation_type.value} ({billed_minutes} min)",
            allow_partial_up_to_balance=True,
        )

    commission_rate = Decimal(str(settings.PLATFORM_COMMISSION_RATE))
    platform_fee = _quantize(charged * commission_rate)
    net_amount = _quantize(charged - platform_fee)

    booking.state = ConsultationState.ENDED
    booking.ended_at = now
    booking.billable_seconds = billable_seconds
    booking.billed_minutes = billed_minutes
    booking.total_charged = charged

    existing_earning = (
        await db.execute(select(AstrologerEarning).where(AstrologerEarning.consultation_id == booking.id))
    ).scalar_one_or_none()
    if existing_earning is None and charged > Decimal("0.00"):
        earning = AstrologerEarning(
            astrologer_id=booking.astrologer_id,
            consultation_id=booking.id,
            gross_amount=charged,
            commission_rate=commission_rate,
            platform_fee=platform_fee,
            net_amount=net_amount,
            currency="INR",
            status="AVAILABLE",
        )
        db.add(earning)
        await db.flush()

        db.add(
            PlatformCommission(
                consultation_id=booking.id,
                earning_id=earning.id,
                commission_rate=commission_rate,
                gross_amount=charged,
                commission_amount=platform_fee,
                currency="INR",
            )
        )

    astro_profile = (
        await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == booking.astrologer_id))
    ).scalar_one_or_none()
    if astro_profile is not None:
        astro_profile.total_consultations += 1
        astro_profile.is_busy = False

    await db.commit()
    return {
        "already_settled": False,
        "consultation_id": str(booking.id),
        "state": booking.state.value,
        "billable_seconds": billable_seconds,
        "billed_minutes": billed_minutes,
        "total_charged": float(charged),
        "platform_fee": float(platform_fee),
        "astrologer_net": float(net_amount),
    }
