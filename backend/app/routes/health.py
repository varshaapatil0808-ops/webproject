from flask import Blueprint, jsonify
from sqlalchemy import text

from app.extensions import db
from app.models import AppSetting, Plan

health_bp = Blueprint("health", __name__, url_prefix="/api/v1")


@health_bp.get("/health")
def health():
    db.session.execute(text("SELECT 1"))
    return jsonify({"status": "ok", "service": "marketmate-api"})


@health_bp.get("/plans")
def list_plans():
    plans = db.session.query(Plan).filter(Plan.is_active.is_(True)).order_by(Plan.price_inr.asc()).all()
    return jsonify(
        {
            "plans": [
                {
                    "id": p.id,
                    "slug": p.slug,
                    "name": p.name,
                    "price_inr": p.price_inr,
                    "billing_label": p.billing_label,
                    "is_placeholder": p.is_placeholder,
                    "summary": p.summary,
                    "monthly_ai_limit": p.monthly_ai_limit,
                    "daily_ai_limit": p.daily_ai_limit,
                    "max_outlets": p.max_outlets,
                    "features": p.features_json,
                }
                for p in plans
            ]
        }
    )


@health_bp.get("/settings/brand")
def brand_settings():
    setting = db.session.get(AppSetting, "brand")
    val = setting.value_json if setting else {"tagline": "Your marketing, made simple.", "tagline_is_placeholder": True}
    return jsonify(val)
