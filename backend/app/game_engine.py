"""Server-authoritative game actions, content validation and public projection."""
import os
import re
import time
from collections import deque
from copy import deepcopy
from .game_content import Chapter
from .chapter_registry import chapters, by_id, BUILTIN_PUZZLES
from .models import GameContent
from .services import fail, change_wallet
from .villa_plan import valid_plan, plan_has_solution, DIRS, OPPOSITE
from .chapters.ch06 import brush as plate_brush

def asset_path(path):
    return (path.startswith(("/game-", "/uploads/")) or
            bool(__import__("re").fullmatch(r"/chapters/ch\d{2}/[a-zA-Z0-9_./-]+", path))) and ".." not in path

def validate_chapter(ch, spec=None):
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
    if spec:
        check(spec.transition_requires,known)
    def check_asset(path):
        if not asset_path(path): raise ValueError("Недопустимый путь изображения")
        if spec and spec.number>2 and not path.startswith(f"/chapters/ch{spec.number:02d}/"):
            raise ValueError("Изображение должно находиться в папке главы")
    if spec:
        for sid, states in spec.visual_states.items():
            if sid not in scenes: raise ValueError("Неизвестная сцена состояния")
            for req, image, portrait in states:
                check(req, known)
                check_asset(image)
                if portrait: check_asset(portrait)
        for scene_id, visual in spec.visuals.items():
            if scene_id not in scenes: raise ValueError("Неизвестная сцена оформления")
            for key in ("image","portrait","source_image"):
                if visual.get(key): check_asset(visual[key])
            for key in ("focus_images","portrait_focus_images"):
                for path in visual.get(key,{}).values(): check_asset(path)
            for key in ("landscape_rects","portrait_rects","view_rects","portrait_view_rects"):
                for rect in visual.get(key,{}).values():
                    x,y,w,h=rect
                    if min(x,y)<0 or min(w,h)<=0 or x+w>1 or y+h>1:
                        raise ValueError("Некорректная область оформления")
    for w in ch.waits: check(w.grants,grants)
    for s in ch.scenes:
        check(s.requires,known)
        if not set(s.search)<={o.id for o in s.objects}: raise ValueError("Цель поиска отсутствует")
        check_asset(s.image)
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
        if p.kind not in BUILTIN_PUZZLES:
            if not spec or p.kind not in spec.puzzle_handlers:
                raise ValueError("Неизвестный тип головоломки: "+p.kind)
            spec.puzzle_handlers[p.kind].validate(p)
        if not p.hints: raise ValueError("Нужна подсказка")
        if p.kind in ("order","photo") and (not isinstance(p.answer,list) or sorted(p.answer)!=sorted(p.options)):
            raise ValueError("Проверь фрагменты")
        if p.kind=="photo" and (not asset_path(p.image) or not p.image_rect
                or sorted(p.options)!=["1","2","3","4"]):
            raise ValueError("Проверь фотографию")
        if p.image: check_asset(p.image)
        if p.kind=="match" and (not isinstance(p.answer,list) or len(p.answer)!=len(p.rows) or any(a not in p.options for a in p.answer) or len(set(p.answer))!=len(p.answer)):
            raise ValueError("Проверь сопоставление")
        if p.kind in ("choice","code","cipher") and not isinstance(p.answer,str): raise ValueError("Проверь ответ")
        if p.kind=="choice" and p.answer not in p.options: raise ValueError("Ответ отсутствует среди вариантов")
        if p.kind=="code" and (not p.answer.isdigit() or len(p.answer)>8): raise ValueError("Некорректный код")
        if p.kind=="timetable":
            if (not isinstance(p.answer,list) or len(p.answer)!=3 or len(p.options)<2
                    or not all(", " in o for o in p.options) or not p.evidence
                    or p.answer[1] not in [o.split(", ")[0] for o in p.options]
                    or not p.answer[2].isdigit()):
                raise ValueError("Проверь расписание")
        if p.kind=="plan":
            if not p.plan: raise ValueError("Нет фрагментов плана")
            plan=p.plan.model_dump()
            ids=[piece["id"] for piece in plan["pieces"]]
            if len(set(ids))!=len(ids) or sum(len(piece["cells"]) for piece in plan["pieces"])!=plan["size"]**2:
                raise ValueError("Некорректный набор фрагментов")
            for piece in plan["pieces"]:
                cells=[(c["x"],c["y"]) for c in piece["cells"]]
                if len(set(cells))!=len(cells) or min(x for x,y in cells)!=0 or min(y for x,y in cells)!=0:
                    raise ValueError("Некорректные координаты фрагмента")
                if any(x>=plan["size"] or y>=plan["size"] for x,y in cells): raise ValueError("Фрагмент вне поля")
                by_pos=dict(zip(cells,piece["cells"]))
                seen={cells[0]};queue=list(seen)
                while queue:
                    x,y=queue.pop()
                    for d,(dx,dy) in enumerate(DIRS):
                        pos=(x+dx,y+dy)
                        if pos in by_pos:
                            if by_pos[x,y]["edges"][d]!=by_pos[pos]["edges"][OPPOSITE[d]]:
                                raise ValueError("Линии внутри фрагмента не совпадают")
                            if pos not in seen:seen.add(pos);queue.append(pos)
                if len(seen)!=len(cells): raise ValueError("Фрагмент должен быть связным")
            labels=[c["label"] for piece in plan["pieces"] for c in piece["cells"] if c["label"]]
            if not plan["labels"] or sorted(labels)!=sorted(plan["labels"]) or len(set(labels))!=len(labels):
                raise ValueError("Проверь обозначения помещений")
            if not plan_has_solution(plan): raise ValueError("План не имеет допустимого решения")
        if p.kind=="seating" and (len(p.rows)!=3 or len(set(p.options))!=3 or not isinstance(p.answer,list)
                                  or sorted(p.answer)!=sorted(p.options)):
            raise ValueError("Некорректная рассадка")
        if p.kind=="evidence":
            if (not isinstance(p.answer,list) or len(p.answer)!=(3 if p.supporting_record else 2)
                    or p.answer[0] not in p.rows or p.answer[-1] not in p.evidence
                    or (p.supporting_record and (not p.testimony or p.answer[1] not in p.rows
                                                or p.answer[0]==p.answer[1]))):
                raise ValueError("Некорректная запись журнала")
        if p.kind=="deduction":
            if (not p.sources or not p.questions or not isinstance(p.answer,list)
                    or len(p.answer)!=len(p.questions)
                    or any((q.input=="choice" and (len(q.options)<2 or a not in q.options
                                                   or len(set(q.options))!=len(q.options)))
                           or (q.input=="number" and not a.isdigit())
                           or (q.input=="time" and not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]",a))
                           for a,q in zip(p.answer,p.questions))):
                raise ValueError("Некорректная проверка улик")
    for t in ch.tasks:
        if t.scene not in scenes: raise ValueError("Сцена задания отсутствует")
        check(t.requires+t.done,known);check(["i:"+i for i in t.items],known)
    for req in ch.star_requirements: check(req,known)
    check(ch.finish,known)
    if len({g.id for g in ch.guides})!=len(ch.guides): raise ValueError("Повтор подсказки")
    for g in ch.guides:
        if g.scene not in scenes or not any(o.id==g.target for o in scenes[g.scene].objects):
            raise ValueError("Цель подсказки отсутствует")
        check(g.done+g.requires+g.unless,known)
    validate_reachability(ch, scenes, spec.transition_requires if spec else ())
    return ch


def validate_reachability(ch, scenes, transition_requires=()):
    """Follow actual travel edges and the grants made by act. Waiting is possible in any scene."""
    start=ch.scenes[0]
    if start.requires: raise ValueError("Начальная сцена не должна иметь условий входа")
    queue=deque([(start.id, frozenset())])
    states={sid:[] for sid in scenes}
    visited=set(); accessible=set(); solved=set()
    goals=set(ch.finish).union(transition_requires, *(set(r) for r in ch.star_requirements))
    complete=False
    while queue:
        sid, incoming=queue.popleft()
        ts=set(incoming)
        scene=scenes[sid]
        visited.add(sid)
        # Actions and elapsed waits can only add tokens. Saturate this scene before leaving.
        while True:
            before=len(ts)
            for w in ch.waits:
                if set(w.starts)<=ts: ts.update(["w:"+w.id,*w.grants])
            for o in scene.objects:
                if o.kind=="travel" or not set(o.requires)<=ts: continue
                if o.uses and o.kind!="focus" and "i:"+o.uses not in ts: continue
                if o.parent and "f:"+o.parent not in ts: continue
                if o.kind=="talk":
                    choices=[c for c in o.choices if set(c.requires)<=ts]
                    if not choices: continue
                    accessible.add(o.id)
                    for c in choices: ts.update(["f:"+o.id,*o.grants,*c.grants])
                else:
                    accessible.add(o.id)
                    if "f:"+o.id in ts: continue
                    if o.kind=="focus": ts.add("f:"+o.id)
                    else:
                        ts.update(["f:"+o.id,*o.grants])
                        if o.kind=="puzzle": ts.add("p:"+o.puzzle)
            if before==len(ts): break
        solved.update(p.id for p in ch.puzzles if "p:"+p.id in ts)
        complete=complete or goals<=ts
        frozen=frozenset(ts)
        # A previous visit with at least these tokens can do everything this visit can.
        if any(frozen<=old for old in states[sid]): continue
        states[sid]=[old for old in states[sid] if not old<=frozen]+[frozen]
        for o in scene.objects:
            if o.kind!="travel" or not set(o.requires)<=ts: continue
            destination=scenes[o.destination]
            if not set(destination.requires)<=ts: continue
            accessible.add(o.id)
            # Travel changes scene only. It never grants f:travel or object grants.
            queue.append((destination.id,frozen))
    objects={o.id for s in ch.scenes for o in s.objects}
    if visited!=set(scenes) or accessible!=objects or solved!={p.id for p in ch.puzzles}:
        raise ValueError("Есть недостижимая сцена, объект или циклическая зависимость")
    if not complete: raise ValueError("Недостижимая цель")

def content(db,slug="belmor"):
    spec=chapters().get(slug)
    if not spec: fail("История не найдена",404)
    base=spec.chapter
    row=db.get(GameContent,base.id)
    chapter=Chapter.model_validate(row.content) if row else base
    if row and spec.upgrade_saved:
        chapter=spec.upgrade_saved(chapter,base)
    if spec.wait_override_env and spec.wait_override_env in os.environ:
        seconds=int(os.environ[spec.wait_override_env])
        if not 0<=seconds<=604800: raise ValueError("Недопустимое время ожидания")
        chapter=chapter.model_copy(update={"wait_seconds":seconds})
    return chapter

def initial(ch):
    return {"scene":ch.scenes[0].id,"tokens":[],"notes":[],"active":None,"hints":{},"stars":[],
            "started_at":None,"visited":[ch.scenes[0].id],"started":False,"awards":{},"focus":None,"waits":{},
            "tips":[],"learned":[]}

def tokens(st): return set(st["tokens"])
def meets(req,st): return set(req)<=tokens(st)
def find_scene(ch,id):
    return next((s for s in ch.scenes if s.id==id),None)
def find_object(ch,st,id):
    scene=find_scene(ch,st["scene"])
    obj=next((o for o in scene.objects if o.id==id),None) if scene else None
    if not obj or not meets(obj.requires,st) or obj.parent!=(st.get("focus") or ""):
        fail("Объект пока недоступен",403)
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
def correct(p,answer,spec=None):
    if spec and p.kind in spec.puzzle_handlers:
        return spec.puzzle_handlers[p.kind].check(p,answer)
    if p.kind=="plan": return bool(p.plan and valid_plan(p.plan.model_dump(),answer))
    if p.kind in ("code","choice","cipher"):
        return isinstance(answer,str) and answer.strip().upper()==str(p.answer).upper()
    return isinstance(answer,list) and answer==p.answer

def current_guide(ch,st):
    return next((g for g in ch.guides if meets(g.requires,st) and not meets(g.done,st)
                 and not any(t in tokens(st) for t in g.unless)),None)

TIP_TEXT={
    "focus":"Крупный план открывает детали. Стрелка возвращает к сцене.",
    "inventory":"Находки лежат в сумке. Открой её, чтобы осмотреть предмет.",
    "notes":"Первая улика записана в блокнот. Его можно открыть внизу.",
    "use":"Подходящий предмет можно применить прямо у замка.",
    "pan":"Двигай сцену пальцем. Двойное касание меняет масштаб.",
}

def offer_tip(st,tip):
    if tip not in st.setdefault("learned",[]) and tip not in st.setdefault("tips",[]): st["tips"].append(tip)

def guide_route(ch,st,current,g):
    """Resolve the next visible action, including leaving a close-up."""
    spec=by_id(ch.id)
    focus=st.get("focus")
    if current.id==g.scene:
        target=next((o for o in current.objects if o.id==g.target),None)
        if target and target.parent== (focus or ""): return target.id,g.goal,g.hints,False
        if focus:
            return None,"Вернись к сцене.",["Закрой крупный план.","Нажми стрелку назад.","После возврата продолжи осмотр сцены."],True
        if target and target.parent:
            parent=next((o for o in current.objects if o.id==target.parent),None)
            if parent:
                goal=(spec.guide_goals if spec else {}).get(parent.id,"Осмотри объект: "+parent.label+".")
                return parent.id,goal,[g.hints[0],goal,"Открой крупный план и продолжи осмотр."],False
        return None,g.goal,g.hints,False
    queue=[(current.id,None)];seen={current.id};exit_object=None
    while queue:
        sid,first=queue.pop(0)
        if sid==g.scene:
            exit_object=first;break
        for o in find_scene(ch,sid).objects:
            dest=find_scene(ch,o.destination) if o.kind=="travel" else None
            if dest and dest.id not in seen and meets(dest.requires,st) and meets(o.requires,st):
                seen.add(dest.id);queue.append((dest.id,first or o))
    if focus:
        return None,"Вернись к сцене.",["Закрой крупный план.","Нажми стрелку назад.","Затем выбери выход из сцены."],True
    if exit_object:
        goal=(spec.travel_goals if spec else {}).get(exit_object.destination,"Выбери «"+exit_object.label+"».")
        hints=(spec.travel_hints if spec else {}).get(exit_object.id,
            [goal,"Найди выход из текущей сцены.","Нажми на «"+exit_object.label+"»."])
        return exit_object.id,goal,hints,False
    return None,"Проверь доступные локации на карте.",["Открой карту.","Выбери доступную локацию.","Продолжи расследование на карте."],False

def guide_view(ch,st,current):
    g=current_guide(ch,st)
    if not g: return None
    spec=by_id(ch.id)
    wait=(spec.waiting_guides if spec else {}).get(g.id)
    waiting=bool(wait and any(w.id==wait[0] for w in ch.waits)
                 and "w:"+wait[0] not in tokens(st))
    target,goal,_,back=guide_route(ch,st,current,g)
    return {"id":g.id,"goal":wait[1] if waiting else goal,
            "target":None if waiting else target,"scene":current.id,"back":False if waiting else back,
            "waiting":waiting,"optional":g.optional}

def release_focus(ch,st,previous,completed):
    if not st.get("focus") or not previous or previous.target!=completed: return
    next_step=current_guide(ch,st)
    if not next_step or next_step.scene!=st["scene"]:
        st["focus"]=None
        return
    scene=find_scene(ch,st["scene"])
    target=next((o for o in scene.objects if o.id==next_step.target),None)
    if not target or target.parent!=st["focus"]: st["focus"]=None

def update_waits(ch,st,now=None):
    now=time.time() if now is None else now
    before=deepcopy((st.get("waits",{}),st["tokens"],st["notes"]))
    # Older saves can retain an inspection or solved-puzzle token without its
    # corresponding item or notebook entry. Restore only proven discoveries.
    earned=tokens(st)
    for s in ch.scenes:
        for o in s.objects:
            discovered="f:"+o.id in earned or (
                o.kind=="puzzle" and bool(o.puzzle) and "p:"+o.puzzle in earned)
            if discovered:
                grant(st,[t for t in o.grants if t.startswith(("i:","n:"))])
    waits=st.setdefault("waits",{})
    for w in ch.waits:
        if meets(w.starts,st):
            waits.setdefault(w.id,now)
            if now>=waits[w.id]+w.seconds: grant(st,["w:"+w.id]+w.grants)
    return before!=(waits,st["tokens"],st["notes"])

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
    previous=current_guide(ch,st)
    st["started"]=True
    if kind=="brush":
        scene=find_scene(ch,st["scene"])
        obj=next((o for o in scene.objects if o.id==st.get("active") and o.kind=="puzzle"),None)
        p=puzzle_for(ch,obj.puzzle) if obj else None
        if not p or not plate_brush.accepts(ch,p) or action.target!=p.id:
            fail("Очистка недоступна",403)
        if not plate_brush.add_cells(st,action.answer):
            fail("Неверные клетки очистки",400)
        return ""
    if kind=="dismiss_tip":
        if action.target not in TIP_TEXT: fail("Подсказка не найдена")
        st["learned"]=sorted(set(st.get("learned",[]))|{action.target})
        st["tips"]=[t for t in st.get("tips",[]) if t!=action.target]
        return ""
    if kind=="guide_hint":
        g=current_guide(ch,st)
        if not g or g.id!=action.target: fail("Цель уже изменилась")
        level=min(st["hints"].get("guide:"+g.id,0)+1,3)
        st["hints"]["guide:"+g.id]=level
        _,_,hints,_=guide_route(ch,st,find_scene(ch,st["scene"]),g)
        return hints[level-1]
    if kind=="scene":
        s=find_scene(ch,action.target)
        if not s or not meets(s.requires,st): fail("Сцена закрыта",403)
        spec=by_id(ch.id)
        if spec and spec.visited_navigation and s.id not in st["visited"]: fail("Сначала дойди до этой локации",403)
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
        if not meets(ch.finish,st) or st["started_at"] is None or time.time()<st["started_at"]+ch.wait_seconds:
            fail("До ужина ещё нужно подождать")
        st["departed"]=True
        st["active"]=None
        spec=by_id(ch.id)
        return spec.depart_message if spec else "Следующая глава открыта"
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
            grant(st,["f:"+o.id]);offer_tip(st,"focus")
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
        if o.uses: offer_tip(st,"use")
        if o.kind in ("puzzle","talk"):
            st["active"]=o.id
            return ""
        finish_object(st,o)
        release_focus(ch,st,previous,o.id)
        if o.kind=="pick": offer_tip(st,"inventory")
        if any(t.startswith("n:") for t in o.grants): offer_tip(st,"notes")
        return o.message or ("Найдено: "+o.label if o.kind=="pick" else o.label)
    if kind=="talk":
        if st["active"]!=o.id or o.kind!="talk": fail("Диалог закрыт")
        c=next((c for c in o.choices if c.id==action.choice and meets(c.requires,st)),None)
        if not c: fail("Реплика недоступна")
        grant(st,["f:"+o.id]+o.grants+c.grants)
        release_focus(ch,st,previous,o.id)
        if any(t.startswith("n:") for t in o.grants+c.grants): offer_tip(st,"notes")
        st["active"]=None
        return c.reply
    if kind=="solve":
        if st["active"]!=o.id or o.kind!="puzzle": fail("Головоломка закрыта")
        p=puzzle_for(ch,o.puzzle)
        handler=(by_id(ch.id).puzzle_handlers.get(p.kind) if by_id(ch.id) else None)
        if handler and handler.verified:
            drafts=st.setdefault("puzzle_drafts",{})
            accepted=drafts.setdefault(p.id,{})
            expected=handler.verified(p,p.answer)
            for key in list(accepted):
                if expected.get(key)!=accepted[key]: accepted.pop(key)
            accepted.update(handler.verified(p,action.answer))
            if accepted!=expected:
                return "Верные связи сохранены. Проверь оставшиеся записи."
            drafts.pop(p.id,None)
            finish_object(st,o)
            release_focus(ch,st,previous,o.id)
            if any(t.startswith("n:") for t in o.grants): offer_tip(st,"notes")
            return "Головоломка решена"
        if not correct(p,action.answer,by_id(ch.id)):
            message=handler.feedback(p,action.answer) if handler and handler.feedback else p.error_message
            fail(message,400)
        if plate_brush.accepts(ch,p):
            if not plate_brush.covered(st): fail("Сначала очисти инвентарную метку",400)
            st.get("brush_drafts",{}).pop(p.id,None)
        finish_object(st,o)
        release_focus(ch,st,previous,o.id)
        if any(t.startswith("n:") for t in o.grants): offer_tip(st,"notes")
        return "Головоломка решена"
    fail("Неизвестное действие")

def view(ch,st,version,sandbox,now=None):
    now=time.time() if now is None else now
    current=find_scene(ch,st["scene"]) or ch.scenes[0]
    spec=by_id(ch.id)
    visuals=spec.visuals.get(current.id,{}) if spec else {}
    if visuals.get("source_image",current.image)!=current.image: visuals={}
    state_image=state_portrait=None
    states=(spec.visual_states.get(current.id,[]) if spec and
            spec.visuals.get(current.id,{}).get("source_image",current.image)==current.image else [])
    for req, image, portrait in states:
        if set(req)<=tokens(st):
            state_image,state_portrait=image,portrait
    def frame(rects):
        boxes=[rects.get(o.id,o.rect) for o in current.objects
               if o.id not in visuals.get("landscape_hud",set())]
        if not boxes: return [0,0,1,1]
        x=min(b[0] for b in boxes);y=min(b[1] for b in boxes)
        return [x,y,max(b[0]+b[2] for b in boxes)-x,max(b[1]+b[3] for b in boxes)-y]
    ts=tokens(st)
    objects=[]
    for o in current.objects:
        available=meets(o.requires,st)
        if o.kind=="travel":
            dest=find_scene(ch,o.destination)
            available=available and bool(dest and meets(dest.requires,st))
        if not available and not o.locked_hint: continue
        done="f:"+o.id in ts and o.kind!="talk"
        if spec and o.id in spec.hide_completed and "f:"+o.id in ts:
            continue
        detail_text=""
        if o.detail and (o.kind != "puzzle" or "p:"+o.puzzle in ts):
            detail_text=next((ch.items[t[2:]].get("description","") for t in o.grants
                              if t.startswith("i:") and t[2:] in ch.items),
                             next((ch.notes[t[2:]] for t in o.grants
                                   if t.startswith("n:") and t[2:] in ch.notes),o.message))
        label=spec.object_labels.get(o.id,o.label) if spec and visuals else o.label
        locked_hint=o.locked_hint
        if ch.id=="ch08" and o.kind=="puzzle" and not available:
            missing=next((r[2:] for r in o.requires if r.startswith("f:") and r not in ts),None)
            source=next(((s,item) for s in ch.scenes for item in s.objects if item.id==missing),None)
            if source:
                location,item=source
                locked_hint="Сначала изучи «"+item.label+"» · "+location.title+"."
        objects.append({"id":o.id,"rect":visuals.get("landscape_rects",{}).get(o.id,o.rect),"label":label,"kind":o.kind,"done":done,
                        "parent":o.parent,"focus_rect":o.focus_rect,"detail":o.detail,
                        "destination":o.destination,"detail_text":detail_text,"available":available,
                        "locked_hint":locked_hint,"uses":o.uses,
                        "focus_image":visuals.get("focus_images",{}).get(o.id),
                        "portrait_focus_image":visuals.get("portrait_focus_images",{}).get(o.id),
                        "landscape_hud":o.id in visuals.get("landscape_hud",set()),
                        "portrait_hud":o.id in visuals.get("portrait_hud",set()),
                        "portrait_rect":visuals.get("portrait_rects",{}).get(o.id),
                        "view_rect":visuals.get("view_rects",{}).get(o.id),
                        "portrait_view_rect":visuals.get("portrait_view_rects",{}).get(o.id),
                        "show_found":not (spec and spec.hide_found_after.get(o.id)
                                          and "f:"+spec.hide_found_after[o.id] in ts)})
    active=None
    if st["active"]:
        o=next((o for o in current.objects if o.id==st["active"]),None)
        if o and o.kind=="puzzle":
            p=puzzle_for(ch,o.puzzle)
            public={"id":p.id,"kind":p.kind,"title":p.title,"prompt":p.prompt,
                    "options":p.options,"rows":p.rows,"evidence":p.evidence,
                    "image":p.image,"image_rect":p.image_rect}
            if p.kind=="evidence" and p.supporting_record:
                public.update(supporting_record=True,testimony=p.testimony)
            if p.kind=="deduction":
                public.update(sources=p.sources,questions=[q.model_dump() for q in p.questions])
            if p.kind=="plan" and p.plan: public["plan"]=p.plan.model_dump(mode="json")
            if p.kind=="code": public["code_length"]=len(p.answer)
            if plate_brush.accepts(ch,p): public["brush"]=plate_brush.project(st,p)
            if spec and p.kind in spec.puzzle_handlers:
                handler=spec.puzzle_handlers[p.kind]
                projected=handler.project(p)
                if not isinstance(projected,handler.public_model):
                    raise ValueError("Неверная публичная модель головоломки")
                public["data"]=projected.model_dump(mode="json")
                if handler.verified:
                    public["data"]["verified"]=st.get("puzzle_drafts",{}).get(p.id,{})
                if handler.reveal:
                    public["data"].update(handler.reveal(p,public["data"].get("verified",{})))
            active={"id":o.id,"type":"puzzle","puzzle":public}
        elif o and o.kind=="talk":
            active={"id":o.id,"type":"talk","title":o.label,
                    "choices":[{"id":c.id,"text":c.text} for c in o.choices if meets(c.requires,st)]}
    end=st["started_at"]+ch.wait_seconds if st["started_at"] is not None else None
    return {"chapter":{"id":ch.id,"slug":spec.slug if spec else "",
                       "number":spec.number if spec else None,
                       "story":ch.story,"title":ch.title,"description":ch.description},
        "version":version,"sandbox":sandbox,"focus":st.get("focus"),
        "guide":guide_view(ch,st,current),
        "tips":[{"id":t,"text":TIP_TEXT[t]} for t in st.get("tips",[]) if t in TIP_TEXT and t not in st.get("learned",[])],
        "learned":st.get("learned",[]),
        "waits":[{"id":w.id,"title":w.title,"ends_at":st.get("waits",{}).get(w.id,0)+w.seconds}
                 for w in ch.waits if w.id in st.get("waits",{}) and "w:"+w.id not in ts],
        "scene":{"id":current.id,"title":current.title,"image":state_image or visuals.get("image",current.image),"portrait_image":state_portrait or visuals.get("portrait"),"objects":objects,
            "frame":frame(visuals.get("landscape_rects",{})) if spec and spec.framed else None,
            "portrait_frame":frame(visuals.get("portrait_rects",{})) if spec and spec.framed else None,
            "search":[{"id":i,"text":label,"found":"f:"+i in ts} for i,label in current.search.items()]},
        "map":[{"id":s.id,"title":s.title,"available":meets(s.requires,st) and
                (not spec or not spec.visited_navigation or s.id in st["visited"]),"visited":s.id in st["visited"]} for s in ch.scenes],
        "items":[{"id":i,**ch.items[i]} for i in ch.items if "i:"+i in ts],
        "notes":[{"id":n,"text":ch.notes[n]} for n in st["notes"] if n in ch.notes],
        "tasks":[{"id":t.id,"title":t.title,"description":t.description,"optional":t.optional,
                  "reward":ch.rewards[t.reward_star] if t.reward_star is not None else None,
                  "status":"выполнено" if meets(t.done+["i:"+i for i in t.items],st) else "в процессе" if meets(t.requires,st) and t.scene==st["scene"] and st.get("started") else "доступно" if meets(t.requires,st) else "недоступно"} for t in ch.tasks],
        "stars":st["stars"],"earned":sum(st.get("awards",{}).values()),"started":st.get("started",False),
        "active":active,"ends_at":end,"server_now":now,"ready":end is not None and now>=end,
        "departed":st.get("departed",False),"finished":meets(ch.finish,st)}
