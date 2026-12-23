"""Update the original seeded gift description for the new brand."""
from alembic import op
import sqlalchemy as sa

revision="003"
down_revision="002"
branch_labels=None
depends_on=None

def upgrade():
    products=sa.table("products",sa.column("description",sa.Text))
    op.get_bind().execute(products.update().where(
        products.c.description=="Персональный сюрприз от создателя ЛавЗона."
    ).values(description="Персональный сюрприз от создателя ЛавBerries."))

def downgrade():
    products=sa.table("products",sa.column("description",sa.Text))
    op.get_bind().execute(products.update().where(
        products.c.description=="Персональный сюрприз от создателя ЛавBerries."
    ).values(description="Персональный сюрприз от создателя ЛавЗона."))
