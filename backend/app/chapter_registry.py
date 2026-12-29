"""Discover only chXX/module.py under the installed, trusted chapter package."""
import importlib
import re
from functools import lru_cache
from pathlib import Path
from .chapter_contract import ChapterModule
from .chapter_identities import PLANNED_CHAPTERS

BUILTIN_PUZZLES = frozenset({
    "order", "code", "choice", "match", "cipher", "photo", "timetable",
    "plan", "seating", "evidence", "deduction",
})


def build_registry(package="app.chapters"):
    root = importlib.import_module(package)
    modules = {}
    ids = set()
    numbers = set()
    handlers = {}
    for path in sorted(Path(root.__file__).parent.iterdir()):
        match = re.fullmatch(r"ch(\d{2})", path.name)
        if not path.is_dir() or not match:
            continue
        if not (path / "module.py").is_file():
            raise ValueError(f"{path.name}: отсутствует module.py")
        spec = importlib.import_module(f"{package}.{path.name}.module").CHAPTER
        if not isinstance(spec, ChapterModule) or spec.number != int(match[1]) or not 1 <= spec.number <= 99:
            raise ValueError(f"{path.name}: неверный контракт главы")
        if not re.fullmatch(r"[a-z][a-z0-9-]*", spec.slug) or not spec.chapter.id:
            raise ValueError(f"{path.name}: неверный slug или ID")
        if spec.number in PLANNED_CHAPTERS:
            slug, chapter_id, previous, title = PLANNED_CHAPTERS[spec.number]
            if (spec.slug, spec.chapter.id, spec.previous, spec.chapter.title) != (slug, chapter_id, previous, title):
                raise ValueError(f"{path.name}: идентификаторы главы не совпадают с контрактом")
        if spec.slug in modules or spec.chapter.id in ids or spec.number in numbers:
            raise ValueError(f"{path.name}: повтор главы")
        if (spec.number == 1) != (spec.previous is None):
            raise ValueError(f"{path.name}: неверная предыдущая глава")
        for kind, handler in spec.puzzle_handlers.items():
            if not re.fullmatch(r"[a-z][a-z0-9-]*", kind) or kind in BUILTIN_PUZZLES or kind in handlers:
                raise ValueError(f"Повтор или неверный тип головоломки: {kind}")
            handlers[kind] = handler
        modules[spec.slug] = spec
        ids.add(spec.chapter.id)
        numbers.add(spec.number)
    for spec in modules.values():
        if spec.previous in modules and modules[spec.previous].number != spec.number - 1:
            raise ValueError(f"{spec.slug}: предыдущая глава должна идти непосредственно перед ней")
        for puzzle in spec.chapter.puzzles:
            if puzzle.kind not in BUILTIN_PUZZLES and puzzle.kind not in spec.puzzle_handlers:
                raise ValueError(f"{spec.slug}: неизвестный тип {puzzle.kind}")
    return dict(sorted(modules.items(), key=lambda item: item[1].number))


@lru_cache(maxsize=1)
def chapters():
    return build_registry()


def by_id(chapter_id):
    return next((spec for spec in chapters().values() if spec.chapter.id == chapter_id), None)
