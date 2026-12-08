import csv
from datetime import UTC, datetime
from io import StringIO

from flask import Blueprint, Response, g, jsonify, request, session

from app.extensions import db
from app.models import (
    AbuseReview,
    AIRequestLog,
    AreaInsight,
    BackgroundJob,
    BrokerLead,
    BrokerSeller,
    Business,
    BusinessMember,
    Campaign,
    CampaignMetric,
    CampaignSlot,
    ContentItem,
    Customer,
    CustomerSegment,
    CustomerSegmentMember,
    EmailVerificationToken,
    ImprovementSuggestion,
    Offer,
    PasswordResetToken,
    Product,
)
from app.security import require_auth, require_business, sanitize_csv_cell, scoped_query

account_bp = Blueprint("account", __name__, url_prefix="/api/v1/account")


@account_bp.get("/usage")
@require_auth
def usage():
    if not g.tenant:
        return jsonify(
            {
                "plan": {
                    "name": g.role,
                    "price_inr": 0,
                    "is_placeholder": True,
                    "monthly_ai_limit": 0,
                    "daily_ai_limit": 0,
                },
                "monthly_ai_used": 0,
                "products_count": 0,
                "customers_count": 0,
                "campaigns_count": 0,
            }
        )
    biz = db.session.get(Business, g.tenant.business_id)
    month_start = datetime.now(UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    monthly_used = (
        db.session.query(AIRequestLog)
        .filter(AIRequestLog.business_id == biz.id, AIRequestLog.created_at >= month_start)
        .count()
    )
    return jsonify(
        {
            "plan": {
                "name": biz.plan.name,
                "price_inr": biz.plan.price_inr,
                "is_placeholder": biz.plan.is_placeholder,
                "monthly_ai_limit": biz.plan.monthly_ai_limit,
                "daily_ai_limit": biz.plan.daily_ai_limit,
            },
            "monthly_ai_used": monthly_used,
            "products_count": scoped_query(Product, biz.id).count(),
            "customers_count": scoped_query(Customer, biz.id).count(),
            "campaigns_count": scoped_query(Campaign, biz.id).count(),
        }
    )


@account_bp.get("/export")
@require_business
def export_data():
    fmt = (request.args.get("format") or "json").lower()
    biz = db.session.get(Business, g.tenant.business_id)
    products = scoped_query(Product, biz.id).all()
    customers = scoped_query(Customer, biz.id).all()
    content = scoped_query(ContentItem, biz.id).all()
    campaigns = scoped_query(Campaign, biz.id).all()
    offers = scoped_query(Offer, biz.id).all()
    metrics = scoped_query(CampaignMetric, biz.id).all()
    suggestions = scoped_query(ImprovementSuggestion, biz.id).all()

    if fmt == "csv":
        buf = StringIO()
        writer = csv.writer(buf)
        writer.writerow(["section", "name_or_title", "detail_1", "detail_2", "data_quality"])
        for p in products:
            writer.writerow(["product", sanitize_csv_cell(p.name), p.price, p.cost, p.data_quality_label])
        for c in customers:
            writer.writerow(
                [
                    "customer",
                    sanitize_csv_cell(c.display_name),
                    c.channel,
                    f"consent={c.marketing_consent}",
                    c.data_quality_label,
                ]
            )
        for m in metrics:
            writer.writerow(["metric", sanitize_csv_cell(m.label), m.reach, m.enquiries, m.data_quality_label])
        return Response(
            buf.getvalue(),
            mimetype="text/csv",
            headers={"Content-Disposition": 'attachment; filename="marketmate-export.csv"'},
        )

    return jsonify(
        {
            "business": {
                "name": biz.name,
                "business_type": biz.business_type,
                "location": biz.location,
                "tagline": biz.tagline,
            },
            "products": [{"name": p.name, "price": float(p.price), "cost": float(p.cost) if p.cost else None} for p in products],
            "customers": [{"display_name": c.display_name, "marketing_consent": c.marketing_consent, "total_visits": c.total_visits} for c in customers],
            "content": [{"title": i.title, "body": i.body, "status": i.status} for i in content],
            "campaigns": [{"title": c.title, "goal": c.goal, "budget_inr": c.budget_inr} for c in campaigns],
            "offers": [{"title": o.title, "discount_value": float(o.discount_value)} for o in offers],
            "metrics": [{"label": m.label, "reach": m.reach, "enquiries": m.enquiries} for m in metrics],
            "improvements": [{"headline": s.headline, "status": s.status} for s in suggestions],
        }
    )


@account_bp.delete("")
@require_auth
def delete_account():
    user = g.current_user

    db.session.query(ContentItem).filter(ContentItem.approved_by_user_id == user.id).update(
        {"approved_by_user_id": None}, synchronize_session=False
    )
    db.session.query(AbuseReview).filter(AbuseReview.reviewer_user_id == user.id).update(
        {"reviewer_user_id": None}, synchronize_session=False
    )
    db.session.query(EmailVerificationToken).filter(EmailVerificationToken.user_id == user.id).delete(
        synchronize_session=False
    )
    db.session.query(PasswordResetToken).filter(PasswordResetToken.user_id == user.id).delete(
        synchronize_session=False
    )
    db.session.query(BusinessMember).filter(BusinessMember.user_id == user.id).delete(
        synchronize_session=False
    )
    db.session.query(BrokerSeller).filter(BrokerSeller.broker_user_id == user.id).delete(
        synchronize_session=False
    )
    db.session.query(BrokerLead).filter(BrokerLead.broker_user_id == user.id).delete(
        synchronize_session=False
    )
    db.session.query(AreaInsight).filter(AreaInsight.author_user_id == user.id).delete(
        synchronize_session=False
    )

    owned_businesses = db.session.query(Business).filter(Business.owner_user_id == user.id).all()
    for biz in owned_businesses:
        for model in (
            BrokerSeller,
            BrokerLead,
            ImprovementSuggestion,
            CampaignMetric,
            Offer,
            CustomerSegmentMember,
            CustomerSegment,
            Customer,
            CampaignSlot,
            Campaign,
            ContentItem,
            Product,
            BackgroundJob,
            AIRequestLog,
            AbuseReview,
            BusinessMember,
        ):
            db.session.query(model).filter(model.business_id == biz.id).delete(synchronize_session=False)
        db.session.query(Business).filter(Business.id == biz.id).delete(synchronize_session=False)

    db.session.delete(user)
    db.session.commit()
    session.clear()
    return jsonify({"deleted": True})
