"""Firebase ID token verification, session JWTs, token revocation, and RBAC dependencies."""

from __future__ import annotations

import hmac
import hashlib
import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Iterable, Optional

import firebase_admin
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth as firebase_auth, credentials
import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.db.postgres import get_db
from app.db.redis import is_token_revoked
from app.models.postgres.base import UserRole, UserStatus
from app.models.postgres.user import User, UserSession

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)

_firebase_app: Optional[firebase_admin.App] = None


def init_firebase() -> Optional[firebase_admin.App]:
    """Initialize Firebase Admin SDK once from environment credentials if configured."""
    global _firebase_app
    if _firebase_app is not None:
        return _firebase_app
    if firebase_admin._apps:
        _firebase_app = firebase_admin.get_app()
        return _firebase_app

    settings = get_settings()
    try:
        if settings.FIREBASE_CREDENTIALS_JSON:
            cred_dict = json.loads(settings.FIREBASE_CREDENTIALS_JSON)
            cred = credentials.Certificate(cred_dict)
            _firebase_app = firebase_admin.initialize_app(cred)
        elif settings.FIREBASE_CLIENT_EMAIL and settings.FIREBASE_PRIVATE_KEY and settings.FIREBASE_PROJECT_ID:
            cred_dict = {
                "type": "service_account",
                "project_id": settings.FIREBASE_PROJECT_ID,
                "client_email": settings.FIREBASE_CLIENT_EMAIL,
                "private_key": settings.FIREBASE_PRIVATE_KEY.replace("\\n", "\n"),
                "token_uri": "https://oauth2.googleapis.com/token",
            }
            cred = credentials.Certificate(cred_dict)
            _firebase_app = firebase_admin.initialize_app(cred)
        elif settings.FIREBASE_PROJECT_ID:
            _firebase_app = firebase_admin.initialize_app(options={"projectId": settings.FIREBASE_PROJECT_ID})
    except Exception as exc:
        logger.warning("Firebase Admin initialization skipped: %s", exc)
        _firebase_app = None
    return _firebase_app


def verify_firebase_id_token(id_token: str, check_revoked: bool = True) -> dict[str, Any]:
    """Verify a Firebase ID token against Firebase Admin SDK. Raises AppError on failure."""
    app = init_firebase()
    if app is None:
        raise AppError(
            "Firebase authentication is not configured on the server.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="FIREBASE_NOT_CONFIGURED",
        )
    try:
        decoded = firebase_auth.verify_id_token(id_token, app=app, check_revoked=check_revoked)
        return decoded
    except firebase_auth.RevokedIdTokenError as exc:
        raise AppError("Firebase token has been revoked.", status.HTTP_401_UNAUTHORIZED, "TOKEN_REVOKED") from exc
    except firebase_auth.ExpiredIdTokenError as exc:
        raise AppError("Firebase token has expired.", status.HTTP_401_UNAUTHORIZED, "TOKEN_EXPIRED") from exc
    except Exception as exc:
        raise AppError("Invalid Firebase ID token.", status.HTTP_401_UNAUTHORIZED, "INVALID_FIREBASE_TOKEN") from exc


def create_access_token(user: User, jti: str, expires_delta: Optional[timedelta] = None) -> tuple[str, datetime]:
    """Mint a short-lived signed backend session JWT tied to a UserSession jti."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    exp = now + (expires_delta or timedelta(minutes=settings.JWT_ACCESS_EXPIRE_MINUTES))
    payload = {
        "sub": str(user.id),
        "firebase_uid": user.firebase_uid,
        "role": user.role.value,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "iss": "astrotime-backend",
    }
    token = jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)
    return token, exp


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a backend session JWT."""
    settings = get_settings()
    try:
        return jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
            issuer="astrotime-backend",
            options={"require": ["sub", "role", "jti", "exp"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AppError("Session token expired.", status.HTTP_401_UNAUTHORIZED, "TOKEN_EXPIRED") from exc
    except jwt.InvalidTokenError as exc:
        raise AppError("Invalid authentication token.", status.HTTP_401_UNAUTHORIZED, "INVALID_TOKEN") from exc


def verify_hmac_sha256(payload: bytes, signature: str, secret: str) -> bool:
    """Constant-time HMAC-SHA256 verification."""
    if not payload or not signature or not secret:
        return False
    expected = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip())


async def authenticate_bearer_token(token: str, db: AsyncSession) -> tuple[User, dict[str, Any]]:
    """Validate backend JWT, Redis revocation status, PostgreSQL session, and user account status."""
    claims = decode_access_token(token)
    jti = claims["jti"]
    if await is_token_revoked(jti):
        raise AppError("Session has been revoked.", status.HTTP_401_UNAUTHORIZED, "SESSION_REVOKED")

    try:
        user_uuid = uuid.UUID(claims["sub"])
    except ValueError as exc:
        raise AppError("Malformed subject identifier.", status.HTTP_401_UNAUTHORIZED, "INVALID_TOKEN") from exc

    session_row = (
        await db.execute(select(UserSession).where(UserSession.jti == jti, UserSession.user_id == user_uuid))
    ).scalar_one_or_none()
    if session_row is None or session_row.revoked_at is not None:
        raise AppError("Session is no longer active.", status.HTTP_401_UNAUTHORIZED, "SESSION_REVOKED")

    exp_check = session_row.expires_at
    if exp_check.tzinfo is None:
        exp_check = exp_check.replace(tzinfo=timezone.utc)
    if exp_check < datetime.now(timezone.utc):
        raise AppError("Session has expired.", status.HTTP_401_UNAUTHORIZED, "SESSION_EXPIRED")

    user = (await db.execute(select(User).where(User.id == user_uuid))).scalar_one_or_none()
    if user is None:
        raise AppError("Account not found.", status.HTTP_401_UNAUTHORIZED, "USER_NOT_FOUND")
    if user.status == UserStatus.SUSPENDED:
        raise AppError("Account is suspended.", status.HTTP_403_FORBIDDEN, "ACCOUNT_SUSPENDED")
    if user.status == UserStatus.DELETED:
        raise AppError("Account is deleted.", status.HTTP_403_FORBIDDEN, "ACCOUNT_DELETED")

    return user, claims


async def get_current_user(
    request: Request,
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """FastAPI dependency returning the authenticated active User."""
    if creds is None or not creds.credentials:
        raise AppError("Authentication credentials required.", status.HTTP_401_UNAUTHORIZED, "UNAUTHORIZED")
    user, claims = await authenticate_bearer_token(creds.credentials, db)
    request.state.user_id = str(user.id)
    request.state.token_jti = claims["jti"]
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[..., User]:
    """Dependency factory enforcing RBAC role membership."""
    allowed_set = set(allowed_roles)

    async def _role_guard(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_set:
            raise AppError(
                "You do not have permission to perform this action.",
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
            )
        return current_user

    return _role_guard
