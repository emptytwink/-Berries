"""Публичные документы и серверная проверка четырёх головоломок."""
from typing import Literal
from pydantic import BaseModel, ConfigDict
from ...chapter_contract import PuzzleHandler


class PublicData(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Document(PublicData):
    id: str
    title: str
    lines: list[str]
    context: str = ""


class Documents(PublicData):
    records: list[Document]
    sources: list[Document]


class Conclusion(PublicData):
    id: str
    label: str


class ProofData(Documents):
    conclusions: list[Conclusion]


class CodePiece(PublicData):
    id: str
    text: str


class Archive(PublicData):
    pieces: list[CodePiece]
    clues: list[str]


class Route(PublicData):
    places: list[str]
    times: list[str]
    note: list[str]


class Scrap(PublicData):
    id: str
    text: str
    left: int
    right: int


class Draft(PublicData):
    pieces: list[Scrap]


def project_as(model):
    def project(p):
        return model.model_validate(p.config["public"])
    return project


def validate_documents(p):
    data = Documents.model_validate(p.config["public"])
    ids = [d.id for d in data.records + data.sources]
    if len(ids) != len(set(ids)) or not isinstance(p.answer, list) or not set(p.answer) <= set(ids):
        raise ValueError("Проверь документы")


def validate_proof(p):
    data = ProofData.model_validate(p.config["public"])
    ids = [d.id for d in data.records + data.sources] + [c.id for c in data.conclusions]
    if len(ids) != len(set(ids)) or not isinstance(p.answer, list) or not set(p.answer) <= set(ids):
        raise ValueError("Проверь вывод и источники")


def validate_archive(p):
    data = Archive.model_validate(p.config["public"])
    ids = [s.id for s in data.pieces]
    if len(ids) != len(set(ids)) or len(p.answer) != 3 or not set(p.answer) <= set(ids):
        raise ValueError("Проверь части номера")


def validate_draft(p):
    data = Draft.model_validate(p.config["public"])
    ids = [s.id for s in data.pieces]
    if len(ids) != len(set(ids)) or sorted(ids) != sorted(p.answer):
        raise ValueError("Проверь фрагменты")


def validate_route(p):
    data = Route.model_validate(p.config["public"])
    if len(data.places) != len(data.times) or len(p.answer) != len(data.times):
        raise ValueError("Проверь маршрут")


def ordered(p, answer):
    return isinstance(answer, list) and answer == p.answer


def selection(p, answer):
    return (isinstance(answer, list) and all(isinstance(a, str) for a in answer) and len(answer) == len(set(answer))
            and isinstance(p.answer, list) and set(answer) == set(p.answer))


HANDLERS = {
    "ch03-ledger": PuzzleHandler(Documents, project_as(Documents), validate_documents, ordered),
    "ch03-proof": PuzzleHandler(ProofData, project_as(ProofData), validate_proof, selection),
    "ch03-archive-code": PuzzleHandler(Archive, project_as(Archive), validate_archive, ordered),
    "ch03-draft": PuzzleHandler(Draft, project_as(Draft), validate_draft, ordered),
    "ch03-route": PuzzleHandler(Route, project_as(Route), validate_route, ordered),
}
