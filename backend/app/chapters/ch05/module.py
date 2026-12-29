"""Посылка из порта. Постоянные идентификаторы главы 05."""
from ...chapter_contract import ChapterModule
from ...game_content import Chapter, Scene, Hotspot, Puzzle, StoryWait, Task, GuideStep, Choice
from .puzzles import HANDLERS
from ..full_game_upgrade import upgrade_full_game

ASSETS = "/chapters/ch05/"


def doc(id, number, date, title, author, section, receipt, recipient="", signature=""):
    return dict(id=id, number=str(number), date=date, title=title, author=author, section=section,
                receipt=receipt, recipient=recipient, signature=signature)


# Дата в описи относится к приёму груза, дата квитанции к выдаче документов.
RECORDS = [
    doc("r38", 38, "8 мая 1931", "Белый парус", "Л. Моро", "А2", "К-38", "Поль Морен", "P. Morin"),
    doc("r41", 41, "12 мая 1931", "Скалы", "Ж. Лебрен", "Б1", "К-41", "Жюль Моро", "J. Moreau"),
    doc("r46", 46, "11 мая 1931", "Тихий рейд", "А. Валье", "В2", "К-46", "Луи Рено", "L. Renaud"),
    doc("r47", 47, "12 мая 1931", "Вечерняя бухта", "Л. Моро", "Б3", "К-47", "Анри Делорм", "Henri Delorme"),
    doc("r52", 52, "14 мая 1931", "Утро у причала", "П. Арно", "А1", "К-52", "Мари Валье", "M. Vallier"),
    doc("r71", 71, "13 мая 1931", "Бухта на закате", "Л. Моро", "Б2", "К-71", "Жан Форе", "J. Faure"),
    doc("r74", 74, "12 мая 1931", "Утро в порту", "А. Валье", "В1", "К-74", "Луи Валье", "L. Vallier"),
    doc("r81", 81, "16 мая 1931", "Морской ветер", "Л. Моро", "В3", "К-81", "Пьер Моро", "P. Moreau"),
]
COPY = doc("copy", 47, "12 мая 1931", "Вечерняя бухта", "Л. Моро", "Б3", "К-47")
OTHER = doc("r74", 74, "12 мая 1931", "Утро в порту", "А. Валье", "В1", "К-74")
RECEIPTS = [
    doc("k41", 41, "12 мая 1931", "Скалы", "Ж. Лебрен", "Б1", "К-41", "Жюль Моро", "J. Moreau"),
    doc("k47", 47, "12 мая 1931", "Вечерняя бухта", "Л. Моро", "Б3", "К-47", "Анри Делорм", "Henri Delorme"),
    doc("k74", 74, "13 мая 1931", "Утро в порту", "А. Валье", "В1", "К-74", "Луи Валье", "L. Vallier"),
]
CONCLUSIONS = ["Делорм связан с оформлением документов отправления 47. Нужна дальнейшая проверка.",
               "Подпись доказывает вину Делорма.", "Делорм обязательно владел картиной."]


def piece(id, axis, length, x, y):
    return dict(id=id, axis=axis, length=length, x=x, y=y)


LEVELS = [
    dict(size=6, target="47", pieces=[
        piece("47","h",2,0,2),
        piece("01","v",3,4,0),
        piece("02","v",2,3,1),
        piece("03","v",2,2,4),
        piece("04","v",3,5,2),
        piece("05","h",3,2,3),
        piece("06","v",2,0,0),
        piece("07","v",2,2,1)]),
    dict(size=6, target="47", pieces=[
        piece("47","h",2,0,2),
        piece("01","v",3,3,1),
        piece("02","v",2,0,4),
        piece("03","v",2,2,2),
        piece("04","v",2,4,2),
        piece("05","h",3,3,4),
        piece("06","h",2,1,5),
        piece("07","v",2,5,2),
        piece("08","v",2,5,0)]),
    dict(size=6, target="47", pieces=[
        piece("47","h",2,0,2),
        piece("01","h",2,0,3),
        piece("02","v",2,3,1),
        piece("03","h",3,3,5),
        piece("04","v",3,5,2),
        piece("05","v",2,1,0),
        piece("06","h",3,2,4),
        piece("07","v",3,2,1)]),
]


DOCUMENT_HINTS = {
    "ledger": ["Сначала сравни номер описи с журналом.", "У соседних записей бывают одинаковые даты. Проверь название.", "Запись 47 от 12 мая 1931 года называется «Вечерняя бухта»."],
    "issue": ["Найди запись нужного отправления.", "Сверь номер квитанции и дату, затем имя получателя.", "Запись 47, квитанция К-47, 12 мая 1931 года. Получатель Анри Делорм."],
    "signature": ["Сопоставь номера отправления и квитанции.", "Сравни наклон, петлю и линию под каждой подписью.", "Запись 47 и К-47 подписаны Анри Делормом. Подписи совпадают по трём признакам. Вина не установлена."],
    "similar": ["Сравни номер бирки с копией описи.", "Проверь также название, художника, секцию и квитанцию.", "Бирка 74 относится к «Утру в порту», А. Валье, В1, К-74."],
}

def doc_puzzle(id, mode, title, prompt, reference, records, answer, receipts=(), conclusions=()):
    return Puzzle(id=id, kind="ch05-documents", title=title, prompt=prompt, answer=answer,
                  hints=DOCUMENT_HINTS[mode],
                  error_message="Данные документов расходятся. Проверь номер, дату и название.",
                  config={"public": dict(mode=mode, reference=reference, records=records,
                                         receipts=list(receipts), conclusions=list(conclusions))})


PUZZLES = [
    doc_puzzle("ch05-find", "ledger", "Найти отправление",
               "Найди запись по копии описи. Проверь номер, дату и название.", COPY, RECORDS,
               ["r47", "number", "date", "title"]),
    doc_puzzle("ch05-issue", "issue", "Журнал выдачи",
               "Найди выдачу документов к отправлению 47 и проверь получателя и квитанцию.",
               COPY, [RECORDS[i] for i in (1, 3, 5, 6)], ["r47", "number", "date", "receipt", "Анри Делорм"]),
    doc_puzzle("ch05-sign", "signature", "Сверка подписи",
               "Сопоставь запись выдачи и квитанцию. Сравни наклон, петлю и подчёркивание подписей, затем выбери вывод.",
               COPY, [RECORDS[i] for i in (1, 3, 6)], ["r47", "k47", "same", "same", "same", "0"], RECEIPTS, CONCLUSIONS),
    doc_puzzle("ch05-other", "similar", "Похожее отправление",
               "Сравни бирку 74 с описью картины. Отметь различающиеся признаки.",
               COPY, [RECORDS[1], OTHER, RECORDS[2]], ["r74", "number", "title", "author", "section", "receipt"]),
    Puzzle(id="ch05-grid", kind="ch05-cargo-grid", title="Складская схема",
           prompt="Освободи проход, передвинув ящик 47 к правому краю. Пройди три участка склада.",
           answer=[], config={"public": {"levels": LEVELS}},
           hints=["Проверь, какие ящики перекрывают ряд отправления 47.",
                  "Освобождай путь по очереди. Отмена позволяет проверить другой порядок.",
                  "Для полного решения используй третий уровень подсказки на складской схеме."],
           error_message="Проверь положение ящиков и освободи проход к правому краю."),
]


def spot(id, label, rect, kind="inspect", **kw):
    return Hotspot(id="ch05-"+id, label=label, rect=rect, kind=kind, **kw)


def travel(id, label, rect, destination, requires=()):
    return spot(id, label, rect, "travel", destination="ch05-"+destination, requires=list(requires),
                locked_hint="Сначала закончи предыдущий шаг расследования.")


def scene(id, title, objects, requires=()):
    return Scene(id="ch05-"+id, title=title, image=ASSETS+id+".webp",
                 objects=objects, requires=list(requires))


SCENES = [
    scene("quay", "Портовая набережная", [
        spot("copy", "Копия портовой описи", (.18,.60,.23,.22), "pick", grants=["i:ch05-copy","n:ch05-copy"],
             message="Копия портовой описи связывает «Вечернюю бухту» из муниципальной описи № 42 с отправлением 47 от 12 мая 1931 года."),
        travel("to-gate", "Ко входу на склад", (.72,.27,.22,.38), "gate", ["i:ch05-copy"]),
    ]),
    scene("gate", "Вход на склад", [
        spot("clerk", "Кладовщик", (.34,.23,.25,.49), "talk",
             choices=[Choice(id="ask", text="Что помните о ящике с картиной?",
                reply="Я записывал ящики и получателей документов. Вопросы о владельцах решали в галерее.")],
             grants=["n:ch05-clerk"]),
        travel("into", "Войти на склад", (.70,.17,.23,.58), "warehouse", ["f:ch05-clerk"]),
        travel("back-quay", "На набережную", (.02,.32,.13,.35), "quay"),
    ], ["i:ch05-copy"]),
    scene("warehouse", "Склад с ящиками", [
        spot("cargo", "Восстановить складскую схему", (.20,.35,.37,.38), "puzzle",
             puzzle="ch05-grid", grants=["n:ch05-cargo"], requires=["f:ch05-clerk"], locked_hint="Поговори с кладовщиком."),
        spot("similar", "Проверить бирку 74", (.60,.56,.18,.22), "puzzle",
             puzzle="ch05-other", requires=["i:ch05-copy"],
             grants=["n:ch05-excluded"]),
        travel("desk", "К столу кладовщика", (.80,.18,.18,.38), "desk", ["f:ch05-clerk"]),
        travel("back-gate", "К входу", (.02,.15,.13,.30), "gate"),
    ], ["f:ch05-clerk"]),
    scene("desk", "Стол кладовщика", [
        spot("ledger", "Открыть складской журнал", (.22,.48,.42,.31), "puzzle",
             puzzle="ch05-find", requires=["i:ch05-copy"], grants=["n:ch05-ledger"]),
        spot("order", "Заказать копию журнала", (.67,.52,.22,.27), "talk",
             requires=["p:ch05-find"], locked_hint="Сначала найди запись 47 в журнале.",
             choices=[Choice(id="order", text="Заказать копию журнала выдачи",
                 reply="Копию привезут из хранилища через 24 часа.", grants=["n:ch05-order"])]),
        travel("back-warehouse", "На склад", (.02,.17,.13,.32), "warehouse"),
        travel("to-archive", "В архив портовых документов", (.84,.15,.14,.30), "archive", ["w:ch05-copy-ready"]),
    ], ["f:ch05-clerk"]),
    scene("archive", "Архив портовых документов", [
        spot("issue", "Изучить копию журнала выдачи", (.15,.45,.34,.29), "puzzle",
             puzzle="ch05-issue", requires=["w:ch05-copy-ready"], grants=["n:ch05-recipient"]),
        spot("signature", "Сверить журнал и квитанцию", (.53,.46,.37,.30), "puzzle",
             puzzle="ch05-sign", requires=["p:ch05-issue"], grants=["n:ch05-conclusion"]),
        spot("summary", "Записать итог расследования", (.35,.72,.28,.18), "inspect", requires=["p:ch05-sign"],
             locked_hint="Сначала сверь документы.", message="Вывод сохранён в блокноте."),
        travel("back-desk", "Вернуться к столу", (.02,.15,.14,.32), "desk"),
    ], ["w:ch05-copy-ready"]),
]

NOTES = {
    "ch05-copy": "Копия портовой описи связывает «Вечернюю бухту» из муниципальной описи № 42 с отправлением 47 от 12 мая 1931 года.",
    "ch05-clerk": "Кладовщик записывал ящики и получателей. Вопросы о владельцах решали в галерее.",
    "ch05-ledger": "Складской журнал, запись 47. «Вечерняя бухта», Л. Моро, секция Б3. Документы — журнал выдачи, квитанция К-47.",
    "ch05-order": "Заказана копия журнала выдачи. Кладовщик ожидает её из хранилища через 24 часа.",
    "ch05-recipient": "В журнале выдачи документов отправления 47 получателем указан Анри Делорм. Квитанция К-47 относится к выдаче документов.",
    "ch05-conclusion": "Имя Анри Делорма и дата 12 мая 1931 года совпадают в записи 47 и квитанции К-47 о выдаче портовых документов. Подписи совпадают по наклону, петле и подчёркиванию. Отдельная квитанция о продаже Верне из муниципального архива оспорена семьёй Леклер. Вина не установлена.",
    "ch05-cargo": "Проход к ящику 47 свободен. Его бирка соответствует записи 47 в складском журнале.",
    "ch05-excluded": "Отправление 74 — «Утро в порту», А. Валье, секция В1. Это другая картина и другое отправление.",
}

GUIDES = [
    ("quay","copy","Возьми копию описи.","f:ch05-copy",[]),
    ("gate","clerk","Поговори с кладовщиком.","f:ch05-clerk",["i:ch05-copy"]),
    ("desk","ledger","Найди отправление 47 в журнале.","p:ch05-find",["f:ch05-clerk"]),
    ("desk","order","Закажи копию журнала выдачи.","f:ch05-order",["p:ch05-find"]),
    ("archive","issue","Получи копию и найди получателя документов.","p:ch05-issue",["f:ch05-order"]),
    ("archive","signature","Сверь запись и квитанцию.","p:ch05-sign",["p:ch05-issue"]),
    ("archive","summary","Запиши вывод в блокнот.","f:ch05-summary",["p:ch05-sign"]),
]
LANDSCAPE_RECTS = {
    "ch05-quay": {"ch05-copy": (.04,.62,.18,.23)},
    "ch05-gate": {"ch05-clerk": (.455,.30,.13,.63)},
    "ch05-warehouse": {"ch05-cargo": (.62,.48,.19,.30), "ch05-similar": (.82,.61,.16,.22)},
    "ch05-desk": {"ch05-ledger": (.24,.59,.35,.24), "ch05-order": (.66,.52,.20,.25)},
    "ch05-archive": {"ch05-issue": (.48,.61,.22,.21), "ch05-signature": (.72,.65,.23,.22),
                     "ch05-summary": (.28,.72,.16,.18)},
}
PORTRAIT_RECTS = {
    "ch05-quay": {"ch05-copy": (.10,.69,.55,.23)},
    "ch05-gate": {"ch05-clerk": (.65,.25,.23,.48)},
    "ch05-warehouse": {"ch05-cargo": (.51,.55,.27,.25), "ch05-similar": (.76,.75,.22,.23)},
    "ch05-desk": {"ch05-ledger": (.18,.56,.58,.20), "ch05-order": (.66,.78,.28,.16)},
    "ch05-archive": {"ch05-issue": (.06,.68,.30,.19), "ch05-signature": (.38,.68,.30,.19),
                     "ch05-summary": (.70,.69,.27,.21)},
}
CHAPTER = ChapterModule(
    upgrade_saved=upgrade_full_game,
    slug="ch05", number=5, previous="ch04", locations="Порт, склад, архив", framed=True,
    puzzle_handlers=HANDLERS,
    chapter=Chapter(id="ch05", story="Убийство на Ривьере", title="Посылка из порта",
        description="Проверь историю доставки «Вечерней бухты» в порту Бельмора.",
        published=False, exploration_version=1, wait_seconds=0, rewards=[20,10,10],
        items={"ch05-copy":{"name":"Копия портовой описи","description":"Опись № 42 · отправление 47 · 12 мая 1931 · «Вечерняя бухта» · Л. Моро · Б3."}},
        notes=NOTES, scenes=SCENES, puzzles=PUZZLES,
        waits=[StoryWait(id="ch05-copy-ready", title="Доставка копии журнала", starts=["f:ch05-order"],
                         seconds=86400)],
        finish=["f:ch05-summary"],
        star_requirements=[["p:ch05-find","f:ch05-order","w:ch05-copy-ready","p:ch05-issue","p:ch05-sign"],
                           ["p:ch05-grid"],["p:ch05-other"]],
        tasks=[
            Task(id="ch05-main", title="Проверить доставку картины", scene="ch05-archive", done=["f:ch05-summary"], reward_star=0),
            Task(id="ch05-grid-task", title="Освободить проход к ящику 47", scene="ch05-warehouse",
                 done=["p:ch05-grid"], optional=True, reward_star=1),
            Task(id="ch05-other-task", title="Исключить похожее отправление", scene="ch05-warehouse",
                 done=["p:ch05-other"], optional=True, reward_star=2)],
        guides=[GuideStep(id=f"ch05-guide-{i}", scene="ch05-"+s, target="ch05-"+o, goal=g,
                          done=[d], requires=r,
                          hints=["Следуй по маршруту расследования.","Осмотри отмеченный объект.",
                                 "Открой отмеченный объект или выход."])
                for i,(s,o,g,d,r) in enumerate(GUIDES)]),
    visuals={s.id: {"portrait": ASSETS+s.id.removeprefix("ch05-")+"-portrait.webp",
                    "portrait_rects": PORTRAIT_RECTS.get(s.id, {}),
                    "landscape_rects": LANDSCAPE_RECTS.get(s.id, {}),
                    "landscape_hud": {o.id for o in s.objects if o.kind=="travel"},
                    "portrait_hud": {o.id for o in s.objects if o.kind=="travel"}}
             for s in SCENES},
    travel_goals={
        "ch05-quay": "Вернись на набережную.",
        "ch05-gate": "Подойди ко входу на склад.",
        "ch05-warehouse": "Перейди на склад.",
        "ch05-desk": "Подойди к столу кладовщика.",
        "ch05-archive": "Получи копию журнала в архиве.",
    },
    waiting_guides={"ch05-guide-4":("ch05-copy-ready",
                                      "Копию везут из хранилища. Пока можно осмотреть склад.")},
)






