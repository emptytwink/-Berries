"""Play the real content through the public API in a private test database."""
from collections import deque
from dataclasses import replace
from types import SimpleNamespace
import time

import pytest
from sqlalchemy import select

from conftest import client_for
from app import chapter_registry, game_engine, game_routes
from app.db import Session
from app.models import GameProgress, Ledger


@pytest.mark.parametrize("sandbox", [False, True], ids=["player", "admin-sandbox"])
def test_all_nine_chapters_from_start_to_finish(seed, monkeypatch, sandbox):
    registry = chapter_registry.chapters()
    if not sandbox:
        registry = {slug: replace(spec, chapter=spec.chapter.model_copy(update={"published": True}))
                    for slug, spec in registry.items()}
    for module in (chapter_registry, game_engine, game_routes):
        monkeypatch.setattr(module, "chapters", lambda: registry)
    clock = [time.time()]
    for module in (game_engine, game_routes):
        monkeypatch.setattr(module, "time", SimpleNamespace(time=lambda: clock[0]))
    user_id = 3 if sandbox else 1
    client = client_for(user_id)
    suffix = "?sandbox=true" if sandbox else ""

    def saved(ch):
        with Session() as db:
            row = db.scalar(select(GameProgress).where(GameProgress.user_id == user_id,
                GameProgress.chapter == ch.id, GameProgress.sandbox == sandbox))
            return row.state

    for number, (slug, spec) in enumerate(registry.items(), 1):
        ch = spec.chapter
        url = "/api/v1/game/" + slug
        response = client.get(url + suffix)
        assert response.status_code == 200, (slug, response.text)
        game = response.json()
        scenes = {s.id: s for s in ch.scenes}
        puzzles = {p.id: p for p in ch.puzzles}
        talked = set()
        checked_finish = False

        def action(kind, target="", **extra):
            nonlocal game
            r = client.post(url + "/action" + suffix, json={"kind": kind, "target": target,
                "version": game["version"], **extra})
            assert r.status_code == 200, (slug, kind, target, r.text)
            game = r.json()["game"]

        for _ in range(500):
            state = saved(ch)
            tokens = set(state["tokens"])
            if game["finished"] and not checked_finish:
                checked_finish = True
                if ch.wait_seconds and not game["ready"]:
                    premature = client.post(url + "/action" + suffix, json={
                        "kind": "depart", "version": game["version"]})
                    assert premature.status_code == 400, (slug, premature.text)
                    if not sandbox and number < len(registry):
                        following = list(registry)[number]
                        assert client.get("/api/v1/game/" + following).status_code == 403
            if game["finished"] and game["stars"] == [0, 1, 2] and all(
                    "w:" + w.id in tokens for w in ch.waits):
                break
            # Find a reachable scene with an unperformed action.
            queue = deque([(state["scene"], [])])
            seen = set()
            next_action = None
            while queue and not next_action:
                sid, path = queue.popleft()
                if sid in seen: continue
                seen.add(sid)
                for obj in scenes[sid].objects:
                    if not set(obj.requires) <= tokens or (obj.uses and "i:" + obj.uses not in tokens):
                        continue
                    if obj.parent and "f:" + obj.parent not in tokens: continue
                    if obj.kind == "travel":
                        dest = scenes[obj.destination]
                        if set(dest.requires) <= tokens: queue.append((dest.id, path + [obj]))
                    elif obj.kind == "talk":
                        choices = [c for c in obj.choices if set(c.requires) <= tokens
                                   and (obj.id, c.id) not in talked]
                        if choices:
                            next_action = path + [obj, choices[0]]
                            break
                    elif "f:" + obj.id not in tokens:
                        next_action = path + [obj]
                        break
            if not next_action:
                pending = [w.seconds for w in ch.waits if "w:" + w.id not in tokens
                           and set(w.starts) <= tokens]
                if pending or (game["finished"] and not game["ready"]):
                    clock[0] += max([ch.wait_seconds, *pending]) + 1
                    game = client.get(url + suffix).json()
                    continue
                raise AssertionError((slug, state["scene"], sorted(tokens), "no action"))
            obj = next_action[0]
            # Use the same close-up navigation available in the player UI.
            desired_focus = obj.parent or None
            if state.get("focus") != desired_focus:
                if state.get("focus"):
                    action("close_focus")
                elif desired_focus:
                    action("interact", desired_focus)
                continue
            if obj.kind == "travel":
                action("interact", obj.id)
            elif obj.kind == "talk":
                choice = next_action[1]
                action("interact", obj.id)
                action("talk", obj.id, choice=choice.id)
                talked.add((obj.id, choice.id))
            else:
                action("interact", obj.id, item=obj.uses)
                if obj.kind == "puzzle":
                    puzzle = puzzles[obj.puzzle]
                    answer = (["a@0,0","b@3,0","c@1,1","d@1,2","e@0,2","f@3,2","g@2,3"]
                              if puzzle.kind == "plan" else puzzle.answer)
                    if puzzle.kind == "ch05-cargo-grid":
                        from app.chapters.ch05.puzzles import CargoData, shortest_solution
                        levels = CargoData.model_validate(puzzle.config["public"]).levels
                        answer = []
                        for level in levels:
                            if answer: answer.append("|")
                            answer.extend(shortest_solution(level))
                    if puzzle.kind == "ch06-compare":
                        points = {"lighthouse": ("0,1","2,1"), "shore": ("1,1","1,1"),
                                  "boat": ("2,1","0,1")}
                        feature = puzzle.config["public"]["feature"]
                        if feature in points:
                            a, b = points[feature]
                            answer = [puzzle.answer[0], "a:"+a, "b:"+b, *puzzle.answer[1:]]
                    if puzzle.id == "ch06-mark":
                        action("brush", puzzle.id, answer=[str(i) for i in range(20)])
                    action("solve", obj.id, answer=answer)
        else:
            raise AssertionError((slug, "iteration limit"))

        assert game["finished"] and game["stars"] == [0, 1, 2], slug
        assert client.get(url + suffix).json()["stars"] == [0, 1, 2]
        assert client.get("/api/v1/me").json()["balance"] == (0 if sandbox else 100 + 40 * number)
        if not game["ready"]:
            clock[0] = game["ends_at"] - 0.01
            premature = client.post(url + "/action" + suffix, json={
                "kind": "depart", "version": game["version"]})
            assert premature.status_code == 400, (slug, premature.text)
            clock[0] = game["ends_at"]
            game = client.get(url + suffix).json()
        assert game["ready"], slug
        action("depart")
        assert game["departed"]

    with Session() as db:
        ledger = db.scalars(select(Ledger).where(Ledger.user_id == user_id,
            Ledger.source == "game")).all()
        assert len(ledger) == (0 if sandbox else 27)
        assert sum(entry.delta for entry in ledger) == (0 if sandbox else 360)
        if sandbox:
            assert db.scalars(select(GameProgress).where(GameProgress.user_id == user_id,
                GameProgress.sandbox == False)).all() == []
