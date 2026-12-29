"""Synthetic chapters for isolated tests. Never imported by the application."""
from app.chapter_contract import ChapterModule
from app.chapter_identities import PLANNED_CHAPTERS
from app.game_content import Chapter, Scene, Hotspot, StoryWait


def fixture_chapter(number):
    slug, chapter_id, previous, title = PLANNED_CHAPTERS[number]
    main = f"clue-{number}"
    extra = f"extra-{number}"
    content = Chapter(id=chapter_id, story="Тестовая история", title=title,
        description="Изолированная проверка", published=True,
        wait_seconds=15, rewards=[7, 3, 2], items={}, notes={},
        scenes=[Scene(id=f"scene-{number}", title="Тестовая сцена",
            image=f"/chapters/{slug}/scene.webp", objects=[
                Hotspot(id=main, label="Главная улика", kind="inspect", rect=(.2,.2,.2,.2)),
                Hotspot(id=extra, label="Дополнительная улика", kind="inspect",
                        rect=(.6,.5,.2,.2), requires=["f:"+main])])],
        puzzles=[], finish=["f:"+main],
        star_requirements=[["f:"+main], ["f:"+extra], ["f:"+extra]],
        waits=[StoryWait(id="check", title="Проверка улики", starts=["f:"+main], seconds=30)])
    return ChapterModule(slug, number, previous, content, "Тестовая сцена",
                         transition_requires=("w:check",))


def install_test_chapters(numbers, integration=False, target=None):
    import importlib
    from dataclasses import replace
    from app import chapter_registry
    registry = dict(chapter_registry.chapters())
    if integration:
        registry = {slug: spec for slug, spec in registry.items() if spec.number <= 2}
    for number in numbers:
        if number not in PLANNED_CHAPTERS: raise ValueError("Invalid fixture chapter")
        spec = importlib.import_module(f"fixtures.chapters.ch{number:02}.module").CHAPTER
        registry[spec.slug] = spec
    if target is not None:
        slug = PLANNED_CHAPTERS[target][0]
        spec = registry.get(slug)
        if not spec: raise ValueError(f"Missing target chapter {slug}")
        # Simulate publication only in this private test process.
        registry[slug] = replace(spec, chapter=spec.chapter.model_copy(update={"published": True}))
    chapter_registry.chapters = lambda: dict(sorted(registry.items(), key=lambda entry: entry[1].number))
