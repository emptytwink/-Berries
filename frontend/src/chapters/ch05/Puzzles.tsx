import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  if(i<0||i>=s.length||!Number.isInteger(n)||n===s[i]||n<0||n>=b.size)return null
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
  const [saved]=useState(()=>{
    let level=0,state=start(levels[0]),history:string[]=[],past:string[][]=[]
    try {
      const draft=JSON.parse(sessionStorage.getItem('mini-cargo:'+puzzle.id)||'null') as {level:number;history:string[];past:string[][]}|null
      if(!draft||!Number.isInteger(draft.level)||draft.level<0||draft.level>=levels.length||
        !Array.isArray(draft.past)||draft.past.length!==draft.level||!Array.isArray(draft.history))return {level,state,history,past}
      const replay=(board:Board,moves:string[])=>{
        let s=start(board)
        for(const entry of moves){
          const [id,n]=entry.split(':'),i=board.pieces.findIndex(p=>p.id===id)
          const next=advance(board,s,i,Number(n))
          if(!next)throw new Error('invalid move')
          s=next
        }
        return s
      }
      for(let i=0;i<draft.level;i++)if(!solved(levels[i],replay(levels[i],draft.past[i])))throw new Error('invalid level')
      state=replay(levels[draft.level],draft.history);level=draft.level;history=draft.history;past=draft.past
    }catch{/* Ignore an incomplete or obsolete local draft. */}
    return {level,state,history,past}
  })
  const [level,setLevel]=useState(saved.level),[state,setState]=useState(saved.state)
  const [history,setHistory]=useState<string[]>(saved.history),[past,setPast]=useState<string[][]>(saved.past)
  const [selected,setSelected]=useState<number|null>(null)
  const [notice,setNotice]=useState(''),[hintLevel,setHintLevel]=useState(0)
  const board=levels[level], boardRef=useRef<HTMLDivElement>(null)
  const drag=useRef<{i:number;pointer:number;el:HTMLButtonElement;x:number;y:number;position:number;
    cell:number;min:number;max:number;offset:number;target:number;frame:number|null;ghost:HTMLDivElement;
    point:number;moved:boolean}|null>(null)
  const settle=useRef<{el:HTMLButtonElement;x:number;y:number}|null>(null)
  const animation=useRef<Animation|null>(null)
  useEffect(()=>{
    try{sessionStorage.setItem('mini-cargo:'+puzzle.id,JSON.stringify({level,history,past}))}catch{/* storage unavailable */}
  },[puzzle.id,level,history,past])
  const positions=useMemo(()=>selected===null?[]:Array.from({length:board.size},(_,n)=>n)
    .filter(n=>!!advance(board,state,selected,n)),[board,state,selected])
  function commit(i:number,n:number){
    const next=advance(board,state,i,n)
    if(!next)return
    setState(next);setHistory(h=>[...h,board.pieces[i].id+':'+n]);setNotice('');setHintLevel(0);onEdit()
  }
  const latest=useRef({board,state,commit})
  latest.current={board,state,commit}
  function paint() {
    const d=drag.current
    if(!d)return
    d.frame=null
    const horizontal=latest.current.board.pieces[d.i].axis==='h'
    const delta=d.point-(horizontal?d.x:d.y)
    if(!d.moved&&Math.abs(delta)<6)return
    d.moved=true
    const offset=Math.max((d.min-d.position)*d.cell,Math.min((d.max-d.position)*d.cell,delta))
    d.offset=offset;d.target=Math.max(d.min,Math.min(d.max,Math.round(d.position+offset/d.cell)))
    d.el.style.transform=horizontal?'translate3d('+offset+'px,0,0)':'translate3d(0,'+offset+'px,0)'
    const snap=(d.target-d.position)*d.cell
    d.ghost.style.transform=horizontal?'translate3d('+snap+'px,0,0)':'translate3d(0,'+snap+'px,0)'
  }
  function finish(drop:boolean) {
    const d=drag.current
    if(!d)return
    if(d.frame!==null)cancelAnimationFrame(d.frame)
    paint();drag.current=null;d.ghost.remove()
    try { if(d.el.hasPointerCapture(d.pointer))d.el.releasePointerCapture(d.pointer) } catch { /* detached */ }
    const target=drop&&d.moved?d.target:d.position
    const residual=d.offset-(target-d.position)*d.cell
    const horizontal=latest.current.board.pieces[d.i].axis==='h'
    d.el.style.transform='';d.el.style.zIndex='';d.el.style.boxShadow=''
    if(target!==d.position) {
      settle.current={el:d.el,x:horizontal?residual:0,y:horizontal?0:residual}
      latest.current.commit(d.i,target)
    } else if(d.moved&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof d.el.animate==='function') {
      animation.current=d.el.animate([{transform:'translate3d('+(horizontal?d.offset:0)+'px,'+(horizontal?0:d.offset)+'px,0)'},
        {transform:'translate3d(0,0,0)'}],{duration:220,easing:'ease-out'})
    }
  }
  useLayoutEffect(()=>{
    const p=settle.current;settle.current=null
    if(!p||window.matchMedia('(prefers-reduced-motion: reduce)').matches||typeof p.el.animate!=='function')return
    animation.current=p.el.animate([{transform:'translate3d('+p.x+'px,'+p.y+'px,0)'},{transform:'translate3d(0,0,0)'}],
      {duration:190,easing:'cubic-bezier(.2,.8,.25,1)'})
  },[state])
  useEffect(()=>{
    const cancel=()=>finish(false)
    const visibility=()=>{if(document.hidden)cancel()}
    const second=(e:globalThis.PointerEvent)=>{if(drag.current&&e.pointerId!==drag.current.pointer)cancel()}
    window.addEventListener('resize',cancel);window.addEventListener('orientationchange',cancel)
    window.addEventListener('scroll',cancel,true);window.addEventListener('blur',cancel)
    window.addEventListener('pointerdown',second,true);document.addEventListener('visibilitychange',visibility)
    return()=>{
      window.removeEventListener('resize',cancel);window.removeEventListener('orientationchange',cancel)
      window.removeEventListener('scroll',cancel,true);window.removeEventListener('blur',cancel)
      window.removeEventListener('pointerdown',second,true);document.removeEventListener('visibilitychange',visibility)
      cancel();animation.current?.cancel()
    }
  },[])
  function down(e:PointerEvent<HTMLButtonElement>,i:number){
    if(busy||e.button!==0||!e.isPrimary||drag.current||!boardRef.current)return
    animation.current?.cancel()
    const el=e.currentTarget,cell=boardRef.current.getBoundingClientRect().width/board.size
    let min=state[i],max=state[i]
    while(advance(board,state,i,min-1))min--
    while(advance(board,state,i,max+1))max++
    const ghost=document.createElement('div')
    ghost.className='port-crate-preview';ghost.setAttribute('aria-hidden','true')
    Object.assign(ghost.style,{left:el.style.left,top:el.style.top,width:el.style.width,height:el.style.height})
    boardRef.current.appendChild(ghost)
    drag.current={i,pointer:e.pointerId,el,x:e.clientX,y:e.clientY,position:state[i],cell,min,max,
      offset:0,target:state[i],frame:null,ghost,point:board.pieces[i].axis==='h'?e.clientX:e.clientY,moved:false}
    el.style.zIndex='5';el.style.boxShadow='0 5px 12px #291b1455'
    try{el.setPointerCapture(e.pointerId)}catch{finish(false)}
    setSelected(i);setNotice('')
  }
  function moving(e:PointerEvent<HTMLButtonElement>){
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return
    d.point=board.pieces[d.i].axis==='h'?e.clientX:e.clientY
    if(d.frame===null)d.frame=requestAnimationFrame(paint)
  }
  function up(e:PointerEvent<HTMLButtonElement>){
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return
    d.point=board.pieces[d.i].axis==='h'?e.clientX:e.clientY
    finish(true)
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
  const display=state
  return <section className="port-cargo">
    <p>{puzzle.prompt}</p><p className="port-caption">Участок {level+1} из {levels.length} · Ходов {history.length}</p>
    <div className="port-grid" ref={boardRef} style={{'--size':board.size} as React.CSSProperties}>
      <span className="port-exit">Выход →</span>
      {board.pieces.map((p,i)=>{
        const x=p.axis==='h'?display[i]:p.x,y=p.axis==='v'?display[i]:p.y
        return <button type="button" key={p.id} className={'port-crate '+(p.id===board.target?'target ':'')+(selected===i?'selected':'')}
          aria-label={'Ящик '+p.id+', '+(p.axis==='h'?'горизонтально':'вертикально')} aria-pressed={selected===i}
          style={{left:x*100/board.size+'%',top:y*100/board.size+'%',
            width:(p.axis==='h'?p.length:1)*100/board.size+'%',height:(p.axis==='v'?p.length:1)*100/board.size+'%'}}
          onPointerDown={e=>down(e,i)} onPointerMove={moving} onPointerUp={up}
          onPointerCancel={()=>finish(false)} onLostPointerCapture={()=>finish(false)}
          onClick={e=>{if(e.detail===0)setSelected(i)}}>
          <span>{p.id}</span><small>{p.axis==='h'?'↔':'↕'}</small>
        </button>
      })}
    </div>
    <p className="port-caption" aria-live="polite">{selected!==null?'Выбран ящик '+board.pieces[selected].id+'. Выбери позицию или перетащи.':'Выбери ящик и направление движения.'}</p>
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
