"""Глава 03. Все решения и условия наград проверяет сервер."""
from ...chapter_contract import ChapterModule
from ...game_content import Chapter, Scene, Hotspot, Puzzle, Choice, Task, GuideStep
from .puzzles import HANDLERS

ASSETS = "/chapters/ch03/"


def spot(id, label, rect, kind="inspect", **kw):
    return Hotspot(id=id, label=label, rect=rect, kind=kind, **kw)


def talk(id, label, rect, text, reply, **kw):
    return spot(id, label, rect, "talk", choices=[Choice(id="ask", text=text, reply=reply)], **kw)


def travel(id, label, rect, dest, requires=()):
    return spot(id, label, rect, "travel", destination=dest, requires=list(requires))


def doc(id, title, *lines):
    return {"id": id, "title": title, "lines": list(lines)}


RECORDS = [
    doc("r04", "Запись № 4", "А. Марсо", "Архитектор", "Багаж № 3"),
    doc("r08", "Запись № 8", "К. Вальмон", "Актриса", "Багаж № 5"),
    doc("r10", "Запись № 10", "П. Морель", "Издатель", "Багаж № 9"),
    doc("r12", "Запись № 12", "В. Равель", "Издатель", "Багаж № 7"),
    doc("r15", "Запись № 15", "В. Руссо", "Художник", "Багаж № 11"),
    doc("r18", "Запись № 18", "Э. Бернар", "Инженер", "Багаж № 2"),
    doc("r21", "Запись № 21", "Л. Рено", "Издатель", "Багаж № 14"),
    doc("r23", "Запись № 23", "В. Рено", "Книготорговец", "Багаж № 16"),
    doc("r26", "Запись № 26", "Ж. Равель", "Издатель", "Багаж № 19"),
    doc("r30", "Запись № 30", "Д. Морель", "Редактор", "Багаж № 21"),
]
TAGS = [
    doc("t03", "Багаж № 3", "А. Марсо", "Архитектор"),
    doc("t09", "Багаж № 9", "П. Морель", "Издатель"),
    doc("t07", "Багаж № 7", "Виктор Рено", "Издатель"),
    doc("t11", "Багаж № 11", "В. Руссо", "Художник"),
    doc("t05", "Багаж № 5", "К. Вальмон", "Актриса"),
    doc("t02", "Багаж № 2", "Э. Бернар", "Инженер"),
    doc("t14", "Багаж № 14", "Л. Рено", "Издатель"),
    doc("t16", "Багаж № 16", "В. Рено", "Книготорговец"),
    doc("t19", "Багаж № 19", "Ж. Равель", "Издатель"),
    doc("t21", "Багаж № 21", "Д. Морель", "Редактор"),
]
LETTER = doc("letter", "Письмо редактору", "Для «Вечерней бухты» оставьте имя из записи № 12.",
             "К письму приложена квитанция на корректуру.")
LETTER["context"] = "Письмо указывает номер гостиничной записи и название статьи."
DISPATCH = doc("dispatch", "Квитанция на корректуру", "Статья «Вечерняя бухта».",
               "Получатель — владелец багажа № 7.")
DISPATCH["context"] = "Квитанция связывает корректуру статьи с номером багажа."
OTHER_DISPATCH = doc("dispatch-other", "Квитанция № 41", "Статья «Зимний сад».",
                     "Получатель — владелец багажа № 9.")
OTHER_DISPATCH["context"] = "Квитанция относится к другой статье."
for document in RECORDS:
    document["context"] = "Журнал указывает имя для регистрации, профессию и номер багажа."
for document in TAGS:
    document["context"] = "Бирка указывает владельца багажа и его профессию."
PROOF = [doc("menu", "Меню отеля", "Ужин в ресторане", "С 19:30 до 22:00"),
         RECORDS[6], DISPATCH, TAGS[7], LETTER, RECORDS[3], OTHER_DISPATCH,
         TAGS[2], RECORDS[8], TAGS[6], TAGS[8]]


def puzzle(id, kind, title, prompt, answer, public, hints, error):
    return Puzzle(id=id, kind=kind, title=title, prompt=prompt, answer=answer,
                  config={"public": public}, hints=hints, error_message=error)


PUZZLES = [
    puzzle("ch03-ledger-p", "ch03-ledger", "Гостиничный журнал",
           "Лоран помнит издателя с инициалами В. Р. Сверь профессию и номер багажа в журнале и на бирке.",
           ["r12", "t07"], {"records": RECORDS, "sources": TAGS},
           ["Сравни сведения о багаже.", "У двух издателей разные номера багажа.",
            "В записи Равеля указан номер багажа. Сравни его с бирками издателей."],
           "Номер багажа или профессия не совпадают. Сверь выбранные документы."),
    puzzle("ch03-proof-p", "ch03-proof", "Два имени",
           "Восстанови связь между именем в гостиничном журнале и получателем корректуры. Выбери четыре источника и сделай вывод.",
           ["r12", "t07", "letter", "dispatch", "same"], {"records": [], "sources": PROOF,
           "conclusions": [
               {"id": "same", "label": "Рено публиковался под именем Равель"},
               {"id": "namesake", "label": "Равель и Рено — разные издатели с похожими именами"},
               {"id": "unrelated", "label": "Рено лишь передал письмо другого издателя"}]},
           ["Профессия сама по себе не доказывает псевдоним.",
            "Сначала сверь название статьи в письме и квитанции.",
            "Номер багажа в квитанции ведёт к бирке. Номер записи из письма ведёт к журналу."],
           "Цепочка не подтверждает вывод. Проверь статью, номер багажа и номер записи."),
    puzzle("ch03-draft-p", "ch03-draft", "Разорванный черновик",
           "Соедини края бумаги и продолжения строк. Начни с обращения к редактору.",
           ["d-c", "d-a", "d-e", "d-d", "d-f", "d-g", "d-b"],
           {"pieces": [
               {"id": "d-a", "text": "я сверю", "left": 1, "right": 2},
               {"id": "d-b", "text": "Виктор Рено", "left": 6, "right": 0},
               {"id": "d-c", "text": "Дорогой редактор,", "left": 0, "right": 1},
               {"id": "d-d", "text": "и пришлю", "left": 3, "right": 4},
               {"id": "d-e", "text": "старую опись", "left": 2, "right": 3},
               {"id": "d-f", "text": "статью", "left": 4, "right": 5},
               {"id": "d-g", "text": "к вечеру.", "left": 5, "right": 6}]},
           ["Сначала обращение.", "После обращения идёт обещание сверить опись.",
            "Заверши обещание статьёй и подписью Рено."],
           "Строки или края не совпали. Разъедини нужную пару и попробуй снова."),
    puzzle("ch03-archive-p", "ch03-archive-code", "Номер архивного дела",
           "Собери шифр дела из трёх частей. Сверь шифр с архивной пометой на письме.",
           ["a-ma", "a-1930", "a-17"],
           {"pieces": [
               {"id": "a-18", "text": "18"}, {"id": "a-1931", "text": "1931"},
               {"id": "a-ma", "text": "МА"}, {"id": "a-17", "text": "17"},
               {"id": "a-mp", "text": "МП"}, {"id": "a-1930", "text": "1930"},
               {"id": "a-71", "text": "71"}],
            "clues": ["Серия относится к морским материалам.",
                      "Год и номер дела указаны на полях письма.",
                      "Порядок частей: серия, год, номер дела."]},
           ["Первая часть обозначает серию.", "Год стоит посередине.",
            "Последняя часть — номер дела в описи."],
           "Серия, год или номер не совпадают с архивной пометой."),
    puzzle("ch03-route-p", "ch03-route", "Маршрут Клары",
           "Размести отметки из записки на схеме по времени.",
           ["1", "2", "0"], {"places": ["Отель", "Место встречи", "Отель · возвращение"],
                              "times": ["19:10", "18:30", "18:45"],
                              "note": ["18:30 — вышла из отеля.", "18:45 — встретилась с гостем на набережной.",
                                       "19:10 — вернулась в отель."]},
           ["Прочитай записку Клары.", "Первая отметка относится к выходу из отеля.",
            "Встреча в 18:45, возвращение в 19:10."],
           "Проверь время у каждого места. Встреча не устанавливает местонахождение Клары в 22:05."),
]

HALL = Scene(id="ch03-hall", title="Холл гранд-отеля", image=ASSETS+"hall.webp", objects=[
    spot("ch03-inspector", "Просьба инспектора", (.40,.46,.12,.17),
         message="Инспектор просит выяснить, кто такой издатель Равель. Начни с журнала гранд-отеля."),
    talk("ch03-laurent", "Лоран", (.64,.27,.11,.26),
         "Можно взглянуть на журнал?", "Вот журнал. Помню издателя с инициалами В. Р. На бирках имена записаны полнее.",
         requires=["f:ch03-inspector"], locked_hint="Сначала поговори с инспектором."),
    travel("ch03-to-counter", "Стойка регистрации", (.34,.54,.42,.20), "ch03-counter", ["f:ch03-laurent"]),
    travel("ch03-to-promenade", "На набережную", (.81,.16,.16,.28), "ch03-promenade",
           ["p:ch03-ledger-p"]),
])
COUNTER = Scene(id="ch03-counter", title="Стойка регистрации", image=ASSETS+"counter.webp",
                requires=["f:ch03-laurent"], objects=[
    spot("ch03-ledger", "Журнал и багажные бирки", (.12,.22,.63,.55), "puzzle",
         puzzle="ch03-ledger-p", requires=["f:ch03-laurent"], grants=["n:ch03-hypothesis"],
         locked_hint="Попроси Лорана показать журнал."),
    travel("ch03-counter-hall", "Вернуться в холл", (.02,.04,.13,.18), "ch03-hall"),
])
PROMENADE = Scene(id="ch03-promenade", title="Набережная Бельмора", image=ASSETS+"promenade.webp", objects=[
    travel("ch03-to-meeting", "Место встречи", (.43,.30,.18,.43), "ch03-meeting", ["p:ch03-ledger-p"]),
    travel("ch03-back-hall", "В отель", (.02,.18,.12,.27), "ch03-hall"),
    travel("ch03-to-desk", "Стол с уликами", (.82,.70,.16,.19), "ch03-desk", ["i:ch03-letter"]),
])
MEETING = Scene(id="ch03-meeting", title="Место встречи на набережной", image=ASSETS+"meeting.webp",
                requires=["p:ch03-ledger-p"], objects=[
    talk("ch03-klara", "Клара", (.15,.12,.28,.43),
         "О чём была встреча?", "Да, мы обсуждали статью о «Вечерней бухте». Я боялась газетных сплетен. Вот письмо редактору.",
         requires=["p:ch03-ledger-p"], grants=["n:ch03-klara"]),
    spot("ch03-letter", "Письмо редактору", (.72,.53,.18,.17), "inspect",
         requires=["f:ch03-klara"], grants=["i:ch03-letter","n:ch03-letter"],
         message="Для «Вечерней бухты» оставьте имя из записи № 12. К письму приложена квитанция на корректуру. На полях архивная помета: морские материалы (МА), опись 1930 года, дело 17.",
         locked_hint="Сначала поговори с Кларой."),
    spot("ch03-route", "Записка Клары", (.27,.70,.14,.12), "puzzle",
         puzzle="ch03-route-p", requires=["f:ch03-klara"], grants=["n:ch03-route"],
         locked_hint="Сначала поговори с Кларой."),
    talk("ch03-reno", "Виктор Рено", (.59,.12,.27,.39),
         "Что хотел показать Верне?", "Вы верно связали запись с корректурой. Верне хотел показать мне старую опись картины. Номер дела записан на полях письма.",
         requires=["p:ch03-proof-p"], grants=["n:ch03-archive"]),
    spot("ch03-archive-code", "Собрать архивный номер", (.30,.54,.17,.14), "puzzle",
         puzzle="ch03-archive-p", requires=["f:ch03-reno"], locked_hint="Сначала поговори с Рено."),
    spot("ch03-request", "Запросить архивное дело", (.49,.77,.15,.16), "inspect",
         requires=["f:ch03-reno","p:ch03-archive-p"], grants=["n:ch03-request"],
         locked_hint="Сначала собери архивный номер.",
         message="Запрос на дело МА-1930-17 отправлен. Архив ответит через 24 часа.",
         ),
    travel("ch03-meeting-promenade", "На набережную", (.02,.04,.13,.18), "ch03-promenade"),
    travel("ch03-meeting-desk", "Стол с уликами", (.82,.70,.16,.19), "ch03-desk", ["i:ch03-letter"]),
])
DESK = Scene(id="ch03-desk", title="Стол с уликами", image=ASSETS+"desk.webp",
             requires=["i:ch03-letter"], objects=[
    spot("ch03-proof", "Сопоставить два имени", (.24,.22,.46,.39), "puzzle",
         puzzle="ch03-proof-p", grants=["n:ch03-alias"]),
    spot("ch03-draft", "Обрывки черновика", (.56,.66,.29,.21), "puzzle",
         puzzle="ch03-draft-p", grants=["n:ch03-draft"]),
    travel("ch03-back-promenade", "Вернуться к Рено", (.02,.05,.13,.22), "ch03-meeting"),
])

NOTES = {
    "ch03-hypothesis": "Запись № 12 и бирка № 7 совпадают по багажу и профессии. Связь между именами требует проверки по другим документам.",
    "ch03-klara": "Клара встречалась с гостем на набережной ради статьи о «Вечерней бухте». Она опасалась сплетен. Встреча не подтверждает её местонахождение около 22:05.",
    "ch03-letter": "Для «Вечерней бухты» письмо указывает запись № 12. Квитанция на корректуру доступна на столе с уликами. На полях письма архивная помета: серия МА, 1930 год, дело 17.",
    "ch03-alias": "Письмо отсылает к записи № 12, квитанция на корректуру — к багажу № 7. Запись и бирка связывают имя Равель с Виктором Рено.",
    "ch03-archive": "Рено подтвердил псевдоним. Верне хотел показать ему старую опись картины. Номер дела указан на полях письма.",
    "ch03-request": "Запрошено архивное дело МА-1930-17. Ответ ожидается через 24 часа.",
    "ch03-draft": "«Дорогой редактор, я сверю старую опись и пришлю статью. Виктор Рено».",
    "ch03-route": "Клара вышла в 18:30, встретилась с гостем в 18:45 и вернулась в 19:10. Это не устанавливает её местонахождение около 22:05.",
}

GUIDE = [
    ("ch03-hall", "ch03-inspector", "Получи просьбу инспектора.", "f:ch03-inspector", []),
    ("ch03-hall", "ch03-laurent", "Поговори с Лораном.", "f:ch03-laurent", ["f:ch03-inspector"]),
    ("ch03-counter", "ch03-ledger", "Сверь журнал и бирки.", "p:ch03-ledger-p", ["f:ch03-laurent"]),
    ("ch03-meeting", "ch03-klara", "Поговори с Кларой.", "f:ch03-klara", ["p:ch03-ledger-p"]),
    ("ch03-meeting", "ch03-letter", "Изучи письмо редактору.", "i:ch03-letter", ["f:ch03-klara"]),
    ("ch03-desk", "ch03-proof", "Собери доказательства двух имён.", "p:ch03-proof-p", ["i:ch03-letter"]),
    ("ch03-meeting", "ch03-reno", "Спроси Рено об описи.", "f:ch03-reno", ["p:ch03-proof-p"]),
    ("ch03-meeting", "ch03-archive-code", "Собери архивный номер.", "p:ch03-archive-p", ["f:ch03-reno"]),
    ("ch03-meeting", "ch03-request", "Запроси архивное дело.", "f:ch03-request", ["f:ch03-reno"]),
]

CHAPTER = ChapterModule(
    slug="ch03", number=3, previous="villa", locations="Гранд-отель, набережная, стол с уликами",
    framed=True, puzzle_handlers=HANDLERS,
    travel_goals={"ch03-hall":"Вернись в холл гранд-отеля.",
                  "ch03-counter":"Перейди к стойке регистрации.",
                  "ch03-promenade":"Перейди на набережную.",
                  "ch03-meeting":"Перейди к месту встречи на набережной.",
                  "ch03-desk":"Перейди к столу с уликами."},
    chapter=Chapter(
        id="ch03", story="Убийство на Ривьере", title="Чужое имя",
        description="Инспектор просит выяснить личность издателя Равеля.", published=False,
        wait_seconds=86400, rewards=[20,10,10],
        items={"ch03-letter": {"name": "Письмо редактору", "description": "Письмо о корректуре «Вечерней бухты»."}},
        notes=NOTES, scenes=[HALL, COUNTER, PROMENADE, MEETING, DESK], puzzles=PUZZLES,
        finish=["f:ch03-request"],
        star_requirements=[["p:ch03-proof-p","f:ch03-reno","f:ch03-request"],
                           ["p:ch03-draft-p"],["p:ch03-route-p"]],
        tasks=[
            Task(id="ch03-main", title="Установить связь двух имён", scene="ch03-promenade",
                 done=["f:ch03-request"], reward_star=0),
            Task(id="ch03-draft-task", title="Собрать черновик", scene="ch03-desk",
                 requires=["i:ch03-letter"], done=["p:ch03-draft-p"], optional=True, reward_star=1),
            Task(id="ch03-route-task", title="Восстановить маршрут Клары", scene="ch03-meeting",
                 requires=["f:ch03-klara"], done=["p:ch03-route-p"], optional=True, reward_star=2)],
        guides=[GuideStep(id=f"ch03-guide-{i}", scene=s, target=o, goal=g, done=[d], requires=r,
                          hints=["Следуй за текущей целью.", "Осмотри отмеченный объект.",
                                 "Нажми на выделенный объект или выход."])
                for i,(s,o,g,d,r) in enumerate(GUIDE)],
    ),
    visuals={s: {"portrait": ASSETS+name+"-portrait.webp",
                 "landscape_hud": set(exits), "portrait_hud": set(exits),
                 "portrait_rects": rects} for s,name,exits,rects in
             [("ch03-hall","hall",["ch03-to-counter","ch03-to-promenade"],
               {"ch03-inspector":(.67,.47,.20,.10),"ch03-laurent":(.35,.34,.23,.24)}),
              ("ch03-counter","counter",["ch03-counter-hall"],{"ch03-ledger":(.10,.24,.76,.53)}),
              ("ch03-promenade","promenade",["ch03-to-meeting","ch03-back-hall","ch03-to-desk"],{}),
              ("ch03-meeting","meeting",["ch03-meeting-promenade","ch03-meeting-desk"],
               {"ch03-klara":(.06,.13,.40,.34),"ch03-letter":(.58,.55,.31,.16),
                "ch03-route":(.10,.66,.30,.15),"ch03-reno":(.53,.13,.40,.34),
                "ch03-archive-code":(.08,.49,.32,.14),"ch03-request":(.43,.80,.25,.13)}),
              ("ch03-desk","desk",["ch03-back-promenade"],
               {"ch03-proof":(.15,.31,.65,.36),"ch03-draft":(.12,.70,.34,.19)})]},
)
