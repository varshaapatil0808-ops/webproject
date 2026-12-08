from flask import Blueprint, g, jsonify, request

from app.models import ImprovementSuggestion
from app.security import get_scoped_or_404, require_business, require_business_roles, scoped_query
from app.services.improvements import evaluate_improvement_suggestions, update_suggestion_status

improvements_bp = Blueprint("improvements", __name__, url_prefix="/api/v1/improvements")


def serialize_suggestion(s: ImprovementSuggestion) -> dict:
    return {
        "id": s.id,
        "campaign_id": s.campaign_id,
        "rule_key": s.rule_key,
        "headline": s.headline,
        "plain_explanation": s.plain_explanation,
        "evidence": s.evidence_json,
        "status": s.status,
        "applied_at": s.applied_at.isoformat() if s.applied_at else None,
        "followup_comparison": s.followup_comparison_json,
        "created_at": s.created_at.isoformat(),
    }


@improvements_bp.get("")
@require_business
def list_suggestions():
    items = (
        scoped_query(ImprovementSuggestion, g.tenant.business_id)
        .order_by(ImprovementSuggestion.id.desc())
        .all()
    )
    if not items:
        items = evaluate_improvement_suggestions(g.tenant.business_id)
    return jsonify({"suggestions": [serialize_suggestion(s) for s in items]})


@improvements_bp.post("/evaluate")
@require_business_roles("SELLER", "ADMIN")
def evaluate_now():
    items = evaluate_improvement_suggestions(g.tenant.business_id)
    return jsonify({"suggestions": [serialize_suggestion(s) for s in items]})


@improvements_bp.patch("/<int:suggestion_id>")
@require_business_roles("SELLER", "ADMIN")
def patch_suggestion(suggestion_id: int):
    s = get_scoped_or_404(ImprovementSuggestion, suggestion_id, g.tenant.business_id)
    if not s:
        return jsonify({"error": "Suggestion not found"}), 404
    body = request.get_json(silent=True) or {}
    new_status = body.get("status")
    if new_status not in ("open", "done", "dismissed"):
        return jsonify({"error": "Status must be open, done, or dismissed."}), 400
    updated = update_suggestion_status(s, status=new_status)
    return jsonify({"suggestion": serialize_suggestion(updated)})
