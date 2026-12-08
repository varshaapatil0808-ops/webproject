from flask import Blueprint, g, jsonify, request
from pydantic import ValidationError

from app.extensions import db
from app.models import CustomerSegment, Offer, Product
from app.schemas import MarginPreviewInput, OfferInput
from app.security import get_scoped_or_404, require_business, require_business_roles, scoped_query
from app.services.offers import evaluate_profit_guard, recommend_safe_offers

offers_bp = Blueprint("offers", __name__, url_prefix="/api/v1/offers")


def serialize_offer(o: Offer) -> dict:
    return {
        "id": o.id,
        "product_id": o.product_id,
        "segment_id": o.segment_id,
        "title": o.title,
        "discount_type": o.discount_type,
        "discount_value": float(o.discount_value),
        "estimated_profit_per_item": (
            float(o.estimated_profit_per_item) if o.estimated_profit_per_item is not None else None
        ),
        "is_loss_making": o.is_loss_making,
        "profit_guard_warning": o.profit_guard_warning,
        "expiry_date": o.expiry_date.isoformat() if o.expiry_date else None,
        "redemption_notes": o.redemption_notes,
        "status": o.status,
    }


@offers_bp.get("")
@require_business
def list_offers():
    items = scoped_query(Offer, g.tenant.business_id).order_by(Offer.id.desc()).all()
    return jsonify({"offers": [serialize_offer(o) for o in items]})


@offers_bp.post("/preview-margin")
@require_business
def preview_margin():
    try:
        payload = MarginPreviewInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    product = (
        get_scoped_or_404(Product, payload.product_id, g.tenant.business_id)
        if payload.product_id is not None
        else None
    )
    if payload.product_id is not None and not product:
        return jsonify({"error": "Product not found"}), 404

    guard = evaluate_profit_guard(
        product=product,
        discount_type=payload.discount_type,
        discount_value=payload.discount_value,
    )
    return jsonify(
        {
            "selling_price": guard.selling_price,
            "unit_cost": guard.unit_cost,
            "effective_price": guard.effective_price,
            "discount_amount": guard.discount_amount,
            "estimated_profit_per_item": guard.estimated_profit_per_item,
            "is_loss_making": guard.is_loss_making,
            "warning": guard.warning,
        }
    )


@offers_bp.post("/recommend")
@require_business
def recommend_offers():
    recs = recommend_safe_offers(g.tenant.business_id)
    return jsonify({"recommendations": recs})


@offers_bp.post("")
@require_business_roles("SELLER", "ADMIN")
def create_offer():
    try:
        payload = OfferInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    product = None
    if payload.product_id is not None:
        product = get_scoped_or_404(Product, payload.product_id, g.tenant.business_id)
        if not product:
            return jsonify({"error": "Product not found"}), 404

    if payload.segment_id is not None and not get_scoped_or_404(
        CustomerSegment, payload.segment_id, g.tenant.business_id
    ):
        return jsonify({"error": "Customer group not found"}), 404

    guard = evaluate_profit_guard(
        product=product,
        discount_type=payload.discount_type,
        discount_value=payload.discount_value,
    )
    if guard.is_loss_making and not payload.confirm_loss_making:
        return (
            jsonify(
                {
                    "error": guard.warning,
                    "profit_guard": {
                        "is_loss_making": True,
                        "estimated_profit_per_item": guard.estimated_profit_per_item,
                        "effective_price": guard.effective_price,
                        "warning": guard.warning,
                    },
                }
            ),
            422,
        )

    offer = Offer(
        business_id=g.tenant.business_id,
        product_id=payload.product_id,
        segment_id=payload.segment_id,
        title=payload.title.strip(),
        discount_type=payload.discount_type,
        discount_value=payload.discount_value,
        estimated_profit_per_item=guard.estimated_profit_per_item,
        is_loss_making=guard.is_loss_making,
        profit_guard_warning=guard.warning,
        expiry_date=payload.expiry_date,
        redemption_notes=payload.redemption_notes.strip(),
        status="active",
    )
    db.session.add(offer)
    db.session.commit()
    return jsonify({"offer": serialize_offer(offer)}), 201


@offers_bp.patch("/<int:offer_id>")
@require_business_roles("SELLER", "ADMIN")
def update_offer(offer_id: int):
    offer = get_scoped_or_404(Offer, offer_id, g.tenant.business_id)
    if not offer:
        return jsonify({"error": "Offer not found"}), 404
    body = request.get_json(silent=True) or {}
    if body.get("status") in ("draft", "active", "expired"):
        offer.status = body["status"]
    db.session.commit()
    return jsonify({"offer": serialize_offer(offer)})
