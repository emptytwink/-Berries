import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import type { PlanCell, PlanData, PlanPiece } from './game-types'

type Placement={id:string;x:number;y:number}
type Point={x:number;y:number}
type Drag={id:string;pointer:number;start:Point;point:Point;offset:Point;moved:boolean;rect:DOMRect;
  element:HTMLElement;touch:boolean;anchor:Point;frame:number|null;preview:string;shown:boolean}
const dimensions=(p:PlanPiece)=>({w:Math.max(...p.cells.map(c=>c.x))+1,h:Math.max(...p.cells.map(c=>c.y))+1})
const key=(x:number,y:number)=>x+','+y
function cellsOnBoard(plan:PlanData,placements:Placement[],except='') {
  const cells=new Map<string,PlanCell>()
  for(const p of placements)if(p.id!==except){
    const piece=plan.pieces.find(v=>v.id===p.id)
    piece?.cells.forEach(c=>cells.set(key(p.x+c.x,p.y+c.y),c))
  }
  return cells
}
export function fits(plan:PlanData,placements:Placement[],candidate:Placement) {
  const piece=plan.pieces.find(p=>p.id===candidate.id)
  if(!piece||!Number.isInteger(candidate.x)||!Number.isInteger(candidate.y))return false
  const cells=cellsOnBoard(plan,placements,candidate.id), size=plan.size
  for(const c of piece.cells){
    const x=candidate.x+c.x,y=candidate.y+c.y
    if(x<0||y<0||x>=size||y>=size||cells.has(key(x,y)))return false
  }
  return true
}

function Drawing({cells,width,height}:{cells:PlanCell[];width:number;height:number}) {
  return <svg viewBox={`0 0 ${width*40} ${height*40}`} aria-hidden="true" className="plan-drawing">
    {cells.map((c,i)=>{
      const x=c.x*40,y=c.y*40
      const ends=[[x,y,x+40,y],[x+40,y,x+40,y+40],[x,y+40,x+40,y+40],[x,y,x,y+40]]
      return <g key={i}>
        <rect x={x} y={y} width="40" height="40" fill="#ead7af" stroke="#bfa77d" strokeWidth=".65"/>
        {c.edges.map((edge,d)=>{
          const [a,b,z,t]=ends[d]
          return edge===1?<g key={d}>
            <line x1={a} y1={b} x2={z} y2={t} stroke="#68472d" strokeWidth="3.8"/>
            <line x1={a} y1={b} x2={z} y2={t} stroke="#c5a77a" strokeWidth=".8"/>
          </g>:
            edge===2?<g key={d} stroke="#795534" strokeWidth="1.5" fill="none">
              <line x1={a} y1={b} x2={a+(z-a)*.22} y2={b+(t-b)*.22}/>
              <line x1={z} y1={t} x2={z+(a-z)*.22} y2={t+(b-t)*.22}/>
              <path d={`M ${a+(z-a)*.22} ${b+(t-b)*.22} L ${a+(z-a)*.22-(t-b)*.4} ${b+(t-b)*.22+(z-a)*.4}`}/>
            </g>:null
        })}
        <path d={`M${x+4} ${y+8}h5m-2.5 -2.5v5`} stroke="#a88658" strokeWidth=".9"/>
        {c.label&&<text x={x+21} y={y+27} textAnchor="middle" fill="#624126" fontFamily="Georgia" fontSize="18" fontWeight="bold">{c.label}</text>}
      </g>
    })}
  </svg>
}
function PieceArt({piece}:{piece:PlanPiece}) {
  const {w,h}=dimensions(piece)
  return <Drawing cells={piece.cells} width={w} height={h}/>
}

export function PlanPuzzle({plan,busy,onSolve,onEdit}:{plan:PlanData;busy:boolean;onSolve:(v:string[])=>void;onEdit:()=>void}) {
  const [placed,setPlaced]=useState<Placement[]>(()=>{
    try {
      const saved=JSON.parse(sessionStorage.getItem('mini-plan:villa')||'[]') as Placement[]
      const valid:Placement[]=[]
      if(Array.isArray(saved))for(const p of saved){
        if(!p||valid.some(v=>v.id===p.id)||!fits(plan,valid,p))return []
        valid.push(p)
      }
      return valid
    }catch{return []}
  }),[history,setHistory]=useState<Placement[][]>([])
  const [selected,setSelected]=useState<string|null>(null),[preview,setPreview]=useState<Placement|null>(null)
  const [confirm,setConfirm]=useState(false)
  const [ghost,setGhost]=useState<{id:string}|null>(null)
  const board=useRef<HTMLDivElement>(null),drag=useRef<Drag|null>(null)
  const ghostElement=useRef<HTMLDivElement>(null)
  useEffect(()=>{try{sessionStorage.setItem('mini-plan:villa',JSON.stringify(placed))}catch{/* storage unavailable */}},[placed])
  function cancel(){
    const d=drag.current
    drag.current=null
    if(d){
      if(d.frame!==null)cancelAnimationFrame(d.frame)
      try{if(d.element.hasPointerCapture(d.pointer))d.element.releasePointerCapture(d.pointer)}catch{/* detached */}
    }
    setPreview(null);setGhost(null)
  }
  function cancelPointer(e:PointerEvent<HTMLElement>){if(drag.current?.pointer===e.pointerId)cancel()}
  useEffect(()=>{
    const second=(e:globalThis.PointerEvent)=>{if(drag.current&&e.pointerId!==drag.current.pointer)cancel()}
    const visibility=()=>{if(document.hidden)cancel()}
    window.addEventListener('pointerdown',second,true);window.addEventListener('resize',cancel)
    window.addEventListener('orientationchange',cancel);window.addEventListener('scroll',cancel,true)
    window.addEventListener('blur',cancel);document.addEventListener('visibilitychange',visibility)
    return()=>{
      window.removeEventListener('pointerdown',second,true);window.removeEventListener('resize',cancel)
      window.removeEventListener('orientationchange',cancel);window.removeEventListener('scroll',cancel,true)
      window.removeEventListener('blur',cancel);document.removeEventListener('visibilitychange',visibility)
      if(drag.current?.frame!=null)cancelAnimationFrame(drag.current.frame)
      drag.current=null
    }
  },[])
  function paintGhost(d:Drag){
    if(ghostElement.current)ghostElement.current.style.transform=`translate3d(${d.point.x-d.anchor.x}px,${d.point.y-d.anchor.y}px,0)`
  }
  useLayoutEffect(()=>{if(drag.current)paintGhost(drag.current)},[ghost])
  const drawings=plan.pieces.map(p=>JSON.stringify([...p.cells].sort((a,b)=>a.y-b.y||a.x-b.x)
    .map(c=>[c.x,c.y,c.edges,c.label])))
  const identical=drawings.some((drawing,i)=>drawings.indexOf(drawing)<i)
  function cellAt(x:number,y:number,r=board.current?.getBoundingClientRect()):Point|null {
    if(!r||x<r.left||y<r.top||x>=r.right||y>=r.bottom)return null
    return {x:Math.floor((x-r.left)/r.width*plan.size),y:Math.floor((y-r.top)/r.height*plan.size)}
  }
  function place(id:string,x:number,y:number) {
    const next={id,x,y}
    if(!fits(plan,placed,next))return
    const updated=[...placed.filter(p=>p.id!==id),next]
    setHistory(h=>[...h,placed]);setPlaced(updated);setSelected(null);setConfirm(false);onEdit()
  }
  function occupant(x:number,y:number) {
    return placed.find(p=>plan.pieces.find(v=>v.id===p.id)?.cells.some(c=>p.x+c.x===x&&p.y+c.y===y))
  }
  function chooseCell(x:number,y:number) {
    if(selected){place(selected,x,y);return}
    const p=occupant(x,y)
    if(p)setSelected(p.id)
  }
  function start(e:PointerEvent<HTMLElement>,id:string,offset:Point={x:0,y:0}) {
    if(busy||e.button!==0||!e.isPrimary||drag.current||!board.current)return
    const r=e.currentTarget.getBoundingClientRect(), point={x:e.clientX,y:e.clientY}
    drag.current={id,pointer:e.pointerId,start:point,point,offset,moved:false,rect:board.current.getBoundingClientRect(),
      element:e.currentTarget,touch:e.pointerType==='touch',frame:null,preview:'',shown:false,
      anchor:{x:(e.clientX-r.left)/r.width*105,y:(e.clientY-r.top)/r.height*90}}
    try{e.currentTarget.setPointerCapture(e.pointerId)}catch{cancel()}
  }
  function candidate(d:Drag) {
    // Lift the target above a finger during touch dragging.
    const c=cellAt(d.point.x,d.point.y-(d.touch?48:0),d.rect)
    return c?{id:d.id,x:c.x-d.offset.x,y:c.y-d.offset.y}:null
  }
  function paint(d:Drag){
    d.frame=null
    if(drag.current!==d)return
    if(Math.hypot(d.point.x-d.start.x,d.point.y-d.start.y)>8)d.moved=true
    if(!d.moved)return
    const next=candidate(d), key=next?`${next.x},${next.y}`:''
    if(key!==d.preview){d.preview=key;setPreview(next)}
    if(!d.shown){d.shown=true;setGhost({id:d.id})}
    paintGhost(d)
  }
  function move(e:PointerEvent<HTMLElement>) {
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return
    d.point={x:e.clientX,y:e.clientY}
    if(d.frame===null)d.frame=requestAnimationFrame(()=>paint(d))
  }
  function end(e:PointerEvent<HTMLElement>) {
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return
    if(d.frame!==null)cancelAnimationFrame(d.frame)
    d.point={x:e.clientX,y:e.clientY}
    d.moved=d.moved||Math.hypot(d.point.x-d.start.x,d.point.y-d.start.y)>8
    const p=d.moved?candidate(d):null
    cancel()
    if(d.moved){if(p)place(p.id,p.x,p.y);return}
    const c=cellAt(e.clientX,e.clientY)
    if(c&&e.currentTarget===board.current){chooseCell(c.x,c.y);return}
    setSelected(d.id)
  }
  function boardStart(e:PointerEvent<HTMLDivElement>){
    const c=cellAt(e.clientX,e.clientY);if(!c)return
    const p=occupant(c.x,c.y)
    if(selected)start(e,selected)
    else if(p)start(e,p.id,{x:c.x-p.x,y:c.y-p.y})
    else { /* Empty cells without a selection do nothing. */ }
  }
  const previewValid=preview?fits(plan,placed,preview):false
  const previewPiece=plan.pieces.find(p=>p.id===preview?.id)
  const ghostPiece=plan.pieces.find(p=>p.id===ghost?.id)
  const drawn=placed.filter(p=>p.id!==preview?.id).flatMap(p=>
    (plan.pieces.find(v=>v.id===p.id)?.cells||[]).map(c=>({...c,x:c.x+p.x,y:c.y+p.y})))
  return <div className="plan-game">
    <p className="puzzle-instruction">Фрагменты сохраняют ориентацию. Перетащи их на план или выбери фрагмент и клетку его верхнего левого угла.
      {' '}Совмести стены и двери на стыках. Все помещения должны соединяться проходами.
      {identical&&' Одинаковые по рисунку фрагменты можно менять местами.'}</p>
    <div className="plan-board" ref={board} onPointerDown={boardStart} onPointerMove={move} onPointerUp={end} onPointerCancel={cancelPointer}
      onLostPointerCapture={cancelPointer}
      style={{gridTemplateColumns:`repeat(${plan.size},1fr)`}} aria-label="Сетка плана">
      {Array.from({length:plan.size**2},(_,i)=><button type="button" className="plan-cell" key={i}
        aria-label={`Клетка ${i%plan.size+1}, ${Math.floor(i/plan.size)+1}`}
        onClick={e=>{if(e.detail===0)chooseCell(i%plan.size,Math.floor(i/plan.size))}}/>)}
      <div className="plan-overlay"><Drawing cells={drawn} width={plan.size} height={plan.size}/></div>
      {preview&&previewPiece&&previewValid&&<div className="plan-overlay plan-preview">
        <Drawing cells={previewPiece.cells.map(c=>({...c,x:c.x+preview.x,y:c.y+preview.y}))} width={plan.size} height={plan.size}/>
      </div>}
    </div>
    <div className="plan-tray" aria-label="Фрагменты плана">
      {plan.pieces.filter(p=>!placed.some(v=>v.id===p.id)).map((p,i)=><button type="button" key={p.id}
        className={'plan-tile '+(selected===p.id?'selected':'')} aria-label={`Фрагмент ${p.id.toUpperCase()}`}
        aria-pressed={selected===p.id} onPointerDown={e=>start(e,p.id)} onPointerMove={move} onPointerUp={end}
        onPointerCancel={cancelPointer} onLostPointerCapture={cancelPointer} onClick={e=>{if(e.detail===0)setSelected(p.id)}}>
        <PieceArt piece={p}/><small>{p.id.toUpperCase()}</small>
      </button>)}
    </div>
    {ghost&&ghostPiece&&<div className="plan-ghost" ref={ghostElement} style={{left:0,top:0}}><PieceArt piece={ghostPiece}/></div>}
    <p className="plan-status" role="status">Установлено {placed.length} из {plan.pieces.length}</p>
    <div className="plan-controls">
      <button type="button" className="game-plain" disabled={!history.length} onClick={()=>{
        setPlaced(history[history.length-1]);setHistory(h=>h.slice(0,-1));setSelected(null);onEdit()
      }}>Отменить ход</button>
      <button type="button" className="game-plain" disabled={!placed.length} onClick={()=>setConfirm(true)}>Сбросить</button>
    </div>
    {confirm&&<div className="plan-confirm">Очистить весь план?
      <button type="button" className="game-plain" onClick={()=>{setHistory(h=>[...h,placed]);setPlaced([]);setSelected(null);setConfirm(false);onEdit()}}>Очистить</button>
      <button type="button" className="game-plain" onClick={()=>setConfirm(false)}>Оставить</button>
    </div>}
    <button type="button" className="game-action" disabled={busy||placed.length!==plan.pieces.length}
      onClick={()=>onSolve(placed.map(p=>`${p.id}@${p.x},${p.y}`))}>Проверить план</button>
  </div>
}
