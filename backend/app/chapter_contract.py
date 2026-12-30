"""Trusted chapter extension contracts. Request data never selects an import."""
from dataclasses import dataclass, field
from typing import Any, Callable
from pydantic import BaseModel
from .game_content import Chapter, Puzzle


@dataclass(frozen=True)
class PuzzleHandler:
    """A trusted validator and an explicit, typed public projection."""
    public_model: type[BaseModel]
    project: Callable[[Puzzle], BaseModel]
    validate: Callable[[Puzzle], None]
    check: Callable[[Puzzle, str | list[str] | None], bool]
    verified: Callable[[Puzzle, str | list[str] | None], dict[str, str]] | None = None
    reveal: Callable[[Puzzle, dict[str, str]], dict[str, Any]] | None = None
    feedback: Callable[[Puzzle, str | list[str] | None], str] | None = None


@dataclass(frozen=True)
class ChapterModule:
    slug: str
    number: int
    previous: str | None
    chapter: Chapter
    locations: str
    visuals: dict[str, dict[str, Any]] = field(default_factory=dict)
    visual_states: dict[str, list[tuple[tuple[str, ...], str, str]]] = field(default_factory=dict)
    puzzle_handlers: dict[str, PuzzleHandler] = field(default_factory=dict)
    visited_navigation: bool = True
    framed: bool = False
    hide_completed: frozenset[str] = frozenset()
    hide_found_after: dict[str, str] = field(default_factory=dict)
    object_labels: dict[str, str] = field(default_factory=dict)
    guide_goals: dict[str, str] = field(default_factory=dict)
    travel_goals: dict[str, str] = field(default_factory=dict)
    travel_hints: dict[str, list[str]] = field(default_factory=dict)
    waiting_guides: dict[str, tuple[str, str]] = field(default_factory=dict)
    admin_only: bool = False
    wait_override_env: str | None = None
    upgrade_saved: Callable[[Chapter, Chapter], Chapter] | None = None
    transition_requires: tuple[str, ...] = ()
    depart_message: str = "Следующая глава открыта"
