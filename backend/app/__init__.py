from pathlib import Path, PurePosixPath

from flask import Flask, abort, g, jsonify, send_from_directory
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix

from app.config import Config
from app.extensions import db, limiter
from app.routes.account import account_bp
from app.routes.admin import admin_bp
from app.routes.analytics import analytics_bp
from app.routes.auth import auth_bp
from app.routes.business import business_bp
from app.routes.campaigns import campaigns_bp
from app.routes.content import content_bp
from app.routes.customers import customers_bp
from app.routes.health import health_bp
from app.routes.improvements import improvements_bp
from app.routes.jobs import jobs_bp
from app.routes.offers import offers_bp
from app.routes.products import products_bp
from app.routes.rag import rag_bp
from app.routes.roles import roles_bp
from app.security import apply_security_headers, enforce_csrf, require_business
from app.services.seed_data import ensure_seed_data


def create_app(config_override: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if config_override:
        app.config.update(config_override)

    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
    Path(app.config["UPLOAD_DIR"]).mkdir(parents=True, exist_ok=True)

    db.init_app(app)
    limiter.init_app(app)

    app.before_request(enforce_csrf)
    app.after_request(apply_security_headers)

    for bp in (
        health_bp,
        auth_bp,
        business_bp,
        products_bp,
        content_bp,
        campaigns_bp,
        customers_bp,
        offers_bp,
        analytics_bp,
        improvements_bp,
        jobs_bp,
        account_bp,
        admin_bp,
        roles_bp,
        rag_bp,
    ):
        app.register_blueprint(bp)

    @app.get("/uploads/<path:subpath>")
    @require_business
    def serve_upload(subpath: str):
        clean_parts = PurePosixPath(subpath).parts
        expected_prefix = f"biz_{g.tenant.business_id}"
        if len(clean_parts) != 2 or clean_parts[0] != expected_prefix or ".." in clean_parts:
            abort(404)
        return send_from_directory(app.config["UPLOAD_DIR"], f"{clean_parts[0]}/{clean_parts[1]}")

    if app.config.get("SERVE_FRONTEND_DIST"):
        dist_dir = Path(app.config["FRONTEND_DIST_DIR"])

        @app.get("/", defaults={"path": ""})
        @app.get("/<path:path>")
        def serve_spa(path: str):
            if path.startswith(("api/", "uploads/")):
                abort(404)
            target = (dist_dir / path).resolve() if path else (dist_dir / "index.html")
            if path and target.is_file() and str(target).startswith(str(dist_dir.resolve())):
                return send_from_directory(dist_dir, path)
            return send_from_directory(dist_dir, "index.html")

    @app.errorhandler(HTTPException)
    def handle_http_err(err: HTTPException):
        return jsonify({"error": err.description or "Request error"}), err.code or 400

    @app.errorhandler(Exception)
    def handle_unexpected_err(_err: Exception):
        app.logger.exception("Unhandled error while serving request")
        return jsonify({"error": "Something went wrong on the server. Please try again."}), 500

    with app.app_context():
        db.create_all()
        ensure_seed_data()

    return app
