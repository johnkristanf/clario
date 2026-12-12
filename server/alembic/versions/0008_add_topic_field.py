"""add topic field column

Revision ID: 0008_topic_field
Revises: 0007_exercise_types
Create Date: 2026-12-12 03:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0008_topic_field'
down_revision: Union[str, Sequence[str], None] = '0007_exercise_types'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'topics',
        sa.Column('field', sa.String(length=64), nullable=True),
    )
    op.create_index('ix_topics_field', 'topics', ['field'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_topics_field', table_name='topics')
    op.drop_column('topics', 'field')
