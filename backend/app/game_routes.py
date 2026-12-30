from copy import deepcopy
import hashlib
import json
from typing import Literal
import time
from fastapi import Depends, Header, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from .game_content import Chapter, BELMOR_DRAFT_MAP
from .chapter_registry import chapters
from .chapters.full_game_upgrade import requires_full_game_review
from .game_engine import (validate_chapter, content, initial, view, act, reconcile,
                          meets, grant, finish_object, find_scene, find_object, puzzle_for, update_waits)
from .models import GameProgress, GameContent
from .services import locked_user, fail, audit

class Action(BaseModel):
    model_config=ConfigDict(extra="forbid")
    kind: Literal["scene","interact","talk","solve","hint","guide_hint","dismiss_tip","close","close_focus","depart","brush"]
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

def content_etag(ch):
    data=json.dumps(ch.model_dump(mode="json"),sort_keys=True,ensure_ascii=False,separators=(",",":"))
    return '"'+hashlib.sha256(data.encode("utf-8")).hexdigest()+'"'

def install_game(app,current,mutation,admin,admin_write,writing):
    for spec in chapters().values(): validate_chapter(spec.chapter,spec)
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
    def published_ready(db,spec):
        if not spec: return False
        ch=content(db,spec.slug)
        return ch.published and not requires_full_game_review(ch,spec.chapter)
    def unlocked(db,slug,user,sandbox,seen=None):
        spec=chapters().get(slug)
        if not spec or (spec.admin_only and not user["admin"]): return False
        # Administrative previews have separate saves and never award currency.
        if sandbox and user["admin"]: return True
        ch=content(db,slug)
        if requires_full_game_review(ch,spec.chapter): return False
        if not ch.published and not (sandbox and user["admin"]): return False
        if spec.previous is None: return True
        seen=set() if seen is None else seen
        if slug in seen: return False
        seen.add(slug)
        previous=chapters().get(spec.previous)
        if not previous or previous.number!=spec.number-1 or not unlocked(db,spec.previous,user,sandbox,seen):
            return False
        first=content(db,spec.previous)
        row=db.scalar(select(GameProgress).where(GameProgress.user_id==user["id"],
            GameProgress.chapter==first.id,GameProgress.sandbox==sandbox))
        if not row or row.state.get("started_at") is None: return False
        state=deepcopy(row.state)
        update_waits(first,state)
        return bool(meets(first.finish,state) and meets(previous.transition_requires,state)
                    and time.time()>=state["started_at"]+first.wait_seconds)
    def check_route(db,slug,user,sandbox):
        if slug not in chapters(): fail("История не найдена",404)
        if not unlocked(db,slug,user,sandbox):
            fail("Глава пока недоступна. Заверши предыдущую главу и дождись продолжения.",403)
    def present(db,ch,st,version,sandbox,user):
        data=view(ch,st,version,sandbox)
        route=[]
        for spec in chapters().values():
            available=unlocked(db,spec.slug,user,sandbox)
            if available or sandbox:
                entry=content(db,spec.slug)
                route.append({"number":spec.number,"slug":spec.slug,"title":entry.title,
                              "locations":spec.locations,"playable":available})
        data["chapter_route"]=route
        next_spec=next((s for s in chapters().values() if s.previous and
                        chapters().get(s.previous) and chapters()[s.previous].chapter.id==ch.id),None)
        data["next_chapter"]=next((r for r in route if next_spec and r.get("slug")==next_spec.slug
                                   and r["playable"]),None)
        if sandbox:
            occupied={s.number for s in chapters().values()}
            route.extend({"number":i+2,"title":title,"locations":locations,"playable":False}
                for i,(title,locations) in enumerate(BELMOR_DRAFT_MAP) if i>0 and i+2 not in occupied)
        return data

    @app.get("/api/v1/game/{slug}")
    def get_game(slug:str,sandbox:bool=False,user=Depends(current)):
        access(user,sandbox)
        with writing() as db:
            check_route(db,slug,user,sandbox);ch=content(db,slug)
            row=row_for(db,user,ch,sandbox)
            st=deepcopy(row.state)
            if update_waits(ch,st):
                reconcile(db,ch,st,user["id"],sandbox);save(row,st)
            return present(db,ch,row.state,row.version,sandbox,user)

    @app.post("/api/v1/game/{slug}/action")
    def game_action(slug:str,data:Action,sandbox:bool=False,user=Depends(mutation)):
        access(user,sandbox)
        with writing() as db:
            check_route(db,slug,user,sandbox);ch=content(db,slug)
            row=row_for(db,user,ch,sandbox);version_check(row,data.version)
            st=deepcopy(row.state)
            update_waits(ch,st)
            message=act(db,ch,st,user["id"],sandbox,data)
            reconcile(db,ch,st,user["id"],sandbox)
            save(row,st)
            return {"game":present(db,ch,st,row.version,sandbox,user),"message":message}

    @app.get("/api/v1/admin/game/catalog")
    def game_catalog(user=Depends(admin)):
        with writing() as db:
            result=[]
            for spec in chapters().values():
                ch=content(db,spec.slug)
                previous=chapters().get(spec.previous) if spec.previous else None
                previous_ready=not spec.previous or published_ready(db,previous)
                try:
                    validate_chapter(ch,spec)
                    valid=True
                except ValueError:
                    valid=False
                needs_review=requires_full_game_review(ch,spec.chapter)
                result.append({"slug":spec.slug,"number":spec.number,"title":ch.title,
                               "published":ch.published,"can_publish":valid and previous_ready and not needs_review,
                               "valid":valid,"previous_ready":previous_ready,"needs_review":needs_review})
            return result

    @app.get("/api/v1/admin/game/{slug}")
    def get_content(slug:str,response:Response,user=Depends(admin)):
        with writing() as db:
            ch=content(db,slug)
            response.headers["ETag"]=content_etag(ch)
            return ch.model_dump(mode="json")

    @app.put("/api/v1/admin/game/{slug}")
    def put_content(slug:str,ch:Chapter,if_match:str|None=Header(default=None),user=Depends(admin_write)):
        spec=chapters().get(slug)
        if not spec: fail("История не найдена",404)
        if not if_match: fail("Обнови редактор перед сохранением истории",428)
        if ch.id!=spec.chapter.id: fail("Нельзя менять идентификатор главы")
        if ch.published and requires_full_game_review(ch,spec.chapter):
            fail("Проверь сохранённую версию главы перед публикацией",409)
        try: validate_chapter(ch,spec)
        except ValueError as e: fail(str(e))
        with writing() as db:
            if not str(db.bind.url).startswith("sqlite"):
                from sqlalchemy import text
                db.execute(text("SELECT pg_advisory_xact_lock(734193)"))
            existing=db.scalar(select(GameContent).where(GameContent.id==ch.id).with_for_update())
            if if_match!=content_etag(content(db,slug)):
                fail("История изменена в другом окне. Обнови редактор перед сохранением.",409)
            if ch.published and not content(db,slug).published and spec.previous:
                previous=chapters().get(spec.previous)
                if not published_ready(db,previous):
                    fail("Сначала опубликуй предыдущую главу",409)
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
            return {"ok":True,"etag":content_etag(ch)}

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
            return {"game":present(db,ch,st,row.version,True,user),"message":"Тестовый прогресс обновлён"}
