import csv
from datetime import UTC, datetime, timedelta
from io import StringIO

from app.extensions import db
from app.models import BackgroundJob, CampaignMetric, Customer, Product, utcnow
from app.services.segmentation import recompute_customer_segments


def enqueue_job(business_id: int | None, job_type: str, payload: dict) -> BackgroundJob:
    job = BackgroundJob(
        business_id=business_id,
        job_type=job_type,
        payload_json=payload,
        status="queued",
    )
    db.session.add(job)
    db.session.commit()
    return job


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


def execute_job(job: BackgroundJob) -> BackgroundJob:
    job.status = "running"
    job.attempts += 1
    db.session.commit()

    try:
        if job.job_type == "products_import":
            result = _run_products_import(job.business_id, job.payload_json["csv_text"])
        elif job.job_type == "customers_import":
            result = _run_customers_import(job.business_id, job.payload_json["csv_text"])
        elif job.job_type == "metrics_import":
            result = _run_metrics_import(job.business_id, job.payload_json["csv_text"])
        else:
            result = {"message": f"Completed {job.job_type}"}

        job.status = "succeeded"
        job.result_json = result
        job.error_message = ""
    except (ValueError, KeyError, TypeError) as exc:
        db.session.rollback()
        job = db.session.get(BackgroundJob, job.id)
        job.status = "failed"
        job.error_message = str(exc)[:240]
    job.updated_at = utcnow()
    db.session.commit()
    return job


def process_pending_jobs(limit: int = 10) -> int:
    jobs = (
        db.session.query(BackgroundJob)
        .filter(BackgroundJob.status == "queued")
        .order_by(BackgroundJob.id.asc())
        .limit(limit)
        .all()
    )
    for job in jobs:
        execute_job(job)
    return len(jobs)


def _run_products_import(business_id: int, csv_text: str) -> dict:
    reader = csv.DictReader(StringIO(csv_text))
    created = 0
    for row in reader:
        name = (row.get("name") or "").strip()
        if not name:
            continue
        price = float(row.get("price") or 0)
        if price <= 0:
            continue
        raw_cost = (row.get("cost") or "").strip()
        cost = float(raw_cost) if raw_cost else None
        desc = (row.get("description") or "").strip()[:1000]
        db.session.add(
            Product(
                business_id=business_id,
                name=name[:160],
                price=price,
                cost=cost,
                description=desc,
                data_quality_label="imported",
            )
        )
        created += 1
    db.session.commit()
    return {"imported_products": created}


def _run_customers_import(business_id: int, csv_text: str) -> dict:
    reader = csv.DictReader(StringIO(csv_text))
    created = 0
    now = datetime.now(UTC)
    for row in reader:
        name = (row.get("display_name") or row.get("name") or "").strip()
        if not name:
            continue
        consent_raw = (row.get("marketing_consent") or "false").strip().lower()
        consent = consent_raw in ("true", "1", "yes", "y")
        days_ago = max(0, int(row.get("last_visit_days_ago") or 10))
        pref_raw = (row.get("preferred_day") or "weekday").strip().lower()
        pref_day = "weekend" if pref_raw == "weekend" else "weekday"
        channel_raw = (row.get("channel") or "walk_in").strip().lower()
        channel = channel_raw if channel_raw in ("phone", "email", "instagram", "walk_in") else "walk_in"
        db.session.add(
            Customer(
                business_id=business_id,
                display_name=name[:120],
                channel=channel,
                contact_masked=_mask_contact(row.get("contact") or ""),
                marketing_consent=consent,
                consent_recorded_at=now if consent else None,
                total_visits=max(0, int(row.get("total_visits") or 1)),
                total_spend=max(0.0, float(row.get("total_spend") or 0)),
                last_visit_at=now - timedelta(days=days_ago),
                preferred_day=pref_day,
                data_quality_label="imported",
            )
        )
        created += 1
    db.session.commit()
    recompute_customer_segments(business_id)
    return {"imported_customers": created}


def _run_metrics_import(business_id: int, csv_text: str) -> dict:
    reader = csv.DictReader(StringIO(csv_text))
    created = 0
    for row in reader:
        start_str = (row.get("period_start") or "").strip()
        end_str = (row.get("period_end") or start_str).strip()
        if not start_str:
            continue
        db.session.add(
            CampaignMetric(
                business_id=business_id,
                label=(row.get("label") or "Imported week").strip()[:160],
                period_start=datetime.strptime(start_str, "%Y-%m-%d").date(),
                period_end=datetime.strptime(end_str, "%Y-%m-%d").date(),
                reach=int(row.get("reach") or 0),
                clicks=int(row.get("clicks") or 0),
                enquiries=int(row.get("enquiries") or 0),
                sales_count=int(row.get("sales_count") or 0),
                revenue=float(row.get("revenue") or 0),
                has_photo=(row.get("has_photo") or "true").strip().lower() in ("true", "1", "yes"),
                data_quality_label="imported",
            )
        )
        created += 1
    db.session.commit()
    return {"imported_metrics": created}
