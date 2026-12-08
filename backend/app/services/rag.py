import hashlib
import logging
import math
import re
from datetime import UTC, datetime, timedelta

from flask import current_app
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db
from app.models import AreaInsight, Business, Offer, Product, RagCache, RagEmbedding, User

logger = logging.getLogger(__name__)

EMBEDDING_DIM = 64
CACHE_TTL_SECONDS = 300

TARGET_PATH_BY_TYPE = {
    "product": "/products",
    "offer": "/offers",
    "insight": "/insights",
    "shop": "/profile",
}

SURFACE_TYPE_PRIORITIES = {
    "content": {"insight": 0.14, "product": 0.12, "offer": 0.10, "shop": 0.05},
    "campaigns": {"insight": 0.14, "offer": 0.12, "product": 0.10, "shop": 0.05},
    "offers": {"offer": 0.15, "product": 0.12, "insight": 0.10, "shop": 0.04},
    "products": {"product": 0.15, "insight": 0.10, "offer": 0.10, "shop": 0.04},
    "customers": {"offer": 0.12, "insight": 0.12, "product": 0.10, "shop": 0.05},
    "analytics": {"insight": 0.15, "campaign": 0.10, "offer": 0.10, "product": 0.08, "shop": 0.05},
    "improvements": {"insight": 0.15, "product": 0.12, "offer": 0.10, "shop": 0.05},
    "leads": {"shop": 0.16, "offer": 0.12, "insight": 0.10, "product": 0.08},
    "insights": {"insight": 0.16, "shop": 0.12, "offer": 0.08, "product": 0.06},
    "profile": {"insight": 0.14, "shop": 0.12, "product": 0.08, "offer": 0.08},
}


def embed_text(raw: str, dims: int = EMBEDDING_DIM) -> list[float]:
    """Deterministic unit-norm bag-of-words + trigram hashed embedding (works offline and aligns with vector(64))."""
    vec = [0.0] * dims
    tokens = re.findall(r"[a-z0-9]+", raw.lower())
    features: list[str] = []
    for tok in tokens:
        features.append(tok)
        if len(tok) >= 4:
            for i in range(len(tok) - 2):
                features.append(tok[i : i + 3])
    if not features:
        return vec
    for feat in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        bucket = int.from_bytes(digest[:4], "big") % dims
        sign = 1.0 if (digest[4] % 2 == 0) else -1.0
        vec[bucket] += sign
    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return max(0.0, dot / (na * nb))


def _upsert_embedding(
    source_type: str,
    source_id: int,
    business_id: int | None,
    title: str,
    content_text: str,
    area_name: str,
    category: str,
    popularity_score: int,
) -> RagEmbedding:
    vec = embed_text(f"{title} {category} {area_name} {content_text}")
    row = (
        db.session.query(RagEmbedding)
        .filter_by(source_type=source_type, source_id=source_id)
        .first()
    )
    if not row:
        row = RagEmbedding(source_type=source_type, source_id=source_id)
        db.session.add(row)
    row.business_id = business_id
    row.title = title[:200]
    row.content_text = content_text
    row.area_name = (area_name or "")[:160]
    row.category = (category or "")[:100]
    row.popularity_score = max(1, int(popularity_score))
    row.embedding_json = vec
    row.updated_at = datetime.now(UTC)
    db.session.flush()

    if db.engine.dialect.name == "postgresql":
        vec_literal = "[" + ",".join(f"{v:.6f}" for v in vec) + "]"
        try:
            db.session.execute(
                text("UPDATE rag_embeddings SET embedding_vec = CAST(:vec AS vector) WHERE id = :row_id"),
                {"vec": vec_literal, "row_id": row.id},
            )
        except SQLAlchemyError as exc:
            logger.debug("Skipping native vector column update: %s", exc)
    return row


def reindex_all() -> int:
    """Index all shops, products, offers, and area insights into RagEmbedding (idempotent)."""
    businesses = {b.id: b for b in db.session.query(Business).all()}
    count = 0

    for b in businesses.values():
        _upsert_embedding(
            source_type="shop",
            source_id=b.id,
            business_id=b.id,
            title=b.name,
            content_text=f"{b.business_type} in {b.location}. Audience: {b.target_audience}. Tone: {b.brand_tone}.",
            area_name=b.location,
            category=b.business_type,
            popularity_score=3 + (b.completeness_score // 25),
        )
        count += 1

    for p in db.session.query(Product).all():
        biz = businesses.get(p.business_id)
        area = biz.location if biz else ""
        cat = biz.business_type if biz else "Product"
        _upsert_embedding(
            source_type="product",
            source_id=p.id,
            business_id=p.business_id,
            title=p.name,
            content_text=f"Price Rs {float(p.price):.0f}. {p.description}".strip(),
            area_name=area,
            category=cat,
            popularity_score=4 if p.photo_path else 2,
        )
        count += 1

    for o in db.session.query(Offer).all():
        biz = businesses.get(o.business_id)
        area = biz.location if biz else ""
        cat = biz.business_type if biz else "Offer"
        _upsert_embedding(
            source_type="offer",
            source_id=o.id,
            business_id=o.business_id,
            title=o.title,
            content_text=f"{o.discount_type} {float(o.discount_value):.0f}. {o.redemption_notes}".strip(),
            area_name=area,
            category=cat,
            popularity_score=5 if not o.is_loss_making else 2,
        )
        count += 1

    for ins in db.session.query(AreaInsight).all():
        _upsert_embedding(
            source_type="insight",
            source_id=ins.id,
            business_id=None,
            title=ins.title,
            content_text=f"{ins.summary} {ins.pricing_note}".strip(),
            area_name=ins.area_name,
            category=ins.category,
            popularity_score=6 if ins.is_verified else 3,
        )
        count += 1

    db.session.query(RagCache).delete(synchronize_session=False)
    db.session.commit()
    return count


def _make_blurb(row: RagEmbedding, surface: str, role: str, plain_words: bool) -> str:
    prefix = (
        "Useful pick" if plain_words else f"Recommended for {surface}"
    )
    if row.source_type == "insight":
        return f"{prefix} in {row.area_name or 'your area'}: {row.content_text[:130]}"
    if row.source_type == "offer":
        return f"{prefix} for {role.lower().replace('_', ' ')} promotion: {row.content_text[:125]}"
    if row.source_type == "shop":
        return f"Active local storefront ({row.area_name}): {row.content_text[:120]}"
    return f"{prefix}: {row.content_text[:130]}"


DEFAULT_IMAGE_BY_TYPE = {
    "product": "/images/chai-bun.svg",
    "offer": "/images/kesar-peda.svg",
    "insight": "/images/area-insight.svg",
    "shop": "/images/broker-network.svg",
}


def _resolve_photo_url(raw_path: str | None, fallback: str = "/images/chai-bun.svg") -> str:
    if not raw_path:
        return fallback
    if raw_path.startswith(("/", "http://", "https://")):
        return raw_path
    return f"/uploads/{raw_path}"


def _popular_fallback(limit: int, plain_words: bool, surface: str, role: str) -> list[dict]:
    items: list[dict] = []
    for ins in db.session.query(AreaInsight).order_by(AreaInsight.id.desc()).limit(limit).all():
        items.append(
            {
                "id": f"insight-{ins.id}",
                "source_type": "insight",
                "source_id": ins.id,
                "title": ins.title,
                "subtitle": f"{ins.category} · {ins.area_name}",
                "blurb": ins.summary[:140] if plain_words else f"Field note ({surface}): {ins.summary[:120]}",
                "badge": "Verified Expert" if ins.is_verified else "Insight",
                "area": ins.area_name,
                "category": ins.category,
                "score": 0.5,
                "image_url": "/images/area-insight.svg",
                "target_path": "/insights",
            }
        )
    for prod in db.session.query(Product).order_by(Product.id.desc()).limit(limit).all():
        items.append(
            {
                "id": f"product-{prod.id}",
                "source_type": "product",
                "source_id": prod.id,
                "title": prod.name,
                "subtitle": f"₹{float(prod.price):.0f}",
                "blurb": prod.description[:140] or "Featured product in shop catalog.",
                "badge": "Product",
                "area": "",
                "category": role,
                "score": 0.45,
                "image_url": _resolve_photo_url(prod.photo_path),
                "target_path": "/products",
            }
        )
    return items[:limit]


def get_recommendations(
    surface: str,
    role: str,
    user: User | None,
    business: Business | None,
    plain_words: bool = True,
    limit: int = 5,
) -> tuple[list[dict], bool]:
    """Retrieve top-k context-aware items via pgvector/cosine similarity with cache and fallback."""
    clean_surface = (surface or "content").strip().lower()
    clean_role = (role or "SELLER").strip().upper()
    area = (business.location if business else "") or (user.assigned_area if user else "")
    category = business.business_type if business else ""
    biz_id = business.id if business else 0
    cache_key = f"{clean_surface}:{clean_role}:{biz_id}:{area.lower()[:40]}:{int(plain_words)}:{limit}"

    now = datetime.now(UTC)
    cached = db.session.get(RagCache, cache_key)
    if cached and isinstance(cached.payload_json, dict):
        ts = cached.created_at
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        if now - ts < timedelta(seconds=CACHE_TTL_SECONDS):
            return list(cached.payload_json.get("items") or []), True

    if db.session.query(RagEmbedding.id).count() == 0:
        fallback = _popular_fallback(limit, plain_words, clean_surface, clean_role)
        return fallback, False

    query_text = f"{clean_surface} {clean_role} {category} {area} marketing offers products insights".strip()
    qvec = embed_text(query_text)

    scored_rows: list[tuple[RagEmbedding, float]] = []
    if db.engine.dialect.name == "postgresql":
        try:
            vec_literal = "[" + ",".join(f"{v:.6f}" for v in qvec) + "]"
            raw_rows = db.session.execute(
                text(
                    "SELECT id, (1 - (embedding_vec <=> CAST(:vec AS vector))) AS sim "
                    "FROM rag_embeddings "
                    "WHERE embedding_vec IS NOT NULL "
                    "ORDER BY embedding_vec <=> CAST(:vec AS vector) ASC LIMIT :lim"
                ),
                {"vec": vec_literal, "lim": max(limit * 3, 12)},
            ).fetchall()
            row_map = {
                r.id: r
                for r in db.session.query(RagEmbedding)
                .filter(RagEmbedding.id.in_([x[0] for x in raw_rows]))
                .all()
            }
            for rid, sim in raw_rows:
                if rid in row_map:
                    scored_rows.append((row_map[rid], float(sim or 0.0)))
        except SQLAlchemyError:
            scored_rows = []

    if not scored_rows:
        candidates = db.session.query(RagEmbedding).all()
        for row in candidates:
            if clean_role == "SELLER" and biz_id and row.business_id not in (None, biz_id):
                continue
            sim = cosine_similarity(qvec, row.embedding_json or [])
            scored_rows.append((row, sim))

    boosts = SURFACE_TYPE_PRIORITIES.get(clean_surface, SURFACE_TYPE_PRIORITIES["content"])
    product_photos = {
        p.id: _resolve_photo_url(p.photo_path)
        for p in db.session.query(Product).all()
        if p.photo_path
    }

    ranked: list[tuple[float, RagEmbedding]] = []
    for row, sim in scored_rows:
        score = sim + boosts.get(row.source_type, 0.0)
        if area and row.area_name and area.split(",")[0].lower() in row.area_name.lower():
            score += 0.18
        if biz_id and row.business_id == biz_id:
            score += 0.08
        score += min(0.08, row.popularity_score * 0.01)
        ranked.append((score, row))

    ranked.sort(key=lambda pair: pair[0], reverse=True)
    top = ranked[:limit]
    if not top:
        return _popular_fallback(limit, plain_words, clean_surface, clean_role), False

    results = []
    for score, row in top:
        img = (
            product_photos.get(row.source_id, DEFAULT_IMAGE_BY_TYPE["product"])
            if row.source_type == "product"
            else DEFAULT_IMAGE_BY_TYPE.get(row.source_type, "/images/admin-hub.svg")
        )
        badge_map = {
            "insight": "Verified Insight",
            "product": "Top Product",
            "offer": "Profit-Safe Offer",
            "shop": "Local Shop",
        }
        results.append(
            {
                "id": f"{row.source_type}-{row.source_id}",
                "source_type": row.source_type,
                "source_id": row.source_id,
                "title": row.title,
                "subtitle": row.category or row.source_type.title(),
                "blurb": _make_blurb(row, clean_surface, clean_role, plain_words),
                "badge": badge_map.get(row.source_type, row.source_type.title()),
                "area": row.area_name,
                "category": row.category,
                "score": round(score, 4),
                "image_url": img,
                "target_path": TARGET_PATH_BY_TYPE.get(row.source_type, "/insights"),
            }
        )

    if not current_app.config.get("TESTING"):
        try:
            cache_row = db.session.get(RagCache, cache_key)
            if not cache_row:
                cache_row = RagCache(cache_key=cache_key)
                db.session.add(cache_row)
            cache_row.payload_json = {"items": results}
            cache_row.created_at = now
            db.session.commit()
        except SQLAlchemyError:
            db.session.rollback()

    return results, False
