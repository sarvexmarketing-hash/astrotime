"""Portal compatibility endpoints for Astrologer onboarding, Admin verification, Auth, and Customer Auth."""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import uuid
from datetime import timedelta
from decimal import Decimal
from typing import Any, Optional

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.security import (
    authenticate_bearer_token,
    bearer_scheme,
    create_access_token,
    get_current_user,
    verify_firebase_id_token,
)
from app.db.mongodb import get_mongo_db
from app.db.postgres import get_db
from app.models.postgres.base import UserRole, UserStatus, VerificationStatus, utcnow
from app.models.postgres.consultation import (
    AstrologerEarning,
    AstrologerWithdrawal,
    ConsultationBooking,
    PaidChatCharge,
)
from app.models.postgres.user import AstrologerApplication, AstrologerProfile, AuditLog, User, UserSession
from app.models.postgres.wallet import Wallet, WalletTransaction
from app.schemas.astrology import BirthDetailsRequest
from app.schemas.auth import FirebaseAuthRequest
from app.schemas.payment import CreatePaymentOrderRequest, VerifyPaymentRequest
from app.services.astrology_service import generate_compatibility
from app.services.auth_service import authenticate_with_firebase, revoke_all_sessions, revoke_session
from app.services.platform_service import (
    get_merged_platform_configs,
    normalize_whatsapp_number,
    save_platform_config_sections,
)
from app.services.razorpay_service import create_payment_order, verify_checkout_payment
from app.services.wallet_service import credit_wallet_atomic, get_or_create_wallet

router = APIRouter(tags=["Portal Compatibility"])

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
_IFSC_RE = re.compile(r"^[A-Z]{4}0[A-Z0-9]{6}$")


def hash_password(password: str, salt: Optional[str] = None) -> str:
    """Hash a plaintext password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    actual_salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), actual_salt.encode("utf-8"), 120_000)
    return f"{actual_salt}${dk.hex()}"


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    """Constant-time PBKDF2 password verification."""
    if not stored_hash or "$" not in stored_hash:
        return False
    salt, expected_hex = stored_hash.split("$", 1)
    candidate = hash_password(password, salt)
    return hmac.compare_digest(candidate, f"{salt}${expected_hex}")


def _mask_aadhaar(raw: str) -> str:
    digits = re.sub(r"\D+", "", raw or "")
    if len(digits) != 12:
        raise AppError("Please enter a valid 12-digit Aadhaar number.", status.HTTP_400_BAD_REQUEST, "INVALID_AADHAAR")
    return f"XXXX-XXXX-{digits[-4:]}"


def _mask_pan(raw: str) -> str:
    cleaned = (raw or "").strip().upper()
    if not _PAN_RE.match(cleaned):
        raise AppError("Please enter a valid 10-character PAN number.", status.HTTP_400_BAD_REQUEST, "INVALID_PAN")
    return f"{cleaned[:2]}XXX{cleaned[5:9]}{cleaned[-1]}"


def _mask_account_number(raw: str) -> str:
    digits = re.sub(r"\s+", "", raw or "")
    if not re.fullmatch(r"\d{6,20}", digits):
        raise AppError("Please enter a valid Bank Account Number (6-20 digits).", status.HTTP_400_BAD_REQUEST, "INVALID_ACCOUNT")
    return f"{'*' * max(0, len(digits) - 4)}{digits[-4:]}"


def _serialize_application(app_row: AstrologerApplication, attachments: Optional[dict[str, Any]] = None) -> dict[str, Any]:
    docs = (attachments or {}).get("documents") or []
    certs = (attachments or {}).get("certificates") or []
    return {
        "id": str(app_row.id),
        "application_id": app_row.application_code,
        "astrologer_id": str(app_row.user_id),
        "full_name": app_row.full_name,
        "display_name": app_row.display_name,
        "email": app_row.email,
        "phone": app_row.phone or "",
        "whatsapp_number": normalize_whatsapp_number(app_row.whatsapp_number) or "",
        "business_name": app_row.business_name or "",
        "address": app_row.address or "",
        "skills": app_row.skills or [],
        "languages": app_row.languages or [],
        "years_of_experience": app_row.years_of_experience,
        "bio": app_row.bio or "",
        "location": app_row.location or "",
        "status": app_row.status,
        "submitted_at": app_row.submitted_at.isoformat() if app_row.submitted_at else None,
        "reviewed_at": app_row.reviewed_at.isoformat() if app_row.reviewed_at else None,
        "approval_date": app_row.reviewed_at.isoformat() if app_row.status == "APPROVED" and app_row.reviewed_at else None,
        "rejection_reason": app_row.rejection_reason,
        "review_notes": app_row.review_notes,
        "aadhaar_number": app_row.aadhaar_masked or "",
        "pan_number": app_row.pan_masked or "",
        "bank_name": app_row.bank_name or "",
        "account_holder_name": app_row.account_holder_name or "",
        "account_number": app_row.account_number_masked or "",
        "ifsc_code": app_row.ifsc_code or "",
        "upi_id": app_row.upi_id or "",
        "avatar_url": app_row.avatar_data or "",
        "document_names": app_row.document_names or [],
        "certificate_names": app_row.certificate_names or [],
        "documents": docs,
        "certificates": certs,
    }


def _serialize_astrologer_summary(
    user: User,
    profile: AstrologerProfile,
    app_row: Optional[AstrologerApplication] = None,
    attachments: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    if user.status == UserStatus.SUSPENDED:
        v_status = "suspended"
    else:
        v_status = profile.verification_status.value.lower()
    wa_number = normalize_whatsapp_number(
        profile.whatsapp_number or (app_row.whatsapp_number if app_row else None)
    )
    approval_dt = profile.approved_at or (
        app_row.reviewed_at if app_row and app_row.status == "APPROVED" else None
    )
    reg_dt = (app_row.submitted_at if app_row else None) or user.created_at
    return {
        "id": str(user.id),
        "user_id": str(user.id),
        "profile_id": str(profile.id),
        "application_id": app_row.application_code if app_row else None,
        "display_name": profile.display_name,
        "full_name": user.full_name or profile.display_name,
        "email": user.email or "",
        "phone": user.phone or "",
        "whatsapp_number": wa_number,
        "business_name": profile.business_name or (app_row.business_name if app_row else None) or "",
        "address": profile.address or (app_row.address if app_row else None) or "",
        "location": profile.location or (app_row.location if app_row else None) or "",
        "bio": profile.bio or "",
        "experience_years": profile.experience_years,
        "per_minute_rate": float(profile.chat_rate_per_min),
        "chat_rate": float(profile.chat_rate_per_min),
        "call_per_minute_rate": float(profile.call_rate_per_min),
        "call_rate": float(profile.call_rate_per_min),
        "is_verified": bool(profile.is_verified and user.status == UserStatus.ACTIVE),
        "verification_status": v_status,
        "is_online": bool(profile.is_online and user.status == UserStatus.ACTIVE),
        "is_busy": bool(profile.is_busy),
        "is_chat_enabled": bool(profile.is_chat_enabled),
        "is_call_enabled": bool(profile.is_call_enabled),
        "is_muhurat_eligible": "Muhurtham" in (profile.specializations or []),
        "rating": float(profile.rating),
        "total_reviews": profile.total_reviews,
        "total_consultations": profile.total_consultations,
        "languages": profile.languages or [],
        "specializations": profile.specializations or [],
        "avatar_url": (app_row.avatar_data if app_row else None) or "",
        "aadhaar_number": app_row.aadhaar_masked if app_row else "",
        "pan_number": app_row.pan_masked if app_row else "",
        "bank_name": app_row.bank_name if app_row else "",
        "account_holder_name": app_row.account_holder_name if app_row else "",
        "account_number": app_row.account_number_masked if app_row else "",
        "ifsc_code": app_row.ifsc_code if app_row else "",
        "upi_id": app_row.upi_id if app_row else "",
        "application_document_names": app_row.document_names if app_row else [],
        "application_certificate_names": app_row.certificate_names if app_row else [],
        "application_documents": (attachments or {}).get("documents") or [],
        "application_certificates": (attachments or {}).get("certificates") or [],
        "rejection_reason": profile.rejection_reason or (app_row.rejection_reason if app_row else None),
        "registration_date": reg_dt.isoformat() if reg_dt else None,
        "approval_date": approval_dt.isoformat() if approval_dt else None,
        "suspended_at": profile.suspended_at.isoformat() if profile.suspended_at else None,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def _serialize_auth_user(
    user: User,
    profile: Optional[AstrologerProfile] = None,
    app_row: Optional[AstrologerApplication] = None,
) -> dict[str, Any]:
    role_lower = user.role.value.lower()
    base: dict[str, Any] = {
        "id": str(user.id),
        "email": user.email or "",
        "phone": user.phone or "",
        "role": role_lower,
        "fullName": user.full_name or "",
        "full_name": user.full_name or "",
        "avatarUrl": (app_row.avatar_data if app_row else None) or "",
        "isVerified": bool(user.is_verified),
        "is_verified": bool(user.is_verified),
        "preferred_language": getattr(user, "preferred_language", "en") or "en",
    }
    if profile is not None:
        v_status = profile.verification_status.value.lower()
        base["isVerified"] = bool(profile.is_verified)
        base["is_verified"] = bool(profile.is_verified)
        base["verification_status"] = v_status
        base["astrologerProfile"] = _serialize_astrologer_summary(user, profile, app_row)
    if app_row is not None:
        base["astrologerApplication"] = {
            "id": str(app_row.id),
            "application_id": app_row.application_code,
            "status": app_row.status,
            "submitted_at": app_row.submitted_at.isoformat() if app_row.submitted_at else None,
        }
    return base


async def _find_application(identifier: str, db: AsyncSession) -> Optional[AstrologerApplication]:
    cleaned = (identifier or "").strip()
    if not cleaned:
        return None
    try:
        uid = uuid.UUID(cleaned)
        row = (await db.execute(select(AstrologerApplication).where(AstrologerApplication.id == uid))).scalar_one_or_none()
        if row is not None:
            return row
    except ValueError:
        pass
    return (
        await db.execute(select(AstrologerApplication).where(AstrologerApplication.application_code == cleaned))
    ).scalar_one_or_none()


async def _issue_session_token(user: User, request: Request, db: AsyncSession) -> str:
    jti = str(uuid.uuid4())
    token, expires_at = create_access_token(user, jti=jti)
    session = UserSession(
        user_id=user.id,
        jti=jti,
        ip_address=request.client.host if request.client else None,
        user_agent=(request.headers.get("user-agent") or "")[:512] or None,
        expires_at=expires_at,
        last_seen_at=utcnow(),
    )
    db.add(session)
    return token


# ---------------------------------------------------------------------------
# Astrologer Verification Onboarding
# ---------------------------------------------------------------------------


@router.post("/astrologer-applications", status_code=status.HTTP_201_CREATED)
async def submit_astrologer_application(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    body = await request.json()
    if not isinstance(body, dict):
        raise AppError("Invalid JSON request body.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")

    email = str(body.get("email") or "").strip().lower()
    password = str(body.get("password") or "")
    full_name = str(body.get("fullName") or body.get("full_name") or "").strip()
    display_name = str(body.get("displayName") or body.get("display_name") or full_name).strip()
    phone = str(body.get("phone") or "").strip()

    if not email or not _EMAIL_RE.match(email):
        raise AppError("A valid email address is required.", status.HTTP_400_BAD_REQUEST, "INVALID_EMAIL")
    if len(password.strip()) < 6:
        raise AppError("Password must be at least 6 characters long.", status.HTTP_400_BAD_REQUEST, "INVALID_PASSWORD")
    if not full_name:
        raise AppError("Full legal name is required.", status.HTTP_400_BAD_REQUEST, "INVALID_NAME")

    aadhaar_masked = _mask_aadhaar(str(body.get("aadhaarNumber") or ""))
    pan_masked = _mask_pan(str(body.get("panNumber") or ""))
    account_masked = _mask_account_number(str(body.get("accountNumber") or ""))

    ifsc_code = str(body.get("ifscCode") or "").strip().upper()
    if not _IFSC_RE.match(ifsc_code):
        raise AppError("Please enter a valid 11-character IFSC code.", status.HTTP_400_BAD_REQUEST, "INVALID_IFSC")

    bank_name = str(body.get("bankName") or "").strip()
    account_holder = str(body.get("accountHolderName") or "").strip()
    if not bank_name or not account_holder:
        raise AppError("Bank name and account holder name are mandatory.", status.HTTP_400_BAD_REQUEST, "INVALID_BANK")

    existing_user = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
    if existing_user is not None:
        existing_profile = (
            await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == existing_user.id))
        ).scalar_one_or_none()
        existing_app = (
            await db.execute(
                select(AstrologerApplication)
                .where(AstrologerApplication.user_id == existing_user.id)
                .order_by(AstrologerApplication.submitted_at.desc())
            )
        ).scalars().first()
        if existing_profile and (
            existing_profile.is_verified or existing_profile.verification_status == VerificationStatus.APPROVED
        ):
            raise AppError(
                "An approved astrologer account with this email already exists. Please log in.",
                status.HTTP_409_CONFLICT,
                "ALREADY_APPROVED",
            )
        if existing_app and existing_app.status in ("SUBMITTED", "UNDER_REVIEW"):
            raise AppError(
                "An application with this email is already pending Admin verification.",
                status.HTTP_409_CONFLICT,
                "APPLICATION_PENDING",
            )

    if phone:
        phone_conflict = (
            await db.execute(
                select(User).where(
                    User.phone == phone,
                    User.id != (existing_user.id if existing_user else uuid.UUID(int=0)),
                )
            )
        ).scalar_one_or_none()
        if phone_conflict is not None:
            phone = f"{phone}-{secrets.token_hex(2)}"

    skills = [str(s).strip() for s in (body.get("skills") or []) if str(s).strip()]
    languages = [str(l).strip() for l in (body.get("languages") or []) if str(l).strip()]
    years = int(body.get("yearsOfExperience") or body.get("years_of_experience") or 0)
    bio = str(body.get("bio") or "").strip()
    location = str(body.get("location") or "").strip()
    business_name = str(body.get("businessName") or body.get("business_name") or body.get("shopName") or "").strip()
    address = str(body.get("address") or "").strip()
    raw_whatsapp = str(body.get("whatsappNumber") or body.get("whatsapp_number") or "").strip()
    whatsapp_number = normalize_whatsapp_number(raw_whatsapp, strict=bool(raw_whatsapp)) if raw_whatsapp else None
    avatar_data = str(body.get("profilePhoto") or "")[:3_000_000]
    doc_names = [str(n) for n in (body.get("documentNames") or [])]
    cert_names = [str(n) for n in (body.get("certificateNames") or [])]
    pw_hash = hash_password(password.strip())

    if existing_user is None:
        user = User(
            firebase_uid=f"email:{uuid.uuid4()}",
            email=email,
            phone=phone or None,
            full_name=full_name,
            password_hash=pw_hash,
            role=UserRole.ASTROLOGER,
            status=UserStatus.ACTIVE,
            is_verified=False,
        )
        db.add(user)
        await db.flush()
        db.add(Wallet(user_id=user.id, balance=Decimal("0.00"), locked_balance=Decimal("0.00"), currency="INR"))
        profile = AstrologerProfile(
            user_id=user.id,
            display_name=display_name or full_name,
            bio=bio,
            experience_years=years,
            languages=languages,
            specializations=skills,
            whatsapp_number=whatsapp_number,
            business_name=business_name or None,
            address=address or None,
            location=location or None,
            verification_status=VerificationStatus.PENDING,
            is_verified=False,
            is_online=False,
        )
        db.add(profile)
    else:
        user = existing_user
        user.full_name = full_name
        user.password_hash = pw_hash
        user.role = UserRole.ASTROLOGER
        user.is_verified = False
        if phone and not user.phone:
            user.phone = phone
        profile = (
            await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == user.id))
        ).scalar_one_or_none()
        if profile is None:
            profile = AstrologerProfile(user_id=user.id, display_name=display_name or full_name)
            db.add(profile)
        profile.display_name = display_name or full_name
        profile.bio = bio
        profile.experience_years = years
        profile.languages = languages
        profile.specializations = skills
        profile.whatsapp_number = whatsapp_number
        profile.business_name = business_name or None
        profile.address = address or None
        profile.location = location or None
        profile.verification_status = VerificationStatus.PENDING
        profile.is_verified = False
        profile.is_online = False

    app_code = f"APP-{int(utcnow().timestamp() * 1000)}"
    app_row = AstrologerApplication(
        application_code=app_code,
        user_id=user.id,
        full_name=full_name,
        display_name=display_name or full_name,
        email=email,
        phone=phone or None,
        whatsapp_number=whatsapp_number,
        business_name=business_name or None,
        address=address or None,
        skills=skills,
        languages=languages,
        years_of_experience=years,
        bio=bio,
        location=location,
        aadhaar_masked=aadhaar_masked,
        pan_masked=pan_masked,
        bank_name=bank_name,
        account_holder_name=account_holder,
        account_number_masked=account_masked,
        ifsc_code=ifsc_code,
        upi_id=str(body.get("upiId") or "").strip() or None,
        avatar_data=avatar_data or None,
        document_names=doc_names,
        certificate_names=cert_names,
        status="SUBMITTED",
        submitted_at=utcnow(),
    )
    db.add(app_row)
    await db.flush()

    db.add(
        AuditLog(
            actor_id=user.id,
            actor_role=UserRole.ASTROLOGER.value,
            action="ASTROLOGER_APPLICATION_SUBMITTED",
            resource_type="astrologer_application",
            resource_id=str(app_row.id),
            details={"application_code": app_code, "email": email},
        )
    )
    await db.commit()
    await db.refresh(app_row)

    docs = body.get("documents") or []
    certs = body.get("certificates") or []
    if docs or certs:
        try:
            mongo = get_mongo_db()
            await mongo["astrologer_application_attachments"].update_one(
                {"application_id": str(app_row.id)},
                {
                    "$set": {
                        "application_id": str(app_row.id),
                        "application_code": app_code,
                        "documents": docs,
                        "certificates": certs,
                        "updated_at": utcnow(),
                    }
                },
                upsert=True,
            )
        except Exception:
            pass

    return {
        "success": True,
        "data": {
            "id": str(app_row.id),
            "applicationId": app_row.application_code,
            "status": app_row.status,
            "submittedAt": app_row.submitted_at.isoformat(),
            "astrologerId": str(user.id),
            "fullName": app_row.full_name,
            "displayName": app_row.display_name,
            "email": app_row.email,
            "phone": app_row.phone or "",
        },
    }


@router.get("/astrologer-applications/status/{application_id}")
async def get_astrologer_application_status(application_id: str, db: AsyncSession = Depends(get_db)):
    row = await _find_application(application_id, db)
    if row is None:
        return {"success": True, "data": {"applicationId": application_id, "status": "SUBMITTED"}}
    return {
        "success": True,
        "data": {
            "applicationId": row.application_code,
            "status": row.status,
            "rejectionReason": row.rejection_reason,
            "submittedAt": row.submitted_at.isoformat() if row.submitted_at else None,
        },
    }


# ---------------------------------------------------------------------------
# Admin Verification Portal Compatibility Endpoints
# ---------------------------------------------------------------------------


async def _enforce_admin_if_bearer(request: Request, db: AsyncSession) -> Optional[User]:
    """If an Authorization Bearer JWT is provided on portal admin routes, require ADMIN/SUPER_ADMIN role."""
    auth_header = (request.headers.get("authorization") or "").strip()
    if not auth_header.lower().startswith("bearer "):
        return None
    token_val = auth_header.split(" ", 1)[1].strip()
    if not token_val or token_val == "demo_local_token_admin":
        return None
    user, _claims = await authenticate_bearer_token(token_val, db)
    if user.role not in (UserRole.ADMIN, UserRole.SUPER_ADMIN):
        raise AppError("Administrator privileges are required.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    return user


async def _get_optional_user(request: Request, db: AsyncSession) -> Optional[User]:
    auth_header = (request.headers.get("authorization") or "").strip()
    if not auth_header.lower().startswith("bearer "):
        return None
    token_val = auth_header.split(" ", 1)[1].strip()
    if not token_val or token_val.startswith("demo_"):
        return None
    try:
        user, _claims = await authenticate_bearer_token(token_val, db)
        return user
    except Exception:
        return None


@router.get("/astrologer-applications/admin")
async def list_admin_applications(
    request: Request,
    status_filter: str = "all",
    search: str = "",
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    await _enforce_admin_if_bearer(request, db)
    effective_status = (status if status is not None else status_filter).strip().lower()
    q = search.strip().lower()

    rows = (
        await db.execute(select(AstrologerApplication).order_by(AstrologerApplication.submitted_at.desc()))
    ).scalars().all()

    counts = {
        "all": len(rows),
        "pending": sum(1 for r in rows if r.status == "SUBMITTED"),
        "under_review": sum(1 for r in rows if r.status == "UNDER_REVIEW"),
        "approved": sum(1 for r in rows if r.status == "APPROVED"),
        "rejected": sum(1 for r in rows if r.status == "REJECTED"),
    }

    filtered = []
    for r in rows:
        st_lower = (r.status or "").lower()
        if effective_status != "all":
            if effective_status == "pending" and st_lower not in ("submitted", "pending"):
                continue
            elif effective_status != "pending" and st_lower != effective_status:
                continue
        if q:
            haystack = f"{r.full_name} {r.display_name} {r.email} {r.phone or ''} {r.whatsapp_number or ''} {r.business_name or ''} {r.application_code} {r.user_id}".lower()
            if q not in haystack:
                continue
        filtered.append(_serialize_application(r))

    return {"success": True, "data": filtered, "counts": counts}


@router.get("/astrologer-applications/admin/{app_id}")
async def get_admin_application_detail(app_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    await _enforce_admin_if_bearer(request, db)
    row = await _find_application(app_id, db)
    if row is None:
        raise AppError("Application not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    attachments: Optional[dict[str, Any]] = None
    try:
        mongo = get_mongo_db()
        attachments = await mongo["astrologer_application_attachments"].find_one({"application_id": str(row.id)}, {"_id": 0})
    except Exception:
        attachments = None
    return {"success": True, "data": _serialize_application(row, attachments)}


@router.post("/astrologer-applications/admin/{app_id}/{action}")
async def decide_admin_application(
    app_id: str,
    action: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    admin_user = await _enforce_admin_if_bearer(request, db)
    action_clean = action.strip().lower()
    if action_clean not in ("approve", "reject", "under-review"):
        raise AppError("Unsupported verification action.", status.HTTP_400_BAD_REQUEST, "INVALID_ACTION")

    row = await _find_application(app_id, db)
    if row is None:
        raise AppError("Application not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    body = await request.json() if (request.headers.get("content-length") not in (None, "0")) else {}
    if not isinstance(body, dict):
        body = {}

    user = (await db.execute(select(User).where(User.id == row.user_id))).scalar_one_or_none()
    profile = (await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == row.user_id))).scalar_one_or_none()
    now = utcnow()

    if action_clean == "approve":
        row.status = "APPROVED"
        row.rejection_reason = None
        row.review_notes = str(body.get("notes") or "Approved by AstroTime Administrator.")
        row.reviewed_at = now
        if user is not None:
            user.is_verified = True
            user.status = UserStatus.ACTIVE
        if profile is not None:
            profile.verification_status = VerificationStatus.APPROVED
            profile.is_verified = True
            profile.is_online = True
            profile.approved_at = now
            profile.suspended_at = None
            profile.rejection_reason = None
            if body.get("chatRate") is not None:
                profile.chat_rate_per_min = Decimal(str(body["chatRate"]))
            if body.get("callRate") is not None:
                profile.call_rate_per_min = Decimal(str(body["callRate"]))
            if body.get("isChatEnabled") is not None:
                profile.is_chat_enabled = bool(body["isChatEnabled"])
            if body.get("isCallEnabled") is not None:
                profile.is_call_enabled = bool(body["isCallEnabled"])
    elif action_clean == "reject":
        reason = str(body.get("rejectionReason") or body.get("reason") or "Verification criteria not met.").strip()
        row.status = "REJECTED"
        row.rejection_reason = reason
        row.review_notes = str(body.get("notes") or reason)
        row.reviewed_at = now
        if user is not None:
            user.is_verified = False
        if profile is not None:
            profile.verification_status = VerificationStatus.REJECTED
            profile.is_verified = False
            profile.is_online = False
            profile.rejection_reason = reason
    else:
        row.status = "UNDER_REVIEW"
        row.review_notes = str(body.get("notes") or "Candidate verification is actively in progress.")
        row.reviewed_at = now
        if profile is not None:
            profile.verification_status = VerificationStatus.UNDER_REVIEW
            profile.is_verified = False

    db.add(
        AuditLog(
            actor_id=admin_user.id if admin_user else None,
            actor_role=UserRole.ADMIN.value,
            action=f"ASTROLOGER_APPLICATION_{row.status}",
            resource_type="astrologer_application",
            resource_id=str(row.id),
            details={"application_code": row.application_code, "notes": row.review_notes},
        )
    )
    await db.commit()
    await db.refresh(row)
    return {"success": True, "data": _serialize_application(row)}


@router.put("/astrologer-applications/admin/{app_id}")
async def update_admin_application(app_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    await _enforce_admin_if_bearer(request, db)
    row = await _find_application(app_id, db)
    if row is None:
        raise AppError("Application not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    body = await request.json()
    if not isinstance(body, dict):
        body = {}

    if body.get("full_name") is not None:
        row.full_name = str(body["full_name"]).strip()
    if body.get("display_name") is not None:
        row.display_name = str(body["display_name"]).strip()
    if body.get("bio") is not None:
        row.bio = str(body["bio"])
    if body.get("location") is not None:
        row.location = str(body["location"])
    if body.get("business_name") is not None:
        row.business_name = str(body["business_name"]).strip()
    if body.get("address") is not None:
        row.address = str(body["address"]).strip()
    if body.get("whatsapp_number") is not None:
        raw_wa = str(body["whatsapp_number"]).strip()
        row.whatsapp_number = normalize_whatsapp_number(raw_wa, strict=bool(raw_wa)) if raw_wa else None
    if isinstance(body.get("skills"), list):
        row.skills = [str(s) for s in body["skills"]]
    if isinstance(body.get("languages"), list):
        row.languages = [str(l) for l in body["languages"]]
    if body.get("years_of_experience") is not None:
        row.years_of_experience = int(body["years_of_experience"])

    profile = (await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == row.user_id))).scalar_one_or_none()
    if profile is not None:
        profile.display_name = row.display_name
        profile.bio = row.bio
        profile.specializations = row.skills
        profile.languages = row.languages
        profile.experience_years = row.years_of_experience
        profile.location = row.location
        profile.business_name = row.business_name
        profile.address = row.address
        profile.whatsapp_number = row.whatsapp_number

    await db.commit()
    await db.refresh(row)
    return {"success": True, "data": _serialize_application(row)}


@router.get("/admin/astrologers")
@router.get("/admin/vendors")
async def list_portal_admin_astrologers(
    request: Request,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: str = "",
    db: AsyncSession = Depends(get_db),
):
    await _enforce_admin_if_bearer(request, db)
    rows = (
        await db.execute(
            select(AstrologerProfile, User)
            .join(User, User.id == AstrologerProfile.user_id)
            .order_by(AstrologerProfile.created_at.desc())
        )
    ).all()
    apps = (
        await db.execute(select(AstrologerApplication).order_by(AstrologerApplication.submitted_at.desc()))
    ).scalars().all()
    apps_by_user: dict[uuid.UUID, AstrologerApplication] = {}
    for a in apps:
        apps_by_user.setdefault(a.user_id, a)

    attachments_by_app: dict[str, dict[str, Any]] = {}
    try:
        mongo = get_mongo_db()
        att_docs = await mongo["astrologer_application_attachments"].find({}, {"_id": 0}).to_list(length=500)
        for doc in att_docs:
            if doc.get("application_id"):
                attachments_by_app[str(doc["application_id"])] = doc
    except Exception:
        pass

    serialized = []
    for prof, user in rows:
        app_row = apps_by_user.get(user.id)
        att = attachments_by_app.get(str(app_row.id)) if app_row else None
        serialized.append(_serialize_astrologer_summary(user, prof, app_row, att))

    counts = {
        "all": len(serialized),
        "pending": sum(1 for item in serialized if item["verification_status"] in ("pending", "under_review")),
        "approved": sum(1 for item in serialized if item["verification_status"] == "approved"),
        "rejected": sum(1 for item in serialized if item["verification_status"] == "rejected"),
        "suspended": sum(1 for item in serialized if item["verification_status"] == "suspended"),
    }

    eff_status = (status_filter or "all").strip().lower()
    q = search.strip().lower()
    filtered = []
    for item in serialized:
        st = item["verification_status"]
        if eff_status != "all":
            if eff_status == "pending" and st not in ("pending", "under_review"):
                continue
            elif eff_status == "verified" and st != "approved":
                continue
            elif eff_status not in ("pending", "verified") and st != eff_status:
                continue
        if q:
            hay = " ".join(
                str(x or "")
                for x in (
                    item["id"],
                    item["application_id"],
                    item["full_name"],
                    item["display_name"],
                    item["email"],
                    item["phone"],
                    item["whatsapp_number"],
                    item["business_name"],
                )
            ).lower()
            if q not in hay:
                continue
        filtered.append(item)

    return {"success": True, "data": filtered, "counts": counts}


@router.put("/admin/astrologers/{astro_id}/verify")
@router.post("/admin/astrologers/{astro_id}/verify")
@router.put("/admin/vendors/{astro_id}/verify")
@router.post("/admin/vendors/{astro_id}/verify")
async def verify_portal_admin_astrologer(astro_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    admin_user = await _enforce_admin_if_bearer(request, db)
    try:
        uid = uuid.UUID(astro_id)
    except ValueError as exc:
        raise AppError("Invalid astrologer ID.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc
    body = await request.json()
    if not isinstance(body, dict):
        body = {}
    raw_status = str(body.get("status") or "").strip().lower()
    is_rejected = raw_status == "rejected"
    is_suspended = raw_status == "suspended"
    is_approved = not is_rejected and not is_suspended and (raw_status in ("approved", "verified", "active") or body.get("isVerified") is True)

    user = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()
    profile = (await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == uid))).scalar_one_or_none()
    if user is None or profile is None:
        raise AppError("Astrologer not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    now = utcnow()
    if raw_status or "isVerified" in body:
        if is_approved:
            profile.verification_status = VerificationStatus.APPROVED
            profile.is_verified = True
            profile.is_online = True
            profile.approved_at = profile.approved_at or now
            profile.suspended_at = None
            profile.rejection_reason = None
            user.is_verified = True
            user.status = UserStatus.ACTIVE
            user.suspended_reason = None
        elif is_rejected:
            reason = str(body.get("reason") or "Verification criteria not met.")
            profile.verification_status = VerificationStatus.REJECTED
            profile.is_verified = False
            profile.is_online = False
            profile.rejection_reason = reason
            user.is_verified = False
        elif is_suspended:
            reason = str(body.get("reason") or "Suspended by Admin.")
            profile.verification_status = VerificationStatus.REJECTED
            profile.is_verified = False
            profile.is_online = False
            profile.suspended_at = now
            profile.rejection_reason = reason
            user.status = UserStatus.SUSPENDED
            user.suspended_reason = reason
            await revoke_all_sessions(user, db)
        else:
            profile.verification_status = VerificationStatus.PENDING
            profile.is_verified = False

    # Optional profile edits from Admin Console
    if body.get("displayName") is not None:
        profile.display_name = str(body["displayName"]).strip() or profile.display_name
    if body.get("bio") is not None:
        profile.bio = str(body["bio"])
    if body.get("experienceYears") is not None:
        profile.experience_years = int(body["experienceYears"])
    if body.get("chatRate") is not None:
        profile.chat_rate_per_min = Decimal(str(body["chatRate"]))
    if body.get("callRate") is not None:
        profile.call_rate_per_min = Decimal(str(body["callRate"]))
    if body.get("isChatEnabled") is not None:
        profile.is_chat_enabled = bool(body["isChatEnabled"])
    if body.get("isCallEnabled") is not None:
        profile.is_call_enabled = bool(body["isCallEnabled"])
    if body.get("whatsappNumber") is not None:
        raw_wa = str(body["whatsappNumber"]).strip()
        profile.whatsapp_number = normalize_whatsapp_number(raw_wa, strict=bool(raw_wa)) if raw_wa else None
    if body.get("businessName") is not None:
        profile.business_name = str(body["businessName"]).strip() or None
    if body.get("address") is not None:
        profile.address = str(body["address"]).strip() or None
    if body.get("location") is not None:
        profile.location = str(body["location"]).strip() or None

    app_row = (
        await db.execute(
            select(AstrologerApplication)
            .where(AstrologerApplication.user_id == uid)
            .order_by(AstrologerApplication.submitted_at.desc())
        )
    ).scalars().first()
    if app_row is not None:
        if body.get("avatarUrl") is not None:
            app_row.avatar_data = str(body["avatarUrl"])[:3_000_000]
        elif body.get("removePhoto"):
            app_row.avatar_data = None
        if raw_status or "isVerified" in body:
            app_row.status = "APPROVED" if is_approved else ("REJECTED" if (is_rejected or is_suspended) else "UNDER_REVIEW")
            if is_rejected or is_suspended:
                app_row.rejection_reason = str(body.get("reason") or "Updated by Admin.")
            else:
                app_row.rejection_reason = None
            app_row.reviewed_at = now

    db.add(
        AuditLog(
            actor_id=admin_user.id if admin_user else None,
            actor_role=UserRole.ADMIN.value,
            action="ADMIN_ASTROLOGER_UPDATED",
            resource_type="astrologer_profile",
            resource_id=str(profile.id),
            details={"status": raw_status or profile.verification_status.value, "target_user_id": str(uid)},
        )
    )
    await db.commit()
    await db.refresh(user)
    await db.refresh(profile)
    return {"success": True, "data": _serialize_astrologer_summary(user, profile, app_row)}


@router.get("/admin/stats")
async def portal_admin_stats(request: Request, db: AsyncSession = Depends(get_db)):
    await _enforce_admin_if_bearer(request, db)
    now = utcnow()
    week_ago = now - timedelta(days=7)
    total_users = (await db.execute(select(func.count(User.id)))).scalar_one()
    new_users_week = (await db.execute(select(func.count(User.id)).where(User.created_at >= week_ago))).scalar_one()

    profiles_users = (
        await db.execute(select(AstrologerProfile, User).join(User, User.id == AstrologerProfile.user_id))
    ).all()
    approved_vendors = sum(
        1 for p, u in profiles_users if p.is_verified and u.status == UserStatus.ACTIVE
    )
    suspended_vendors = sum(1 for _, u in profiles_users if u.status == UserStatus.SUSPENDED)
    rejected_vendors = sum(
        1
        for p, u in profiles_users
        if u.status != UserStatus.SUSPENDED and p.verification_status == VerificationStatus.REJECTED
    )
    pending_vendors = sum(
        1
        for p, u in profiles_users
        if u.status != UserStatus.SUSPENDED
        and p.verification_status in (VerificationStatus.PENDING, VerificationStatus.UNDER_REVIEW)
    )

    chat_gross = (
        await db.execute(select(func.coalesce(func.sum(PaidChatCharge.gross_amount), Decimal("0.00"))))
    ).scalar_one()
    chat_fee = (
        await db.execute(select(func.coalesce(func.sum(PaidChatCharge.platform_fee), Decimal("0.00"))))
    ).scalar_one()
    booking_gross = (
        await db.execute(select(func.coalesce(func.sum(ConsultationBooking.total_charged), Decimal("0.00"))))
    ).scalar_one()

    return {
        "success": True,
        "data": {
            "totalUsers": int(total_users),
            "newUsersThisWeek": int(new_users_week),
            "totalVendors": len(profiles_users),
            "activeAstrologers": approved_vendors,
            "approvedVendors": approved_vendors,
            "pendingAstrologers": pending_vendors,
            "rejectedVendors": rejected_vendors,
            "suspendedVendors": suspended_vendors,
            "activeConsultations": 0,
            "totalRevenue": float(chat_gross + booking_gross),
            "platformEarnings": float(chat_fee),
            "revenueTrend": [],
            "recentConsultations": [],
        },
    }


@router.post("/admin/auth/login")
async def portal_admin_login(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    email = str((body or {}).get("email") or "").strip().lower()
    password = str((body or {}).get("password") or "")
    if not email or not password:
        raise AppError("Email and password are required.", status.HTTP_400_BAD_REQUEST, "MISSING_CREDENTIALS")

    user = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
    settings = get_settings()

    if user is None:
        # Allow configured bootstrap admin or dev/test initial admin creation when no admin exists yet
        admin_exists = (
            await db.execute(
                select(func.count(User.id)).where(User.role.in_([UserRole.ADMIN, UserRole.SUPER_ADMIN]))
            )
        ).scalar_one()
        env_email = (settings.BOOTSTRAP_ADMIN_EMAIL or "").strip().lower()
        env_pass = settings.BOOTSTRAP_ADMIN_PASSWORD or ""
        is_bootstrap_match = bool(env_email and env_pass and email == env_email and password == env_pass)
        is_dev_fallback = (
            int(admin_exists) == 0
            and settings.APP_ENV in ("development", "test")
            and email == "admin@astroo.com"
            and password == "Astro@123"
        )
        if not (is_bootstrap_match or is_dev_fallback):
            raise AppError("Invalid administrator credentials.", status.HTTP_401_UNAUTHORIZED, "INVALID_CREDENTIALS")
        user = User(
            firebase_uid=f"admin:{uuid.uuid4()}",
            email=email,
            full_name="Astrotime Administrator",
            password_hash=hash_password(password),
            role=UserRole.SUPER_ADMIN,
            status=UserStatus.ACTIVE,
            is_verified=True,
        )
        db.add(user)
        await db.flush()
    else:
        if user.role not in (UserRole.ADMIN, UserRole.SUPER_ADMIN):
            raise AppError("Administrator privileges required.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
        if not verify_password(password, user.password_hash):
            raise AppError("Invalid administrator credentials.", status.HTTP_401_UNAUTHORIZED, "INVALID_CREDENTIALS")
        if user.status == UserStatus.SUSPENDED:
            raise AppError("Administrator account is suspended.", status.HTTP_403_FORBIDDEN, "ACCOUNT_SUSPENDED")

    user.last_login_at = utcnow()
    token = await _issue_session_token(user, request, db)
    await db.commit()
    return {"success": True, "data": {"user": _serialize_auth_user(user), "accessToken": token}}


@router.get("/platform/public-config")
async def get_public_platform_config(db: AsyncSession = Depends(get_db)):
    configs = await get_merged_platform_configs(db)
    return {"success": True, "data": configs}


@router.get("/admin/platform-config")
async def get_admin_platform_config(request: Request, db: AsyncSession = Depends(get_db)):
    await _enforce_admin_if_bearer(request, db)
    configs = await get_merged_platform_configs(db)
    return {"success": True, "data": configs}


@router.put("/admin/platform-config")
async def update_admin_platform_config(request: Request, db: AsyncSession = Depends(get_db)):
    admin_user = await _enforce_admin_if_bearer(request, db)
    body = await request.json()
    if not isinstance(body, dict):
        raise AppError("Invalid configuration payload.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")
    updated = await save_platform_config_sections(body, admin_user, db)
    return {"success": True, "data": updated}


# ---------------------------------------------------------------------------
# Astrologer Email/Password Authentication + Public Astrologers Catalog
# ---------------------------------------------------------------------------


@router.post("/auth/login")
async def portal_astrologer_login(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    email = str((body or {}).get("email") or "").strip().lower()
    password = str((body or {}).get("password") or "")
    if not email or not password:
        raise AppError("Please enter your registered email address and password.", status.HTTP_400_BAD_REQUEST, "MISSING_CREDENTIALS")

    user = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
    if user is None or user.role not in (UserRole.ASTROLOGER, UserRole.ADMIN, UserRole.SUPER_ADMIN):
        raise AppError("No astrologer account found with this email. Please apply for verification first.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    if not verify_password(password, user.password_hash):
        raise AppError("Invalid email or password.", status.HTTP_401_UNAUTHORIZED, "INVALID_CREDENTIALS")
    if user.status == UserStatus.SUSPENDED:
        raise AppError("Your astrologer account has been suspended by Admin.", status.HTTP_403_FORBIDDEN, "ACCOUNT_SUSPENDED")

    profile = (await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == user.id))).scalar_one_or_none()
    app_row = (
        await db.execute(
            select(AstrologerApplication)
            .where(AstrologerApplication.user_id == user.id)
            .order_by(AstrologerApplication.submitted_at.desc())
        )
    ).scalars().first()

    if user.role == UserRole.ASTROLOGER:
        if profile is None:
            raise AppError("Astrologer profile is missing.", status.HTTP_403_FORBIDDEN, "PROFILE_MISSING")
        if profile.verification_status == VerificationStatus.REJECTED or (app_row and app_row.status == "REJECTED"):
            reason = app_row.rejection_reason if app_row and app_row.rejection_reason else ""
            suffix = f": {reason}" if reason else "."
            raise AppError(f"Your verification application was rejected by Admin{suffix}", status.HTTP_403_FORBIDDEN, "APPLICATION_REJECTED")
        if not profile.is_verified or profile.verification_status != VerificationStatus.APPROVED:
            raise AppError(
                "Your verification application is pending Admin approval. Please wait until Admin accepts your application in the Admin Portal.",
                status.HTTP_403_FORBIDDEN,
                "VERIFICATION_PENDING",
            )

    user.last_login_at = utcnow()
    token = await _issue_session_token(user, request, db)
    await db.commit()
    return {"success": True, "data": {"user": _serialize_auth_user(user, profile, app_row), "accessToken": token}}


@router.get("/auth/me")
async def portal_auth_me(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    profile = (await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == current_user.id))).scalar_one_or_none()
    app_row = (
        await db.execute(
            select(AstrologerApplication)
            .where(AstrologerApplication.user_id == current_user.id)
            .order_by(AstrologerApplication.submitted_at.desc())
        )
    ).scalars().first()
    if current_user.role == UserRole.ASTROLOGER and (profile is None or not profile.is_verified):
        raise AppError("Astrologer verification pending Admin approval.", status.HTTP_403_FORBIDDEN, "VERIFICATION_PENDING")
    return {"success": True, "data": _serialize_auth_user(current_user, profile, app_row)}


@router.post("/auth/logout")
async def portal_auth_logout(
    request: Request,
    creds=Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
):
    if creds and creds.credentials:
        try:
            user = await get_current_user(request=request, credentials=creds, db=db)
            jti = getattr(request.state, "token_jti", "")
            if jti:
                await revoke_session(user, jti, db)
        except Exception:
            pass
    return {"success": True, "data": None}


async def _latest_applications_by_user(
    user_ids: list[uuid.UUID], db: AsyncSession
) -> dict[uuid.UUID, AstrologerApplication]:
    if not user_ids:
        return {}
    rows = (
        await db.execute(
            select(AstrologerApplication)
            .where(AstrologerApplication.user_id.in_(user_ids))
            .order_by(AstrologerApplication.submitted_at.desc())
        )
    ).scalars().all()
    mapping: dict[uuid.UUID, AstrologerApplication] = {}
    for row in rows:
        if row.user_id and row.user_id not in mapping:
            mapping[row.user_id] = row
    return mapping


_MEM_COMPATIBILITY_REPORTS: dict[str, dict[str, Any]] = {}


@router.get("/astrologers")
async def list_public_portal_astrologers(db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(
            select(AstrologerProfile, User)
            .join(User, User.id == AstrologerProfile.user_id)
            .where(
                AstrologerProfile.is_verified.is_(True),
                AstrologerProfile.verification_status == VerificationStatus.APPROVED,
                User.status == UserStatus.ACTIVE,
            )
            .order_by(AstrologerProfile.is_online.desc(), AstrologerProfile.rating.desc())
        )
    ).all()
    app_map = await _latest_applications_by_user([user.id for _, user in rows], db)
    return {
        "success": True,
        "data": [_serialize_astrologer_summary(user, prof, app_map.get(user.id)) for prof, user in rows],
    }


@router.get("/astrologers/{astro_id}")
async def get_public_portal_astrologer_detail(astro_id: str, db: AsyncSession = Depends(get_db)):
    try:
        uid = uuid.UUID(astro_id)
    except ValueError:
        raise AppError("Vendor not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    row = (
        await db.execute(
            select(AstrologerProfile, User)
            .join(User, User.id == AstrologerProfile.user_id)
            .where(
                or_(User.id == uid, AstrologerProfile.id == uid),
                AstrologerProfile.is_verified.is_(True),
                AstrologerProfile.verification_status == VerificationStatus.APPROVED,
                User.status == UserStatus.ACTIVE,
            )
        )
    ).first()
    if row is None:
        raise AppError("Vendor not found or not currently active.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    prof, user = row
    app_map = await _latest_applications_by_user([user.id], db)
    return {"success": True, "data": _serialize_astrologer_summary(user, prof, app_map.get(user.id))}


@router.get("/astrologer/profile")
async def get_my_astrologer_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role not in (UserRole.ASTROLOGER, UserRole.ADMIN, UserRole.SUPER_ADMIN):
        raise AppError("Astrologer account required.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    profile = (
        await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == current_user.id))
    ).scalar_one_or_none()
    if profile is None:
        raise AppError("Astrologer profile not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    app_map = await _latest_applications_by_user([current_user.id], db)
    return {"success": True, "data": _serialize_astrologer_summary(current_user, profile, app_map.get(current_user.id))}


@router.put("/astrologer/profile")
async def update_my_astrologer_profile(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role not in (UserRole.ASTROLOGER, UserRole.ADMIN, UserRole.SUPER_ADMIN):
        raise AppError("Astrologer account required.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")
    profile = (
        await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == current_user.id))
    ).scalar_one_or_none()
    if profile is None:
        raise AppError("Astrologer profile not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    body = await request.json()
    if not isinstance(body, dict):
        raise AppError("Invalid JSON body.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")

    app_row = (
        await db.execute(
            select(AstrologerApplication)
            .where(AstrologerApplication.user_id == current_user.id)
            .order_by(AstrologerApplication.submitted_at.desc())
        )
    ).scalars().first()

    if "display_name" in body or "displayName" in body:
        val = str(body.get("display_name") or body.get("displayName") or "").strip()
        if val:
            profile.display_name = val
            if app_row:
                app_row.display_name = val
    if "whatsapp_number" in body or "whatsappNumber" in body:
        raw_wa = body.get("whatsapp_number") if "whatsapp_number" in body else body.get("whatsappNumber")
        if raw_wa is None or str(raw_wa).strip() == "":
            profile.whatsapp_number = None
            if app_row:
                app_row.whatsapp_number = None
        else:
            normalized_wa = normalize_whatsapp_number(str(raw_wa), strict=True)
            profile.whatsapp_number = normalized_wa
            if app_row:
                app_row.whatsapp_number = normalized_wa
    if "business_name" in body or "businessName" in body:
        bname = str(body.get("business_name") if "business_name" in body else body.get("businessName") or "").strip() or None
        profile.business_name = bname
        if app_row:
            app_row.business_name = bname
    if "address" in body:
        addr = str(body.get("address") or "").strip() or None
        profile.address = addr
        if app_row:
            app_row.address = addr
    if "location" in body:
        loc = str(body.get("location") or "").strip() or None
        profile.location = loc
        if app_row:
            app_row.location = loc
    if "bio" in body:
        profile.bio = str(body.get("bio") or "").strip() or None
    if "experience_years" in body or "experienceYears" in body:
        exp = body.get("experience_years") if "experience_years" in body else body.get("experienceYears")
        if exp is not None:
            profile.experience_years = max(0, min(80, int(exp)))
    if "languages" in body and isinstance(body.get("languages"), list):
        profile.languages = [str(x).strip() for x in body["languages"] if str(x).strip()]
    if "specializations" in body and isinstance(body.get("specializations"), list):
        profile.specializations = [str(x).strip() for x in body["specializations"] if str(x).strip()]
    if "chat_rate" in body or "per_minute_rate" in body or "chatRate" in body:
        rate_val = body.get("chat_rate") or body.get("per_minute_rate") or body.get("chatRate")
        if rate_val is not None:
            profile.chat_rate_per_min = Decimal(str(max(1.0, float(rate_val))))
    if "call_rate" in body or "call_per_minute_rate" in body or "callRate" in body:
        rate_val = body.get("call_rate") or body.get("call_per_minute_rate") or body.get("callRate")
        if rate_val is not None:
            profile.call_rate_per_min = Decimal(str(max(1.0, float(rate_val))))
    if "is_online" in body or "isOnline" in body:
        profile.is_online = bool(body.get("is_online") if "is_online" in body else body.get("isOnline"))
    if "is_chat_enabled" in body or "isChatEnabled" in body:
        profile.is_chat_enabled = bool(body.get("is_chat_enabled") if "is_chat_enabled" in body else body.get("isChatEnabled"))
    if "is_call_enabled" in body or "isCallEnabled" in body:
        profile.is_call_enabled = bool(body.get("is_call_enabled") if "is_call_enabled" in body else body.get("isCallEnabled"))
    if body.get("avatarUrl") or body.get("avatar_url"):
        if app_row:
            app_row.avatar_data = str(body.get("avatarUrl") or body.get("avatar_url"))

    await db.commit()
    await db.refresh(profile)
    return {"success": True, "data": _serialize_astrologer_summary(current_user, profile, app_row)}


@router.get("/astrologer/earnings")
async def get_astrologer_earnings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.role not in (UserRole.ASTROLOGER, UserRole.ADMIN, UserRole.SUPER_ADMIN):
        raise AppError("Astrologer account required.", status.HTTP_403_FORBIDDEN, "FORBIDDEN")

    paid_chats = (
        await db.execute(
            select(PaidChatCharge)
            .where(PaidChatCharge.astrologer_id == current_user.id)
            .order_by(PaidChatCharge.created_at.desc())
            .limit(100)
        )
    ).scalars().all()
    earnings = (
        await db.execute(
            select(AstrologerEarning)
            .where(AstrologerEarning.astrologer_id == current_user.id)
            .order_by(AstrologerEarning.created_at.desc())
            .limit(100)
        )
    ).scalars().all()
    withdrawals = (
        await db.execute(
            select(AstrologerWithdrawal)
            .where(AstrologerWithdrawal.astrologer_id == current_user.id)
            .order_by(AstrologerWithdrawal.created_at.desc())
            .limit(50)
        )
    ).scalars().all()

    gross_total = sum(float(c.gross_amount) for c in paid_chats) + sum(float(e.gross_amount) for e in earnings)
    commission_total = sum(float(c.platform_fee) for c in paid_chats) + sum(float(e.platform_fee) for e in earnings)
    net_total = sum(float(c.vendor_net_amount) for c in paid_chats) + sum(float(e.net_amount) for e in earnings)
    withdrawn_total = sum(
        float(w.amount)
        for w in withdrawals
        if (w.status.value if hasattr(w.status, "value") else str(w.status)) != "FAILED"
    )

    return {
        "success": True,
        "data": {
            "totalGross": round(gross_total, 2),
            "totalCommission": round(commission_total, 2),
            "totalNet": round(net_total, 2),
            "availableBalance": round(max(0.0, net_total - withdrawn_total), 2),
            "paidChatCount": len(paid_chats),
            "recentCharges": [
                {
                    "id": str(c.id),
                    "consultationId": c.consultation_id,
                    "amount": float(c.gross_amount),
                    "commission": float(c.platform_fee),
                    "vendorEarning": float(c.vendor_net_amount),
                    "billingUnit": c.billing_unit,
                    "status": c.payment_status,
                    "createdAt": c.created_at.isoformat(),
                }
                for c in paid_chats
            ],
            "withdrawals": [
                {
                    "id": str(w.id),
                    "amount": float(w.amount),
                    "status": w.status.value if hasattr(w.status, "value") else str(w.status),
                    "requestedAt": w.created_at.isoformat(),
                }
                for w in withdrawals
            ],
        },
    }


def _normalize_birth_input(raw: dict[str, Any], default_gender: str) -> dict[str, Any]:
    return {
        "name": str(raw.get("name") or raw.get("fullName") or "").strip(),
        "gender": str(raw.get("gender") or default_gender),
        "birth_date": str(raw.get("birth_date") or raw.get("date_of_birth") or raw.get("dob") or "").strip(),
        "birth_time": str(raw.get("birth_time") or raw.get("time_of_birth") or raw.get("tob") or "12:00").strip(),
        "birth_place": str(raw.get("birth_place") or raw.get("place_name") or raw.get("pob") or "").strip(),
        "latitude": float(raw.get("latitude") if raw.get("latitude") is not None else 20.5937),
        "longitude": float(raw.get("longitude") if raw.get("longitude") is not None else 78.9629),
        "timezone_offset_hours": float(
            raw.get("timezone_offset_hours")
            if raw.get("timezone_offset_hours") is not None
            else (raw.get("timezone_offset") if raw.get("timezone_offset") is not None else 5.5)
        ),
        "ayanamsha": raw.get("ayanamsha") or "LAHIRI",
    }


@router.post("/horoscope-matching")
async def portal_horoscope_matching(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    if not isinstance(body, dict):
        raise AppError("Invalid request body.", status.HTTP_400_BAD_REQUEST, "INVALID_PAYLOAD")
    boy_raw = body.get("boy") or body.get("person_a")
    girl_raw = body.get("girl") or body.get("person_b")
    if not isinstance(boy_raw, dict) or not isinstance(girl_raw, dict):
        raise AppError("Both Boy's and Girl's birth details are required.", status.HTTP_400_BAD_REQUEST, "MISSING_PROFILES")

    try:
        boy = BirthDetailsRequest(**_normalize_birth_input(boy_raw, "male"))
        girl = BirthDetailsRequest(**_normalize_birth_input(girl_raw, "female"))
    except Exception as exc:
        raise AppError(f"Invalid birth details: {exc}", status.HTTP_422_UNPROCESSABLE_ENTITY, "VALIDATION_ERROR")

    optional_user = await _get_optional_user(request, db)
    uid = str(optional_user.id) if optional_user else f"guest_{uuid.uuid4().hex[:8]}"
    save_report = bool(body.get("save_report", True))
    report = await generate_compatibility(user_id=uid, person_a=boy, person_b=girl, save_report=save_report)
    if save_report:
        rid = report.get("report_id") or f"hm_{uuid.uuid4().hex[:12]}"
        report["report_id"] = rid
        record = {
            "report_id": rid,
            "user_id": uid,
            "boy": boy.model_dump(mode="json"),
            "girl": girl.model_dump(mode="json"),
            "created_at": utcnow().isoformat(),
            **report,
        }
        _MEM_COMPATIBILITY_REPORTS[rid] = record
        try:
            mongo = get_mongo_db()
            await mongo["horoscope_matching_reports"].update_one({"report_id": rid}, {"$set": record}, upsert=True)
        except Exception:
            pass
    return {"success": True, "data": report}


@router.get("/horoscope-matching/saved")
async def list_saved_horoscope_matching(request: Request, db: AsyncSession = Depends(get_db)):
    optional_user = await _get_optional_user(request, db)
    query: dict[str, Any] = {"user_id": str(optional_user.id)} if optional_user else {}
    items: list[dict[str, Any]] = []
    try:
        mongo = get_mongo_db()
        items = (
            await mongo["horoscope_matching_reports"]
            .find(query, {"_id": 0})
            .sort("created_at", -1)
            .limit(20)
            .to_list(length=20)
        )
    except Exception:
        items = []
    if not items and _MEM_COMPATIBILITY_REPORTS:
        all_mem = sorted(_MEM_COMPATIBILITY_REPORTS.values(), key=lambda x: x.get("created_at", ""), reverse=True)
        items = [r for r in all_mem if not query or r.get("user_id") == query["user_id"]][:20]
    return {"success": True, "data": items}


@router.get("/horoscope-matching/{report_id}")
async def get_horoscope_matching_report(report_id: str):
    doc: Optional[dict[str, Any]] = None
    try:
        mongo = get_mongo_db()
        doc = await mongo["horoscope_matching_reports"].find_one({"report_id": report_id}, {"_id": 0})
        if doc is None:
            from bson import ObjectId
            if ObjectId.is_valid(report_id):
                mongo_doc = await mongo["astrology_reports"].find_one({"_id": ObjectId(report_id)})
                if mongo_doc:
                    doc = {
                        "report_id": str(mongo_doc["_id"]),
                        "calculated_data": mongo_doc.get("calculated_data", {}),
                        "interpretation": mongo_doc.get("interpretation", {}),
                        "disclaimer": mongo_doc.get("disclaimer", ""),
                        "created_at": str(mongo_doc.get("created_at", "")),
                    }
    except Exception:
        doc = None
    if doc is None:
        doc = _MEM_COMPATIBILITY_REPORTS.get(report_id)
    if doc is None:
        raise AppError("Compatibility report not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")
    return {"success": True, "data": doc}


@router.put("/users/me/language")
async def update_my_preferred_language(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    body = await request.json()
    lang = str((body or {}).get("language") or (body or {}).get("preferred_language") or "").strip().lower()
    if lang not in ("en", "hi", "te", "ta"):
        raise AppError("Unsupported language. Choose en, hi, te, or ta.", status.HTTP_400_BAD_REQUEST, "INVALID_LANGUAGE")
    current_user.preferred_language = lang
    await db.commit()
    return {"success": True, "data": {"preferred_language": lang, "user": _serialize_auth_user(current_user)}}


@router.get("/wallet")
async def portal_get_wallet(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    wallet = await get_or_create_wallet(current_user.id, db, lock=False)
    await db.commit()
    settings = get_settings()
    configs = await get_merged_platform_configs(db)
    return {
        "success": True,
        "data": {
            "id": str(wallet.id),
            "user_id": str(wallet.user_id),
            "balance": float(wallet.balance),
            "locked_balance": float(wallet.locked_balance),
            "currency": wallet.currency,
            "updated_at": wallet.updated_at.isoformat(),
            "razorpay_configured": bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET),
            "paid_chat_pricing": configs.get("paid_chat_pricing"),
        },
    }


@router.get("/wallet/transactions")
async def portal_wallet_transactions(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(WalletTransaction)
            .where(WalletTransaction.user_id == current_user.id)
            .order_by(WalletTransaction.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ).scalars().all()
    return {
        "success": True,
        "data": [
            {
                "id": str(r.id),
                "user_id": str(r.user_id),
                "type": r.entry_type.value,
                "entry_type": r.entry_type.value,
                "amount": float(r.amount),
                "balance_before": float(r.balance_before),
                "balance_after": float(r.balance_after),
                "currency": r.currency,
                "purpose": r.purpose,
                "description": r.description or r.purpose,
                "reference_id": r.reference_id,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


@router.post("/wallet/recharge")
async def portal_wallet_recharge(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    body = await request.json()
    amount = Decimal(str((body or {}).get("amount") or 0)).quantize(Decimal("0.01"))
    if amount <= 0 or amount > Decimal("100000.00"):
        raise AppError("Enter a recharge amount between ₹1 and ₹1,00,000.", status.HTTP_400_BAD_REQUEST, "INVALID_AMOUNT")
    settings = get_settings()
    if settings.APP_ENV == "production" and settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET:
        raise AppError(
            "Direct wallet top-up requires Razorpay gateway verification in production. Use /wallet/razorpay/order.",
            status.HTTP_402_PAYMENT_REQUIRED,
            "RAZORPAY_CHECKOUT_REQUIRED",
        )
    if settings.APP_ENV == "production" and not (settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET):
        raise AppError(
            "Payment gateway is not configured on the server yet.",
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "PAYMENT_GATEWAY_NOT_CONFIGURED",
        )
    wallet, txn, _created = await credit_wallet_atomic(
        db,
        user_id=current_user.id,
        amount=amount,
        purpose="WALLET_RECHARGE",
        idempotency_key=f"portal-recharge:{current_user.id}:{uuid.uuid4().hex}",
        reference_type="PORTAL_RECHARGE",
        reference_id=str(current_user.id),
        description=f"Wallet recharge of ₹{amount}",
    )
    await db.commit()
    return {
        "success": True,
        "data": {
            "wallet": {
                "id": str(wallet.id),
                "user_id": str(wallet.user_id),
                "balance": float(wallet.balance),
                "locked_balance": float(wallet.locked_balance),
                "currency": wallet.currency,
            },
            "transaction": {
                "id": str(txn.id),
                "type": txn.entry_type.value,
                "amount": float(txn.amount),
                "description": txn.description or txn.purpose,
                "created_at": txn.created_at.isoformat(),
            },
        },
    }


@router.post("/wallet/razorpay/order", status_code=status.HTTP_201_CREATED)
async def portal_create_wallet_razorpay_order(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    body = await request.json()
    amount = Decimal(str((body or {}).get("amount") or 0)).quantize(Decimal("0.01"))
    if amount <= 0:
        raise AppError("Recharge amount must be greater than zero.", status.HTTP_400_BAD_REQUEST, "INVALID_AMOUNT")
    payload = CreatePaymentOrderRequest(
        amount=amount,
        purpose="WALLET_RECHARGE",
        idempotency_key=str((body or {}).get("idempotency_key") or f"rzp:{current_user.id}:{uuid.uuid4().hex}"),
    )
    data = await create_payment_order(current_user, payload, db)
    return {"success": True, "data": data}


@router.post("/wallet/razorpay/verify")
async def portal_verify_wallet_razorpay(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    body = await request.json()
    payload = VerifyPaymentRequest(**(body or {}))
    data = await verify_checkout_payment(current_user, payload, db)
    wallet = await get_or_create_wallet(current_user.id, db, lock=False)
    await db.commit()
    return {"success": True, "data": {**data, "balance": float(wallet.balance)}}


@router.get("/chat/payments")
async def portal_chat_payment_history(
    consultation_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(PaidChatCharge).where(
        or_(PaidChatCharge.customer_id == current_user.id, PaidChatCharge.astrologer_id == current_user.id)
    )
    if consultation_id:
        stmt = stmt.where(PaidChatCharge.consultation_id == consultation_id)
    rows = (await db.execute(stmt.order_by(PaidChatCharge.created_at.desc()).limit(100))).scalars().all()
    return {
        "success": True,
        "data": [
            {
                "id": str(r.id),
                "consultationId": r.consultation_id,
                "customerId": str(r.customer_id),
                "astrologerId": str(r.astrologer_id),
                "messageId": r.message_id,
                "amount": float(r.gross_amount),
                "commissionAmount": float(r.platform_fee),
                "vendorEarning": float(r.vendor_net_amount),
                "billingUnit": r.billing_unit,
                "paymentMethod": r.payment_method,
                "status": r.payment_status,
                "createdAt": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


# ---------------------------------------------------------------------------
# Customer Portal Authentication (/customer/auth/*)
# ---------------------------------------------------------------------------


@router.post("/customer/auth/signup", status_code=status.HTTP_201_CREATED)
async def portal_customer_signup(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    email = str((body or {}).get("email") or "").strip().lower()
    password = str((body or {}).get("password") or "")
    full_name = str((body or {}).get("fullName") or (body or {}).get("full_name") or "").strip() or (email.split("@")[0] if email else "Seeker")
    phone = str((body or {}).get("phone") or "").strip() or None

    if not email or not _EMAIL_RE.match(email):
        raise AppError("Please enter a valid email address.", status.HTTP_400_BAD_REQUEST, "INVALID_EMAIL")
    if len(password.strip()) < 6:
        raise AppError("Password must be at least 6 characters long.", status.HTTP_400_BAD_REQUEST, "INVALID_PASSWORD")

    existing = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
    if existing is not None:
        raise AppError("An account with this email already exists. Please log in instead.", status.HTTP_409_CONFLICT, "EMAIL_EXISTS")

    user = User(
        firebase_uid=f"customer:{uuid.uuid4()}",
        email=email,
        phone=phone,
        full_name=full_name,
        password_hash=hash_password(password.strip()),
        role=UserRole.CUSTOMER,
        status=UserStatus.ACTIVE,
        is_verified=True,
        last_login_at=utcnow(),
    )
    db.add(user)
    await db.flush()
    db.add(Wallet(user_id=user.id, balance=Decimal("0.00"), locked_balance=Decimal("0.00"), currency="INR"))
    token = await _issue_session_token(user, request, db)
    await db.commit()
    return {"success": True, "data": {"user": _serialize_auth_user(user), "accessToken": token}}


@router.post("/customer/auth/login")
async def portal_customer_login(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    email = str((body or {}).get("email") or "").strip().lower()
    password = str((body or {}).get("password") or "")
    if not email or not password:
        raise AppError("Please enter your email and password.", status.HTTP_400_BAD_REQUEST, "MISSING_CREDENTIALS")

    user = (await db.execute(select(User).where(func.lower(User.email) == email))).scalar_one_or_none()
    if user is None or not verify_password(password, user.password_hash):
        raise AppError("Invalid email or password.", status.HTTP_401_UNAUTHORIZED, "INVALID_CREDENTIALS")
    if user.status == UserStatus.SUSPENDED:
        raise AppError("Your account has been suspended by Admin.", status.HTTP_403_FORBIDDEN, "ACCOUNT_SUSPENDED")

    user.last_login_at = utcnow()
    token = await _issue_session_token(user, request, db)
    await db.commit()
    return {"success": True, "data": {"user": _serialize_auth_user(user), "accessToken": token}}


@router.post("/customer/auth/firebase")
async def portal_customer_firebase(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    id_token = str((body or {}).get("idToken") or (body or {}).get("id_token") or "").strip()
    if id_token:
        try:
            verify_firebase_id_token(id_token, check_revoked=True)
            auth_data = await authenticate_with_firebase(
                payload=FirebaseAuthRequest(id_token=id_token, full_name=body.get("fullName"), role="CUSTOMER"),
                ip_address=request.client.host if request.client else None,
                user_agent=request.headers.get("user-agent"),
                db=db,
            )
            return {
                "success": True,
                "data": {
                    "user": {
                        "id": auth_data.user.id,
                        "email": auth_data.user.email or "",
                        "phone": auth_data.user.phone or "",
                        "role": "customer",
                        "fullName": auth_data.user.full_name or "Seeker",
                        "full_name": auth_data.user.full_name or "Seeker",
                        "isVerified": auth_data.user.is_verified,
                    },
                    "accessToken": auth_data.access_token,
                },
            }
        except AppError as exc:
            if exc.code != "FIREBASE_NOT_CONFIGURED":
                raise
    raise AppError(
        "Firebase Admin credentials are not configured on the backend server. Sign up or log in with email and password, or set FIREBASE_CREDENTIALS_JSON on Railway.",
        status.HTTP_503_SERVICE_UNAVAILABLE,
        "FIREBASE_NOT_CONFIGURED",
    )


@router.get("/customer/auth/me")
async def portal_customer_me(current_user: User = Depends(get_current_user)):
    return {"success": True, "data": _serialize_auth_user(current_user)}


@router.post("/customer/auth/logout")
async def portal_customer_logout(
    request: Request,
    creds=Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
):
    if creds and creds.credentials:
        try:
            user = await get_current_user(request=request, credentials=creds, db=db)
            jti = getattr(request.state, "token_jti", "")
            if jti:
                await revoke_session(user, jti, db)
        except Exception:
            pass
    return {"success": True, "data": None}
