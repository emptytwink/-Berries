import { useId, useRef, useState, type PointerEvent } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

const shapes = ['a','b','c','d','e','f']
function horizontal(row: number, col: number): number[][] {
  const x=col*150, y=row*90
  return row===0 || row===3 ? [[x,y],[x+150,y]] :
    [[x,y],[x+29,y+2],[x+51,y-5],[x+72,y+4],[x+101,y-3],[x+128,y+3],[x+150,y]]
}
function vertical(col: number, row: number): number[][] {
  const x=col*150, y=row*90
  return col===0 || col===2 ? [[x,y],[x,y+90]] :
    [[x,y],[x-3,y+17],[x+6,y+34],[x-5,y+51],[x+4,y+72],[x,y+90]]
}
function outline(index: number) {
  const row=Math.floor(index/2), col=index%2
  const pts=[...horizontal(row,col),...vertical(col+1,row).slice(1),
    ...horizontal(row+1,col).reverse().slice(1),...vertical(col,row).reverse().slice(1)]
  return pts.map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join(' ')+' Z'
}
function lines(text: string) {
  const result: string[]=[]; let line=''
  for (const word of text.split(' ')) {
    if (line && (line+' '+word).length>15) {result.push(line);line=word}
    else line+=(line?' ':'')+word
  }
  if (line) result.push(line)
  return result
}
function Piece({shape,text,slot=0,compact=false}: {shape:string;text:string;slot?:number;compact?:boolean}) {
  const uid=useId().replace(/:/g,'')
  const original=shapes.indexOf(shape), x=(original%2)*150, y=Math.floor(original/2)*90
  const sx=(slot%2)*150, sy=Math.floor(slot/2)*90
  const words=lines(text)
  return <svg className="ch07-piece" viewBox={compact ? '-9 -9 168 108' : '0 0 300 270'} aria-hidden="true">
    <g transform={compact ? 'translate('+(-x)+' '+(-y)+')' : 'translate('+(sx-x)+' '+(sy-y)+')'}>
      <defs>
        <clipPath id={uid}><path d={outline(original)}/></clipPath>
        <linearGradient id={uid+'paper'} x2="1" y2="1">
          <stop stopColor="#f4e3bf"/><stop offset="1" stopColor="#d6b982"/>
        </linearGradient>
      </defs>
      <path d={outline(original)} fill={'url(#'+uid+'paper)'} stroke="#886840" strokeWidth="1.5"/>
      <g clipPath={'url(#'+uid+')'}>
        <path d={'M'+(x+10)+' '+(y+72)+' h130'} stroke="#a98955" strokeWidth=".8" opacity=".6"/>
        <text x={x+75} y={y+40-(words.length-1)*8} textAnchor="middle" fill="#483222"
          fontFamily="Georgia, serif" fontSize="16" fontStyle="italic">
          {words.map((w,i)=><tspan key={i} x={x+75} dy={i?19:0}>{w}</tspan>)}
        </text>
      </g>
    </g>
  </svg>
}

type Row = {id:string;text:string;detail:string}
export function Note({puzzle,busy,onSolve,onEdit}: ChapterPuzzleProps) {
  const rows=(puzzle.data as {rows:Row[]}).rows
  const [slots,setSlots]=useState<string[]>(Array(6).fill(''))
  const [history,setHistory]=useState<string[][]>([])
  const [selected,setSelected]=useState('')
  const [ghost,setGhost]=useState<{id:string;x:number;y:number}|null>(null)
  const drag=useRef<{id:string;x:number;y:number;moved:boolean}|null>(null)
  function change(next:string[]) {setHistory(h=>[...h,slots]);setSlots(next);setSelected('');onEdit()}
  function place(index:number,id=selected) {
    if (!id) {if(slots[index]) setSelected(slots[index]);return}
    const next=[...slots], old=next.indexOf(id)
    if (old>=0) next[old]=next[index]
    next[index]=id; change(next)
  }
  function down(e:PointerEvent<HTMLButtonElement>,id:string) {
    if(e.button!==0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={id,x:e.clientX,y:e.clientY,moved:false};setSelected(id)
  }
  function move(e:PointerEvent<HTMLButtonElement>) {
    const d=drag.current
    if(!d) return
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>8) d.moved=true
    if(d.moved) setGhost({id:d.id,x:e.clientX,y:e.clientY})
  }
  function up(e:PointerEvent<HTMLButtonElement>) {
    const d=drag.current
    if(d?.moved) {
      const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-ch07-slot]')?.getAttribute('data-ch07-slot')
      if(slot!==null && slot!==undefined) place(Number(slot),d.id)
    }
    drag.current=null;setGhost(null)
  }
  const row=(id:string)=>rows.find(r=>r.id===id)!
  return <section className="ch07-puzzle">
    <p>Совмести рваные края. Перетащи фрагмент на место или выбери его и ячейку касанием.</p>
    <div className="ch07-note-board">
      {slots.map((id,i)=><button type="button" key={i} data-ch07-slot={i}
        aria-label={'Место '+(i+1)+(id?' · '+row(id).text:' · пусто')} onClick={()=>place(i)}>
        {id?<span className="ch07-sr">{row(id).text}</span>:<span>{i+1}</span>}
      </button>)}
      <svg className="ch07-note-overlay" viewBox="0 0 300 270" aria-hidden="true">
        {slots.map((id,i)=>id?<g key={i} transform={'translate('+((i%2)*150)+' '+(Math.floor(i/2)*90)+')'}>
          <Piece shape={row(id).detail} text={row(id).text} slot={0}/>
        </g>:null)}
      </svg>
    </div>
    <div className="ch07-tray">
      {rows.filter(r=>!slots.includes(r.id)).map(r=><button type="button" key={r.id}
        aria-label={'Фрагмент: '+r.text} aria-pressed={selected===r.id}
        onPointerDown={e=>down(e,r.id)} onPointerMove={move} onPointerUp={up}
        onPointerCancel={()=>{drag.current=null;setGhost(null)}} onClick={()=>setSelected(r.id)}>
        <Piece shape={r.detail} text={r.text} compact/>
      </button>)}
    </div>
    {selected&&<p role="status">Выбран фрагмент «{row(selected).text}». Укажи место на бумаге.</p>}
    {ghost&&<div className="ch07-ghost" style={{left:ghost.x,top:ghost.y}}>
      <Piece shape={row(ghost.id).detail} text={row(ghost.id).text} compact/></div>}
    <div className="ch07-actions">
      <button type="button" disabled={!history.length || busy} onClick={()=>{
        setSlots(history[history.length-1]);setHistory(h=>h.slice(0,-1));setSelected('');onEdit()
      }}>Отменить ход</button>
      <button type="button" disabled={busy} onClick={()=>{setSlots(Array(6).fill(''));setHistory([]);setSelected('');onEdit()}}>Сбросить</button>
      <button type="button" className="game-action" disabled={busy || slots.some(v=>!v)}
        onClick={()=>onSolve(slots)}>Проверить записку</button>
    </div>
  </section>
}
