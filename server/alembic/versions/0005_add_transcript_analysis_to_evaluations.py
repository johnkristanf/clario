"""add transcript_analysis column to speech_evaluations

Revision ID: 0005_transcript_analysis
Revises: 0004_speech_evaluations
Create Date: 2026-11-27 11:38:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0005_transcript_analysis'
down_revision: Union[str, Sequence[str], None] = '0004_speech_evaluations'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'speech_evaluations',
        sa.Column('transcript_analysis', sa.JSON(), server_default='[]', nullable=False),
    )


def downgrade() -> None:
    op.drop_column('speech_evaluations', 'transcript_analysis')
