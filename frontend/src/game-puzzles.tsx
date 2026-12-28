import { useEffect, useRef, useState, type PointerEvent, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { SceneCrop } from './game-scene'
import type { GamePuzzle, Rect } from './game-types'

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const wrapLetter=(n:number)=>(n%26+26)%26
export const decodeCipher=(text:string,shift:number)=>Array.from(text,l=>
  alphabet[wrapLetter(alphabet.indexOf(l)-shift)]||l).join('')

function ClockFace({minutes,label}:{minutes:number;label:string}) {
  const hour=minutes/60*30,minute=(minutes%60)*6
  return <svg viewBox="0 0 100 100" role="img" aria-label={label}>
    <circle cx="50" cy="50" r="48" fill="#f3e2bf" stroke="#80572e" strokeWidth="3"/>
    {Array.from({length:60},(_,i)=><path key={i} d={i%5===0?'M50 5v6':'M50 6v3'}
      transform={'rotate('+i*6+' 50 50)'} stroke="#79552d" strokeWidth={i%5===0?1.8:1}/>)}
    {Array.from({length:12},(_,i)=>{const a=(i+1)*Math.PI/6;return <text key={i}
      x={50+33*Math.sin(a)} y={53-33*Math.cos(a)} textAnchor="middle" fontSize="8" fill="#49311c">{i+1}</text>})}
    <path d="M50 50V27" transform={'rotate('+hour+' 50 50)'} stroke="#52361d" strokeWidth="4" strokeLinecap="round"/>
    <path d="M50 50V15" transform={'rotate('+minute+' 50 50)'} stroke="#52361d" strokeWidth="2.5" strokeLinecap="round"/>
    <circle cx="50" cy="50" r="3" fill="#80572e"/>
  </svg>
}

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

export function PuzzleForm({puzzle,onSolve,busy,draftKey}:{puzzle:GamePuzzle;onSolve:(answer:string|string[])=>void;busy:boolean;draftKey:string}) {
  const count=puzzle.kind==='match'?puzzle.rows.length:puzzle.options.length
  const [saved]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(draftKey)||'{}') as {
    slots?: (string|null)[];answer?:string;shift?:number;clock?:number;wait?:string
  }}catch{return {}}})
  const [slots,setSlots]=useState<(string|null)[]>(saved.slots?.length===count?saved.slots:Array(count).fill(null))
  const [selected,setSelected]=useState<string|null>(null)
  const [answer,setAnswer]=useState(saved.answer||'')
  const [shift,setShift]=useState(saved.shift||0)
  const [clock,setClock]=useState(saved.clock??1080)
  const [wait,setWait]=useState(saved.wait||'')
  const clockText=String(Math.floor(clock/60)).padStart(2,'0')+':'+String(clock%60).padStart(2,'0')
  useEffect(()=>{sessionStorage.setItem(draftKey,JSON.stringify({slots,answer,shift,clock,wait}))},[draftKey,slots,answer,shift,clock,wait])
  const codeLength=puzzle.code_length||3
  const dialStart=useRef<{i:number;angle:number;carry:number}|null>(null)
  const ringStart=useRef<{angle:number;carry:number}|null>(null)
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
  const cipherText=puzzle.prompt.match(/[A-Z]{2,}/)?.[0]||''
  const decoded=decodeCipher(cipherText,shift)
  return <div className={'game-puzzle puzzle-'+puzzle.kind+' puzzle-'+puzzle.id}>
    <p>{puzzle.id==='envelopes'&&puzzle.prompt.startsWith('Красный:')?'На каждом конверте своя надпись. Только одна верна. Где приглашение?':puzzle.prompt}</p>
    {(puzzle.kind==='order'||puzzle.kind==='photo'||puzzle.kind==='match')&&<>
      {!!puzzle.evidence?.length&&<aside className="puzzle-evidence"><b>Записи Лорана</b>
        <ul>{puzzle.evidence.map(e=><li key={e}>{e}</li>)}</ul></aside>}
      <p className="puzzle-instruction">{puzzle.kind==='match'?'Выбери запись, затем имя гостя.':puzzle.id==='assemble'?'Перетащи обрывок или нажми на него, затем на место. Читай строки слева направо.':'Перетащи фрагмент на место или нажми на него, затем на место.'}</p>
      {puzzle.kind==='match'&&<div className="journal-heading">Журнал регистрации <small>Записи гостей</small></div>}
      {puzzle.id==='assemble'&&<h3 className="note-section-title">Обрывки</h3>}
      <div className={'puzzle-tray '+(puzzle.kind==='photo'?'photo-tray':'')}>
        {puzzle.options.map(t=><Piece key={t} value={t} chosen={selected===t} disabled={slots.includes(t)}
          onSelect={()=>setSelected(t)}>{puzzle.kind==='photo'?photo(t):t}</Piece>)}
      </div>
      {puzzle.id==='assemble'&&<h3 className="note-section-title">Записка</h3>}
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
      {puzzle.id==='assemble'&&slots.some(Boolean)&&<button type="button" className="game-plain" onClick={()=>{setSlots(Array(count).fill(null));setSelected(null)}}>Очистить сборку</button>}
    </>}
    {puzzle.id==='schedule'&&puzzle.kind==='choice'&&<div className="schedule-evidence">
      <svg viewBox="0 0 80 80" aria-label="Часы показывают 18:00" role="img">
        <circle cx="40" cy="40" r="37" fill="#eedab3" stroke="#79552d" strokeWidth="3"/>
        {Array.from({length:12},(_,i)=><path key={i} d="M40 8v5" stroke="#79552d" strokeWidth="2" transform={'rotate('+i*30+' 40 40)'}/>)}
        <path d="M40 40v-24 M40 40v18" stroke="#5d4029" strokeWidth="3" strokeLinecap="round"/>
        <circle cx="40" cy="40" r="3" fill="#79552d"/>
      </svg><div><b>Часы на платформе</b><p>18:00</p></div>
    </div>}
    {puzzle.id==='schedule'&&puzzle.kind==='choice'&&<fieldset className="timetable"><legend>Расписание поездов</legend>
      {puzzle.options.map(o=><label key={o} className="timetable-row">
        <input type="radio" name={puzzle.id} aria-label={o} checked={answer===o} onChange={()=>setAnswer(o)}/>
        <span>{o.split(', ')[0]}</span>{o.includes(', ')&&<b>{o.split(', ')[1]}</b>}
      </label>)}
      <button className="game-action" disabled={busy||!answer} onClick={()=>onSolve(answer)}>Проверить</button>
    </fieldset>}
    {puzzle.kind==='timetable'&&<>
      <div className="schedule-evidence"><ClockFace minutes={1080} label="Часовая стрелка на 6, минутная на 12"/>
        <div><b>Часы на платформе</b>{puzzle.evidence?.map(e=><p key={e}>{e}</p>)}</div></div>
      <div className="timetable"><b>Расписание прибытий</b>{puzzle.options.map(o=><div className="timetable-row" key={o}>
        <span>{o.split(', ')[0]}</span><b>{o.split(', ')[1]}</b></div>)}</div>
      <fieldset className="clock-adjust"><legend>1. Точное время</legend>
        <div className="clock-controls">
          <button type="button" aria-label="Убавить час" onClick={()=>setClock(v=>(v+1380)%1440)}>− час</button>
          <output aria-live="polite">{clockText}</output>
          <button type="button" aria-label="Прибавить час" onClick={()=>setClock(v=>(v+60)%1440)}>+ час</button>
        </div>
        <div className="clock-controls">
          <button type="button" aria-label="Убавить 5 минут" onClick={()=>setClock(v=>(v+1435)%1440)}>− 5 мин</button>
          <button type="button" aria-label="Прибавить 5 минут" onClick={()=>setClock(v=>(v+5)%1440)}>+ 5 мин</button>
        </div>
      </fieldset>
      <fieldset><legend>2. Ближайший поезд</legend>{puzzle.options.map(o=>{
        const name=o.split(', ')[0]
        return <label className="game-option" key={name}><input type="radio" name="next-train" checked={answer===name}
          onChange={()=>setAnswer(name)}/>{name}</label>
      })}</fieldset>
      <label className="game-field">3. Сколько минут до прибытия?
        <input type="text" inputMode="numeric" value={wait} onChange={e=>setWait(e.target.value.replace(/\D/g,'').slice(0,3))}/>
      </label>
      <button className="game-action" disabled={busy||!answer||!wait} onClick={()=>onSolve([clockText,answer,wait])}>Проверить</button>
    </>}
    {puzzle.id==='envelopes'&&<div className={'envelope-tray'+(puzzle.evidence?.length===4?' four-envelopes':'')}>{puzzle.options.map((o,i)=>
      <button key={o} className="envelope-option" disabled={busy} onClick={()=>onSolve(o)}>
        <svg viewBox="0 0 90 60" aria-hidden="true"><rect x="1" y="1" width="88" height="58" rx="3" fill={['#bd655e','#7795ac','#8a9a6d','#d5aa55'][i]} stroke="#6b4d35"/>
          <path d="M2 3 L45 33 L88 3 M2 58 L34 27 M88 58 L56 27" fill="none" stroke="#674a35" strokeWidth="1.5"/></svg>
        <b>{o}</b><small>{puzzle.evidence?.[i]||['«Приглашение в синем»','«Приглашение не в красном»','«Приглашение не в синем»'][i]}</small>
      </button>)}</div>}
    {puzzle.kind==='choice'&&!['envelopes','schedule'].includes(puzzle.id)&&<fieldset><legend>Твой ответ</legend>{puzzle.options.map((o,i)=><label className="game-option" key={o}>
      <input type="radio" name={puzzle.id} checked={answer===o} onChange={()=>setAnswer(o)}/>
      {o}</label>)}
      <button className="game-action" disabled={busy||!answer} onClick={()=>onSolve(answer)}>Проверить</button></fieldset>}
    {puzzle.kind==='code'&&<>
      <div className="code-dials">{Array.from({length:codeLength},(_,i)=>i).map(i=><div key={i}>
        <button aria-label={'Увеличить цифру '+(i+1)} onClick={()=>digit(i,1)}>＋</button>
        <div className="lock-disc" style={{'--turn':Number(answer.padEnd(codeLength,'0')[i])*36+'deg'} as CSSProperties} aria-label={'Диск '+(i+1)} onPointerDown={e=>{
          dialStart.current={i,angle:angle(e),carry:0};e.currentTarget.setPointerCapture(e.pointerId)
        }} onPointerMove={e=>{if(dialStart.current?.i===i){
          const current=angle(e),d=dialStart.current
          let delta=current-d.angle
          if(delta>Math.PI)delta-=2*Math.PI;if(delta< -Math.PI)delta+=2*Math.PI
          d.angle=current;d.carry+=delta
          const step=2*Math.PI/10,turns=Math.trunc(d.carry/step)
          if(turns){digit(i,turns);d.carry-=turns*step}
        }}} onPointerUp={()=>{dialStart.current=null}} onPointerCancel={()=>{dialStart.current=null}}>
          <b>{answer.padEnd(codeLength,'0')[i]}</b>
        </div>
        <button aria-label={'Уменьшить цифру '+(i+1)} onClick={()=>digit(i,-1)}>−</button>
      </div>)}</div>
      <label className="game-field">Код<input inputMode="numeric" pattern="[0-9]*" maxLength={codeLength} value={answer} onChange={e=>setAnswer(e.target.value.replace(/\D/g,''))}/></label>
      <button className="game-action" disabled={busy||answer.length!==codeLength} onClick={()=>onSolve(answer)}>Открыть замок</button>
    </>}
    {puzzle.kind==='cipher'&&<>
      <div className="cipher-dial" aria-label="Поворотное кольцо шифра"
        onPointerDown={e=>{ringStart.current={angle:angle(e),carry:0};e.currentTarget.setPointerCapture(e.pointerId)}}
        onPointerMove={e=>{if(ringStart.current){const current=angle(e);let delta=current-ringStart.current.angle
          if(delta>Math.PI)delta-=2*Math.PI;if(delta< -Math.PI)delta+=2*Math.PI
          ringStart.current.angle=current;ringStart.current.carry+=delta
          const step=2*Math.PI/26,turns=Math.trunc(ringStart.current.carry/step)
          if(turns){setShift(old=>wrapLetter(old+turns));ringStart.current.carry-=turns*step}
        }}}
        onPointerUp={()=>{ringStart.current=null}} onPointerCancel={()=>{ringStart.current=null}}>
        <div className="cipher-outer" aria-hidden="true">{alphabet.split('').map((l,i)=><span key={l}
          style={{transform:'rotate('+i*360/26+'deg) translateY(calc(-1 * var(--outer-radius))) rotate('+(-i*360/26)+'deg)'}}>{l}</span>)}</div>
        <div className="cipher-ring" style={{transform:'rotate('+(shift*360/26)+'deg)'}} aria-hidden="true">
          {alphabet.split('').map((l,i)=><span key={l} style={{transform:'rotate('+i*360/26+'deg) translateY(calc(-1 * var(--inner-radius))) rotate('+(-(i+shift)*360/26)+'deg)'}}>{l}</span>)}
        </div>
        <b aria-hidden="true">{shift}</b>
      </div>
      <label className="game-field">Сдвиг кольца
        <input type="range" min="0" max="25" value={shift} onChange={e=>setShift(Number(e.target.value))}/></label>
      <div className="cipher-pair" aria-live="polite">{cipherText?cipherText.split('').map((letter,i)=><span key={i}>
        <b>{letter}</b><small>↓</small><b>{decoded[i]}</b></span>):'Выбери сдвиг кольца'}</div>
      <label className="game-field">Расшифрованное слово<input autoCapitalize="characters" spellCheck={false} value={answer} maxLength={12} onChange={e=>setAnswer(e.target.value.toUpperCase())}/></label>
      <button className="game-action" disabled={busy||(!answer&&(!shift||!decoded))} onClick={()=>onSolve(answer||decoded)}>Прочитать записку</button>
    </>}
  </div>
}
