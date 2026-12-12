"""Railway background worker (astrotime-worker) for async FCM notifications and call balance watchdog."""

from __future__ import annotations

import asyncio
import json
import logging
import signal
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.core.security import init_firebase
from app.db.mongodb import close_mongodb, get_mongo_db, init_mongodb
from app.db.postgres import close_postgres, get_session_factory, init_postgres
from app.db.redis import close_redis, get_redis, init_redis
from app.models.mongo.documents import NotificationDoc
from app.models.postgres.base import ConsultationState
from app.models.postgres.consultation import ConsultationBooking
from app.models.postgres.user import User
from app.services.billing_service import settle_consultation_atomic
from app.services.notification_service import deliver_fcm_push
from app.services.wallet_service import get_or_create_wallet

logger = logging.getLogger("astrotime.worker")


async def process_notification_job(raw_payload: str) -> None:
    data = json.loads(raw_payload)
    user_id = str(data["user_id"])
    title = str(data["title"])
    body = str(data["body"])
    category = str(data.get("category", "general"))
    extra = data.get("data") or {}
    notification_id = data.get("notification_id")

    mongo = get_mongo_db()
    if not notification_id:
        doc = NotificationDoc(user_id=user_id, title=title, body=body, category=category, data=extra)
        notification_id = doc.notification_id
        await mongo["notifications"].insert_one(doc.model_dump())

    delivery_status = await deliver_fcm_push(user_id=user_id, title=title, body=body, data=extra)
    await mongo["notifications"].update_one(
        {"notification_id": notification_id},
        {"$set": {"delivery_status": delivery_status}},
    )


async def reconcile_active_calls_once() -> int:
    """Terminate active consultations whose customer wallet balance is exhausted."""
    factory = get_session_factory()
    settled_count = 0
    async with factory() as db:
        active_bookings = (
            await db.execute(select(ConsultationBooking).where(ConsultationBooking.state == ConsultationState.ACTIVE))
        ).scalars().all()
        now = datetime.now(timezone.utc)
        for booking in active_bookings:
            if booking.started_at is None:
                continue
            started = booking.started_at if booking.started_at.tzinfo else booking.started_at.replace(tzinfo=timezone.utc)
            elapsed_minutes = max(0, int((now - started).total_seconds() // 60))
            wallet = await get_or_create_wallet(booking.customer_id, db, lock=False)
            estimated_cost = Decimal(elapsed_minutes) * Decimal(booking.rate_per_minute)
            if Decimal(wallet.balance) <= Decimal("0.00") or (
                elapsed_minutes > 0 and estimated_cost >= Decimal(wallet.balance)
            ):
                customer = (await db.execute(select(User).where(User.id == booking.customer_id))).scalar_one()
                await settle_consultation_atomic(booking.id, customer, db)
                settled_count += 1
    return settled_count


async def run_worker() -> None:
    settings = get_settings()
    configure_logging("DEBUG" if settings.DEBUG else "INFO")
    settings.validate_runtime_databases(require_all_services=True)
    init_postgres()
    init_mongodb()
    init_redis()
    init_firebase()

    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            pass

    logger.info("astrotime-worker started")
    redis_client = get_redis()
    last_reconcile = 0.0

    try:
        while not stop_event.is_set():
            try:
                item = await redis_client.brpop(["queue:notifications"], timeout=2)
                if item is not None:
                    _, raw = item
                    await process_notification_job(raw)
            except Exception as exc:
                logger.error("Worker job loop error: %s", exc)
                await asyncio.sleep(1)

            now_ts = loop.time()
            if now_ts - last_reconcile >= 15.0:
                last_reconcile = now_ts
                try:
                    await reconcile_active_calls_once()
                except Exception as exc:
                    logger.error("Active call reconciliation error: %s", exc)
    finally:
        await close_redis()
        await close_mongodb()
        await close_postgres()
        logger.info("astrotime-worker stopped")


if __name__ == "__main__":
    asyncio.run(run_worker())
