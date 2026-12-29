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

export function EvidencePuzzle({puzzle,busy,onSolve,onEdit}:{puzzle:GamePuzzle;busy:boolean;onSolve:(v:string[])=>void;onEdit:()=>void}) {
  const [row,setRow]=useState(''),[support,setSupport]=useState(''),[quote,setQuote]=useState('')
  const [slot,setSlot]=useState<'main'|'support'>('main')
  const two=puzzle.supporting_record
  function selectRecord(r:string) {
    if(two&&slot==='support'){setSupport(r);if(row===r)setRow('')}
    else {setRow(r);if(support===r)setSupport('');if(two)setSlot('support')}
    setQuote('');onEdit()
  }
  return <div className="evidence-game">
    <p>{puzzle.prompt}</p>
    {two&&<blockquote className="ledger-testimony">{puzzle.testimony}</blockquote>}
    {two&&<div className="ledger-slots" aria-label="Выбор записей">
      <button type="button" aria-pressed={slot==='main'} onClick={()=>setSlot('main')}>
        <b>1. Объявление</b><span>{row||'Выбери строку журнала'}</span>
      </button>
      <button type="button" aria-pressed={slot==='support'} onClick={()=>setSlot('support')}>
        <b>2. Проверка света</b><span>{support||'Выбери строку журнала'}</span>
      </button>
    </div>}
    <div className="ledger-paper">
      <div className="ledger-title">Журнал управляющего <small>18 сентября</small></div>
      {puzzle.rows.map(r=><button type="button" key={r} className={row===r||support===r?'selected':''}
        aria-pressed={row===r||support===r} onClick={()=>selectRecord(r)}>
        {r}{two&&row===r?' · 1':two&&support===r?' · 2':''}
      </button>)}
    </div>
    {row&&(!two||support)&&<fieldset className="quote-links"><legend>{two?'3. Выбери вывод по показаниям':'Свяжи запись с репликой Мореля'}</legend>
      {(puzzle.evidence||[]).map(q=><label key={q}><input type="radio" name="villa-quote" checked={quote===q}
        onChange={()=>{setQuote(q);onEdit()}}/>{q}</label>)}
    </fieldset>}
    <button className="game-action" type="button" disabled={busy||!row||!!two&&!support||!quote}
      onClick={()=>onSolve(two?[row,support,quote]:[row,quote])}>Проверить улику</button>
  </div>
}

export function DeductionPuzzle({puzzle,busy,onSolve,onEdit}:{puzzle:GamePuzzle;busy:boolean;onSolve:(v:string[])=>void;onEdit:()=>void}) {
  const questions=puzzle.questions||[]
  const [answers,setAnswers]=useState<string[]>(()=>questions.map(()=>''))
  const [step,setStep]=useState(0),[sourcesOpen,setSourcesOpen]=useState(true)
  const question=questions[step]
  if(!question)return null
  const valid=(i:number)=>questions[i].input==='time'?/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(answers[i])
    :questions[i].input==='number'?/^[0-9]+$/.test(answers[i]):!!answers[i]
  function choose(value:string) {
    setAnswers(old=>old.map((a,i)=>i===step?value:a))
    onEdit()
  }
  function move(index:number) {
    setStep(index);setSourcesOpen(false)
  }
  return <div className="deduction-game">
    <p>{puzzle.prompt}</p>
    <details className="deduction-sources" open={sourcesOpen} onToggle={e=>setSourcesOpen(e.currentTarget.open)}>
      <summary>Материалы дела</summary>
      <div className="deduction-paper">{puzzle.sources?.map((source,i)=><p key={i}>{source}</p>)}</div>
    </details>
    <nav className="deduction-steps" aria-label="Вопросы проверки">
      {questions.map((q,i)=><button type="button" key={q.text} aria-label={'Вопрос '+(i+1)}
        aria-current={step===i?'step':undefined} onClick={()=>move(i)}>{i+1}{answers[i]?' ✓':''}</button>)}
    </nav>
    <fieldset className="deduction-question">
      <legend>{step+1}. {question.text}</legend>
      {question.input==='number'||question.input==='time'
        ?<input className="deduction-input" aria-label={question.text} type={question.input==='time'?'time':'text'}
          inputMode={question.input==='number'?'numeric':undefined} maxLength={question.input==='number'?4:undefined}
          value={answers[step]} onChange={e=>choose(e.target.value)}/>
        :question.options.map(option=><label key={option} className={answers[step]===option?'chosen':''}>
        <input type="radio" name={'deduction-'+step} checked={answers[step]===option} onChange={()=>choose(option)}/>
        <span>{option}</span>
      </label>)}
    </fieldset>
    <div className="deduction-actions">
      {step>0&&<button type="button" className="game-plain" onClick={()=>move(step-1)}>Назад</button>}
      {step<questions.length-1
        ?<button type="button" className="game-action" disabled={!valid(step)} onClick={()=>move(step+1)}>Дальше</button>
        :<button type="button" className="game-action" disabled={busy||questions.some((_,i)=>!valid(i))}
          onClick={()=>onSolve(answers)}>Проверить выводы</button>}
    </div>
  </div>
}
