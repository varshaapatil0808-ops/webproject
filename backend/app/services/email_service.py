import smtplib
from email.message import EmailMessage

from flask import current_app


def send_verification_email(to_email: str, verify_url: str, raw_token: str) -> bool:
    """Send verification email via free local SMTP (Mailpit) or console fallback."""
    provider = current_app.config.get("EMAIL_PROVIDER", "console").lower()
    if provider != "smtp":
        current_app.logger.info("Verification link generated for user account (dev console mode).")
        return True

    msg = EmailMessage()
    msg["Subject"] = "Verify your MarketMate AI email"
    msg["From"] = current_app.config.get("EMAIL_FROM", "MarketMate AI <no-reply@marketmate.local>")
    msg["To"] = to_email
    msg.set_content(
        "Welcome to MarketMate AI.\n\n"
        f"Verify your email by opening this link:\n{verify_url}\n\n"
        f"Or enter token: {raw_token}\n"
    )
    try:
        host = current_app.config.get("SMTP_HOST", "localhost")
        port = int(current_app.config.get("SMTP_PORT", 1025))
        with smtplib.SMTP(host, port, timeout=5) as server:
            server.send_message(msg)
        return True
    except (OSError, smtplib.SMTPException):
        current_app.logger.warning("Local SMTP unreachable; continuing with verification token available in dev mode.")
        return False
