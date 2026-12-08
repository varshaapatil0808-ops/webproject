from datetime import UTC, datetime

from flask import Blueprint, g, jsonify, request
from pydantic import ValidationError

from app.extensions import db, limiter
from app.models import Business, ContentItem, Product
from app.schemas import ContentGenerateInput, ContentUpdateInput
from app.security import get_scoped_or_404, require_business, require_business_roles, scoped_query
from app.services.ai_adapter import check_daily_ai_quota, generate_content_with_guardrails

content_bp = Blueprint("content", __name__, url_prefix="/api/v1/content")


def serialize_content(item: ContentItem) -> dict:
    return {
        "id": item.id,
        "product_id": item.product_id,
        "content_type": item.content_type,
        "tone": item.tone,
        "length": item.length,
        "title": item.title,
        "body": item.body,
        "hashtags": item.hashtags_json or [],
        "status": item.status,
        "is_ai_generated": item.is_ai_generated,
        "ai_provider": item.ai_provider,
        "prompt_template_version": item.prompt_template_version,
        "approved_at": item.approved_at.isoformat() if item.approved_at else None,
        "created_at": item.created_at.isoformat(),
        "review_notice": "Nothing is posted automatically. Review, edit, and approve before sharing.",
    }


@content_bp.get("")
@require_business
def list_content():
    include_archived = (request.args.get("include_archived") or "false").lower() == "true"
    query = scoped_query(ContentItem, g.tenant.business_id)
    if not include_archived:
        query = query.filter(ContentItem.status != "archived")
    items = query.order_by(ContentItem.id.desc()).all()
    return jsonify({"items": [serialize_content(i) for i in items]})


@content_bp.post("/generate")
@require_business_roles("SELLER", "BROKER", "ADMIN")
@limiter.limit("20 per minute")
def generate_content():
    try:
        payload = ContentGenerateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    biz = db.session.get(Business, g.tenant.business_id)
    allowed, used_count, limit_count, period = check_daily_ai_quota(biz)
    if not allowed:
        return (
            jsonify(
                {
                    "error": f"{period.title()} AI draft limit reached ({used_count}/{limit_count}). Try again later or adjust plan limits in Admin."
                }
            ),
            429,
        )

    product = None
    if payload.product_id is not None:
        product = get_scoped_or_404(Product, payload.product_id, g.tenant.business_id)
        if not product:
            return jsonify({"error": "Selected product not found"}), 404

    output, provider_used, version, fallback_used = generate_content_with_guardrails(
        business=biz,
        product=product,
        content_type=payload.content_type,
        tone=payload.tone,
        length=payload.length,
        occasion=payload.occasion,
        extra_context=payload.extra_context,
    )

    item = ContentItem(
        business_id=biz.id,
        product_id=product.id if product else None,
        content_type=payload.content_type,
        tone=payload.tone,
        length=payload.length,
        title=output.title,
        body=output.body,
        hashtags_json=output.hashtags,
        status="draft",  # Always requires explicit owner approval
        is_ai_generated=True,
        ai_provider=provider_used,
        prompt_template_version=version,
    )
    db.session.add(item)
    db.session.commit()
    return jsonify({"item": serialize_content(item), "fallback_used": fallback_used}), 201


@content_bp.patch("/<int:item_id>")
@require_business_roles("SELLER", "BROKER", "ADMIN")
def update_content(item_id: int):
    item = get_scoped_or_404(ContentItem, item_id, g.tenant.business_id)
    if not item:
        return jsonify({"error": "Content item not found"}), 404
    try:
        payload = ContentUpdateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    if payload.title is not None:
        item.title = payload.title.strip()
    if payload.body is not None:
        item.body = payload.body.strip()
    if payload.hashtags is not None:
        item.hashtags_json = payload.hashtags
    if payload.status is not None:
        item.status = payload.status
        if payload.status == "approved":
            item.approved_by_user_id = g.current_user.id
            item.approved_at = datetime.now(UTC)
    db.session.commit()
    return jsonify({"item": serialize_content(item)})


@content_bp.post("/<int:item_id>/approve")
@require_business_roles("SELLER", "BROKER", "ADMIN")
def approve_content(item_id: int):
    item = get_scoped_or_404(ContentItem, item_id, g.tenant.business_id)
    if not item:
        return jsonify({"error": "Content item not found"}), 404
    item.status = "approved"
    item.approved_by_user_id = g.current_user.id
    item.approved_at = datetime.now(UTC)
    db.session.commit()
    return jsonify({"item": serialize_content(item)})


@content_bp.get("/<int:item_id>/export")
@require_business
def export_content(item_id: int):
    item = get_scoped_or_404(ContentItem, item_id, g.tenant.business_id)
    if not item:
        return jsonify({"error": "Content item not found"}), 404
    tags = " ".join(item.hashtags_json or [])
    text_export = f"{item.title}\n\n{item.body}\n\n{tags}\n"
    return jsonify({"filename": f"marketmate-content-{item.id}.txt", "text": text_export})
