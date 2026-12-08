import sqlite3
from pathlib import Path

from alembic import command
from alembic.config import Config as AlembicConfig

from app.extensions import db
from app.models import BrokerSeller, Business, BusinessMember, Plan, Product, User
from app.security import hash_password


def _make_user(email: str, role: str, is_admin: bool = False, assigned_area: str = "", verified: bool = False) -> User:
    u = User(
        email=email,
        password_hash=hash_password("Pass12345!"),
        role=role,
        is_platform_admin=is_admin,
        assigned_area=assigned_area,
        is_verified_expert=verified,
    )
    db.session.add(u)
    db.session.flush()
    return u


def _login(client, email: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": "Pass12345!"})
    assert res.status_code == 200
    return res.get_json()["csrf_token"]


def test_alembic_migrations_0001_to_0003_and_backfill(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "alembic_check.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file.as_posix()}")

    backend_dir = Path(__file__).resolve().parents[1]
    cfg = AlembicConfig(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))

    command.upgrade(cfg, "0001_initial_schema")

    # Simulate legacy pre-RBAC users table (without role/assigned_area/is_verified_expert) before 0002_roles
    with sqlite3.connect(db_file) as conn:
        conn.execute("PRAGMA foreign_keys=OFF")
        conn.execute("DROP TABLE users")
        conn.execute(
            """
            CREATE TABLE users (
                id INTEGER PRIMARY KEY,
                email VARCHAR(255) NOT NULL UNIQUE,
                password_hash VARCHAR(255) NOT NULL,
                email_verified_at DATETIME,
                is_platform_admin BOOLEAN NOT NULL,
                created_at DATETIME NOT NULL,
                updated_at DATETIME NOT NULL
            )
            """
        )
        conn.execute(
            "INSERT INTO users (email, password_hash, is_platform_admin, created_at, updated_at) "
            "VALUES ('legacy@shop.local', 'hash', 0, '2026-01-01', '2026-01-01')"
        )
        conn.execute(
            "INSERT INTO users (email, password_hash, is_platform_admin, created_at, updated_at) "
            "VALUES ('legacy_admin@shop.local', 'hash', 1, '2026-01-01', '2026-01-01')"
        )
        conn.commit()

    command.upgrade(cfg, "head")

    with sqlite3.connect(db_file) as conn:
        rows = dict(conn.execute("SELECT email, role FROM users").fetchall())
        assert rows["legacy@shop.local"] == "SELLER"
        assert rows["legacy_admin@shop.local"] == "ADMIN"
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
        assert {"broker_sellers", "broker_leads", "area_insights", "rag_embeddings", "rag_cache"} <= tables


def test_broker_multi_shop_switching_content_drafting_and_write_blocks(app):
    with app.app_context():
        plan = db.session.query(Plan).first()
        s1 = _make_user("s1@test.local", "SELLER")
        s2 = _make_user("s2@test.local", "SELLER")
        s3 = _make_user("s3@test.local", "SELLER")
        broker = _make_user("broker@test.local", "BROKER")

        b1 = Business(
            owner_user_id=s1.id,
            plan_id=plan.id,
            name="Shop One",
            business_type="Cafe",
            location="Pune",
            target_audience="Local regulars",
        )
        b2 = Business(
            owner_user_id=s2.id,
            plan_id=plan.id,
            name="Shop Two",
            business_type="Bakery",
            location="Mumbai",
            target_audience="Local families",
        )
        b3 = Business(
            owner_user_id=s3.id,
            plan_id=plan.id,
            name="Unlinked Shop",
            business_type="Salon",
            location="Delhi",
            target_audience="Walk-ins",
        )
        db.session.add_all([b1, b2, b3])
        db.session.flush()
        for owner, biz in ((s1, b1), (s2, b2), (s3, b3)):
            db.session.add(BusinessMember(business_id=biz.id, user_id=owner.id, role="owner", status="active"))

        db.session.add_all(
            [
                Product(business_id=b1.id, name="Masala Tea", price=40),
                Product(business_id=b2.id, name="Fruit Cake", price=350),
                BrokerSeller(broker_user_id=broker.id, business_id=b1.id, status="active"),
                BrokerSeller(broker_user_id=broker.id, business_id=b2.id, status="active"),
            ]
        )
        db.session.commit()
        b1_id, b2_id, b3_id = b1.id, b2.id, b3.id

    client = app.test_client()
    csrf = _login(client, "broker@test.local")

    shops = client.get("/api/v1/broker/shops")
    assert shops.status_code == 200
    assert {s["id"] for s in shops.get_json()["shops"]} == {b1_id, b2_id}

    bad_switch = client.post(
        "/api/v1/broker/active-shop",
        headers={"X-CSRF-Token": csrf},
        json={"business_id": b3_id},
    )
    assert bad_switch.status_code == 403

    ok_switch = client.post(
        "/api/v1/broker/active-shop",
        headers={"X-CSRF-Token": csrf},
        json={"business_id": b2_id},
    )
    assert ok_switch.status_code == 200
    prods = client.get("/api/v1/products").get_json()["products"]
    assert [p["name"] for p in prods] == ["Fruit Cake"]

    draft = client.post(
        "/api/v1/content/generate",
        headers={"X-CSRF-Token": csrf},
        json={"content_type": "caption"},
    )
    assert draft.status_code == 201
    draft_id = draft.get_json()["item"]["id"]
    assert client.post(f"/api/v1/content/{draft_id}/approve", headers={"X-CSRF-Token": csrf}).status_code == 200

    assert client.post("/api/v1/products", headers={"X-CSRF-Token": csrf}, json={"name": "Hack", "price": 10}).status_code == 403
    assert client.post("/api/v1/offers", headers={"X-CSRF-Token": csrf}, json={"title": "Off"}).status_code == 403
    assert (
        client.post(
            "/api/v1/insights",
            headers={"X-CSRF-Token": csrf},
            json={"area_name": "Pune", "category": "demand_trend", "title": "T", "summary": "S"},
        ).status_code
        == 403
    )

    lead_res = client.post(
        "/api/v1/broker/leads",
        headers={"X-CSRF-Token": csrf},
        json={"business_id": b1_id, "lead_name": "Nisha", "contact": "9820012345", "interest_note": "Party box"},
    )
    assert lead_res.status_code == 201
    assert lead_res.get_json()["lead"]["contact_masked"] == "98****45"


def test_area_expert_insights_and_readonly_shop_permissions(app):
    with app.app_context():
        plan = db.session.query(Plan).first()
        seller = _make_user("seller_ex@test.local", "SELLER")
        _make_user("expert@test.local", "AREA_EXPERT", assigned_area="Pune", verified=True)
        biz = Business(
            owner_user_id=seller.id,
            plan_id=plan.id,
            name="Pune Sweet Shop",
            business_type="Sweets",
            location="Pune",
            target_audience="Festival families",
        )
        db.session.add(biz)
        db.session.flush()
        db.session.add(BusinessMember(business_id=biz.id, user_id=seller.id, role="owner", status="active"))
        db.session.add(Product(business_id=biz.id, name="Kesar Peda", price=300))
        db.session.commit()

    client = app.test_client()
    csrf = _login(client, "expert@test.local")

    browse = client.get("/api/v1/shops/browse")
    assert browse.status_code == 200
    assert len(browse.get_json()["shops"]) >= 1
    assert client.get("/api/v1/products").status_code == 200

    assert client.post("/api/v1/products", headers={"X-CSRF-Token": csrf}, json={"name": "X", "price": 50}).status_code == 403
    assert client.post("/api/v1/content/generate", headers={"X-CSRF-Token": csrf}, json={"content_type": "caption"}).status_code == 403
    assert client.get("/api/v1/broker/leads").status_code == 403

    bad_ins = client.post(
        "/api/v1/insights",
        headers={"X-CSRF-Token": csrf},
        json={"area_name": "Chennai", "category": "demand_trend", "title": "Wrong city", "summary": "Blocked"},
    )
    assert bad_ins.status_code == 403

    good_ins = client.post(
        "/api/v1/insights",
        headers={"X-CSRF-Token": csrf},
        json={"area_name": "Pune", "category": "festival_season", "title": "Diwali Box Spike", "summary": "Pre-orders up."},
    )
    assert good_ins.status_code == 201
    ins_json = good_ins.get_json()["insight"]
    assert ins_json["author_verified"] is True

    assert client.delete("/api/v1/account", headers={"X-CSRF-Token": csrf}).status_code == 200
