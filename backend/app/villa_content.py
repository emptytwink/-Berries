"""Published second chapter. All narrative facts are observations, not accusations."""
from .game_content import Chapter, GuideStep, Task, obj, scene, puzzle
from .villa_plan import public_plan

def build_villa():
    def guide(id,scene_id,target,goal,hints,done,requires=()):
        return GuideStep(id=id,scene=scene_id,target=target,goal=goal,hints=hints,
                         done=[done],requires=list(requires))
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
            obj("villa-inspector","Инспектор у двери",(.43,.17,.10,.29),"talk",requires=["f:villa-gallery-fall"],choices=[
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
                message="На стене светлый прямоугольник и следы креплений. Здесь висела рамка. Это ещё ничего не говорит о виновнике."),
            obj("villa-delorme","Делорм у двери",(.43,.17,.10,.29),"talk",
                requires=["f:villa-note","f:villa-mark"],choices=[
                {"id":"alibi","text":"Где вы были во время показа?","grants":["n:v-delorme"],
                 "reply":"Делорм говорит, что с 21:40 до 22:15 находился у входа и в галерею не заходил. Его слова ещё предстоит проверить."}
            ]),
            obj("villa-hand","Передать записку инспектору",(.43,.17,.10,.29),"use",uses="v-note",
                requires=["f:villa-delorme","f:villa-note","f:villa-mark"],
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
                         "К объявлению напитки уже подали."])
    ]
    return Chapter(id="belmor-2",story="Убийство на Ривьере",title="Ужин без хозяина",
        description="Вечер 18 сентября 1932 года. На вилле Артура Верне должен состояться показ «Вечерней бухты».",
        wait_seconds=72000,rewards=[20,10,10],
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
               "v-mark":"На стене остался след снятой рамки.",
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
                 done=["p:villa-log-puzzle"],optional=True,reward_star=2)],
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
                  ["У двери появился инспектор.","Поговори с инспектором.","Коснись человека у двери и сообщи о падении."],"f:villa-inspector",["f:villa-gallery-fall"]),
            guide("v-folder","villa-gallery","villa-folder","Осмотри папку на столе.",
                  ["Проверь документы в галерее.","Папка лежит на письменном столе.","Открой папку и осмотри её клапан."],"f:villa-folder",["f:villa-inspector"]),
            guide("v-note","villa-gallery","villa-note","Достань записку из папки.",
                  ["Под клапаном видна бумага.","Записка лежит в открытой папке.","Коснись сложенной бумаги в папке."],"f:villa-note",["f:villa-folder"]),
            guide("v-mark","villa-gallery","villa-mark","Осмотри след рамки на стене.",
                  ["Обрати внимание на стены.","Рядом с картиной виден светлый прямоугольник.","Коснись следа от рамки."],"f:villa-mark",["f:villa-note"]),
            guide("v-delorme","villa-gallery","villa-delorme","Выслушай Делорма у двери.",
                  ["У двери ждёт посредник.","Спроси Делорма, где он был.","Коснись Делорма и спроси о времени показа."],"f:villa-delorme",["f:villa-note","f:villa-mark"]),
            guide("v-hand","villa-gallery","villa-hand","Передай записку инспектору.",
                  ["Инспектор ждёт у двери.","Передай найденную записку.","Выбери записку из инвентаря у инспектора."],"f:villa-hand",["f:villa-delorme"])
        ])
