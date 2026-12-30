import { useEffect, useRef, useState } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'
import { usePieceDrag } from '../../minigames/usePieceDrag'

type RecordRow = { id: string; text: string; source: string; time: string; place: string; precision: string; detail: string }
type Option = { id: string; text: string }
type Field = { id: string; label: string; options: Option[] }
type Data = { mode: string; rows: RecordRow[]; sources: Option[]; fields: Field[] }

function Select({ label, value, options, onChange }: {
  label: string; value: string; options: Option[]; onChange: (v: string) => void
}) {
  return <label className="ch07-select">{label}
    <select value={value} onChange={e => onChange(e.target.value)}>
      <option value="">Выбери вариант</option>
      {options.map(o => <option key={o.id} value={o.id}>{o.text}</option>)}
    </select>
    {value && <small className="ch07-selected">{options.find(o=>o.id===value)?.text}</small>}
  </label>
}

function Sequence({ puzzle, data, busy, onSolve, onEdit }: ChapterPuzzleProps & { data: Data }) {
  type Snapshot = { order: string[]; links: Record<string,string> }
  const key='mini-links:'+puzzle.id
  const [state,setState] = useState<Snapshot>(()=>{
    try {
      const saved=JSON.parse(sessionStorage.getItem(key)||'null') as Snapshot|null
      if(saved&&Array.isArray(saved.order)&&saved.order.length<=5&&new Set(saved.order).size===saved.order.length
        &&saved.order.every(id=>data.rows.some(r=>r.id===id))&&saved.links&&typeof saved.links==='object')return saved
    }catch{/* storage unavailable */}
    return {order:[],links:{}}
  })
  useEffect(()=>{try{sessionStorage.setItem(key,JSON.stringify(state))}catch{/* storage unavailable */}},[key,state])
  const [history,setHistory] = useState<Snapshot[]>([])
  const [over,setOver] = useState('')
  const root=useRef<HTMLElement>(null)
  const targets=useRef(new Map<string,DOMRect>())
  const {order,links}=state
  const timeline = data.mode === 'timeline'
  function edit(next:Snapshot) {setHistory(h=>[...h,state]);setState(next);onEdit()}
  function toggle(id: string) {
    if (order.includes(id)) edit({...state,order:order.filter(v=>v!==id)})
    else if (order.length<5) edit({...state,order:[...order,id]})
  }
  function move(id: string, index: number) {
    const from=order.indexOf(id)
    if(from<0 || index<0 || index>=order.length || from===index) return
    const next=[...order];next.splice(from,1);next.splice(index,0,id);edit({...state,order:next})
  }
  function cacheTargets() {
    targets.current.clear()
    root.current?.querySelectorAll<HTMLElement>('[data-ch07-event]').forEach(el=>
      targets.current.set(el.dataset.ch07Event!,el.getBoundingClientRect()))
  }
  const drag=usePieceDrag({disabled:busy,
    getTarget:(_id,p)=>{
      for(const [id,r] of targets.current)if(p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom)return id
      return null
    },
    getSnapRect:id=>targets.current.get(id)||null,
    onPreview:id=>setOver(id||''),
    onDrop:(id,target)=>move(id,order.indexOf(target)),
  })
  function undo() {
    if(!history.length) return
    setState(history[history.length-1]);setHistory(h=>h.slice(0,-1));onEdit()
  }
  return <section className="ch07-puzzle" ref={root} onPointerDownCapture={cacheTargets}>
    <p>{timeline?'Отметь события, затем расположи их на шкале и свяжи с источниками.':'Отметь пять записей за нужный период.'}</p>
    <div className="ch07-records">
      {data.rows.map(r=><label key={r.id} className="ch07-record">
        <input type="checkbox" checked={order.includes(r.id)}
          disabled={busy || (!order.includes(r.id) && order.length===5)} onChange={()=>toggle(r.id)}/>
        <span><strong>{r.time}</strong><br/>{r.text}{r.source&&<><br/><small>{r.source}</small></>}</span>
      </label>)}
    </div>
    <h3>{timeline?'Временная шкала':'Порядок записей'}</h3>
    <ol className={'ch07-sequence '+(timeline?'ch07-timeline':'')}>
      {order.map((id,i)=>{
        const r=data.rows.find(v=>v.id===id)!
        return <li key={id} data-ch07-event={id} data-over={over===id||undefined}>
          <div className="ch07-event">
            <strong>{i+1} · {r.time}</strong><span>{r.text}</span>
            <button type="button" className="ch07-drag" aria-label={'Переместить: '+r.text}
              {...drag.bindPiece(id)}>↕ Переместить</button>
            <div className="ch07-actions">
              <button type="button" disabled={i===0||busy} onClick={()=>move(id,i-1)} aria-label={'Раньше: '+r.text}>↑</button>
              <button type="button" disabled={i===order.length-1||busy} onClick={()=>move(id,i+1)} aria-label={'Позже: '+r.text}>↓</button>
              <button type="button" disabled={busy} onClick={()=>toggle(id)}>Убрать</button>
            </div>
            {timeline&&<Select label="Источник" value={links[id]||''} options={data.sources}
              onChange={v=>edit({...state,links:{...links,[id]:v}})}/>}
          </div>
        </li>
      })}
    </ol>
    <div className="ch07-actions">
      <button type="button" disabled={!history.length||busy} onClick={undo}>Отменить ход</button>
      <button type="button" disabled={busy} onClick={()=>edit({order:[],links:{}})}>Сбросить</button>
      <button type="button" className="game-action" disabled={busy||order.length!==5||(timeline&&order.some(id=>!links[id]))}
        onClick={()=>onSolve(timeline?[...order,...order.map(id=>links[id])]:order)}>Проверить порядок</button>
    </div>
  </section>
}

function Alibi({data,busy,onSolve,onEdit}:ChapterPuzzleProps & {data:Data}) {
  const [shown,setShown]=useState<string[]>([])
  const [witness,setWitness]=useState('')
  const [values,setValues]=useState<Record<string,string>>({})
  const positions:Record<string,number>={morel:29,clara:71,call:86}
  function toggle(id:string) {
    setShown(s=>s.includes(id)?s.filter(v=>v!==id):[...s,id]);onEdit()
  }
  return <section className="ch07-puzzle">
    <p>Интервал заявления Делорма · 21:40–22:15, вход</p>
    <div className="ch07-interval" aria-label="Заявленный интервал с 21:40 до 22:15">
      <div className="ch07-bar"/>
      {data.rows.slice(1).filter(r=>shown.includes(r.id)).map(r=><span key={r.id} className="ch07-tick"
        style={{left:positions[r.id]+'%'}} title={r.time}>≈</span>)}
      <small>21:40</small><small>22:15</small>
    </div>
    <p>Наложи наблюдения на интервал. Знак ≈ сохраняет приблизительность времени.</p>
    {data.rows.slice(1).map(r=><div className="ch07-record" key={r.id}>
      <span><strong>{r.time} · {r.place}</strong><br/>{r.text}<br/><small>{r.source} · {r.precision}</small></span>
      <button type="button" aria-pressed={shown.includes(r.id)} onClick={()=>toggle(r.id)}>
        {shown.includes(r.id)?'Убрать со шкалы':'Наложить на шкалу'} · {r.id==='morel'?'Морель':r.id==='clara'?'Клара':'Вызов'}</button>
    </div>)}
    <fieldset><legend>Какое наблюдение несовместимо с заявлением?</legend>
      {data.rows.slice(1).map(r=><label key={r.id} className="ch07-record">
        <input type="radio" name="witness" checked={witness===r.id} onChange={()=>{setWitness(r.id);onEdit()}}/>
        <span>{r.source} · {r.time} · {r.place}</span>
      </label>)}
    </fieldset>
    {data.fields.map(f=><Select key={f.id} label={f.label} value={values[f.id]||''} options={f.options}
      onChange={v=>{setValues(s=>({...s,[f.id]:v}));onEdit()}}/>)}
    <button className="game-action" type="button" disabled={busy||shown.length!==3||!witness||data.fields.some(f=>!values[f.id])}
      onClick={()=>onSolve([witness,...data.fields.map(f=>values[f.id])])}>Проверить алиби</button>
  </section>
}

const categoriesHelp: Record<string,string> = {
  seen: 'Человек сам видел событие.',
  heard: 'Человек воспринял звук и мог не видеть событие.',
  reported: 'Сведения переданы со слов другого человека.',
  guess: 'Вывод выражает возможность без прямого подтверждения.',
}

function Classify({data,busy,onSolve,onEdit}: ChapterPuzzleProps & {data: Data}) {
  const [values,setValues] = useState<Record<string,string>>({})
  const [help,setHelp] = useState('')
  return <section className="ch07-puzzle">
    {data.rows.map(r => <div className="ch07-record" key={r.id}>
      <Select label={r.text} value={values[r.id] || ''} options={data.sources}
        onChange={v=>{setValues(s=>({...s,[r.id]:v}));setHelp(categoriesHelp[v] || '');onEdit()}}/>
    </div>)}
    <p role="status">{help || 'Выбери способ получения сведений для каждой карточки.'}</p>
    <button type="button" className="game-action" disabled={busy || data.rows.some(r=>!values[r.id])}
      onClick={()=>onSolve(data.rows.map(r=>values[r.id]))}>Проверить классификацию</button>
  </section>
}

function Transfer({data,busy,onSolve,onEdit}: ChapterPuzzleProps & {data: Data}) {
  const [sources,setSources] = useState<Record<string,string>>({})
  const [results,setResults] = useState<Record<string,string>>({})
  return <section className="ch07-puzzle">
    {data.rows.map((r,i) => <fieldset key={r.id}>
      <legend>{r.time} · {r.text}</legend>
      <Select label="Источник" value={sources[r.id] || ''} options={data.sources}
        onChange={v=>{setSources(s=>({...s,[r.id]:v}));onEdit()}}/>
      <Select label="Допустимый вывод" value={results[r.id] || ''} options={data.fields[i].options}
        onChange={v=>{setResults(s=>({...s,[r.id]:v}));onEdit()}}/>
    </fieldset>)}
    <button className="game-action" type="button" disabled={busy || data.rows.some(r=>!sources[r.id] || !results[r.id])}
      onClick={()=>onSolve([...data.rows.map(r=>sources[r.id]),...data.rows.map(r=>results[r.id])])}>
      Передать материалы</button>
  </section>
}


import { Plan } from './Plan'
import { Note } from './Note'

export function Investigation(props: ChapterPuzzleProps) {
  const data=props.puzzle.data as Data
  switch (data.mode) {
    case 'journal':
    case 'timeline': return <Sequence {...props} data={data}/>
    case 'alibi': return <Alibi {...props} data={data}/>
    case 'plan': return <Plan {...props}/>
    case 'note': return <Note {...props}/>
    case 'classify': return <Classify {...props} data={data}/>
    case 'transfer': return <Transfer {...props} data={data}/>
    default: return <p>Материалы недоступны.</p>
  }
}
