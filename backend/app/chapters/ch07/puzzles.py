"""Публичные материалы и серверная проверка расследования."""
from pydantic import BaseModel, Field
from ...chapter_contract import PuzzleHandler


class Record(BaseModel):
    id: str
    text: str
    source: str = ""
    time: str = ""
    place: str = ""
    precision: str = ""
    detail: str = ""


class Option(BaseModel):
    id: str
    text: str


class FieldSet(BaseModel):
    id: str
    label: str
    options: list[Option]


class InvestigationData(BaseModel):
    mode: str
    rows: list[Record] = Field(default_factory=list)
    sources: list[Option] = Field(default_factory=list)
    fields: list[FieldSet] = Field(default_factory=list)


def project(puzzle):
    return InvestigationData.model_validate(puzzle.config["public"])


def validate(puzzle):
    data = project(puzzle)
    if data.mode not in {"journal", "timeline", "alibi", "plan", "note", "classify", "transfer"}:
        raise ValueError("Неизвестная проверка")
    if not puzzle.hints or not isinstance(puzzle.answer, list) or not puzzle.answer:
        raise ValueError("Нужны решение и подсказки")
    if len({r.id for r in data.rows}) != len(data.rows):
        raise ValueError("Повтор записи")
    if len({f.id for f in data.fields}) != len(data.fields):
        raise ValueError("Повтор вопроса")
    answer=puzzle.answer
    rows={r.id for r in data.rows}
    sources={o.id for o in data.sources}
    fields={f.id for f in data.fields}
    if len(sources)!=len(data.sources) or any(len({o.id for o in f.options})!=len(f.options) for f in data.fields):
        raise ValueError("Повтор источника или варианта")
    if data.mode=="journal" and (len(answer)!=5 or len(set(answer))!=5 or not set(answer)<=rows):
        raise ValueError("Неверный порядок журнала")
    if data.mode=="timeline" and (len(answer)!=10 or len(set(answer[:5]))!=5 or
                                   not set(answer[:5])<=rows or not set(answer[5:])<=sources):
        raise ValueError("Неверная хронология")
    if data.mode=="alibi" and (len(answer)!=3 or answer[0] not in rows or
                               any(a not in {o.id for o in f.options} for a,f in zip(answer[1:],data.fields)) or len(data.fields)!=2):
        raise ValueError("Неверная проверка алиби")
    if data.mode=="plan" and answer!=["bend","gallery","heard","blocked"]:
        raise ValueError("Неверное решение плана")
    if data.mode=="note" and (len(answer)!=6 or set(answer)!=rows or
                               {r.detail for r in data.rows}!=set("abcdef")):
        raise ValueError("Неверные фрагменты")
    if data.mode=="classify" and (len(answer)!=len(data.rows) or not set(answer)<=sources):
        raise ValueError("Неверная классификация")
    if data.mode=="transfer":
        count=len(data.rows)
        if len(answer)!=count*2 or len(fields)!=count or not set(answer[:count])<=sources or any(
            a not in {o.id for o in f.options} for a,f in zip(answer[count:],data.fields)):
            raise ValueError("Неверная передача материалов")


def check(puzzle, answer):
    return isinstance(answer, list) and all(isinstance(v, str) for v in answer) and answer == puzzle.answer


HANDLERS = {"ch07-investigation": PuzzleHandler(InvestigationData, project, validate, check)}


def record(id, text, source="", time="", place="", precision="", detail=""):
    return dict(id=id, text=text, source=source, time=time, place=place, precision=precision, detail=detail)


def option(id, text):
    return dict(id=id, text=text)


def field(id, label, options):
    return dict(id=id, label=label, options=[option(*o) for o in options])


def puzzle(id, title, prompt, mode, answer, hints, error, rows=(), sources=(), fields=()):
    from ...game_content import Puzzle
    return Puzzle(id="ch07-"+id, kind="ch07-investigation", title=title, prompt=prompt,
                  answer=answer, hints=hints, error_message=error,
                  config={"public": dict(mode=mode, rows=list(rows),
                    sources=[option(*s) for s in sources], fields=list(fields))})


JOURNAL = [
    record("j6", "Принесли запасные свечи в салон.", time="22:20"),
    record("j2", "Морель сообщил, что вызвал инспектора.", time="около 22:10"),
    record("j4", "Объявлена готовность зала показа.", time="21:40"),
    record("j8", "Утром принята партия цветов.", time="10:15"),
    record("j1", "Морель отметил Делорма возле галереи.", time="около 21:50"),
    record("j7", "Героиня прибыла на виллу.", time="около 22:00"),
    record("j5", "Клара сообщила о споре и шуме падения.", time="около 22:05"),
    record("j9", "Записан заказ на завтрашнюю доставку.", time="23:10"),
    record("j3", "Днём сменили скатерти в малой столовой.", time="16:30"),
]

EVENTS = [
    record("e6", "Клара услышала спор и шум падения.", time="около 22:05"),
    record("e3", "Объявлена готовность зала показа.", time="21:40"),
    record("e8", "Принесли запасные свечи.", source="Журнал поста · выдача свечей", time="22:20"),
    record("e1", "Морель видел Делорма возле галереи.", time="около 21:50"),
    record("e7", "Морель вызвал инспектора.", time="около 22:10"),
    record("e4", "Героиня прибыла на виллу.", time="около 22:00"),
    record("e9", "Днём сменили скатерти.", source="Хозяйственная ведомость · смена скатертей", time="16:30"),
    record("e5", "Записан заказ на завтра.", source="Книга заказов · запись доставки", time="23:10"),
]
SOURCES = [
    ("arrival", "Запись у входа о прибытии"),
    ("porter", "Журнал смотрителя · готовность зала показа"),
    ("clara", "Показание Клары"),
    ("morel", "Показание Мореля · возле галереи"),
    ("call", "Журнал вызовов · запись Мореля"),
    ("note", "Записка Верне · обращение и подпись"),
]
CATEGORIES = [
    ("seen", "Личное наблюдение"),
    ("heard", "Услышанное событие"),
    ("reported", "Чужое сообщение"),
    ("guess", "Предположение"),
]
CLASS_ROWS = [
    record("c7", "Инспектор получил от Клары сообщение о споре."),
    record("c2", "Морель видел Делорма возле галереи."),
    record("c9", "Делорм, вероятно, скрывает столкновение."),
    record("c4", "Клара услышала шум падения."),
    record("c1", "Смотритель видел прибытие героини."),
    record("c8", "Героиня пересказывает слова Мореля."),
    record("c3", "Клара услышала повышенные голоса."),
    record("c6", "Возможно, спор касался картины."),
    record("c5", "Морель сообщил инспектору о своём наблюдении."),
    record("c0", "Смотритель видел готовый к ужину зал."),
]

NOTE_ROWS = [
    record("n5", "перед картиной", detail="d"),
    record("n2", "Делорму.", detail="a"),
    record("n8", "Артур Верне", detail="f"),
    record("n1", "Встретимся в нише", detail="b"),
    record("n4", "«Вечерняя бухта».", detail="e"),
    record("n6", "у галереи", detail="c"),
]

ALIBI_ROWS = [
    record("delorm", "Я непрерывно находился у входа.", "Заявление Делорма",
           "21:40–22:15", "Вход", "Заявленный непрерывный интервал"),
    record("morel", "Я видел Делорма возле галереи.", "Личное наблюдение Мореля",
           "около 21:50", "Возле галереи", "Приблизительное время"),
    record("clara", "Я услышала спор и шум падения. Самого столкновения не видела.",
           "Показание Клары", "около 22:05", "Коридор", "Приблизительное время"),
    record("call", "Я вызвал инспектора.", "Журнал вызовов Мореля",
           "около 22:10", "Пост смотрителя", "Приблизительное время"),
]

PUZZLES = [
    puzzle("journal", "Журнал подготовки",
        "Выбери записи за 21:40–22:10 включительно и расставь их по порядку. Время со слов свидетелей остаётся приблизительным.",
        "journal", ["j4","j1","j7","j5","j2"],
        ["Сверь границы периода.", "Записи со слов свидетелей содержат «около».", "Сначала готовность зала, затем наблюдение Мореля."],
        "Проверь границы периода и порядок приблизительных отметок.", JOURNAL),
    puzzle("timeline", "Хронология последних минут",
        "Выбери пять событий, расположи их по времени и укажи источник каждого.",
        "timeline", ["e3","e1","e4","e6","e7","porter","morel","arrival","clara","call"],
        ["У каждого события есть собственный источник.", "Сравни журнал, показания и запись прибытия.", "Шум слышала Клара, вызов записан в журнале вызовов."],
        "Сверь порядок и источник каждого события. Посторонние записи лежат за пределами периода.",
        EVENTS, SOURCES),
    puzzle("alibi", "Проверка алиби",
        "Наложи наблюдения на интервал Делорма. Найди несовместимое утверждение и обозначь предел вывода.",
        "alibi", ["morel","conflict","limited"],
        ["Сравни место внутри заявленного интервала.", "Запись швейцара 21:47 и наблюдение Мореля около 21:50 входят в интервал 21:40–22:15.", "Запись помещает Делорма в галерею. Присутствие не доказывает столкновение."],
        "Сравни место, время и источник. Отдели противоречие алиби от доказательства столкновения.",
        ALIBI_ROWS, fields=[
            field("conclusion","Что противоречит заявлению?", [
                ("conflict","Запись швейцара 21:47 и наблюдение Мореля около 21:50 противоречат непрерывному пребыванию у входа"),
                ("sound","Клара видела Делорма у входа"),
                ("none","Все наблюдения подтверждают заявление")]),
            field("limit","Что установлено?", [
                ("limited","Алиби противоречиво. Столкновение пока не доказано"),
                ("proof","Столкновение доказано"),
                ("guilt","Виновность установлена")])]),
    puzzle("plan", "План виллы",
        "Приблизь план. Отметь место Клары, источник звука и возможность прямого обзора.",
        "plan", ["bend","gallery","heard","blocked"],
        ["Клара стояла за поворотом коридора.", "Звук проходил через открытый проём.", "Глухая стена закрывала линию обзора."],
        "Проверь положение Клары и стену между ней и галереей. Звук и прямая видимость требуют разных условий."),
    puzzle("note", "Обрывок записки",
        "Совмести шесть фрагментов по краям. Прочитай адресата, место встречи и упоминание картины.",
        "note", ["n2","n1","n6","n5","n4","n8"],
        ["Начни с обращения.", "Строка о встрече продолжается словами «у галереи».", "Название картины стоит перед подписью Верне."],
        "Проверь продолжение строк и края бумаги. Записка говорит о намерении встретиться.",
        NOTE_ROWS),
    puzzle("classify", "Кто что знает",
        "Распредели свидетельства по четырём видам. Учитывай, кто говорит и откуда он знает о событии.",
        "classify", ["reported","seen","guess","heard","seen","reported","heard","guess","reported","seen"],
        ["Различай увиденное и услышанное.", "Пересказ чужих слов относится к сообщению.", "Слова «возможно» и «вероятно» отмечают предположение."],
        "Проверь способ получения сведений. Личное наблюдение, звук, пересказ и предположение различаются.",
        CLASS_ROWS, CATEGORIES),
    puzzle("transfer", "Передача хронологии",
        "Для каждого события укажи источник и допустимый вывод. Передай материалы инспектору.",
        "transfer", ["porter","morel","arrival","clara","call","note","ready","location","arrived","sound","called","intent"],
        ["Для каждого события найди первичный источник.", "Клара сообщает о звуке, её обзор был ограничен.", "Записка подтверждает намерение встретиться. Она не описывает столкновение."],
        "Сверь событие с источником и ограничь вывод тем, что он подтверждает.",
        [EVENTS[i] for i in (1,3,5,0,4)]+[record("en", "Намерение встретиться", time="Без времени")], SOURCES, [
            field("ready","Готовность зала", [("ready","Зал готов к ужину"),("arrival","Все гости прибыли")]),
            field("location","Делорм возле галереи", [("location","Непрерывное алиби противоречиво"),("proof","Столкновение доказано")]),
            field("arrived","Прибытие героини", [("arrived","Героиня прибыла около 22:00"),("exact","Героиня видела столкновение")]),
            field("sound","Спор и шум", [("sound","Клара слышала спор и падение, прямого обзора не было"),("seen","Клара видела столкновение")]),
            field("called","Вызов инспектора", [("called","Морель вызвал инспектора около 22:10"),("guilt","Вызов доказывает виновность")]),
            field("intent","Записка Верне", [("intent","Верне намеревался встретиться с Делормом в нише у картины"),("collision","Записка описывает столкновение")])]),
]
