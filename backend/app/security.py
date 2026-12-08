import hashlib
import secrets
from collections.abc import Callable
from dataclasses import dataclass
from functools import wraps
from typing import Any

from flask import current_app, g, jsonify, request, session
from itsdangerous import BadSignature, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db
from app.models import BrokerSeller, Business, BusinessMember, User

VALID_ROLES = ("SELLER", "BROKER", "AREA_EXPERT", "ADMIN")


@dataclass(frozen=True)
class TenantContext:
    user_id: int
    business_id: int
    role: str
    is_platform_admin: bool


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="scrypt")


def verify_password(password_hash: str, password: str) -> bool:
    return check_password_hash(password_hash, password)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_role_token(user: User) -> str:
    serializer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="mm-role-token")
    return serializer.dumps({"uid": user.id, "role": user.role})


def generate_csrf_token() -> str:
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    serializer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="mm-csrf")
    return serializer.dumps(session["csrf_token"])


def validate_csrf_token(token: str | None) -> bool:
    if not current_app.config.get("CSRF_ENABLED", True):
        return True
    expected = session.get("csrf_token")
    if not expected or not token:
        return False
    serializer = URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="mm-csrf")
    try:
        raw = serializer.loads(token, max_age=60 * 60 * 12)
        return secrets.compare_digest(str(raw), str(expected))
    except BadSignature:
        return False


def enforce_csrf():
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return None
    if request.path in (
        "/api/v1/auth/login",
        "/api/v1/auth/register",
        "/api/v1/auth/verify-email",
        "/api/v1/auth/demo-login",
        "/api/v1/auth/request-password-reset",
        "/api/v1/auth/reset-password",
    ):
        return None
    token = request.headers.get("X-CSRF-Token")
    if not validate_csrf_token(token):
        return jsonify({"error": "Invalid or missing CSRF token"}), 403
    return None


def get_current_user() -> User | None:
    user_id = session.get("user_id")
    if not user_id:
        return None
    return db.session.get(User, user_id)


def effective_role(user: User) -> str:
    if user.is_platform_admin or user.role == "ADMIN":
        return "ADMIN"
    return user.role if user.role in VALID_ROLES else "SELLER"


def resolve_tenant_context(user: User) -> TenantContext | None:
    role = effective_role(user)
    active_biz_id = session.get("active_business_id")

    if role == "BROKER":
        links = (
            db.session.query(BrokerSeller)
            .filter_by(broker_user_id=user.id, status="active")
            .order_by(BrokerSeller.id.asc())
            .all()
        )
        linked_ids = [lnk.business_id for lnk in links]
        if not linked_ids:
            return None
        chosen = active_biz_id if active_biz_id in linked_ids else linked_ids[0]
        session["active_business_id"] = chosen
        return TenantContext(
            user_id=user.id,
            business_id=chosen,
            role="BROKER",
            is_platform_admin=user.is_platform_admin,
        )

    if role in ("AREA_EXPERT", "ADMIN"):
        if active_biz_id:
            biz = db.session.get(Business, active_biz_id)
            if biz:
                return TenantContext(
                    user_id=user.id,
                    business_id=biz.id,
                    role=role,
                    is_platform_admin=user.is_platform_admin,
                )
        first_biz = db.session.query(Business).order_by(Business.id.asc()).first()
        if first_biz:
            return TenantContext(
                user_id=user.id,
                business_id=first_biz.id,
                role=role,
                is_platform_admin=user.is_platform_admin,
            )
        return None

    membership = (
        db.session.query(BusinessMember)
        .filter_by(user_id=user.id, status="active")
        .order_by(BusinessMember.id.asc())
        .first()
    )
    if membership:
        return TenantContext(
            user_id=user.id,
            business_id=membership.business_id,
            role="SELLER",
            is_platform_admin=user.is_platform_admin,
        )
    biz = db.session.query(Business).filter_by(owner_user_id=user.id).first()
    if biz:
        return TenantContext(
            user_id=user.id,
            business_id=biz.id,
            role="SELLER",
            is_platform_admin=user.is_platform_admin,
        )
    return None


def require_auth(fn: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required"}), 401
        g.current_user = user
        g.role = effective_role(user)
        session["role"] = g.role
        g.tenant = resolve_tenant_context(user)
        return fn(*args, **kwargs)

    return wrapper


def require_roles(*allowed_roles: str):
    def decorator(fn: Callable[..., Any]) -> Callable[..., Any]:
        @wraps(fn)
        @require_auth
        def wrapper(*args: Any, **kwargs: Any):
            if g.role not in allowed_roles:
                return jsonify({"error": f"Access denied for role {g.role}."}), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def require_business(fn: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(fn)
    @require_auth
    def wrapper(*args: Any, **kwargs: Any):
        if not getattr(g, "tenant", None):
            if g.role == "BROKER":
                return jsonify({"error": "No linked seller shops assigned to this broker yet."}), 403
            return jsonify({"error": "Please complete Five-Minute Shop Setup first."}), 400
        return fn(*args, **kwargs)

    return wrapper


def require_business_roles(*allowed_roles: str):
    def decorator(fn: Callable[..., Any]) -> Callable[..., Any]:
        @wraps(fn)
        @require_business
        def wrapper(*args: Any, **kwargs: Any):
            if g.role not in allowed_roles:
                return jsonify({"error": f"Access denied for role {g.role}."}), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def require_admin(fn: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(fn)
    @require_auth
    def wrapper(*args: Any, **kwargs: Any):
        if not (g.current_user.is_platform_admin or g.role == "ADMIN"):
            return jsonify({"error": "Admin access required"}), 403
        return fn(*args, **kwargs)

    return wrapper


def scoped_query(model: type[Any], business_id: int):
    """Always scope tenant-owned queries to the signed-in/active business_id."""
    return db.session.query(model).filter(model.business_id == business_id)


def get_scoped_or_404(model: type[Any], record_id: int, business_id: int):
    record = db.session.query(model).filter(model.id == record_id, model.business_id == business_id).first()
    return record


def sanitize_csv_cell(value: Any) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


def detect_image_extension(header: bytes) -> str | None:
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if header.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if header.startswith(b"RIFF") and b"WEBP" in header[:16]:
        return ".webp"
    return None


def apply_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "img-src 'self' data: blob:; "
        "style-src 'self' 'unsafe-inline'; "
        "script-src 'self'; "
        "connect-src 'self';"
    )
    return response
