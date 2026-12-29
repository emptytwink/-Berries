from dataclasses import replace
from types import SimpleNamespace
import time
import pytest
from app import chapter_registry, game_engine, game_routes
from app.chapters.ch03.module import CHAPTER
from app.chapter_contract import ChapterModule
from app.game_content import Chapter, Scene, Hotspot
from app.db import Session
from app.models import GameProgress
from conftest import client_for


def test_contract_and_public_projection():
    spec = CHAPTER
    game_engine.validate_chapter(spec.chapter, spec)
    assert (spec.number, spec.slug, spec.chapter.id, spec.previous) == (3, "ch03", "ch03", "villa")
    assert not spec.chapter.published and spec.chapter.wait_seconds == 86400
    for puzzle in spec.chapter.puzzles:
        handler = spec.puzzle_handlers[puzzle.kind]
        public = handler.project(puzzle).model_dump()
        assert "answer" not in public and "config" not in public
        assert handler.check(puzzle, puzzle.answer)
        assert not handler.check(puzzle, ["wrong"])
        assert not handler.check(puzzle, None)


def test_unpublished_is_not_available_to_players(seed):
    assert client_for(1).get("/api/v1/game/ch03").status_code == 403


@pytest.mark.parametrize("optional_first", [False, True])
def test_full_route_rewards_and_wait(seed, monkeypatch, optional_first):
    # Publish only in this test process and register a private successor for the gate.
    registry = dict(chapter_registry.chapters())
    registry["ch03"] = replace(CHAPTER, chapter=CHAPTER.chapter.model_copy(update={"published": True}))
    next_content = Chapter(id="ch04", story="Тест", title="Запись в архиве", description="Тест",
        published=True, items={}, notes={}, puzzles=[], wait_seconds=0,
        scenes=[Scene(id="next", title="Архив", image="/chapters/ch04/test.webp",
                      objects=[Hotspot(id="next-clue", label="Дело", rect=(.2,.2,.3,.3), kind="inspect")])],
        finish=["f:next-clue"], star_requirements=[["f:next-clue"]]*3)
    registry["ch04"] = ChapterModule("ch04", 4, "ch03", next_content, "Архив")
    for module in (chapter_registry, game_engine, game_routes):
        monkeypatch.setattr(module, "chapters", lambda: registry)
    now = [time.time()]
    clock = SimpleNamespace(time=lambda: now[0])
    monkeypatch.setattr(game_engine, "time", clock)
    monkeypatch.setattr(game_routes, "time", clock)
    # Same isolated predecessor preparation as the v5 test runner.
    with Session.begin() as db:
        for slug in ("belmor", "villa"):
            spec = registry[slug]
            state = game_engine.initial(spec.chapter)
            state["tokens"] = sorted(set(spec.chapter.finish) | set(spec.transition_requires) |
                                     {t for w in spec.chapter.waits for t in w.starts})
            state["started"] = True
            state["started_at"] = now[0] - spec.chapter.wait_seconds - 1
            state["waits"] = {w.id: now[0] - w.seconds - 1 for w in spec.chapter.waits}
            game_engine.update_waits(spec.chapter, state, now[0])
            db.add(GameProgress(user_id=1, chapter=spec.chapter.id, sandbox=False, version=0, state=state))
    client = client_for(1)
    game = client.get("/api/v1/game/ch03").json()
    def action(kind, target="", status=200, **extra):
        nonlocal game
        r = client.post("/api/v1/game/ch03/action", json={
            "kind":kind, "target":target, "version":game["version"], **extra})
        assert r.status_code == status, r.text
        if status == 200:
            game = r.json()["game"]
        return r
    def interact(id): action("interact", id)
    def talk(id): interact(id); action("talk", id, choice="ask")
    def solve(id, answer):
        interact(id)
        action("solve", id, status=400, answer=["wrong"])
        action("solve", id, answer=answer)
    assert client.get("/api/v1/game/ch04").status_code == 403
    interact("ch03-inspector")
    talk("ch03-laurent")
    interact("ch03-to-counter")
    interact("ch03-ledger")
    assert set(game["active"]["puzzle"]["data"]) == {"records", "sources"}
    assert "answer" not in game["active"]["puzzle"] and "config" not in game["active"]["puzzle"]
    action("solve", "ch03-ledger", status=400, answer=["r12","t09"])
    action("solve", "ch03-ledger", answer=["r12","t07"])
    interact("ch03-counter-hall")
    interact("ch03-to-promenade")
    interact("ch03-to-meeting")
    talk("ch03-klara")
    interact("ch03-letter")
    if optional_first: solve("ch03-route", ["1","2","0"])
    interact("ch03-meeting-desk")
    if optional_first: solve("ch03-draft", ["d-c","d-a","d-e","d-d","d-f","d-g","d-b"])
    solve("ch03-proof", ["letter","dispatch","t07","r12","same"])
    interact("ch03-back-promenade")
    talk("ch03-reno")
    action("interact", "ch03-request", status=403)
    solve("ch03-archive-code", ["a-ma","a-1930","a-17"])
    interact("ch03-request")
    assert game["finished"] and game["stars"] == ([0,1,2] if optional_first else [0])
    assert any(n["id"]=="ch03-archive" and "опись" in n["text"] for n in game["notes"])
    assert any(n["id"]=="ch03-request" and "МА-1930-17" in n["text"] for n in game["notes"])
    assert client.get("/api/v1/game/ch04").status_code == 403
    action("depart", status=400)
    if not optional_first:
        interact("ch03-route")
        action("solve", "ch03-route", answer=["1","2","0"])
        interact("ch03-meeting-desk")
        solve("ch03-draft", ["d-c","d-a","d-e","d-d","d-f","d-g","d-b"])
    assert game["stars"] == [0,1,2] and game["earned"] == 40
    balance = client.get("/api/v1/me").json()["balance"]
    assert balance == 140
    old_version = game["version"]
    action("close")
    r = client.post("/api/v1/game/ch03/action", json={"kind":"close","version":old_version})
    assert r.status_code == 409
    assert client.get("/api/v1/game/ch03").json()["stars"] == [0,1,2]
    assert client.get("/api/v1/me").json()["balance"] == balance
    now[0] += 86399
    assert client.get("/api/v1/game/ch04").status_code == 403
    now[0] += 1
    assert client.get("/api/v1/game/ch04").status_code == 200
    action("depart")
    assert game["departed"]

def test_content_and_rejected_answers():
    puzzles = {p.id: p for p in CHAPTER.chapter.puzzles}
    ledger = CHAPTER.puzzle_handlers["ch03-ledger"].project(puzzles["ch03-ledger-p"])
    assert len(ledger.records) == len(ledger.sources) == 10
    draft = puzzles["ch03-draft-p"]
    assert len(draft.answer) == 7
    archive = puzzles["ch03-archive-p"]
    handler = CHAPTER.puzzle_handlers[archive.kind]
    assert len(handler.project(archive).pieces) > 3
    assert not handler.check(archive, ["a-ma", "a-1931", "a-17"])
    proof = puzzles["ch03-proof-p"]
    handler = CHAPTER.puzzle_handlers[proof.kind]
    assert not handler.check(proof, ["r12","t07","letter","dispatch","namesake"])
    assert not handler.check(proof, [[], {}, "letter", "same"])
    assert not handler.check(proof, ["r12","r12","letter","dispatch","same"])

def test_proof_requires_both_links():
    proof = next(p for p in CHAPTER.chapter.puzzles if p.id == "ch03-proof-p")
    handler = CHAPTER.puzzle_handlers[proof.kind]
    assert handler.check(proof, ["dispatch", "letter", "r12", "t07", "same"])
    assert not handler.check(proof, ["r12", "t07", "letter", "same"])
    assert not handler.check(proof, ["r12", "t07", "dispatch-other", "letter", "same"])
    assert not handler.check(proof, ["r12", "t16", "dispatch", "letter", "same"])
