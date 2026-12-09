"""add exercise_type, dimension_scores, and suggested_improvement

Revision ID: 0007_exercise_types
Revises: 0006_overall_message
Create Date: 2026-12-09 05:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0007_exercise_types'
down_revision: Union[str, Sequence[str], None] = '0006_overall_message'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'topics',
        sa.Column('exercise_type', sa.String(length=32), nullable=False, server_default='timed_speaking'),
    )
    op.create_index('ix_topics_exercise_type', 'topics', ['exercise_type'], unique=False)

    op.add_column(
        'speech_evaluations',
        sa.Column('exercise_type', sa.String(length=32), nullable=False, server_default='timed_speaking'),
    )
    op.create_index('ix_speech_evaluations_exercise_type', 'speech_evaluations', ['exercise_type'], unique=False)
    op.add_column(
        'speech_evaluations',
        sa.Column('dimension_scores', sa.JSON(), nullable=False, server_default='[]'),
    )
    op.add_column(
        'speech_evaluations',
        sa.Column('suggested_improvement', sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column('speech_evaluations', 'suggested_improvement')
    op.drop_column('speech_evaluations', 'dimension_scores')
    op.drop_index('ix_speech_evaluations_exercise_type', table_name='speech_evaluations')
    op.drop_column('speech_evaluations', 'exercise_type')

    op.drop_index('ix_topics_exercise_type', table_name='topics')
    op.drop_column('topics', 'exercise_type')
