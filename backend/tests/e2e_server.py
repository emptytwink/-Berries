"""Isolated browser-test server. Never imported by the application or Docker image."""
import os
import secrets
import time
from types import SimpleNamespace
from pathlib import Path
from fastapi import Header, HTTPException

if os.getenv("E2E_ISOLATED")!="1" or not os.getenv("E2E_CLOCK_TOKEN"):
    raise RuntimeError("Explicit isolated test environment required")
url=os.environ.get("DATABASE_URL","")
if not url.startswith("sqlite:///") or "lavberries-e2e-" not in Path(url[10:]).name:
    raise RuntimeError("Use a dedicated lavberries-e2e-*.db SQLite database")

from app.main import app
from app.db import Base, engine, Session, begin_write
from app.models import User
from app.passwords import PasswordHasher
from app.services import change_wallet
from app import game_engine, game_routes

Base.metadata.create_all(engine)
if os.getenv("E2E_ADMIN_EMAIL") and os.getenv("E2E_ADMIN_PASSWORD"):
    with Session.begin() as db:
        begin_write(db)
        db.add(User(email=os.environ["E2E_ADMIN_EMAIL"], name="Тестовый администратор",
                    password=PasswordHasher().hash(os.environ["E2E_ADMIN_PASSWORD"]), admin=True))
offset=0
clock=SimpleNamespace(time=lambda:time.time()+offset)
game_engine.time=clock
game_routes.time=clock

def authorize(token):
    if not secrets.compare_digest(token or "",os.environ["E2E_CLOCK_TOKEN"]):
        raise HTTPException(403)

@app.post("/__test__/user")
def user(x_test_token:str|None=Header(default=None)):
    authorize(x_test_token)
    email="e2e-"+secrets.token_hex(8)+"@test.local"
    password=secrets.token_urlsafe(20)
    with Session.begin() as db:
        begin_write(db)
        u=User(email=email,name="Оля",password=PasswordHasher().hash(password),admin=False)
        db.add(u);db.flush()
        change_wallet(db,u.id,100,"Стартовый баланс","initial",f"initial:{u.id}")
    return {"email":email,"password":password}

@app.post("/__test__/advance")
def advance(seconds:int,x_test_token:str|None=Header(default=None)):
    global offset
    authorize(x_test_token)
    if not 0<=seconds<=86400: raise HTTPException(400)
    offset+=seconds
    return {"ok":True}
