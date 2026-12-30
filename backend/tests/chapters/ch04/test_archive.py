"""Проверки главы без рабочей базы данных."""
from types import SimpleNamespace
import pytest
from fastapi import HTTPException
from app import game_engine as engine
from app.game_routes import Action
from app.chapters.ch04.module import CHAPTER, PUZZLES

CH = CHAPTER.chapter

def test_painting_provenance():
    cards = PUZZLES[3].config["public"]["cards"]
    bay = next(card for card in cards if card["id"] == "bay")
    assert (bay["title"], bay["artist"], bay["year"], bay["file"]) == (
        "Вечерняя бухта", "Л. Моро", "1930", "МА-1930-17")
    inventory = PUZZLES[0].config["public"]["documents"]
    assert "Л. Моро" in next(doc for doc in inventory if doc["id"] == "inventory")["lines"][0]["text"]

def test_sale_receipt_is_disputed_and_distinct_from_port_records():
    documents = {doc["id"]: doc for doc in PUZZLES[0].config["public"]["documents"]}
    assert documents["receipt"]["date"] == "12 мая 1931"
    assert "Верне" in documents["receipt"]["lines"][0]["text"]
    assert "не подписывали" in documents["letter"]["lines"][0]["text"]
    assert "Л-28-14" in documents["inventory"]["lines"][0]["text"]

def act(st, kind, target="", **kwargs):
    return engine.act(None, CH, st, 1, True, Action(kind=kind, target=target, version=0, **kwargs))

def solve(st, target, answer):
    act(st, "interact", target)
    return act(st, "solve", target, answer=answer)

def to_table():
    st = engine.initial(CH)
    act(st, "interact", "ch04-case")
    act(st, "interact", "ch04-enter")
    act(st, "interact", "ch04-russo")
    act(st, "talk", "ch04-russo", choice="show")
    act(st, "interact", "ch04-desk-room")
    act(st, "interact", "ch04-room-table")
    return st

def main_line(st):
    solve(st, "ch04-read", ["inventory", "exhibition", "receipt"])
    solve(st, "ch04-compare", ["i-owner", "e-transfer", "r-sale", "l-denial",
                                "receipt-letter", "inventory-exhibition", "check"])
    act(st, "interact", "ch04-table-room")
    act(st, "interact", "ch04-room-desk")
    act(st, "interact", "ch04-discuss")
    act(st, "talk", "ch04-discuss", choice="discuss")
    act(st, "interact", "ch04-copy")

def test_contract_and_public_projection():
    engine.validate_chapter(CH, CHAPTER)
    assert (CHAPTER.slug, CHAPTER.number, CHAPTER.previous) == ("ch04", 4, "ch03")
    assert not CH.published and CH.wait_seconds == 86400
    st = to_table()
    act(st, "interact", "ch04-read")
    public = engine.view(CH, st, 0, True)["active"]["puzzle"]
    assert "answer" not in public and "config" not in public
    assert "answer" not in public["data"]
    assert len(public["data"]["documents"]) == 4

def test_wrong_answers_do_not_advance():
    st = to_table()
    act(st, "interact", "ch04-read")
    with pytest.raises(HTTPException):
        act(st, "solve", "ch04-read", answer=["receipt", "inventory", "exhibition"])
    assert "p:ch04-chronology" not in st["tokens"]
    act(st, "solve", "ch04-read", answer=["inventory", "exhibition", "receipt"])
    act(st, "interact", "ch04-compare")
    correct = PUZZLES[1].answer
    with pytest.raises(HTTPException):
        act(st, "solve", "ch04-compare", answer=correct[:-1] + ["guilt"])
    with pytest.raises(HTTPException):
        act(st, "solve", "ch04-compare", answer=correct[:4] + ["inventory-receipt", "exhibition-letter", "check"])
    assert "p:ch04-evidence" not in st["tokens"]
    assert act(st, "hint", "ch04-compare")
    act(st, "solve", "ch04-compare", answer=list(reversed(correct)))

def test_evidence_feedback_names_the_section_without_revealing_answers():
    st = to_table()
    act(st, "interact", "ch04-read")
    act(st, "solve", "ch04-read", answer=PUZZLES[0].answer)
    act(st, "interact", "ch04-compare")
    answer = PUZZLES[1].answer
    cases = [(["i-room", *answer[1:]], "Проверь выбранные строки документов."),
             ([*answer[:4], "inventory-receipt", *answer[5:]], "Проверь связи между источниками."),
             ([*answer[:-1], "guilt"], "Сверь вывод с содержанием документов.")]
    for wrong, message in cases:
        with pytest.raises(HTTPException) as exc:
            act(st, "solve", "ch04-compare", answer=wrong)
        assert exc.value.detail == message
    act(st, "solve", "ch04-compare", answer=answer)

def test_stars_optional_catalogue_and_timer(monkeypatch):
    st = to_table()
    main_line(st)
    assert "f:ch04-copy" in st["tokens"]
    payments = []
    monkeypatch.setattr(engine, "change_wallet", lambda *args: payments.append(args))
    engine.reconcile(None, CH, st, 1, False)
    start = st["started_at"]
    assert st["stars"] == [0] and len(payments) == 1
    with pytest.raises(HTTPException):
        act(st, "depart")
    act(st, "interact", "ch04-desk-room")
    act(st, "interact", "ch04-room-cabinets")
    act(st, "interact", "ch04-drawer")
    with pytest.raises(HTTPException):
        act(st, "solve", "ch04-drawer", answer=["m", "a", "1930", "71"])
    act(st, "solve", "ch04-drawer", answer=["m", "a", "1930", "17"])
    act(st, "interact", "ch04-open-drawer")
    act(st, "interact", "ch04-card")
    with pytest.raises(HTTPException):
        act(st, "solve", "ch04-card", answer=["morning", "title", "file"])
    act(st, "solve", "ch04-card", answer=["bay", "title", "file"])
    engine.reconcile(None, CH, st, 1, False)
    engine.reconcile(None, CH, st, 1, False)
    assert st["stars"] == [0, 1, 2] and len(payments) == 3
    monkeypatch.setattr(engine, "time", SimpleNamespace(time=lambda: start + 86401))
    act(st, "depart")
    assert st["departed"]

def test_reload_preserves_state():
    import json
    st = to_table()
    solve(st, "ch04-read", ["inventory", "exhibition", "receipt"])
    restored = json.loads(json.dumps(st))
    assert engine.view(CH, restored, 9, True)["version"] == 9
    assert "p:ch04-chronology" in restored["tokens"]
    assert not engine.view(CH, restored, 9, True)["finished"]



