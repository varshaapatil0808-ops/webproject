from flask import Blueprint, g, jsonify

from app.models import BackgroundJob
from app.security import get_scoped_or_404, require_business

jobs_bp = Blueprint("jobs", __name__, url_prefix="/api/v1/jobs")


@jobs_bp.get("/<int:job_id>")
@require_business
def get_job(job_id: int):
    job = get_scoped_or_404(BackgroundJob, job_id, g.tenant.business_id)
    if not job:
        return jsonify({"error": "Job not found"}), 404
    return jsonify(
        {
            "id": job.id,
            "job_type": job.job_type,
            "status": job.status,
            "result": job.result_json,
            "error_message": job.error_message,
            "attempts": job.attempts,
        }
    )
