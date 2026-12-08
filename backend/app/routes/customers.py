from datetime import UTC, datetime, timedelta

from flask import Blueprint, current_app, g, jsonify, request
from pydantic import ValidationError

from app.extensions import db, limiter
from app.models import Customer, CustomerSegment, Product
from app.schemas import CustomerInput, CustomerUpdateInput
from app.security import get_scoped_or_404, require_business, require_business_roles, scoped_query
from app.services.jobs import enqueue_job, execute_job
from app.services.segmentation import MIN_CUSTOMERS_FOR_SEGMENTATION, recompute_customer_segments

customers_bp = Blueprint("customers", __name__, url_prefix="/api/v1")


def mask_contact(raw: str) -> str:
    val = raw.strip()
    if len(val) <= 4:
        return "*" * len(val)
    if "@" in val:
        local, domain = val.split("@", 1)
        return f"{local[:2]}***@{domain}"
    return f"{val[:2]}****{val[-2:]}"


def serialize_customer(c: Customer) -> dict:
    return {
        "id": c.id,
        "display_name": c.display_name,
        "channel": c.channel,
        "contact_masked": c.contact_masked,
        "marketing_consent": c.marketing_consent,
        "consent_recorded_at": c.consent_recorded_at.isoformat() if c.consent_recorded_at else None,
        "total_visits": c.total_visits,
        "total_spend": float(c.total_spend),
        "last_visit_at": c.last_visit_at.isoformat() if c.last_visit_at else None,
        "preferred_day": c.preferred_day,
        "favorite_product_id": c.favorite_product_id,
        "data_quality_label": c.data_quality_label,
    }


def serialize_segment(s: CustomerSegment) -> dict:
    return {
        "id": s.id,
        "rule_key": s.rule_key,
        "everyday_name": s.everyday_name,
        "ai_explanation": s.ai_explanation,
        "member_count": s.member_count,
        "top_product_name": s.top_product_name,
        "criteria": s.criteria_json,
        "status": s.status,
    }


@customers_bp.get("/customers")
@require_business
def list_customers():
    items = scoped_query(Customer, g.tenant.business_id).order_by(Customer.id.desc()).all()
    return jsonify({"customers": [serialize_customer(c) for c in items]})


@customers_bp.post("/customers")
@require_business_roles("SELLER", "ADMIN")
def create_customer():
    try:
        payload = CustomerInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    if payload.favorite_product_id is not None and not get_scoped_or_404(
        Product, payload.favorite_product_id, g.tenant.business_id
    ):
        return jsonify({"error": "Favorite product not found"}), 404

    now = datetime.now(UTC)
    c = Customer(
        business_id=g.tenant.business_id,
        display_name=payload.display_name.strip(),
        channel=payload.channel,
        contact_masked=mask_contact(payload.contact) if payload.contact else "",
        marketing_consent=payload.marketing_consent,
        consent_recorded_at=now if payload.marketing_consent else None,
        total_visits=payload.total_visits,
        total_spend=payload.total_spend,
        last_visit_at=now - timedelta(days=payload.last_visit_days_ago),
        preferred_day=payload.preferred_day,
        favorite_product_id=payload.favorite_product_id,
        data_quality_label="entered",
    )
    db.session.add(c)
    db.session.commit()
    recompute_customer_segments(g.tenant.business_id)
    return jsonify({"customer": serialize_customer(c)}), 201


@customers_bp.patch("/customers/<int:customer_id>")
@require_business_roles("SELLER", "ADMIN")
def update_customer(customer_id: int):
    c = get_scoped_or_404(Customer, customer_id, g.tenant.business_id)
    if not c:
        return jsonify({"error": "Customer not found"}), 404
    try:
        payload = CustomerUpdateInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    if payload.marketing_consent is not None:
        c.marketing_consent = payload.marketing_consent
        c.consent_recorded_at = datetime.now(UTC) if payload.marketing_consent else None
    if payload.total_visits is not None:
        c.total_visits = payload.total_visits
    if payload.total_spend is not None:
        c.total_spend = payload.total_spend
    if payload.preferred_day is not None:
        c.preferred_day = payload.preferred_day

    db.session.commit()
    recompute_customer_segments(g.tenant.business_id)
    return jsonify({"customer": serialize_customer(c)})


@customers_bp.delete("/customers/<int:customer_id>")
@require_business_roles("SELLER", "ADMIN")
def delete_customer(customer_id: int):
    c = get_scoped_or_404(Customer, customer_id, g.tenant.business_id)
    if not c:
        return jsonify({"error": "Customer not found"}), 404
    db.session.delete(c)
    db.session.commit()
    recompute_customer_segments(g.tenant.business_id)
    return jsonify({"deleted": True})


@customers_bp.post("/customers/import")
@require_business_roles("SELLER", "ADMIN")
@limiter.limit("10 per minute")
def import_customers():
    file = request.files.get("file")
    if not file:
        return jsonify({"error": "CSV file is required."}), 400
    raw = file.read(current_app.config["MAX_UPLOAD_CSV_BYTES"] + 1)
    if len(raw) > current_app.config["MAX_UPLOAD_CSV_BYTES"]:
        return jsonify({"error": "CSV exceeds 2 MB limit."}), 400
    try:
        csv_text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return jsonify({"error": "CSV must be UTF-8 text."}), 400

    job = enqueue_job(g.tenant.business_id, "customers_import", {"csv_text": csv_text})
    execute_job(job)
    if job.status == "failed":
        return jsonify({"error": job.error_message or "CSV import failed.", "job_id": job.id, "status": job.status}), 400
    return jsonify({"job_id": job.id, "status": job.status, "result": job.result_json}), 201


@customers_bp.get("/segments")
@require_business
def list_segments():
    segs = scoped_query(CustomerSegment, g.tenant.business_id).order_by(CustomerSegment.id.asc()).all()
    if not segs:
        res = recompute_customer_segments(g.tenant.business_id)
        segs = res["segments"]
    customer_count = scoped_query(Customer, g.tenant.business_id).count()
    status = "insufficient_data" if customer_count < MIN_CUSTOMERS_FOR_SEGMENTATION else "computed"
    return jsonify(
        {
            "status": status,
            "min_required": MIN_CUSTOMERS_FOR_SEGMENTATION,
            "customer_count": customer_count,
            "segments": [serialize_segment(s) for s in segs],
        }
    )


@customers_bp.post("/segments/recompute")
@require_business_roles("SELLER", "ADMIN")
def recompute_segments():
    res = recompute_customer_segments(g.tenant.business_id)
    return jsonify(
        {
            "status": res["status"],
            "min_required": res["min_required"],
            "customer_count": res["customer_count"],
            "segments": [serialize_segment(s) for s in res["segments"]],
        }
    )
