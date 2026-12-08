from pathlib import Path

import pytest

from app import create_app
from app.extensions import db


@pytest.fixture()
def app(tmp_path: Path):
    db_file = tmp_path / "test_marketmate.db"
    upload_dir = tmp_path / "uploads"
    flask_app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
            "UPLOAD_DIR": str(upload_dir),
            "RATELIMIT_ENABLED": False,
            "EMAIL_PROVIDER": "console",
            "AI_PROVIDER": "local",
            "WTF_CSRF_ENABLED": False,
            "CSRF_ENABLED": True,
        }
    )
    yield flask_app
    with flask_app.app_context():
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def register_and_setup(client, email: str, shop_name: str):
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!"},
    )
    assert reg.status_code == 201
    data = reg.get_json()
    csrf = data["csrf_token"]
    token = data.get("dev_verification_token")
    if token:
        v = client.post("/api/v1/auth/verify-email", json={"token": token})
        assert v.status_code == 200
    biz = client.post(
        "/api/v1/business",
        headers={"X-CSRF-Token": csrf},
        json={
            "name": shop_name,
            "business_type": "Bakery",
            "location": "Pune",
            "target_audience": "Local families",
            "brand_tone": "Warm & friendly",
            "monthly_budget_inr": 1000,
        },
    )
    assert biz.status_code == 201
    return csrf, biz.get_json()["business"]["id"]
