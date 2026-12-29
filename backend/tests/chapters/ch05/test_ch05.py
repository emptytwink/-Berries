from collections import deque
from dataclasses import replace
from types import SimpleNamespace

import pytest
from app.chapters.ch05.module import CHAPTER
from app.chapters.ch05.puzzles import (
    CargoData, initial, valid_state, move, goal, has_solution, replay,
    check_cargo, check_documents, project_documents, shortest_solution,
)
from app.game_engine import validate_chapter
from conftest import client_for


def paths(board):
    return shortest_solution(board)


def test_content_and_documents():
    validate_chapter(CHAPTER.chapter, CHAPTER)
    ch = CHAPTER.chapter
    assert not ch.published and ch.wait_seconds == 0
    assert ch.waits[0].seconds == 86400
    ledger, issue, signature, similar, _ = ch.puzzles
    assert check_documents(ledger, ["r47", "title", "date", "number"])
    assert not check_documents(ledger, ["r41", "title", "date", "number"])
    assert not check_documents(ledger, ["r47", "number", "date"])
    assert not check_documents(ledger, ["r47", "number", "date", "title", "title"])
    assert check_documents(issue, issue.answer)
    assert not check_documents(signature, ["r47", "k74", "0"])
    assert not check_documents(signature, ["r47", "k47", "1"])
    assert not check_documents(signature, ["r47", "k47", "same", "different", "same", "0"])
    assert check_documents(signature, ["r47", "k47", "same", "same", "same", "0"])
    assert check_documents(similar, similar.answer)
    assert all(not d.signature and not d.recipient for d in project_documents(ledger).records)

def test_port_receipt_records_document_collection():
    ledger, _, signature, _, _ = CHAPTER.chapter.puzzles
    shipment = next(record for record in ledger.config["public"]["records"] if record["id"] == "r47")
    receipt = next(record for record in signature.config["public"]["receipts"] if record["id"] == "k47")
    assert shipment["date"] == receipt["date"] == "12 мая 1931"
    assert shipment["recipient"] == receipt["recipient"] == "Анри Делорм"
    assert shipment["receipt"] == receipt["receipt"] == "К-47"
    assert "выдачи документов" in CHAPTER.chapter.notes["ch05-recipient"]


def test_signature_requires_matching_document_and_strokes():
    from copy import deepcopy
    signature = CHAPTER.chapter.puzzles[2]
    answer = ["r47", "k47", "same", "same", "same", "0"]
    assert check_documents(signature, answer)
    for index in range(len(answer)):
        wrong = answer.copy()
        wrong[index] = "wrong"
        assert not check_documents(signature, wrong)
    changed = deepcopy(signature)
    changed.config["public"]["receipts"][1]["signature"] = "L. Vallier"
    assert not check_documents(changed, answer)
    changed = deepcopy(signature)
    changed.config["public"]["receipts"][1]["receipt"] = "К-74"
    assert not check_documents(changed, answer)


def test_cargo_paths_and_collisions():
    puzzle = CHAPTER.chapter.puzzles[-1]
    boards = CargoData.model_validate(puzzle.config["public"]).levels
    answers = []
    for board in boards:
        state = initial(board)
        assert valid_state(board, state) and has_solution(board)
        assert move(board, state, 0, 4) is None
        assert move(board, state, 0, -1) is None
        assert move(board, state, 0, state[0]) is None
        path = paths(board)
        assert path and replay(board, path)
        assert not replay(board, ["47:5"] + path)
        assert not replay(board, ["missing:1"])
        answers.append(path)
    assert [len(path) for path in answers] == [6, 8, 10]
    combined = [entry for i, path in enumerate(answers) for entry in ((["|"] if i else []) + path)]
    assert check_cargo(puzzle, combined)
    assert not check_cargo(puzzle, ["completed"])
    # A reversible detour is accepted, so the shortest path is not required.
    b = boards[0]
    detour = next((i, n) for i in range(len(b.pieces)) for n in range(b.size)
                  if move(b, initial(b), i, n) is not None)
    i, n = detour
    prefix = [b.pieces[i].id + ":" + str(n), b.pieces[i].id + ":" + str(initial(b)[i])]
    assert check_cargo(puzzle, prefix + combined)


def test_full_route_timer_persistence_and_rewards(seed, monkeypatch):
    from app import chapter_registry, game_engine, game_routes
    now = [1000000.0]
    clock = SimpleNamespace(time=lambda: now[0])
    monkeypatch.setattr(game_engine, "time", clock)
    monkeypatch.setattr(game_routes, "time", clock)
    # Only this test publishes the chapter and removes its predecessor requirement.
    spec = replace(CHAPTER, previous=None, chapter=CHAPTER.chapter.model_copy(update={"published": True}))
    registry = lambda: {"ch05": spec}
    monkeypatch.setattr(chapter_registry, "chapters", registry)
    monkeypatch.setattr(game_routes, "chapters", registry)
    monkeypatch.setattr(game_engine, "chapters", registry)
    client = client_for(1)
    url = "/api/v1/game/ch05"
    game = client.get(url).json()

    def action(kind, target="", status=200, **kw):
        nonlocal game
        r = client.post(url + "/action", json={"kind": kind, "target": "ch05-"+target if target else "",
                                              "version": game["version"], **kw})
        assert r.status_code == status, r.text
        if status == 200: game = r.json()["game"]
        return r

    action("interact", "copy")
    action("interact", "to-gate")
    action("interact", "clerk")
    action("talk", "clerk", choice="ask")
    action("interact", "into")
    action("interact", "desk")
    action("interact", "ledger")
    public = game["active"]["puzzle"]
    assert "answer" not in public
    assert all(not d["recipient"] for d in public["data"]["records"])
    action("solve", "ledger", status=400, answer=["r41", "number", "date", "title"])
    action("solve", "ledger", answer=["r47", "number", "date", "title"])
    action("interact", "order")
    action("talk", "order", choice="order")
    assert game["waits"][0]["ends_at"] == now[0] + 86400
    assert game["guide"]["waiting"] and "склад" in game["guide"]["goal"]
    assert not game["finished"]
    action("interact", "to-archive", status=403)
    now[0] += 86399
    game = client.get(url).json()
    assert game["waits"]
    now[0] += 1
    game = client.get(url).json()
    assert not game["waits"]
    assert not game["guide"]["waiting"]
    action("interact", "to-archive")
    action("interact", "issue")
    action("solve", "issue", answer=["r47", "number", "date", "receipt", "Анри Делорм"])
    action("interact", "signature")
    action("solve", "signature", answer=["r47", "k47", "1"], status=400)
    action("solve", "signature", answer=["r47", "k47", "same", "same", "same", "0"])
    action("interact", "summary")
    assert game["finished"] and game["ready"] and game["stars"] == [0] and not game["waits"]
    old_version = game["version"]
    restored = client.get(url).json()
    assert restored["notes"] == game["notes"] and restored["version"] == old_version
    stale = client.post(url + "/action", json={"kind": "depart", "version": old_version-1})
    assert stale.status_code == 409
    action("depart")
    assert client.get("/api/v1/me").json()["balance"] == 120
    action("interact", "back-desk")
    action("interact", "back-warehouse")
    action("interact", "similar")
    action("solve", "similar", answer=["r74", "number", "title", "author", "section", "receipt"])
    assert game["stars"] == [0, 2]
    assert client.get("/api/v1/me").json()["balance"] == 130
    action("interact", "similar")
    assert client.get("/api/v1/me").json()["balance"] == 130
    action("interact", "cargo")
    boards = CargoData.model_validate(CHAPTER.chapter.puzzles[-1].config["public"]).levels
    cargo_answer = [entry for i, b in enumerate(boards) for entry in ((["|"] if i else []) + paths(b))]
    action("solve", "cargo", status=400, answer=["completed"])
    action("solve", "cargo", answer=cargo_answer)
    assert game["stars"] == [0, 1, 2]
    assert client.get("/api/v1/me").json()["balance"] == 140
    action("interact", "cargo")
    assert client.get("/api/v1/me").json()["balance"] == 140
