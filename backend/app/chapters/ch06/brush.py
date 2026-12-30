"""Server-owned coverage for the inventory plate. The mask is never projected."""

COLUMNS, ROWS = 5, 4
MARK = "ch06-mark"
# The inscription occupies the centre of the plate.
_INSCRIPTION = frozenset((6, 7, 8, 11, 12, 13))


def accepts(chapter, puzzle):
    return chapter.id == "ch06" and puzzle.id == MARK and puzzle.kind == "choice"


def add_cells(state, cells):
    """Merge a bounded batch of canonical cell numbers, including retries."""
    valid = {str(i) for i in range(COLUMNS * ROWS)}
    if (not isinstance(cells, list) or not cells or len(cells) > len(valid)
            or any(not isinstance(cell, str) or cell not in valid for cell in cells)):
        return False
    drafts = state.setdefault("brush_drafts", {})
    drafts[MARK] = sorted(set(drafts.get(MARK, [])) | {int(cell) for cell in cells})
    return True


def project(state, puzzle):
    cleared = state.get("brush_drafts", {}).get(MARK, [])
    complete = covered(state)
    result = {"columns": COLUMNS, "rows": ROWS, "cleared": cleared, "complete": complete}
    if complete:
        result["inscription"] = puzzle.answer
    return result


def covered(state):
    return _INSCRIPTION.issubset(state.get("brush_drafts", {}).get(MARK, []))
