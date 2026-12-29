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


def shortest_solution(board):
    start = initial(board)
    if not valid_state(board, start): return None
    masks = []
    for piece in board.pieces:
        masks.append([sum(1 << (y * board.size + x) for x, y in cells(piece, pos))
                      if all(0 <= x < board.size and 0 <= y < board.size for x, y in cells(piece, pos))
                      else 0 for pos in range(board.size)])
    target = next((i for i, p in enumerate(board.pieces) if p.id == board.target), -1)
    if target < 0: return None
    queue, parent = deque([start]), {start: None}
    while queue:
        state = queue.popleft()
        if goal(board, state):
            path = []
            while parent[state] is not None:
                previous, index, pos = parent[state]
                path.append(board.pieces[index].id + ":" + str(pos))
                state = previous
            return list(reversed(path))
        occupied = 0
        for i, pos in enumerate(state): occupied |= masks[i][pos]
        for i, pos in enumerate(state):
            other = occupied ^ masks[i][pos]
            for step in (-1, 1):
                nxt = pos + step
                while 0 <= nxt < board.size and masks[i][nxt] and not masks[i][nxt] & other:
                    candidate = state[:i] + (nxt,) + state[i+1:]
                    if candidate not in parent:
                        parent[candidate] = (state, i, nxt)
                        queue.append(candidate)
                    nxt += step
    return None


def has_solution(board):
    return shortest_solution(board) is not None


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


SIGNATURE_TRAITS = {
    "Henri Delorme": ("right", "wide", "long"),
    "J. Moreau": ("left", "narrow", "none"),
    "L. Vallier": ("right", "narrow", "short"),
    "P. Morin": ("upright", "wide", "none"),
    "L. Renaud": ("left", "wide", "short"),
    "M. Vallier": ("upright", "narrow", "long"),
    "J. Faure": ("left", "narrow", "short"),
    "P. Moreau": ("right", "wide", "none"),
}
SIGNATURE_FEATURES = ("slant", "loop", "underline")
SIGNATURE_VALUES = ("right", "wide", "long")

def signature_traits(doc):
    return SIGNATURE_TRAITS.get(doc.signature, ())

def check_documents(p, answer):
    if not isinstance(answer, list) or not all(isinstance(a, str) for a in answer): return False
    if not isinstance(p.answer, list) or not answer: return False
    mode = p.config["public"]["mode"]
    data = Documents.model_validate(p.config["public"])
    if mode == "signature":
        if len(answer) != 6: return False
        record = next((r for r in data.records if r.id == answer[0]), None)
        receipt = next((r for r in data.receipts if r.id == answer[1]), None)
        if not record or not receipt: return False
        keys = ("number", "date", "recipient", "receipt", "title", "author", "section")
        if any(getattr(record, k) != getattr(data.reference, k) for k in ("number", "date", "title", "author", "section", "receipt")):
            return False
        if any(getattr(record, k) != getattr(receipt, k) for k in keys): return False
        a, b = signature_traits(record), signature_traits(receipt)
        if not a or not b or record.signature != receipt.signature: return False
        observed = ["same" if x == y else "different" for x, y in zip(a, b)]
        return answer[2:5] == observed and answer[5] == "0" and record.id == p.answer[0]
    if mode in ("ledger", "similar"):
        return answer[0] == p.answer[0] and len(answer) == len(set(answer)) and set(answer[1:]) == set(p.answer[1:])
    if mode == "issue":
        return (len(answer) == 5 and answer[0] == p.answer[0] and answer[-1] == p.answer[-1]
                and len(set(answer[1:4])) == 3 and set(answer[1:4]) == set(p.answer[1:4]))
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

