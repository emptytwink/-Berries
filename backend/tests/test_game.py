from concurrent.futures import ThreadPoolExecutor
from conftest import client_for
from app.game_content import CONTENT, Chapter
from app.game_engine import validate_chapter

BASE="/api/v1/game/belmor"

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

def test_full_chapter_rewards_timer_and_restore(seed):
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
    raw["scenes"][0]["objects"][0]["requires"]=["p:assemble"]
    try: validate_chapter(Chapter.model_validate(raw))
    except ValueError: pass
    else: raise AssertionError("cycle accepted")
    raw=CONTENT.model_dump()
    raw["puzzles"][0]["answer"]=["Несуществующий фрагмент"]
    try: validate_chapter(Chapter.model_validate(raw))
    except ValueError: pass
    else: raise AssertionError("invalid answer accepted")
