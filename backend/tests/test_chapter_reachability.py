import pytest
from app.game_content import Chapter, Scene, Hotspot
from app.game_engine import validate_chapter


def chapter(exit_requires=(), destination_requires=(), exit_grants=()):
    return Chapter(id="test", story="Тест", title="Тест", description="Тест", items={}, notes={},
        scenes=[Scene(id="start", title="Начало", image="/game-train.webp", objects=[
            Hotspot(id="exit", label="Выход", kind="travel", rect=(.1,.1,.2,.2),
                    destination="next", requires=list(exit_requires), grants=list(exit_grants))]),
            Scene(id="next", title="Дальше", image="/game-train.webp", requires=list(destination_requires), objects=[
                Hotspot(id="clue", label="Улика", kind="inspect", rect=(.1,.1,.2,.2))])],
        puzzles=[], finish=["f:clue"], star_requirements=[["f:clue"]]*3)


def test_travel_is_required_and_does_not_grant_a_token():
    validate_chapter(chapter())
    with pytest.raises(ValueError, match="недостижим"):
        validate_chapter(chapter(exit_requires=["f:exit"]))
    with pytest.raises(ValueError, match="недостижим"):
        validate_chapter(chapter(destination_requires=["f:exit"], exit_grants=["f:exit"]))


def test_disconnected_scene_is_rejected_even_without_requirements():
    content = chapter()
    content.scenes[0].objects = []
    with pytest.raises(ValueError, match="недостижим"):
        validate_chapter(content)
