import secrets
from pathlib import Path

from flask import Blueprint, current_app, g, jsonify, request
from pydantic import ValidationError

from app.extensions import db, limiter
from app.models import Product
from app.schemas import ProductInput
from app.security import (
    detect_image_extension,
    get_scoped_or_404,
    require_business,
    require_business_roles,
    scoped_query,
)
from app.services.jobs import enqueue_job, execute_job

products_bp = Blueprint("products", __name__, url_prefix="/api/v1/products")


def serialize_product(p: Product) -> dict:
    margin = round(float(p.price) - float(p.cost), 2) if p.cost is not None else None
    return {
        "id": p.id,
        "name": p.name,
        "price": float(p.price),
        "cost": float(p.cost) if p.cost is not None else None,
        "margin": margin,
        "description": p.description,
        "photo_url": p.photo_path,
        "data_quality_label": p.data_quality_label,
    }


@products_bp.get("")
@require_business
def list_products():
    items = scoped_query(Product, g.tenant.business_id).order_by(Product.id.desc()).all()
    return jsonify({"products": [serialize_product(p) for p in items]})


@products_bp.post("")
@require_business_roles("SELLER", "ADMIN")
def create_product():
    try:
        payload = ProductInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    p = Product(
        business_id=g.tenant.business_id,
        name=payload.name.strip(),
        price=payload.price,
        cost=payload.cost,
        description=payload.description.strip(),
        data_quality_label=payload.data_quality_label,
    )
    db.session.add(p)
    db.session.commit()
    return jsonify({"product": serialize_product(p)}), 201


@products_bp.patch("/<int:product_id>")
@require_business_roles("SELLER", "ADMIN")
def update_product(product_id: int):
    p = get_scoped_or_404(Product, product_id, g.tenant.business_id)
    if not p:
        return jsonify({"error": "Product not found"}), 404
    try:
        payload = ProductInput.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return jsonify({"error": exc.errors()[0]["msg"]}), 400

    p.name = payload.name.strip()
    p.price = payload.price
    p.cost = payload.cost
    p.description = payload.description.strip()
    p.data_quality_label = payload.data_quality_label
    db.session.commit()
    return jsonify({"product": serialize_product(p)})


@products_bp.delete("/<int:product_id>")
@require_business_roles("SELLER", "ADMIN")
def delete_product(product_id: int):
    p = get_scoped_or_404(Product, product_id, g.tenant.business_id)
    if not p:
        return jsonify({"error": "Product not found"}), 404
    db.session.delete(p)
    db.session.commit()
    return jsonify({"deleted": True})


@products_bp.post("/import")
@require_business_roles("SELLER", "ADMIN")
@limiter.limit("10 per minute")
def import_products_csv():
    file = request.files.get("file")
    if not file:
        return jsonify({"error": "CSV file is required."}), 400
    raw = file.read(current_app.config["MAX_UPLOAD_CSV_BYTES"] + 1)
    if len(raw) > current_app.config["MAX_UPLOAD_CSV_BYTES"]:
        return jsonify({"error": "CSV file exceeds 2 MB limit."}), 400
    try:
        csv_text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return jsonify({"error": "CSV must be UTF-8 text."}), 400

    job = enqueue_job(g.tenant.business_id, "products_import", {"csv_text": csv_text})
    execute_job(job)
    if job.status == "failed":
        return jsonify({"error": job.error_message or "CSV import failed.", "job_id": job.id, "status": job.status}), 400
    return jsonify({"job_id": job.id, "status": job.status, "result": job.result_json}), 201


@products_bp.post("/<int:product_id>/photo")
@require_business_roles("SELLER", "ADMIN")
def upload_product_photo(product_id: int):
    p = get_scoped_or_404(Product, product_id, g.tenant.business_id)
    if not p:
        return jsonify({"error": "Product not found"}), 404
    file = request.files.get("file")
    if not file:
        return jsonify({"error": "Image file is required."}), 400
    raw = file.read(current_app.config["MAX_UPLOAD_IMAGE_BYTES"] + 1)
    if len(raw) > current_app.config["MAX_UPLOAD_IMAGE_BYTES"]:
        return jsonify({"error": "Image exceeds 2 MB size limit."}), 400
    ext = detect_image_extension(raw[:16])
    if not ext:
        return jsonify({"error": "Only PNG, JPEG, or WEBP images are allowed."}), 400

    upload_dir = Path(current_app.config["UPLOAD_DIR"]) / f"biz_{g.tenant.business_id}"
    upload_dir.mkdir(parents=True, exist_ok=True)
    filename = f"prod_{p.id}_{secrets.token_hex(6)}{ext}"
    (upload_dir / filename).write_bytes(raw)
    p.photo_path = f"/uploads/biz_{g.tenant.business_id}/{filename}"
    db.session.commit()
    return jsonify({"product": serialize_product(p)})
