"""Normalized Russian search names."""
from alembic import op
import sqlalchemy as sa

revision="002"
down_revision="001"
branch_labels=None
depends_on=None

def upgrade():
    op.add_column("products",sa.Column("search_name",sa.String(160),nullable=False,server_default=""))
    conn=op.get_bind()
    products=sa.table("products",sa.column("id",sa.Integer),sa.column("name",sa.String),sa.column("search_name",sa.String))
    for row in conn.execute(sa.select(products.c.id,products.c.name)):
        conn.execute(products.update().where(products.c.id==row.id).values(search_name=row.name.casefold()))

def downgrade():
    op.drop_column("products","search_name")
