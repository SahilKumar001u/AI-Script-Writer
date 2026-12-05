"""Record which AI produced each script version and evaluation.

Revision ID: a1c2e3f4b5d6
Revises: 6484a3681cc9
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a1c2e3f4b5d6"
down_revision: Union[str, None] = "6484a3681cc9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("script_versions", sa.Column("generated_by", sa.String(length=120), nullable=True))
    op.add_column("script_evaluations", sa.Column("generated_by", sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column("script_evaluations", "generated_by")
    op.drop_column("script_versions", "generated_by")
