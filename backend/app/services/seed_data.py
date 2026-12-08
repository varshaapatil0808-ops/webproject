from datetime import UTC, date, datetime, timedelta

from app.extensions import db
from app.models import (
    AppSetting,
    Business,
    BusinessMember,
    Campaign,
    CampaignMetric,
    CampaignSlot,
    ContentItem,
    ContentTemplate,
    Customer,
    Offer,
    Plan,
    Product,
    User,
)
from app.security import hash_password
from app.services.improvements import evaluate_improvement_suggestions
from app.services.offers import evaluate_profit_guard
from app.services.segmentation import recompute_customer_segments


def ensure_seed_data() -> None:
    """Seed editable plans, templates, global tagline, and optional clearly-marked Sample data demo shop."""
    if db.session.query(Plan).count() == 0:
        plans = [
            Plan(
                slug="free",
                name="Free",
                price_inr=0,
                billing_label="forever",
                is_placeholder=True,
                summary="One business, small monthly AI generation limit, basic analytics",
                monthly_ai_limit=30,
                daily_ai_limit=5,
                max_outlets=1,
                features_json=[
                    "1 business profile",
                    "30 AI content drafts / month (placeholder limit)",
                    "Basic analytics & Plain-Words Mode",
                ],
            ),
            Plan(
                slug="starter",
                name="Starter",
                price_inr=499,
                billing_label="per month (placeholder)",
                is_placeholder=True,
                summary="Higher generation limit, campaign planner, customer groups, offer recommendations",
                monthly_ai_limit=150,
                daily_ai_limit=20,
                max_outlets=1,
                features_json=[
                    "150 AI drafts / month (placeholder limit)",
                    "Week-by-Week Campaign Planner",
                    "Customer Groups & Offer Lab Profit Guard",
                ],
            ),
            Plan(
                slug="growth",
                name="Growth",
                price_inr=1499,
                billing_label="per month (placeholder)",
                is_placeholder=True,
                summary="Multiple outlets, CSV imports, full analytics and improvement suggestions, exports",
                monthly_ai_limit=500,
                daily_ai_limit=60,
                max_outlets=5,
                features_json=[
                    "Up to 5 outlets (placeholder limit)",
                    "Bulk CSV imports & Campaign PDF exports",
                    "Full evidence-linked improvement tracking",
                ],
            ),
        ]
        db.session.add_all(plans)
        db.session.flush()

    if not db.session.get(AppSetting, "brand"):
        db.session.add(
            AppSetting(
                key="brand",
                value_json={"tagline": "Your marketing, made simple.", "tagline_is_placeholder": True},
            )
        )

    if db.session.query(ContentTemplate).count() == 0:
        db.session.add_all(
            [
                ContentTemplate(
                    slug="social-caption-v1",
                    name="Social Media Caption",
                    category="caption",
                    prompt_version="v1",
                    system_instructions="Draft an honest, owner-voiced social post highlighting one item without invented claims.",
                ),
                ContentTemplate(
                    slug="festival-post-v1",
                    name="Festival & Seasonal Post",
                    category="festival",
                    prompt_version="v1",
                    system_instructions="Create a warm seasonal update anchored to the shop's location and real pricing.",
                ),
                ContentTemplate(
                    slug="local-promo-v1",
                    name="In-Store / WhatsApp Promo",
                    category="promo",
                    prompt_version="v1",
                    system_instructions="Draft a short promo note owners can review and copy into WhatsApp or Instagram.",
                ),
            ]
        )

    # Admin user
    if not db.session.query(User).filter_by(email="admin@marketmate.local").first():
        db.session.add(
            User(
                email="admin@marketmate.local",
                password_hash=hash_password("AdminPass123!"),
                email_verified_at=datetime.now(UTC),
                is_platform_admin=True,
            )
        )

    # Clearly-marked Sample data demo owner
    demo_user = db.session.query(User).filter_by(email="demo@marketmate.local").first()
    if not demo_user:
        starter_plan = db.session.query(Plan).filter_by(slug="starter").first() or db.session.query(Plan).first()
        demo_user = User(
            email="demo@marketmate.local",
            password_hash=hash_password("DemoPass123!"),
            email_verified_at=datetime.now(UTC),
            is_platform_admin=False,
        )
        db.session.add(demo_user)
        db.session.flush()

        biz = Business(
            owner_user_id=demo_user.id,
            plan_id=starter_plan.id,
            name="Chai & Crumb Café (Sample data)",
            business_type="Café & Bakery",
            location="Indiranagar, Bengaluru",
            target_audience="College students, remote workers, and weekend neighbourhood families",
            brand_tone="Warm & friendly",
            social_handles_json={"instagram": "@chaiandcrumb.sample", "whatsapp": "Shop counter broadcast"},
            monthly_budget_inr=1500,
            tagline="Your marketing, made simple.",
            plain_words_enabled=True,
            completeness_score=100,
        )
        db.session.add(biz)
        db.session.flush()
        db.session.add(BusinessMember(business_id=biz.id, user_id=demo_user.id, role="owner", status="active"))

        p1 = Product(
            business_id=biz.id,
            name="Cardamom Masala Chai & Bun Maska",
            price=120.0,
            cost=52.0,
            description="Freshly brewed spiced chai paired with warm buttered bun.",
            data_quality_label="sample_data",
        )
        p2 = Product(
            business_id=biz.id,
            name="Cold Brew Coffee Bottle (250ml)",
            price=180.0,
            cost=85.0,
            description="16-hour slow-steeped house cold brew.",
            data_quality_label="sample_data",
        )
        p3 = Product(
            business_id=biz.id,
            name="Almond Tea Cake Slice",
            price=140.0,
            cost=95.0,
            description="Baked every morning in small batches.",
            data_quality_label="sample_data",
        )
        db.session.add_all([p1, p2, p3])
        db.session.flush()

        db.session.add(
            ContentItem(
                business_id=biz.id,
                product_id=p1.id,
                content_type="caption",
                tone="Warm & friendly",
                length="medium",
                title="Evening chai combo post (Sample data)",
                body="Rain or shine in Indiranagar, freshly brewed Cardamom Masala Chai & Bun Maska (₹120) is ready at Chai & Crumb Café.",
                hashtags_json=["#Indiranagar", "#ChaiTime", "#ShopLocal"],
                status="approved",
                is_ai_generated=True,
                ai_provider="local",
                approved_by_user_id=demo_user.id,
                approved_at=datetime.now(UTC),
            )
        )

        camp = Campaign(
            business_id=biz.id,
            product_id=p1.id,
            title="Weekend Evening Chai Spotlight (Sample data)",
            goal="Bring more evening walk-ins on Fri-Sun",
            budget_inr=1000,
            duration_weeks=2,
            start_date=date.today() - timedelta(days=21),
            end_date=date.today() - timedelta(days=7),
            reasoning_plain="Uses ₹1000 mainly on one weekend photo post while keeping midweek updates organic.",
            status="active",
            data_quality_label="sample_data",
        )
        db.session.add(camp)
        db.session.flush()
        db.session.add_all(
            [
                CampaignSlot(
                    business_id=biz.id,
                    campaign_id=camp.id,
                    week_number=1,
                    day_label="Week 1 · Fri",
                    slot_type="photo_post",
                    task_title="Post daylight photo of chai + bun maska",
                    suggested_caption="Warm chai + fresh bun maska ready from 4 PM.",
                    status="completed",
                ),
                CampaignSlot(
                    business_id=biz.id,
                    campaign_id=camp.id,
                    week_number=2,
                    day_label="Week 2 · Sat",
                    slot_type="offer_reminder",
                    task_title="Remind weekend regulars of combo price",
                    suggested_caption="Drop by with a friend for evening chai.",
                    status="pending",
                ),
            ]
        )

        now = datetime.now(UTC)
        sample_customers = [
            ("Asha R.", "walk_in", "98****12", True, 6, 980, 3, "weekend", p1.id),
            ("Rohan K.", "instagram", "@ro***", True, 4, 720, 5, "weekend", p2.id),
            ("Meera S.", "phone", "97****44", True, 5, 860, 72, "weekday", p1.id),
            ("Kabir T.", "walk_in", "", False, 3, 540, 68, "weekend", p3.id),
            ("Neha P.", "email", "ne***@example.com", True, 1, 180, 8, "weekday", p2.id),
            ("Vikram D.", "walk_in", "99****01", True, 7, 1340, 2, "weekend", p1.id),
            ("Priya N.", "instagram", "@pr***", True, 2, 320, 65, "weekday", p3.id),
        ]
        for name, chan, mask, consent, visits, spend, days_ago, pref, fav in sample_customers:
            db.session.add(
                Customer(
                    business_id=biz.id,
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
        recompute_customer_segments(biz.id)

        guard = evaluate_profit_guard(product=p1, discount_type="percent", discount_value=10.0)
        db.session.add(
            Offer(
                business_id=biz.id,
                product_id=p1.id,
                title="10% off Evening Chai Combo (Sample data)",
                discount_type="percent",
                discount_value=10.0,
                estimated_profit_per_item=guard.estimated_profit_per_item,
                is_loss_making=guard.is_loss_making,
                profit_guard_warning=guard.warning,
                expiry_date=date.today() + timedelta(days=14),
                redemption_notes="Valid 4 PM - 7 PM at counter.",
                status="active",
            )
        )

        # Sample metrics showing photo lift
        today = date.today()
        metric_rows = [
            ("Week 1 (Text only)", 28, 21, 320, 14, 3, 420.0, False),
            ("Week 2 (Photo post)", 21, 14, 540, 29, 9, 1260.0, True),
            ("Week 3 (Text reminder)", 14, 7, 310, 15, 4, 560.0, False),
            ("Week 4 (Photo + weekend)", 7, 0, 690, 38, 12, 1680.0, True),
        ]
        for lbl, d_start, d_end, reach, clicks, enq, rev, has_photo in metric_rows:
            db.session.add(
                CampaignMetric(
                    business_id=biz.id,
                    campaign_id=camp.id,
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
        db.session.commit()
        evaluate_improvement_suggestions(biz.id)

    db.session.commit()
