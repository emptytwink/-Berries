import os, tempfile, uuid
from pathlib import Path
import pytest

temp = tempfile.TemporaryDirectory()
pg_engine=None
schema=None
if os.getenv("TEST_DATABASE_URL"):
    from sqlalchemy import create_engine, text
    from sqlalchemy.engine import make_url
    schema="lavzon_test_"+uuid.uuid4().hex
    pg_engine=create_engine(os.environ["TEST_DATABASE_URL"])
    with pg_engine.begin() as conn: conn.execute(text("CREATE SCHEMA "+schema))
    os.environ["DATABASE_URL"]=make_url(os.environ["TEST_DATABASE_URL"]).update_query_dict({"options":"-csearch_path="+schema}).render_as_string(hide_password=False)
else:
    os.environ["DATABASE_URL"]="sqlite:///"+str(Path(temp.name)/"test.db")
os.environ["UPLOAD_DIR"]=str(Path(temp.name)/"uploads")
from app.db import Base, engine, Session, begin_write
from app.models import *
from app.passwords import PasswordHasher
from app.services import change_wallet
from app.main import app
from fastapi.testclient import TestClient

@pytest.fixture
def seed():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with Session.begin() as db:
        begin_write(db)
        password=PasswordHasher().hash("test-password-12345")
        for i in range(1,4):
            db.add(User(id=i,email=f"u{i}@test.local",name=f"User {i}",password=password,admin=i==3))
        db.flush()
        change_wallet(db,1,100,"Старт","initial","initial:1")
        db.add(Product(id=1,name="Массаж",category="Забота",description="Отдых",price=40,image="/art/massage.svg"))
        db.add(Product(id=2,name="СПА",category="Премиум",description="Отдых",price=250,image="/art/spa.svg"))
        db.flush()
        db.add(Prize(id=1,name="СПА для двоих",kind="gift",product_id=2,description="Условия",position=1))
        db.add(Prize(id=2,name="50 ЛК",kind="coins",value=50,description="Условия",position=2))
        db.flush()
        db.add(Assignment(user_id=1,prize_id=1,sequence=1))
        db.add(Coupon(user_id=1,name="Скидка",percent=50,expires=now()+__import__('datetime').timedelta(days=2)))
    yield

def pytest_sessionfinish(session, exitstatus):
    engine.dispose()
    if pg_engine:
        with pg_engine.begin() as conn: conn.execute(text("DROP SCHEMA "+schema+" CASCADE"))
        pg_engine.dispose()
    temp.cleanup()

def client_for(i):
    client=TestClient(app)
    assert client.post("/api/v1/auth/login",json={"email":f"u{i}@test.local","password":"test-password-12345"}).status_code==200
    me=client.get("/api/v1/me").json()
    client.headers["X-CSRF-Token"]=me["csrf"]
    return client
