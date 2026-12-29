"""Публичные документы и проверка перемещений складских грузов."""
from collections import deque
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field
from ...chapter_contract import PuzzleHandler


class Public(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Document(Public):
    id: str
    number: str
    date: str
    title: str
    author: str
    section: str
    receipt: str
    recipient: str = ""
    signature: str = ""


class Documents(Public):
    mode: Literal["ledger", "issue", "signature", "similar"]
    reference: Document
    records: list[Document]
    receipts: list[Document] = []
    conclusions: list[str] = []


class Cargo(Public):
    id: str
    axis: Literal["h", "v"]
    length: int = Field(ge=2, le=3)
    x: int = Field(ge=0, le=5)
    y: int = Field(ge=0, le=5)


class Board(Public):
    size: int = Field(ge=5, le=6)
    pieces: list[Cargo]
    target: str


class CargoData(Public):
    levels: list[Board] = Field(min_length=1, max_length=4)


def cells(piece, position):
    x, y = (position, piece.y) if piece.axis == "h" else (piece.x, position)
    return {(x + i, y) if piece.axis == "h" else (x, y + i) for i in range(piece.length)}


def initial(board):
    return tuple(p.x if p.axis == "h" else p.y for p in board.pieces)


def valid_state(board, state):
    occupied = set()
    if len(state) != len(board.pieces): return False
    for p, pos in zip(board.pieces, state):
        area = cells(p, pos)
        if any(x < 0 or y < 0 or x >= board.size or y >= board.size for x, y in area) or occupied & area:
            return False
        occupied |= area
    return True


def move(board, state, index, position):
    if not valid_state(board, state) or not 0 <= index < len(state): return None
    if position == state[index] or not 0 <= position < board.size: return None
    step = 1 if position > state[index] else -1
    for pos in range(state[index] + step, position + step, step):
        candidate = state[:index] + (pos,) + state[index + 1:]
        if not valid_state(board, candidate): return None
    return state[:index] + (position,) + state[index + 1:]


def goal(board, state):
    i = next((i for i, p in enumerate(board.pieces) if p.id == board.target), -1)
    return i >= 0 and state[i] + board.pieces[i].length == board.size


def has_solution(board):
    start = initial(board)
    if not valid_state(board, start): return False
    queue, seen = deque([start]), {start}
    while queue:
        state = queue.popleft()
        if goal(board, state): return True
        for i in range(len(state)):
            for pos in range(board.size):
                nxt = move(board, state, i, pos)
                if nxt is not None and nxt not in seen:
                    seen.add(nxt)
                    queue.append(nxt)
    return False


def replay(board, moves):
    state = initial(board)
    if not valid_state(board, state): return False
    indexes = {p.id: i for i, p in enumerate(board.pieces)}
    for entry in moves:
        if not isinstance(entry, str) or ":" not in entry: return False
        name, pos = entry.split(":", 1)
        if name not in indexes or len(pos) != 1 or pos not in "012345": return False
        state = move(board, state, indexes[name], int(pos))
        if state is None: return False
    return goal(board, state)


def project(model):
    return lambda p: model.model_validate(p.config["public"])


def project_documents(p):
    data = Documents.model_validate(p.config["public"])
    if data.mode in ("ledger", "similar"):
        data = data.model_copy(deep=True)
        for record in data.records:
            record.recipient = ""
            record.signature = ""
    return data


def validate_documents(p):
    data = Documents.model_validate(p.config["public"])
    ids = [r.id for r in data.records + data.receipts]
    if len(ids) != len(set(ids)) or not isinstance(p.answer, list) or not p.answer:
        raise ValueError("Повтор документа или пустой ответ")
    if p.answer[0] not in {r.id for r in data.records}:
        raise ValueError("Нет записи для ответа")


def check_documents(p, answer):
    if not isinstance(answer, list) or not all(isinstance(a, str) for a in answer): return False
    if not isinstance(p.answer, list) or not answer: return False
    mode = p.config["public"]["mode"]
    if mode in ("ledger", "similar"):
        return answer[0] == p.answer[0] and len(answer) == len(set(answer)) and set(answer[1:]) == set(p.answer[1:])
    return answer == p.answer


def validate_cargo(p):
    data = CargoData.model_validate(p.config["public"])
    for board in data.levels:
        ids = [c.id for c in board.pieces]
        target = next((c for c in board.pieces if c.id == board.target), None)
        if (len(ids) != len(set(ids)) or not target or target.axis != "h" or target.y != 2
                or not has_solution(board)):
            raise ValueError("Некорректное или нерешаемое поле")


def check_cargo(p, answer):
    if not isinstance(answer, list) or len(answer) > 500 or not all(isinstance(a, str) for a in answer): return False
    levels = CargoData.model_validate(p.config["public"]).levels
    groups = [[]]
    for entry in answer:
        if entry == "|": groups.append([])
        else: groups[-1].append(entry)
    return len(groups) == len(levels) and all(replay(b, m) for b, m in zip(levels, groups))


HANDLERS = {
    "ch05-documents": PuzzleHandler(Documents, project_documents, validate_documents, check_documents),
    "ch05-cargo-grid": PuzzleHandler(CargoData, project(CargoData), validate_cargo, check_cargo),
}

