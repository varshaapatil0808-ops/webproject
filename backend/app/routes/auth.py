import secrets
from datetime import UTC, datetime, timedelta

from flask import Blueprint, current_app, g, jsonify, request, session
from pydantic import ValidationError

from app.extensions import db, limiter
from app.models import Business, EmailVerificationToken, PasswordResetToken, User
from app.schemas import (
    ChangePasswordInput,
    LoginInput,
    PasswordResetConfirmInput,
    PasswordResetRequestInput,
    RegisterInput,
)
from app.security import (
    effective_role,
    generate_csrf_token,
    generate_role_token,
    hash_password,
    hash_token,
    require_auth,
    resolve_tenant_context,
    verify_password,
)
from app.services.email_service import send_verification_email

auth_bp = Blueprint("auth", __name__, url_prefix="/api/v1/auth")


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "role": effective_role(user),
        "assigned_area": user.assigned_area,
        "is_verified_expert": user.is_verified_expert,
        "email_verified": user.email_verified_at is not None,
        "is_platform_admin": user.is_platform_admin,
    }


@auth_bp.get("/csrf")
def get_csrf():
    return jsonify({"csrf_token": generate_csrf_token()})


@auth_bp.post("/register")
@limiter.limit("10 per minute")
def register():
    try:
        payload = RegisterInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    existing = db.session.query(User).filter_by(email=payload.email).first()
    if existing:
        return jsonify({"error": "An account with this email already exists."}), 409

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="SELLER",
        is_platform_admin=False,
    )
    db.session.add(user)
    db.session.flush()

    raw_token = secrets.token_urlsafe(24)
    token_row = EmailVerificationToken(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        expires_at=datetime.now(UTC) + timedelta(hours=24),
    )
    db.session.add(token_row)
    db.session.commit()

    verify_url = f"{current_app.config['FRONTEND_ORIGIN']}/verify-email?token={raw_token}"
    sent = send_verification_email(user.email, verify_url, raw_token)

    session.clear()
    session["user_id"] = user.id
    session["role"] = effective_role(user)
    csrf_token = generate_csrf_token()

    resp = {
        "user": _serialize_user(user),
        "has_business": False,
        "csrf_token": csrf_token,
        "role_token": generate_role_token(user),
        "verification_sent": sent,
    }
    if current_app.config.get("TESTING") or current_app.config.get("EXPOSE_DEV_VERIFICATION_TOKEN") or not sent:
        # Expose token only in testing/explicit local offline dev mode when SMTP is unused/unreachable
        resp["dev_verification_token"] = raw_token
    return jsonify(resp), 201


@auth_bp.post("/verify-email")
@limiter.limit("15 per minute")
def verify_email():
    body = request.get_json(silent=True) or {}
    raw_token = (body.get("token") or "").strip()
    if not raw_token:
        return jsonify({"error": "Verification token is required."}), 400

    row = (
        db.session.query(EmailVerificationToken)
        .filter_by(token_hash=hash_token(raw_token))
        .first()
    )
    if not row or row.used_at is not None:
        return jsonify({"error": "Verification token is invalid or already used."}), 400

    expires = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=UTC)
    if expires < datetime.now(UTC):
        return jsonify({"error": "Verification token has expired."}), 400

    user = db.session.get(User, row.user_id)
    if not user:
        return jsonify({"error": "User not found."}), 404

    now = datetime.now(UTC)
    row.used_at = now
    user.email_verified_at = now
    db.session.commit()
    return jsonify({"verified": True, "email": user.email})


@auth_bp.post("/login")
@limiter.limit("12 per minute")
def login():
    try:
        payload = LoginInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    user = db.session.query(User).filter_by(email=payload.email).first()
    if not user or not verify_password(user.password_hash, payload.password):
        return jsonify({"error": "Invalid email or password."}), 401

    session.clear()
    session["user_id"] = user.id
    session["role"] = effective_role(user)
    csrf_token = generate_csrf_token()
    tenant = resolve_tenant_context(user)
    return jsonify(
        {
            "user": _serialize_user(user),
            "has_business": tenant is not None,
            "business_id": tenant.business_id if tenant else None,
            "csrf_token": csrf_token,
            "role_token": generate_role_token(user),
        }
    )


@auth_bp.post("/demo-login")
@limiter.limit("20 per minute")
def demo_login():
    body = request.get_json(silent=True) or {}
    requested_role = str(body.get("role") or "SELLER").strip().upper()
    role_email_map = {
        "SELLER": ("seller@demo", "demo@marketmate.local"),
        "BROKER": ("broker@demo",),
        "AREA_EXPERT": ("expert@demo",),
        "ADMIN": ("admin@demo", "admin@marketmate.local"),
    }
    candidates = role_email_map.get(requested_role, ("seller@demo", "demo@marketmate.local"))
    user = None
    for candidate_email in candidates:
        user = db.session.query(User).filter_by(email=candidate_email).first()
        if user:
            break
    if not user:
        return jsonify({"error": f"Demo account for role {requested_role} is not seeded."}), 404
    session.clear()
    session["user_id"] = user.id
    session["role"] = effective_role(user)
    csrf_token = generate_csrf_token()
    tenant = resolve_tenant_context(user)
    return jsonify(
        {
            "user": _serialize_user(user),
            "has_business": tenant is not None,
            "business_id": tenant.business_id if tenant else None,
            "csrf_token": csrf_token,
            "role_token": generate_role_token(user),
            "is_sample_demo": True,
        }
    )


@auth_bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"logged_out": True})


@auth_bp.post("/request-password-reset")
@limiter.limit("8 per minute")
def request_password_reset():
    try:
        payload = PasswordResetRequestInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    user = db.session.query(User).filter_by(email=payload.email).first()
    resp: dict[str, object] = {
        "requested": True,
        "message": "If an account exists for that email, a reset instruction has been generated.",
    }
    if not user:
        return jsonify(resp)

    raw_token = secrets.token_urlsafe(24)
    db.session.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(UTC) + timedelta(hours=1),
        )
    )
    db.session.commit()
    reset_url = f"{current_app.config['FRONTEND_ORIGIN']}/reset-password?token={raw_token}"
    sent = send_verification_email(user.email, reset_url, raw_token)
    if current_app.config.get("TESTING") or current_app.config.get("EXPOSE_DEV_VERIFICATION_TOKEN") or not sent:
        resp["dev_reset_token"] = raw_token
    return jsonify(resp)


@auth_bp.post("/reset-password")
@limiter.limit("10 per minute")
def reset_password():
    try:
        payload = PasswordResetConfirmInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    row = (
        db.session.query(PasswordResetToken)
        .filter_by(token_hash=hash_token(payload.token))
        .first()
    )
    if not row or row.used_at is not None:
        return jsonify({"error": "Reset token is invalid or already used."}), 400

    expires = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=UTC)
    if expires < datetime.now(UTC):
        return jsonify({"error": "Reset token has expired."}), 400

    user = db.session.get(User, row.user_id)
    if not user:
        return jsonify({"error": "User not found."}), 404

    row.used_at = datetime.now(UTC)
    user.password_hash = hash_password(payload.new_password)
    db.session.commit()
    session.clear()
    return jsonify({"reset": True})


@auth_bp.post("/change-password")
@require_auth
def change_password():
    try:
        payload = ChangePasswordInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    user: User = g.current_user
    if not verify_password(user.password_hash, payload.current_password):
        return jsonify({"error": "Current password is incorrect."}), 401

    user.password_hash = hash_password(payload.new_password)
    db.session.commit()
    return jsonify({"changed": True})


@auth_bp.get("/me")
@require_auth
def me():
    user: User = g.current_user
    tenant = g.tenant
    biz = db.session.get(Business, tenant.business_id) if tenant else None
    return jsonify(
        {
            "user": _serialize_user(user),
            "has_business": biz is not None,
            "business_id": biz.id if biz else None,
            "csrf_token": generate_csrf_token(),
            "role_token": generate_role_token(user),
        }
    )
