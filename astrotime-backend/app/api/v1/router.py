"""Aggregate all /api/v1 routers."""

from fastapi import APIRouter

from app.api.v1 import (
    admin,
    astrologers,
    auth,
    bookings,
    calls,
    chat,
    horoscope,
    kundli,
    notifications,
    payments,
    reports,
    subscriptions,
    users,
    wallet,
)

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(auth.router)
api_v1_router.include_router(users.router)
api_v1_router.include_router(astrologers.router)
api_v1_router.include_router(payments.router)
api_v1_router.include_router(wallet.router)
api_v1_router.include_router(subscriptions.router)
api_v1_router.include_router(bookings.router)
api_v1_router.include_router(chat.router)
api_v1_router.include_router(calls.router)
api_v1_router.include_router(horoscope.router)
api_v1_router.include_router(kundli.router)
api_v1_router.include_router(reports.router)
api_v1_router.include_router(notifications.router)
api_v1_router.include_router(admin.router)
