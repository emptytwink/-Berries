"""Вечерняя бухта. Источники и решения проверяются на сервере."""
from pydantic import BaseModel
from ...chapter_contract import ChapterModule, PuzzleHandler
from ...game_content import Chapter, Hotspot, Puzzle, Scene, StoryWait

BASE = "/chapters/ch06/"


class CompareData(BaseModel):
    feature: str
    reference: str
    images: list[str]
    choices: list[str]
    descriptions: dict[str, str]


class ProofData(BaseModel):
    mode: str
    rows: list[dict[str, str]]
    options: list[str]
    image: str = ""


def project_compare(p):
    return CompareData.model_validate(p.config["public"])


def project_proof(p):
    return ProofData.model_validate(p.config["public"])


def validate(p):
    data = p.config["public"]
    if not p.hints or not isinstance(p.answer, list) or not p.answer:
        raise ValueError("Нужны решение и подсказки")
    if p.kind == "ch06-compare":
        d = project_compare(p)
        if d.feature not in {"lighthouse", "shore", "boat", "painting"} or len(d.images) != 2:
            raise ValueError("Неверное сравнение")
    else:
        d = project_proof(p)
        if d.mode not in {"proof", "frame", "receipt"}:
            raise ValueError("Неверный режим")


# Координаты зон на изображениях в сетке 3 × 3.
ZONES = {
    "lighthouse": {"a": (0, (0, 1)), "b": (2, (0, 1))},
    "shore": {"a": (1, (1,)), "b": (1, (1,))},
    "boat": {"a": (2, (1,)), "b": (0, (1,))},
}

def check(p, answer):
    if not isinstance(answer, list) or not all(isinstance(v, str) for v in answer): return False
    data = p.config["public"]
    if p.kind == "ch06-compare":
        feature = data["feature"]
        if feature == "painting": return answer == p.answer
        if len(answer) != 5 or answer[0] != p.answer[0]: return False
        for i, art in enumerate(("a", "b"), 1):
            try:
                prefix, point = answer[i].split(":")
                x, y = map(int, point.split(","))
            except (ValueError, TypeError): return False
            col, rows = ZONES[feature][art]
            if prefix != art or x != col or y not in rows: return False
        return answer[3:] == p.answer[1:]
    if data["mode"] == "frame":
        return answer == [f"{slot}:{slot}:0" for slot in ("tl","tr","bl","br")]
    return answer == p.answer


HANDLERS = {k: PuzzleHandler(model, project, validate, check) for k, model, project in [
    ("ch06-compare", CompareData, project_compare),
    ("ch06-proof", ProofData, project_proof),
]}


def compare(feature, title, reference, choices, answer, error):
    # Канонические идентификаторы изображений сохраняются при перестановке в интерфейсе.
    return Puzzle(id="ch06-" + feature, kind="ch06-compare", title=title,
        prompt="Сверь полотна с описью. Отметь детали на каждом изображении и выбери совпадающее полотно." if feature != "painting"
               else "Сверь все три признака с описью и выбери полотно.",
        answer=answer, hints=["Сверь изображение с записью описи.",
            "Переключись между полотнами и рассмотри детали крупнее.",
            "Описи соответствует полотно с маяком слева, берегом дугой и парусником справа."],
        error_message="Сравни выбранное полотно и отмеченные области с описью.",
        config={"public": dict(feature=feature, reference=reference,
            images=[BASE+"bay-a.webp", BASE+"bay-b.webp"], choices=choices, descriptions={})})


PUZZLES = [
    compare("lighthouse", "Маяк на мысе", "Опись 1928 года · маяк стоит на левом мысе.",
            ["На левом мысе", "На правом мысе"], ["a", "На левом мысе", "На правом мысе"],
            "Проверь маяк. В описи он стоит на левом мысе. Сравни оба полотна."),
    compare("shore", "Очертание берега", "Опись 1928 года · берег огибает бухту плавной дугой.",
            ["Плавная дуга", "Прямой берег"], ["a", "Плавная дуга", "Прямой берег"],
            "Проверь берег. В описи он образует дугу. Отметка маяка сохранена."),
    compare("boat", "Парусник в бухте", "Опись 1928 года · парусник находится справа.",
            ["Справа", "Слева"], ["a", "Справа", "Слева"],
            "Проверь парусник. В описи он справа. Предыдущие отметки сохранены."),
    compare("painting", "Выбор полотна", "Сверь три отметки: маяк слева, берег дугой, парусник справа.",
            ["Полотно с совпадающими деталями"], ["a"],
            "Сверь все три признака. Одного совпадения недостаточно."),
    Puzzle(id="ch06-mark", kind="choice", title="Инвентарная метка",
        prompt="Сверь осмотренную табличку с записью описи 1928 года.",
        options=["Л-28-41", "Л-29-14", "Л-28-14"], answer="Л-28-14",
        hints=["Прочитай табличку на обороте.", "Сверь год и последние две цифры.",
               "В описи указан год 28 и номер 14."],
        error_message="Сравни обе части номера на табличке и в описи."),
    Puzzle(id="ch06-proof", kind="ch06-proof", title="Сверка фотопластинки",
        prompt="Сверь источники и выбери записи, относящиеся к полотну. Затем сформулируй вывод.",
        answer=["details", "modern", "old", "inventory", "same"],
        hints=["Сравни маяк, берег и парусник.", "Сверь номера на современной и старой рамах.",
               "Оба номера должны совпасть с записью описи."],
        error_message="Проверь детали изображения, обе метки и опись. Каждый источник нужен для вывода.",
        config={"public": dict(mode="proof", image=BASE+"old-photo.svg", rows=[
            dict(id="details", text="Изображение и три детали · маяк слева, берег дугой, парусник справа"),
            dict(id="modern", text="Метка на современной раме · Л-28-14"),
            dict(id="old", text="Метка на старой фотографии · Л-28-14"),
            dict(id="inventory", text="Запись описи 1928 года · Л-28-14"),
            dict(id="other-photo", text="Снимок мастерской · Л-28-41 · 1931"),
            dict(id="other-inventory", text="Опись соседнего зала · Л-29-14 · 1929")],
            options=["Совпадает только название",
                     "Это одно полотно, учтённое под номером Л-28-14",
                     "Фотография доказывает замену полотна",
                     "Данных недостаточно для сравнения"])}),
    Puzzle(id="ch06-frame", kind="ch06-proof", title="Собрать старую раму",
        prompt="Совмести четыре части фотографии рамы.", answer=["tl:tl:0", "tr:tr:0", "bl:bl:0", "br:br:0"],
        hints=["Углы орнамента смотрят наружу.", "Табличка находится в нижней части.",
               "Продолжи линии резьбы через стыки."],
        error_message="Проверь продолжение орнамента и положение таблички.",
        config={"public": dict(mode="frame", image=BASE+"old-photo.svg", rows=[], options=[])}),
    Puzzle(id="ch06-receipt", kind="ch06-proof", title="Квитанции рамщика",
        prompt="Найди работу для осмотренного полотна и определи её вид.",
        answer=["frame-1931", "replacement"],
        hints=["Сверь номер полотна.", "Отличи работу с рамой от перевозки.",
               "Квитанция 1931 года описывает замену рамы."],
        error_message="Сверь номер Л-28-14 с видом работы. Перевозка и смена владельца имеют другие записи.",
        config={"public": dict(mode="receipt", rows=[
            dict(id="frame-1931", text="1931 · Л-28-14 · снята старая рама, установлена новая"),
            dict(id="move-1931", text="1931 · Л-28-41 · перенос в соседний зал"),
            dict(id="owner-1932", text="1932 · Л-29-14 · запись о владельце")],
            options=["Замена рамы", "Перемещение картины", "Смена собственника"])}),
]


def h(id, label, rect, kind="inspect", **kw):
    return Hotspot(id="ch06-"+id, label=label, rect=rect, kind=kind, **kw)


def travel(id, label, rect, dest, requires=()):
    return h(id, label, rect, "travel", destination="ch06-"+dest, requires=list(requires))


def s(id, title, art, objects, requires=()):
    return Scene(id="ch06-"+id, title=title, image=BASE+art, objects=objects, requires=list(requires))


SCENES = [
    s("entrance", "Вход в галерею", "entrance-scene.svg", [
        h("journal", "Копия портового журнала", (.79,.56,.18,.07),
          message="С моря тянет прохладой. В копии портового журнала среди доставленных вещей значится «Вечерняя бухта». Инспектор разрешил осмотр с хранителем.",
          grants=["n:ch06-journal"]),
        travel("enter", "Войти в зал", (.40,.16,.28,.45), "gallery", ["f:ch06-journal"])]),
    s("gallery", "Зал картин", "gallery.svg", [
        h("curator", "Хранитель галереи", (.07,.19,.15,.71), "talk", choices=[
            dict(id="inspect", text="Осмотреть полотно вместе",
          reply="Хранитель поправляет очки. «В портовом журнале Делорм указан получателем документов. В галерее есть полотно с похожим названием. Раму меняли, старые фотографии остались в архиве. Сверим детали».",
                 grants=["n:ch06-curator"]),
            dict(id="photo", text="Запросить копию фотопластинки · 24 часа",
                 requires=["p:ch06-mark"], reply="Запрос принят. Копия будет готова через 24 часа.",
                 grants=["n:ch06-request", "i:ch06-request"])]),
        travel("gallery-paint", "Рассмотреть «Вечернюю бухту»", (.33,.05,.38,.42), "painting", ["f:ch06-inventory"]),
        h("inventory", "Опись 1928 года", (.46,.51,.12,.06),
          message="Опись 1928 года: «Вечерняя бухта», Л. Моро. Маяк на левом мысе, берег дугой, парусник справа. Инвентарная отметка Л-28-14.",
          grants=["n:ch06-inventory"], requires=["f:ch06-curator"]),
        travel("gallery-work", "В мастерскую рамщика", (.86,.07,.14,.72), "workshop", ["p:ch06-mark"]),
        travel("gallery-photo", "К столу с фотопластинками", (.60,.51,.05,.07), "photos", ["w:ch06-photo"]),
        travel("gallery-entry", "К входу", (.00,.02,.12,.17), "entrance")], ["f:ch06-journal"]),
    s("painting", "Крупный план полотна", "bay-a.webp", [
        h("lighthouse-object", "Сверить маяк", (.04,.09,.19,.37), "puzzle", puzzle="ch06-lighthouse",
          requires=["f:ch06-inventory"]),
        h("shore-object", "Сверить берег", (.29,.42,.34,.19), "puzzle", puzzle="ch06-shore",
          requires=["p:ch06-lighthouse"], locked_hint="Сначала сверь маяк."),
        h("boat-object", "Сверить парусник", (.72,.49,.20,.25), "puzzle", puzzle="ch06-boat",
          requires=["p:ch06-shore"], locked_hint="Сначала сверь берег."),
        h("painting-object", "Выбрать совпадающее полотно", (.36,.72,.26,.21), "puzzle",
          puzzle="ch06-painting", requires=["p:ch06-boat"], locked_hint="Сверь все три детали."),
        travel("painting-back", "Осмотреть оборот", (.83,.79,.16,.20), "reverse", ["p:ch06-painting"]),
        travel("painting-gallery", "Вернуться в зал", (.01,.80,.17,.19), "gallery")], ["f:ch06-inventory"]),
    s("reverse", "Оборотная сторона", "reverse.svg", [
        h("plate", "Осмотреть металлическую табличку", (.44,.81,.13,.08),
          message="На металлической табличке выбито Л-28-14.", grants=["n:ch06-plate"]),
        h("mark-object", "Сверить инвентарный номер", (.44,.81,.13,.08), "puzzle",
          puzzle="ch06-mark", requires=["f:ch06-plate","f:ch06-inventory"],
          grants=["n:ch06-preliminary"]),
        travel("reverse-gallery", "Вернуться в зал", (.01,.80,.19,.19), "gallery")],
      ["p:ch06-painting"]),
    s("workshop", "Мастерская рамщика", "workshop.svg", [
        h("receipts", "Журнал работ рамщика", (.28,.59,.28,.13), "puzzle", puzzle="ch06-receipt",
          grants=["n:ch06-replaced"]),
        travel("work-gallery", "Вернуться в зал", (.03,.12,.19,.30), "gallery")], ["p:ch06-mark"]),
    s("photos", "Стол со старыми фотографиями", "table.svg", [
        h("photo", "Изучить копию фотопластинки", (.52,.71,.42,.23),
          message="На матовой поверхности снимка проступают берег и белый парус. Старая деревянная рама отличается от нынешней. Внизу видна металлическая отметка.",
          grants=["n:ch06-photo"]),
        h("old-mark", "Прочитать метку на старой раме", (.60,.90,.16,.09),
          requires=["f:ch06-photo"], message="На старой раме читается Л-28-14.", grants=["n:ch06-old-mark"]),
        h("proof-object", "Сопоставить источники", (.03,.82,.23,.12), "puzzle", puzzle="ch06-proof",
          requires=["f:ch06-old-mark","p:ch06-mark","p:ch06-painting","f:ch06-inventory"],
          grants=["n:ch06-result"], locked_hint="Изучи снимок, обе метки и опись."),
        h("frame-object", "Собрать фотографию рамы", (.78,.71,.16,.13), "puzzle", puzzle="ch06-frame",
          requires=["f:ch06-photo"]),
        travel("photos-gallery", "Вернуться в зал", (.02,.02,.18,.18), "gallery")], ["w:ch06-photo"]),
]

def visual(image, **kwargs):
    return {"source_image": BASE+image, **kwargs}


VISUALS = {
    "ch06-gallery": visual("gallery.svg", portrait=BASE+"gallery-portrait.svg",
        portrait_rects={
            "ch06-curator": (.025,.39,.19,.45), "ch06-gallery-paint": (.26,.17,.56,.28),
            "ch06-inventory": (.34,.55,.18,.07), "ch06-gallery-work": (.84,.33,.16,.40),
            "ch06-gallery-photo": (.64,.55,.08,.07)},
        landscape_hud={"ch06-gallery-entry"}, portrait_hud={"ch06-gallery-entry"}),
    "ch06-painting": visual("bay-a.webp",
        landscape_hud={"ch06-painting-back","ch06-painting-gallery"},
        portrait_hud={"ch06-painting-back","ch06-painting-gallery"}),
    "ch06-reverse": visual("reverse.svg", portrait=BASE+"reverse-portrait.svg",
        portrait_rects={"ch06-plate": (.44,.64,.13,.05),"ch06-mark-object": (.44,.64,.13,.05)},
        landscape_hud={"ch06-reverse-gallery"}, portrait_hud={"ch06-reverse-gallery"}),
    "ch06-workshop": visual("workshop.svg",
        landscape_hud={"ch06-work-gallery"}, portrait_hud={"ch06-work-gallery"}),
    "ch06-photos": visual("table.svg",
        landscape_hud={"ch06-photos-gallery"}, portrait_hud={"ch06-photos-gallery"}),
}


def guide(id, scene, target, goal, hints, done, requires=()):
    return dict(id=id, scene="ch06-"+scene, target="ch06-"+target, goal=goal,
                hints=hints, done=[done], requires=list(requires))


GUIDES = [
    guide("journal","entrance","journal","Прочитай портовый журнал.",
          ["Копия у тебя с собой.","Она лежит на столике у входа.","Коснись раскрытого журнала справа."],"f:ch06-journal"),
    guide("curator","gallery","curator","Поговори с хранителем в зале.",
          ["Хранитель ждёт в зале.","Посмотри налево от полотна.","Коснись фигуры хранителя."],"f:ch06-curator",["f:ch06-journal"]),
    guide("inventory","gallery","inventory","Изучи опись 1928 года.",
          ["Опись лежит в зале.","Посмотри на стол под картиной.","Коснись раскрытой книги."],"f:ch06-inventory",["f:ch06-curator"]),
    *[guide(key,"painting",key+"-object",goal,
            ["Сверь изображение с описью.","Открой крупный план картины.",hint],
            "p:ch06-"+key,req) for key,goal,hint,req in [
                ("lighthouse","Сверь положение маяка.","Коснись маяка слева.",["f:ch06-inventory"]),
                ("shore","Сверь очертание берега.","Коснись берега в центре.",["p:ch06-lighthouse"]),
                ("boat","Сверь положение парусника.","Коснись парусника справа.",["p:ch06-shore"]),
                ("painting","Выбери совпадающее полотно.","Открой выбор полотна внизу.",["p:ch06-boat"])]],
    guide("plate","reverse","plate","Осмотри металлическую табличку.",
          ["Метка находится на обороте.","Посмотри на нижнюю планку.","Коснись таблички."],"f:ch06-plate",["p:ch06-painting"]),
    guide("mark","reverse","mark-object","Сверь номер с описью.",
          ["Номер записан в блокноте.","Сравни метку с описью.","Коснись таблички ещё раз."],"p:ch06-mark",["f:ch06-plate"]),
    guide("request","gallery","curator","Запроси копию фотопластинки.",
          ["Хранитель знает об архиве.","Вернись к хранителю.","Выбери запрос копии."],"i:ch06-request",["p:ch06-mark"]),
    guide("photo","photos","photo","Изучи готовую копию.",
          ["Копия ждёт на столе.","Посмотри на фотографию внизу.","Коснись фотографии."],"f:ch06-photo",["i:ch06-request"]),
    guide("old-mark","photos","old-mark","Прочитай метку на старой раме.",
          ["Метка видна на фотографии.","Посмотри на нижнюю часть рамы.","Коснись метки на снимке."],"f:ch06-old-mark",["f:ch06-photo"]),
    guide("proof","photos","proof-object","Сопоставь четыре источника.",
          ["Сверь детали и обе метки.","Открой сверку на столе.","Отметь источники и выбери вывод."],"p:ch06-proof",["f:ch06-old-mark"]),
]


CHAPTER = ChapterModule(slug="ch06", number=6, previous="ch05", locations="Галерея виллы, мастерская",
    puzzle_handlers=HANDLERS, visited_navigation=False, depart_message="Путь к следующей главе открыт",
    visuals=VISUALS, waiting_guides={"photo":("ch06-photo","Хранитель готовит копию фотопластинки.")},
    hide_completed=frozenset({"ch06-plate", "ch06-photo"}),
    chapter=Chapter(id="ch06", story="Убийство на Ривьере", title="Вечерняя бухта",
        description="Копия портового журнала ведёт к картине в галерее виллы.", published=False,
        wait_seconds=0, rewards=[20,10,10], scenes=SCENES, puzzles=PUZZLES,
        items={"ch06-request":dict(name="Запрос фотопластинки", description="Хранитель принял заказ. Копия будет готова через 24 часа.")},
        notes={
            "ch06-journal":"Копия портового журнала указывает на «Вечернюю бухту». Инспектор разрешил осмотр.",
            "ch06-curator":"Раму меняли. Старые фотографии сохранились в архиве.",
            "ch06-inventory":"Опись 1928 года · Л-28-14. Маяк на левом мысе, берег дугой, парусник справа.",
            "ch06-plate":"На современной раме выбито Л-28-14.",
            "ch06-preliminary":"Современная метка совпадает с описью. Для окончательной проверки нужен старый снимок.",
            "ch06-request":"Копия фотопластинки заказана. Подготовка займёт 24 часа.",
            "ch06-photo":"Архивная копия показывает полотно в старой раме.",
            "ch06-old-mark":"На старой раме видна отметка Л-28-14.",
            "ch06-result":"Детали изображения, обе метки и опись совпадают. Это одно полотно, ранее учтённое под номером Л-28-14.",
            "ch06-replaced":"Квитанция 1931 года подтверждает замену рамы. Это объясняет различия внешнего оформления на снимках."},
        waits=[StoryWait(id="ch06-photo", title="Подготовка копии фотопластинки",
                         starts=["i:ch06-request"], seconds=86400)],
        finish=["p:ch06-proof"], star_requirements=[
            ["p:ch06-proof"],["p:ch06-frame"],["p:ch06-receipt"]],
        guides=GUIDES, tasks=[
            dict(id="ch06-main",title="Подтвердить идентичность полотна",scene="ch06-photos",
                 done=["p:ch06-proof"],reward_star=0),
            dict(id="ch06-frame-task",title="Собрать фотографию рамы",scene="ch06-photos",
                 requires=["f:ch06-photo"],done=["p:ch06-frame"],optional=True,reward_star=1),
            dict(id="ch06-receipt-task",title="Проверить квитанцию рамщика",scene="ch06-workshop",
                 requires=["p:ch06-mark"],done=["p:ch06-receipt"],optional=True,reward_star=2)]))
