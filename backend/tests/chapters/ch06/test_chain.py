import pytest
from dataclasses import replace
from types import SimpleNamespace
from app import chapter_registry, game_engine, game_routes
from app.db import Session
from app.models import GameProgress
from fixtures.chapters.ch03.module import CHAPTER as fixture03
from conftest import client_for

def test_real_chain(seed, monkeypatch):
    registry = dict(chapter_registry.chapters())
    if not all(slug in registry for slug in ("ch04","ch05","ch06")):
        pytest.skip("Для проверки цепочки нужны реальные главы 04–06")
    registry["ch03"] = fixture03
    for slug in ("ch04","ch05","ch06"):
        spec=registry[slug]
        registry[slug]=replace(spec,chapter=spec.chapter.model_copy(update={"published":True}))
    for mod in (chapter_registry, game_engine, game_routes):
        monkeypatch.setattr(mod,"chapters",lambda: registry)
    now=[1000000.0]
    clock=SimpleNamespace(time=lambda:now[0])
    monkeypatch.setattr(game_engine,"time",clock)
    monkeypatch.setattr(game_routes,"time",clock)
    with Session.begin() as db:
        for spec in registry.values():
            if spec.number>3: continue
            ch=spec.chapter
            state=game_engine.initial(ch)
            state.update(tokens=sorted(set(ch.finish)|set(spec.transition_requires)|
                {t for w in ch.waits for t in w.starts}), started=True,
                started_at=now[0]-ch.wait_seconds-100000,
                waits={w.id:now[0]-w.seconds-1 for w in ch.waits})
            game_engine.update_waits(ch,state)
            db.add(GameProgress(user_id=1,chapter=ch.id,sandbox=False,version=0,state=state))
    client=client_for(1)
    slug="ch04"
    def get(s):
        r=client.get("/api/v1/game/"+s)
        assert r.status_code==200,r.text
        return r.json()
    game=get(slug)
    def action(kind,target="",**kw):
        nonlocal game
        r=client.post("/api/v1/game/"+slug+"/action",json={"kind":kind,"target":target,
            "version":game["version"],**kw})
        assert r.status_code==200,r.text
        game=r.json()["game"]
    def click(id): action("interact",slug+"-"+id)
    def solve(id,answer):
        click(id); action("solve",slug+"-"+id,answer=answer)
    click("case");click("enter");click("russo");action("talk","ch04-russo",choice="show")
    click("desk-room");click("room-table")
    solve("read",["inventory","exhibition","receipt"])
    solve("compare",["i-owner","e-transfer","r-sale","l-denial","receipt-letter","inventory-exhibition","check"])
    click("table-room");click("room-desk");click("discuss");action("talk","ch04-discuss",choice="discuss");click("copy")
    assert game["finished"] and client.get("/api/v1/game/ch05").status_code==403
    now[0]+=86401
    assert get("ch04")["next_chapter"]["slug"]=="ch05"
    action("depart")
    slug="ch05";game=get(slug)
    click("copy");click("to-gate");click("clerk");action("talk","ch05-clerk",choice="ask")
    click("into");click("desk")
    solve("ledger",["r47","number","date","title"])
    click("order");action("talk","ch05-order",choice="order")
    assert client.get("/api/v1/game/ch06").status_code==403
    now[0]+=86401;game=get(slug)
    click("to-archive");solve("issue",["r47","number","date","receipt","Анри Делорм"])
    solve("signature",["r47","k47","same","same","same","0"])
    click("summary")
    assert game["finished"] and game["next_chapter"]["slug"]=="ch06"
    action("depart")
    slug="ch06";game=get(slug)
    click("journal");click("enter");click("curator");action("talk","ch06-curator",choice="inspect")
    click("inventory");click("gallery-paint")
    solve("lighthouse-object",["a","a:0,1","b:2,1","На левом мысе","На правом мысе"])
    solve("shore-object",["a","a:1,1","b:1,1","Плавная дуга","Прямой берег"])
    solve("boat-object",["a","a:2,1","b:0,1","Справа","Слева"])
    solve("painting-object",["a"])
    click("painting-back");click("plate");click("mark-object")
    action("brush","ch06-mark",answer=[str(i) for i in range(20)])
    action("solve","ch06-mark-object",answer="Л-28-14")
    click("reverse-gallery");click("curator");action("talk","ch06-curator",choice="photo")
    now[0]+=86401;game=get(slug)
    click("gallery-photo");click("photo");click("old-mark")
    solve("proof-object",["details","modern","old","inventory","same"])
    assert game["finished"] and game["stars"]==[0]
    assert client.get("/api/v1/me").json()["balance"]==160
