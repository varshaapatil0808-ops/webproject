"""Add pgvector RAG embeddings and recommendation cache tables

Revision ID: 0003_rag_embeddings
Revises: 0002_roles
Create Date: 2026-12-08
"""

import sqlalchemy as sa
from alembic import op

revision = "0003_rag_embeddings"
down_revision = "0002_roles"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    dialect = bind.dialect.name
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if dialect == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    if "rag_embeddings" not in tables:
        op.create_table(
            "rag_embeddings",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("source_type", sa.String(length=32), nullable=False),
            sa.Column("source_id", sa.Integer(), nullable=False),
            sa.Column("business_id", sa.Integer(), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=True),
            sa.Column("title", sa.String(length=200), nullable=False),
            sa.Column("content_text", sa.Text(), nullable=False),
            sa.Column("area_name", sa.String(length=160), nullable=False, server_default=""),
            sa.Column("category", sa.String(length=100), nullable=False, server_default=""),
            sa.Column("popularity_score", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("embedding_json", sa.JSON(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("source_type", "source_id", name="uq_rag_source"),
        )
        op.create_index("ix_rag_source", "rag_embeddings", ["source_type", "source_id"])
        op.create_index("ix_rag_embeddings_business_id", "rag_embeddings", ["business_id"])
        if dialect == "postgresql":
            op.execute("ALTER TABLE rag_embeddings ADD COLUMN embedding_vec vector(64)")

    if "rag_cache" not in tables:
        op.create_table(
            "rag_cache",
            sa.Column("cache_key", sa.String(length=180), primary_key=True),
            sa.Column("payload_json", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )


def downgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    if "rag_cache" in tables:
        op.drop_table("rag_cache")
    if "rag_embeddings" in tables:
        op.drop_table("rag_embeddings")
