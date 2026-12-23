"""Server-authoritative game actions, content validation and public projection."""
import time
from copy import deepcopy
from .game_content import Chapter, CHAPTERS, upgrade_exploration
from .models import GameContent
from .services import fail, change_wallet

def validate_chapter(ch):
    scenes={s.id:s for s in ch.scenes}
    puzzles={p.id:p for p in ch.puzzles}
    objects=[o for s in ch.scenes for o in s.objects]
    if not scenes or len(scenes)!=len(ch.scenes) or len(puzzles)!=len(ch.puzzles) or len({o.id for o in objects})!=len(objects):
        raise ValueError("Повторяющиеся идентификаторы")
    known={"f:"+o.id for o in objects}|{"p:"+p for p in puzzles}|{"i:"+i for i in ch.items}|{"w:"+w.id for w in ch.waits}
    if len({w.id for w in ch.waits})!=len(ch.waits): raise ValueError("Повтор ожидания")
    for w in ch.waits:
        if not w.starts: raise ValueError("Ожиданию нужно условие начала")
        if any(t not in known for t in w.starts): raise ValueError("Неизвестное условие ожидания")
    grants={"n:"+n for n in ch.notes}|known
    def check(tokens, allowed):
        if any(t not in allowed for t in tokens): raise ValueError("Неизвестная ссылка: "+str(tokens))
    for s in ch.scenes:
        check(s.requires,known)
        if not set(s.search)<={o.id for o in s.objects}: raise ValueError("Цель поиска отсутствует")
        if not s.image.startswith(("/game-","/uploads/")) or ".." in s.image:
            raise ValueError("Недопустимый путь изображения")
        for o in s.objects:
            check(o.requires,known);check(o.grants,grants)
            if o.parent and not any(p.id==o.parent and p.kind=="focus" for p in s.objects):
                raise ValueError("Крупный план не найден")
            if o.kind=="focus" and not o.focus_rect: raise ValueError("Нет области крупного плана")
            if o.kind=="travel" and o.destination not in scenes: raise ValueError("Выход не найден")
            if o.uses: check(["i:"+o.uses],known)
            if o.kind=="puzzle" and o.puzzle not in puzzles: raise ValueError("Головоломка не найдена")
            if o.kind=="talk" and not o.choices: raise ValueError("Нет реплик")
            if len({c.id for c in o.choices})!=len(o.choices): raise ValueError("Повторяющиеся реплики")
            for c in o.choices: check(c.requires,known);check(c.grants,grants)
    for p in ch.puzzles:
        if not p.hints: raise ValueError("Нужна подсказка")
        if p.kind in ("order","photo") and (not isinstance(p.answer,list) or sorted(p.answer)!=sorted(p.options)):
            raise ValueError("Проверь фрагменты")
        if p.kind=="photo" and (not p.image.startswith(("/game-","/uploads/")) or not p.image_rect
                or sorted(p.options)!=["1","2","3","4"]):
            raise ValueError("Проверь фотографию")
        if p.kind=="match" and (not isinstance(p.answer,list) or len(p.answer)!=len(p.rows) or any(a not in p.options for a in p.answer) or len(set(p.answer))!=len(p.answer)):
            raise ValueError("Проверь сопоставление")
        if p.kind in ("choice","code","cipher") and not isinstance(p.answer,str): raise ValueError("Проверь ответ")
        if p.kind=="choice" and p.answer not in p.options: raise ValueError("Ответ отсутствует среди вариантов")
        if p.kind=="code" and (not p.answer.isdigit() or len(p.answer)>8): raise ValueError("Некорректный код")
    for t in ch.tasks:
        if t.scene not in scenes: raise ValueError("Сцена задания отсутствует")
        check(t.requires+t.done,known);check(["i:"+i for i in t.items],known)
    for req in ch.star_requirements: check(req,known)
    check(ch.finish,known)
    # Compute reachable actions until a fixed point. Unresolved actions imply
    # circular dependencies or a scene that cannot be entered.
    reachable=set()
    visited=set()
    while True:
        before=(len(reachable),len(visited))
        for w in ch.waits:
            if set(w.starts)<=reachable: reachable.add("w:"+w.id)
        for s in ch.scenes:
            if not set(s.requires)<=reachable: continue
            visited.add(s.id)
            for o in s.objects:
                if not set(o.requires)<=reachable or (o.uses and "i:"+o.uses not in reachable): continue
                reachable.add("f:"+o.id);reachable.update(o.grants)
                if o.kind=="puzzle": reachable.add("p:"+o.puzzle)
                for c in o.choices:
                    if set(c.requires)<=reachable: reachable.update(c.grants)
        if before==(len(reachable),len(visited)): break
    if len(visited)!=len(scenes) or any("f:"+o.id not in reachable for o in objects) or any("p:"+p not in reachable for p in puzzles):
        raise ValueError("Есть недостижимая сцена, объект или циклическая зависимость")
    if not set(ch.finish).issubset(reachable) or any(not set(r)<=reachable for r in ch.star_requirements):
        raise ValueError("Недостижимая цель")
    return ch

def content(db,slug="belmor"):
    base=CHAPTERS.get(slug)
    if not base: fail("История не найдена",404)
    row=db.get(GameContent,base.id)
    return upgrade_exploration(Chapter.model_validate(row.content)) if row else base

def initial(ch):
    return {"scene":ch.scenes[0].id,"tokens":[],"notes":[],"active":None,"hints":{},"stars":[],
            "started_at":None,"visited":[ch.scenes[0].id],"started":False,"awards":{},"focus":None,"waits":{}}

def tokens(st): return set(st["tokens"])
def meets(req,st): return set(req)<=tokens(st)
def find_scene(ch,id):
    return next((s for s in ch.scenes if s.id==id),None)
def find_object(ch,st,id):
    scene=find_scene(ch,st["scene"])
    obj=next((o for o in scene.objects if o.id==id),None) if scene else None
    if not obj or not meets(obj.requires,st): fail("Объект пока недоступен",403)
    return obj
def grant(st,values):
    st["tokens"]=sorted(tokens(st)|set(values))
    for v in values:
        if v.startswith("n:") and v[2:] not in st["notes"]: st["notes"].append(v[2:])
def finish_object(st,o):
    grant(st,["f:"+o.id]+o.grants)
    if o.kind=="puzzle": grant(st,["p:"+o.puzzle])
    st["active"]=None
def puzzle_for(ch,id):
    return next(p for p in ch.puzzles if p.id==id)
def correct(p,answer):
    if p.kind in ("code","choice","cipher"):
        return isinstance(answer,str) and answer.strip().upper()==str(p.answer).upper()
    return isinstance(answer,list) and answer==p.answer

def update_waits(ch,st,now=None):
    now=time.time() if now is None else now
    before=deepcopy((st.get("waits",{}),st["tokens"]))
    waits=st.setdefault("waits",{})
    for w in ch.waits:
        if meets(w.starts,st):
            waits.setdefault(w.id,now)
            if now>=waits[w.id]+w.seconds: grant(st,["w:"+w.id])
    return before!=(waits,st["tokens"])

def reconcile(db,ch,st,uid,sandbox):
    update_waits(ch,st)
    if meets(ch.finish,st) and st["started_at"] is None: st["started_at"]=time.time()
    if meets(ch.finish,st):
        for i,req in enumerate(ch.star_requirements):
            if i not in st["stars"] and meets(req,st):
                if not sandbox and ch.rewards[i]:
                    change_wallet(db,uid,ch.rewards[i],f"{ch.story} · звезда {i+1}","game",f"game:{uid}:{ch.id}:star:{i}")
                st["stars"].append(i)
                st.setdefault("awards",{})[str(i)]=ch.rewards[i]
    st["stars"].sort()

def act(db,ch,st,uid,sandbox,action):
    kind=action.kind
    st["started"]=True
    if kind=="scene":
        s=find_scene(ch,action.target)
        if not s or not meets(s.requires,st): fail("Сцена закрыта",403)
        if st["scene"]!=s.id: st["active"]=None;st["focus"]=None
        st["scene"]=s.id
        st["visited"]=sorted(set(st["visited"])|{s.id})
        return ""
    if kind=="close":
        st["active"]=None
        return ""
    if kind=="close_focus":
        st["focus"]=None
        return ""
    if kind=="depart":
        if st["started_at"] is None or time.time()<st["started_at"]+ch.wait_seconds:
            fail("До ужина ещё нужно подождать")
        st["departed"]=True
        st["active"]=None
        return "Путь на виллу открыт"
    if kind=="hint":
        o=find_object(ch,st,action.target)
        p=puzzle_for(ch,o.puzzle) if o.puzzle else None
        scene=find_scene(ch,st["scene"])
        if not p and o.id in scene.search:
            x,y,w,h=o.rect
            horizontal="слева" if x+w/2 < .33 else "справа" if x+w/2 > .67 else "в центре"
            vertical="в верхней части" if y+h/2 < .33 else "в нижней части" if y+h/2 > .67 else "на средней высоте"
            hints=["Осмотри детали сцены внимательнее.",
                   "Ищи предмет "+horizontal+", "+vertical+".",
                   "Увеличь изображение и проверь область "+horizontal+", "+vertical+"."]
            key="search:"+scene.id+":"+o.id
            level=min(st["hints"].get(key,0)+1,len(hints))
            st["hints"][key]=level
            return hints[level-1]
        if not p: fail("Для объекта нет подсказки")
        level=min(st["hints"].get(p.id,0)+1,len(p.hints))
        st["hints"][p.id]=level
        return p.hints[level-1]
    o=find_object(ch,st,action.target)
    if kind=="interact":
        if o.kind=="focus":
            st["focus"]=o.id
            return ""
        if o.kind=="travel":
            target=find_scene(ch,o.destination)
            if not target or not meets(target.requires,st): fail("Путь пока закрыт",403)
            st["scene"]=target.id;st["focus"]=None;st["active"]=None
            st["visited"]=sorted(set(st["visited"])|{target.id})
            return ""
        if "f:"+o.id in tokens(st) and o.kind!="talk": return "Уже осмотрено"
        if o.uses and (action.item!=o.uses or "i:"+o.uses not in tokens(st)):
            fail("Выбери подходящий предмет в инвентаре")
        if o.kind in ("puzzle","talk"):
            st["active"]=o.id
            return ""
        finish_object(st,o)
        return o.message or ("Найдено: "+o.label if o.kind=="pick" else o.label)
    if kind=="talk":
        if st["active"]!=o.id or o.kind!="talk": fail("Диалог закрыт")
        c=next((c for c in o.choices if c.id==action.choice and meets(c.requires,st)),None)
        if not c: fail("Реплика недоступна")
        grant(st,["f:"+o.id]+o.grants+c.grants)
        st["active"]=None
        return c.reply
    if kind=="solve":
        if st["active"]!=o.id or o.kind!="puzzle": fail("Головоломка закрыта")
        p=puzzle_for(ch,o.puzzle)
        if not correct(p,action.answer): fail(p.error_message,400)
        finish_object(st,o)
        return "Головоломка решена"
    fail("Неизвестное действие")

def view(ch,st,version,sandbox,now=None):
    now=time.time() if now is None else now
    current=find_scene(ch,st["scene"]) or ch.scenes[0]
    ts=tokens(st)
    objects=[]
    for o in current.objects:
        if not meets(o.requires,st): continue
        done="f:"+o.id in ts and o.kind!="talk"
        detail_text=""
        if o.detail:
            detail_text=next((ch.items[t[2:]].get("description","") for t in o.grants
                              if t.startswith("i:") and t[2:] in ch.items),o.message)
        objects.append({"id":o.id,"rect":o.rect,"label":o.label,"kind":o.kind,"done":done,
                        "parent":o.parent,"focus_rect":o.focus_rect,"detail":o.detail,
                        "destination":o.destination,"detail_text":detail_text})
    active=None
    if st["active"]:
        o=next((o for o in current.objects if o.id==st["active"]),None)
        if o and o.kind=="puzzle":
            p=puzzle_for(ch,o.puzzle)
            public=p.model_dump(exclude={"answer","hints","error_message"})
            if p.kind=="code": public["code_length"]=len(p.answer)
            active={"id":o.id,"type":"puzzle","puzzle":public}
        elif o and o.kind=="talk":
            active={"id":o.id,"type":"talk","title":o.label,
                    "choices":[{"id":c.id,"text":c.text} for c in o.choices if meets(c.requires,st)]}
    end=st["started_at"]+ch.wait_seconds if st["started_at"] is not None else None
    return {"chapter":{"id":ch.id,"story":ch.story,"title":ch.title,"description":ch.description},
        "version":version,"sandbox":sandbox,"focus":st.get("focus"),
        "waits":[{"id":w.id,"title":w.title,"ends_at":st.get("waits",{}).get(w.id,0)+w.seconds}
                 for w in ch.waits if w.id in st.get("waits",{}) and "w:"+w.id not in ts],
        "scene":{"id":current.id,"title":current.title,"image":current.image,"objects":objects,
            "search":[{"id":i,"text":label,"found":"f:"+i in ts} for i,label in current.search.items()]},
        "map":[{"id":s.id,"title":s.title,"available":meets(s.requires,st),"visited":s.id in st["visited"]} for s in ch.scenes],
        "items":[{"id":i,**ch.items[i]} for i in ch.items if "i:"+i in ts],
        "notes":[{"id":n,"text":ch.notes[n]} for n in st["notes"] if n in ch.notes],
        "tasks":[{"id":t.id,"title":t.title,"description":t.description,"optional":t.optional,
                  "reward":ch.rewards[t.reward_star] if t.reward_star is not None else None,
                  "status":"выполнено" if meets(t.done+["i:"+i for i in t.items],st) else "в процессе" if meets(t.requires,st) and t.scene==st["scene"] and st.get("started") else "доступно" if meets(t.requires,st) else "недоступно"} for t in ch.tasks],
        "stars":st["stars"],"earned":sum(st.get("awards",{}).values()),"started":st.get("started",False),
        "active":active,"ends_at":end,"server_now":now,"ready":end is not None and now>=end,
        "departed":st.get("departed",False)}
