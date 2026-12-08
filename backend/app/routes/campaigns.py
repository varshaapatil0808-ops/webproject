from datetime import date, timedelta

from flask import Blueprint, Response, g, jsonify, request
from pydantic import ValidationError

from app.extensions import db
from app.models import Business, Campaign, CampaignSlot, Product
from app.schemas import CampaignCreateInput, CampaignSuggestInput
from app.security import get_scoped_or_404, require_business, require_business_roles, scoped_query
from app.services.campaigns import build_campaign_suggestion
from app.services.pdf_export import render_campaign_pdf

campaigns_bp = Blueprint("campaigns", __name__, url_prefix="/api/v1/campaigns")


def serialize_campaign(c: Campaign) -> dict:
    slots = (
        scoped_query(CampaignSlot, c.business_id)
        .filter(CampaignSlot.campaign_id == c.id)
        .order_by(CampaignSlot.week_number.asc(), CampaignSlot.id.asc())
        .all()
    )
    return {
        "id": c.id,
        "product_id": c.product_id,
        "title": c.title,
        "goal": c.goal,
        "budget_inr": c.budget_inr,
        "duration_weeks": c.duration_weeks,
        "start_date": c.start_date.isoformat() if c.start_date else None,
        "end_date": c.end_date.isoformat() if c.end_date else None,
        "reasoning_plain": c.reasoning_plain,
        "status": c.status,
        "data_quality_label": c.data_quality_label,
        "slots": [
            {
                "id": s.id,
                "week_number": s.week_number,
                "day_label": s.day_label,
                "slot_type": s.slot_type,
                "task_title": s.task_title,
                "suggested_caption": s.suggested_caption,
                "content_item_id": s.content_item_id,
                "status": s.status,
            }
            for s in slots
        ],
    }


@campaigns_bp.get("")
@require_business
def list_campaigns():
    items = scoped_query(Campaign, g.tenant.business_id).order_by(Campaign.id.desc()).all()
    return jsonify({"campaigns": [serialize_campaign(c) for c in items]})


@campaigns_bp.post("/suggest")
@require_business_roles("SELLER", "ADMIN")
def suggest_campaign():
    try:
        payload = CampaignSuggestInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    biz = db.session.get(Business, g.tenant.business_id)
    product = None
    if payload.product_id is not None:
        product = get_scoped_or_404(Product, payload.product_id, biz.id)
        if not product:
            return jsonify({"error": "Product not found"}), 404

    suggestion = build_campaign_suggestion(
        business=biz,
        product=product,
        goal=payload.goal,
        budget_inr=payload.budget_inr,
        duration_weeks=payload.duration_weeks,
        season=payload.season,
    )
    return jsonify({"suggestion": suggestion})


@campaigns_bp.post("")
@require_business_roles("SELLER", "ADMIN")
def create_campaign():
    try:
        payload = CampaignCreateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    if payload.product_id is not None and not get_scoped_or_404(
        Product, payload.product_id, g.tenant.business_id
    ):
        return jsonify({"error": "Product not found"}), 404

    start = payload.start_date or date.today()
    end = start + timedelta(weeks=payload.duration_weeks)
    camp = Campaign(
        business_id=g.tenant.business_id,
        product_id=payload.product_id,
        title=payload.title.strip(),
        goal=payload.goal.strip(),
        budget_inr=payload.budget_inr,
        duration_weeks=payload.duration_weeks,
        start_date=start,
        end_date=end,
        reasoning_plain=payload.reasoning_plain,
        status="active",
        data_quality_label="entered",
    )
    db.session.add(camp)
    db.session.flush()

    for slot in payload.slots:
        db.session.add(
            CampaignSlot(
                business_id=g.tenant.business_id,
                campaign_id=camp.id,
                week_number=slot.week_number,
                day_label=slot.day_label,
                slot_type=slot.slot_type,
                task_title=slot.task_title,
                suggested_caption=slot.suggested_caption,
                status="pending",
            )
        )
    db.session.commit()
    return jsonify({"campaign": serialize_campaign(camp)}), 201


@campaigns_bp.patch("/<int:campaign_id>/slots/<int:slot_id>")
@require_business_roles("SELLER", "ADMIN")
def update_slot(campaign_id: int, slot_id: int):
    camp = get_scoped_or_404(Campaign, campaign_id, g.tenant.business_id)
    if not camp:
        return jsonify({"error": "Campaign not found"}), 404
    slot = get_scoped_or_404(CampaignSlot, slot_id, g.tenant.business_id)
    if not slot or slot.campaign_id != camp.id:
        return jsonify({"error": "Slot not found"}), 404
    body = request.get_json(silent=True) or {}
    if body.get("status") in ("pending", "ready", "completed"):
        slot.status = body["status"]
    if "suggested_caption" in body:
        slot.suggested_caption = str(body["suggested_caption"])
    db.session.commit()
    return jsonify({"campaign": serialize_campaign(camp)})


@campaigns_bp.get("/<int:campaign_id>/export-pdf")
@require_business
def export_campaign_pdf(campaign_id: int):
    camp = get_scoped_or_404(Campaign, campaign_id, g.tenant.business_id)
    if not camp:
        return jsonify({"error": "Campaign not found"}), 404
    biz = db.session.get(Business, g.tenant.business_id)
    slots = (
        scoped_query(CampaignSlot, g.tenant.business_id)
        .filter(CampaignSlot.campaign_id == camp.id)
        .order_by(CampaignSlot.week_number.asc(), CampaignSlot.id.asc())
        .all()
    )
    pdf_bytes = render_campaign_pdf(biz, camp, slots)
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="campaign-{camp.id}.pdf"'},
    )
