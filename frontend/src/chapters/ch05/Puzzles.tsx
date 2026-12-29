import { useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'
export { Documents } from './Documents'

type Piece = {id:string;axis:'h'|'v';length:number;x:number;y:number}
type Board = {size:number;pieces:Piece[];target:string}
type Pos = number[]
const start=(b:Board)=>b.pieces.map(p=>p.axis==='h'?p.x:p.y)
function area(p:Piece,n:number):[number,number][] {
  return Array.from({length:p.length},(_,i)=>p.axis==='h'?[n+i,p.y]:[p.x,n+i])
}
function valid(b:Board,s:Pos) {
  const used=new Set<string>()
  for(let i=0;i<s.length;i++)for(const [x,y] of area(b.pieces[i],s[i])){
    const k=x+','+y
    if(x<0||y<0||x>=b.size||y>=b.size||used.has(k))return false
    used.add(k)
  }
  return true
}
function advance(b:Board,s:Pos,i:number,n:number):Pos|null {
  if(n===s[i]||n<0||n>=b.size)return null
  const step=n>s[i]?1:-1
  for(let v=s[i]+step;v!==n+step;v+=step){
    const next=[...s];next[i]=v
    if(!valid(b,next))return null
  }
  const next=[...s];next[i]=n;return next
}
function solved(b:Board,s:Pos) {
  const i=b.pieces.findIndex(p=>p.id===b.target)
  return i>=0&&s[i]+b.pieces[i].length===b.size
}
function solution(b:Board,s:Pos):string[] {
  const masks=b.pieces.map(p=>Array.from({length:b.size},(_,n)=>{
    const cells=area(p,n)
    if(cells.some(([x,y])=>x<0||y<0||x>=b.size||y>=b.size))return 0n
    return cells.reduce((mask,[x,y])=>mask|(1n<<BigInt(y*b.size+x)),0n)
  }))
  const queue:{s:Pos;parent:number;move:string}[]=[{s,parent:-1,move:''}],seen=new Set([s.join(',')])
  for(let q=0;q<queue.length;q++){
    const cur=queue[q]
    if(solved(b,cur.s)){
      const path:string[]=[]
      for(let i=q;queue[i].parent>=0;i=queue[i].parent)path.push(queue[i].move)
      return path.reverse()
    }
    let occupied=0n
    cur.s.forEach((n,i)=>{occupied|=masks[i][n]})
    for(let i=0;i<s.length;i++)for(const step of [-1,1]){
      const other=occupied^masks[i][cur.s[i]]
      for(let n=cur.s[i]+step;n>=0&&n<b.size&&masks[i][n]&&!(masks[i][n]&other);n+=step){
        const next=[...cur.s];next[i]=n
        const key=next.join(',')
        if(seen.has(key))continue
        seen.add(key);queue.push({s:next,parent:q,move:b.pieces[i].id+':'+n})
      }
    }
  }
  return []
}

export function CargoGrid({puzzle,busy,onSolve,onEdit}:ChapterPuzzleProps) {
  const levels=(puzzle.data as unknown as {levels:Board[]}).levels
  const [level,setLevel]=useState(0),[state,setState]=useState(()=>start(levels[0]))
  const [history,setHistory]=useState<string[]>([]),[past,setPast]=useState<string[][]>([])
  const [selected,setSelected]=useState<number|null>(null),[preview,setPreview]=useState<Pos|null>(null)
  const [notice,setNotice]=useState(''),[hintLevel,setHintLevel]=useState(0)
  const board=levels[level], boardRef=useRef<HTMLDivElement>(null)
  const drag=useRef<{i:number;x:number;y:number;position:number;moved:boolean}|null>(null)
  const positions=useMemo(()=>selected===null?[]:Array.from({length:board.size},(_,n)=>n)
    .filter(n=>!!advance(board,state,selected,n)),[board,state,selected])
  function commit(i:number,n:number){
    const next=advance(board,state,i,n)
    if(!next)return
    setState(next);setHistory(h=>[...h,board.pieces[i].id+':'+n]);setNotice('');setHintLevel(0);onEdit()
  }
  function down(e:PointerEvent<HTMLButtonElement>,i:number){
    if(busy||e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={i,x:e.clientX,y:e.clientY,position:state[i],moved:false}
    setSelected(i);setNotice('')
  }
  function dragPosition(e:PointerEvent<HTMLButtonElement>):Pos|null {
    const d=drag.current,el=boardRef.current;if(!d||!el)return null
    const p=board.pieces[d.i],delta=p.axis==='h'?e.clientX-d.x:e.clientY-d.y
    if(Math.abs(delta)>6)d.moved=true
    if(!d.moved)return null
    const cell=el.getBoundingClientRect().width/board.size
    const target=Math.round(d.position+delta/cell)
    let n=d.position
    const step=target>n?1:-1
    while(n!==target&&advance(board,state,d.i,n+step))n+=step
    const next=[...state];next[d.i]=n;return next
  }
  function moving(e:PointerEvent<HTMLButtonElement>){
    const next=dragPosition(e)
    if(next)setPreview(next)
  }
  function up(e:PointerEvent<HTMLButtonElement>){
    const d=drag.current,next=dragPosition(e)
    drag.current=null
    if(d&&next)commit(d.i,next[d.i])
    setPreview(null)
  }
  function undo(){
    if(!history.length)return
    const next=start(board)
    for(const entry of history.slice(0,-1)){
      const [name,n]=entry.split(':');next[board.pieces.findIndex(p=>p.id===name)]=Number(n)
    }
    setState(next);setHistory(h=>h.slice(0,-1));setNotice('Ход отменён.');setSelected(null);onEdit()
  }
  function reset(){setState(start(board));setHistory([]);setHintLevel(0);setSelected(null);setNotice('Участок сброшен.');onEdit()}
  function nextLevel(){
    if(level===levels.length-1){onSolve([...past,history].flatMap((g,i)=>i?['|',...g]:g));return}
    setPast(p=>[...p,history]);setLevel(level+1);setState(start(levels[level+1]))
    setHistory([]);setHintLevel(0);setSelected(null);setNotice('');onEdit()
  }
  const display=preview||state
  return <section className="port-cargo">
    <p>{puzzle.prompt}</p><p className="port-caption">Участок {level+1} из {levels.length} · Ходов {history.length}</p>
    <div className={'port-grid'+(preview?' dragging':'')} ref={boardRef} style={{'--size':board.size} as React.CSSProperties}>
      <span className="port-exit">Выход →</span>
      {board.pieces.map((p,i)=>{
        const x=p.axis==='h'?display[i]:p.x,y=p.axis==='v'?display[i]:p.y
        return <button type="button" key={p.id} className={'port-crate '+(p.id===board.target?'target ':'')+(selected===i?'selected':'')}
          aria-label={'Ящик '+p.id+', '+(p.axis==='h'?'горизонтально':'вертикально')} aria-pressed={selected===i}
          style={{left:x*100/board.size+'%',top:y*100/board.size+'%',
            width:(p.axis==='h'?p.length:1)*100/board.size+'%',height:(p.axis==='v'?p.length:1)*100/board.size+'%'}}
          onPointerDown={e=>down(e,i)} onPointerMove={moving} onPointerUp={up}
          onPointerCancel={()=>{drag.current=null;setPreview(null)}}
          onClick={e=>{if(e.detail===0)setSelected(i)}}>
          <span>{p.id}</span><small>{p.axis==='h'?'↔':'↕'}</small>
        </button>
      })}
    </div>
    <p className="port-caption" aria-live="polite">{preview&&selected!==null?'Ящик '+board.pieces[selected].id+' · позиция '+(preview[selected]+1):
      selected!==null?'Выбран ящик '+board.pieces[selected].id+'. Выбери позицию или перетащи.':'Выбери ящик и направление движения.'}</p>
    {selected!==null&&<div className="port-positions" aria-label="Допустимые позиции">
      {positions.length?positions.map(n=><button type="button" key={n} onClick={()=>commit(selected,n)}>
        {board.pieces[selected].axis==='v'?(n<state[selected]?'↑ Вверх ':'↓ Вниз '):(n<state[selected]?'← ':'→ ')}Позиция {n+1}
      </button>):<span>Движение заблокировано.</span>}
    </div>}
    <div className="port-tools">
      <button type="button" disabled={!history.length} onClick={undo}>Отмена</button>
      <button type="button" onClick={reset}>Сброс</button>
      <button type="button" onClick={()=>{
        const path=solution(board,state), [id,n]=(path[0]||'').split(':')
        const level=Math.min(hintLevel+1,3)
        setHintLevel(level)
        if(!path.length){setNotice('Проход свободен.');return}
        if(level===1)setNotice('Проверь препятствия на пути ящика 47.')
        if(level===2){setSelected(board.pieces.findIndex(p=>p.id===id));setNotice('Начни с ящика '+id+'.')}
        if(level===3){setSelected(board.pieces.findIndex(p=>p.id===id));setNotice('Решение: '+path.map(m=>{const [p,v]=m.split(':');return p+' → '+(Number(v)+1)}).join(', ')+'. Первый ход — позиция '+(Number(n)+1)+'.')}
      }}>Подсказка</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
    {solved(board,state)&&<p role="status">Проход свободен. На бирке указан номер 47.</p>}
    <button type="button" className="game-action" disabled={busy||!solved(board,state)} onClick={nextLevel}>
      {level===levels.length-1?'Завершить схему':'Следующий участок'}
    </button>
  </section>
}
