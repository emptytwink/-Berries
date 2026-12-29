"""Compatibility adapter for the original villa chapter."""
from ...chapter_contract import ChapterModule
from ...game_content import SCENE_VISUALS
from ...villa_content import build_villa, upgrade_villa

_content = build_villa()
CHAPTER = ChapterModule(
    slug="villa", number=2, previous="belmor", chapter=_content,
    locations="Вилла, галерея",
    visuals={s.id: {**SCENE_VISUALS[s.id], "source_image":s.image} for s in _content.scenes if s.id in SCENE_VISUALS},
    framed=True,
    hide_completed=frozenset({"villa-inspector", "villa-delorme"}),
    hide_found_after={"villa-folder": "villa-note"},
    travel_goals={"villa-hall":"Войди в холл.","villa-corridor":"Пройди в коридор.",
                  "villa-gallery":"Войди в галерею."},
    wait_override_env="VILLA_WAIT_SECONDS",
    upgrade_saved=upgrade_villa,
)
