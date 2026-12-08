from collections import Counter
from datetime import UTC, datetime, timedelta

from app.extensions import db
from app.models import Customer, CustomerSegment, CustomerSegmentMember, Product
from app.security import scoped_query

MIN_CUSTOMERS_FOR_SEGMENTATION = 6


def recompute_customer_segments(business_id: int) -> dict:
    """Deterministic-first segmentation with a minimum-data threshold guard."""
    customers = scoped_query(Customer, business_id).order_by(Customer.id.asc()).all()
    total_customers = len(customers)

    # Clear existing segments for this business only
    db.session.query(CustomerSegmentMember).filter(
        CustomerSegmentMember.business_id == business_id
    ).delete(synchronize_session=False)
    db.session.query(CustomerSegment).filter(
        CustomerSegment.business_id == business_id
    ).delete(synchronize_session=False)

    if total_customers < MIN_CUSTOMERS_FOR_SEGMENTATION:
        guard_seg = CustomerSegment(
            business_id=business_id,
            rule_key="insufficient_data",
            everyday_name="Not enough data yet",
            ai_explanation=(
                f"You currently have {total_customers} customer record(s). "
                f"Add or import at least {MIN_CUSTOMERS_FOR_SEGMENTATION} customers before grouping, "
                "so MarketMate does not guess customer habits."
            ),
            member_count=total_customers,
            top_product_name="",
            criteria_json={"min_required": MIN_CUSTOMERS_FOR_SEGMENTATION, "actual": total_customers},
            status="insufficient_data",
        )
        db.session.add(guard_seg)
        db.session.commit()
        return {
            "status": "insufficient_data",
            "min_required": MIN_CUSTOMERS_FOR_SEGMENTATION,
            "customer_count": total_customers,
            "segments": [guard_seg],
        }

    now = datetime.now(UTC)
    cutoff_60 = now - timedelta(days=60)
    cutoff_30 = now - timedelta(days=30)

    products_by_id = {
        p.id: p.name for p in scoped_query(Product, business_id).all()
    }
    spends = sorted(float(c.total_spend or 0) for c in customers)
    median_spend = spends[len(spends) // 2] if spends else 0.0
    high_spend_threshold = max(median_spend, 500.0)

    def normalize_dt(dt: datetime | None) -> datetime | None:
        if dt is None:
            return None
        return dt if dt.tzinfo else dt.replace(tzinfo=UTC)

    rules = [
        (
            "weekend_regulars",
            "Weekend regulars",
            "Customers who usually visit on weekends and have visited at least twice.",
            {"preferred_day": "weekend", "min_visits": 2},
            lambda c: c.preferred_day == "weekend" and (c.total_visits or 0) >= 2,
        ),
        (
            "lapsed_60_days",
            "Haven't visited in 60 days",
            "Past customers whose last recorded visit was more than 60 days ago.",
            {"days_since_last_visit": "> 60"},
            lambda c: (dt := normalize_dt(c.last_visit_at)) is not None and dt < cutoff_60,
        ),
        (
            "high_value_repeat",
            "High-spend regulars",
            f"Customers with 3+ visits and at least ₹{high_spend_threshold:.0f} total spend.",
            {"min_visits": 3, "min_spend": high_spend_threshold},
            lambda c: (c.total_visits or 0) >= 3 and float(c.total_spend or 0) >= high_spend_threshold,
        ),
        (
            "new_faces",
            "New faces",
            "First-time visitors from the last 30 days who are great candidates for a welcome note.",
            {"max_visits": 1, "days_since_last_visit": "<= 30"},
            lambda c: (c.total_visits or 0) <= 1
            and ((dt := normalize_dt(c.last_visit_at)) is None or dt >= cutoff_30),
        ),
    ]

    created_segments: list[CustomerSegment] = []
    for rule_key, everyday_name, explanation, criteria, predicate in rules:
        members = [c for c in customers if predicate(c)]
        fav_counts = Counter(
            products_by_id[c.favorite_product_id]
            for c in members
            if c.favorite_product_id and c.favorite_product_id in products_by_id
        )
        top_product = fav_counts.most_common(1)[0][0] if fav_counts else ""
        seg = CustomerSegment(
            business_id=business_id,
            rule_key=rule_key,
            everyday_name=everyday_name,
            ai_explanation=explanation,
            member_count=len(members),
            top_product_name=top_product,
            criteria_json=criteria,
            status="computed",
        )
        db.session.add(seg)
        db.session.flush()
        for member in members:
            db.session.add(
                CustomerSegmentMember(
                    segment_id=seg.id,
                    customer_id=member.id,
                    business_id=business_id,
                )
            )
        created_segments.append(seg)

    db.session.commit()
    return {
        "status": "computed",
        "min_required": MIN_CUSTOMERS_FOR_SEGMENTATION,
        "customer_count": total_customers,
        "segments": created_segments,
    }
