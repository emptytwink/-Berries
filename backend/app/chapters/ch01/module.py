"""Compatibility adapter for the original first chapter."""
from ...chapter_contract import ChapterModule
from ...game_content import CONTENT, SCENE_VISUALS, upgrade_exploration

CHAPTER = ChapterModule(
    slug="belmor", number=1, previous=None, chapter=CONTENT,
    locations="Купе, вокзал, отель, номер",
    visuals={s.id: {**SCENE_VISUALS[s.id], "source_image":s.image} for s in CONTENT.scenes if s.id in SCENE_VISUALS},
    visited_navigation=False,
    depart_message="Путь на виллу открыт",
    object_labels={"train-exit":"Выйти на платформу"},
    upgrade_saved=lambda saved, base: upgrade_exploration(saved),
    guide_goals={"train-table":"Осмотри столик у окна.","hotel-counter":"Осмотри стойку регистрации.",
                 "room-desk":"Осмотри письменный стол."},
    travel_goals={"station":"Выйди из поезда на платформу.","hotel":"Перейди к гранд-отелю.",
                  "room":"Поднимись в номер.","train":"Вернись к поезду."},
    travel_hints={"train-exit":["Выйди из поезда на платформу.","Кнопка «Выйти на платформу» находится под меню.",
                                "Нажми «Выйти на платформу»."]},
    waiting_guides={"secret":("receipt","Лоран ищет квитанцию с отметками о гостях и передаче ключа. Пока осмотри номер.")},
)
