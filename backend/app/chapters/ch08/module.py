"""Перед встречей. Связки проверяются по источникам и границам вывода."""
from pydantic import BaseModel
from ...chapter_contract import ChapterModule, PuzzleHandler
from ...game_content import Chapter, Hotspot, Puzzle, Scene
from ...option_order import ordered_options
from ..full_game_upgrade import upgrade_full_game

BASE = "/chapters/ch08/"


class Card(BaseModel):
    id: str
    title: str
    source: str
    text: str
    time: str = ""
    place: str = ""


class Slot(BaseModel):
    label: str
    options: list[dict[str, str]]


class BoardData(BaseModel):
    mode: str
    cards: list[Card]
    slots: list[Slot]


def project(p):
    data = BoardData.model_validate(p.config["public"])
    for i, slot in enumerate(data.slots):
        slot.options = ordered_options(slot.options, f"{p.id}:{i}")
    return data


def validate(p):
    d = project(p)
    if d.mode not in {"origin", "motive", "opportunity", "meeting", "alias", "route", "folder"}:
        raise ValueError("Неизвестный вид сверки")
    if len({c.id for c in d.cards}) != len(d.cards) or not d.cards or not d.slots:
        raise ValueError("Нужны уникальные источники и поля сверки")
    if not isinstance(p.answer, list) or len(p.answer) != len(d.slots) or not p.hints:
        raise ValueError("Неверное решение сверки")
    for slot, answer in zip(d.slots, p.answer):
        ids = [o["id"] for o in slot.options]
        if len(set(ids)) != len(ids) or answer not in ids or len(ids) < 2:
            raise ValueError("Проверь варианты сверки")


def check(p, answer):
    return isinstance(answer, list) and answer == p.answer


def card(id, title, source, text, time="", place=""):
    return dict(id=id, title=title, source=source, text=text, time=time, place=place)


CARDS = {
    "inventory": card("inventory", "Опись 1928 года", "Руссо · муниципальная опись № 42 · Л-28-14",
        "Вечерняя бухта числится за семьёй Леклер. На копии штамп «Копия верна», подпись Руссо, дата сверки 19.09.1932 и номер Л-28-14."),
    "receipt": card("receipt", "Квитанция 1931 года", "Архив · 12 мая 1931",
        "В квитанции указана продажа «Вечерней бухты» семьёй Леклер Верне. Семья отрицает подпись. Отдельная запись порта № 47 подтверждает выдачу документов Делорму."),
    "family": card("family", "Письмо семьи Леклер", "Семейный архив · письмо от 12 сентября",
        "Семья сообщает, что не продавала полотно и не давала согласия на продажу."),
    "signature": card("signature", "Лист оформления", "Архив · приложение к квитанции от 12 мая 1931",
        "Делорм подписал лист оформления как посредник. Подпись подтверждает участие в оформлении."),
    "exhibit": card("exhibit", "Выставочная запись", "Каталог выставки · 1930",
        "Полотно Л-28-14 показано как часть собрания Леклер."),
    "other": card("other", "Счёт за раму", "Мастерская · № 31-26",
        "В 1931 году мастер сменил раму. Сведения о продаже отсутствуют."),
    "claim": card("claim", "Заявление Делорма", "Протокол инспектора · подпись Делорма",
        "«В галерею я не заходил. С 21:40 до 22:15 оставался у входа».", "21:40–22:15", "Вход"),
    "morel": card("morel", "Показание Мореля", "Протокол Мореля",
        "Около 21:50 Морель видел Делорма возле галереи. Позднее он обнаружил Верне и около 22:10 вызвал инспектора. Самого падения не видел.",
        "Около 21:50", "Возле галереи"),
    "log": card("log", "Журнал швейцара", "Пост у входа · подпись швейцара",
        "21:38 — Делорм у входа. 21:47 — Делорм в галерее, подпись швейцара. 21:56 — Делорм снова у входа.",
        "21:38 · 21:47 · 21:56", "Вход · галерея"),
    "plan": card("plan", "План виллы", "План первого этажа",
        "От входа к галерее ведёт коридор. Из-за поворота внутреннюю часть галереи не видно.", "", "Вход · коридор · галерея"),
    "otherWitness": card("otherWitness", "Свидетельство садовника", "Запись садовника",
        "В саду слышал музыку из салона. Дверь галереи отсюда не видна.", "Около 21:50", "Сад"),
    "note": card("note", "Записка Верне", "Личная записка Верне",
        "«Прошу встретиться со мной в галерее. Нужно обсудить бумаги о картине»."),
    "clara": card("clara", "Показание Клары", "Протокол Клары Вальмон",
        "Около 22:05 Клара слышала спор и шум падения за дверью. Она не видела, что происходило в галерее.",
        "Около 22:05", "Коридор"),
    "hall": card("hall", "План коридора", "План первого этажа",
        "За поворотом коридора дверь галереи закрывает обзор. Разговор может быть слышен.",
        "", "Коридор"),
    "ledger": card("ledger", "Гостиничный журнал", "Лоран · заверенная выписка",
        "№ 12 · В. Равель · издатель. № 8 · К. Вальмон · актриса."),
    "editor": card("editor", "Письмо из редакции", "Рено · передано лично",
        "Редакция обращается к В. Рено как к Равелю. Это его газетный псевдоним, который он использовал в отеле."),
    "tag": card("tag", "Багажная бирка", "Бирка из дорожных находок",
        "Багаж № 7 · В. Рено · издатель."),
    "reno": card("reno", "Объяснение Рено", "Устное объяснение Рено",
        "Рено подтвердил, что Равель — его гостиничный псевдоним. Клара остановилась под своим именем."),
    "train": card("train", "Запись о купе", "Дорожные заметки",
        "В купе найден чужой конверт с приглашением на ужин у Верне."),
    "request": card("request", "Просьба Верне", "Разговор с Лораном",
        "Лоран сообщил, что Верне спрашивал о героине и просил не задерживать её."),
    "red": card("red", "Зелёный конверт", "Гостиничная стойка",
        "Приглашение в гостинице нашлось в зелёном конверте."),
}


def opts(values):
    return [dict(id=k, label=v) for k, v in values.items()]


def slot(label, values):
    return dict(label=label, options=opts(values))


def make(id, mode, title, prompt, cards, slots, answer, hints, error):
    return Puzzle(id="ch08-"+id, kind="ch08-board", title=title, prompt=prompt,
        answer=answer, hints=hints, error_message=error,
        config={"public":dict(mode=mode, cards=[CARDS[c] for c in cards], slots=slots)})


def sources(*ids):
    return {i:CARDS[i]["title"] for i in ids}


def conclusions(**kw):
    return kw


MOTIVE = ["inventory","family","receipt","signature","limits"]
OPPORTUNITY = ["claim","morel","interval"]
MEETING = ["note","clara","limits"]
PUZZLES = [
    make("origin","origin","Оригинал или копия",
        "Определи вид каждого документа и его источник. Сверяй номер, дату, подпись и способ получения.",
        ["ledger","inventory","receipt","reno"], [
            slot("Документ Лорана · вид",dict(original="Оригинал",certified="Заверенная копия",extract="Выписка",oral="Устное показание")),
            slot("Опись Руссо · вид",dict(original="Оригинал",certified="Заверенная копия",extract="Выписка",oral="Устное показание")),
            slot("Квитанция в деле · вид",dict(original="Оригинал",certified="Заверенная копия",extract="Выписка",oral="Устное показание")),
            slot("Объяснение Рено · вид",dict(original="Оригинал",certified="Заверенная копия",extract="Выписка",oral="Устное показание")),
            slot("Кто выдал выписку из журнала?",dict(laurent="Лоран",russo="Руссо",reno="Рено")),
            slot("Откуда получена копия описи?",dict(laurent="Лоран",russo="Руссо",reno="Рено")),
        ], ["extract","certified","original","oral","laurent","russo"],
        ["Выписка передаёт часть журнала.","Копия описи заверена Руссо, а квитанция лежит в деле.",
         "Устное объяснение Рено не является документом."],
        "Сверь происхождение каждого источника и форму передачи."),
    make("motive","motive","Собери мотив",
        "Составь связку о спорной сделке. Отдели сведения о мотиве от доказательства убийства.",
        ["inventory","receipt","family","signature","exhibit","other"], [
            slot("Прежний владелец",sources("inventory","exhibit","other","receipt")),
            slot("Отрицание продажи",sources("family","receipt","signature","other")),
            slot("Квитанция по спорной сделке",sources("receipt","other","exhibit","family")),
            slot("Подпись посредника",sources("signature","other","exhibit","family")),
            slot("Что позволяет заключить подпись?",dict(limits="Участие в оформлении сделки",murder="Доказывает убийство",owner="Доказывает владение полотном")),
        ], MOTIVE,
        ["Начни с владельца в описи 1928 года.","Семья отрицает продажу. Сверь дату квитанции и подпись посредника.",
         "Подпись связывает Делорма с оформлением. Она не доказывает убийство."],
        "Проверь владельца, отрицание продажи, роль подписи и предел вывода."),
    make("opportunity","opportunity","Собери возможность",
        "Найди противоречие заявлению и сопоставь время и место наблюдения с планом.",
        ["claim","morel","log","plan","otherWitness"], [
            slot("Заявление об отсутствии",sources("claim","log","otherWitness")),
            slot("Прямая запись о месте",sources("morel","log","otherWitness","plan")),
            slot("Интервал и значение",dict(interval="21:40–22:15 · наблюдение противоречит заявлению",
                alibi="21:40–22:15 · непрерывное алиби подтверждено",
                late="После 22:15 · наблюдение вне интервала")),
            slot("Где Морель видел Делорма?",dict(gallery="Возле галереи",garden="Из сада",entrance="У входа")),
        ], ["claim","log","interval","gallery"],
        ["Сравни заявление с подписанной записью швейцара.","21:47 попадает в интервал 21:40–22:15. Морель независимо видел Делорма рядом с галереей.",
         "План разделяет вход и галерею. Самого падения Морель не видел."],
        "Свяжи заявление с наблюдением в том же интервале и укажи место свидетеля."),
    make("meeting","meeting","Обстоятельства встречи",
        "Установи намерение Верне и то, что действительно слышала Клара.",
        ["note","clara","hall","morel","otherWitness"], [
            slot("Намерение встретиться",sources("note","clara","hall","morel")),
            slot("Свидетельство о споре",sources("clara","morel","hall","otherWitness")),
            slot("Предел свидетельств",dict(limits="Спор слышали, столкновения никто не видел",
                push="Клара видела толчок",morel="Морель видел столкновение")),
        ], MEETING,
        ["Записка сообщает о намерении Верне.","Клара слышала голоса за дверью.",
         "План объясняет ограниченный обзор. Вывод о толчке пока невозможен."],
        "Отдели план встречи и услышанный спор от того, чего свидетели не видели."),
    make("alias","alias","Псевдоним Равеля",
        "Сопоставь гостиничный журнал, письмо, бирку и объяснение Рено. Исключи неверные пары.",
        ["ledger","editor","tag","reno"], [
            slot("В. Равель в журнале",dict(reno="Виктор Рено · издатель",clara="Клара Вальмон · актриса",laurent="Лоран · администратор")),
            slot("Кому принадлежит багаж № 7?",dict(reno="Виктор Рено",clara="Клара Вальмон",laurent="Лоран")),
            slot("Где подтверждено имя Равель?",dict(letter="В письме из редакции",tag="Только на бирке",clara="В записи актрисы")),
            slot("Почему запись отличается?",dict(alias="Рено использовал псевдоним",error="Лоран перепутал гостей",clara="Равель — имя Клары")),
        ], ["reno","reno","letter","alias"],
        ["Сверь профессию в журнале и на бирке.","Письмо связывает Рено с именем Равель.",
         "Клара зарегистрирована под собственным именем."],
        "Проверь имя, номер багажа и объяснение псевдонима по четырём источникам."),
    make("route","route","Путь конверта",
        "Восстанови путь первого конверта и личного подтверждения по сценам первой главы.",
        ["train","request","red","reno"], [
            slot("1 · Кто передал просьбу Верне?",dict(laurent="Лоран",verno="Рено",reno="Делорм")),
            slot("2 · Где найден чужой конверт?",dict(train="В купе",hotel="На стойке отеля",villa="В галерее")),
            slot("3 · Где найдено личное приглашение?",dict(hotel="В гостинице",train="В купе",station="На вокзале")),
            slot("4 · Какого цвета был конверт в гостинице?",dict(red="Зелёный",first="Цвет не указан",blue="Синий")),
        ], ["laurent","train","hotel","red"],
        ["Лоран рассказал о просьбе Верне.","Первый конверт нашёлся в купе.",
         "Приглашение в гостинице было в зелёном конверте."],
        "Сверь дорожную запись, слова Лорана и цвет гостиничного конверта."),
    make("folder","folder","Финальная проверка папки",
        "Размести три связки и проверь предел каждого вывода перед передачей инспектору.",
        ["inventory","family","signature","claim","morel","note","clara"], [
            slot("Мотив",dict(m="Спорная сделка связывает Делорма с мотивом",murder="Подпись доказывает убийство",none="Сделки не было")),
            slot("Возможность",dict(o="Наблюдение противоречит заявлению об отсутствии",alibi="Непрерывное алиби подтверждено",push="Морель видел толчок")),
            slot("Обстоятельства",dict(c="Встреча планировалась, спор был слышен",push="Клара видела толчок",alone="Встреча не планировалась")),
        ], ["m","o","c"],
        ["В папке должны быть три собранные связки.","Проверь, что каждый вывод подтверждён своими источниками.",
         "Ни подпись, ни спор сами по себе не доказывают толчок."],
        "Проверь вывод каждой категории. Уже собранные связки сохранены."),
]

HANDLERS = {"ch08-board": PuzzleHandler(BoardData, project, validate, check)}




def h(id, label, rect, kind="inspect", **kw):
    return Hotspot(id="ch08-"+id, label=label, rect=rect, kind=kind, **kw)


def travel(dest, label):
    return h("go-"+dest, label, (.01,.01,.08,.08), "travel", destination="ch08-"+dest)


def scene(id, title, objects):
    for o in objects:
        if o.id == "ch08-go-hotel": o.id += "-"+id
    return Scene(id="ch08-"+id, title=title, image=BASE+id+".webp", objects=objects)


# Documents occupy the same positions as the illustrations. Navigation uses the HUD.
def documents(ids):
    result = []
    for i, key in enumerate(ids):
        c = CARDS[key]
        x, y = (.08,.55,.08,.55,.08,.55,.08,.55)[i], (.39,.39,.57,.57,.75,.75,.21,.21)[i]
        result.append(h(key, c["title"], (x,y,.36,.13), message=c["text"]+" Источник · "+c["source"]+".",
                        grants=["n:ch08-"+key]))
    return result


def req(*ids):
    return ["f:ch08-"+i for i in ids]


def puzzle_object(id, title, rect, required):
    return h(id+"-board", title, rect, "puzzle", puzzle="ch08-"+id, requires=req(*required),
             locked_hint="Сначала изучи указанные источники в отеле, архиве, кабинете и галерее.")


DESTS = {"counter":"К стойке Лорана", "archive":"В читальный зал", "office":"В кабинет инспектора",
         "desk":"К рабочему столу", "gallery":"В галерею виллы"}
SCENES = [
    scene("hotel", "Холл гранд-отеля", [
        h("notice", "Записка инспектора", (.30,.54,.38,.16),
          message="Инспектор ждёт папку с тремя независимыми связками. После передачи до встречи на вилле останутся сутки."),
        *[travel(k,v) for k,v in DESTS.items()]]),
    scene("counter", "Стойка Лорана", [
        *documents(["ledger","red","tag","reno","train","request"]),
        h("laurent", "Лоран", (.08,.21,.36,.13), "talk", choices=[
            dict(id="extract", text="Получить заверенную выписку", reply="Лоран сверяет запись с журналом и выдаёт заверенную выписку № 12.",
                 grants=["n:ch08-laurent","i:ch08-extract"])]) ,
        travel("hotel","В холл")]),
    scene("archive", "Читальный зал архива", [
        *documents(["inventory","receipt","family","signature","exhibit","other"]),
        h("russo", "Руссо", (.08,.21,.36,.13), "talk", choices=[
            dict(id="copy",text="Получить копию описи",reply="Руссо выдаёт заверенную копию описи 1928 года Л-28-14.",
                 grants=["n:ch08-russo","i:ch08-copy"]) ]),
        travel("hotel","В холл")]),
    scene("office", "Кабинет инспектора", [
        *documents(["claim","morel","log","plan","otherWitness"]),
        travel("hotel","В холл")]),
    scene("gallery", "Галерея виллы", [
        *documents(["note","clara","hall"]),
        h("delorme","Слова Делорма",(.55,.57,.36,.13),
          message="Делорм повторяет, что в галерею не заходил. Признания у нас нет.",
          grants=["n:ch08-denial"]),
        travel("hotel","В холл")]),
    scene("desk", "Рабочий стол с доказательствами", [
        puzzle_object("motive","Собрать мотив",(.08,.39,.36,.13),["inventory","receipt","family","signature","exhibit","other"]),
        puzzle_object("opportunity","Собрать возможность",(.55,.39,.36,.13),["claim","morel","log","plan","otherWitness"]),
        puzzle_object("meeting","Обстоятельства встречи",(.08,.57,.36,.13),["note","clara","hall","morel"]),
        puzzle_object("origin","Оригинал или копия",(.55,.57,.36,.13),["ledger","inventory","receipt","reno"]),
        puzzle_object("alias","Псевдоним Равеля",(.08,.75,.36,.13),["ledger","editor","tag","reno"]),
        puzzle_object("route","Путь конверта",(.55,.75,.36,.13),["train","request","red","reno"]),
        h("editor","Письмо из редакции",(.08,.21,.36,.13),
          message=CARDS["editor"]["text"]+" Источник · письмо, переданное Рено.", grants=["n:ch08-editor"]),
        h("folder-board","Финальная проверка папки",(.55,.21,.36,.13),"puzzle",puzzle="ch08-folder",
          requires=["p:ch08-motive","p:ch08-opportunity","p:ch08-meeting"],
          locked_hint="Собери мотив, возможность и обстоятельства встречи.",
          grants=["n:ch08-folder"]),
        travel("hotel","В холл")]),
]
# Передача папки запускает ожидание.
SCENES[3].objects.insert(-1, h("transfer","Передать папку инспектору",(.55,.75,.36,.13),
    requires=["p:ch08-folder"],
    message="Инспектор принимает папку и назначает встречу на вилле через 24 часа.",
    grants=["n:ch08-transfer"]))

# Access to issued documents follows the conversations that establish their source.
for s in SCENES:
    for o in s.objects:
        if o.id == "ch08-ledger": o.requires = ["f:ch08-laurent"]
        if o.id == "ch08-inventory": o.requires = ["f:ch08-russo"]
        if o.id == "ch08-reno":
            o.kind = "talk"
            from ...game_content import Choice
            o.choices = [Choice(id="letter", text="Принять письмо и выслушать объяснение",
                reply="Рено передаёт письмо из редакции. Он подтверждает, что использовал имя Равель в отеле.",
                grants=["i:ch08-letter", "n:ch08-reno"])]
        if o.id == "ch08-editor": o.requires = ["i:ch08-letter"]

VISUALS = {}
for s in SCENES:
    travel_ids = {o.id for o in s.objects if o.kind == "travel"}
    VISUALS[s.id] = dict(source_image=s.image, portrait=BASE+s.id.removeprefix("ch08-")+"-portrait.webp",
                         landscape_hud=travel_ids, portrait_hud=travel_ids)

NOTES = {"ch08-"+k: c["title"]+" · "+c["text"] for k,c in CARDS.items()}
NOTES.update({"ch08-laurent":"Лоран выдал заверенную выписку из гостиничного журнала.",
              "ch08-russo":"Руссо прислал заверенную копию описи.",
              "ch08-denial":"Делорм продолжает отрицать посещение галереи.",
              "ch08-folder":"Три связки проверены. Вывод о толчке пока не установлен.",
              "ch08-transfer":"Инспектор принял папку. Встреча на вилле через 24 часа."})
# Each source is collected where it is issued. Guides advance only after the
# preceding source or board is complete, so they never point at a locked board.
def build_guides():
    result = []
    objects = {o.id.removeprefix("ch08-"): (scene, o)
               for scene in SCENES for o in scene.objects}
    previous = []
    def step(key, target, goal, done, optional=False):
        nonlocal previous
        scene, obj = objects[target]
        verb = "Поговори с участником и получи источник." if obj.kind == "talk" else (
            "Открой головоломку после сбора источников." if obj.kind == "puzzle" else
            "Осмотри указанный объект.")
        result.append(dict(id=key, scene=scene.id, target=obj.id, goal=goal,
            hints=["Перейди в локацию «"+scene.title+"».", verb,
                   "Выбери «"+obj.label+"»."],
            done=[done], requires=previous.copy(), optional=optional))
        previous = [done]
    step("notice","notice","Прочитай поручение инспектора.","f:ch08-notice")
    seen = set()
    def source(key, optional=False):
        if key in seen: return
        seen.add(key)
        for prerequisite in {"inventory":["russo"], "ledger":["laurent"],
                             "editor":["reno"]}.get(key, []):
            source(prerequisite, optional)
        scene, obj = objects[key]
        step("source-"+key,key,"Изучи «"+obj.label+"».","f:ch08-"+key,optional)
    groups = [
        ("motive", ["inventory","receipt","family","signature","exhibit","other"], False),
        ("opportunity", ["claim","morel","log","plan","otherWitness"], False),
        ("meeting", ["note","clara","hall","morel"], False),
    ]
    for board, keys, optional in groups:
        for key in keys: source(key, optional)
        step("board-"+board,board+"-board","Собери связку «"+objects[board+"-board"][1].label+"».",
             "p:ch08-"+board,optional)
    step("folder","folder-board","Проверь папку.","p:ch08-folder")
    step("transfer","transfer","Передай папку инспектору.","f:ch08-transfer")
    for board, keys in [("origin",["ledger","inventory","receipt","reno"]),
                        ("alias",["ledger","editor","tag","reno"]),
                        ("route",["train","request","red","reno"])]:
        for key in keys: source(key, True)
        step("board-"+board,board+"-board","Выполни дополнительную сверку «"+
             objects[board+"-board"][1].label+"».","p:ch08-"+board,True)
    return result

GUIDES = build_guides()

CHAPTER = ChapterModule(slug="ch08",number=8,previous="ch07",locations="Отель, архив, вилла",
    upgrade_saved=upgrade_full_game,
    puzzle_handlers=HANDLERS,visuals=VISUALS,visited_navigation=False,
    depart_message="Встреча на вилле началась",
    chapter=Chapter(id="ch08",story="Убийство на Ривьере",title="Перед встречей",
        description="Подготовь три независимые связки для инспектора.",published=False,exploration_version=1,
        wait_seconds=86400,rewards=[20,10,10],scenes=SCENES,puzzles=PUZZLES,notes=NOTES,
        items={"ch08-extract":dict(name="Выписка Лорана",description="Заверенная выписка из гостиничного журнала."),
               "ch08-copy":dict(name="Копия описи",description="Копия описи 1928 года, заверенная Руссо."),
               "ch08-letter":dict(name="Письмо из редакции",description="Письмо, переданное Рено.")},
        finish=["f:ch08-transfer"],star_requirements=[
            ["p:ch08-motive","p:ch08-opportunity","p:ch08-meeting"],
            ["p:ch08-alias"],["p:ch08-route"]],guides=GUIDES,
        tasks=[dict(id="ch08-main",title="Передать три связки инспектору",scene="ch08-office",
                    done=["f:ch08-transfer"],reward_star=0),
               dict(id="ch08-alias",title="Объяснить псевдоним Равеля",scene="ch08-desk",
                    done=["p:ch08-alias"],optional=True,reward_star=1),
               dict(id="ch08-route",title="Восстановить путь конверта",scene="ch08-desk",
                    done=["p:ch08-route"],optional=True,reward_star=2)]))
