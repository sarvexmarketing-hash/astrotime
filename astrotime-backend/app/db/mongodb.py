"""Async Motor MongoDB client, collection accessors, and index/TTL bootstrap."""

from __future__ import annotations

import logging
from typing import Any, Optional

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_mongo_client: Optional[Any] = None
_mongo_db: Optional[Any] = None


def init_mongodb(uri: Optional[str] = None, db_name: Optional[str] = None, client: Any = None) -> Any:
    """Initialize Motor client (or test client override) and database handle."""
    global _mongo_client, _mongo_db
    settings = get_settings()
    if client is not None:
        _mongo_client = client
    else:
        resolved_uri = (uri or settings.MONGODB_URI or "").strip()
        if not resolved_uri:
            raise ValueError(
                "MONGODB_URI is not configured. Link MONGODB_URI=${{MongoDB.MONGO_URL}} in Railway Variables "
                "or set MONGODB_URI in your local .env file."
            )
        _mongo_client = AsyncIOMotorClient(
            resolved_uri,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
            maxPoolSize=50,
            minPoolSize=5,
        )
    _mongo_db = _mongo_client[db_name or settings.MONGODB_DB_NAME]
    return _mongo_db


def get_mongo_db() -> AsyncIOMotorDatabase:
    if _mongo_db is None:
        return init_mongodb()
    return _mongo_db


async def ensure_mongo_indexes(db: Optional[AsyncIOMotorDatabase] = None) -> None:
    """Create indexes and TTL indexes across all 13 MongoDB collections."""
    target = db if db is not None else get_mongo_db()

    await target["user_profiles"].create_index([("user_id", ASCENDING)], unique=True)

    await target["chat_conversations"].create_index([("conversation_id", ASCENDING)], unique=True)
    await target["chat_conversations"].create_index([("consultation_id", ASCENDING)], unique=True)
    await target["chat_conversations"].create_index([("customer_id", ASCENDING), ("last_message_at", DESCENDING)])
    await target["chat_conversations"].create_index([("astrologer_id", ASCENDING), ("last_message_at", DESCENDING)])

    await target["chat_messages"].create_index([("message_id", ASCENDING)], unique=True)
    await target["chat_messages"].create_index([("conversation_id", ASCENDING), ("created_at", DESCENDING)])
    await target["chat_messages"].create_index([("consultation_id", ASCENDING), ("created_at", ASCENDING)])
    await target["chat_messages"].create_index([("sender_id", ASCENDING), ("created_at", DESCENDING)])

    await target["audio_call_metadata"].create_index([("call_id", ASCENDING)], unique=True)
    await target["audio_call_metadata"].create_index([("consultation_id", ASCENDING)])
    await target["audio_call_metadata"].create_index([("customer_id", ASCENDING), ("created_at", DESCENDING)])
    await target["audio_call_metadata"].create_index([("astrologer_id", ASCENDING), ("created_at", DESCENDING)])

    await target["video_call_metadata"].create_index([("call_id", ASCENDING)], unique=True)
    await target["video_call_metadata"].create_index([("consultation_id", ASCENDING)])
    await target["video_call_metadata"].create_index([("customer_id", ASCENDING), ("created_at", DESCENDING)])
    await target["video_call_metadata"].create_index([("astrologer_id", ASCENDING), ("created_at", DESCENDING)])

    await target["call_session_logs"].create_index([("call_id", ASCENDING), ("timestamp", ASCENDING)])
    await target["call_session_logs"].create_index([("consultation_id", ASCENDING), ("timestamp", ASCENDING)])
    await target["call_session_logs"].create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)

    await target["user_activity"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    await target["user_activity"].create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)

    await target["astrology_reports"].create_index([("report_id", ASCENDING)], unique=True)
    await target["astrology_reports"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])

    await target["kundli_records"].create_index([("kundli_id", ASCENDING)], unique=True)
    await target["kundli_records"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])

    await target["horoscope_history"].create_index([("user_id", ASCENDING), ("period_type", ASCENDING), ("period_date", DESCENDING)])
    await target["horoscope_history"].create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)

    await target["notifications"].create_index([("notification_id", ASCENDING)], unique=True)
    await target["notifications"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    await target["notifications"].create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)

    await target["media_metadata"].create_index([("media_id", ASCENDING)], unique=True)
    await target["media_metadata"].create_index([("object_key", ASCENDING)], unique=True)
    await target["media_metadata"].create_index([("owner_id", ASCENDING), ("created_at", DESCENDING)])
    await target["media_metadata"].create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)

    await target["consultation_transcripts"].create_index([("transcript_id", ASCENDING)], unique=True)
    await target["consultation_transcripts"].create_index([("consultation_id", ASCENDING)], unique=True)
    await target["consultation_transcripts"].create_index([("customer_id", ASCENDING), ("created_at", DESCENDING)])


async def check_mongo_health() -> bool:
    """Verify live MongoDB connectivity via ping command."""
    try:
        db = get_mongo_db()
        await db.command("ping")
        return True
    except Exception as exc:
        logger.warning("MongoDB health check failed: %s", exc)
        return False


async def close_mongodb() -> None:
    """Close Motor client on shutdown."""
    global _mongo_client, _mongo_db
    if _mongo_client is not None and hasattr(_mongo_client, "close"):
        _mongo_client.close()
    _mongo_client = None
    _mongo_db = None
