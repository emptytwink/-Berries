from concurrent.futures import ThreadPoolExecutor
from conftest import client_for
from app.game_content import CONTENT, Chapter
from app.game_engine import validate_chapter

BASE="/api/v1/game/belmor"

def test_chapter_map_shows_planned_chapters_without_unlocking_them(seed):
    public=client_for(1).get(BASE).json()
    assert len(public["chapter_route"])==1
    assert [c["number"] for c in public["chapter_route"] if c["playable"]]==[1]
    preview=client_for(3).get(BASE+"?sandbox=true").json()
    assert len(preview["chapter_route"])==9
    assert preview["chapter_route"][0]==public["chapter_route"][0]
    assert client_for(1).get(BASE+"?sandbox=true").status_code==403

class Player:
    def __init__(self,client,sandbox=False):
        self.client=client
        self.suffix="?sandbox=true" if sandbox else ""
        self.game=client.get(BASE+self.suffix).json()
    def action(self,kind,target="",**kwargs):
        r=self.client.post(BASE+"/action"+self.suffix,json={
            "kind":kind,"target":target,"version":self.game["version"],**kwargs})
        if r.status_code==200: self.game=r.json()["game"]
        return r
    def ok(self,kind,target="",**kwargs):
        r=self.action(kind,target,**kwargs)
        assert r.status_code==200, r.text
        return r.json()
    def click(self,target,**kw): return self.ok("interact",target,**kw)
    def solve(self,target,answer,**kw):
        self.click(target,**kw);return self.ok("solve",target,answer=answer)
    def scene(self,target): self.ok("scene",target)

def through_train(p):
    p.scene("train")
    for i in ("ticket","key","paper","case","envelope"): p.click(i)
    p.solve("assemble",["Для шкатулки:","вагон.","место.","багаж."],item="key")
    p.scene("station")

def through_hotel(p):
    through_train(p)
    for i in ("glass","clock","tag","stranger"): p.click(i)
    p.click("klara");p.ok("talk","klara",choice="hello")
    p.solve("schedule","Экспресс, 18:10")
    p.scene("hotel")
    p.click("laurent");p.ok("talk","laurent",choice="letter")
    p.solve("ledger",["№ 12 · В. Равель · издатель","№ 8 · К. Вальмон · актриса"],item="glass")
    p.solve("envelopes","Красный")
    p.scene("room")

def test_full_chapter_rewards_timer_and_restore(seed,monkeypatch):
    c=client_for(1);p=Player(c)
    assert p.action("scene","room").status_code==403
    assert p.action("interact","key").status_code==200
    assert len(p.game["items"])==1
    p.click("key");assert len(p.game["items"])==1
    assert p.action("interact","assemble",item="paper").status_code==403
    through_hotel(p)
    p.click("roomletter")
    assert p.action("interact","lock").status_code==200
    assert "answer" not in p.game["active"]["puzzle"]
    assert p.action("solve","lock",answer="111").status_code==400
    assert p.ok("hint","lock")["message"]
    p.ok("solve","lock",answer="247")
    p.solve("cipher","VILLA")
    assert p.game["ends_at"]-p.game["server_now"]>14390
    assert p.game["stars"]==[0] and p.game["earned"]==20
    assert p.action("depart").status_code==400
    end=p.game["ends_at"]
    restored=Player(c)
    assert restored.game["ends_at"]==end and restored.game["scene"]["id"]=="room"
    assert restored.action("interact","secret").status_code==403
    from app import game_engine
    from types import SimpleNamespace
    import time
    future=time.time()+901
    monkeypatch.setattr(game_engine,"time",SimpleNamespace(time=lambda:future))
    restored=Player(c)
    restored.click("secret")
    restored.solve("chronology",["Прибыл издатель","Прибыла актриса","Лоран получил письмо","Передан ключ"])
    assert restored.game["stars"]==[0,1,2] and restored.game["earned"]==40
    restored.scene("train");restored.click("ticket");restored.scene("room")
    assert restored.game["ends_at"]==end
    assert c.get("/api/v1/me").json()["balance"]==140
    ledger=c.get("/api/v1/profile").json()["ledger"]
    assert len([l for l in ledger if l["source"]=="game"])==3

def test_search_hints_are_free_and_persist(seed):
    c=client_for(1);p=Player(c)
    first=p.ok("hint","ticket")["message"]
    second=p.ok("hint","ticket")["message"]
    restored=Player(c)
    third=restored.ok("hint","ticket")["message"]
    assert first!=second and second!=third
    assert restored.action("hint","clock").status_code==403
    assert c.get("/api/v1/me").json()["balance"]==100

def test_concurrent_reward_and_version_conflict(seed):
    c=client_for(1);p=Player(c)
    through_hotel(p);p.click("roomletter")
    p.solve("lock","247");p.click("cipher")
    body={"kind":"solve","target":"cipher","answer":"VILLA","version":p.game["version"]}
    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses=list(pool.map(lambda _:c.post(BASE+"/action",json=body).status_code,range(2)))
    assert sorted(statuses)==[200,409]
    assert c.get("/api/v1/me").json()["balance"]==120

def test_optional_rewards_after_departure_are_awarded_once(seed,monkeypatch):
    from app import game_engine
    from types import SimpleNamespace
    import time
    c=client_for(1);p=Player(c)
    through_hotel(p);p.click("roomletter")
    p.solve("lock","247");p.solve("cipher","VILLA")
    assert p.game["stars"]==[0]
    future=time.time()+14401
    monkeypatch.setattr(game_engine,"time",SimpleNamespace(time=lambda:future))
    p=Player(c);p.ok("depart")
    assert p.game["departed"]
    p.click("secret")
    p.solve("chronology",["Прибыл издатель","Прибыла актриса","Лоран получил письмо","Передан ключ"])
    assert p.game["stars"]==[0,1,2]
    p.click("secret")
    assert c.get("/api/v1/me").json()["balance"]==140
    ledger=c.get("/api/v1/profile").json()["ledger"]
    assert len([l for l in ledger if l["source"]=="game"])==3

def test_admin_sandbox_and_editor_are_private(seed):
    user=client_for(1);admin=client_for(3)
    assert user.get(BASE+"?sandbox=true").status_code==403
    assert user.get("/api/v1/admin/game/belmor").status_code==403
    assert user.post("/api/v1/admin/game/belmor/test",json={"kind":"answers","version":0}).status_code==403
    p=Player(admin,True);real=Player(admin)
    def debug(kind,target=""):
        r=admin.post("/api/v1/admin/game/belmor/test",json={"kind":kind,"target":target,"version":p.game["version"]})
        assert r.status_code==200,r.text
        if "game" in r.json(): p.game=r.json()["game"]
        return r.json()
    assert debug("answers")["answers"]["lock"]=="247"
    debug("jump","room")
    assert p.game["scene"]["id"]=="room" and not p.game["ends_at"]
    p.click("roomletter");p.click("lock");debug("solve")
    p.click("cipher");debug("solve")
    debug("advance_time");assert p.game["ready"]
    p.ok("depart");assert p.game["departed"]
    assert admin.get("/api/v1/me").json()["balance"]==0
    assert Player(admin).game["version"]==real.game["version"]
    debug("reset");assert p.game["stars"]==[] and not p.game["started"]
    content=admin.get("/api/v1/admin/game/belmor").json()
    content["wait_seconds"]=30
    assert admin.put("/api/v1/admin/game/belmor",json=content).status_code==200
    content["scenes"][0]["objects"][0]["rect"]=[.9,.9,.5,.5]
    assert admin.put("/api/v1/admin/game/belmor",json=content).status_code==422

def test_content_validation_rejects_cycles_and_invalid_answers():
    raw=CONTENT.model_dump()
    next(o for o in raw["scenes"][0]["objects"] if o["id"]=="envelope")["requires"]=["p:assemble"]
    try: validate_chapter(Chapter.model_validate(raw))
    except ValueError: pass
    else: raise AssertionError("cycle accepted")
    raw=CONTENT.model_dump()
    raw["puzzles"][0]["answer"]=["Несуществующий фрагмент"]
    try: validate_chapter(Chapter.model_validate(raw))
    except ValueError: pass
    else: raise AssertionError("invalid answer accepted")

def test_focus_travel_photo_and_story_wait(seed):
    c=client_for(1);p=Player(c)
    p.click("train-table")
    assert p.game["focus"]=="train-table"
    p.ok("close_focus")
    assert p.game["focus"] is None
    p.click("case");p.click("photo")
    assert p.game["active"]["puzzle"]["kind"]=="photo"
    assert p.action("solve","photo",answer=["2","1","3","4"]).status_code==400
    p.ok("solve","photo",answer=["1","2","3","4"])
    assert any(n["id"]=="photo" for n in p.game["notes"])
    assert p.action("interact","train-exit").status_code==403
    through_hotel(p)
    assert any(w["id"]=="receipt" for w in p.game["waits"])
    assert p.action("interact","secret").status_code==403
    other=Player(c)
    p.click("room-desk")
    assert other.action("close_focus").status_code==409
    assert c.get("/api/v1/me").json()["balance"]==100

def test_sandbox_wait_can_advance_without_rewards(seed):
    c=client_for(3);p=Player(c,True)
    through_hotel(p)
    r=c.post("/api/v1/admin/game/belmor/test",json={
        "kind":"advance_wait","target":"receipt","version":p.game["version"]})
    assert r.status_code==200,r.text
    p.game=r.json()["game"]
    assert not p.game["waits"]
    p.click("secret")
    assert c.get("/api/v1/me").json()["balance"]==0

def test_legacy_edited_chapter_upgrade_preserves_content():
    from app.game_content import upgrade_exploration
    raw=CONTENT.model_dump()
    added={"train-table","hotel-counter","room-desk","train-exit","station-exit","hotel-stairs","room-exit","photo","hotel-station","station-train"}
    raw.pop("exploration_version");raw["waits"]=[];raw["guides"]=[]
    raw["puzzles"]=[p for p in raw["puzzles"] if p["id"]!="photo"]
    for s in raw["scenes"]:
        s["objects"]=[o for o in s["objects"] if o["id"] not in added]
        for o in s["objects"]:
            for key in ("parent","focus_rect","detail","destination"): o.pop(key)
            if o["id"]=="secret": o["requires"]=[]
            if o["id"]=="ticket": o["label"]="Мой билет"
    upgraded=validate_chapter(upgrade_exploration(Chapter.model_validate(raw)))
    ticket=next(o for o in upgraded.scenes[0].objects if o.id=="ticket")
    assert ticket.label=="Мой билет" and ticket.parent=="train-table"
    assert upgraded.waits and upgraded.exploration_version==2 and upgraded.guides

def test_guided_world_route_and_optional_discovery(seed):
    p=Player(client_for(1))
    assert p.game["guide"]["target"]=="envelope"
    first=p.ok("guide_hint","envelope")["message"]
    second=p.ok("guide_hint","envelope")["message"]
    third=p.ok("guide_hint","envelope")["message"]
    assert len({first,second,third})==3
    assert p.action("guide_hint","lock").status_code==400
    p.click("train-table")
    p.click("envelope");p.click("ticket")
    assert p.game["focus"] is None and p.game["guide"]["target"]=="key"
    assert p.action("interact","train-exit").status_code==403
    p.click("key");p.click("train-table")
    assert p.action("interact","assemble",item="paper").status_code==400
    p.solve("assemble",["Для шкатулки:","вагон.","место.","багаж."],item="key")
    assert p.game["focus"] is None and p.game["guide"]["target"]=="train-exit"
    p.click("train-exit")
    p.click("clock");p.click("klara");p.ok("talk","klara",choice="hello")
    p.solve("schedule","Экспресс, 18:10")
    # Optional station observations do not block travel.
    p.click("station-exit");p.click("laurent");p.ok("talk","laurent",choice="letter")
    assert p.game["guide"]["target"]=="hotel-station"
    p.click("hotel-station");p.click("glass");p.click("tag");p.click("station-exit")
    p.click("hotel-counter");p.solve("ledger",["№ 12 · В. Равель · издатель","№ 8 · К. Вальмон · актриса"],item="glass")
    p.click("hotel-counter");p.solve("envelopes","Красный")
    p.click("hotel-stairs");p.click("room-desk");p.click("roomletter")
    p.solve("lock","247");p.solve("cipher","VILLA")
    assert p.game["stars"]==[0] and p.game["guide"]["waiting"]
    p.ok("dismiss_tip","inventory")
    assert "inventory" in Player(p.client).game["learned"]
