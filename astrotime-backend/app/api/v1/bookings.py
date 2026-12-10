"""Consultation booking endpoints (/api/v1/bookings)."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.responses import ok
from app.core.security import get_current_user, require_roles
from app.db.postgres import get_db
from app.models.postgres.base import ConsultationType, UserRole
from app.models.postgres.consultation import ConsultationBooking
from app.models.postgres.user import User
from app.schemas.payment import BookingCreateRequest, BookingEndRequest
from app.services.billing_service import (
    accept_consultation,
    create_consultation_booking,
    settle_consultation_atomic,
)

router = APIRouter(prefix="/bookings", tags=["Bookings"])


def _serialize_booking(b: ConsultationBooking) -> dict:
    return {
        "id": str(b.id),
        "customer_id": str(b.customer_id),
        "astrologer_id": str(b.astrologer_id),
        "consultation_type": b.consultation_type.value,
        "state": b.state.value,
        "rate_per_minute": float(b.rate_per_minute),
        "scheduled_at": b.scheduled_at.isoformat() if b.scheduled_at else None,
        "accepted_at": b.accepted_at.isoformat() if b.accepted_at else None,
        "started_at": b.started_at.isoformat() if b.started_at else None,
        "ended_at": b.ended_at.isoformat() if b.ended_at else None,
        "billable_seconds": b.billable_seconds,
        "billed_minutes": b.billed_minutes,
        "total_charged": float(b.total_charged),
        "created_at": b.created_at.isoformat(),
    }


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create a consultation booking")
async def create_booking(
    payload: BookingCreateRequest,
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: AsyncSession = Depends(get_db),
):
    booking = await create_consultation_booking(
        customer=current_user,
        astrologer_id_str=payload.astrologer_id,
        consultation_type=ConsultationType(payload.consultation_type),
        idempotency_key=payload.idempotency_key,
        db=db,
        scheduled_at=payload.scheduled_at,
    )
    return ok(_serialize_booking(booking))


@router.get("", summary="List consultation bookings for the authenticated user")
async def list_bookings(
    state: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(ConsultationBooking).where(
        or_(ConsultationBooking.customer_id == current_user.id, ConsultationBooking.astrologer_id == current_user.id)
    )
    if state:
        stmt = stmt.where(ConsultationBooking.state == state.upper())
    rows = (
        await db.execute(
            stmt.order_by(ConsultationBooking.created_at.desc()).offset((page - 1) * limit).limit(limit)
        )
    ).scalars().all()
    return ok([_serialize_booking(r) for r in rows], meta={"page": page, "limit": limit})


@router.get("/{booking_id}", summary="Get booking details (customer or assigned astrologer only)")
async def get_booking(
    booking_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        bid = uuid.UUID(booking_id)
    except ValueError as exc:
        raise AppError("Invalid booking ID.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    booking = (await db.execute(select(ConsultationBooking).where(ConsultationBooking.id == bid))).scalar_one_or_none()
    if booking is None:
        raise AppError("Booking not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    if current_user.id not in (booking.customer_id, booking.astrologer_id):
        raise AppError("Not authorized to view this booking.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    return ok(_serialize_booking(booking))


@router.post("/{booking_id}/accept", summary="Astrologer accepts a consultation booking")
async def accept_booking(
    booking_id: str,
    current_user: User = Depends(require_roles(UserRole.ASTROLOGER)),
    db: AsyncSession = Depends(get_db),
):
    try:
        bid = uuid.UUID(booking_id)
    except ValueError as exc:
        raise AppError("Invalid booking ID.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    booking = await accept_consultation(bid, current_user, db)
    return ok(_serialize_booking(booking))


@router.post("/{booking_id}/end", summary="End consultation and atomically settle wallet + commission")
async def end_booking(
    booking_id: str,
    payload: BookingEndRequest = BookingEndRequest(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        bid = uuid.UUID(booking_id)
    except ValueError as exc:
        raise AppError("Invalid booking ID.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc

    settlement = await settle_consultation_atomic(
        bid,
        current_user,
        db,
        requested_seconds=payload.billable_seconds,
    )
    return ok(settlement)
