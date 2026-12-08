"""Add RBAC roles, broker_sellers, broker_leads, and area_insights

Revision ID: 0002_roles
Revises: 0001_initial_schema
Create Date: 2026-12-08
"""

import sqlalchemy as sa
from alembic import op

revision = "0002_roles"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    user_cols = {c["name"] for c in inspector.get_columns("users")}
    with op.batch_alter_table("users") as batch_op:
        if "role" not in user_cols:
            batch_op.add_column(
                sa.Column("role", sa.String(length=32), nullable=False, server_default="SELLER")
            )
            batch_op.create_index("ix_users_role", ["role"])
        if "assigned_area" not in user_cols:
            batch_op.add_column(
                sa.Column("assigned_area", sa.String(length=160), nullable=False, server_default="")
            )
        if "is_verified_expert" not in user_cols:
            batch_op.add_column(
                sa.Column("is_verified_expert", sa.Boolean(), nullable=False, server_default=sa.false())
            )

    # Backfill existing users cleanly
    op.execute(sa.text("UPDATE users SET role = 'ADMIN' WHERE is_platform_admin = true"))
    op.execute(sa.text("UPDATE users SET role = 'SELLER' WHERE role IS NULL OR role = ''"))

    existing_tables = set(inspector.get_table_names())
    if "broker_sellers" not in existing_tables:
        op.create_table(
            "broker_sellers",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("broker_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("business_id", sa.Integer(), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="active"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("broker_user_id", "business_id", name="uq_broker_seller"),
        )
        op.create_index("ix_broker_sellers_broker_user_id", "broker_sellers", ["broker_user_id"])
        op.create_index("ix_broker_sellers_business_id", "broker_sellers", ["business_id"])

    if "broker_leads" not in existing_tables:
        op.create_table(
            "broker_leads",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("broker_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("business_id", sa.Integer(), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
            sa.Column("lead_name", sa.String(length=140), nullable=False),
            sa.Column("contact_masked", sa.String(length=120), nullable=False, server_default=""),
            sa.Column("interest_note", sa.Text(), nullable=False, server_default=""),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="new"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_broker_leads_scope", "broker_leads", ["broker_user_id", "business_id"])

    if "area_insights" not in existing_tables:
        op.create_table(
            "area_insights",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("author_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("area_name", sa.String(length=160), nullable=False),
            sa.Column("category", sa.String(length=48), nullable=False, server_default="demand_trend"),
            sa.Column("title", sa.String(length=200), nullable=False),
            sa.Column("summary", sa.Text(), nullable=False),
            sa.Column("pricing_note", sa.String(length=255), nullable=False, server_default=""),
            sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_area_insights_author_user_id", "area_insights", ["author_user_id"])
        op.create_index("ix_area_insights_area", "area_insights", ["area_name", "category"])


def downgrade() -> None:
    op.drop_table("area_insights")
    op.drop_table("broker_leads")
    op.drop_table("broker_sellers")
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("is_verified_expert")
        batch_op.drop_column("assigned_area")
        batch_op.drop_column("role")
