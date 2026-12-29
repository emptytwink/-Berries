from datetime import timedelta
from dataclasses import replace

from conftest import client_for
from app import main, game_routes
from app.chapter_registry import chapters
from app.chapters.full_game_upgrade import body_fingerprint, upgrade_full_game, LEGACY_BODIES
from app.db import Session
from app.models import Throttle, GameContent


def test_saved_chapter_upgrade_preserves_metadata_and_custom_bodies(monkeypatch):
    base = chapters()["ch09"].chapter
    old = base.model_copy(deep=True, update={"exploration_version":0, "published":True,
        "description":"Редакторское описание", "wait_seconds":12})
    monkeypatch.setitem(LEGACY_BODIES, "ch09", body_fingerprint(old))
    upgraded = upgrade_full_game(old, base)
    assert upgraded.exploration_version == base.exploration_version
    assert upgraded.published and upgraded.description == old.description and upgraded.wait_seconds == 12
    custom = old.model_copy(deep=True)
    custom.scenes[0].objects[0].message = "Авторская правка"
    assert upgrade_full_game(custom, base) is custom


def test_admin_content_revision_and_publication_order(seed):
    admin = client_for(3)
    response = admin.get("/api/v1/admin/game/ch08")
    etag = response.headers["etag"]
    body = response.json()
    body["description"] += " Проверено."
    assert admin.put("/api/v1/admin/game/ch08", json=body, headers={"If-Match":etag}).status_code == 200
    assert admin.put("/api/v1/admin/game/ch08", json=body, headers={"If-Match":etag}).status_code == 409
    body["published"] = True
    assert admin.put("/api/v1/admin/game/ch08", json=body).status_code == 428
    fresh = admin.get("/api/v1/admin/game/ch08")
    assert admin.put("/api/v1/admin/game/ch08", json=body, headers={"If-Match":fresh.headers["etag"]}).status_code == 409
    catalog = admin.get("/api/v1/admin/game/catalog").json()
    assert len(catalog) == 9 and all(item["valid"] for item in catalog)
    assert admin.get("/api/v1/game/ch09?sandbox=true").status_code == 200
    assert client_for(1).get("/api/v1/game/ch09?sandbox=true").status_code == 403


def test_game_rate_limit_is_per_user_and_does_not_block_login_or_wallet(seed):
    first, second = client_for(1), client_for(2)
    with Session.begin() as db:
        db.add(Throttle(key=main.digest("game:user:1"), count=1200,
                        reset=main.now()+timedelta(minutes=1)))
    assert first.get("/api/v1/game/belmor").status_code == 429
    assert first.get("/api/v1/me").status_code == 200
    assert second.get("/api/v1/game/belmor").status_code == 200
    assert main.rate_allowed("testclient")


def test_custom_legacy_chapter_requires_review_even_if_previously_published(seed, monkeypatch):
    registry = chapters().copy()
    spec = registry["ch08"]
    registry["ch08"] = replace(spec, previous=None)
    monkeypatch.setattr(game_routes, "chapters", lambda: registry)
    legacy = spec.chapter.model_copy(deep=True, update={"exploration_version":0, "published":True})
    legacy.scenes[0].objects[0].message += " Авторская правка."
    with Session.begin() as db:
        db.add(GameContent(id=legacy.id, content=legacy.model_dump(mode="json")))
    player, admin = client_for(1), client_for(3)
    assert player.get("/api/v1/game/ch08").status_code == 403
    assert admin.get("/api/v1/game/ch08?sandbox=true").status_code == 200
    entry = next(c for c in admin.get("/api/v1/admin/game/catalog").json() if c["slug"] == "ch08")
    assert entry["needs_review"] and not entry["can_publish"]
    response = admin.get("/api/v1/admin/game/ch08")
    assert admin.put("/api/v1/admin/game/ch08", json=response.json(),
                     headers={"If-Match":response.headers["etag"]}).status_code == 409
