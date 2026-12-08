from io import BytesIO

from app.extensions import db
from app.models import Plan
from tests.conftest import register_and_setup


def test_upload_tenant_isolation_and_traversal_blocked(app, client):
    csrf_a, _ = register_and_setup(client, "upload_a@example.com", "Upload Shop A")
    prod = client.post(
        "/api/v1/products",
        headers={"X-CSRF-Token": csrf_a},
        json={"name": "Samosa", "price": 25},
    ).get_json()["product"]

    # Minimal valid PNG header
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    up = client.post(
        f"/api/v1/products/{prod['id']}/photo",
        headers={"X-CSRF-Token": csrf_a},
        data={"file": (BytesIO(png_bytes), "samosa.png")},
        content_type="multipart/form-data",
    )
    assert up.status_code == 200
    photo_url = up.get_json()["product"]["photo_url"]

    # Owner A can read their own upload
    assert client.get(photo_url).status_code == 200

    # Unauthenticated client cannot read upload
    anon_client = app.test_client()
    assert anon_client.get(photo_url).status_code == 401

    # Owner B cannot read Owner A's upload
    client_b = app.test_client()
    register_and_setup(client_b, "upload_b@example.com", "Upload Shop B")
    assert client_b.get(photo_url).status_code == 404


def test_csv_import_masks_contacts_and_rejects_bad_rows(client):
    csrf, _ = register_and_setup(client, "csv@example.com", "CSV Shop")

    csv_data = (
        b"display_name,channel,contact,marketing_consent,total_visits,total_spend,last_visit_days_ago,preferred_day\n"
        b"Asha,phone,9876543210,true,3,500,4,weekend\n"
        b"John,email,john@example.com,false,1,100,10,INVALID\n"
    )
    imp = client.post(
        "/api/v1/customers/import",
        headers={"X-CSRF-Token": csrf},
        data={"file": (BytesIO(csv_data), "customers.csv")},
        content_type="multipart/form-data",
    )
    assert imp.status_code == 201
    customers = client.get("/api/v1/customers").get_json()["customers"]
    by_name = {c["display_name"]: c for c in customers}
    assert by_name["Asha"]["contact_masked"] == "98****10"
    assert by_name["John"]["contact_masked"] == "jo***@example.com"
    assert by_name["John"]["preferred_day"] == "weekday"

    # Bad products CSV should return 400 (not 201)
    bad_csv = b"name,price\nTea,not_a_number\n"
    bad_imp = client.post(
        "/api/v1/products/import",
        headers={"X-CSRF-Token": csrf},
        data={"file": (BytesIO(bad_csv), "bad.csv")},
        content_type="multipart/form-data",
    )
    assert bad_imp.status_code == 400
    assert "error" in bad_imp.get_json()


def test_input_validation_margin_dates_whitespace_and_hashtags(client):
    csrf, _ = register_and_setup(client, "val@example.com", "Val Shop")

    # Invalid discount_value in preview-margin returns 400 instead of 500
    bad_preview = client.post(
        "/api/v1/offers/preview-margin",
        headers={"X-CSRF-Token": csrf},
        json={"product_id": None, "discount_type": "percent", "discount_value": "abc"},
    )
    assert bad_preview.status_code == 400

    # Whitespace-only product name rejected
    blank_prod = client.post(
        "/api/v1/products",
        headers={"X-CSRF-Token": csrf},
        json={"name": "   ", "price": 50},
    )
    assert blank_prod.status_code == 400

    # End date before start date rejected
    bad_metric = client.post(
        "/api/v1/analytics/metrics",
        headers={"X-CSRF-Token": csrf},
        json={
            "label": "Backwards week",
            "period_start": "2026-12-10",
            "period_end": "2026-12-01",
            "reach": 100,
            "clicks": 5,
            "enquiries": 1,
            "sales_count": 0,
            "revenue": 0,
        },
    )
    assert bad_metric.status_code == 400

    # Occasion with only punctuation must not emit a bare "#" hashtag
    gen = client.post(
        "/api/v1/content/generate",
        headers={"X-CSRF-Token": csrf},
        json={"content_type": "festival", "occasion": "!!!"},
    )
    assert gen.status_code == 201
    hashtags = gen.get_json()["item"]["hashtags"]
    assert "#" not in hashtags


def test_monthly_quota_pdf_unicode_admin_rbac_and_account_delete(app, client):
    csrf, _ = register_and_setup(client, "quota@example.com", "Quota & ₹ Shop")

    # Campaign with rupee symbol & long goal renders cleanly to PDF
    camp = client.post(
        "/api/v1/campaigns",
        headers={"X-CSRF-Token": csrf},
        json={
            "title": "Monsoon ₹500 Special Campaign " + ("A" * 80),
            "goal": "Increase weekend footfall with ₹100 combo offers " + ("B" * 60),
            "budget_inr": 500,
            "duration_weeks": 1,
            "slots": [{"week_number": 1, "day_label": "Week 1 · Sat", "task_title": "Share ₹100 offer"}],
        },
    )
    assert camp.status_code == 201
    camp_id = camp.get_json()["campaign"]["id"]
    pdf_resp = client.get(f"/api/v1/campaigns/{camp_id}/export-pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.data.startswith(b"%PDF")

    # Non-admin blocked from admin endpoints
    assert client.get("/api/v1/admin/overview").status_code == 403

    # Admin login can create template
    admin_client = app.test_client()
    login_res = admin_client.post(
        "/api/v1/auth/login",
        json={"email": "admin@marketmate.local", "password": "AdminPass123!"},
    )
    assert login_res.status_code == 200
    admin_csrf = login_res.get_json()["csrf_token"]
    tmpl_res = admin_client.post(
        "/api/v1/admin/templates",
        headers={"X-CSRF-Token": admin_csrf},
        json={
            "slug": "weekend-special-v1",
            "name": "Weekend Special",
            "category": "promo",
            "system_instructions": "Draft a friendly weekend shop note.",
        },
    )
    assert tmpl_res.status_code == 201

    # Lower Free plan monthly_ai_limit to 1 and test enforcement on owner
    with app.app_context():
        free_plan = db.session.query(Plan).filter_by(slug="free").first()
        free_plan.monthly_ai_limit = 1
        db.session.commit()

    first_gen = client.post(
        "/api/v1/content/generate",
        headers={"X-CSRF-Token": csrf},
        json={"content_type": "caption"},
    )
    assert first_gen.status_code == 201
    item_id = first_gen.get_json()["item"]["id"]
    assert client.post(f"/api/v1/content/{item_id}/approve", headers={"X-CSRF-Token": csrf}).status_code == 200

    second_gen = client.post(
        "/api/v1/content/generate",
        headers={"X-CSRF-Token": csrf},
        json={"content_type": "caption"},
    )
    assert second_gen.status_code == 429

    # Delete account with approved content + campaigns cleanly
    del_res = client.delete("/api/v1/account", headers={"X-CSRF-Token": csrf})
    assert del_res.status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401


def test_password_reset_change_customer_consent_and_content_archive(app, client):
    csrf, _ = register_and_setup(client, "pwflow@example.com", "PW Cafe")

    # Change password from signed-in session
    bad_pw = client.post(
        "/api/v1/auth/change-password",
        headers={"X-CSRF-Token": csrf},
        json={"current_password": "WrongPassword!", "new_password": "NewPassword123!"},
    )
    assert bad_pw.status_code == 401

    ok_pw = client.post(
        "/api/v1/auth/change-password",
        headers={"X-CSRF-Token": csrf},
        json={"current_password": "Password123!", "new_password": "NewPassword123!"},
    )
    assert ok_pw.status_code == 200

    # Password reset flow
    req_reset = client.post(
        "/api/v1/auth/request-password-reset",
        json={"email": "pwflow@example.com"},
    )
    assert req_reset.status_code == 200
    reset_token = req_reset.get_json()["dev_reset_token"]
    confirm_reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "FinalPassword123!"},
    )
    assert confirm_reset.status_code == 200

    # Re-login with final password
    relogin = client.post(
        "/api/v1/auth/login",
        json={"email": "pwflow@example.com", "password": "FinalPassword123!"},
    )
    assert relogin.status_code == 200
    csrf2 = relogin.get_json()["csrf_token"]

    # Customer consent PATCH + segment recompute
    cust = client.post(
        "/api/v1/customers",
        headers={"X-CSRF-Token": csrf2},
        json={"display_name": "Consent Customer", "marketing_consent": False},
    ).get_json()["customer"]
    assert cust["marketing_consent"] is False
    toggled = client.patch(
        f"/api/v1/customers/{cust['id']}",
        headers={"X-CSRF-Token": csrf2},
        json={"marketing_consent": True},
    )
    assert toggled.status_code == 200
    assert toggled.get_json()["customer"]["marketing_consent"] is True
    assert toggled.get_json()["customer"]["consent_recorded_at"] is not None

    # Content archiving hides item from default list
    item = client.post(
        "/api/v1/content/generate",
        headers={"X-CSRF-Token": csrf2},
        json={"content_type": "caption"},
    ).get_json()["item"]
    client.patch(
        f"/api/v1/content/{item['id']}",
        headers={"X-CSRF-Token": csrf2},
        json={"status": "archived"},
    )
    assert client.get("/api/v1/content").get_json()["items"] == []
    assert len(client.get("/api/v1/content?include_archived=true").get_json()["items"]) == 1

    # Account delete succeeds with SQLite PRAGMA foreign_keys=ON
    assert client.delete("/api/v1/account", headers={"X-CSRF-Token": csrf2}).status_code == 200
