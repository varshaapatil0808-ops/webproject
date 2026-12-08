from flask import Blueprint, g, jsonify, request
from pydantic import ValidationError

from app.extensions import db
from app.models import Business, BusinessMember, Plan, Product
from app.schemas import BusinessSetupInput, BusinessUpdateInput
from app.security import require_business, require_business_roles, require_roles

business_bp = Blueprint("business", __name__, url_prefix="/api/v1/business")


def compute_completeness(biz: Business) -> tuple[int, list[str]]:
    checks = [
        ("Business name", bool(biz.name and biz.name.strip())),
        ("Business type", bool(biz.business_type and biz.business_type.strip())),
        ("Location", bool(biz.location and biz.location.strip())),
        ("Target audience", bool(biz.target_audience and biz.target_audience.strip())),
        ("Brand tone", bool(biz.brand_tone and biz.brand_tone.strip())),
        ("Social handle or channel", bool(biz.social_handles_json and any(biz.social_handles_json.values()))),
        ("Monthly budget set", biz.monthly_budget_inr is not None),
        (
            "At least one product/service",
            db.session.query(Product).filter(Product.business_id == biz.id).count() > 0,
        ),
    ]
    done = sum(1 for _, ok in checks if ok)
    missing = [label for label, ok in checks if not ok]
    score = round((done / len(checks)) * 100)
    return score, missing


def serialize_business(biz: Business) -> dict:
    score, missing = compute_completeness(biz)
    if biz.completeness_score != score:
        biz.completeness_score = score
        db.session.commit()
    return {
        "id": biz.id,
        "name": biz.name,
        "business_type": biz.business_type,
        "location": biz.location,
        "target_audience": biz.target_audience,
        "brand_tone": biz.brand_tone,
        "social_handles": biz.social_handles_json or {},
        "monthly_budget_inr": biz.monthly_budget_inr,
        "tagline": biz.tagline,
        "plain_words_enabled": biz.plain_words_enabled,
        "completeness_score": score,
        "missing_fields": missing,
        "plan": {
            "id": biz.plan.id,
            "slug": biz.plan.slug,
            "name": biz.plan.name,
            "price_inr": biz.plan.price_inr,
            "is_placeholder": biz.plan.is_placeholder,
            "monthly_ai_limit": biz.plan.monthly_ai_limit,
            "daily_ai_limit": biz.plan.daily_ai_limit,
        }
        if biz.plan
        else None,
    }


@business_bp.get("")
@require_business
def get_business():
    biz = db.session.get(Business, g.tenant.business_id)
    return jsonify({"business": serialize_business(biz)})


@business_bp.post("")
@require_roles("SELLER", "ADMIN")
def setup_business():
    if g.tenant is not None:
        biz = db.session.get(Business, g.tenant.business_id)
        return jsonify({"business": serialize_business(biz)})

    try:
        payload = BusinessSetupInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    free_plan = db.session.query(Plan).filter_by(slug="free").first() or db.session.query(Plan).first()
    biz = Business(
        owner_user_id=g.current_user.id,
        plan_id=free_plan.id,
        name=payload.name.strip(),
        business_type=payload.business_type.strip(),
        location=payload.location.strip(),
        target_audience=payload.target_audience.strip(),
        brand_tone=payload.brand_tone.strip(),
        social_handles_json=payload.social_handles,
        monthly_budget_inr=payload.monthly_budget_inr,
        tagline=payload.tagline.strip() or "Your marketing, made simple.",
        plain_words_enabled=payload.plain_words_enabled,
    )
    db.session.add(biz)
    db.session.flush()
    db.session.add(
        BusinessMember(
            business_id=biz.id,
            user_id=g.current_user.id,
            role="owner",
            status="active",
        )
    )
    db.session.commit()
    return jsonify({"business": serialize_business(biz)}), 201


@business_bp.patch("")
@require_business_roles("SELLER", "ADMIN")
def update_business():
    try:
        payload = BusinessUpdateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    biz = db.session.get(Business, g.tenant.business_id)
    for field in (
        "name",
        "business_type",
        "location",
        "target_audience",
        "brand_tone",
        "monthly_budget_inr",
        "tagline",
        "plain_words_enabled",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(biz, field, val.strip() if isinstance(val, str) else val)

    if payload.social_handles is not None:
        biz.social_handles_json = payload.social_handles

    db.session.commit()
    return jsonify({"business": serialize_business(biz)})
