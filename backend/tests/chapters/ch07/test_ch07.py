from dataclasses import replace
from types import SimpleNamespace
import time

import pytest
from app.chapters.ch07.module import CHAPTER
from app.chapters.ch07.puzzles import project
from app.game_engine import correct, validate_chapter


def test_contract_and_projections():
    ch=CHAPTER.chapter
    validate_chapter(ch, CHAPTER)
    assert (CHAPTER.slug, CHAPTER.number, CHAPTER.previous, ch.id, ch.title) == (
        "ch07", 7, "ch06", "ch07", "Последние минуты")
    assert not ch.published and ch.wait_seconds == 86400
    assert ch.waits[0].seconds == 86400
    assert CHAPTER.transition_requires == ("w:ch07-copies",)
    assert len(ch.puzzles)==7
    for p in ch.puzzles:
        assert correct(p,p.answer,CHAPTER)
        assert not correct(p,p.answer[:-1],CHAPTER)
        assert not correct(p,"wrong",CHAPTER)
        public=project(p).model_dump()
        assert "answer" not in public and "hints" not in public
    assert "p:ch07-plan" not in ch.finish
    assert "p:ch07-classify" not in ch.finish


@pytest.fixture
def player(seed,monkeypatch):
    from app import game_engine, game_routes
    from app.db import Session
    from app.models import GameProgress
    from conftest import client_for
    previous=replace(CHAPTER,slug="ch06",number=6,previous=None,transition_requires=(),
        chapter=CHAPTER.chapter.model_copy(update={"id":"ch06","published":True}))
    published=replace(CHAPTER,chapter=CHAPTER.chapter.model_copy(update={"published":True}))
    registry={"ch06":previous,"ch07":published}
    monkeypatch.setattr(game_engine,"chapters",lambda:registry)
    monkeypatch.setattr(game_routes,"chapters",lambda:registry)
    state=game_engine.initial(previous.chapter)
    state.update(tokens=previous.chapter.finish,started_at=time.time()-90000)
    with Session.begin() as db:
        db.add(GameProgress(user_id=1,chapter="ch06",sandbox=False,version=0,state=state))
    client=client_for(1)
    class Player:
        base="/api/v1/game/ch07"
        def __init__(self):
            self.game=client.get(self.base).json()
        def action(self,kind,target="",**extra):
            r=client.post(self.base+"/action",json=dict(kind=kind,target="ch07-"+target,
                version=self.game["version"],**extra))
            if r.status_code==200: self.game=r.json()["game"]
            return r
        def ok(self,kind,target="",**extra):
            r=self.action(kind,target,**extra)
            assert r.status_code==200,r.text
        def click(self,target):
            self.ok("interact",target)
        def solve(self,target,answer):
            self.click(target)
            self.ok("solve",target,answer=answer)
        def restore(self):
            self.game=client.get(self.base).json()
        def balance(self):
            return client.get("/api/v1/me").json()["balance"]
    return Player(),client


def reach_transfer(p):
    p.click("brief")
    p.ok("interact","to-entrance")
    p.solve("journal",["j4","j1","j7","j5","j2"])
    p.click("arrival")
    p.ok("interact","entrance-hall")
    p.ok("interact","to-corridor")
    p.click("clara")
    p.ok("interact","corridor-gallery")
    p.click("morel")
    p.click("alibi-statement")
    p.click("porter-log")
    p.solve("alibi",["morel","conflict","limited"])
    p.ok("interact","gallery-niche")
    p.click("paper")
    p.solve("note",["n2","n1","n6","n5","n4","n8"])
    p.ok("interact","niche-inspector")


def test_main_path_wait_and_optional_after_transfer(player,monkeypatch):
    from app import game_engine
    p,client=player
    assert p.action("interact","transfer").status_code==403
    reach_transfer(p)
    p.click("timeline")
    public=p.game["active"]["puzzle"]
    assert "answer" not in public and "answer" not in public["data"]
    assert p.action("solve","timeline",answer=["e3"]).status_code==400
    p.ok("solve","timeline",answer=["e3","e1","e4","e6","e7","porter","morel","arrival","clara","call"])
    p.solve("transfer",["porter","morel","arrival","clara","call","note",
                        "ready","location","arrived","sound","called","intent"])
    assert p.game["finished"] and not p.game["ready"]
    assert p.game["stars"]==[0] and p.balance()==120
    end=p.game["waits"][0]["ends_at"]
    p.restore()
    assert p.game["waits"][0]["ends_at"]==end
    p.ok("interact","inspector-niche")
    p.ok("interact","niche-gallery")
    p.ok("interact","gallery-corridor")
    p.solve("plan",["bend","gallery","heard","blocked"])
    p.ok("interact","corridor-gallery")
    p.ok("interact","gallery-niche")
    p.ok("interact","niche-inspector")
    p.solve("classify",["reported","seen","guess","heard","seen","reported","heard","guess","reported","seen"])
    assert p.game["stars"]==[0,1,2] and p.balance()==140
    monkeypatch.setattr(game_engine,"time",SimpleNamespace(time=lambda:end+1))
    p.restore()
    assert p.game["ready"] and not p.game["waits"]
    p.ok("depart")
    p.restore()
    assert p.balance()==140


def test_invalid_answers_and_versions(player):
    p,client=player
    p.click("brief")
    p.ok("interact","to-entrance")
    p.click("journal")
    version=p.game["version"]
    assert p.action("solve","journal",answer=["j4","j7","j1","j5","j2"]).status_code==400
    p.ok("solve","journal",answer=["j4","j1","j7","j5","j2"])
    stale=client.post(p.base+"/action",json=dict(kind="solve",target="ch07-journal",
        version=version,answer=["j4","j1","j7","j5","j2"]))
    assert stale.status_code==409
