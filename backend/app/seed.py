"""Idempotent seed entrypoint for MarketMate AI.

Usage:
    DEMO_PASSWORD=... python -m app.seed
"""

from __future__ import annotations

import os
from datetime import UTC, date, datetime, timedelta

from app import create_app
from app.extensions import db
from app.models import (
    AreaInsight,
    BrokerLead,
    BrokerSeller,
    Business,
    BusinessMember,
    Campaign,
    CampaignMetric,
    CampaignSlot,
    ContentItem,
    Customer,
    Offer,
    Plan,
    Product,
    User,
)
from app.security import hash_password
from app.services.improvements import evaluate_improvement_suggestions
from app.services.offers import evaluate_profit_guard
from app.services.rag import reindex_all
from app.services.seed_data import ensure_seed_data
from app.services.segmentation import recompute_customer_segments


def _upsert_user(
    email: str,
    password: str,
    role: str,
    is_admin: bool = False,
    assigned_area: str = "",
    is_verified_expert: bool = False,
) -> User:
    user = db.session.query(User).filter_by(email=email).first()
    now = datetime.now(UTC)
    if not user:
        user = User(
            email=email,
            password_hash=hash_password(password),
            role=role,
            assigned_area=assigned_area,
            is_verified_expert=is_verified_expert,
            email_verified_at=now,
            is_platform_admin=is_admin,
        )
        db.session.add(user)
        db.session.flush()
    else:
        user.password_hash = hash_password(password)
        user.role = role
        user.assigned_area = assigned_area
        user.is_verified_expert = is_verified_expert
        user.is_platform_admin = is_admin
        if not user.email_verified_at:
            user.email_verified_at = now
    return user


def run_seed() -> dict[str, int]:
    """Idempotently seed all 4 roles, linked shops, sample analytics, insights, and RAG vectors."""
    ensure_seed_data()

    demo_password = os.environ.get("DEMO_PASSWORD", "DemoPass123!").strip() or "DemoPass123!"

    seller = _upsert_user("seller@demo", demo_password, role="SELLER")
    broker = _upsert_user("broker@demo", demo_password, role="BROKER")
    expert = _upsert_user(
        "expert@demo",
        demo_password,
        role="AREA_EXPERT",
        assigned_area="Pune",
        is_verified_expert=True,
    )
    admin = _upsert_user("admin@demo", demo_password, role="ADMIN", is_admin=True)

    starter_plan = (
        db.session.query(Plan).filter_by(slug="starter").first()
        or db.session.query(Plan).first()
    )
    growth_plan = (
        db.session.query(Plan).filter_by(slug="growth").first()
        or starter_plan
    )

    # Shop 1: owned by seller@demo
    shop1 = db.session.query(Business).filter_by(owner_user_id=seller.id).first()
    if not shop1:
        shop1 = Business(
            owner_user_id=seller.id,
            plan_id=starter_plan.id if starter_plan else None,
            name="Chai & Crumb Café (Sample data)",
            business_type="Café & Bakery",
            location="Indiranagar, Bengaluru",
            target_audience="Students, remote workers, and weekend families",
            brand_tone="Warm & friendly",
            social_handles_json={"instagram": "@chaiandcrumb.demo", "whatsapp": "Shop counter broadcast"},
            monthly_budget_inr=1800,
            tagline="Fresh chai & warm buns every evening.",
            plain_words_enabled=True,
            completeness_score=100,
        )
        db.session.add(shop1)
        db.session.flush()
        db.session.add(BusinessMember(business_id=shop1.id, user_id=seller.id, role="owner", status="active"))

    if db.session.query(Product).filter_by(business_id=shop1.id).count() == 0:
        p1 = Product(
            business_id=shop1.id,
            name="Cardamom Masala Chai & Bun Maska",
            price=120.0,
            cost=52.0,
            description="Freshly brewed spiced chai paired with warm buttered bun.",
            photo_path="/images/chai-bun.svg",
            data_quality_label="sample_data",
        )
        p2 = Product(
            business_id=shop1.id,
            name="Cold Brew Coffee Bottle (250ml)",
            price=180.0,
            cost=85.0,
            description="16-hour slow-steeped house cold brew.",
            photo_path="/images/cold-brew.svg",
            data_quality_label="sample_data",
        )
        p3 = Product(
            business_id=shop1.id,
            name="Almond Tea Cake Slice",
            price=140.0,
            cost=95.0,
            description="Baked every morning in small batches.",
            photo_path="/images/cake-slice.svg",
            data_quality_label="sample_data",
        )
        db.session.add_all([p1, p2, p3])
        db.session.flush()

        db.session.add_all(
            [
                ContentItem(
                    business_id=shop1.id,
                    product_id=p1.id,
                    content_type="caption",
                    tone="Warm & friendly",
                    length="medium",
                    title="Evening chai combo spotlight",
                    body="Rain or shine in Indiranagar, hot Cardamom Masala Chai & Bun Maska (₹120) is piping hot at Chai & Crumb Café.",
                    hashtags_json=["#Indiranagar", "#ChaiTime", "#LocalCafe"],
                    status="approved",
                    is_ai_generated=True,
                    ai_provider="local",
                    approved_by_user_id=seller.id,
                    approved_at=datetime.now(UTC),
                ),
                ContentItem(
                    business_id=shop1.id,
                    product_id=p2.id,
                    content_type="promo",
                    tone="Crisp & modern",
                    length="short",
                    title="Afternoon cold brew pick-me-up",
                    body="Skip the 3 PM slump with a chilled 250ml Cold Brew Bottle (₹180), brewed fresh in-house.",
                    hashtags_json=["#ColdBrew", "#BengaluruCoffee"],
                    status="draft",
                    is_ai_generated=True,
                    ai_provider="local",
                ),
            ]
        )

        camp1 = Campaign(
            business_id=shop1.id,
            product_id=p1.id,
            title="Weekend Evening Chai Spotlight",
            goal="Bring more evening walk-ins Fri-Sun",
            budget_inr=1000,
            duration_weeks=2,
            start_date=date.today() - timedelta(days=21),
            end_date=date.today() - timedelta(days=7),
            reasoning_plain="Focuses ₹1000 on weekend photo updates while midweek posts stay free.",
            status="active",
            data_quality_label="sample_data",
        )
        db.session.add(camp1)
        db.session.flush()
        db.session.add_all(
            [
                CampaignSlot(
                    business_id=shop1.id,
                    campaign_id=camp1.id,
                    week_number=1,
                    day_label="Week 1 · Fri",
                    slot_type="photo_post",
                    task_title="Post daylight photo of chai + bun maska",
                    suggested_caption="Warm chai + fresh bun maska ready from 4 PM.",
                    status="completed",
                ),
                CampaignSlot(
                    business_id=shop1.id,
                    campaign_id=camp1.id,
                    week_number=2,
                    day_label="Week 2 · Sat",
                    slot_type="offer_reminder",
                    task_title="Share weekend combo note on WhatsApp",
                    suggested_caption="Drop by with a friend for 10% off evening chai combos.",
                    status="pending",
                ),
            ]
        )

        now = datetime.now(UTC)
        for name, chan, mask, consent, visits, spend, days_ago, pref, fav in [
            ("Asha R.", "walk_in", "98****12", True, 6, 980, 3, "weekend", p1.id),
            ("Rohan K.", "instagram", "@ro***", True, 4, 720, 5, "weekend", p2.id),
            ("Meera S.", "phone", "97****44", True, 5, 860, 72, "weekday", p1.id),
            ("Kabir T.", "walk_in", "", False, 3, 540, 68, "weekend", p3.id),
            ("Neha P.", "email", "ne***@demo", True, 1, 180, 8, "weekday", p2.id),
            ("Vikram D.", "walk_in", "99****01", True, 7, 1340, 2, "weekend", p1.id),
            ("Priya N.", "instagram", "@pr***", True, 2, 320, 65, "weekday", p3.id),
        ]:
            db.session.add(
                Customer(
                    business_id=shop1.id,
                    display_name=name,
                    channel=chan,
                    contact_masked=mask,
                    marketing_consent=consent,
                    consent_recorded_at=now if consent else None,
                    total_visits=visits,
                    total_spend=spend,
                    last_visit_at=now - timedelta(days=days_ago),
                    preferred_day=pref,
                    favorite_product_id=fav,
                    data_quality_label="sample_data",
                )
            )
        db.session.flush()
        recompute_customer_segments(shop1.id)

        g1 = evaluate_profit_guard(product=p1, discount_type="percent", discount_value=10.0)
        db.session.add(
            Offer(
                business_id=shop1.id,
                product_id=p1.id,
                title="10% off Evening Chai Combo",
                discount_type="percent",
                discount_value=10.0,
                estimated_profit_per_item=g1.estimated_profit_per_item,
                is_loss_making=g1.is_loss_making,
                profit_guard_warning=g1.warning,
                expiry_date=date.today() + timedelta(days=14),
                redemption_notes="Valid 4 PM - 7 PM at counter.",
                status="active",
            )
        )

        today = date.today()
        for lbl, d_start, d_end, reach, clicks, enq, rev, has_photo in [
            ("Week 1 (Text only)", 28, 21, 320, 14, 3, 420.0, False),
            ("Week 2 (Photo post)", 21, 14, 540, 29, 9, 1260.0, True),
            ("Week 3 (Text reminder)", 14, 7, 310, 15, 4, 560.0, False),
            ("Week 4 (Photo + weekend)", 7, 0, 690, 38, 12, 1680.0, True),
        ]:
            db.session.add(
                CampaignMetric(
                    business_id=shop1.id,
                    campaign_id=camp1.id,
                    label=lbl,
                    period_start=today - timedelta(days=d_start),
                    period_end=today - timedelta(days=d_end),
                    reach=reach,
                    clicks=clicks,
                    enquiries=enq,
                    sales_count=max(1, enq // 2),
                    revenue=rev,
                    has_photo=has_photo,
                    data_quality_label="sample_data",
                )
            )
        db.session.flush()
        evaluate_improvement_suggestions(shop1.id)

    # Shop 2: linked second shop in Pune (for Broker multi-shop switching & Area ExpertPune market context)
    shop2 = (
        db.session.query(Business)
        .filter_by(name="Kothrud Spice & Mithai (Sample data)")
        .first()
    )
    if not shop2:
        shop2 = Business(
            owner_user_id=admin.id,
            plan_id=growth_plan.id if growth_plan else None,
            name="Kothrud Spice & Mithai (Sample data)",
            business_type="Bakery & Sweets",
            location="Kothrud, Pune",
            target_audience="Local Pune families, festival gift buyers, and working professionals",
            brand_tone="Calm & trustworthy",
            social_handles_json={"instagram": "@kothrudmithai.demo"},
            monthly_budget_inr=2500,
            tagline="Handmade festive sweets & dry-fruit boxes.",
            plain_words_enabled=True,
            completeness_score=100,
        )
        db.session.add(shop2)
        db.session.flush()
        db.session.add(BusinessMember(business_id=shop2.id, user_id=admin.id, role="owner", status="active"))

    if db.session.query(Product).filter_by(business_id=shop2.id).count() == 0:
        sp1 = Product(
            business_id=shop2.id,
            name="Kesar Peda Festive Box (500g)",
            price=420.0,
            cost=240.0,
            description="Slow-cooked saffron peda packed for gifting.",
            photo_path="/images/kesar-peda.svg",
            data_quality_label="sample_data",
        )
        sp2 = Product(
            business_id=shop2.id,
            name="Roasted Bhakarwadi Family Pack",
            price=190.0,
            cost=95.0,
            description="Crispy Pune classic tea-time snack.",
            photo_path="/images/bhakarwadi.svg",
            data_quality_label="sample_data",
        )
        db.session.add_all([sp1, sp2])
        db.session.flush()
        g2 = evaluate_profit_guard(product=sp1, discount_type="flat", discount_value=40.0)
        db.session.add(
            Offer(
                business_id=shop2.id,
                product_id=sp1.id,
                title="₹40 off 500g Festive Box Pre-orders",
                discount_type="flat",
                discount_value=40.0,
                estimated_profit_per_item=g2.estimated_profit_per_item,
                is_loss_making=g2.is_loss_making,
                profit_guard_warning=g2.warning,
                expiry_date=date.today() + timedelta(days=20),
                redemption_notes="Weekend pre-orders in Pune.",
                status="active",
            )
        )

    # Link Broker to both shops idempotently
    for shop in (shop1, shop2):
        link = (
            db.session.query(BrokerSeller)
            .filter_by(broker_user_id=broker.id, business_id=shop.id)
            .first()
        )
        if not link:
            db.session.add(BrokerSeller(broker_user_id=broker.id, business_id=shop.id, status="active"))

    if db.session.query(BrokerLead).filter_by(broker_user_id=broker.id).count() == 0:
        db.session.add_all(
            [
                BrokerLead(
                    broker_user_id=broker.id,
                    business_id=shop1.id,
                    lead_name="TechPark Friday Snacks Team",
                    contact_masked="98****41",
                    interest_note="Looking for 30 chai + bun maska office combos every Friday.",
                    status="qualified",
                ),
                BrokerLead(
                    broker_user_id=broker.id,
                    business_id=shop2.id,
                    lead_name="Sahyadri Society Festive Bulk",
                    contact_masked="97****88",
                    interest_note="45 Kesar Peda boxes enquiry for Diwali.",
                    status="contacted",
                ),
            ]
        )

    if db.session.query(AreaInsight).filter_by(author_user_id=expert.id).count() == 0:
        db.session.add_all(
            [
                AreaInsight(
                    author_user_id=expert.id,
                    area_name="Pune (Kothrud & FC Road)",
                    category="festival_season",
                    title="Weekend family sweet boxes & evening snacks surge 4–8 PM",
                    summary="Shops pairing a ₹120–190 tea-time snack pack with pre-booked sweet boxes see stronger repeat footfall on Fri–Sun.",
                    pricing_note="Sweet spots: ₹150 combo snacks and ₹380–450 500g gift boxes.",
                    is_verified=True,
                ),
                AreaInsight(
                    author_user_id=expert.id,
                    area_name="Pune & Bengaluru Neighbourhood Cafes",
                    category="demand_trend",
                    title="Daylight counter photos outperform text-only updates",
                    summary="Short 2-line captions with a clear price and real counter photo generate higher WhatsApp and walk-in enquiries.",
                    pricing_note="Keep discounts around 8–12% instead of deep cuts.",
                    is_verified=True,
                ),
            ]
        )

    # Backfill images on existing seeded products cleanly without overwriting custom uploads
    photo_defaults = {
        "Cardamom Masala Chai & Bun Maska": "/images/chai-bun.svg",
        "Cold Brew Coffee Bottle (250ml)": "/images/cold-brew.svg",
        "Almond Tea Cake Slice": "/images/cake-slice.svg",
        "Kesar Peda Festive Box (500g)": "/images/kesar-peda.svg",
        "Roasted Bhakarwadi Family Pack": "/images/bhakarwadi.svg",
    }
    for prod in db.session.query(Product).all():
        if not prod.photo_path and prod.name in photo_defaults:
            prod.photo_path = photo_defaults[prod.name]

    db.session.commit()
    indexed = reindex_all()
    return {"shops": 2, "indexed_vectors": indexed}


def main() -> None:
    app = create_app()
    with app.app_context():
        result = run_seed()
        print(f"Seed complete: {result}")


if __name__ == "__main__":
    main()
