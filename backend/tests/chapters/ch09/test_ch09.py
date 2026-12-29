from dataclasses import replace
import time

import pytest
from app.chapters.ch09.module import CHAPTER
from app.game_engine import validate_chapter, correct


def test_contract_and_answers():
    ch = CHAPTER.chapter
    validate_chapter(ch, CHAPTER)
    assert (CHAPTER.slug, CHAPTER.previous, ch.id, ch.wait_seconds) == ("ch09", "ch08", "ch09", 0)
    assert not ch.published and not ch.waits
    assert len(ch.puzzles) == 8
    for puzzle in ch.puzzles:
        assert correct(puzzle, puzzle.answer, CHAPTER)
        assert not correct(puzzle, ["wrong"], CHAPTER)
    assert ch.star_requirements == [["p:ch09-final"], ["p:ch09-traces"], ["p:ch09-history"]]
    assert all("traces" not in t and "history" not in t for t in ch.finish)


@pytest.fixture
def player(seed, monkeypatch):
    from app import chapter_registry, game_routes, game_engine
    from app.db import Session
    from app.models import GameProgress
    from conftest import client_for
    previous = replace(CHAPTER, slug="ch08", number=8, previous=None,
        chapter=CHAPTER.chapter.model_copy(update={"id":"ch08", "published":True}))
    current = replace(CHAPTER, chapter=CHAPTER.chapter.model_copy(update={"published":True}))
    registry = {"ch08":previous, "ch09":current}
    monkeypatch.setattr(chapter_registry, "chapters", lambda: registry)
    monkeypatch.setattr(game_routes, "chapters", lambda: registry)
    monkeypatch.setattr(game_engine, "chapters", lambda: registry)
    state = game_engine.initial(previous.chapter)
    state.update(tokens=previous.chapter.finish, started_at=time.time()-10)
    with Session.begin() as db:
        db.add(GameProgress(user_id=1, chapter="ch08", sandbox=False, version=0, state=state))
    client = client_for(1)

    class Player:
        def __init__(self):
            self.game = client.get("/api/v1/game/ch09").json()

        def action(self, kind, target="", **extra):
            response = client.post("/api/v1/game/ch09/action", json={
                "kind":kind, "target":"ch09-"+target, "version":self.game["version"], **extra})
            if response.status_code == 200:
                self.game = response.json()["game"]
            return response

        def click(self, target):
            response = self.action("interact", target)
            assert response.status_code == 200, response.text

        def solve(self, name):
            self.click(name+"-object")
            answer = next(p.answer for p in CHAPTER.chapter.puzzles if p.id == "ch09-"+name)
            response = self.action("solve", name+"-object", answer=answer)
            assert response.status_code == 200, response.text

        def balance(self):
            return client.get("/api/v1/me").json()["balance"]

    return Player(), client


def meeting(p):
    p.click("arrival")
    p.click("enter")
    p.click("table")
    p.click("meeting")


def test_main_partial_and_optional_after_finish(player):
    p, client = player
    assert p.action("interact", "final-object").status_code == 403
    meeting(p)
    assert p.action("interact", "admission").status_code == 403
    assert p.action("interact", "final-object").status_code == 403
    for id in ["inventory","exhibit","receipt","letter","papers","claim","morel","entrylog","note",
               "clara","plan","renault","delorme","clara-card"]:
        p.click(id)
    p.click("suspect-object")
    public = p.game["active"]["puzzle"]
    assert "answer" not in public and "answer" not in public["data"]
    response = p.action("solve", "suspect-object", answer=["delorme","alias"])
    assert response.status_code == 200
    assert p.game["active"]["puzzle"]["data"]["verified"] == {"person":"delorme"}
    p.action("close")
    p.click("suspect-object")
    assert p.game["active"]["puzzle"]["data"]["verified"] == {"person":"delorme"}
    assert p.action("solve", "suspect-object", answer=["renault","records"]).status_code == 200
    for name in ["motive","alibi","events"]:
        p.solve(name)
    p.solve("final")
    assert not p.game["finished"] and p.game["stars"] == []
    assert p.game["scene"]["image"].endswith("interview.webp")
    p.click("silence")
    assert p.action("interact", "question").status_code == 403
    p.click("interview-object")
    assert p.game["active"]["puzzle"]["data"]["responses"] == []
    assert p.action("solve", "interview-object", answer=["log","",""]).status_code == 200
    assert len(p.game["active"]["puzzle"]["data"]["responses"]) == 1
    assert p.action("solve", "interview-object", answer=["log","letter","papers"]).status_code == 200
    for id in ["question","admission","fall","record","epilogue",
               "painting-end","renault-end","clara-end","close"]:
        p.click(id)
    assert p.game["finished"] and p.game["ready"] and p.game["stars"] == [0]
    assert p.balance() == 120
    p.click("return")
    for id in ["alias","personal","copy"]:
        p.click(id)
    p.solve("traces")
    p.click("history-source")
    p.solve("history")
    assert p.game["stars"] == [0,1,2] and p.balance() == 140
    assert client.get("/api/v1/game/ch09").json()["stars"] == [0,1,2]
    assert p.balance() == 140


def test_wrong_suspect_does_not_disclose_answer(player):
    p, _ = player
    meeting(p)
    for id in ["delorme","renault","clara-card","claim","papers"]:
        p.click(id)
    p.click("suspect-object")
    assert p.action("solve", "suspect-object", answer=["renault","alias"]).status_code == 200
    assert p.game["active"]["puzzle"]["data"]["verified"] == {}
    assert p.action("interact", "admission").status_code == 403
