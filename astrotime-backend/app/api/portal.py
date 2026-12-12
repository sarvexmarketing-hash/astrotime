"""Portal compatibility endpoints for Astrologer onboarding, Admin verification, Auth, and Customer Auth."""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import uuid
from decimal import Decimal
from typing import Any, Optional

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.security import (
    bearer_scheme,
    create_access_token,
    get_current_user,
    verify_firebase_id_token,
)
from app.db.mongodb import get_mongo_db
from app.db.postgres import get_db
from app.models.postgres.base import UserRole, UserStatus, VerificationStatus, utcnow
from app.models.postgres.user import AstrologerApplication, AstrologerProfile, AuditLog, User, UserSession
from app.models.postgres.wallet import Wallet
from app.services.auth_service import authenticate_with_firebase, revoke_all_sessions, revoke_session
from app.schemas.auth import FirebaseAuthRequest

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
        "skills": app_row.skills or [],
        "languages": app_row.languages or [],
        "years_of_experience": app_row.years_of_experience,
        "bio": app_row.bio or "",
        "location": app_row.location or "",
        "status": app_row.status,
        "submitted_at": app_row.submitted_at.isoformat() if app_row.submitted_at else None,
        "reviewed_at": app_row.reviewed_at.isoformat() if app_row.reviewed_at else None,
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
) -> dict[str, Any]:
    v_status = profile.verification_status.value.lower()
    return {
        "id": str(user.id),
        "user_id": str(user.id),
        "profile_id": str(profile.id),
        "application_id": app_row.application_code if app_row else None,
        "display_name": profile.display_name,
        "full_name": user.full_name or profile.display_name,
        "email": user.email or "",
        "phone": user.phone or "",
        "bio": profile.bio or "",
        "experience_years": profile.experience_years,
        "per_minute_rate": float(profile.chat_rate_per_min),
        "chat_rate": float(profile.chat_rate_per_min),
        "call_per_minute_rate": float(profile.call_rate_per_min),
        "call_rate": float(profile.call_rate_per_min),
        "is_verified": bool(profile.is_verified),
        "verification_status": v_status,
        "is_online": bool(profile.is_online),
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
        "rejection_reason": app_row.rejection_reason if app_row else None,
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


@router.get("/astrologer-applications/admin")
async def list_admin_applications(
    status_filter: str = "all",
    search: str = "",
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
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
            haystack = f"{r.full_name} {r.display_name} {r.email} {r.application_code}".lower()
            if q not in haystack:
                continue
        filtered.append(_serialize_application(r))

    return {"success": True, "data": filtered, "counts": counts}


@router.get("/astrologer-applications/admin/{app_id}")
async def get_admin_application_detail(app_id: str, db: AsyncSession = Depends(get_db)):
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

    if action_clean == "approve":
        row.status = "APPROVED"
        row.rejection_reason = None
        row.review_notes = str(body.get("notes") or "Approved by AstroTime Administrator.")
        row.reviewed_at = utcnow()
        if user is not None:
            user.is_verified = True
        if profile is not None:
            profile.verification_status = VerificationStatus.APPROVED
            profile.is_verified = True
            profile.is_online = True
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
        row.reviewed_at = utcnow()
        if user is not None:
            user.is_verified = False
        if profile is not None:
            profile.verification_status = VerificationStatus.REJECTED
            profile.is_verified = False
            profile.is_online = False
    else:
        row.status = "UNDER_REVIEW"
        row.review_notes = str(body.get("notes") or "Candidate verification is actively in progress.")
        row.reviewed_at = utcnow()
        if profile is not None:
            profile.verification_status = VerificationStatus.UNDER_REVIEW
            profile.is_verified = False

    db.add(
        AuditLog(
            actor_id=None,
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

    await db.commit()
    await db.refresh(row)
    return {"success": True, "data": _serialize_application(row)}


@router.get("/admin/astrologers")
async def list_portal_admin_astrologers(db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(
            select(AstrologerProfile, User)
            .join(User, User.id == AstrologerProfile.user_id)
            .order_by(AstrologerProfile.created_at.desc())
        )
    ).all()
    apps = (await db.execute(select(AstrologerApplication))).scalars().all()
    apps_by_user = {a.user_id: a for a in apps}
    return {
        "success": True,
        "data": [_serialize_astrologer_summary(user, prof, apps_by_user.get(user.id)) for prof, user in rows],
    }


@router.put("/admin/astrologers/{astro_id}/verify")
async def verify_portal_admin_astrologer(astro_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    try:
        uid = uuid.UUID(astro_id)
    except ValueError as exc:
        raise AppError("Invalid astrologer ID.", status.HTTP_400_BAD_REQUEST, "INVALID_ID") from exc
    body = await request.json()
    raw_status = str((body or {}).get("status") or "").strip().lower()
    is_rejected = raw_status == "rejected"
    is_suspended = raw_status == "suspended"
    is_approved = not is_rejected and not is_suspended and (raw_status in ("approved", "verified") or body.get("isVerified") is True)

    user = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()
    profile = (await db.execute(select(AstrologerProfile).where(AstrologerProfile.user_id == uid))).scalar_one_or_none()
    if user is None or profile is None:
        raise AppError("Astrologer not found.", status.HTTP_404_NOT_FOUND, "NOT_FOUND")

    if is_approved:
        profile.verification_status = VerificationStatus.APPROVED
        profile.is_verified = True
        profile.is_online = True
        user.is_verified = True
        user.status = UserStatus.ACTIVE
    elif is_rejected:
        profile.verification_status = VerificationStatus.REJECTED
        profile.is_verified = False
        profile.is_online = False
        user.is_verified = False
    elif is_suspended:
        profile.verification_status = VerificationStatus.REJECTED
        profile.is_verified = False
        profile.is_online = False
        user.status = UserStatus.SUSPENDED
        await revoke_all_sessions(user, db)
    else:
        profile.verification_status = VerificationStatus.PENDING
        profile.is_verified = False

    app_row = (
        await db.execute(select(AstrologerApplication).where(AstrologerApplication.user_id == uid))
    ).scalars().first()
    if app_row is not None:
        app_row.status = "APPROVED" if is_approved else ("REJECTED" if (is_rejected or is_suspended) else "UNDER_REVIEW")
        if is_rejected or is_suspended:
            app_row.rejection_reason = str(body.get("reason") or "Updated by Admin.")
        app_row.reviewed_at = utcnow()

    await db.commit()
    await db.refresh(user)
    await db.refresh(profile)
    return {"success": True, "data": _serialize_astrologer_summary(user, profile, app_row)}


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


@router.get("/astrologers")
async def list_public_portal_astrologers(db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(
            select(AstrologerProfile, User)
            .join(User, User.id == AstrologerProfile.user_id)
            .where(AstrologerProfile.is_verified.is_(True), User.status == UserStatus.ACTIVE)
            .order_by(AstrologerProfile.is_online.desc(), AstrologerProfile.rating.desc())
        )
    ).all()
    return {"success": True, "data": [_serialize_astrologer_summary(user, prof) for prof, user in rows]}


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
