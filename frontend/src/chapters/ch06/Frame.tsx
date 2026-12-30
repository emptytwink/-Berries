import { useCallback, useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

const slots=['tl','tr','bl','br']
const labels:Record<string,string>={tl:'верхнее левое',tr:'верхнее правое',bl:'нижнее левое',br:'нижнее правое'}
const numbers:Record<string,number>={br:1,tl:2,bl:3,tr:4}
const paths:Record<string,string>={
  tl:'M0 0 H100 V35 L110 45 100 55 V70 H55 L45 80 35 70 H0 Z',
  tr:'M100 0 H200 V70 H155 L145 60 135 70 H100 V55 L110 45 100 35 Z',
  bl:'M0 70 H35 L45 80 55 70 H100 V95 L90 105 100 115 V140 H0 Z',
  br:'M100 70 H135 L145 60 155 70 H200 V140 H100 V115 L90 105 100 95 Z'
}
const boxes:Record<string,string>={tl:'0 0 110 80',tr:'100 0 100 80',bl:'0 70 110 70',br:'90 60 110 80'}
const initialRotation:Record<string,number>={tl:90,tr:180,bl:270,br:90}
type Placement={id:string;rotation:number}
export function Frame({puzzle,busy,onSolve,onEdit}:ChapterPuzzleProps) {
  const image=(puzzle.data as unknown as {image:string}).image
  const [placed,setPlaced]=useState<Record<string,Placement>>({})
  const [selected,setSelected]=useState(''),[rotation,setRotation]=useState<Record<string,number>>(initialRotation)
  const [history,setHistory]=useState<string[]>([]),[message,setMessage]=useState('')
  const drag=useRef<{id:string;pointer:number;element:HTMLButtonElement;x:number;y:number;px:number;py:number;moved:boolean}|null>(null)
  const ghostElement=useRef<HTMLDivElement>(null), frame=useRef<number|null>(null)
  const [ghost,setGhost]=useState<string|null>(null)
  const clear=useCallback((update=true)=>{
    const d=drag.current
    drag.current=null
    if(frame.current!==null)cancelAnimationFrame(frame.current)
    frame.current=null
    if(d?.element.hasPointerCapture(d.pointer))d.element.releasePointerCapture(d.pointer)
    if(update)setGhost(null)
  },[])
  useEffect(()=>{
    const cancel=()=>clear()
    const visibility=()=>{if(document.hidden)clear()}
    window.addEventListener('blur',cancel)
    window.addEventListener('resize',cancel)
    window.addEventListener('orientationchange',cancel)
    window.addEventListener('scroll',cancel,true)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      window.removeEventListener('blur',cancel)
      window.removeEventListener('resize',cancel)
      window.removeEventListener('orientationchange',cancel)
      window.removeEventListener('scroll',cancel,true)
      document.removeEventListener('visibilitychange',visibility)
      clear(false)
    }
  },[clear])
  const used=Object.values(placed).map(p=>p.id)
  function place(slot:string,id=selected){
    if(!id||used.includes(id)||placed[slot])return
    setPlaced(p=>({...p,[slot]:{id,rotation:rotation[id]}}));setHistory(h=>[...h,slot])
    setSelected('');setMessage('Фрагмент размещён. Проверь продолжение резьбы.');onEdit()
  }
  function down(e:PointerEvent<HTMLButtonElement>,id:string){
    if(e.button!==0||busy)return
    if(drag.current){clear();return}
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={id,pointer:e.pointerId,element:e.currentTarget,x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY,moved:false}
    setSelected(id)
  }
  function move(e:PointerEvent<HTMLButtonElement>){
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>8)d.moved=true
    if(!d.moved)return
    d.px=e.clientX;d.py=e.clientY
    if(!ghost)setGhost(d.id)
    if(frame.current===null)frame.current=requestAnimationFrame(()=>{
      frame.current=null
      if(drag.current===d&&ghostElement.current)ghostElement.current.style.transform=`translate3d(${d.px-50}px,${d.py-50}px,0)`
    })
  }
  function up(e:PointerEvent<HTMLButtonElement>){
    const d=drag.current
    if(!d||d.pointer!==e.pointerId)return
    if(d?.moved){
      const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-ch06-slot]')?.getAttribute('data-ch06-slot')
      if(slot)place(slot,d.id)
    }
    clear()
  }
  function piece(id:string,angle:number,preview=false){
    return <FramePiece id={id} angle={angle} image={image} preview={preview}/>
  }
  return <section className="ch06-puzzle">
    <p>Поверни фрагменты и совмести резьбу. Выбери фрагмент и место или перетащи его.</p>
    <div className="ch06-board">
      {slots.map(slot=><button type="button" key={slot} data-ch06-slot={slot}
        className={'ch06-slot ch06-slot-'+slot} aria-label={'Место: '+labels[slot]}
        disabled={busy||!!placed[slot]} onClick={()=>place(slot)}>
        {placed[slot]?piece(placed[slot].id,placed[slot].rotation):<span>{labels[slot]}</span>}
      </button>)}
    </div>
    <div className="ch06-tray">
      {[...slots].sort((a,b)=>numbers[a]-numbers[b]).filter(id=>!used.includes(id)).map(id=><button type="button" key={id}
        aria-label={'Фрагмент '+numbers[id]} aria-pressed={selected===id}
        onPointerDown={e=>down(e,id)} onPointerMove={move} onPointerUp={up}
        onPointerCancel={()=>clear()} onLostPointerCapture={()=>clear()} onClick={()=>setSelected(id)}>
        {piece(id,rotation[id],true)}<span>Фрагмент {numbers[id]}</span>
      </button>)}
    </div>
    {ghost&&<div ref={ghostElement} className="ch06-drag-ghost" style={{left:0,top:0}}>{piece(ghost,rotation[ghost],true)}</div>}
    <div className="ch06-switch">
      <button type="button" disabled={!selected||busy} onClick={()=>{setRotation(r=>({...r,[selected]:(r[selected]+90)%360}));onEdit()}}>Повернуть на 90°</button>
      <button type="button" disabled={!history.length||busy} onClick={()=>{
        const slot=history[history.length-1];setPlaced(p=>{const n={...p};delete n[slot];return n})
        setHistory(h=>h.slice(0,-1));setSelected('');onEdit()
      }}>Отменить ход</button>
      <button type="button" disabled={busy} onClick={()=>{setPlaced({});setHistory([]);setSelected('');setRotation(initialRotation);setMessage('');onEdit()}}>Сброс</button>
    </div>
    <p role="status">{message}</p>
    <button className="game-action" type="button" disabled={busy||history.length!==4}
      onClick={()=>onSolve(slots.map(slot=>slot+':'+placed[slot].id+':'+placed[slot].rotation))}>
      Проверить раму</button>
  </section>
}
function FramePiece({id,angle,image,preview}:{id:string;angle:number;image:string;preview:boolean}) {
  const uid=useId().replace(/:/g,'')
  const [x,y,w,h]=boxes[id].split(' ').map(Number)
  const content=<>
    <defs><clipPath id={uid}><path d={paths[id]}/></clipPath></defs>
    <image href={image} width="200" height="140" preserveAspectRatio="none" clipPath={'url(#'+uid+')'}/>
    <path d={paths[id]} fill="none" stroke="#d8aa62" strokeWidth="1.5"/>
  </>
  return <svg viewBox={preview?'0 0 120 120':boxes[id]} aria-hidden="true" className="ch06-piece"
    style={preview?undefined:{transform:'rotate('+angle+'deg)'}}>
    {preview?<g transform={`translate(60 60) rotate(${angle}) scale(${116/Math.max(w,h)}) translate(${-x-w/2} ${-y-h/2})`}>{content}</g>:content}
  </svg>
}
