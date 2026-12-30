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

fixture_numbers = [int(n) for n in os.getenv("E2E_FIXTURE_CHAPTERS", "").split(",") if n]
fixture_target = os.getenv("E2E_FIXTURE_TARGET")
if fixture_numbers or fixture_target:
    from chapter_fixtures import install_test_chapters
    install_test_chapters(fixture_numbers, integration=os.getenv("E2E_FIXTURE_INTEGRATION") == "1",
                          target=int(fixture_target) if fixture_target else None)

if os.getenv("E2E_FIXTURE_PUBLISH_ALL") == "1":
    from dataclasses import replace
    from app import chapter_registry
    registry = {slug: replace(spec, chapter=spec.chapter.model_copy(update={"published": True}))
                for slug, spec in chapter_registry.chapters().items()}
    chapter_registry.chapters = lambda: registry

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


if fixture_numbers or fixture_target:
    @app.post("/__test__/prepare-chapter")
    def prepare_chapter(email: str, number: int, x_test_token: str | None = Header(default=None)):
        """Seed predecessor progress in this private SQLite database only."""
        from app.chapter_registry import chapters
        from app.models import GameProgress
        from sqlalchemy import select
        authorize(x_test_token)
        registry = chapters()
        target = next((s for s in registry.values() if s.number == number), None)
        if not target or not 1 <= number <= 9: raise HTTPException(404)
        chain = []
        previous = target.previous
        while previous:
            spec = registry.get(previous)
            if not spec or spec.number != number - len(chain) - 1: raise HTTPException(409)
            chain.append(spec)
            previous = spec.previous
        with Session.begin() as db:
            begin_write(db)
            user = db.scalar(select(User).where(User.email == email))
            if not user: raise HTTPException(404)
            now = clock.time()
            for spec in reversed(chain):
                ch = spec.chapter
                row = db.scalar(select(GameProgress).where(GameProgress.user_id == user.id,
                    GameProgress.chapter == ch.id, GameProgress.sandbox == False))
                if row: raise HTTPException(409, "Use a fresh test user")
                state = game_engine.initial(ch)
                state["tokens"] = sorted(set(ch.finish) | set(spec.transition_requires) |
                    {token for wait in ch.waits for token in wait.starts})
                state["started"] = True
                state["started_at"] = now - ch.wait_seconds - 1
                state["waits"] = {w.id: now - w.seconds - 1 for w in ch.waits}
                game_engine.update_waits(ch, state, now)
                db.add(GameProgress(user_id=user.id, chapter=ch.id, sandbox=False, version=0, state=state))
        return {"ok": True}
