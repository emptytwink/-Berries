"""Финал расследования. Все источники доступны до предъявления доски."""
from ...chapter_contract import ChapterModule
from ...game_content import Chapter, Hotspot, Scene
from .puzzles import HANDLERS, PUZZLES
from ..full_game_upgrade import upgrade_full_game

BASE = "/chapters/ch09/"


def obj(id, label, rect, kind="inspect", **kw):
    return Hotspot(id="ch09-"+id, label=label, rect=rect, kind=kind, **kw)


def source(id, label, text, rect, requires=()):
    return obj(id, label, rect, message=text, grants=["n:ch09-"+id],
               requires=list(requires))


def travel(id, label, dest, requires=()):
    return obj(id, label, (.02,.04,.16,.12), "travel", destination="ch09-"+dest,
               requires=list(requires))


def puzzle(id, label, rect, requires):
    return obj(id+"-object", label, rect, "puzzle", puzzle="ch09-"+id,
               requires=list(requires), locked_hint="Сначала изучи указанные источники в материалах сцены.")


def f(*ids):
    return ["f:ch09-"+id for id in ids]


def p(*ids):
    return ["p:ch09-"+id for id in ids]


SOURCES = [
    ("inventory","Опись 1928 года","Муниципальная опись № 42 · Л-28-14. Владелец — семья Леклер. Художник Л. Моро.",(.22,.72,.10,.10)),
    ("exhibit","Выставочная запись 1930 года","Каталог МА-1930-17 указывает семью Леклер владельцем. Галерея получила полотно во временное пользование.",(.33,.72,.10,.10)),
    ("receipt","Квитанция 1931 года","Квитанция от 12 мая 1931 года сообщает о продаже полотна семьёй Леклер Верне. В порту документы по отправлению № 47 выдали Делорму под подпись К-47.",(.44,.72,.10,.10)),
    ("letter","Письмо семьи Леклер","Семья Леклер подтверждает выдачу картины на выставку и сообщает, что согласия на продажу не давала.",(.55,.72,.10,.10)),
    ("papers","Документы Делорма","Делорм подписал бумаги о передаче как посредник. В приложении оформлено согласие семьи, которого, по её письму, не было. Подпись указывает на оформление сделки и сама по себе не доказывает причину падения.",(.66,.72,.10,.10)),
    ("claim","Заявление Делорма","Делорм утверждает, что с 21:40 до 22:15 оставался у входа и в галерею не заходил.",(.77,.72,.10,.10)),
    ("morel","Показание Мореля","Морель видел Делорма возле галереи около 21:50. После спора он обнаружил Верне и около 22:10 вызвал инспектора. Самого падения он не видел.",(.80,.57,.12,.10)),
    ("entrylog","Журнал швейцара","21:38 — Делорм у входа. 21:47 — Делорм в галерее, подпись швейцара. 21:56 — снова у входа.",(.02,.70,.08,.08)),
    ("note","Записка Верне","«Прошу встретиться со мной в галерее. Нужно обсудить бумаги о картине». Записка говорит о намерении встретиться и не описывает произошедшее.",(.12,.74,.09,.10)),
    ("clara","Показание Клары","Около 22:05 Клара находилась за поворотом коридора и слышала спор и шум падения. Она не видела, что происходило в галерее.",(.10,.30,.15,.25)),
    ("plan","План коридора","План показывает дверь галереи и поворот коридора. Из места, где стояла Клара, внутреннюю часть зала не видно.",(.23,.84,.12,.10)),
    ("renault","Карточка Рено","Рено, журналист. При регистрации использовал имя Равель. Его записи касаются будущей статьи.",(.76,.30,.15,.25)),
    ("delorme","Карточка Делорма","Делорм, посредник по сделкам с искусством. Участвовал в оформлении передачи картины. Утверждает, что действовал с согласия семьи, бумаг не менял и в галерею не заходил.",(.36,.27,.15,.28)),
    ("clara-card","Карточка Клары","Клара, актриса. Вечером у неё была личная встреча. Из коридора она слышала спор, но не видела происходившего в зале.",(.10,.55,.12,.12)),
    ("alias","Письмо редакции","Редакция обращается к Рено как к Равелю, его газетному псевдониму. Имя нужно для публикаций.",(.35,.85,.11,.09)),
    ("personal","Личное письмо Клары","Клара просит сохранить в тайне личную встречу с близким человеком. Письмо не описывает падение Верне.",(.47,.85,.11,.09)),
    ("copy","Журнал выдачи копий","Лоран записал запрос на портовую квитанцию. Архив выдал копию позже из-за сверки с оригиналом.",(.59,.85,.11,.09)),
]

source_objects = [source(id, label, text, rect) for id,label,text,rect in SOURCES]

SCENES = [
    Scene(id="ch09-approach", title="Подход к вилле", image=BASE+"approach.webp", objects=[
        source("arrival","Слова инспектора","Инспектор собирает тебя, Делорма, Рено и Клару в галерее. На столе будут документы. Он просит отделять свидетельства от догадок.",(.45,.32,.16,.25)),
        travel("enter","Войти на виллу","waiting",f("arrival"))]),
    Scene(id="ch09-waiting", title="Галерея перед встречей", image=BASE+"gallery.webp", requires=f("arrival"), objects=[
        source("table","Стол с документами","На столе разложены опись, выставочная запись, квитанция, письма и показания. Инспектор предлагает изучить их до предъявления доказательств.",(.40,.60,.25,.18)),
        travel("meeting","Начать встречу","meeting",f("table")),
        travel("back","К входу","approach")]),
    Scene(id="ch09-meeting", title="Стол с доказательствами", image=BASE+"meeting.webp", requires=f("table"), objects=[
        *source_objects,
        puzzle("suspect","Выбор подозреваемого",(.12,.64,.12,.07),f("delorme","renault","clara-card","claim","papers")),
        puzzle("motive","Доказательство мотива",(.25,.64,.12,.07),f("inventory","exhibit","receipt","letter","papers")),
        puzzle("alibi","Разрушение алиби",(.38,.64,.12,.07),f("claim","morel","entrylog")),
        puzzle("events","Что произошло в галерее",(.51,.64,.12,.07),f("note","clara","plan","morel")),
        puzzle("final","Финальная доска",(.64,.64,.12,.07),p("suspect","motive","alibi","events")),
        source("silence","Пауза","Делорм замолкает. Клара опускает взгляд на бумаги. Рено отодвигает блокнот и ждёт слов инспектора.",(.29,.32,.10,.12),p("final")),
        puzzle("interview","Предъявление доказательств",(.51,.57,.20,.07),f("silence")+p("final")),
        source("question","Вопрос инспектора","После предъявления улик инспектор уточняет, зачем Верне просил о встрече и что произошло в галерее.",(.02,.30,.09,.17),p("interview")),
        source("admission","Ответ Делорма","«Я оформил передачу без согласия семьи. Я подменил бумаги, чтобы скрыть перепродажу», — признаёт Делорм.",(.30,.46,.12,.12),f("question")),
        source("fall","Продолжение признания","Делорм говорит, что во время ссоры толкнул Верне. После падения он попытался представить случившееся несчастным случаем. Клара отворачивается, Рено молча слушает.",(.42,.46,.12,.12),f("admission")),
        source("record","Запись инспектора","Инспектор принимает признание и фиксирует его в протоколе. Официальное расследование продолжится, показания и документы будут проверены.",(.02,.48,.08,.14),f("fall")),
        source("history-source","Сводка расследования","В путевых бумагах сохранились билет на поезд в Бельмор и приглашение на виллу. На вилле обнаружили Верне. В рабочей папке лежат результаты архивной проверки, сверки портовой квитанции, сравнения картины и проверки алиби.",(.72,.84,.10,.09),p("final")),
        puzzle("traces","Ложные следы",(.80,.84,.12,.09),f("alias","personal","copy")+p("final")),
        puzzle("history","История расследования",(.60,.84,.10,.09),f("history-source")+p("final")),
        travel("epilogue","К заключительной сцене","epilogue",f("record")),
    ]),
    Scene(id="ch09-epilogue", title="Заключительная сцена", image=BASE+"gallery.webp", requires=f("record"), objects=[
        source("painting-end","Судьба картины","Полотно остаётся под охраной до завершения проверки права собственности. Семья Леклер получит его после решения официального расследования.",(.35,.20,.32,.25)),
        source("renault-end","Слова Рено","Рено сможет написать статью с разрешения владельцев. Он обещает согласовать публикацию с семьёй.",(.12,.32,.13,.32),f("painting-end")),
        source("clara-end","Слова Клары","Клара объясняет, что скрывала личную встречу. Она просит сохранить её подробности в тайне.",(.70,.32,.13,.32),f("renault-end")),
        source("close","Вернуть письмо в архив","Ты возвращаешь письмо Верне в архив расследования. Материалы переданы инспектору.",(.46,.64,.18,.16),f("clara-end")),
        travel("return","Вернуться к столу","meeting")]),
]

NOTES = {"ch09-"+id:text for id,_,text,_ in SOURCES}
for scene in SCENES:
    for o in scene.objects:
        for token in o.grants:
            if token.startswith("n:"):
                NOTES[token[2:]] = o.message


def guide(id, scene, target, goal, done, requires=(), optional=False):
    return dict(id=id, scene="ch09-"+scene, target="ch09-"+target, goal=goal,
                done=[done], requires=list(requires), optional=optional,
                hints=["Открой материалы сцены.", "Найди запись «"+goal+"».",
                       "Выбери нужный объект в списке материалов."])


GUIDES = [
    guide("arrival","approach","arrival","Выслушай инспектора.","f:ch09-arrival"),
    guide("table","waiting","table","Осмотри стол перед встречей.","f:ch09-table",f("arrival")),
    *[guide(id,"meeting",id,"Изучи источник «"+label+"».","f:ch09-"+id,f("table"))
      for id,label,_,_ in SOURCES if id not in {"alias","personal","copy"}],
    *[guide(id,"meeting",id+"-object",title,"p:ch09-"+id,f("table"))
      for id,title in [("suspect","Выбери подозреваемого и обоснуй выбор."),
                       ("motive","Свяжи документы с возможным мотивом."),
                       ("alibi","Сверь заявление с наблюдением Мореля."),
                       ("events","Отдели свидетельства от предположений."),
                       ("final","Предъяви три связки доказательств.")]],
    guide("interview","meeting","interview-object","Предъяви доказательства Делорму.","p:ch09-interview",f("silence")),
    *[guide(id,"meeting",id,title,"f:ch09-"+id,p("interview") if id!="silence" else p("final"))
      for id,title in [("silence","Выслушай участников."),("question","Выслушай вопрос инспектора."),
                       ("admission","Выслушай ответ."),("fall","Выслушай продолжение."),
                       ("record","Дождись записи инспектора.")]],
    *[guide(id,"epilogue",id,title,"f:ch09-"+id,f("record"))
      for id,title in [("painting-end","Узнай судьбу картины."),("renault-end","Выслушай Рено."),
                       ("clara-end","Выслушай Клару."),("close","Верни письмо в архив.")]],
]

CHAPTER = ChapterModule(
    slug="ch09", number=9, previous="ch08", locations="Вилла, галерея",
    upgrade_saved=upgrade_full_game,
    puzzle_handlers=HANDLERS, visited_navigation=False,
    visuals={sid:dict(source_image=BASE+image, portrait=BASE+portrait,
                       landscape_hud=set(travel_ids), portrait_hud=set(travel_ids))
             for sid,image,portrait,travel_ids in [
                 ("ch09-approach","approach.webp","approach-portrait.webp",["ch09-enter"]),
                 ("ch09-waiting","gallery.webp","gallery-portrait.webp",["ch09-meeting","ch09-back"]),
                 ("ch09-meeting","meeting.webp","meeting-portrait.webp",["ch09-epilogue"]),
                 ("ch09-epilogue","gallery.webp","gallery-portrait.webp",["ch09-return"])]},
    visual_states={"ch09-meeting":[
        (tuple(p("final")),BASE+"interview.webp",BASE+"interview-portrait.webp"),
        (tuple(f("admission")),BASE+"record.webp",BASE+"record-portrait.webp")]},
    chapter=Chapter(id="ch09", story="Убийство на Ривьере", title="Развязка",
        description="Инспектор собирает участников в галерее. Сопоставь документы и показания, чтобы завершить расследование.",
        published=False, exploration_version=1, wait_seconds=0, rewards=[20,10,10],
        scenes=SCENES, puzzles=PUZZLES, notes=NOTES, items={}, guides=GUIDES,
        finish=f("close"), star_requirements=[p("final"),p("traces"),p("history")],
        tasks=[
            dict(id="ch09-main",title="Доказать основную разгадку",scene="ch09-meeting",done=p("final"),reward_star=0),
            dict(id="ch09-traces-task",title="Объяснить ложные следы",scene="ch09-meeting",done=p("traces"),optional=True,reward_star=1),
            dict(id="ch09-history-task",title="Восстановить хронологию",scene="ch09-meeting",done=p("history"),optional=True,reward_star=2)]))
