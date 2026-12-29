"""Create persistent replay payments and alert cases."""

import sqlalchemy as sa
from alembic import op

revision = "0001_replay"
down_revision = None


def upgrade():
    op.create_table(
        "replay_payments",
        sa.Column("event_id", sa.String(48), primary_key=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("sender", sa.String(48), nullable=False),
        sa.Column("recipient", sa.String(48), nullable=False),
        sa.Column("channel", sa.String(16), nullable=False),
        sa.Column("amount_minor", sa.Integer(), nullable=False),
        sa.Column("risk_score", sa.Integer(), nullable=False),
        sa.Column("rules_version", sa.String(24), nullable=False),
        sa.Column("rule_hits", sa.JSON(), nullable=False),
        sa.CheckConstraint("amount_minor > 0", name="ck_replay_payment_amount"),
        sa.CheckConstraint("risk_score between 0 and 100", name="ck_replay_payment_score"),
    )
    op.create_table(
        "replay_cases",
        sa.Column("event_id", sa.String(48), sa.ForeignKey("replay_payments.event_id"), primary_key=True),
        sa.Column("opened_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("decision", sa.String(16)),
        sa.Column("notes", sa.String(500)),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "(decision IS NULL AND reviewed_at IS NULL AND notes IS NULL) OR "
            "(decision IN ('dismissed', 'escalated') AND decision IS NOT NULL "
            "AND reviewed_at IS NOT NULL AND notes IS NOT NULL)",
            name="ck_replay_case_review",
        ),
    )


def downgrade():
    op.drop_table("replay_cases")
    op.drop_table("replay_payments")
