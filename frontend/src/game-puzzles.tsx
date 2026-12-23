import { useRef, useState, type PointerEvent, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { SceneCrop } from './game-scene'
import type { GamePuzzle, Rect } from './game-types'

function Piece({value,chosen,disabled,onSelect,children}:{value:string;chosen:boolean;disabled:boolean;onSelect:()=>void;children:React.ReactNode}) {
  const pointer=useRef<{x:number;y:number}|null>(null),dragged=useRef(false)
  const [ghost,setGhost]=useState<{x:number;y:number}|null>(null)
  function release(e:PointerEvent<HTMLButtonElement>) {
    if(!pointer.current)return
    const moved=Math.hypot(e.clientX-pointer.current.x,e.clientY-pointer.current.y)>9
    pointer.current=null;setGhost(null)
    if(!moved)return
    dragged.current=true
    const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-puzzle-slot]')
    if(slot)slot.dispatchEvent(new CustomEvent('piece-drop',{bubbles:true,detail:value}))
    setTimeout(()=>{dragged.current=false},400)
  }
  return <button type="button" className={'puzzle-piece '+(chosen?'chosen':'')} disabled={disabled}
    aria-pressed={chosen} aria-label={value} draggable={!disabled}
    onDragStart={e=>e.dataTransfer.setData('text/plain',value)}
    onPointerDown={e=>{if(e.pointerType!=='mouse'){pointer.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}}}
    onPointerMove={e=>{if(pointer.current&&Math.hypot(e.clientX-pointer.current.x,e.clientY-pointer.current.y)>9)
      setGhost({x:e.clientX,y:e.clientY})}}
    onPointerUp={release} onPointerCancel={()=>{pointer.current=null;setGhost(null)}}
    onClick={()=>{if(!dragged.current)onSelect();dragged.current=false}}>{children}
    {ghost&&createPortal(<div className="puzzle-ghost" style={{left:ghost.x,top:ghost.y}}>{children}</div>,document.body)}
  </button>
}

function Slot({index,onPlace,children,onClick}:{index:number;onPlace:(v:string)=>void;children:React.ReactNode;onClick:()=>void}) {
  const ref=useRef<HTMLButtonElement>(null)
  // Native custom events allow touch drops to target the same slots as mouse drag and drop.
  const attach=(el:HTMLButtonElement|null)=>{
    if(ref.current)ref.current.removeEventListener('piece-drop',(ref.current as HTMLButtonElement & {dropHandler?:EventListener}).dropHandler!)
    ref.current=el
    if(el){const handler:EventListener=e=>onPlace((e as CustomEvent<string>).detail)
      ;(el as HTMLButtonElement & {dropHandler?:EventListener}).dropHandler=handler;el.addEventListener('piece-drop',handler)}
  }
  return <button ref={attach} type="button" data-puzzle-slot={index} aria-label={'Место '+(index+1)}
    onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();onPlace(e.dataTransfer.getData('text/plain'))}}
    onClick={onClick}>{children}</button>
}

export function PuzzleForm({puzzle,onSolve,busy}:{puzzle:GamePuzzle;onSolve:(answer:string|string[])=>void;busy:boolean}) {
  const count=puzzle.kind==='match'?puzzle.rows.length:puzzle.options.length
  const [slots,setSlots]=useState<(string|null)[]>(Array(count).fill(null))
  const [selected,setSelected]=useState<string|null>(null)
  const [answer,setAnswer]=useState('')
  const [shift,setShift]=useState(0)
  const codeLength=puzzle.code_length||3
  const dialStart=useRef<{i:number;x:number}|null>(null)
  const ringStart=useRef<{angle:number;shift:number}|null>(null)
  function angle(e:PointerEvent<HTMLDivElement>) {
    const r=e.currentTarget.getBoundingClientRect()
    return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)
  }
  function place(index:number,tile=selected) {
    if(!tile||!puzzle.options.includes(tile))return
    setSlots(old=>old.map((v,i)=>i===index?tile:v===tile?null:v));setSelected(null)
  }
  function slotClick(i:number) {
    if(selected)place(i)
    else if(slots[i]){setSelected(slots[i]);setSlots(old=>old.map((v,j)=>j===i?null:v))}
  }
  function digit(index:number,delta:number) {
    setAnswer(old=>{const digits=(old+'0'.repeat(codeLength)).slice(0,codeLength).split('')
      digits[index]=String((Number(digits[index])+delta%10+10)%10);return digits.join('')})
  }
  function photo(t:string) {
    const n=Number(t)-1,[x,y,w,h]=puzzle.image_rect||[0,0,1,1]
    const rect:Rect=[x+(n%2)*w/2,y+Math.floor(n/2)*h/2,w/2,h/2]
    return <SceneCrop image={puzzle.image||''} rect={rect} label=""/>
  }
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  return <div className="game-puzzle">
    <p>{puzzle.id==='envelopes'&&puzzle.prompt.startsWith('Красный:')?'На каждом конверте своя надпись. Только одна верна. Где приглашение?':puzzle.prompt}</p>
    {(puzzle.kind==='order'||puzzle.kind==='photo'||puzzle.kind==='match')&&<>
      <p className="puzzle-instruction">Перетащи фрагмент на место или нажми на него, затем на место.</p>
      <div className={'puzzle-tray '+(puzzle.kind==='photo'?'photo-tray':'')}>
        {puzzle.options.map(t=><Piece key={t} value={t} chosen={selected===t} disabled={slots.includes(t)}
          onSelect={()=>setSelected(t)}>{puzzle.kind==='photo'?photo(t):t}</Piece>)}
      </div>
      <div className={'puzzle-slots '+(puzzle.kind==='photo'?'photo-slots':'')}>
        {slots.map((t,i)=><div className="puzzle-slot" key={i}>
          {puzzle.kind==='match'&&<span>{puzzle.rows[i]}</span>}
          <Slot index={i} onPlace={v=>place(i,v)} onClick={()=>slotClick(i)}>
            {t?(puzzle.kind==='photo'?photo(t):t):(puzzle.kind==='photo'?String(i+1):'Место '+(i+1))}
          </Slot>
        </div>)}
      </div>
      <button className="game-action" disabled={busy||slots.some(v=>!v)} onClick={()=>onSolve(slots as string[])}>
        {puzzle.kind==='match'?'Проверить':'Проверить сборку'}</button>
    </>}
    {puzzle.kind==='choice'&&<fieldset><legend>Твой ответ</legend>{puzzle.options.map((o,i)=><label className={'game-option '+(puzzle.id==='envelopes'?'envelope-option':'')} key={o}>
      <input type="radio" name={puzzle.id} checked={answer===o} onChange={()=>setAnswer(o)}/>
      {puzzle.id==='envelopes'&&<><svg viewBox="0 0 56 40" aria-hidden="true"><rect x="1" y="1" width="54" height="38" rx="3" fill={['#bd655e','#7795ac','#8a9a6d'][i%3]} stroke="#6b4d35"/>
        <path d="M2 3 L28 23 L54 3 M2 38 L21 19 M54 38 L35 19" fill="none" stroke="#674a35" strokeWidth="1.5"/></svg>
        <span><b>{o}</b><small>{['«Приглашение в синем»','«Приглашение не в красном»','«Приглашение не в синем»'][i]}</small></span></>}
      {puzzle.id!=='envelopes'&&o}</label>)}
      <button className="game-action" disabled={busy||!answer} onClick={()=>onSolve(answer)}>Проверить</button></fieldset>}
    {puzzle.kind==='code'&&<>
      <div className="code-dials">{Array.from({length:codeLength},(_,i)=>i).map(i=><div key={i}>
        <button aria-label={'Увеличить цифру '+(i+1)} onClick={()=>digit(i,1)}>＋</button>
        <div className="lock-disc" style={{'--turn':Number((answer+'000')[i])*36+'deg'} as CSSProperties} aria-label={'Диск '+(i+1)} onPointerDown={e=>{
          dialStart.current={i,x:e.clientX};e.currentTarget.setPointerCapture(e.pointerId)
        }} onPointerMove={e=>{if(dialStart.current?.i===i){
          const delta=Math.trunc((e.clientX-dialStart.current.x)/24)
          if(delta){digit(i,delta);dialStart.current.x+=delta*24}
        }}} onPointerUp={()=>{dialStart.current=null}} onPointerCancel={()=>{dialStart.current=null}}>
          <b>{(answer+'000')[i]}</b>
        </div>
        <button aria-label={'Уменьшить цифру '+(i+1)} onClick={()=>digit(i,-1)}>−</button>
      </div>)}</div>
      <label className="game-field">Код<input inputMode="numeric" pattern="[0-9]*" maxLength={codeLength} value={answer} onChange={e=>setAnswer(e.target.value.replace(/\D/g,''))}/></label>
      <button className="game-action" disabled={busy||answer.length!==codeLength} onClick={()=>onSolve(answer)}>Открыть замок</button>
    </>}
    {puzzle.kind==='cipher'&&<>
      <div className="cipher-ring" style={{transform:'rotate('+shift*360/26+'deg)'}} aria-hidden="true"
        onPointerDown={e=>{ringStart.current={angle:angle(e),shift};e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerMove={e=>{if(ringStart.current){let delta=angle(e)-ringStart.current.angle
          if(delta>Math.PI)delta-=2*Math.PI;if(delta< -Math.PI)delta+=2*Math.PI
          setShift((ringStart.current.shift+Math.round(delta*26/(2*Math.PI))+26)%26)}}}
        onPointerUp={()=>{ringStart.current=null}} onPointerCancel={()=>{ringStart.current=null}}>
        {alphabet.split('').map((l,i)=><span key={l} style={{transform:'rotate('+i*360/26+'deg) translateY(-76px)'}}>{l}</span>)}
      </div>
      <label className="game-field">Сдвиг кольца
        <input type="range" min="0" max="25" value={shift} onChange={e=>setShift(Number(e.target.value))}/></label>
      <p className="cipher-pair">Y → {alphabet[(24-shift+26)%26]}</p>
      <label className="game-field">Расшифрованное слово<input autoCapitalize="characters" spellCheck={false} value={answer} maxLength={12} onChange={e=>setAnswer(e.target.value.toUpperCase())}/></label>
      <button className="game-action" disabled={busy||!answer} onClick={()=>onSolve(answer)}>Прочитать записку</button>
    </>}
  </div>
}
