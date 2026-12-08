import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app  # noqa: E402
from app.extensions import db  # noqa: E402
from app.models import User  # noqa: E402
from app.seed import run_seed  # noqa: E402

app = create_app({"SERVE_FRONTEND_DIST": False})

with app.app_context():
    if db.session.query(User.id).filter(User.email == "seller@demo").count() == 0:
        run_seed()
