.PHONY: seed migrate test build

seed:
	cd backend && python -m app.seed

migrate:
	cd backend && alembic upgrade head

test:
	cd backend && pytest -v
	cd frontend && npm test

build:
	cd frontend && npm run build
