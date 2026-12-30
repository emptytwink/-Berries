from dataclasses import replace
from types import SimpleNamespace
import time

import pytest
from app.chapters.ch06.module import CHAPTER
from app.game_engine import validate_chapter, correct


def test_contract_and_private_answers():
    ch = CHAPTER.chapter
    validate_chapter(ch, CHAPTER)
    assert (CHAPTER.slug, CHAPTER.previous, ch.id, ch.published) == ("ch06", "ch05", "ch06", False)
    assert ch.wait_seconds == 0 and ch.waits[0].seconds == 86400
    for puzzle in ch.puzzles:
        if puzzle.kind == "ch06-compare" and puzzle.config["public"]["feature"] != "painting":
            pts = {"lighthouse": ["a:0,1","b:2,1"], "shore":["a:1,1","b:1,1"], "boat":["a:2,1","b:0,1"]}
            answer = [puzzle.answer[0], *pts[puzzle.config["public"]["feature"]], *puzzle.answer[1:]]
            assert correct(puzzle, answer, CHAPTER)
        else:
            assert correct(puzzle, puzzle.answer, CHAPTER)
        assert not correct(puzzle, "wrong", CHAPTER)
        if isinstance(puzzle.answer, list):
            assert not correct(puzzle, puzzle.answer[:-1], CHAPTER)
    assert "p:ch06-frame" not in ch.finish
    assert "p:ch06-receipt" not in ch.finish


def test_comparison_and_frame_reject_false_evidence():
    puzzles = {p.id: p for p in CHAPTER.chapter.puzzles}
    light = puzzles["ch06-lighthouse"]
    answer = ["a","a:0,1","b:2,1","На левом мысе","На правом мысе"]
    assert correct(light, answer, CHAPTER)
    for index in range(len(answer)):
        wrong=answer.copy()
        wrong[index]="b:1,2" if index in (1,2) else "wrong"
        assert not correct(light, wrong, CHAPTER)
    frame=puzzles["ch06-frame"]
    assert correct(frame, ["tl:tl:0","tr:tr:0","bl:bl:0","br:br:0"], CHAPTER)
    assert not correct(frame, ["tl:tl:90","tr:tr:0","bl:bl:0","br:br:0"], CHAPTER)


@pytest.fixture
def player(seed, monkeypatch):
    from app import game_engine, game_routes
    from app.db import Session
    from app.models import GameProgress
    from conftest import client_for
    previous = replace(CHAPTER, slug="ch05", number=5, previous=None,
        chapter=CHAPTER.chapter.model_copy(update={"id":"ch05", "published":True}))
    registry = {"ch05":previous, "ch06":CHAPTER}
    monkeypatch.setattr(game_engine, "chapters", lambda: registry)
    monkeypatch.setattr(game_routes, "chapters", lambda: registry)
    state = game_engine.initial(previous.chapter)
    state.update(tokens=previous.chapter.finish, started_at=time.time()-10)
    with Session.begin() as db:
        db.add(GameProgress(user_id=1, chapter="ch05", sandbox=False, version=0, state=state))
    # The published flag is enabled only in this isolated test.
    published = replace(CHAPTER, chapter=CHAPTER.chapter.model_copy(update={"published":True}))
    registry["ch06"] = published
    client = client_for(1)
    class Player:
        base = "/api/v1/game/ch06"
        def __init__(self):
            self.game = client.get(self.base).json()
        def action(self, kind, target="", **extra):
            response = client.post(self.base+"/action", json=dict(kind=kind, target="ch06-"+target,
                version=self.game["version"], **extra))
            if response.status_code == 200:
                self.game = response.json()["game"]
            return response
        def ok(self, kind, target="", **extra):
            response = self.action(kind, target, **extra)
            assert response.status_code == 200, response.text
        def click(self, target):
            self.ok("interact", target)
        def solve(self, target, answer):
            self.click(target)
            self.ok("solve", target, answer=answer)
        def restore(self):
            self.game = client.get(self.base).json()
        def balance(self):
            return client.get("/api/v1/me").json()["balance"]
    return Player(), client


def reach_mark(p):
    p.click("journal")
    p.ok("interact", "enter")
    p.click("curator")
    p.ok("talk", "curator", choice="inspect")
    p.click("inventory")
    p.ok("interact", "gallery-paint")
    p.click("lighthouse-object")
    assert "answer" not in p.game["active"]["puzzle"]
    assert p.action("solve", "lighthouse-object", answer=["b","На левом мысе","На правом мысе"]).status_code == 400
    p.ok("solve", "lighthouse-object", answer=["a","a:0,1","b:2,1","На левом мысе","На правом мысе"])
    p.click("shore-object")
    assert p.action("solve", "shore-object", answer=["a","Прямой берег","Плавная дуга"]).status_code == 400
    p.ok("solve", "shore-object", answer=["a","a:1,1","b:1,1","Плавная дуга","Прямой берег"])
    p.solve("boat-object", ["a","a:2,1","b:0,1","Справа","Слева"])
    p.solve("painting-object", ["a"])
    p.ok("interact", "painting-back")
    assert p.action("interact", "mark-object").status_code == 403
    p.click("plate")
    p.click("mark-object")


def reach_request(p):
    reach_mark(p)
    assert p.action("solve", "mark-object", answer="Л-28-41").status_code == 400
    assert p.action("solve", "mark-object", answer="Л-28-14").status_code == 400
    p.ok("brush", "mark", answer=[str(i) for i in range(20)])
    p.ok("solve", "mark-object", answer="Л-28-14")
    p.ok("interact", "reverse-gallery")
    p.click("curator")
    p.ok("talk", "curator", choice="photo")


def test_brush_coverage_is_private_persistent_and_validated(player):
    p, client = player
    assert p.action("brush", "mark", answer=["6"]).status_code == 403
    reach_mark(p)
    brush = p.game["active"]["puzzle"]["brush"]
    assert brush == {"columns": 5, "rows": 4, "cleared": [], "complete": False}
    for bad in ([], ["20"], ["-1"], ["06"], ["1", "x"], "6"):
        assert p.action("brush", "mark", answer=bad).status_code == 400
    p.ok("brush", "mark", answer=["6", "7", "8", "6"])
    assert p.game["active"]["puzzle"]["brush"]["cleared"] == [6, 7, 8]
    assert "inscription" not in p.game["active"]["puzzle"]["brush"]
    p.restore()
    assert p.game["active"]["puzzle"]["brush"]["cleared"] == [6, 7, 8]
    version = p.game["version"]
    p.ok("brush", "mark", answer=["11", "12", "13"])
    brush = p.game["active"]["puzzle"]["brush"]
    assert brush["complete"] and brush["inscription"] == "Л-28-14"
    stale = client.post(p.base+"/action", json={"kind":"brush", "target":"ch06-mark",
        "answer":["0"], "version":version})
    assert stale.status_code == 409
    p.ok("solve", "mark-object", answer="Л-28-14")
    assert p.action("brush", "mark", answer=["0"]).status_code == 403


def test_wait_restore_main_without_optional_and_single_award(player, monkeypatch):
    from app import game_engine
    p, client = player
    reach_request(p)
    end = p.game["waits"][0]["ends_at"]
    assert p.game["ends_at"] is None
    assert p.action("interact", "gallery-photo").status_code == 403
    p.restore()
    assert p.game["waits"][0]["ends_at"] == end
    monkeypatch.setattr(game_engine, "time", SimpleNamespace(time=lambda: end+1))
    p.restore()
    p.ok("interact", "gallery-photo")
    p.click("photo")
    p.click("old-mark")
    p.click("proof-object")
    assert p.action("solve", "proof-object", answer=["details","same"]).status_code == 400
    version = p.game["version"]
    p.ok("solve", "proof-object", answer=["details","modern","old","inventory","same"])
    assert p.game["stars"] == [0] and p.game["finished"] and p.balance() == 120
    assert p.game["ends_at"] == end+1
    stale = client.post(p.base+"/action", json={"kind":"solve","target":"ch06-proof-object",
        "version":version,"answer":["details","modern","old","inventory","same"]})
    assert stale.status_code == 409
    p.restore()
    p.ok("depart")
    assert p.balance() == 120


def test_optional_frame_and_receipt_award_once(player, monkeypatch):
    from app import game_engine
    p, _ = player
    reach_request(p)
    p.ok("interact", "gallery-work")
    p.solve("receipts", ["frame-1931","replacement"])
    p.ok("interact", "work-gallery")
    end = p.game["waits"][0]["ends_at"]
    monkeypatch.setattr(game_engine, "time", SimpleNamespace(time=lambda: end+1))
    p.restore()
    p.ok("interact", "gallery-photo")
    p.click("photo")
    p.solve("frame-object", ["tl:tl:0","tr:tr:0","bl:bl:0","br:br:0"])
    p.click("old-mark")
    p.solve("proof-object", ["details","modern","old","inventory","same"])
    assert p.game["stars"] == [0,1,2] and p.balance() == 140
    p.restore()
    assert p.balance() == 140
