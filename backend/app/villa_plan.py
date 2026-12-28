"""Fixed architectural fragments and a topology-based placement validator."""
import re

SIZE = 5
DIRS = ((0, -1), (1, 0), (0, 1), (-1, 0))
OPPOSITE = (2, 3, 0, 1)
# These coordinates stay on the server. The public fragments contain local cells only.
_LAYOUT = {
    'a': [(0,0),(1,0),(2,0),(0,1)],
    'b': [(3,0),(4,0),(3,1),(4,1)],
    'c': [(1,1),(2,1)], 'd': [(1,2),(2,2)],
    'e': [(0,2),(0,3),(1,3),(0,4),(1,4)],
    'f': [(3,2),(4,2),(3,3),(4,3)],
    'g': [(2,3),(2,4),(3,4),(4,4)],
}
_LABELS = {(0,0): 'Х', (0,4): 'К', (4,4): 'Г'}
_WALLS = {frozenset(pair) for pair in [
    ((0,1),(0,2)), ((0,0),(1,0)), ((2,0),(3,0)),
    ((4,0),(4,1)), ((0,2),(0,3)), ((0,3),(1,3)), ((1,4),(2,4)),
    ((2,4),(3,4)), ((3,2),(4,2)), ((3,2),(3,3)), ((4,2),(4,3))]}
_DOORS = {frozenset(pair) for pair in [
    ((1,0),(2,0)), ((3,0),(4,0)), ((3,0),(3,1)), ((3,1),(3,2)), ((2,3),(3,3)),
    ((1,3),(1,4)), ((2,3),(2,4)), ((3,3),(4,3))]}
_EXTERIOR = {((0,0),3), ((4,4),1)}

def _edges(x,y):
    result=[]
    for d,(dx,dy) in enumerate(DIRS):
        nx,ny=x+dx,y+dy
        pair=frozenset(((x,y),(nx,ny)))
        if not (0<=nx<SIZE and 0<=ny<SIZE): value=2 if ((x,y),d) in _EXTERIOR else 1
        else: value=2 if pair in _DOORS else 1 if pair in _WALLS else 0
        result.append(value)
    return result

def public_plan():
    pieces=[]
    for key in ('f','c','a','g','d','b','e'):
        cells=_LAYOUT[key]; ox=min(x for x,y in cells); oy=min(y for x,y in cells)
        pieces.append({'id':key,'cells':[{'x':x-ox,'y':y-oy,'edges':_edges(x,y),
            'label':_LABELS.get((x,y),'')} for x,y in cells]})
    return {'size':SIZE,'pieces':pieces,'openings':[[0,0,3],[4,4,1]],'labels':['Х','К','Г']}

def valid_plan(plan, answer):
    if not isinstance(answer,list) or len(answer)!=len(plan['pieces']): return False
    pieces={p['id']:p for p in plan['pieces']}; placed=set(); board={}
    size=plan['size']
    for entry in answer:
        if not isinstance(entry,str): return False
        match=re.fullmatch(r'([a-z0-9-]+)@(0|[1-9][0-9]?),((?:0|[1-9][0-9]?))',entry)
        if not match: return False
        key,x,y=match.group(1),int(match.group(2)),int(match.group(3))
        if key not in pieces or key in placed: return False
        placed.add(key)
        for cell in pieces[key]['cells']:
            pos=(x+cell['x'],y+cell['y'])
            if not (0<=pos[0]<size and 0<=pos[1]<size) or pos in board: return False
            board[pos]=cell
    if len(board)!=size*size: return False
    labels={c['label']:pos for pos,c in board.items() if c['label']}
    if set(labels)!=set(plan['labels']): return False
    openings={tuple(v) for v in plan['openings']}
    for (x,y),cell in board.items():
        for d,(dx,dy) in enumerate(DIRS):
            other=board.get((x+dx,y+dy)); edge=cell['edges'][d]
            if other:
                if edge!=other['edges'][OPPOSITE[d]]: return False
            elif edge!= (2 if (x,y,d) in openings else 1): return False
    # All rooms must be connected by traversable edges.
    seen={next(iter(labels.values()))}; queue=list(seen)
    while queue:
        x,y=queue.pop()
        for d,(dx,dy) in enumerate(DIRS):
            pos=(x+dx,y+dy)
            if board[x,y]['edges'][d]!=1 and pos in board and pos not in seen:
                seen.add(pos);queue.append(pos)
    return len(seen)==size*size

def plan_has_solution(plan):
    """Search fixed-orientation placements, pruning overlaps and mismatched edges."""
    size=plan["size"]; openings={tuple(v) for v in plan["openings"]}
    candidates={}; full={(x,y) for y in range(size) for x in range(size)}
    for piece in plan["pieces"]:
        choices=[]
        for oy in range(size):
            for ox in range(size):
                cells={(ox+c["x"],oy+c["y"]):c for c in piece["cells"]}
                if not set(cells)<=full: continue
                okay=True
                for (x,y),c in cells.items():
                    for d,(dx,dy) in enumerate(DIRS):
                        pos=(x+dx,y+dy)
                        if pos not in full and c["edges"][d]!=(2 if (x,y,d) in openings else 1): okay=False
                        if pos in cells and c["edges"][d]!=cells[pos]["edges"][OPPOSITE[d]]: okay=False
                if okay: choices.append((f'{piece["id"]}@{ox},{oy}',cells))
        candidates[piece["id"]]=choices
    visits=0
    def search(board,remaining,answer):
        nonlocal visits
        visits+=1
        if visits>100000: return False
        if not remaining: return valid_plan(plan,answer)
        def compatible(cells):
            if set(cells)&set(board): return False
            for (x,y),c in cells.items():
                for d,(dx,dy) in enumerate(DIRS):
                    other=board.get((x+dx,y+dy))
                    if other and c["edges"][d]!=other["edges"][OPPOSITE[d]]: return False
            return True
        choices=[(id,entry,cells) for id in remaining for entry,cells in candidates[id] if compatible(cells)]
        if not choices: return False
        cell=min(full-set(board),key=lambda pos:sum(pos in cells for _,_,cells in choices))
        return any(search({**board,**cells},remaining-{id},answer+[entry])
                   for id,entry,cells in choices if cell in cells)
    return search({},set(candidates),[])
