from flask import Blueprint, current_app, g, jsonify, request
from pydantic import ValidationError

from app.extensions import db, limiter
from app.models import Campaign, CampaignMetric
from app.schemas import CampaignMetricInput
from app.security import get_scoped_or_404, require_business, require_business_roles
from app.services.analytics import compute_analytics_overview
from app.services.improvements import evaluate_improvement_suggestions
from app.services.jobs import enqueue_job, execute_job

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/v1/analytics")


@analytics_bp.get("/overview")
@require_business
def overview():
    return jsonify(compute_analytics_overview(g.tenant.business_id))


@analytics_bp.post("/metrics")
@require_business_roles("SELLER", "ADMIN")
def add_metric():
    try:
        payload = CampaignMetricInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    if payload.campaign_id is not None and not get_scoped_or_404(
        Campaign, payload.campaign_id, g.tenant.business_id
    ):
        return jsonify({"error": "Campaign not found"}), 404

    metric = CampaignMetric(
        business_id=g.tenant.business_id,
        campaign_id=payload.campaign_id,
        label=payload.label.strip(),
        period_start=payload.period_start,
        period_end=payload.period_end,
        reach=payload.reach,
        clicks=payload.clicks,
        enquiries=payload.enquiries,
        sales_count=payload.sales_count,
        revenue=payload.revenue,
        has_photo=payload.has_photo,
        data_quality_label=payload.data_quality_label,
    )
    db.session.add(metric)
    db.session.commit()
    evaluate_improvement_suggestions(g.tenant.business_id)
    return jsonify({"overview": compute_analytics_overview(g.tenant.business_id)}), 201


@analytics_bp.post("/metrics/import")
@require_business_roles("SELLER", "ADMIN")
@limiter.limit("10 per minute")
def import_metrics():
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

    job = enqueue_job(g.tenant.business_id, "metrics_import", {"csv_text": csv_text})
    execute_job(job)
    if job.status == "failed":
        return jsonify({"error": job.error_message or "CSV import failed.", "job_id": job.id, "status": job.status}), 400
    evaluate_improvement_suggestions(g.tenant.business_id)
    return jsonify({"job_id": job.id, "status": job.status, "result": job.result_json}), 201
