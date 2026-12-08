from flask import Blueprint, g, jsonify, request
from pydantic import ValidationError

from app.extensions import db
from app.models import AbuseReview, AppSetting, ContentTemplate, Plan
from app.schemas import PlanUpdateInput, TemplateCreateInput, TemplateUpdateInput
from app.security import require_admin

admin_bp = Blueprint("admin", __name__, url_prefix="/api/v1/admin")


@admin_bp.get("/overview")
@require_admin
def admin_overview():
    plans = db.session.query(Plan).order_by(Plan.price_inr.asc()).all()
    templates = db.session.query(ContentTemplate).order_by(ContentTemplate.id.asc()).all()
    reviews = db.session.query(AbuseReview).order_by(AbuseReview.id.desc()).all()
    brand = db.session.get(AppSetting, "brand")
    return jsonify(
        {
            "plans": [
                {
                    "id": p.id,
                    "slug": p.slug,
                    "name": p.name,
                    "price_inr": p.price_inr,
                    "is_placeholder": p.is_placeholder,
                    "summary": p.summary,
                    "monthly_ai_limit": p.monthly_ai_limit,
                    "daily_ai_limit": p.daily_ai_limit,
                    "max_outlets": p.max_outlets,
                    "is_active": p.is_active,
                }
                for p in plans
            ],
            "templates": [
                {
                    "id": t.id,
                    "slug": t.slug,
                    "name": t.name,
                    "category": t.category,
                    "prompt_version": t.prompt_version,
                    "system_instructions": t.system_instructions,
                    "is_active": t.is_active,
                }
                for t in templates
            ],
            "abuse_reviews": [
                {
                    "id": r.id,
                    "business_id": r.business_id,
                    "reason": r.reason,
                    "status": r.status,
                    "notes": r.notes,
                }
                for r in reviews
            ],
            "brand": brand.value_json if brand else {"tagline": "Your marketing, made simple."},
        }
    )


@admin_bp.patch("/plans/<int:plan_id>")
@require_admin
def update_plan(plan_id: int):
    plan = db.session.get(Plan, plan_id)
    if not plan:
        return jsonify({"error": "Plan not found"}), 404
    try:
        payload = PlanUpdateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    for field in (
        "name",
        "price_inr",
        "summary",
        "monthly_ai_limit",
        "daily_ai_limit",
        "max_outlets",
        "is_placeholder",
        "is_active",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(plan, field, val)
    db.session.commit()
    return jsonify({"updated": True, "plan_id": plan.id})


@admin_bp.post("/templates")
@require_admin
def create_template():
    try:
        payload = TemplateCreateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    if db.session.query(ContentTemplate).filter_by(slug=payload.slug).first():
        return jsonify({"error": "A template with this slug already exists."}), 409

    tmpl = ContentTemplate(
        slug=payload.slug,
        name=payload.name,
        category=payload.category,
        prompt_version=payload.prompt_version,
        system_instructions=payload.system_instructions,
    )
    db.session.add(tmpl)
    db.session.commit()
    return jsonify({"created": True, "template_id": tmpl.id}), 201


@admin_bp.patch("/templates/<int:template_id>")
@require_admin
def update_template(template_id: int):
    tmpl = db.session.get(ContentTemplate, template_id)
    if not tmpl:
        return jsonify({"error": "Template not found"}), 404
    try:
        payload = TemplateUpdateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    if payload.name is not None:
        tmpl.name = payload.name
    if payload.system_instructions is not None:
        tmpl.system_instructions = payload.system_instructions
    if payload.is_active is not None:
        tmpl.is_active = payload.is_active
    db.session.commit()
    return jsonify({"updated": True})


@admin_bp.patch("/settings/brand")
@require_admin
def update_brand_setting():
    body = request.get_json(silent=True) or {}
    tagline = str(body.get("tagline", "")).strip()
    if not tagline:
        return jsonify({"error": "Tagline cannot be empty."}), 400
    setting = db.session.get(AppSetting, "brand")
    if not setting:
        setting = AppSetting(key="brand", value_json={})
        db.session.add(setting)
    setting.value_json = {
        "tagline": tagline[:200],
        "tagline_is_placeholder": bool(body.get("tagline_is_placeholder", True)),
    }
    db.session.commit()
    return jsonify(setting.value_json)


@admin_bp.patch("/abuse-reviews/<int:review_id>")
@require_admin
def update_abuse_review(review_id: int):
    review = db.session.get(AbuseReview, review_id)
    if not review:
        return jsonify({"error": "Review not found"}), 404
    body = request.get_json(silent=True) or {}
    if body.get("status") not in ("open", "cleared", "restricted"):
        return jsonify({"error": "Status must be open, cleared, or restricted."}), 400
    review.status = body["status"]
    if "notes" in body:
        review.notes = str(body["notes"])[:1000]
    review.reviewer_user_id = g.current_user.id
    db.session.commit()
    return jsonify({"updated": True})
