from app.chapters.ch08.module import CHAPTER as EIGHT, project as project_eight
from app.chapters.ch09.module import CHAPTER as NINE
from app.chapters.ch09.puzzles import project as project_nine, reveal, verified
from app.chapters import full_game_upgrade
from conftest import client_for


def test_board_order_is_stable_and_varied():
    for spec, project in ((EIGHT, project_eight), (NINE, project_nine)):
        for puzzle in spec.chapter.puzzles:
            first = project(puzzle).model_dump()
            assert first == project(puzzle).model_dump()
            rows = first.get("slots", first.get("rows"))
            positions = [[o["id"] for o in row["options"]].index(answer)
                         for row, answer in zip(rows, puzzle.answer)]
            assert len(set(positions)) > 1, puzzle.id
            assert positions.count(0) <= len(positions) // 2, puzzle.id


def test_interview_reveals_only_confirmed_responses():
    puzzle = next(p for p in NINE.chapter.puzzles if p.id == "ch09-interview")
    assert project_nine(puzzle).responses == []
    assert verified(puzzle, ["garden", "letter", "papers"]) == {}
    accepted = verified(puzzle, ["log", "", "papers"])
    assert accepted == {"place": "log"}
    assert len(reveal(puzzle, accepted)["responses"]) == 1


def test_upgrade_preserves_metadata_and_custom_content(monkeypatch):
    base = EIGHT.chapter
    old = base.model_copy(deep=True, update={"exploration_version": 0, "published": True,
                                            "rewards": [30, 20, 10]})
    assert full_game_upgrade.upgrade_full_game(old, base) == old
    monkeypatch.setattr(full_game_upgrade, "body_fingerprint",
                        lambda ch: full_game_upgrade.LEGACY_BODIES[ch.id])
    upgraded = full_game_upgrade.upgrade_full_game(old, base)
    assert upgraded.exploration_version == base.exploration_version
    assert upgraded.published and upgraded.rewards == [30, 20, 10]


def test_admin_catalog_preview_and_publication_guard(seed):
    player, admin = client_for(1), client_for(3)
    assert player.get("/api/v1/admin/game/catalog").status_code == 403
    catalog = admin.get("/api/v1/admin/game/catalog")
    assert catalog.status_code == 200 and len(catalog.json()) == 9
    assert admin.get("/api/v1/game/ch09?sandbox=true").status_code == 200
    assert player.get("/api/v1/game/ch09?sandbox=true").status_code == 403
    assert player.get("/api/v1/game/ch09").status_code == 403
    response = admin.get("/api/v1/admin/game/ch04")
    draft = response.json()
    draft["published"] = True
    assert admin.put("/api/v1/admin/game/ch04", json=draft, headers={"If-Match":response.headers["etag"]}).status_code == 409
