import os
import secrets
from pathlib import Path
from typing import ClassVar


def _resolve_secret_key(base_dir: Path) -> str:
    env_key = os.environ.get("SECRET_KEY", "").strip()
    if env_key:
        return env_key
    secret_file = base_dir / ".local_secret"
    if secret_file.exists():
        stored = secret_file.read_text(encoding="utf-8").strip()
        if stored:
            return stored
    generated = secrets.token_urlsafe(48)
    try:
        secret_file.write_text(generated, encoding="utf-8")
    except OSError:
        pass
    return generated


def normalize_database_url(raw_url: str | None, base_dir: Path) -> str:
    url = (raw_url or "").strip()
    if not url:
        if os.environ.get("VERCEL"):
            return "sqlite:////tmp/marketmate_vercel.db"
        return f"sqlite:///{(base_dir / 'marketmate_local.db').as_posix()}"
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def _default_upload_dir(base_dir: Path) -> str:
    if os.environ.get("UPLOAD_DIR"):
        return os.environ["UPLOAD_DIR"]
    if os.environ.get("VERCEL"):
        return "/tmp/marketmate_uploads"
    return str(base_dir / "uploads")


class Config:
    BASE_DIR = Path(__file__).resolve().parent.parent
    SECRET_KEY = _resolve_secret_key(BASE_DIR)
    SQLALCHEMY_DATABASE_URI = normalize_database_url(os.environ.get("DATABASE_URL"), BASE_DIR)
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS: ClassVar[dict[str, object]] = {
        "pool_pre_ping": True,
        "pool_recycle": 300,
    }

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = (
        os.environ.get(
            "SESSION_COOKIE_SECURE",
            "true" if os.environ.get("VERCEL_ENV") in ("production", "preview") else "false",
        ).lower()
        == "true"
    )

    # Free / open-source defaults: local deterministic/template AI + Mailpit SMTP
    AI_PROVIDER = os.environ.get("AI_PROVIDER", "local")  # local | ollama | gemini
    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
    GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
    OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")
    OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2")
    AI_TIMEOUT_SECONDS = float(os.environ.get("AI_TIMEOUT_SECONDS", "15"))

    EMAIL_PROVIDER = os.environ.get("EMAIL_PROVIDER", "smtp")  # smtp | console
    SMTP_HOST = os.environ.get("SMTP_HOST", "localhost")
    SMTP_PORT = int(os.environ.get("SMTP_PORT", "1025"))
    EMAIL_FROM = os.environ.get("EMAIL_FROM", "MarketMate AI <no-reply@marketmate.local>")
    EXPOSE_DEV_VERIFICATION_TOKEN = (
        os.environ.get("EXPOSE_DEV_VERIFICATION_TOKEN", "false").lower() == "true"
    )

    UPLOAD_DIR = Path(_default_upload_dir(BASE_DIR))
    SERVE_FRONTEND_DIST = os.environ.get("SERVE_FRONTEND_DIST", "false").lower() == "true"
    FRONTEND_DIST_DIR = Path(
        os.environ.get("FRONTEND_DIST_DIR", str(BASE_DIR.parent / "frontend" / "dist"))
    )
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024  # 5 MB request cap
    MAX_UPLOAD_IMAGE_BYTES = 2 * 1024 * 1024
    MAX_UPLOAD_CSV_BYTES = 2 * 1024 * 1024

    RATELIMIT_STORAGE_URI = os.environ.get("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_ENABLED = os.environ.get("RATELIMIT_ENABLED", "true").lower() == "true"

    FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:5173")
    TESTING = False
    CSRF_ENABLED = True
