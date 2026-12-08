from flask import Blueprint, g, jsonify, request, session
from pydantic import ValidationError

from app.extensions import db
from app.models import AreaInsight, BrokerLead, BrokerSeller, Business, User
from app.schemas import ActiveShopInput, AreaInsightInput, BrokerLeadInput, BrokerLeadUpdateInput
from app.security import require_auth, require_roles

roles_bp = Blueprint("roles", __name__, url_prefix="/api/v1")


def _mask_contact(raw: str) -> str:
    val = raw.strip()
    if not val:
        return ""
    if len(val) <= 4:
        return "*" * len(val)
    if "@" in val:
        local, domain = val.split("@", 1)
        return f"{local[:2]}***@{domain}"
    return f"{val[:2]}****{val[-2:]}"


def serialize_lead(lead: BrokerLead, biz_name: str = "") -> dict:
    return {
        "id": lead.id,
        "broker_user_id": lead.broker_user_id,
        "business_id": lead.business_id,
        "business_name": biz_name,
        "lead_name": lead.lead_name,
        "contact_masked": lead.contact_masked,
        "interest_note": lead.interest_note,
        "status": lead.status,
        "created_at": lead.created_at.isoformat(),
    }


def serialize_insight(insight: AreaInsight, author: User | None) -> dict:
    return {
        "id": insight.id,
        "author_user_id": insight.author_user_id,
        "author_email": author.email if author else "",
        "author_verified": bool(author and author.is_verified_expert and insight.is_verified),
        "area_name": insight.area_name,
        "category": insight.category,
        "title": insight.title,
        "summary": insight.summary,
        "pricing_note": insight.pricing_note,
        "created_at": insight.created_at.isoformat(),
    }


@roles_bp.get("/broker/shops")
@require_roles("BROKER", "ADMIN")
def list_broker_shops():
    if g.role == "ADMIN":
        businesses = db.session.query(Business).order_by(Business.id.asc()).all()
    else:
        links = (
            db.session.query(BrokerSeller)
            .filter_by(broker_user_id=g.current_user.id, status="active")
            .all()
        )
        biz_ids = [lnk.business_id for lnk in links]
        businesses = (
            db.session.query(Business).filter(Business.id.in_(biz_ids)).order_by(Business.id.asc()).all()
            if biz_ids
            else []
        )
    active_id = g.tenant.business_id if g.tenant else None
    return jsonify(
        {
            "active_business_id": active_id,
            "shops": [
                {
                    "id": b.id,
                    "name": b.name,
                    "business_type": b.business_type,
                    "location": b.location,
                }
                for b in businesses
            ],
        }
    )


@roles_bp.post("/broker/active-shop")
@require_roles("BROKER", "ADMIN")
def switch_active_shop():
    try:
        payload = ActiveShopInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    if g.role == "BROKER":
        link = (
            db.session.query(BrokerSeller)
            .filter_by(
                broker_user_id=g.current_user.id,
                business_id=payload.business_id,
                status="active",
            )
            .first()
        )
        if not link:
            return jsonify({"error": "You are not linked to that seller shop."}), 403

    biz = db.session.get(Business, payload.business_id)
    if not biz:
        return jsonify({"error": "Shop not found."}), 404

    session["active_business_id"] = biz.id
    return jsonify(
        {
            "active_business_id": biz.id,
            "business": {
                "id": biz.id,
                "name": biz.name,
                "business_type": biz.business_type,
                "location": biz.location,
            },
        }
    )


@roles_bp.get("/shops/browse")
@require_roles("AREA_EXPERT", "ADMIN")
def browse_shops_readonly():
    businesses = db.session.query(Business).order_by(Business.id.asc()).all()
    active_id = g.tenant.business_id if g.tenant else (businesses[0].id if businesses else None)
    return jsonify(
        {
            "active_business_id": active_id,
            "shops": [
                {
                    "id": b.id,
                    "name": b.name,
                    "business_type": b.business_type,
                    "location": b.location,
                }
                for b in businesses
            ],
        }
    )


@roles_bp.post("/shops/browse/select")
@require_roles("AREA_EXPERT", "ADMIN")
def select_shop_readonly():
    try:
        payload = ActiveShopInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400
    biz = db.session.get(Business, payload.business_id)
    if not biz:
        return jsonify({"error": "Shop not found."}), 404
    session["active_business_id"] = biz.id
    return jsonify({"active_business_id": biz.id})


@roles_bp.get("/broker/leads")
@require_roles("BROKER", "ADMIN")
def list_leads():
    query = db.session.query(BrokerLead)
    if g.role == "BROKER":
        query = query.filter(BrokerLead.broker_user_id == g.current_user.id)
    if g.tenant:
        query = query.filter(BrokerLead.business_id == g.tenant.business_id)
    leads = query.order_by(BrokerLead.id.desc()).all()
    biz_map = {b.id: b.name for b in db.session.query(Business).all()}
    return jsonify({"leads": [serialize_lead(ld, biz_map.get(ld.business_id, "")) for ld in leads]})


@roles_bp.post("/broker/leads")
@require_roles("BROKER", "ADMIN")
def create_lead():
    try:
        payload = BrokerLeadInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    biz_id = payload.business_id or (g.tenant.business_id if g.tenant else None)
    if not biz_id:
        return jsonify({"error": "Select an active seller shop first."}), 400

    if g.role == "BROKER":
        link = (
            db.session.query(BrokerSeller)
            .filter_by(broker_user_id=g.current_user.id, business_id=biz_id, status="active")
            .first()
        )
        if not link:
            return jsonify({"error": "Cannot create lead for an unlinked shop."}), 403

    lead = BrokerLead(
        broker_user_id=g.current_user.id,
        business_id=biz_id,
        lead_name=payload.lead_name,
        contact_masked=_mask_contact(payload.contact),
        interest_note=payload.interest_note,
        status=payload.status,
    )
    db.session.add(lead)
    db.session.commit()
    biz = db.session.get(Business, biz_id)
    return jsonify({"lead": serialize_lead(lead, biz.name if biz else "")}), 201


@roles_bp.patch("/broker/leads/<int:lead_id>")
@require_roles("BROKER", "ADMIN")
def update_lead(lead_id: int):
    lead = db.session.get(BrokerLead, lead_id)
    if not lead:
        return jsonify({"error": "Lead not found."}), 404
    if g.role == "BROKER" and lead.broker_user_id != g.current_user.id:
        return jsonify({"error": "Forbidden"}), 403
    try:
        payload = BrokerLeadUpdateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400
    if payload.status is not None:
        lead.status = payload.status
    if payload.interest_note is not None:
        lead.interest_note = payload.interest_note.strip()
    db.session.commit()
    biz = db.session.get(Business, lead.business_id)
    return jsonify({"lead": serialize_lead(lead, biz.name if biz else "")})


@roles_bp.delete("/broker/leads/<int:lead_id>")
@require_roles("BROKER", "ADMIN")
def delete_lead(lead_id: int):
    lead = db.session.get(BrokerLead, lead_id)
    if not lead:
        return jsonify({"error": "Lead not found."}), 404
    if g.role == "BROKER" and lead.broker_user_id != g.current_user.id:
        return jsonify({"error": "Forbidden"}), 403
    db.session.delete(lead)
    db.session.commit()
    return jsonify({"deleted": True})


@roles_bp.get("/insights")
@require_auth
def list_insights():
    area_filter = (request.args.get("area") or "").strip().lower()
    items = db.session.query(AreaInsight).order_by(AreaInsight.id.desc()).all()
    if area_filter:
        items = [i for i in items if area_filter in i.area_name.lower()]
    authors = {u.id: u for u in db.session.query(User).all()}
    return jsonify({"insights": [serialize_insight(i, authors.get(i.author_user_id)) for i in items]})


@roles_bp.post("/insights")
@require_roles("AREA_EXPERT", "ADMIN")
def create_insight():
    try:
        payload = AreaInsightInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    user: User = g.current_user
    if g.role == "AREA_EXPERT" and user.assigned_area and user.assigned_area.lower() not in payload.area_name.lower():
        return (
            jsonify(
                {
                    "error": f"You can only publish insights for your assigned area ({user.assigned_area})."
                }
            ),
            403,
        )

    insight = AreaInsight(
        author_user_id=user.id,
        area_name=payload.area_name,
        category=payload.category,
        title=payload.title,
        summary=payload.summary,
        pricing_note=payload.pricing_note,
        is_verified=bool(user.is_verified_expert or g.role == "ADMIN"),
    )
    db.session.add(insight)
    db.session.commit()
    return jsonify({"insight": serialize_insight(insight, user)}), 201


@roles_bp.delete("/insights/<int:insight_id>")
@require_roles("AREA_EXPERT", "ADMIN")
def delete_insight(insight_id: int):
    insight = db.session.get(AreaInsight, insight_id)
    if not insight:
        return jsonify({"error": "Insight not found."}), 404
    if g.role == "AREA_EXPERT" and insight.author_user_id != g.current_user.id:
        return jsonify({"error": "Forbidden"}), 403
    db.session.delete(insight)
    db.session.commit()
    return jsonify({"deleted": True})
