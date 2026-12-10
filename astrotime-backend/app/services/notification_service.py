"""Notification persistence in MongoDB and Firebase Cloud Messaging (FCM) push delivery."""

from __future__ import annotations

import logging
from typing import Any, Optional

from firebase_admin import messaging

from app.core.security import init_firebase
from app.db.mongodb import get_mongo_db
from app.db.redis import enqueue_job
from app.models.mongo.documents import NotificationDoc

logger = logging.getLogger(__name__)


async def create_and_dispatch_notification(
    user_id: str,
    title: str,
    body: str,
    category: str,
    data: Optional[dict[str, Any]] = None,
    send_push_immediately: bool = False,
) -> dict[str, Any]:
    """Persist notification in MongoDB and either send FCM immediately or queue for worker."""
    doc = NotificationDoc(
        user_id=user_id,
        title=title,
        body=body,
        category=category,
        data=data or {},
        delivery_status="QUEUED",
    )
    payload = doc.model_dump()
    mongo = get_mongo_db()
    await mongo["notifications"].insert_one(dict(payload))

    if send_push_immediately:
        status_str = await deliver_fcm_push(user_id=user_id, title=title, body=body, data=data or {})
        await mongo["notifications"].update_one(
            {"notification_id": doc.notification_id},
            {"$set": {"delivery_status": status_str}},
        )
        payload["delivery_status"] = status_str
    else:
        await enqueue_job(
            "notifications",
            {
                "notification_id": doc.notification_id,
                "user_id": user_id,
                "title": title,
                "body": body,
                "category": category,
                "data": data or {},
            },
        )
    return payload


async def deliver_fcm_push(user_id: str, title: str, body: str, data: dict[str, Any]) -> str:
    """Send FCM push notification to all registered user tokens if Firebase is configured."""
    mongo = get_mongo_db()
    profile = await mongo["user_profiles"].find_one({"user_id": user_id}, {"fcm_tokens": 1})
    tokens = (profile or {}).get("fcm_tokens") or []
    if not tokens:
        return "IN_APP_ONLY"

    app = init_firebase()
    if app is None:
        return "IN_APP_ONLY"

    str_data = {str(k): str(v) for k, v in data.items()}
    sent_any = False
    for token in tokens[:10]:
        try:
            msg = messaging.Message(
                notification=messaging.Notification(title=title, body=body),
                data=str_data,
                token=token,
            )
            messaging.send(msg, app=app)
            sent_any = True
        except Exception as exc:
            logger.warning("FCM push failed for user %s: %s", user_id, exc)
    return "SENT" if sent_any else "FAILED"
