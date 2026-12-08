"""Initial MarketMate AI schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-07
"""

from alembic import op

import app.models  # noqa: F401
from app.extensions import db

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    db.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    db.metadata.drop_all(bind=bind)
