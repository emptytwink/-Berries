"""Add isolated game content and progress."""
from alembic import op
import sqlalchemy as sa

revision="004"
down_revision="003"
branch_labels=None
depends_on=None

def upgrade():
    op.create_table("game_content",
        sa.Column("id",sa.String(80),primary_key=True),
        sa.Column("content",sa.JSON(),nullable=False))
    op.create_table("game_progress",
        sa.Column("id",sa.Integer(),primary_key=True),
        sa.Column("user_id",sa.Integer(),sa.ForeignKey("users.id"),nullable=False),
        sa.Column("chapter",sa.String(80),nullable=False),
        sa.Column("sandbox",sa.Boolean(),nullable=False),
        sa.Column("version",sa.Integer(),nullable=False),
        sa.Column("state",sa.JSON(),nullable=False),
        sa.UniqueConstraint("user_id","chapter","sandbox"))
    op.create_index("ix_game_progress_user_id","game_progress",["user_id"])

def downgrade():
    op.drop_table("game_progress")
    op.drop_table("game_content")
