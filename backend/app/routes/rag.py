from flask import Blueprint, g, jsonify, request

from app.extensions import db
from app.models import Business
from app.security import effective_role, require_auth
from app.services.rag import get_recommendations, reindex_all

rag_bp = Blueprint("rag", __name__)


@rag_bp.get("/api/rag/recommendations")
@rag_bp.get("/api/v1/rag/recommendations")
@require_auth
def rag_recommendations():
    surface = request.args.get("surface", "content")
    requested_role = (request.args.get("role") or effective_role(g.current_user)).upper()
    business = db.session.get(Business, g.tenant.business_id) if g.tenant else None
    plain_arg = request.args.get("plain")
    if plain_arg is not None:
        plain_words = plain_arg in ("1", "true", "yes")
    else:
        plain_words = business.plain_words_enabled if business else True

    limit = min(max(request.args.get("limit", default=5, type=int) or 5, 1), 12)
    items, cache_hit = get_recommendations(
        surface=surface,
        role=requested_role,
        user=g.current_user,
        business=business,
        plain_words=plain_words,
        limit=limit,
    )
    return jsonify(
        {
            "surface": surface,
            "role": requested_role,
            "cache_hit": cache_hit,
            "items": items,
        }
    )


@rag_bp.post("/api/v1/rag/reindex")
@require_auth
def trigger_reindex():
    if effective_role(g.current_user) not in ("ADMIN", "SELLER", "BROKER", "AREA_EXPERT"):
        return jsonify({"error": "Forbidden"}), 403
    indexed = reindex_all()
    return jsonify({"indexed": indexed})
