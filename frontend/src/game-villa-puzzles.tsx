import { useRef, useState, type PointerEvent } from 'react'
import type { GamePuzzle } from './game-types'

export function SeatingPuzzle({puzzle,busy,onSolve}:{puzzle:GamePuzzle;busy:boolean;onSolve:(v:string[])=>void}) {
  const [seats,setSeats]=useState<(string|null)[]>([null,null,null])
  const [selected,setSelected]=useState<string|null>(null),[error,setError]=useState('')
  const [ghost,setGhost]=useState<{name:string;x:number;y:number}|null>(null)
  const drag=useRef<{name:string;x:number;y:number;moved:boolean}|null>(null)
  function assign(name:string,index:number) {
    setSeats(old=>{
      const next=[...old],from=old.indexOf(name),displaced=old[index]
      if(from>=0&&from!==index)next[from]=displaced
      next[index]=name;return next
    })
    setSelected(null);setError('')
  }
  function down(e:PointerEvent<HTMLButtonElement>,name:string) {
    if(busy||e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={name,x:e.clientX,y:e.clientY,moved:false}
  }
  function move(e:PointerEvent<HTMLButtonElement>) {
    const d=drag.current;if(!d)return
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>8)d.moved=true
    if(d.moved)setGhost({name:d.name,x:e.clientX+10,y:e.clientY-55})
  }
  function up(e:PointerEvent<HTMLButtonElement>) {
    const d=drag.current;drag.current=null;setGhost(null);if(!d)return
    if(d.moved){
      const seat=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-seat]')
      if(seat)assign(d.name,Number(seat.dataset.seat))
    }else setSelected(d.name)
  }
  function check() {
    if(seats[0]!=='Верне')setError('Верне должен сидеть во главе стола.')
    else if(seats[1]!=='Клара')setError('Справа от Верне должно быть место Клары.')
    else if(seats[2]!=='Рено')setError('Рено должен сидеть напротив Клары.')
    else onSolve(seats as string[])
  }
  const card=(name:string)=><button type="button" className={'name-card '+(selected===name?'selected':'')}
    aria-pressed={selected===name} onPointerDown={e=>down(e,name)} onPointerMove={move} onPointerUp={up}
    onPointerCancel={()=>{drag.current=null;setGhost(null)}} onClick={e=>{if(e.detail===0)setSelected(name)}}>{name}</button>
  return <div className="seating-game">
    <p>{puzzle.prompt}</p>
    <p className="puzzle-instruction">Право указано со стороны Верне, сидящего во главе. Перенеси таблички или выбери имя и место.</p>
    <div className="seating-table">
      {puzzle.rows.map((label,i)=><div className={'seat-position seat-'+i} key={label}>
        <button type="button" data-seat={i} className="seat-target" aria-label={label+(seats[i]?', '+seats[i]:'')}
          onClick={()=>{if(selected)assign(selected,i);else if(seats[i])setSelected(seats[i])}}>
          {seats[i]||label}
        </button>
      </div>)}
    </div>
    <div className="name-tray">{puzzle.options.filter(n=>!seats.includes(n)).map(n=><div key={n}>{card(n)}</div>)}</div>
    {selected&&seats.includes(selected)&&<p className="puzzle-instruction">Выбрано место с именем {selected}. Нажми другое место для обмена.</p>}
    {ghost&&<div className="name-card name-ghost" style={{left:ghost.x,top:ghost.y}}>{ghost.name}</div>}
    {error&&<p className="puzzle-feedback" role="status">{error}</p>}
    <button className="game-action" type="button" disabled={busy||seats.some(n=>!n)} onClick={check}>Проверить рассадку</button>
  </div>
}

export function EvidencePuzzle({puzzle,busy,onSolve}:{puzzle:GamePuzzle;busy:boolean;onSolve:(v:string[])=>void}) {
  const [row,setRow]=useState(''),[quote,setQuote]=useState('')
  return <div className="evidence-game">
    <p>{puzzle.prompt}</p>
    <div className="ledger-paper">
      <div className="ledger-title">Журнал управляющего <small>18 сентября</small></div>
      {puzzle.rows.map(r=><button type="button" key={r} className={row===r?'selected':''}
        aria-pressed={row===r} onClick={()=>{setRow(r);setQuote('')}}>{r}</button>)}
    </div>
    {row&&<fieldset className="quote-links"><legend>Свяжи запись с репликой Мореля</legend>
      {(puzzle.evidence||[]).map(q=><label key={q}><input type="radio" name="villa-quote" checked={quote===q}
        onChange={()=>setQuote(q)}/>{q}</label>)}
    </fieldset>}
    <button className="game-action" type="button" disabled={busy||!row||!quote} onClick={()=>onSolve([row,quote])}>Проверить улику</button>
  </div>
}
