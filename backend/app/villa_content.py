"""Published second chapter. All narrative facts are observations, not accusations."""
from .game_content import Chapter, GuideStep, Task, obj, scene, puzzle
from .villa_plan import public_plan

def build_villa():
    def guide(id,scene_id,target,goal,hints,done,requires=(),unless=()):
        return GuideStep(id=id,scene=scene_id,target=target,goal=goal,hints=hints,
                         done=[done],requires=list(requires),unless=list(unless))
    scenes=[
        scene("villa-entrance","Вход на виллу",[
            obj("villa-invite","Приглашение",(.60,.76,.19,.09),"inspect",detail=True,
                grants=["n:v-invite"],message="Артур Верне приглашает гостей на вечерний показ в своей вилле. 18 сентября 1932 года."),
            obj("villa-enter","Войти в холл",(.39,.15,.25,.52),"travel",destination="villa-hall",
                requires=["f:villa-invite"],locked_hint="Сначала прочитай приглашение.")
        ]),
        scene("villa-hall","Холл виллы",[
            obj("villa-morel","Морель",(.11,.23,.13,.56),"talk",choices=[
                {"id":"show","text":"Где состоится показ картины?","grants":["n:v-morel","n:v-ready"],
                 "reply":"Морель кланяется. Показ «Вечерней бухты» назначен в галерее. План прохода лежит на столе."},
                {"id":"ready","text":"Когда зал был готов?","requires":["f:villa-morel"],
                 "grants":["n:v-ready"],"reply":"Зал показа я объявил готовым, когда свет над «Вечерней бухтой» уже проверили. Напитки принесли позже. В столовой о готовности объявляли отдельно."}
            ]),
            obj("villa-plan","Разорванный план виллы",(.37,.73,.43,.18),"puzzle",puzzle="villa-plan-puzzle",
                requires=["f:villa-morel"],grants=["n:v-plan"]),
            obj("villa-seating","Шкатулка с приглашениями",(.50,.45,.04,.05),"puzzle",puzzle="villa-seating-puzzle",
                requires=["f:villa-morel"],grants=["n:v-seating"]),
            obj("villa-log","Журнал подготовки",(.30,.69,.07,.08),"puzzle",puzzle="villa-log-puzzle",
                requires=["f:villa-morel"],grants=["n:v-log"]),
            obj("villa-archive","Опись под планом",(.42,.78,.10,.08),"puzzle",puzzle="villa-archive-puzzle",
                requires=["f:villa-note","f:villa-mark"],grants=["n:v-archive"]),
            obj("villa-hall-corridor","В коридор",(.80,.17,.17,.39),"travel",destination="villa-corridor",
                requires=["p:villa-plan-puzzle"],locked_hint="Восстанови план на столе.")
        ],requires=["f:villa-invite"]),
        scene("villa-corridor","Коридор виллы",[
            obj("villa-corridor-hall","В холл",(.00,.18,.16,.60),"travel",destination="villa-hall"),
            obj("villa-corridor-gallery","В галерею",(.43,.18,.17,.42),"travel",destination="villa-gallery")
        ],requires=["p:villa-plan-puzzle"]),
        scene("villa-gallery","Галерея Верне",[
            obj("villa-gallery-fall","Опрокинутый стул",(.00,.48,.21,.29),"inspect",detail=True,
                grants=["n:v-fall"],message="Верне упал рядом с опрокинутым стулом. Морель зовёт инспектора. Причина падения пока неизвестна."),
            obj("villa-inspector","Инспектор в тёмном костюме",(.42,.16,.085,.40),"talk",requires=["f:villa-gallery-fall"],choices=[
                {"id":"report","text":"Сообщить о падении","grants":["n:v-inspector"],
                 "reply":"Инспектор берёт расследование на себя и разрешает осмотреть документы, не трогая обстановку."}
            ]),
            obj("villa-folder","Папка картины",(.48,.61,.24,.14),"inspect",detail=True,
                requires=["f:villa-inspector"],grants=["n:v-folder"],
                message="В папке «Вечерней бухты» пустует место для документа. Под клапаном виден край сложенной бумаги."),
            obj("villa-note","Записка под клапаном",(.59,.64,.08,.08),"pick",detail=True,
                requires=["f:villa-folder"],grants=["i:v-note","n:v-note"],
                message="На записке рукой Верне: «Проверьте старую опись»."),
            obj("villa-mark","След снятой рамки",(.81,.06,.17,.27),"inspect",detail=True,
                requires=["f:villa-inspector"],grants=["n:v-mark"],
                message="Между верхними креплениями 48 см. От каждого крепления до бокового края было по 6 см. Высота рамки на 20 см меньше её ширины."),
            obj("villa-filecheck","Сверка папки",(.48,.61,.24,.14),"puzzle",puzzle="villa-file-puzzle",
                requires=["p:villa-archive-puzzle","f:villa-note"],grants=["n:v-file"]),
            obj("villa-delorme","Позвать Делорма",(.42,.16,.085,.40),"talk",
                requires=["f:villa-note","f:villa-mark","p:villa-file-puzzle"],choices=[
                {"id":"alibi","text":"Где вы были во время показа?","grants":["n:v-delorme"],
                 "reply":"Делорм говорит, что с 21:40 до 22:15 находился у входа и в галерею не заходил. Его слова ещё предстоит проверить."}
            ]),
            obj("villa-alibi","Журнал входа",(.30,.60,.09,.08),"puzzle",puzzle="villa-alibi-puzzle",
                requires=["f:villa-delorme"],grants=["n:v-alibi"]),
            obj("villa-hand","Передать записку инспектору",(.42,.16,.085,.40),"use",uses="v-note",
                requires=["f:villa-delorme","f:villa-note","f:villa-mark","p:villa-alibi-puzzle"],
                grants=["n:v-handed"],message="Инспектор принимает записку и обещает сверить её со старой описью."),
            obj("villa-gallery-corridor","В коридор",(.54,.18,.10,.39),"travel",destination="villa-corridor")
        ],requires=["p:villa-plan-puzzle"])
    ]
    puzzles=[
        puzzle("villa-plan-puzzle","plan","План виллы",
               "Гости собираются в холле. Из холла через коридор пройдите в галерею.",[],
               ["Обрати внимание на линии стен и дверей.",
                "Сравни края соседних фрагментов и наружную рамку.",
                "Заполни сетку целиком. Стены и дверные проёмы на стыках должны совпасть."],
               plan=public_plan()),
        puzzle("villa-seating-puzzle","seating","Рассадка гостей",
               "Верне во главе стола. Клара справа от Верне. Рено напротив Клары.",
               ["Верне","Клара","Рено"],
               ["Представь себя на месте хозяина.",
                "Правая рука Верне указывает на место Клары.",
                "Рено занимает место напротив Клары."],
               options=["Клара","Рено","Верне"],rows=["Во главе","Справа от Верне","Слева от Верне"]),
        puzzle("villa-log-puzzle","evidence","Журнал подготовки",
               "Найди объявление о готовности зала показа и запись, подтверждающую порядок проверки света. Свяжи их с выводом по показаниям Мореля.",
               ["21:40 — объявлена готовность зала показа","21:35 — проверен свет над «Вечерней бухтой»",
                "К объявлению свет уже проверили, напитки подали позже."],
               ["В журнале есть два объявления о готовности разных помещений.",
                "Морель говорил о зале показа, свете над картиной и подаче напитков.",
                "Сравни время проверки света, объявления и подачи напитков."],
               supporting_record=True,
               testimony="Морель: «Зал показа я объявил готовым, когда свет над “Вечерней бухтой” уже проверили. Напитки принесли позже. В столовой о готовности объявляли отдельно».",
               error_message="Записи и вывод пока не согласуются с показаниями Мореля.",
               rows=["21:10 — проверены свечи","21:20 — завершена сервировка","21:30 — открыты двери",
                     "21:35 — проверен свет над «Вечерней бухтой»","21:40 — объявлена готовность зала показа",
                     "21:45 — проверен свет в столовой","21:50 — объявлена готовность столовой",
                     "21:55 — поданы напитки","22:15 — вызван инспектор"],
               evidence=["К объявлению свет уже проверили, напитки подали позже.",
                         "Свет над картиной проверили после объявления.",
                         "К объявлению напитки уже подали."]),
        puzzle("villa-archive-puzzle","deduction","Старая опись рам",
               "Сопоставь след на стене с описью. Замеры записаны в блокноте в заметке о следе рамки.",
               ["60","40","R-12"],
               ["Сравни расстояние между креплениями с полной шириной.",
                "К 48 см нужно прибавить оба боковых отступа.",
                "Сравни полученные ширину и высоту со строками описи."],
               sources=["Опись мастерской. Размеры указаны как ширина × высота в сантиметрах.",
                        "R-18 · 58 × 40 · новый № G-2",
                        "R-21 · 60 × 42 · новый № G-7",
                        "R-12 · 60 × 40 · новый № G-4",
                        "R-26 · 72 × 48 · новый № G-6"],
               questions=[
                   {"text":"Какова полная ширина рамки в сантиметрах?","input":"number"},
                   {"text":"Какова её высота в сантиметрах?","input":"number"},
                   {"text":"Какой старый номер соответствует следу?","options":["R-21","R-18","R-26","R-12"]}],
               error_message="Размеры и номер пока не согласуются. Проверь оба отступа и разницу высот."),
        puzzle("villa-file-puzzle","deduction","Сверка папки картины",
               "Используй новый номер из описи и сравни лист выдачи с состоянием папки.",
               ["G-4","21:28","16","После объявления готовности"],
               ["Новый номер указан рядом со старым в описи.",
                "У одного номера есть оригинал и копия. Сравни их время.",
                "Сопоставь время копии с объявлением готовности зала."],
               sources=["Лист выдачи · 21:28 — G-4, оригинал",
                        "Лист выдачи · 21:42 — G-7, копия",
                        "Лист выдачи · 21:56 — G-4, копия",
                        "Лист выдачи · 22:03 — G-2, оригинал",
                        "Папка: место оригинала пусто. На копии цела печать с отметкой 21:56.",
                        "Журнал подготовки: зал показа объявлен готовым в 21:40."],
               questions=[
                   {"text":"Какой номер нужно искать в листе выдачи?","options":["G-2","G-7","G-4","G-6"]},
                   {"text":"Во сколько выдали оригинал этой записи?","input":"time"},
                   {"text":"Сколько минут прошло от объявления готовности до отметки на копии?","input":"number"},
                   {"text":"Когда появилась копия в папке относительно объявления?","options":["До объявления готовности","После объявления готовности","В момент объявления"]}],
               error_message="Проверь номер по описи, затем сравни отметки оригинала и копии."),
        puzzle("villa-alibi-puzzle","deduction","Время у входа",
               "Проверь слова Делорма по журналу входа. Отдели противоречие в показаниях от вывода о причине падения.",
               ["21:42","21:52","21:47 — Делорм в галерее","Присутствие не доказывает причину падения"],
               ["Делорм утверждает, что всё время был у входа.",
                "Учти четыре минуты пути до галереи.",
                "Отметка в галерее противоречит словам Делорма, но не объясняет падение."],
               sources=["Делорм: «С 21:40 до 22:15 я оставался у входа. В галерею не заходил».",
                        "Журнал · 21:38 — Делорм у входа, отметка швейцара.",
                        "Журнал · 21:47 — Делорм в галерее, подпись швейцара.",
                        "Журнал · 21:56 — Делорм у входа, отметка швейцара.",
                        "От входа до галереи пешком 4 минуты в одну сторону."],
               questions=[
                   {"text":"Когда он мог впервые дойти до галереи после отметки 21:38?","input":"time"},
                   {"text":"Во сколько самое позднее он должен был уйти из галереи, чтобы быть у входа в 21:56?","input":"time"},
                   {"text":"Какая запись прямо противоречит его словам?","options":["21:38 — Делорм у входа","21:56 — Делорм у входа","21:47 — Делорм в галерее"]},
                   {"text":"Какой вывод подтверждают записи?","options":["Делорм вызвал падение","Присутствие не доказывает причину падения","Делорм не мог дойти до галереи"]}],
               error_message="Сравни время пути, отметку в галерее и пределы того, что доказывает журнал.")
    ]
    return Chapter(id="belmor-2",story="Убийство на Ривьере",title="Ужин без хозяина",
        description="Вечер 18 сентября 1932 года. На вилле Артура Верне должен состояться показ «Вечерней бухты».",
        wait_seconds=72000,rewards=[20,10,10],exploration_version=3,
        star_requirements=[["p:villa-plan-puzzle","f:villa-gallery-fall","f:villa-note","f:villa-mark",
                            "f:villa-delorme","f:villa-hand"],["p:villa-seating-puzzle"],["p:villa-log-puzzle"]],
        items={"v-note":{"name":"Записка Верне","description":"«Проверьте старую опись»."}},
        notes={"v-invite":"Приглашение Верне на показ 18 сентября 1932 года.",
               "v-morel":"Морель: показ «Вечерней бухты» назначен в галерее.",
               "v-ready":"Морель: свет над картиной проверили до объявления готовности зала, напитки подали позже.",
               "v-plan":"План восстановлен. Из холла в галерею ведёт коридор.",
               "v-fall":"Верне упал рядом с опрокинутым стулом. Инспектор начал расследование.",
               "v-inspector":"Инспектор разрешил осмотреть документы.",
               "v-folder":"В папке «Вечерней бухты» пустует место для документа.",
               "v-note":"Записка Верне: «Проверьте старую опись».",
               "v-mark":"На стене след рамки. Между креплениями 48 см, боковые отступы по 6 см. Высота рамки на 20 см меньше ширины.",
               "v-archive":"След соответствует раме R-12, в новой описи G-4.",
               "v-file":"Оригинал G-4 выдали в 21:28, копия отмечена в 21:56, после объявления готовности зала.",
               "v-alibi":"Журнал отмечает Делорма в галерее в 21:47. Это противоречит его словам, но не устанавливает причину падения.",
               "v-delorme":"Делорм утверждает, что с 21:40 до 22:15 был у входа. Это пока не проверено.",
               "v-handed":"Записка передана инспектору. Он проверит старую опись.",
               "v-seating":"Рассадка восстановлена. Она помогает понять порядок ужина.",
               "v-log":"В журнале свет над картиной проверили в 21:35, зал показа объявили готовым в 21:40."},
        scenes=scenes,puzzles=puzzles,finish=["f:villa-hand"],
        tasks=[
            Task(id="v-main",title="Осмотреть галерею",scene="villa-gallery",
                 description="Найди записку и передай её инспектору.",done=["f:villa-hand"],reward_star=0),
            Task(id="v-seat",title="Рассадка гостей",scene="villa-hall",requires=["f:villa-morel"],
                 done=["p:villa-seating-puzzle"],optional=True,reward_star=1),
            Task(id="v-log",title="Журнал подготовки",scene="villa-hall",requires=["f:villa-morel"],
                 done=["p:villa-log-puzzle"],optional=True,reward_star=2),
            Task(id="v-archive",title="Сверка старой описи",scene="villa-hall",requires=["f:villa-note","f:villa-mark"],
                 done=["p:villa-archive-puzzle","p:villa-file-puzzle","p:villa-alibi-puzzle"])],
        guides=[
            guide("v-invite","villa-entrance","villa-invite","Прочитай приглашение у входа.",
                  ["Осмотрись у дверей.","На каменном парапете лежит конверт.","Коснись приглашения на парапете."],"f:villa-invite"),
            guide("v-morel","villa-hall","villa-morel","Спроси Мореля о показе.",
                  ["В холле тебя встречают.","Поговори с управляющим у лестницы.","Коснись Мореля и спроси о показе."],"f:villa-morel",["f:villa-invite"]),
            guide("v-plan","villa-hall","villa-plan","Восстанови план на столе.",
                  ["Поищи схему прохода.","План лежит на столе перед лестницей.","Совмести стены и двери на сетке."],"p:villa-plan-puzzle",["f:villa-morel"]),
            guide("v-fall","villa-gallery","villa-gallery-fall","Осмотри место падения.",
                  ["Осмотрись в галерее.","Слева виден опрокинутый стул.","Коснись стула рядом с Верне."],"f:villa-gallery-fall",["p:villa-plan-puzzle"]),
            guide("v-inspector","villa-gallery","villa-inspector","Сообщи инспектору о падении.",
                  ["Инспектор в тёмном костюме держит шляпу.","Поговори с инспектором.","Коснись человека в тёмном костюме."],"f:villa-inspector",["f:villa-gallery-fall"]),
            guide("v-folder","villa-gallery","villa-folder","Осмотри папку на столе.",
                  ["Проверь документы в галерее.","Папка лежит на письменном столе.","Открой папку и осмотри её клапан."],"f:villa-folder",["f:villa-inspector"]),
            guide("v-note","villa-gallery","villa-note","Достань записку из папки.",
                  ["Под клапаном видна бумага.","Записка лежит в открытой папке.","Коснись сложенной бумаги в папке."],"f:villa-note",["f:villa-folder"]),
            guide("v-mark","villa-gallery","villa-mark","Осмотри след рамки на стене.",
                  ["Обрати внимание на стены.","Рядом с картиной виден светлый прямоугольник.","Коснись следа от рамки."],"f:villa-mark",["f:villa-note"]),
            guide("v-archive","villa-hall","villa-archive","Сверь замеры рамки со старой описью в холле.",
                  ["Морель хранит опись в холле.","Вернись к столу в холле.","Открой опись под планом на столе."],
                  "p:villa-archive-puzzle",["f:villa-note","f:villa-mark"],["f:villa-delorme","f:villa-hand"]),
            guide("v-file","villa-gallery","villa-filecheck","Сверь лист выдачи с папкой картины.",
                  ["Новый номер есть в старой описи.","Вернись к папке на столе в галерее.","Коснись папки и сверь записи."],
                  "p:villa-file-puzzle",["p:villa-archive-puzzle"],["f:villa-delorme","f:villa-hand"]),
            guide("v-delorme","villa-gallery","villa-delorme","Попроси инспектора позвать Делорма.",
                  ["Инспектор ждёт в галерее.","Коснись человека со шляпой в руке, чтобы позвать Делорма.","Спроси Делорма, где он был во время показа."],"f:villa-delorme",["p:villa-file-puzzle"]),
            guide("v-alibi","villa-gallery","villa-alibi","Проверь показания Делорма по журналу входа.",
                  ["Журнал лежит на столе в галерее.","Сравни время пути и отметки швейцара.","Открой журнал рядом с папкой."],
                  "p:villa-alibi-puzzle",["f:villa-delorme"],["f:villa-hand"]),
            guide("v-hand","villa-gallery","villa-hand","Передай записку инспектору.",
                  ["Инспектор ждёт в галерее.","Передай найденную записку.","Выбери записку из инвентаря у инспектора."],"f:villa-hand",["p:villa-alibi-puzzle"])
        ])


def upgrade_villa(ch, base):
    """Add the investigation to previously saved chapter content without replacing other edits."""
    if ch.exploration_version>=3:
        return ch
    ch=ch.model_copy(deep=True)
    original_objects={"villa-inspector","villa-mark","villa-delorme","villa-hand"}
    additions={"villa-archive","villa-filecheck","villa-alibi"}
    base_scenes={s.id:s for s in base.scenes}
    for scene in ch.scenes:
        reference=base_scenes.get(scene.id)
        if not reference: continue
        authored={o.id:o for o in reference.objects}
        scene.objects=[authored[o.id].model_copy(deep=True) if o.id in original_objects and o.id in authored else o
                       for o in scene.objects]
        present={o.id for o in scene.objects}
        scene.objects.extend(o.model_copy(deep=True) for o in reference.objects if o.id in additions-present)
    for collection in ("puzzles","tasks"):
        existing=getattr(ch,collection)
        ids={entry.id for entry in existing}
        existing.extend(entry.model_copy(deep=True) for entry in getattr(base,collection) if entry.id not in ids)
    # Keep authored guide order for the revised route and retain any custom guides.
    reference_ids={g.id for g in base.guides}
    ch.guides=[g.model_copy(deep=True) for g in base.guides]+[g for g in ch.guides if g.id not in reference_ids]
    for key in ("v-mark","v-archive","v-file","v-alibi"):
        ch.notes[key]=base.notes[key]
    ch.exploration_version=3
    return ch
