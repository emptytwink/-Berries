"""Private, data-driven content for the first Belmore chapter."""
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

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
    kind: Literal["inspect","pick","puzzle","talk","use"]
    requires: list[str] = []
    grants: list[str] = []
    uses: str = ""
    puzzle: str = ""
    message: str = ""
    choices: list[Choice] = []
    @model_validator(mode="after")
    def bounds(self):
        x,y,w,h=self.rect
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

class Puzzle(Strict):
    id: str
    kind: Literal["order","code","choice","match","cipher"]
    title: str
    prompt: str
    options: list[str] = []
    rows: list[str] = []
    answer: str | list[str]
    hints: list[str]
    error_message: str = "Пока не сходится. Проверь улики и попробуй ещё раз."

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

class Chapter(Strict):
    id: str
    story: str
    title: str
    description: str
    published: bool = True
    wait_seconds: int = Field(default=14400, ge=0, le=604800)
    rewards: list[Annotated[int,Field(ge=0)]] = Field(default=[20,10,10], min_length=3, max_length=3)
    star_requirements: list[list[str]] = Field(default=[["p:cipher"],["f:secret"],["p:chronology"]], min_length=3,max_length=3)
    items: dict[str,dict[str,str]]
    notes: dict[str,str]
    scenes: list[Scene]
    puzzles: list[Puzzle]
    tasks: list[Task] = []
    finish: list[str] = ["p:cipher"]

def obj(id,label,rect,kind="inspect",**kw):
    return dict(id=id,label=label,rect=rect,kind=kind,**kw)
def scene(id,title,objects,requires=()):
    return dict(id=id,title=title,image=f"/game-{id}.webp",objects=objects,requires=list(requires))
def puzzle(id,kind,title,prompt,answer,hints,**kw):
    return dict(id=id,kind=kind,title=title,prompt=prompt,answer=answer,hints=hints,**kw)

CONTENT = Chapter.model_validate(dict(
    id="belmor-1",story="Убийство на Ривьере",title="Прибытие в Бельмор",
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
        "route":"На обрывке записки: «Для шкатулки: вагон. Место. Багаж». Номер багажа узнаю на станции.",
        "station":"На вокзале незнакомец в тёмном пальто наблюдал за мной и исчез в толпе.",
        "klara":"Клара Вальмон, актриса. Гранд-отель находится у набережной, напротив вокзала.",
        "schedule":"Расписание: местный прибывает в 17:50, экспресс с побережья — в 18:10. Часы на платформе показывали 18:00.",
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
            obj("clock","Часы",(.78,.08,.10,.16),message="Часы показывают 18:00. В расписании местный в 17:50, экспресс с побережья в 18:10.",grants=["n:schedule"]),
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
        puzzle("assemble","order","Разорванная записка","Собери фрагменты слева направо.",
            ["Для шкатулки:","вагон.","место.","багаж."],
            ["Прочитай начало фразы.","После названия шкатулки идут три дорожные подсказки.","Начни с «Для шкатулки:», затем вагон, место, багаж."],
            options=["место.","Для шкатулки:","багаж.","вагон."]),
        puzzle("schedule","choice","Расписание поездов","Какой поезд с побережья ещё только прибудет, когда часы показывают 18:00?",
            "Экспресс, 18:10",["Сравни время с часами.","Местный уже прибыл в 17:50.","Ищи экспресс с прибытием позже 18:00."],
            options=["Местный, 17:50","Экспресс, 18:10","Оба уже прибыли"]),
        puzzle("ledger","match","Имена в журнале","Сопоставь гостей с записями. Профессии и инициалы помогают узнать псевдоним.",
            ["№ 12 · В. Равель · издатель","№ 8 · К. Вальмон · актриса"],
            ["Сравни профессии с биркой и словами Лорана.","Издатель Рено использует те же инициалы, что Равель.","Актриса — № 8, издатель — другая запись."],
            rows=["Виктор Рено","Клара Вальмон"],options=["№ 8 · К. Вальмон · актриса","№ 12 · В. Равель · издатель"]),
        puzzle("envelopes","choice","Три конверта","Красный: «Приглашение в синем». Синий: «Приглашение не в красном». Зелёный: «Приглашение не в синем». Истинна ровно одна надпись. Где приглашение?",
            "Красный",["Проверь каждое предположение.","Посчитай истинные надписи для синего и зелёного.","У синего и зелёного предположений по две истинные надписи."],
            options=["Красный","Синий","Зелёный"],
            error_message="Проверь, сколько надписей окажутся истинными при выбранном конверте."),
        puzzle("lock","code","Замок шкатулки","Введи код. Порядок указан в восстановленной записке.",
            "247",["Понадобятся три дорожные цифры.","Посмотри билет и багажную бирку.","Вагон 2, место 4, багаж 7."],
            options=["Вагон 2","Место 4","Багаж № 7"]),
        puzzle("cipher","cipher","Шифр Верне","YLOOD. Каждая буква сделала три шага вперёд по алфавиту. Поверни кольцо назад или введи расшифрованное слово.",
            "VILLA",["Сдвинь каждую букву назад.","Y превращается в V, если отступить на три.","Получится название места встречи на французской вилле."],
            options=["ABCDEFGHIJKLMNOPQRSTUVWXYZ"]),
        puzzle("chronology","order","Хронология гостей","По квитанции восстанови последовательность событий.",
            ["Прибыл издатель","Прибыла актриса","Лоран получил письмо","Передан ключ"],
            ["Начни с прибытий.","Письмо пришло после обоих гостей.","Передача ключа была последней."],
            options=["Передан ключ","Прибыла актриса","Лоран получил письмо","Прибыл издатель"])
    ]
))

# Register another validated chapter here without changing the engine.
CHAPTERS = {"belmor": CONTENT}
