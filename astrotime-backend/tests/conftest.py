"""Pytest fixtures supporting real PostgreSQL, real Redis, and MongoDB/mongomock-motor."""

from __future__ import annotations

import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from mongomock_motor import AsyncMongoMockClient as MockMongoClient
from sqlalchemy import text

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("JWT_SECRET", "test-secret-key-with-at-least-32-characters-12345")
os.environ.setdefault("RAZORPAY_KEY_ID", "rzp_test_1234567890")
os.environ.setdefault("RAZORPAY_KEY_SECRET", "rzp_test_secret_1234567890")
os.environ.setdefault("RAZORPAY_WEBHOOK_SECRET", "rzp_webhook_secret_1234567890")
os.environ.setdefault("AGORA_APP_ID", "12345678901234567890123456789012")
os.environ.setdefault("AGORA_APP_CERTIFICATE", "abcdef1234567890abcdef1234567890")
os.environ.setdefault("R2_ACCOUNT_ID", "testaccount")
os.environ.setdefault("R2_ACCESS_KEY_ID", "testkey")
os.environ.setdefault("R2_SECRET_ACCESS_KEY", "testsecret")
os.environ.setdefault("R2_BUCKET_NAME", "astrotime-test")

from app.core.config import get_settings
from app.core.security import create_access_token
from app.db.mongodb import close_mongodb, ensure_mongo_indexes, init_mongodb
from app.db.postgres import Base, close_postgres, get_engine, get_session_factory, init_postgres
from app.db.redis import close_redis, get_redis, init_redis
from app.main import create_app
from app.models.postgres.base import UserRole, UserStatus, VerificationStatus
from app.models.postgres.user import AstrologerProfile, User, UserSession
from app.models.postgres.wallet import Wallet


def pytest_collection_modifyitems(items):
    for item in items:
        if item.get_closest_marker("asyncio") is not None:
            item.add_marker(pytest.mark.asyncio(loop_scope="session"), append=False)


class _FakePipeline:
    def __init__(self, store):
        self._store = store
        self._ops = []

    def zremrangebyscore(self, key, min_s, max_s):
        self._ops.append(("zremrangebyscore", key, min_s, max_s))
        return self

    def zadd(self, key, mapping):
        self._ops.append(("zadd", key, mapping))
        return self

    def zcard(self, key):
        self._ops.append(("zcard", key))
        return self

    def expire(self, key, ttl):
        self._ops.append(("expire", key, ttl))
        return self

    async def execute(self):
        results = []
        for op in self._ops:
            if op[0] == "zremrangebyscore":
                _, k, _mn, mx = op
                z = self._store._zsets.setdefault(k, {})
                for member in [m for m, s in z.items() if s <= mx]:
                    del z[member]
                results.append(0)
            elif op[0] == "zadd":
                _, k, mapping = op
                z = self._store._zsets.setdefault(k, {})
                z.update(mapping)
                results.append(len(mapping))
            elif op[0] == "zcard":
                _, k = op
                results.append(len(self._store._zsets.get(k, {})))
            elif op[0] == "expire":
                results.append(True)
        return results


class _FakeAsyncRedis:
    def __init__(self):
        self._kv = {}
        self._lists = {}
        self._zsets = {}

    async def ping(self):
        return True

    async def setex(self, key, _ttl, val):
        self._kv[key] = val
        return True

    async def get(self, key):
        return self._kv.get(key)

    async def exists(self, key):
        return 1 if key in self._kv else 0

    async def delete(self, key):
        return 1 if self._kv.pop(key, None) is not None else 0

    async def lpush(self, key, val):
        self._lists.setdefault(key, []).insert(0, val)
        return len(self._lists[key])

    def pipeline(self, transaction=True):
        return _FakePipeline(self)

    async def flushdb(self):
        self._kv.clear()
        self._lists.clear()
        self._zsets.clear()

    async def aclose(self):
        return None


@pytest_asyncio.fixture(scope="session")
async def db_setup():
    get_settings.cache_clear()
    db_url = os.getenv("TEST_DATABASE_URL") or "sqlite+aiosqlite:///./test_astrotime.db"
    os.environ["DATABASE_URL"] = db_url
    get_settings.cache_clear()

    engine = init_postgres(db_url)
    if db_url.startswith("sqlite"):
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)
            await conn.run_sync(Base.metadata.create_all)

    redis_url = os.getenv("TEST_REDIS_URL")
    if redis_url:
        os.environ["REDIS_URL"] = redis_url
        get_settings.cache_clear()
        init_redis(redis_url)
    else:
        init_redis(client=_FakeAsyncRedis())

    mongo_uri = os.getenv("TEST_MONGODB_URI")
    if mongo_uri:
        db = init_mongodb(mongo_uri, "astrotime_test")
    else:
        db = init_mongodb(client=MockMongoClient(), db_name="astrotime_test")
    await ensure_mongo_indexes(db)

    yield

    await close_redis()
    await close_mongodb()
    await close_postgres()
    if db_url.startswith("sqlite") and os.path.exists("./test_astrotime.db"):
        os.remove("./test_astrotime.db")


@pytest_asyncio.fixture
async def clean_state(db_setup):
    """Reset PostgreSQL tables and MongoDB collections cleanly between tests."""
    engine = get_engine()
    async with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            await conn.execute(table.delete())

    from app.db.mongodb import get_mongo_db

    mongo = get_mongo_db()
    for name in await mongo.list_collection_names():
        await mongo[name].delete_many({})

    try:
        r = get_redis()
        await r.flushdb()
    except Exception:
        pass


@pytest_asyncio.fixture
async def client(clean_state) -> AsyncGenerator[AsyncClient, None]:
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def create_test_user(
    *,
    role: UserRole = UserRole.CUSTOMER,
    status: UserStatus = UserStatus.ACTIVE,
    balance: Decimal = Decimal("0.00"),
    verified_astrologer: bool = True,
    chat_rate: Decimal = Decimal("20.00"),
    call_rate: Decimal = Decimal("30.00"),
    video_rate: Decimal = Decimal("40.00"),
) -> tuple[User, str, str]:
    """Create a user, wallet, optional astrologer profile, session, and bearer token."""
    factory = get_session_factory()
    async with factory() as db:
        uid = uuid.uuid4()
        user = User(
            id=uid,
            firebase_uid=f"fb_{uid.hex[:16]}",
            email=f"{role.value.lower()}_{uid.hex[:8]}@astrotime.test",
            full_name=f"Test {role.value.title()}",
            role=role,
            status=status,
            is_verified=True,
        )
        db.add(user)
        await db.flush()

        wallet = Wallet(user_id=user.id, balance=balance, locked_balance=Decimal("0.00"), currency="INR")
        db.add(wallet)

        if role == UserRole.ASTROLOGER:
            profile = AstrologerProfile(
                user_id=user.id,
                display_name=f"Acharya {uid.hex[:6]}",
                experience_years=8,
                chat_rate_per_min=chat_rate,
                call_rate_per_min=call_rate,
                video_rate_per_min=video_rate,
                verification_status=VerificationStatus.APPROVED if verified_astrologer else VerificationStatus.PENDING,
                is_verified=verified_astrologer,
                is_online=verified_astrologer,
                languages=["Hindi", "English"],
                specializations=["Vedic", "Kundli"],
            )
            db.add(profile)

        jti = str(uuid.uuid4())
        token, exp = create_access_token(user, jti=jti)
        session = UserSession(
            user_id=user.id,
            jti=jti,
            device_id="pytest-device",
            device_name="pytest",
            expires_at=exp,
        )
        db.add(session)
        await db.commit()
        await db.refresh(user)
        return user, token, jti
