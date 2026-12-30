from dataclasses import replace
from types import SimpleNamespace
import time

import pytest
from app.chapters.ch08.module import CHAPTER
from app.game_engine import validate_chapter, correct, view, initial


def test_contract_and_answers():
    ch = CHAPTER.chapter
    validate_chapter(ch, CHAPTER)
    assert (CHAPTER.slug, CHAPTER.number, CHAPTER.previous, ch.id) == ("ch08", 8, "ch07", "ch08")
    assert ch.wait_seconds == 86400 and not ch.published
    assert len(ch.scenes) == 6 and len(ch.puzzles) == 7
    assert ch.star_requirements[1:] == [["p:ch08-alias"], ["p:ch08-route"]]
    for p in ch.puzzles:
        assert correct(p, p.answer, CHAPTER)
        assert not correct(p, p.answer[:-1], CHAPTER)
        assert not correct(p, "wrong", CHAPTER)
        for i in range(len(p.answer)):
            altered = list(p.answer)
            altered[i] = "wrong"
            assert not correct(p, altered, CHAPTER)


@pytest.fixture
def player(seed, monkeypatch):
    from app import game_engine, game_routes
    from app.db import Session
    from app.models import GameProgress
    from conftest import client_for
    previous = replace(CHAPTER, slug="ch07", number=7, previous=None,
        chapter=CHAPTER.chapter.model_copy(update={"id":"ch07", "published":True, "wait_seconds":0}))
    published = replace(CHAPTER, chapter=CHAPTER.chapter.model_copy(update={"published":True}))
    registry = {"ch07":previous, "ch08":published}
    monkeypatch.setattr(game_engine, "chapters", lambda: registry)
    monkeypatch.setattr(game_routes, "chapters", lambda: registry)
    state = initial(previous.chapter)
    state.update(tokens=previous.chapter.finish, started_at=time.time()-10)
    with Session.begin() as db:
        db.add(GameProgress(user_id=1, chapter="ch07", sandbox=False, version=0, state=state))
    client = client_for(1)
    class Player:
        base = "/api/v1/game/ch08"
        def __init__(self):
            self.game = client.get(self.base).json()
        def action(self, kind, target="", **extra):
            r = client.post(self.base+"/action", json=dict(kind=kind, target=("ch08-"+target if target else ""),
                version=self.game["version"], **extra))
            if r.status_code == 200:
                self.game = r.json()["game"]
            return r
        def ok(self, kind, target="", **extra):
            r = self.action(kind, target, **extra)
            assert r.status_code == 200, r.text
        def click(self, target):
            self.ok("interact", target)
        def travel(self, target):
            self.click("go-"+target+("-"+self.game["scene"]["id"].removeprefix("ch08-") if target == "hotel" else ""))
        def talk(self, target, choice):
            self.click(target)
            self.ok("talk", target, choice=choice)
        def solve(self, target):
            self.click(target+"-board")
            p = next(p for p in CHAPTER.chapter.puzzles if p.id == "ch08-"+target)
            public = self.game["active"]["puzzle"]
            assert "answer" not in public and "answer" not in public["data"]
            assert self.action("solve", target+"-board", answer=["wrong"]).status_code == 400
            self.ok("solve", target+"-board", answer=p.answer)
        def reload(self):
            self.game = client.get(self.base).json()
        def balance(self):
            return client.get("/api/v1/me").json()["balance"]
    return Player(), client


def test_locked_board_points_to_missing_source(player):
    p, _ = player
    p.click("notice")
    p.travel("desk")
    board = next(o for o in p.game["scene"]["objects"] if o["id"] == "ch08-motive-board")
    assert not board["available"]
    assert "Читальный зал архива" in board["locked_hint"]
    assert "опись" in board["locked_hint"].lower()


def collect(p):
    p.click("notice")
    p.travel("counter")
    assert p.action("interact", "ledger").status_code == 403
    p.talk("laurent", "extract")
    for x in ["ledger","red","tag","train","request"]: p.click(x)
    p.talk("reno", "letter")
    p.travel("hotel")
    p.travel("archive")
    assert p.action("interact", "inventory").status_code == 403
    p.talk("russo", "copy")
    for x in ["inventory","receipt","family","signature","exhibit","other"]: p.click(x)
    p.travel("hotel")
    p.travel("office")
    for x in ["claim","morel","log","plan","otherWitness"]: p.click(x)
    p.travel("hotel")
    p.travel("gallery")
    for x in ["note","clara","hall","delorme"]: p.click(x)
    p.travel("hotel")
    p.travel("desk")
    p.click("editor")


def test_complete_wait_and_optional_stars(player, monkeypatch):
    from app import game_engine
    p, client = player
    collect(p)
    assert p.action("interact", "folder-board").status_code == 403
    p.solve("meeting")
    p.solve("motive")
    assert not p.game["finished"] and p.game["ends_at"] is None
    p.solve("opportunity")
    p.solve("origin")
    p.solve("alias")
    p.solve("route")
    p.solve("folder")
    assert not p.game["finished"] and p.game["ends_at"] is None
    p.travel("hotel")
    p.travel("office")
    p.click("transfer")
    assert p.game["finished"] and p.game["stars"] == [0,1,2]
    end = p.game["ends_at"]
    assert end - p.game["server_now"] == pytest.approx(86400, abs=3)
    assert p.balance() == 140
    assert p.action("depart").status_code == 400
    p.reload()
    assert p.game["ends_at"] == end
    monkeypatch.setattr(game_engine, "time", SimpleNamespace(time=lambda: end+1))
    p.reload()
    assert p.game["ready"]
    p.ok("depart")
    assert p.balance() == 140


def test_main_without_optional(player):
    p, _ = player
    collect(p)
    for name in ["motive","opportunity","meeting","folder"]: p.solve(name)
    p.travel("hotel")
    p.travel("office")
    p.click("transfer")
    assert p.game["stars"] == [0] and p.balance() == 120


def test_guidance_reaches_sources_before_each_board(player):
    p, _ = player
    opened = set()
    for _ in range(150):
        guide = p.game["guide"]
        if not guide:
            break
        assert not guide["waiting"] and guide["target"], guide
        target = guide["target"]
        obj = next(o for o in p.game["scene"]["objects"] if o["id"] == target)
        assert obj["available"], (guide, obj)
        short = target.removeprefix("ch08-")
        if obj["kind"] == "puzzle":
            name = short.removesuffix("-board")
            p.solve(name)
            opened.add(name)
        elif obj["kind"] == "talk":
            p.click(short)
            p.ok("talk", short, choice=p.game["active"]["choices"][0]["id"])
        else:
            p.click(short)
    else:
        pytest.fail("Подсказки зациклились")
    assert opened == {"motive", "opportunity", "meeting", "folder", "origin", "alias", "route"}
