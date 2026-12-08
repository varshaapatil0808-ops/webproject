from app.extensions import db
from app.models import AreaInsight, BrokerLead, BrokerSeller, Business, RagEmbedding, User
from app.seed import run_seed


def test_idempotent_seed_all_roles_and_demo_login(app, monkeypatch):
    monkeypatch.setenv("DEMO_PASSWORD", "SecretSeedPass99!")
    with app.app_context():
        first = run_seed()
        second = run_seed()
        assert first["indexed_vectors"] > 0
        assert second["indexed_vectors"] == first["indexed_vectors"]

        emails = {u.email: u for u in db.session.query(User).all()}
        for expected_email, expected_role in (
            ("seller@demo", "SELLER"),
            ("broker@demo", "BROKER"),
            ("expert@demo", "AREA_EXPERT"),
            ("admin@demo", "ADMIN"),
        ):
            assert expected_email in emails
            assert emails[expected_email].role == expected_role

        assert db.session.query(Business).count() >= 2
        assert db.session.query(BrokerSeller).count() >= 2
        assert db.session.query(BrokerLead).count() >= 2
        assert db.session.query(AreaInsight).count() >= 2
        assert db.session.query(RagEmbedding).count() == first["indexed_vectors"]

    client = app.test_client()
    # Password login works with seeded DEMO_PASSWORD
    for email in ("seller@demo", "broker@demo", "expert@demo", "admin@demo"):
        res = client.post("/api/v1/auth/login", json={"email": email, "password": "SecretSeedPass99!"})
        assert res.status_code == 200
        assert res.get_json()["user"]["email"] == email

    # One-click demo-login works for all 4 roles
    for role, expected_email in (
        ("SELLER", "seller@demo"),
        ("BROKER", "broker@demo"),
        ("AREA_EXPERT", "expert@demo"),
        ("ADMIN", "admin@demo"),
    ):
        demo_res = client.post("/api/v1/auth/demo-login", json={"role": role})
        assert demo_res.status_code == 200
        assert demo_res.get_json()["user"]["email"] == expected_email
        assert demo_res.get_json()["user"]["role"] == role


def test_rag_recommendations_and_empty_fallback(app, client, monkeypatch):
    monkeypatch.setenv("DEMO_PASSWORD", "DemoPass123!")
    with app.app_context():
        run_seed()

    login_res = client.post("/api/v1/auth/demo-login", json={"role": "SELLER"})
    assert login_res.status_code == 200

    rec_res = client.get("/api/rag/recommendations?surface=offers&role=SELLER&plain=1")
    assert rec_res.status_code == 200
    payload = rec_res.get_json()
    assert payload["surface"] == "offers"
    assert len(payload["items"]) >= 2
    assert "blurb" in payload["items"][0]

    # Clear rag_embeddings and ensure fallback to recent/popular items works cleanly
    with app.app_context():
        db.session.query(RagEmbedding).delete()
        db.session.commit()

    fallback_res = client.get("/api/rag/recommendations?surface=content&role=SELLER&plain=0")
    assert fallback_res.status_code == 200
    assert len(fallback_res.get_json()["items"]) >= 1
