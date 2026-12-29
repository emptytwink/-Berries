"""Последние минуты. Хронология вечера 18 сентября 1932 года."""
from ...chapter_contract import ChapterModule
from ...game_content import Chapter, Hotspot, Scene, StoryWait
from .puzzles import HANDLERS, PUZZLES
from ..full_game_upgrade import upgrade_full_game

BASE = "/chapters/ch07/"


def obj(id, label, rect, kind="inspect", **kwargs):
    return Hotspot(id="ch07-"+id, label=label, rect=rect, kind=kind, **kwargs)


def travel(id, label, rect, destination, requires=()):
    return obj(id, label, rect, "travel", destination="ch07-"+destination, requires=list(requires))


def game(id, label, rect, requires=(), grants=()):
    return obj(id, label, rect, "puzzle", puzzle="ch07-"+id,
               requires=list(requires), grants=list(grants),
               locked_hint="" if id in {"alibi","note"} else "Сначала собери сведения в предыдущих сценах.")


def scene(id, title, art, objects, requires=()):
    return Scene(id="ch07-"+id, title=title, image=BASE+art+".webp",
                 objects=objects, requires=list(requires))


SCENES = [
    scene("hall","Холл виллы","hall",[
        obj("brief","Поручение инспектора",(.09,.47,.16,.19),
            message="Инспектор просит восстановить вечер 18 сентября 1932 года. Проверь журнал, показания и следы встречи у галереи. Выводы передай ему лично.",
            grants=["n:ch07-brief"]),
        travel("to-entrance","К входу и посту смотрителя",(.35,.15,.23,.38),"entrance",["f:ch07-brief"]),
        travel("to-corridor","В коридор",(.75,.23,.18,.38),"corridor",["p:ch07-journal"]),
    ]),
    scene("entrance","Вход и пост смотрителя","entrance",[
        game("journal","Журнал подготовки",(.11,.58,.24,.14)),
        obj("arrival","Запись о прибытии",(.03,.77,.24,.13),
            message="В записи у входа отмечено прибытие героини около 22:00. Смотритель видел её у поста.",
            requires=["p:ch07-journal"], grants=["n:ch07-arrival"]),
        travel("entrance-hall","Вернуться в холл",(.67,.14,.23,.42),"hall"),
    ], ["f:ch07-brief"]),
    scene("corridor","Коридор","corridor",[
        obj("clara","Показание Клары",(.40,.46,.18,.22),
            message="Клара стояла в коридоре за поворотом. Около 22:05 она услышала спор и шум падения. Столкновения она не видела.",
            grants=["n:ch07-clara"]),
        game("plan","План виллы",(.04,.67,.20,.17),["f:ch07-clara"]),
        travel("corridor-gallery","В галерею",(.79,.24,.18,.42),"gallery",["f:ch07-clara"]),
        travel("corridor-hall","В холл",(.28,.11,.13,.28),"hall"),
    ], ["p:ch07-journal"]),
    scene("gallery","Галерея","gallery",[
        obj("morel","Показание Мореля",(.08,.54,.19,.16),
            message="Морель вспоминает, что видел Делорма возле галереи около 21:50. Вызов инспектора он записал примерно на 22:10.",
            grants=["n:ch07-morel"]),
        obj("alibi-statement","Заявление Делорма",(.35,.64,.27,.12),
            message="Делорм утверждает, что непрерывно находился у входа с 21:40 до 22:15. Сверь заявление с наблюдениями.",
            requires=["f:ch07-morel"],grants=["n:ch07-statement"]),
        obj("porter-log","Запись швейцара",(.25,.29,.26,.12),
            message="В журнале швейцара Делорм отмечен у входа в 21:38 и 21:56, в галерее в 21:47. До галереи четыре минуты пути. Запись прямо противоречит непрерывному пребыванию у входа.",
            requires=["f:ch07-alibi-statement"],grants=["n:ch07-porter-log"]),
        game("alibi","Проверить алиби",(.65,.39,.18,.12),["f:ch07-alibi-statement","f:ch07-porter-log","f:ch07-clara","f:ch07-arrival"],
             ["n:ch07-conflict"]),
        travel("gallery-niche","К нише возле галереи",(.80,.48,.16,.24),"niche",["p:ch07-alibi"]),
        travel("gallery-corridor","В коридор",(.01,.17,.13,.36),"corridor"),
    ], ["f:ch07-clara"]),
    scene("niche","Ниша возле галереи","niche",[
        obj("paper","Обрывки бумаги",(.59,.68,.18,.12),"pick",
            message="В нише лежат шесть обрывков. Бумага пахнет пылью и воском.",
            grants=["i:ch07-paper"]),
        game("note","Собрать записку",(.59,.68,.18,.12),["i:ch07-paper"],["n:ch07-note"]),
        travel("niche-gallery","В галерею",(.02,.20,.22,.46),"gallery"),
        travel("niche-inspector","В комнату инспектора",(.78,.08,.20,.22),"inspector",["p:ch07-note"]),
    ], ["p:ch07-alibi"]),
    scene("inspector","Комната инспектора","inspector",[
        game("timeline","Хронология последних минут",(.35,.61,.22,.15),
             ["p:ch07-journal","f:ch07-arrival","f:ch07-morel","f:ch07-clara"]),
        game("classify","Кто что знает",(.58,.62,.20,.15),["f:ch07-morel","f:ch07-clara"]),
        game("transfer","Передача хронологии",(.76,.67,.20,.15),
             ["p:ch07-timeline","p:ch07-alibi","p:ch07-note"],["n:ch07-transfer"]),
        travel("inspector-niche","Вернуться к галерее",(.02,.20,.20,.40),"niche"),
    ], ["p:ch07-note"]),
]


def guide(id, scene, target, goal, hints, done, requires=(), optional=False):
    return dict(id=id, scene="ch07-"+scene, target="ch07-"+target, goal=goal,
                hints=hints, done=[done], requires=list(requires), optional=optional)


GUIDES = [
    guide("brief","hall","brief","Прочитай поручение инспектора.",
          ["Осмотри холл.","Поручение оставлено у столика.","Коснись столика слева."],"f:ch07-brief"),
    guide("journal","entrance","journal","Восстанови записи журнала.",
          ["Пост смотрителя у входа.","Журнал лежит на столе.","Выбери записи за нужный период."],"p:ch07-journal",["f:ch07-brief"]),
    guide("arrival","entrance","arrival","Изучи запись о прибытии.",
          ["Проверь записи у входа.","Посмотри на край стола.","Коснись записи о прибытии."],"f:ch07-arrival",["p:ch07-journal"]),
    guide("clara","corridor","clara","Прочитай показание Клары.",
          ["Зайди в коридор.","Клара стояла за поворотом.","Открой показание в центре сцены."],"f:ch07-clara",["f:ch07-arrival"]),
    guide("morel","gallery","morel","Узнай, что видел Морель.",
          ["Морель был возле галереи.","Проверь записи слева.","Открой показание Мореля."],"f:ch07-morel",["f:ch07-clara"]),
    guide("statement","gallery","alibi-statement","Изучи заявление Делорма.",
          ["Заявление лежит под картиной.","Сверь его с показанием Мореля.","Открой заявление в центре."],"f:ch07-alibi-statement",["f:ch07-morel"]),
    guide("porter-log","gallery","porter-log","Сверь журнал швейцара.",
          ["В журнале есть отметки о проходе.","Проверь время 21:47.","Открой запись швейцара слева."],"f:ch07-porter-log",["f:ch07-alibi-statement"]),
    guide("alibi","gallery","alibi","Найди противоречие в алиби.",
          ["Сопоставь место и время.","Журнал отмечает Делорма в галерее в 21:47, Морель видел его рядом около 21:50.","Отдели противоречие от доказательства столкновения."],"p:ch07-alibi",["f:ch07-porter-log"]),
    guide("paper","niche","paper","Найди обрывки в нише.",
          ["Бумага лежит на выступе.","Посмотри справа внизу.","Коснись бумаги рядом с вазой."],"i:ch07-paper",["p:ch07-alibi"]),
    guide("note","niche","note","Собери записку Верне.",
          ["Начни с обращения.","Совмести края шести частей.","Прочитай место встречи и название картины."],"p:ch07-note",["i:ch07-paper"]),
    guide("timeline","inspector","timeline","Собери хронологию.",
          ["События относятся к одному вечеру.","Сверь записи с показаниями.","Укажи источник каждого события."],"p:ch07-timeline",["p:ch07-note"]),
    guide("transfer","inspector","transfer","Передай материалы инспектору.",
          ["Проверь вывод для каждого события.","Клара слышала шум и не видела столкновения.","Подготовь хронологию с источниками."],"p:ch07-transfer",["p:ch07-timeline","p:ch07-alibi","p:ch07-note"]),
    guide("copies","inspector","transfer","Дождись заверенных копий.",
          ["Инспектор готовит копии.","Подготовка займёт сутки.","Пока можно выполнить дополнительные задания."],"w:ch07-copies",["p:ch07-transfer"]),
    guide("plan","corridor","plan","Проверь положение Клары.",
          ["Клара стояла за поворотом.","Стена закрывает прямой обзор.","Проверь путь звука."],"p:ch07-plan",["f:ch07-clara"],optional=True),
    guide("classify","inspector","classify","Классифицируй свидетельства.",
          ["Определи, кто говорит.","Различай звук и увиденное.","Отметь пересказ и предположения."],"p:ch07-classify",["f:ch07-morel","f:ch07-clara"],optional=True),
]

VISUALS = {
    "ch07-corridor": {"source_image":BASE+"corridor.webp","portrait":BASE+"corridor-portrait.webp",
        "portrait_rects":{"ch07-clara":(.28,.35,.40,.17),"ch07-plan":(.09,.68,.36,.15),
            "ch07-corridor-gallery":(.73,.19,.24,.39),"ch07-corridor-hall":(.35,.08,.23,.20)}},
    "ch07-gallery": {"source_image":BASE+"gallery.webp","portrait":BASE+"gallery-portrait.webp",
        "portrait_rects":{"ch07-morel":(.04,.54,.28,.13),"ch07-alibi-statement":(.29,.64,.39,.10),
            "ch07-porter-log":(.30,.34,.34,.14),
            "ch07-alibi":(.29,.64,.39,.10),"ch07-gallery-niche":(.75,.37,.24,.27),
            "ch07-gallery-corridor":(.02,.15,.20,.32)}},
}

CHAPTER = ChapterModule(slug="ch07", number=7, previous="ch06", locations="Вилла Верне",
    upgrade_saved=upgrade_full_game,
    puzzle_handlers=HANDLERS, visuals=VISUALS, visited_navigation=False,
    hide_completed=frozenset({"ch07-paper","ch07-alibi-statement"}),
    transition_requires=("w:ch07-copies",),
    waiting_guides={"copies":("ch07-copies","Инспектор готовит заверенные копии материалов.")},
    depart_message="Материалы готовы к сбору доказательств.",
    chapter=Chapter(id="ch07", story="Убийство на Ривьере", title="Последние минуты",
        description="Восстанови события вечера 18 сентября и передай инспектору проверенную хронологию.",
        published=False, exploration_version=1, wait_seconds=86400, rewards=[20,10,10],
        scenes=SCENES, puzzles=PUZZLES, guides=GUIDES,
        items={"ch07-paper":{"name":"Обрывки записки","description":"Шесть частей бумаги из ниши возле галереи."}},
        notes={
            "ch07-brief":"Инспектор поручил восстановить вечер 18 сентября 1932 года.",
            "ch07-arrival":"Прибытие героини отмечено около 22:00 у входа.",
            "ch07-clara":"Клара стояла за поворотом коридора. Около 22:05 услышала спор и шум падения. Столкновения не видела.",
            "ch07-morel":"Морель видел Делорма возле галереи около 21:50. Около 22:10 вызвал инспектора.",
            "ch07-statement":"Делорм утверждает, что непрерывно был у входа с 21:40 до 22:15.",
            "ch07-porter-log":"Журнал швейцара отмечает Делорма в галерее в 21:47, у входа в 21:38 и 21:56.",
            "ch07-conflict":"Журнал швейцара отмечает Делорма в галерее в 21:47. Независимое наблюдение Мореля около 21:50 помещает его возле галереи. Непрерывное пребывание у входа опровергнуто, столкновение не доказано.",
            "ch07-note":"«Делорму. Встретимся в нише у галереи перед картиной „Вечерняя бухта“. Артур Верне». Записка подтверждает намерение встретиться.",
            "ch07-transfer":"Инспектор принял хронологию и попросил подготовить оригиналы и заверенные копии. Подготовка займёт 24 часа."},
        waits=[StoryWait(id="ch07-copies", title="Подготовка заверенных копий", starts=["p:ch07-transfer"], seconds=86400)],
        finish=["p:ch07-transfer"],
        star_requirements=[["p:ch07-timeline","p:ch07-alibi"],["p:ch07-plan"],["p:ch07-classify"]],
        tasks=[
            dict(id="ch07-main",title="Передать хронологию инспектору",scene="ch07-inspector",done=["p:ch07-transfer"]),
            dict(id="ch07-plan-task",title="Установить положение Клары",scene="ch07-corridor",requires=["f:ch07-clara"],
                 done=["p:ch07-plan"],optional=True,reward_star=1),
            dict(id="ch07-classify-task",title="Классифицировать источники",scene="ch07-inspector",
                 requires=["f:ch07-morel","f:ch07-clara"],done=["p:ch07-classify"],optional=True,reward_star=2),
        ]))
