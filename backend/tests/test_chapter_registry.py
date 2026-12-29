import time
import uuid
import tempfile
from pathlib import Path
import pytest
from pydantic import BaseModel
from app import chapter_registry, game_engine, game_routes
from app.chapter_contract import ChapterModule, PuzzleHandler
from app.game_content import Chapter, Scene, Hotspot, Puzzle, StoryWait
from app.models import GameProgress
from app.db import Session
from conftest import client_for


class PublicClue(BaseModel):
    clue: str


def validate_clue(puzzle):
    if not isinstance(puzzle.answer, str) or not puzzle.config.get("clue"):
        raise ValueError("Нужны подсказка и ответ")


def test_module(number, slug, previous, custom=False):
    puzzle = Puzzle(id="test-puzzle", kind="test-clue", title="Проверка", prompt="Ответь",
                    answer="secret", hints=["Подсказка"], config={"clue": "Видимая улика", "private": "secret"})
    obj = Hotspot(id="test-object", label="Улика", rect=(.1,.1,.2,.2),
                  kind="puzzle" if custom else "inspect", puzzle="test-puzzle" if custom else "")
    ch = Chapter(id=f"test-{number}", story="Тест", title="Проверка", description="Тест",
                 published=True, wait_seconds=60, rewards=[0,0,0], items={}, notes={},
                 scenes=[Scene(id="test-scene", title="Сцена", image=f"/chapters/ch{number:02}/scene.webp",
                               objects=[obj])], puzzles=[puzzle] if custom else [],
                 finish=["f:test-object"], star_requirements=[["f:test-object"]]*3,
                 waits=[StoryWait(id="gate", title="Ожидание", starts=["f:test-object"], seconds=30)])
    handlers = {"test-clue": PuzzleHandler(PublicClue,
        lambda p: PublicClue(clue=p.config["clue"]), validate_clue,
        lambda p, a: isinstance(a, str) and a == p.answer)} if custom else {}
    return ChapterModule(slug, number, previous, ch, "Тест", puzzle_handlers=handlers,
                         transition_requires=("w:gate",))


@pytest.fixture
def private_directory():
    with tempfile.TemporaryDirectory() as directory:
        yield Path(directory)


def test_discovery_and_sequence(seed, monkeypatch, private_directory):
    tmp_path = private_directory
    # Discover an isolated package, with no files under the installed chapters directory.
    package = "fixture_" + uuid.uuid4().hex
    root = tmp_path / package
    root.mkdir()
    (root / "__init__.py").write_text("", encoding="utf-8")
    for number, slug, previous in [(3, "third", "villa"), (4, "fourth", "third")]:
        directory = root / f"ch{number:02}"
        directory.mkdir()
        (directory / "__init__.py").write_text("", encoding="utf-8")
        (directory / "module.py").write_text(
            f"from test_chapter_registry import test_module as make\nCHAPTER = make({number}, {slug!r}, {previous!r}, {number == 3})\n",
            encoding="utf-8")
    monkeypatch.syspath_prepend(str(tmp_path))
    found = chapter_registry.build_registry(package)
    assert list(found) == ["third", "fourth"]
    registry = {**chapter_registry.chapters(), **found}
    for spec in registry.values():
        game_engine.validate_chapter(spec.chapter, spec)
    for module in (chapter_registry, game_engine, game_routes):
        monkeypatch.setattr(module, "chapters", lambda: registry)
    client = client_for(1)
    assert client.get("/api/v1/game/third").status_code == 403
    assert client.get("/api/v1/game/fourth").status_code == 403
    with Session.begin() as db:
        for slug in ("belmor", "villa"):
            ch = registry[slug].chapter
            state = game_engine.initial(ch)
            state["tokens"] = ch.finish[:]
            state["started_at"] = time.time() - ch.wait_seconds - 10
            db.add(GameProgress(user_id=1, chapter=ch.id, sandbox=False, version=0, state=state))
    response = client.get("/api/v1/game/third")
    assert response.status_code == 200
    game = response.json()
    assert client.get("/api/v1/game/fourth").status_code == 403
    def action(kind, **kw):
        nonlocal game
        r = client.post("/api/v1/game/third/action",
                        json={"kind":kind,"target":"test-object","version":game["version"],**kw})
        if r.status_code == 200: game = r.json()["game"]
        return r
    assert action("interact").status_code == 200
    public = game["active"]["puzzle"]
    assert public["data"] == {"clue":"Видимая улика"}
    assert "secret" not in str(public) and "answer" not in public and "config" not in public
    assert action("solve",answer="wrong").status_code == 400
    assert action("solve",answer="secret").status_code == 200
    assert client.get("/api/v1/game/fourth").status_code == 403
    with Session.begin() as db:
        row = db.query(GameProgress).filter_by(user_id=1, chapter="test-3", sandbox=False).one()
        state = dict(row.state)
        state["started_at"] = time.time() - 61
        state["waits"] = {"gate":time.time() - 31}
        row.state = state
    # GET reconciles the story wait before the next chapter is opened.
    assert client.get("/api/v1/game/third").status_code == 200
    assert client.get("/api/v1/game/fourth").status_code == 200
    registry.pop("third")
    assert client.get("/api/v1/game/fourth").status_code == 403


# The factory is imported by temporary test modules.
test_module.__test__ = False
