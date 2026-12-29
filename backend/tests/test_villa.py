import time
from types import SimpleNamespace
from concurrent.futures import ThreadPoolExecutor
from conftest import client_for
from test_game import Player, through_hotel
from app.villa_plan import public_plan, valid_plan

PLAN=["a@0,0","b@3,0","c@1,1","d@1,2","e@0,2","f@3,2","g@2,3"]

class Villa(Player):
    def __init__(self,client):
        self.client=client
        self.suffix=""
        self.game=client.get("/api/v1/game/villa").json()
    def action(self,kind,target="",**kwargs):
        r=self.client.post("/api/v1/game/villa/action",json={
            "kind":kind,"target":target,"version":self.game["version"],**kwargs})
        if r.status_code==200:self.game=r.json()["game"]
        return r

def unlock(client,monkeypatch):
    from app import game_routes
    p=Player(client)
    through_hotel(p)
    p.click("roomletter");p.solve("lock","247");p.solve("cipher","VILLA")
    assert client.get("/api/v1/game/villa").status_code==403
    monkeypatch.setattr(game_routes,"time",SimpleNamespace(time=lambda:p.game["ends_at"]+1))

def reach_hall(v):
    assert v.action("scene","villa-gallery").status_code==403
    v.click("villa-invite");v.click("villa-enter")
    v.click("villa-morel");v.ok("talk","villa-morel",choice="show")

def reach_finish(v):
    reach_hall(v)
    v.click("villa-plan")
    assert "answer" not in v.game["active"]["puzzle"]
    v.ok("solve","villa-plan",answer=PLAN)
    v.click("villa-hall-corridor");v.click("villa-corridor-gallery")
    assert v.action("interact","villa-note").status_code==403
    v.click("villa-gallery-fall")
    v.click("villa-inspector");v.ok("talk","villa-inspector",choice="report")
    v.click("villa-folder");v.click("villa-note");v.click("villa-mark")
    assert v.game["guide"]["target"]=="villa-gallery-corridor"
    v.click("villa-gallery-corridor")
    assert v.game["guide"]["target"]=="villa-corridor-hall"
    v.click("villa-corridor-hall")
    v.click("villa-archive")
    assert "answer" not in v.game["active"]["puzzle"]
    assert v.action("solve","villa-archive",answer=["48","40","R-12"]).status_code==400
    v.ok("solve","villa-archive",answer=["60","40","R-12"])
    v.click("villa-hall-corridor");v.click("villa-corridor-gallery")
    v.click("villa-filecheck")
    assert v.action("solve","villa-filecheck",answer=["G-4","21:56","16","После объявления готовности"]).status_code==400
    v.ok("solve","villa-filecheck",answer=["G-4","21:28","16","После объявления готовности"])
    v.click("villa-delorme");v.ok("talk","villa-delorme",choice="alibi")
    assert v.action("interact","villa-hand",item="v-note").status_code==403
    v.click("villa-alibi")
    assert v.action("solve","villa-alibi",answer=["21:42","21:52","21:47 — Делорм в галерее","Делорм вызвал падение"]).status_code==400
    v.ok("solve","villa-alibi",answer=[
        "21:42","21:52","21:47 — Делорм в галерее","Присутствие не доказывает причину падения"])
    v.click("villa-hand",item="v-note")

def test_villa_content_upgrade_and_existing_completion():
    from app.villa_content import build_villa, upgrade_villa
    from app.game_engine import current_guide, initial, validate_chapter
    base=build_villa()
    old=base.model_copy(deep=True)
    old.exploration_version=0
    added={"villa-archive","villa-filecheck","villa-alibi"}
    for scene in old.scenes: scene.objects=[o for o in scene.objects if o.id not in added]
    old.puzzles=[p for p in old.puzzles if p.id not in {"villa-archive-puzzle","villa-file-puzzle","villa-alibi-puzzle"}]
    old.guides=[g for g in old.guides if g.id not in {"v-archive","v-file","v-alibi"}]
    old.tasks=[t for t in old.tasks if t.id!="v-archive"]
    old.notes["custom-note"]="Сохранённая запись"
    upgraded=upgrade_villa(old,base)
    assert upgraded.notes["custom-note"]=="Сохранённая запись"
    assert upgrade_villa(upgraded,base)==upgraded
    validate_chapter(upgraded)
    st=initial(upgraded)
    st["tokens"]=["f:villa-invite","f:villa-morel","p:villa-plan-puzzle","f:villa-gallery-fall",
                  "f:villa-inspector","f:villa-folder","f:villa-note","f:villa-mark","f:villa-delorme","f:villa-hand"]
    assert current_guide(upgraded,st) is None

def test_plan_topology_and_boundaries():
    plan=public_plan()
    assert valid_plan(plan,PLAN)
    alternate=[p.replace("c@1,1","c@1,2").replace("d@1,2","d@1,1") for p in PLAN]
    assert valid_plan(plan,alternate)
    assert not valid_plan(plan,PLAN[:-1])
    assert not valid_plan(plan,PLAN[:-1]+[PLAN[0]])
    assert not valid_plan(plan,["a@9,9"]+PLAN[1:])
    assert not valid_plan(plan,["a@1,0"]+PLAN[1:])
    assert not valid_plan(plan,["a@0,0","b@3,0","c@1,1","d@1,1",*PLAN[4:]])
    assert not valid_plan(plan,["a@00,0"]+PLAN[1:])
    assert not valid_plan(plan,["a@0,0,90"]+PLAN[1:])

def test_main_route_timer_and_optional_rewards(seed,monkeypatch):
    c=client_for(1);unlock(c,monkeypatch);v=Villa(c)
    reach_finish(v)
    assert v.game["stars"]==[0]
    assert 71995<v.game["ends_at"]-v.game["server_now"]<=72000
    end=v.game["ends_at"]
    assert Villa(c).game["ends_at"]==end
    assert c.get("/api/v1/me").json()["balance"]==140
    v.click("villa-gallery-corridor");v.click("villa-corridor-hall")
    v.click("villa-seating")
    assert v.action("solve","villa-seating",answer=["Клара","Верне","Рено"]).status_code==400
    v.ok("solve","villa-seating",answer=["Верне","Клара","Рено"])
    v.click("villa-log")
    puzzle=v.game["active"]["puzzle"]
    assert "answer" not in puzzle
    assert puzzle["supporting_record"] and puzzle["testimony"]
    correct=["21:40 — объявлена готовность зала показа","21:35 — проверен свет над «Вечерней бухтой»",
             "К объявлению свет уже проверили, напитки подали позже."]
    assert v.action("solve","villa-log",answer=correct[:2]).status_code==400
    assert v.action("solve","villa-log",answer=[correct[0],puzzle["rows"][5],correct[2]]).status_code==400
    assert v.action("solve","villa-log",answer=[correct[0],correct[1],puzzle["evidence"][1]]).status_code==400
    v.ok("solve","villa-log",answer=correct)
    assert v.game["stars"]==[0,1,2] and v.game["ends_at"]==end
    assert c.get("/api/v1/me").json()["balance"]==160
    assert c.get("/api/v1/game/villa").json()["stars"]==[0,1,2]
    assert c.get("/api/v1/me").json()["balance"]==160
    # Local playtesting can remove an already running villa wait without changing progress.
    monkeypatch.setenv("VILLA_WAIT_SECONDS","0")
    immediate=Villa(c).game
    assert immediate["ready"] and immediate["ends_at"]<=immediate["server_now"]
    assert immediate["stars"]==[0,1,2]
    assert c.get("/api/v1/me").json()["balance"]==160
    monkeypatch.delenv("VILLA_WAIT_SECONDS")
    from app import game_engine
    monkeypatch.setattr(game_engine,"time",SimpleNamespace(time=lambda:end+1))
    restored=Villa(c)
    assert restored.game["ready"] and restored.game["ends_at"]==end
    assert not any(c["playable"] for c in restored.game["chapter_route"] if c["number"]==3)

def test_versions_and_invalid_plan_do_not_change_progress(seed,monkeypatch):
    c=client_for(1);unlock(c,monkeypatch);v=Villa(c);reach_hall(v);v.click("villa-plan")
    old=v.game["version"]
    assert v.action("solve","villa-plan",answer=PLAN[:-1]).status_code==400
    body={"kind":"solve","target":"villa-plan","answer":PLAN,"version":old}
    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses=list(pool.map(lambda _:c.post("/api/v1/game/villa/action",json=body).status_code,range(2)))
    assert sorted(statuses)==[200,409]
    assert Villa(c).game["active"] is None
