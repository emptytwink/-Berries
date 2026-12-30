import { useEffect, useRef, useState } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'
import { usePieceDrag } from '../../minigames/usePieceDrag'

type Option = { id: string; text: string }
type Row = { id: string; text: string; group: string; options: Option[] }
type Data = { mode: string; rows: Row[]; verified: Record<string,string>;
  cards: { name: string; role: string; actions: string; testimony: string }[]; responses: string[] }

const questions: Record<string,string> = {
  suspect: 'Инспектор спрашивает, как выбранное объяснение связано с передачей картины и заявлением о месте.',
  motive: 'Какой документ подтверждает противоречие и кто отвечал за оформление?',
  alibi: 'Где находился свидетельствуемый человек в пределах заявленного интервала?',
  events: 'Что источник подтверждает прямо, а чего его автор не видел?',
  board: 'Какая связь между источниками ещё требует проверки?',
  traces: 'Какое письмо или запись объясняет каждый след?',
  history: 'Какое событие произошло раньше следующего?',
}

function Interview({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const data = puzzle.data as unknown as Data
  const verified = data.verified || {}
  const index = data.rows.findIndex(row => !verified[row.id])
  const [choice, setChoice] = useState('')
  const [submittedStep, setSubmittedStep] = useState<number|null>(null)
  const current = data.rows[index]
  return <section className="ch09-interview" aria-label="Допрос с предъявлением доказательств">
    <p>{puzzle.prompt}</p>
    <ol className="ch09-interview-history">
      {data.rows.slice(0, Math.max(0,index)).map((row,i)=><li key={row.id}>
        <strong>{row.text}</strong><p>{row.options.find(o=>o.id===verified[row.id])?.text}</p>
        <small>{data.responses[i]}</small>
      </li>)}
    </ol>
    {current && <fieldset disabled={busy}>
      <legend>Шаг {index+1} из {data.rows.length}</legend>
      <h3>{current.text}</h3>
      <p>Выбери доказательство для предъявления.</p>
      <div className="ch09-interview-options">{current.options.map(option=><label key={option.id}>
        <input type="radio" value={option.id} name={puzzle.id+'-'+current.id} checked={choice===option.id}
          onChange={()=>{setChoice(option.id);setSubmittedStep(null);onEdit()}}/>{option.text}
      </label>)}</div>
      {submittedStep===index&&!busy&&<p role="status">Делорм просит уточнить. Проверь, какое свидетельство опровергает его слова.</p>}
      <button type="button" className="game-action" disabled={!choice||busy} onClick={()=>{
        const answer=data.rows.map((row,i)=>verified[row.id] || (i===index?choice:''))
        setSubmittedStep(index);setChoice('');onSolve(answer)
      }}>Предъявить доказательство</button>
    </fieldset>}
  </section>
}

export function EvidenceBoard(props: ChapterPuzzleProps) {
  if ((props.puzzle.data as unknown as Data).mode === 'interview') return <Interview {...props}/>
  return <Connections {...props}/>
}

function Connections({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const data = puzzle.data as unknown as Data
  const key='mini-links:'+puzzle.id
  const [values,setValues] = useState<Record<string,string>>(()=>{
    try {
      const saved=JSON.parse(sessionStorage.getItem(key)||'{}') as Record<string,string>
      return Object.fromEntries(data.rows.filter(r=>r.options.some(o=>o.id===saved[r.id])).map(r=>[r.id,saved[r.id]]))
    }catch{return {}}
  })
  useEffect(()=>{try{sessionStorage.setItem(key,JSON.stringify(values))}catch{/* storage unavailable */}},[key,values])
  const [selected,setSelected] = useState<{row:string;id:string}|null>(null)
  const [submitted,setSubmitted] = useState(false)
  const [preview,setPreview] = useState<string|null>(null)
  const root=useRef<HTMLElement>(null)
  const targets=useRef(new Map<string,DOMRect>())
  const verified = data.verified || {}
  const value = (id:string) => verified[id] || values[id] || ''
  const ready = data.rows.some(r=>!verified[r.id] && !!value(r.id))
  const suspectQuestion = values.person==='renault'
    ? 'Инспектор спрашивает, как газетный псевдоним связан с передачей картины.'
    : values.person==='clara'
      ? 'Инспектор спрашивает, что связывает личную встречу с оформлением передачи.'
      : 'Инспектор спрашивает, какое противоречие связывает выбранного участника с документами и местом.'
  const interval = ({t1:[29.41,70.59],t2:[0,29.41],t3:[70.59,100]} as Record<string,number[]>)[value('claim-time')]
  const sight = ({s1:37.65,s2:17.65,s3:82.35} as Record<string,number>)[value('sighting-time')]

  function choose(row:string, id:string) {
    if (verified[row] || busy) return
    setValues(v=>({...v,[row]:id})); setSubmitted(false); onEdit()
  }
  function place(row:Row, source:{row:string;id:string}|null) {
    if (source && row.options.some(o=>o.id===source.id)) {
      choose(row.id,source.id); setSelected(null)
    }
  }
  function cacheTargets() {
    targets.current.clear()
    root.current?.querySelectorAll<HTMLElement>('[data-link-row]').forEach(el =>
      targets.current.set(el.dataset.linkRow!,el.getBoundingClientRect()))
  }
  const drag=usePieceDrag({
    disabled:busy,
    getTarget:(source,p)=>{
      const option=source.split(':')[1]
      for(const [id,r] of targets.current) if(!verified[id]&&data.rows.find(row=>row.id===id)?.options.some(o=>o.id===option)
        &&p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom)return id
      return null
    },
    getSnapRect:id=>targets.current.get(id)||null,
    onPreview:id=>setPreview(id),
    onDrop:(source,target)=>{
      const [row,id]=source.split(':')
      const dest=data.rows.find(r=>r.id===target)
      if(dest)place(dest,{row,id})
    },
  })
  function renderRow(row:Row, index:number) {
    return <div className={'ch09-row'+(verified[row.id]?' is-verified':'')} key={row.id}
      data-link-row={row.id} data-preview={preview===row.id||undefined}>
      <label htmlFor={puzzle.id+'-'+row.id}>{index+1}. {row.text}</label>
      {data.mode==='board'&&!verified[row.id]&&<details className="ch09-card-picker"><summary>Карточки улик</summary>
        <div className="ch09-chips" aria-label="Карточки улик">
          {row.options.map(o=><button type="button" key={o.id} {...drag.bindPiece(row.id+':'+o.id)} disabled={busy}
            aria-pressed={selected?.row===row.id&&selected.id===o.id}
            onClick={()=>setSelected({row:row.id,id:o.id})}>{o.text}</button>)}
          <button type="button" disabled={!selected||!row.options.some(o=>o.id===selected.id)}
            onClick={()=>place(row,selected)}>Поместить в связь</button>
        </div></details>}
      <select id={puzzle.id+'-'+row.id} value={value(row.id)} disabled={busy||!!verified[row.id]}
        onChange={e=>choose(row.id,e.target.value)}>
        <option value="">Выбери вариант</option>
        {row.options.map(o=><option key={o.id} value={o.id}>{o.text}</option>)}
      </select>
      {verified[row.id]&&<small>✓ Связь подтверждена</small>}
    </div>
  }
  return <section className="ch09-board" data-mode={data.mode} ref={root} onPointerDownCapture={cacheTargets}>
    <p>{puzzle.prompt}</p>
    {data.mode==='suspect'&&<div className="ch09-cards">
      {data.cards.map(c=><article key={c.name}>
        <h3>{c.name}</h3><small>{c.role}</small><p>{c.actions}</p><p>{c.testimony}</p>
      </article>)}
    </div>}
    {data.mode==='alibi'&&<div className="ch09-timeline" aria-label="Шкала времени">
      <div className="ch09-time-labels"><span>21:15</span><span>21:40</span><span>22:40</span></div>
      <div className="ch09-time-track">
        {interval&&<span className="ch09-time-interval" style={{left:interval[0]+'%',width:Math.max(1,interval[1]-interval[0])+'%'}}/>}
        {sight!==undefined&&<span className="ch09-time-point" style={{left:sight+'%'}}/>}
      </div>
      <small>Полоса показывает заявление, отметка показывает наблюдение.</small>
    </div>}
    {data.mode==='board'&&<p className="ch09-help">Перенеси карточку в поле связи или выбери её в списке.</p>}
    {data.mode==='traces'?<div className="ch09-logic">
      <table>
        <caption>Сопоставь участника с источником</caption>
        <thead><tr><th scope="col">Участник</th>
          {data.rows[0].options.map(o=><th key={o.id} scope="col">{({alias:'Редакция',personal:'Письмо',copy:'Журнал'} as Record<string,string>)[o.id]}</th>)}
        </tr></thead>
        <tbody>{data.rows.map(row=><tr key={row.id}><th scope="row">{row.text}</th>
          {data.rows[0].options.map(o=><td key={o.id}><label>
            <input type="radio" value={o.id} name={puzzle.id+'-'+row.id} aria-label={row.text+' · '+o.text}
              checked={value(row.id)===o.id} disabled={busy||!!verified[row.id]}
              onChange={()=>choose(row.id,o.id)}/>
          </label></td>)}
        </tr>)}</tbody>
      </table>
      <ul>{data.rows[0].options.map(o=><li key={o.id}>{o.text}</li>)}</ul>
    </div>:data.mode==='board'
      ?<div className="ch09-areas">{['Мотив','Возможность','Обстоятельства'].map(group=>
        <section className="ch09-area" key={group}><h3>{group}</h3>
          {data.rows.map((row,index)=>row.group===group?renderRow(row,index):null)}
        </section>)}</div>
      :<div className="ch09-rows">{data.rows.map(renderRow)}</div>}
    {submitted&&<p role="status">{data.mode==='suspect'?suspectQuestion:questions[data.mode]} Верные связи сохранены.</p>}
    <button type="button" className="game-action" disabled={busy||!ready}
      onClick={()=>{setSubmitted(true);onSolve(data.rows.map(r=>value(r.id)))}}>
      Проверить связи
    </button>
  </section>
}
