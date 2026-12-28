from copy import deepcopy
from typing import Literal
import time
from fastapi import Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from .game_content import Chapter, CHAPTERS
from .game_engine import (validate_chapter, content, initial, view, act, reconcile,
                          meets, grant, finish_object, find_scene, find_object, puzzle_for, update_waits)
from .models import GameProgress, GameContent
from .services import locked_user, fail, audit
from .game_content import BELMOR_DRAFT_MAP

class Action(BaseModel):
    model_config=ConfigDict(extra="forbid")
    kind: Literal["scene","interact","talk","solve","hint","guide_hint","dismiss_tip","close","close_focus","depart"]
    target: str = Field(default="",max_length=80)
    item: str = Field(default="",max_length=80)
    choice: str = Field(default="",max_length=80)
    answer: str | list[str] | None = None
    version: int = Field(ge=0)

class TestAction(BaseModel):
    model_config=ConfigDict(extra="forbid")
    kind: Literal["reset","jump","solve","advance_time","advance_wait","answers"]
    target: str = Field(default="",max_length=80)
    version: int = Field(ge=0)

def install_game(app,current,mutation,admin,admin_write,writing):
    for chapter in CHAPTERS.values(): validate_chapter(chapter)
    def access(user,sandbox):
        if sandbox and not user["admin"]: fail("Доступ запрещён",403)
    def row_for(db,user,ch,sandbox):
        locked_user(db,user["id"])
        row=db.scalar(select(GameProgress).where(GameProgress.user_id==user["id"],
            GameProgress.chapter==ch.id,GameProgress.sandbox==sandbox).with_for_update())
        if not row:
            row=GameProgress(user_id=user["id"],chapter=ch.id,sandbox=sandbox,version=0,state=initial(ch))
            db.add(row);db.flush()
        return row
    def version_check(row,version):
        if row.version!=version: fail("Прогресс изменился на другом устройстве. Обнови сцену.",409)
    def save(row,st):
        row.state=st;row.version+=1
    def playable(ch,user):
        if not ch.published and not user["admin"]: fail("История пока недоступна",404)
    def villa_unlocked(db,user,sandbox):
        first=content(db,"belmor")
        row=db.scalar(select(GameProgress).where(GameProgress.user_id==user["id"],
            GameProgress.chapter==first.id,GameProgress.sandbox==sandbox))
        return bool(row and row.state.get("started_at") is not None
                    and meets(first.finish,row.state)
                    and time.time()>=row.state["started_at"]+first.wait_seconds)
    def check_route(db,slug,user,sandbox):
        if slug=="villa" and not villa_unlocked(db,user,sandbox):
            fail("Глава откроется после завершения первой главы и ожидания.",403)
    def present(db,ch,st,version,sandbox,user):
        data=view(ch,st,version,sandbox)
        first=content(db,"belmor");second=content(db,"villa")
        unlocked=second.published and villa_unlocked(db,user,sandbox)
        data["chapter_route"]=[
            {"number":1,"slug":"belmor","title":first.title,"locations":"Купе, вокзал, отель, номер","playable":True}]
        if unlocked or sandbox:
            data["chapter_route"].append({"number":2,"slug":"villa","title":second.title,"locations":"Вилла, галерея",
                                          "playable":unlocked})
        if sandbox:
            data["chapter_route"].extend({"number":i+2,"title":title,"locations":locations,"playable":False}
                for i,(title,locations) in enumerate(BELMOR_DRAFT_MAP) if i>0)
        return data

    @app.get("/api/v1/game/{slug}")
    def get_game(slug:str,sandbox:bool=False,user=Depends(current)):
        access(user,sandbox)
        with writing() as db:
            ch=content(db,slug);playable(ch,user);check_route(db,slug,user,sandbox)
            row=row_for(db,user,ch,sandbox)
            st=deepcopy(row.state)
            if update_waits(ch,st):
                reconcile(db,ch,st,user["id"],sandbox);save(row,st)
            return present(db,ch,row.state,row.version,sandbox,user)

    @app.post("/api/v1/game/{slug}/action")
    def game_action(slug:str,data:Action,sandbox:bool=False,user=Depends(mutation)):
        access(user,sandbox)
        with writing() as db:
            ch=content(db,slug);playable(ch,user);check_route(db,slug,user,sandbox)
            row=row_for(db,user,ch,sandbox);version_check(row,data.version)
            st=deepcopy(row.state)
            update_waits(ch,st)
            message=act(db,ch,st,user["id"],sandbox,data)
            reconcile(db,ch,st,user["id"],sandbox)
            save(row,st)
            return {"game":present(db,ch,st,row.version,sandbox,user),"message":message}

    @app.get("/api/v1/admin/game/{slug}")
    def get_content(slug:str,user=Depends(admin)):
        with writing() as db:
            return content(db,slug).model_dump(mode="json")

    @app.put("/api/v1/admin/game/{slug}")
    def put_content(slug:str,ch:Chapter,user=Depends(admin_write)):
        base=CHAPTERS.get(slug)
        if not base: fail("История не найдена",404)
        if ch.id!=base.id: fail("Нельзя менять идентификатор главы")
        try: validate_chapter(ch)
        except ValueError as e: fail(str(e))
        with writing() as db:
            if not str(db.bind.url).startswith("sqlite"):
                from sqlalchemy import text
                db.execute(text("SELECT pg_advisory_xact_lock(734193)"))
            existing=db.scalar(select(GameContent).where(GameContent.id==ch.id).with_for_update())
            has_progress=db.scalar(select(GameProgress.id).where(GameProgress.chapter==ch.id).limit(1))
            if has_progress:
                old=content(db,slug)
                if not ({s.id for s in old.scenes}<={s.id for s in ch.scenes}
                    and {o.id for s in old.scenes for o in s.objects}<={o.id for s in ch.scenes for o in s.objects}
                    and set(old.items)<=set(ch.items) and {p.id for p in old.puzzles}<={p.id for p in ch.puzzles}):
                    fail("Нельзя удалять идентификаторы существующего прохождения",409)
            if existing: existing.content=ch.model_dump(mode="json")
            else: db.add(GameContent(id=ch.id,content=ch.model_dump(mode="json")))
            audit(db,user["id"],"game.content",ch.id)
            return {"ok":True}

    @app.post("/api/v1/admin/game/{slug}/test")
    def test_action(slug:str,data:TestAction,user=Depends(admin_write)):
        with writing() as db:
            ch=content(db,slug);row=row_for(db,user,ch,True);version_check(row,data.version)
            st=deepcopy(row.state)
            if data.kind=="answers":
                return {"answers":{p.id:p.answer for p in ch.puzzles}}
            if data.kind=="reset": st=initial(ch)
            elif data.kind=="advance_time":
                if st["started_at"] is None: fail("Ожидание ещё не началось")
                st["started_at"]=time.time()-ch.wait_seconds-1
            elif data.kind=="advance_wait":
                w=next((w for w in ch.waits if w.id==data.target),None)
                if not w or w.id not in st.get("waits",{}): fail("Ожидание ещё не началось")
                st["waits"][w.id]=time.time()-w.seconds-1
            elif data.kind=="solve":
                o=find_object(ch,st,st["active"] or "")
                if o.kind!="puzzle": fail("Открой головоломку")
                finish_object(st,o)
            elif data.kind=="jump":
                target=find_scene(ch,data.target)
                if not target: fail("Сцена не найдена")
                # Sandbox only. Resolve prerequisites in content order.
                for _ in range(len(ch.scenes)+2):
                    if meets(target.requires,st): break
                    for s in ch.scenes:
                        if meets(target.requires,st): break
                        if not meets(s.requires,st): continue
                        for o in s.objects:
                            if not meets(o.requires,st) or (o.uses and "i:"+o.uses not in st["tokens"]): continue
                            finish_object(st,o)
                            for c in o.choices:
                                if meets(c.requires,st): grant(st,c.grants)
                if not meets(target.requires,st): fail("Не удалось открыть сцену")
                st["scene"]=target.id;st["active"]=None;st["focus"]=None
                st["visited"]=sorted(set(st["visited"])|{target.id});st["started"]=True
            reconcile(db,ch,st,user["id"],True);save(row,st)
            return {"game":view(ch,st,row.version,True),"message":"Тестовый прогресс обновлён"}
