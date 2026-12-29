"""Persist validated rows separately for each uploaded dataset."""

import sqlalchemy as sa
from alembic import op

from app.models.transaction import ActiveDataset, Dataset, Investigation

revision = "0002_dataset_rows"
down_revision = "0001_replay"


def upgrade():
    connection = op.get_bind()
    for model in (Dataset, ActiveDataset, Investigation):
        model.__table__.create(connection, checkfirst=True)
    op.create_table(
        "dataset_rows",
        sa.Column("dataset_id", sa.String(), sa.ForeignKey("datasets.dataset_id", ondelete="CASCADE"), primary_key=True),
        sa.Column("rows", sa.JSON(), nullable=False),
    )


def downgrade():
    op.drop_table("dataset_rows")
