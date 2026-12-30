"""Private, data-driven content for the first Belmore chapter."""
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, JsonValue, model_validator

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")

class Choice(Strict):
    id: str
    text: str
    requires: list[str] = []
    grants: list[str] = []
    reply: str = ""

class Hotspot(Strict):
    id: str
    label: str
    rect: tuple[float,float,float,float]
    kind: Literal["inspect","pick","puzzle","talk","use","focus","travel"]
    parent: str = ""
    focus_rect: tuple[float,float,float,float] | None = None
    destination: str = ""
    detail: bool = False
    requires: list[str] = []
    grants: list[str] = []
    uses: str = ""
    puzzle: str = ""
    message: str = ""
    locked_hint: str = ""
    choices: list[Choice] = []
    @model_validator(mode="after")
    def bounds(self):
        for rect in (self.rect,self.focus_rect):
            if rect is None: continue
            x,y,w,h=rect
            if min(x,y)<0 or min(w,h)<=0 or x+w>1 or y+h>1:
                raise ValueError("Область должна находиться внутри изображения")
        return self

class Scene(Strict):
    id: str
    title: str
    image: str
    requires: list[str] = []
    objects: list[Hotspot]
    search: dict[str,str] = {}

class PlanCell(Strict):
    x: int = Field(ge=0,le=5)
    y: int = Field(ge=0,le=5)
    edges: list[Literal[0,1,2]] = Field(min_length=4,max_length=4)
    label: str = Field(default='',max_length=8)

class PlanPiece(Strict):
    id: str = Field(pattern=r'^[a-z0-9-]+$')
    cells: list[PlanCell] = Field(min_length=1,max_length=12)

class PlanData(Strict):
    size: int = Field(ge=5,le=6)
    pieces: list[PlanPiece] = Field(min_length=5,max_length=7)
    openings: list[tuple[int,int,int]]
    labels: list[str]

class DeductionQuestion(Strict):
    text: str
    input: Literal["choice","number","time"] = "choice"
    options: list[str] = Field(default=[],max_length=6)

class Puzzle(Strict):
    id: str
    kind: str = Field(pattern=r"^[a-z][a-z0-9-]*$", max_length=48)
    title: str
    prompt: str
    options: list[str] = []
    rows: list[str] = []
    evidence: list[str] = []
    supporting_record: bool = False
    testimony: str = ""
    sources: list[str] = []
    questions: list[DeductionQuestion] = []
    answer: str | list[str]
    hints: list[str]
    error_message: str = "Пока не сходится. Проверь улики и попробуй ещё раз."
    image: str = ""
    image_rect: tuple[float,float,float,float] | None = None
    plan: PlanData | None = None
    config: dict[str, JsonValue] = Field(default_factory=dict)
    @model_validator(mode="after")
    def image_bounds(self):
        if self.image_rect:
            x,y,w,h=self.image_rect
            if min(x,y)<0 or min(w,h)<=0 or x+w>1 or y+h>1:
                raise ValueError("Область фотографии должна находиться внутри изображения")
        return self

class Task(Strict):
    id: str
    title: str
    scene: str
    description: str = ""
    requires: list[str] = []
    done: list[str]
    items: list[str] = []
    optional: bool = False
    reward_star: int | None = Field(default=None,ge=0,le=2)

class StoryWait(Strict):
    id: str
    title: str
    starts: list[str]
    seconds: int = Field(ge=0,le=864000)
    grants: list[str] = []

class GuideStep(Strict):
    id: str
    scene: str
    target: str
    goal: str
    hints: list[str] = Field(min_length=3,max_length=3)
    done: list[str]
    requires: list[str] = []
    optional: bool = False
    unless: list[str] = []

class Chapter(Strict):
    id: str
    story: str
    title: str
    description: str
    published: bool = True
    exploration_version: int = 0
    wait_seconds: int = Field(default=14400, ge=0, le=604800)
    rewards: list[Annotated[int,Field(ge=0)]] = Field(default=[20,10,10], min_length=3, max_length=3)
    star_requirements: list[list[str]] = Field(default=[["p:cipher"],["f:secret"],["p:chronology"]], min_length=3,max_length=3)
    items: dict[str,dict[str,str]]
    notes: dict[str,str]
    scenes: list[Scene]
    puzzles: list[Puzzle]
    tasks: list[Task] = []
    waits: list[StoryWait] = []
    guides: list[GuideStep] = []
    finish: list[str] = ["p:cipher"]

def obj(id,label,rect,kind="inspect",**kw):
    return dict(id=id,label=label,rect=rect,kind=kind,**kw)
def scene(id,title,objects,requires=()):
    return dict(id=id,title=title,image=f"/game-{id}.webp",objects=objects,requires=list(requires))
def puzzle(id,kind,title,prompt,answer,hints,**kw):
    return dict(id=id,kind=kind,title=title,prompt=prompt,answer=answer,hints=hints,**kw)

LEGACY_SCHEDULE = Puzzle.model_validate(puzzle(
    "schedule","choice","Расписание поездов","Какой поезд с побережья ещё только прибудет, когда часы показывают 18:00?",
    "Экспресс, 18:10",["Сравни время с часами.","Местный уже прибыл в 17:50.","Ищи экспресс с прибытием позже 18:00."],
    options=["Местный, 17:50","Экспресс, 18:10","Оба уже прибыли"]))
LEGACY_LEDGER = Puzzle.model_validate(puzzle(
    "ledger","match","Имена в журнале","Сопоставь гостей с записями. Профессии и инициалы помогают узнать псевдоним.",
    ["№ 12 · В. Равель · издатель","№ 8 · К. Вальмон · актриса"],
    ["Сравни профессии с биркой и словами Лорана.","Издатель Рено использует те же инициалы, что Равель.","Актриса — № 8, издатель — другая запись."],
    rows=["Виктор Рено","Клара Вальмон"],options=["№ 8 · К. Вальмон · актриса","№ 12 · В. Равель · издатель"]))
LEGACY_ENVELOPES = Puzzle.model_validate(puzzle(
    "envelopes","choice","Три конверта","Красный: «Приглашение в синем». Синий: «Приглашение не в красном». Зелёный: «Приглашение не в синем». Истинна ровно одна надпись. Где приглашение?",
    "Красный",["Проверь каждое предположение.","Посчитай истинные надписи для синего и зелёного.",
               "У синего и зелёного предположений по две истинные надписи."],
    options=["Красный","Синий","Зелёный"],
    error_message="Проверь, сколько надписей окажутся истинными при выбранном конверте."))

LEGACY_ASSEMBLE = Puzzle.model_validate(puzzle(
    "assemble","order","Разорванная записка","Собери фрагменты слева направо.",
    ["Для шкатулки:","вагон.","место.","багаж."],
    ["Прочитай начало фразы.","После названия шкатулки идут три дорожные подсказки.","Начни с «Для шкатулки:», затем вагон, место, багаж."],
    options=["место.","Для шкатулки:","багаж.","вагон."]))
ASSEMBLE_PARTS = [
    "Для шкатулки нужны", "три дорожных числа.", "Сначала найди", "номер вагона,",
    "затем найди", "номер места,", "а последним возьми", "номер багажа.",
]

CONTENT = Chapter.model_validate(dict(
    id="belmor-1",story="Убийство на Ривьере",title="Прибытие в Бельмор",
    wait_seconds=0,
    description="1932 год. На Французской Ривьере тебя ждёт закрытый ужин у коллекционера Артура Верне. В дороге чужой конверт меняет планы.",
    items={
        "ticket":{"name":"Билет","description":"Вагон 2, место 4. Поезд прибывает в Бельмор."},
        "key":{"name":"Ключ","description":"Небольшой латунный ключ с круглой головкой."},
        "paper":{"name":"Газета","description":"Вечерний выпуск за 18 сентября 1932 года."},
        "case":{"name":"Дорожный футляр","description":"Узкий кожаный футляр с латунной застёжкой."},
        "envelope":{"name":"Чужой конверт","description":"На конверте чужие инициалы В. Р. Внутри приглашение на ужин у Верне."},
        "glass":{"name":"Лупа","description":"Увеличительное стекло с латунной оправой."},
        "tag":{"name":"Багажная бирка","description":"Багаж № 7. В. Рено, издатель."},
        "invitation":{"name":"Приглашение Верне","description":"Личное приглашение на закрытый ужин на вилле Верне."}
    },
    notes={
        "route":"В записке для шкатулки указаны три числа по порядку. Вагон, место и багаж. Номер багажа узнаю на станции.",
        "station":"На вокзале незнакомец в тёмном пальто наблюдал за мной и исчез в толпе.",
        "klara":"Клара Вальмон, актриса. Гранд-отель находится у набережной, напротив вокзала.",
        "schedule":"Часы на платформе показывали 18:00 и спешили на 5 минут. В расписании местный в 17:50, экспресс в 18:10, почтовый в 18:25.",
        "laurent":"Мсье Лоран, администратор. Верне уже спрашивал о моём приезде.",
        "register":"В журнале: № 8 — К. Вальмон, актриса. № 12 — В. Равель, издатель. На бирке издателя стоит имя В. Рено.",
        "secret":"В кармане чемодана лежит копия квитанции. Сначала прибыл издатель, затем актриса. Лоран получил письмо после их приезда, а ключ от номера передал последним.",
        "cipher":"На обороте приглашения: YLOOD. Каждая буква сделала три шага вперёд по латинскому алфавиту.",
        "lock":"В шкатулке лежит записка: «Верни буквы на три шага назад. Так найдёшь место встречи».",
        "final":"«До ужина мне необходимо поговорить с вами наедине. Приезжайте на виллу, как только наступит назначенный час. И прошу, никому не показывайте первый конверт. Артур Верне»."
    },
    scenes=[
        {**scene("train","Купе поезда",[
            obj("ticket","Билет",(.26,.72,.21,.14),"pick",grants=["i:ticket"]),
            obj("key","Ключ",(.84,.72,.07,.07),"pick",grants=["i:key"]),
            obj("paper","Газета",(.44,.64,.22,.17),"pick",grants=["i:paper"]),
            obj("case","Дорожный футляр",(.65,.045,.20,.10),"pick",grants=["i:case"]),
            obj("envelope","Чужой конверт",(.69,.63,.055,.07),"pick",grants=["i:envelope"],message="Чужой конверт. Внутри приглашение на ужин у Верне."),
            obj("assemble","Шкатулка с обрывками",(.27,.60,.08,.08),"puzzle",uses="key",
                requires=["f:ticket","f:paper","f:case","f:envelope"],puzzle="assemble",grants=["n:route"])
        ]),"search":{"ticket":"Билет","key":"Ключ","paper":"Газета","case":"Дорожный футляр","envelope":"Конверт"}},
        {**scene("station","Вокзал Бельмора",[
            obj("glass","Лупа",(.21,.80,.13,.09),"pick",grants=["i:glass"]),
            obj("clock","Часы",(.78,.08,.10,.16),message="Часы показывают 18:00. Табличка предупреждает, что они спешат на 5 минут.",grants=["n:schedule"]),
            obj("tag","Багажная бирка",(.76,.62,.06,.12),"pick",grants=["i:tag"]),
            obj("stranger","Незнакомец",(.85,.35,.055,.18),message="Он смотрел прямо на меня. Теперь в толпе его уже нет.",grants=["n:station"]),
            obj("klara","Пассажирка",(.21,.32,.06,.35),"talk",choices=[
                dict(id="hello",text="Простите, где гранд-отель?",reply="Клара Вальмон. Я тоже туда иду. Отель у набережной, прямо напротив вокзала.",grants=["n:klara"]),
                dict(id="name",text="Вы тоже приехали на ужин?",reply="Я Клара Вальмон, актриса. В Бельморе новости бегут быстрее поездов. Отель у набережной.",grants=["n:klara"])]),
            obj("schedule","Расписание",(.78,.08,.10,.16),"puzzle",requires=["f:clock"],puzzle="schedule")
        ],["p:assemble"]),"search":{"glass":"Предмет для чтения мелких надписей","clock":"Предмет, показывающий время"}},
        scene("hotel","Холл гранд-отеля",[
            obj("laurent","Администратор",(.61,.19,.12,.27),"talk",choices=[
                dict(id="when",text="Когда Верне спрашивал обо мне?",reply="Сегодня утром. Он казался взволнованным и просил не задерживать вас.",grants=["n:laurent"]),
                dict(id="letter",text="Он оставил что-нибудь?",reply="Да, мадемуазель. Но сперва позвольте сверить запись в журнале.",grants=["n:laurent"]),
                dict(id="guests",text="Кто ещё остановился в отеле?",reply="Актриса Вальмон и издатель Рено. В журнале есть одна странность.",grants=["n:laurent"])]),
            obj("ledger","Журнал регистрации",(.49,.42,.15,.07),"puzzle",uses="glass",requires=["f:laurent"],puzzle="ledger",grants=["n:register"]),
            obj("envelopes","Конверты на стойке",(.77,.39,.07,.09),"puzzle",requires=["p:ledger","f:laurent"],puzzle="envelopes",grants=["i:invitation"])
        ],["p:schedule","f:klara","f:glass","f:tag","f:stranger"]),
        scene("room","Номер в отеле",[
            obj("roomletter","Приглашение",(.50,.50,.10,.06),requires=["i:invitation"],message="На обороте приглашения написано YLOOD. Буквы сдвинуты на три шага вперёд.",grants=["n:cipher"]),
            obj("drawer","Ящик стола",(.48,.58,.10,.08),requires=["f:roomletter"],message="Ящик открывается. На внутренней стороне выжжена монограмма Верне."),
            obj("lock","Замок шкатулки",(.62,.46,.095,.105),"puzzle",requires=["f:roomletter","i:tag"],puzzle="lock",grants=["n:lock"]),
            obj("cipher","Записка коллекционера",(.49,.49,.11,.08),"puzzle",requires=["p:lock"],puzzle="cipher",grants=["n:final"]),
            obj("secret","Карман чемодана",(.13,.74,.16,.17),message="В кармане копия квитанции с последовательностью событий.",grants=["n:secret"]),
            obj("chronology","Сверка событий",(.53,.20,.08,.09),"puzzle",requires=["f:secret","p:ledger"],puzzle="chronology")
        ],["p:envelopes"])
    ],
    tasks=[
        dict(id="prepare",title="Подготовиться к прибытию",scene="train",done=["p:assemble"],items=["key","ticket"],
             description="Собери дорожные вещи и изучи найденную записку."),
        dict(id="station",title="Разобраться на вокзале",scene="station",requires=["p:assemble"],done=["p:schedule","f:klara","f:glass","f:tag","f:stranger"]),
        dict(id="hotel",title="Получить письмо в отеле",scene="hotel",requires=["p:schedule"],done=["p:envelopes"]),
        dict(id="letter",title="Расшифровать записку",scene="room",requires=["p:envelopes"],done=["p:cipher"],
             description="Изучи приглашение и шкатулку.",reward_star=0),
        dict(id="secret",title="Изучить квитанцию в чемодане",scene="room",requires=["p:envelopes"],done=["f:secret"],optional=True,
             description="Проверь вещи в номере на наличие дополнительных улик.",reward_star=1),
        dict(id="chronology",title="Восстановить хронологию",scene="room",requires=["f:secret","p:ledger"],done=["p:chronology"],optional=True,
             description="Сопоставь события из квитанции.",reward_star=2)
    ],
    puzzles=[
        puzzle("assemble","order","Разорванная записка","Восстанови записку из восьми обрывков. Читай строки слева направо.",
            ASSEMBLE_PARTS,
            ["Найди начало фразы про шкатулку.","После общей подсказки идут три дорожных числа.",
             "Соедини «Сначала найди» с упоминанием вагона. Затем восстанови оставшиеся фразы."],
            options=[ASSEMBLE_PARTS[i] for i in (5,2,7,0,4,1,6,3)]),
        puzzle("schedule","timetable","Расписание поездов","Сверь часы с табличкой, найди ближайшее прибытие и вычисли время ожидания.",
            ["17:55","Экспресс","15"],
            ["Часы спешат. Отними 5 минут от показания циферблата.","Местный уже прибыл в 17:50. Сравни оставшиеся рейсы с точным временем.",
             "От 17:55 до 18:10 проходит 15 минут."],
            evidence=["Часы на платформе спешат на 5 минут."],
            options=["Местный, 17:50","Экспресс, 18:10","Почтовый, 18:25"]),
        puzzle("ledger","match","Имена в журнале","По записям Лорана определи номера гостей. Одна строка журнала лишняя.",
            ["№ 12 · В. Равель","№ 8 · К. Вальмон","№ 5 · А. Моро"],
            ["Актриса сохранила фамилию.","У издателя номер на четыре больше номера актрисы.",
             "Коллекционер занял самый маленький номер. Актриса — № 8, издатель — № 12."],
            rows=["Виктор Рено · издатель","Клара Вальмон · актриса","Анри Морель · коллекционер"],
            options=["№ 10 · А. Монтель","№ 8 · К. Вальмон","№ 5 · А. Моро","№ 12 · В. Равель"],
            evidence=["Актриса записалась под своей фамилией.","Номер издателя на четыре больше номера актрисы.",
                      "У коллекционера самый маленький номер на этой странице."]),
        puzzle("envelopes","choice","Четыре конверта","Ровно две надписи правдивы. Проверь каждое предположение и найди приглашение.",
            "Зелёный",["Проверяй надписи всех четырёх конвертов для каждого цвета.",
             "Если приглашение в синем, правдивых надписей три.",
             "Если приглашение в зелёном, правдивы синяя и золотая надписи."],
            options=["Красный","Синий","Зелёный","Золотой"],
            evidence=["Приглашение в синем.","Приглашение в зелёном.",
                      "Приглашение не в красном и не в зелёном.","Приглашение в синем или зелёном."],
            error_message="Проверь, сколько надписей окажутся истинными при выбранном конверте."),
        puzzle("lock","code","Замок шкатулки","Введи код. Порядок указан в восстановленной записке.",
            "247",["Понадобятся три дорожные цифры.","Посмотри билет и багажную бирку.","Вагон 2, место 4, багаж 7."],
            options=["Вагон 2","Место 4","Багаж № 7"]),
        puzzle("cipher","cipher","Шифр Верне","YLOOD. Каждая буква сделала три шага вперёд по алфавиту. Поверни внутреннее кольцо по часовой стрелке на три деления или введи слово.",
            "VILLA",["Сдвинь каждую букву назад.","Y превращается в V, если отступить на три.","Получится название места встречи на французской вилле."],
            options=["ABCDEFGHIJKLMNOPQRSTUVWXYZ"]),
        puzzle("chronology","order","Хронология гостей","По квитанции восстанови последовательность событий.",
            ["Прибыл издатель","Прибыла актриса","Лоран получил письмо","Передан ключ"],
            ["Начни с прибытий.","Письмо пришло после обоих гостей.","Передача ключа была последней."],
            options=["Передан ключ","Прибыла актриса","Лоран получил письмо","Прибыл издатель"])
    ]
))

# Exploration views keep all coordinates in the original illustration.
def configure_exploration(ch):
    scenes={s.id:s for s in ch.scenes}
    def add(scene_id,**data):
        scenes[scene_id].objects.append(Hotspot.model_validate(data))
    add("train",id="train-table",label="Столик",rect=(.03,.54,.73,.37),
        kind="focus",focus_rect=(.02,.52,.76,.40))
    add("hotel",id="hotel-counter",label="Стойка регистрации",rect=(.46,.33,.40,.22),
        kind="focus",focus_rect=(.43,.30,.44,.28))
    add("room",id="room-desk",label="Письменный стол",rect=(.43,.43,.32,.25),
        kind="focus",focus_rect=(.42,.40,.34,.31))
    parents={"ticket":"train-table","paper":"train-table","envelope":"train-table",
             "assemble":"train-table","ledger":"hotel-counter","envelopes":"hotel-counter",
             "roomletter":"room-desk","drawer":"room-desk","lock":"room-desk","cipher":"room-desk"}
    for s in ch.scenes:
        for o in s.objects:
            if o.id in parents: o.parent=parents[o.id]
            if o.id in {"ticket","key","paper","case","envelope","roomletter","ledger","clock","tag","glass"}:
                o.detail=True
    add("train",id="train-exit",label="Выйти на платформу",rect=(.94,.27,.055,.32),
        kind="travel",destination="station")
    add("station",id="station-exit",label="Выход к гранд-отелю",rect=(.87,.27,.11,.18),
        kind="travel",destination="hotel")
    add("hotel",id="hotel-stairs",label="Проход к номерам",rect=(.16,.14,.13,.30),
        kind="travel",destination="room")
    add("room",id="room-exit",label="Вернуться в холл",rect=(0,.40,.045,.20),
        kind="travel",destination="hotel")
    add("train",id="photo",label="Фотография Ривьеры",rect=(.65,.045,.20,.10),
        kind="puzzle",puzzle="photo",requires=["f:case"],grants=["n:photo"])
    ch.notes["photo"]="В дорожном футляре сохранился снимок бухты Бельмора."
    ch.puzzles.append(Puzzle(id="photo",kind="photo",title="Фотография Ривьеры",
        prompt="Собери четыре части фотографии бухты.",options=["3","1","4","2"],
        answer=["1","2","3","4"],image="/game-train.webp",image_rect=(.20,.10,.22,.28),
        hints=["Найди верхний край бухты.","Море находится под горами.","Размести части по строкам слева направо."]))
    ch.notes["receipt-ready"]="Лоран нашёл копию квитанции. Она ждёт в кармане чемодана в номере."
    ch.waits.append(StoryWait(id="receipt",title="Лоран ищет квитанцию",starts=["p:envelopes"],seconds=0,
        grants=["n:receipt-ready"]))
    next(o for o in scenes["room"].objects if o.id=="secret").requires=["w:receipt"]
    ch.exploration_version=1
    return ch

CONTENT=configure_exploration(CONTENT)

def configure_story(ch):
    scenes={s.id:s for s in ch.scenes}
    objects={o.id:o for s in ch.scenes for o in s.objects}
    objects["assemble"].requires=["f:envelope"]
    ch.notes["envelope"]="На чужом конверте стоят инициалы В. Р. Внутри приглашение на ужин у Верне."
    objects["envelope"].grants.append("n:envelope")
    objects["assemble"].locked_hint="Замок шкатулки закрыт. Осмотри конверт на столике."
    objects["ledger"].locked_hint="Сначала поговори с администратором."
    objects["lock"].locked_hint="Сначала прочитай приглашение. Для кода пригодятся билет и багажная бирка."
    objects["lock"].requires=["f:roomletter","i:ticket","i:tag"]
    objects["secret"].detail=True
    objects["train-exit"].locked_hint="Прежде чем выйти, разберись со шкатулкой в купе."
    objects["station-exit"].locked_hint="Сначала сравни часы с расписанием и поговори с пассажиркой."
    objects["hotel-stairs"].locked_hint="Администратор должен передать тебе приглашение."
    next(s for s in ch.scenes if s.id=="hotel").requires=["p:schedule","f:klara"]
    scenes["hotel"].objects.append(Hotspot(id="hotel-station",label="Вернуться на вокзал",
        rect=(.01,.31,.06,.24),kind="travel",destination="station"))
    scenes["station"].objects.append(Hotspot(id="station-train",label="Вернуться к поезду",
        rect=(.02,.25,.08,.23),kind="travel",destination="train"))
    # The clock and timetable share a location. The clock disappears after inspection.
    objects["schedule"].rect=(.78,.08,.10,.16)
    objects["stranger"].rect=(.85,.35,.055,.18)
    objects["station-exit"].rect=(.95,.28,.045,.24)
    def step(id,scene,target,goal,done,hints,optional=False):
        return GuideStep(id=id,scene=scene,target=target,goal=goal,done=[done],hints=hints,optional=optional)
    ch.guides=[
        step("envelope","train","envelope","Осмотри чужой конверт на столике.","f:envelope",
             ["На столике что-то оставили.","Рядом с газетой лежит чужой конверт.","Нажми на конверт справа от газеты."]),
        step("ticket","train","ticket","Возьми билет с номером места.","f:ticket",
             ["Для замка понадобятся дорожные цифры.","Посмотри на билет на столике.","Нажми на билет у ближнего края столика."]),
        step("key","train","key","Найди ключ от шкатулки.","i:key",
             ["У дорожных вещей может быть ключ.","Проверь место рядом с креслом.","Нажми на маленький ключ справа внизу."]),
        step("assemble","train","assemble","Открой шкатулку ключом.","p:assemble",
             ["В конверте была подсказка к шкатулке.","Вернись к столику и осмотри шкатулку.","Нажми на шкатулку и подтверди применение ключа."]),
        step("clock","station","clock","Посмотри, сколько сейчас времени на вокзале.","f:clock",
             ["На платформе есть большие часы.","Посмотри вверх, к арке.","Нажми на часы справа вверху."]),
        step("klara","station","klara","Спроси пассажирку об отеле.","f:klara",
             ["Кто-то на платформе знает дорогу.","Пассажирка стоит рядом с поездом.","Нажми на пассажирку слева от арки."]),
        step("schedule","station","schedule","Сравни часы с расписанием поездов.","p:schedule",
             ["Время на часах поможет разобраться.","Снова осмотри часы с расписанием.","Нажми на часы справа вверху и сравни время."]),
        step("glass","station","glass","Возьми лупу для мелких записей.","i:glass",
             ["В отеле могут встретиться мелкие записи.","На скамье лежит лупа.","Нажми на лупу внизу слева."]),
        step("tag","station","tag","Осмотри багажную бирку.","i:tag",
             ["На багаже осталось имя владельца.","Посмотри на чемоданы справа.","Нажми на бирку на чемодане."]),
        step("laurent","hotel","laurent","Поговори с администратором.","f:laurent",
             ["Администратор знает о письме.","Он стоит за стойкой.","Нажми на человека за стойкой регистрации."]),
        step("ledger","hotel","ledger","Сверь записи в журнале с помощью лупы.","p:ledger",
             ["В журнале есть мелкие записи.","Открой журнал на стойке.","Нажми на журнал и подтверди применение лупы."]),
        step("envelopes","hotel","envelopes","Найди приглашение среди четырёх конвертов.","p:envelopes",
             ["Администратор оставил конверты.","Посмотри на конверты на стойке.","Открой крупный план стойки и нажми на конверты."]),
        step("roomletter","room","roomletter","Прочитай приглашение на письменном столе.","f:roomletter",
             ["На столе лежит приглашение.","Проверь письменный стол.","Нажми на приглашение в крупном плане стола."]),
        step("lock","room","lock","Открой шкатулку по дорожным цифрам.","p:lock",
             ["Порядок цифр записан в блокноте.","Сверь билет и багажную бирку.","На замке введи цифры вагона, места и багажа."]),
        step("cipher","room","cipher","Расшифруй записку Верне.","p:cipher",
             ["Буквы сдвинуты по алфавиту.","Верни каждую букву назад на три шага.","Поверни внутреннее кольцо на три шага назад."]),
        step("secret","room","secret","Проверь чемодан, когда Лоран найдёт квитанцию.","f:secret",
             ["Лоран проверяет архив.","Когда квитанция найдётся, осмотри чемодан.","Нажми на карман чемодана внизу слева."],True),
        step("chronology","room","chronology","Расставь события из квитанции по порядку.","p:chronology",
             ["Порядок событий записан в квитанции.","Нажми «Восстановить хронологию» под целью.",
              "В окне хронологии можно снова открыть квитанцию и расставить события."],True),
    ]
    ch.exploration_version=2
    return ch

CONTENT=configure_story(CONTENT)

def _upgrade_exploration_v1(ch):
    """Add the new views to older saved editions using the original illustrations."""
    if ch.exploration_version>=1: return ch
    ch=ch.model_copy(deep=True)
    original={s.id:s for s in CONTENT.scenes}
    scenes={s.id:s for s in ch.scenes}
    if not all(i in scenes and scenes[i].image==original[i].image for i in original):
        return ch
    ids={o.id for s in ch.scenes for o in s.objects}
    added={"train-table","hotel-counter","room-desk","train-exit","station-exit","hotel-stairs","room-exit","photo","hotel-station","station-train"}
    if not {o.id for s in CONTENT.scenes for o in s.objects if o.id not in added}<=ids:
        return ch
    for sid,source in original.items():
        target=scenes[sid]
        for o in source.objects:
            if o.id in added and o.id not in ids:
                target.objects.append(o.model_copy(deep=True));ids.add(o.id)
            elif o.parent and any(t.id==o.id for t in target.objects) and o.parent in (ids|added):
                existing=next(t for t in target.objects if t.id==o.id)
                existing.parent=o.parent
                existing.detail=existing.detail or o.detail
            elif o.detail:
                existing=next((t for t in target.objects if t.id==o.id),None)
                if existing: existing.detail=True
    for s in ch.scenes:
        for focus in (o for o in s.objects if o.kind=="focus" and o.focus_rect):
            rects=[focus.focus_rect]+[o.rect for o in s.objects if o.parent==focus.id]
            x=min(r[0] for r in rects);y=min(r[1] for r in rects)
            focus.focus_rect=(x,y,max(r[0]+r[2] for r in rects)-x,max(r[1]+r[3] for r in rects)-y)
    if "photo" in ids and not any(p.id=="photo" for p in ch.puzzles):
        ch.puzzles.append(next(p for p in CONTENT.puzzles if p.id=="photo").model_copy(deep=True))
        ch.notes.setdefault("photo",CONTENT.notes["photo"])
    if {"secret","envelopes"}<=ids and not any(w.id=="receipt" for w in ch.waits):
        ch.waits.append(CONTENT.waits[0].model_copy(deep=True))
        next(o for s in ch.scenes for o in s.objects if o.id=="secret").requires.append("w:receipt")
    ch.exploration_version=1
    return ch

def upgrade_exploration(ch):
    if ch.id!=CONTENT.id: return ch
    # Remove the original default delays from saved editions as well.
    receipt=next((w for w in ch.waits if w.id=="receipt" and w.seconds==900
                  and w.starts==["p:envelopes"] and w.title=="Лоран ищет квитанцию"),None)
    if ch.wait_seconds==14400 or receipt:
        ch=ch.model_copy(deep=True)
        if ch.wait_seconds==14400: ch.wait_seconds=0
        if receipt: next(w for w in ch.waits if w.id=="receipt").seconds=0
    # Upgrade only the unchanged default puzzle in saved editions. Custom
    # puzzles and all player progress remain intact.
    replacements={p.id:p for p in (LEGACY_SCHEDULE,LEGACY_LEDGER,LEGACY_ENVELOPES)}
    guide=next((g for g in ch.guides if g.id=="chronology"),None)
    if (ch.id==CONTENT.id and guide and guide.goal=="Восстанови события по квитанции."
            and guide.hints==["Квитанция хранит порядок событий.","Сверь запись в блокноте.",
                              "Нажми на отметку сверки у стола и расставь события."]):
        ch=ch.model_copy(deep=True)
        guide=next(g for g in ch.guides if g.id=="chronology")
        default=next(g for g in CONTENT.guides if g.id=="chronology")
        guide.goal=default.goal
        guide.hints=list(default.hints)
    if ch.id==CONTENT.id and any(p.id in replacements and p==replacements[p.id] for p in ch.puzzles):
        ch=ch.model_copy(deep=True)
        for i,p in enumerate(ch.puzzles):
            if p.id in replacements and p==replacements[p.id]:
                ch.puzzles[i]=next(n for n in CONTENT.puzzles if n.id==p.id).model_copy(deep=True)
        clock=next((o for s in ch.scenes for o in s.objects if o.id=="clock"),None)
        if clock and clock.message=="Часы показывают 18:00. В расписании местный в 17:50, экспресс с побережья в 18:10.":
            clock.message=next(o.message for s in CONTENT.scenes for o in s.objects if o.id=="clock")
        if ch.notes.get("schedule")=="Расписание: местный прибывает в 17:50, экспресс с побережья — в 18:10. Часы на платформе показывали 18:00.":
            ch.notes["schedule"]="Часы на платформе показывали 18:00 и спешили на 5 минут. В расписании местный в 17:50, экспресс в 18:10, почтовый в 18:25."
    old=next((p for p in ch.puzzles if p.id=="assemble"),None)
    if ch.id==CONTENT.id and old==LEGACY_ASSEMBLE:
        ch=ch.model_copy(deep=True)
        i=next(i for i,p in enumerate(ch.puzzles) if p.id=="assemble")
        ch.puzzles[i]=next(p for p in CONTENT.puzzles if p.id=="assemble").model_copy(deep=True)
        if ch.notes.get("route")=="На обрывке записки: «Для шкатулки: вагон. Место. Багаж». Номер багажа узнаю на станции.":
            ch.notes["route"]=CONTENT.notes["route"]
    cipher=next((p for p in ch.puzzles if p.id=="cipher"),None)
    if ch.id==CONTENT.id and cipher and cipher.prompt=="YLOOD. Каждая буква сделала три шага вперёд по алфавиту. Поверни кольцо назад или введи расшифрованное слово.":
        ch=ch.model_copy(deep=True)
        next(p for p in ch.puzzles if p.id=="cipher").prompt=next(p for p in CONTENT.puzzles if p.id=="cipher").prompt
    ch=_upgrade_exploration_v1(ch)
    if ch.exploration_version>=2: return ch
    original={s.id:s for s in CONTENT.scenes}
    scenes={s.id:s for s in ch.scenes}
    if not all(i in scenes and scenes[i].image==original[i].image for i in original): return ch
    objects={o.id:o for s in ch.scenes for o in s.objects}
    if not {g.target for g in CONTENT.guides}<=objects.keys(): return ch
    ch=ch.model_copy(deep=True)
    scenes={s.id:s for s in ch.scenes}
    objects={o.id:o for s in ch.scenes for o in s.objects}
    if "envelope" not in ch.notes:
        ch.notes["envelope"]=CONTENT.notes["envelope"]
        objects["envelope"].grants.append("n:envelope")
    if "receipt-ready" not in ch.notes and any(w.id=="receipt" for w in ch.waits):
        ch.notes["receipt-ready"]=CONTENT.notes["receipt-ready"]
        wait=next(w for w in ch.waits if w.id=="receipt")
        if "n:receipt-ready" not in wait.grants: wait.grants.append("n:receipt-ready")
    objects["secret"].detail=True
    # Update default dependencies while retaining independently edited content.
    for id,old in {"assemble":["f:ticket","f:paper","f:case","f:envelope"],
                   "lock":["f:roomletter","i:tag"]}.items():
        if objects[id].requires==old: objects[id].requires=list(next(o for s in CONTENT.scenes for o in s.objects if o.id==id).requires)
    if scenes["hotel"].requires==["p:schedule","f:klara","f:glass","f:tag","f:stranger"]:
        scenes["hotel"].requires=["p:schedule","f:klara"]
    for id in ("assemble","ledger","lock","train-exit","station-exit","hotel-stairs"):
        if not objects[id].locked_hint:
            objects[id].locked_hint=next(o for s in CONTENT.scenes for o in s.objects if o.id==id).locked_hint
    for sid,id in (("hotel","hotel-station"),("station","station-train")):
        if id not in objects:
            scenes[sid].objects.append(next(o for o in next(s for s in CONTENT.scenes if s.id==sid).objects if o.id==id).model_copy(deep=True))
    if objects["station-exit"].rect==(.87,.27,.11,.18): objects["station-exit"].rect=(.95,.28,.045,.24)
    if not ch.guides: ch.guides=[g.model_copy(deep=True) for g in CONTENT.guides]
    ch.exploration_version=2
    return ch

# Author's proposed continuation. Only the authenticated sandbox receives this outline.
# These entries are not playable chapters and do not affect progress or rewards.
BELMOR_DRAFT_MAP = [
    ("Ужин без хозяина", "Вилла, галерея"),
    ("Чужое имя", "Отель, набережная"),
    ("Запись в архиве", "Муниципальный архив"),
    ("Посылка из порта", "Порт, склад"),
    ("Вечерняя бухта", "Галерея, мастерская"),
    ("Последние минуты", "Вилла, коридор, галерея"),
    ("Перед встречей", "Отель, архив, вилла"),
    ("Развязка", "Вилла, галерея"),
]

# Alternate compositions for the bundled illustrations. Coordinates are normalized
# within each image, while the original scene rectangles remain unchanged.
TRAIN_VISUALS = {
    "portrait": "/game-train-portrait-v1.webp",
    "landscape_hud": {"train-exit"},
    "portrait_hud": {"train-exit"},
    "focus_images": {"train-table": "/game-train-table-v1.webp"},
    "portrait_focus_images": {"train-table": "/game-train-table-portrait-v1.webp"},
    "portrait_rects": {
        "train-table": (.06,.50,.62,.27), "key": (.76,.74,.08,.04),
        "case": (.63,.10,.21,.05), "train-exit": (.90,.06,.09,.38),
    },
    "view_rects": {
        "ticket": (.05,.60,.34,.27), "envelope": (.335,.38,.30,.26),
        "paper": (.60,.29,.38,.40), "assemble": (.115,.375,.18,.21),
    },
    "portrait_view_rects": {
        "assemble": (.12,.26,.26,.14), "envelope": (.40,.36,.42,.16),
        "ticket": (.05,.54,.42,.15), "paper": (.47,.54,.49,.33),
    },
}

# Portrait compositions use their own hit areas. The original landscape
# coordinates remain the source of truth for older content and saved games.
SCENE_VISUALS = {
    "train": TRAIN_VISUALS,
    "station": {
        "portrait": "/game-station-portrait-v1.webp",
        "landscape_rects": {"station-train": (.14,.26,.07,.29)},
        "portrait_rects": {
            "glass": (.20,.79,.20,.055), "clock": (.66,.10,.20,.14),
            "schedule": (.66,.10,.20,.14), "tag": (.65,.63,.08,.08),
            "stranger": (.83,.365,.10,.13), "klara": (.17,.33,.13,.32),
            "station-exit": (.77,.23,.19,.12), "station-train": (0,.24,.14,.36),
        },
    },
    "hotel": {
        "portrait": "/game-hotel-portrait-v1.webp",
        "landscape_hud": {"hotel-station"}, "portrait_hud": {"hotel-station"},
        "portrait_focus_images": {"hotel-counter": "/game-hotel-counter-portrait-v1.webp"},
        "portrait_rects": {
            "laurent": (.48,.19,.27,.25), "hotel-counter": (.04,.43,.92,.10),
            "hotel-stairs": (.08,.12,.12,.20), "hotel-station": (0,.32,.06,.10),
        },
        "portrait_view_rects": {
            "ledger": (.01,.31,.59,.25), "envelopes": (.43,.50,.53,.23),
        },
    },
    "room": {
        "portrait": "/game-room-portrait-v1.webp",
        "landscape_hud": {"room-exit"},
        "landscape_rects": {"cipher": (.62,.46,.095,.105), "drawer": (.50,.58,.055,.07)},
        "portrait_focus_images": {"room-desk": "/game-room-desk-portrait-v1.webp"},
        "portrait_rects": {
            "room-desk": (.15,.36,.83,.20), "secret": (0,.57,.27,.25),
            "chronology": (.50,.18,.34,.12), "room-exit": (0,.06,.12,.22),
        },
        "portrait_view_rects": {
            "roomletter": (.09,.40,.42,.16), "lock": (.55,.34,.36,.19),
            "cipher": (.36,.55,.31,.14), "drawer": (.07,.79,.84,.12),
        },
    },
}

SCENE_VISUALS.update({
    "villa-entrance": {
        "portrait":"/game-villa-entrance-portrait.webp",
        "landscape_rects":{"villa-invite":(.30,.62,.09,.07),"villa-enter":(.50,.15,.25,.52)},
        "portrait_rects":{"villa-invite":(.60,.70,.19,.06),"villa-enter":(.49,.10,.38,.55)}},
    "villa-hall": {
        "portrait":"/game-villa-hall-portrait.webp",
        "landscape_rects":{"villa-morel":(.11,.23,.13,.56),"villa-plan":(.37,.73,.43,.18),
            "villa-seating":(.50,.45,.04,.05),"villa-log":(.30,.69,.07,.08),"villa-archive":(.42,.78,.10,.08),"villa-hall-corridor":(.80,.17,.17,.39)},
        "portrait_rects":{"villa-morel":(.20,.24,.15,.34),"villa-plan":(.24,.64,.54,.11),
            "villa-seating":(.74,.62,.09,.07),"villa-log":(.04,.63,.13,.07),"villa-archive":(.26,.66,.16,.07),"villa-hall-corridor":(.79,.14,.20,.33)}},
    "villa-corridor": {
        "portrait":"/game-villa-corridor-portrait.webp",
        "landscape_rects":{"villa-corridor-hall":(.01,.04,.18,.84),"villa-corridor-gallery":(.70,.25,.14,.35)},
        "portrait_rects":{"villa-corridor-hall":(.02,.16,.15,.67),"villa-corridor-gallery":(.44,.25,.32,.36)}},
    "villa-gallery": {
        "image":"/game-villa-gallery-v2.webp","portrait":"/game-villa-gallery-portrait-v2.webp",
        "landscape_hud":{"villa-gallery-corridor"},"portrait_hud":{"villa-gallery-corridor"},
        "landscape_rects":{"villa-gallery-fall":(.00,.48,.21,.29),"villa-inspector":(.42,.16,.085,.40),
            "villa-delorme":(.42,.16,.085,.40),"villa-hand":(.42,.16,.085,.40),
            "villa-folder":(.48,.61,.24,.14),"villa-note":(.59,.64,.08,.08),
            "villa-mark":(.81,.06,.17,.27),"villa-filecheck":(.48,.61,.24,.14),
            "villa-alibi":(.30,.60,.09,.08),"villa-gallery-corridor":(.43,.17,.10,.29)},
        "portrait_rects":{"villa-gallery-fall":(.02,.69,.34,.12),"villa-inspector":(.045,.20,.20,.435),
            "villa-delorme":(.045,.20,.20,.435),"villa-hand":(.045,.20,.20,.435),
            "villa-folder":(.41,.51,.34,.08),"villa-note":(.62,.53,.08,.05),
            "villa-mark":(.48,.31,.23,.10),"villa-filecheck":(.41,.51,.34,.08),
            "villa-alibi":(.78,.52,.12,.07),"villa-gallery-corridor":(.90,.18,.10,.29)}}
})
