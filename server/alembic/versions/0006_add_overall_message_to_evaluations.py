"""add overall_message column to speech_evaluations

Revision ID: 0006_overall_message
Revises: 0005_transcript_analysis
Create Date: 2026-11-27 18:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0006_overall_message'
down_revision: Union[str, Sequence[str], None] = '0005_transcript_analysis'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'speech_evaluations',
        sa.Column('overall_message', sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column('speech_evaluations', 'overall_message')
