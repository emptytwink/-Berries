"""Содержание и серверные проверки главы «Запись в архиве»."""
import json
from pydantic import BaseModel, Field
from ...chapter_contract import ChapterModule, PuzzleHandler
from ...game_content import Chapter, Scene, Hotspot, Puzzle
from ..full_game_upgrade import upgrade_full_game

BASE = "/chapters/ch04/"

# Каждая строка доступна для чтения. Выбор существенных строк проверяет сервер.
DOCUMENTS = [
    dict(id="inventory", title="Опись", date="1928", type="inventory", columns=[
        dict(id="Номер", text="42"), dict(id="Название", text="Вечерняя бухта"),
        dict(id="Владелец", text="Семья Леклер")], lines=[
        dict(id="i-owner", text="№ 42 · «Вечерняя бухта», Л. Моро · метка Л-28-14 · собственник — семья Леклер"),
        dict(id="i-room", text="Место хранения на момент описи — зал II")]),
    dict(id="exhibition", title="Запись выставки", date="1930", type="card", lines=[
        dict(id="e-transfer", text="«Вечерняя бухта» · передана на временную выставку. Возврат после закрытия."),
        dict(id="e-place", text="Муниципальная галерея · дело МА-1930-17")]),
    dict(id="receipt", title="Квитанция", date="12 мая 1931", type="receipt", lines=[
        dict(id="r-sale", text="Квитанция о продаже: семья Леклер продала «Вечернюю бухту» Верне."),
        dict(id="r-sign", text="Подпись на квитанции приписана семье Леклер.")]),
    dict(id="letter", title="Письмо семьи", date="1931", type="letter", lines=[
        dict(id="l-denial", text="Мы не давали согласия на продажу и не подписывали квитанцию."),
        dict(id="l-greeting", text="Благодарим за внимание к нашему обращению.")]),
]
LINKS = [
    dict(id="receipt-letter", text="Квитанция ↔ письмо семьи"),
    dict(id="inventory-exhibition", text="Опись ↔ запись выставки"),
    dict(id="inventory-receipt", text="Опись ↔ квитанция"),
    dict(id="exhibition-letter", text="Запись выставки ↔ письмо семьи"),
]
CONCLUSIONS = [
    dict(id="check", text="История перехода собственности требует дополнительной проверки"),
    dict(id="sale", text="Выставка автоматически означает продажу"),
    dict(id="guilt", text="Подпись автоматически доказывает вину"),
    dict(id="owner", text="Опись 1928 года доказывает владение Верне в 1931 году"),
]
FRAGMENTS = [
    dict(id="m", text="М"), dict(id="a", text="А"), dict(id="1930", text="1930"),
    dict(id="17", text="17"), dict(id="b", text="В"), dict(id="1929", text="1929"),
    dict(id="71", text="71"),
]
CARDS = [
    dict(id="bay", title="Вечерняя бухта", artist="Л. Моро", year="1930", file="МА-1930-17"),
    dict(id="morning", title="Утро в порту", artist="А. Валье", year="1930", file="МА-1930-71"),
    dict(id="rocks", title="Скалы", artist="А. Дюран", year="1929", file="МВ-1929-17"),
]

class Entry(BaseModel):
    id: str
    text: str

class Document(BaseModel):
    id: str
    title: str
    date: str
    type: str
    lines: list[Entry]
    columns: list[Entry] = Field(default_factory=list)

class CatalogueCard(BaseModel):
    id: str
    title: str
    artist: str
    year: str
    file: str

class PublicArchive(BaseModel):
    mode: str
    documents: list[Document] = Field(default_factory=list)
    links: list[Entry] = Field(default_factory=list)
    conclusions: list[Entry] = Field(default_factory=list)
    fragments: list[Entry] = Field(default_factory=list)
    cards: list[CatalogueCard] = Field(default_factory=list)
    reference: str = ""

def project(p: Puzzle) -> PublicArchive:
    return PublicArchive.model_validate(p.config["public"])

def validate(p: Puzzle) -> None:
    data = project(p)
    if data.mode not in {"chronology", "evidence", "index", "exhibit"}:
        raise ValueError("Неизвестный режим архива")
    if not isinstance(p.answer, list) or not p.hints:
        raise ValueError("Нужны ответ и подсказки")

def check(p: Puzzle, answer: str | list[str] | None) -> bool:
    if not isinstance(answer, list) or not all(isinstance(v, str) for v in answer):
        return False
    if p.config["public"]["mode"] == "evidence":
        # Порядок выбора строк и связей не влияет на результат.
        return len(answer) == len(p.answer) and set(answer) == set(p.answer)
    return answer == p.answer

def feedback(p: Puzzle, answer: str | list[str] | None) -> str:
    if p.config["public"]["mode"] != "evidence" or not isinstance(answer, list):
        return p.error_message
    data = project(p)
    groups = [({line.id for doc in data.documents for line in doc.lines},
               "Проверь выбранные строки документов."),
              ({link.id for link in data.links}, "Проверь связи между источниками."),
              ({item.id for item in data.conclusions}, "Сверь вывод с содержанием документов.")]
    if len(answer) != len(p.answer) or not all(isinstance(item, str) for item in answer):
        return p.error_message
    actual, expected = set(answer), set(p.answer)
    if actual - set().union(*(ids for ids, _ in groups)):
        return p.error_message
    for ids, message in groups:
        if actual & ids != expected & ids:
            return message
    return p.error_message

HANDLERS = {"ch04-archive": PuzzleHandler(PublicArchive, project, validate, check, feedback=feedback)}

def puzzle(id, title, prompt, mode, answer, public, hints, error):
    return Puzzle(id=id, kind="ch04-archive", title=title, prompt=prompt,
                  answer=answer, hints=hints, error_message=error,
                  config={"public": {"mode": mode, **public}})

PUZZLES = [
    puzzle("ch04-chronology", "Хронология документов", "Изучи даты и расположи три записи от ранней к поздней.",
           "chronology", ["inventory", "exhibition", "receipt"],
           {"documents": [DOCUMENTS[2], DOCUMENTS[0], DOCUMENTS[3], DOCUMENTS[1]]},
           ["Письмо поможет проверить продажу позднее.", "Сравни годы описи и выставки.",
            "Опись датирована 1928 годом, выставка 1930, квитанция 1931."],
           "Сравни годы описи, выставки и квитанции. Проверь соседние даты."),
    puzzle("ch04-evidence", "Пропавшая передача", "Отметь существенные строки, свяжи источники и сформулируй вывод.",
           "evidence", ["i-owner", "e-transfer", "r-sale", "l-denial", "receipt-letter", "inventory-exhibition", "check"],
           {"documents": DOCUMENTS, "links": LINKS, "conclusions": CONCLUSIONS},
           ["Сравни заявленную продажу с письмом семьи.",
            "Выставочная запись описывает временную передачу. Сверь её с описью.",
            "Выбери строки о владельце, временной передаче, продаже и отказе от согласия. Свяжи опись с выставкой, квитанцию с письмом."],
           "Проверь выбранные строки и связи. Временная передача не устанавливает продажу, а письмо оспаривает квитанцию."),
    puzzle("ch04-index", "Каталожный ящик", "Собери архивный номер по карточке выставки.",
           "index", ["m", "a", "1930", "17"], {"fragments": [FRAGMENTS[i] for i in (6, 1, 5, 0, 3, 4, 2)],
           "reference": "Фонд МА · выставочные записи · 1930 · единица хранения 17"},
           ["Сначала идут две буквы фонда.", "Затем год выставки.", "Последняя часть — номер единицы хранения."],
           "Сверь буквы фонда, год и номер с карточкой."),
    puzzle("ch04-exhibit", "Карточка выставки", "Свяжи карточку картины с выставочной записью. Укажи два совпадающих признака.",
           "exhibit", ["bay", "title", "file"], {"cards": CARDS,
           "reference": "Запись выставки: «Вечерняя бухта», 1930, дело МА-1930-17.",
           "links": [dict(id="title", text="Название"), dict(id="year", text="Год"), dict(id="file", text="Номер дела")]},
           ["Сравни название и номер дела.", "Один год встречается у нескольких картин.",
            "Нужны одновременно «Вечерняя бухта» и дело МА-1930-17."],
           "Проверь название и номер дела. Совпадения года недостаточно."),
]

def h(id, label, rect, kind="inspect", **kw):
    return Hotspot(id=id, label=label, rect=rect, kind=kind, **kw)

def travel(id, label, rect, dest, requires=()):
    return h(id, label, rect, "travel", destination=dest, requires=list(requires))

def s(id, title, image, objects, requires=()):
    return Scene(id=id, title=title, image=BASE+image+".webp", objects=objects, requires=list(requires))

SCENES = [
    s("ch04-entrance", "Вход в архив", "entrance", [
        h("ch04-case", "Номер дела Рено", (.12,.70,.25,.16), message="В записи Рено указан номер дела МА-1930-17."),
        travel("ch04-enter", "Войти в архив", (.45,.18,.28,.48), "ch04-desk", ["f:ch04-case"])]),
    s("ch04-desk", "Стойка Руссо", "desk", [
        h("ch04-russo", "Архивистка Руссо", (.39,.13,.23,.39), "talk", choices=[
            dict(id="show", text="Показать номер дела Рено", reply="Руссо сверяет номер. «Я принесу опись и связанные с ней документы. Проходите в читальный зал».", grants=["n:ch04-request"])]),
        travel("ch04-desk-room", "В читальный зал", (.76,.20,.19,.38), "ch04-room", ["f:ch04-russo"]),
        travel("ch04-desk-back", "К входу", (.02,.14,.12,.25), "ch04-entrance")], ["f:ch04-case"]),
    s("ch04-room", "Читальный зал", "room", [
        travel("ch04-room-table", "Стол с документами", (.28,.55,.42,.29), "ch04-table"),
        travel("ch04-room-desk", "К стойке Руссо", (.78,.16,.17,.27), "ch04-desk"),
        travel("ch04-room-cabinets", "Каталожные шкафы", (.03,.12,.20,.40), "ch04-cabinets", ["f:ch04-copy"])], ["f:ch04-russo"]),
    s("ch04-table", "Стол с документами", "table", [
        h("ch04-read", "Разобрать документы", (.20,.30,.57,.45), "puzzle", puzzle="ch04-chronology",
          grants=["n:ch04-dates"], message="Даты расположены по порядку."),
        h("ch04-compare", "Сравнить документы", (.65,.64,.20,.22), "puzzle", puzzle="ch04-evidence",
          requires=["p:ch04-chronology"], grants=["n:ch04-check"], locked_hint="Сначала восстанови хронологию."),
        h("ch04-discuss", "Обсудить вывод с Руссо", (.05,.12,.14,.20), "talk", requires=["p:ch04-evidence"],
          choices=[dict(id="discuss", text="Что означает расхождение?", reply="«Временная выставка сама по себе не меняет собственника. Для проверки перехода нужны портовые документы. Пока вывод остаётся предварительным».", grants=["n:ch04-port"])]),
        h("ch04-copy", "Заказать копию описи", (.78,.13,.17,.17), requires=["f:ch04-discuss"],
          message="Копия описи заказана. Руссо подготовит её в течение суток.", grants=["n:ch04-copy"]),
        travel("ch04-table-room", "Вернуться в читальный зал", (.01,.80,.16,.18), "ch04-room")], ["f:ch04-russo"]),
    s("ch04-cabinets", "Каталожные шкафы", "cabinets-closed", [
        h("ch04-drawer", "Восстановить указатель", (.20,.22,.52,.45), "puzzle", puzzle="ch04-index", grants=["n:ch04-index"]),
        h("ch04-card", "Карточка выставки", (.48,.60,.25,.20), "puzzle", puzzle="ch04-exhibit",
          requires=["p:ch04-index"], grants=["n:ch04-card"], locked_hint="Сначала восстанови указатель."),
        travel("ch04-cabinets-room", "В читальный зал", (.01,.74,.15,.22), "ch04-room")], ["f:ch04-copy"]),
]

CHAPTER = ChapterModule(
    upgrade_saved=upgrade_full_game,
    slug="ch04", number=4, previous="ch03", locations="Муниципальный архив",
    visited_navigation=False, puzzle_handlers=HANDLERS, depart_message="Путь к портовым документам открыт",
    chapter=Chapter(
        id="ch04", story="Убийство на Ривьере", title="Запись в архиве",
        description="В муниципальном архиве предстоит сверить историю картины «Вечерняя бухта».",
        published=False, exploration_version=1, wait_seconds=86400, rewards=[20,10,10],
        items={}, notes={
            "ch04-request":"Руссо принесла документы по номеру дела Рено.",
            "ch04-dates":"Опись 1928 года предшествует временной выставке 1930 года и квитанции от 12 мая 1931 года.",
            "ch04-check":"Опись № 42 называет семью Леклер, выставка по делу МА-1930-17 была временной. Квитанция от 12 мая 1931 года заявляет продажу Верне, семья отрицает согласие и подпись. История перехода собственности требует дополнительной проверки.",
            "ch04-port":"Руссо советует проверить портовую документацию. Найденные записи пока не устанавливают обстоятельства передачи.",
            "ch04-copy":"Заказана копия описи. Подготовка займёт 24 часа.",
            "ch04-index":"Восстановлен архивный номер МА-1930-17.",
            "ch04-card":"Карточка «Вечерняя бухта», Л. Моро, 1930, МА-1930-17 соответствует записи выставки.",
        }, scenes=SCENES, puzzles=PUZZLES, finish=["f:ch04-copy"],
        star_requirements=[["p:ch04-evidence","f:ch04-copy"],["p:ch04-index"],["p:ch04-exhibit"]],
        tasks=[
            dict(id="ch04-main",title="Проверить историю картины",scene="ch04-table",
                 done=["f:ch04-copy"], reward_star=0),
            dict(id="ch04-index-task",title="Восстановить указатель",scene="ch04-cabinets",
                 requires=["f:ch04-copy"],done=["p:ch04-index"],optional=True,reward_star=1),
            dict(id="ch04-card-task",title="Найти карточку выставки",scene="ch04-cabinets",
                 requires=["p:ch04-index"],done=["p:ch04-exhibit"],optional=True,reward_star=2),
        ],
    ),
)


from . import visuals  # Register scene compositions after chapter construction.


from . import guides




