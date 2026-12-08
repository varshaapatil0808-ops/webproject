import time

from app import create_app
from app.services.jobs import process_pending_jobs


def run_worker():
    app = create_app()
    with app.app_context():
        while True:
            processed = process_pending_jobs(limit=10)
            time.sleep(1 if processed > 0 else 3)


if __name__ == "__main__":
    run_worker()
