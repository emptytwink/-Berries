import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

type Doc = { id: string; title: string; lines: string[]; context?: string }
type Scrap = { id: string; text: string; left: number; right: number }
type Docs = { records: Doc[]; sources: Doc[] }

// Pointer capture keeps a drag stable even when the finger leaves the tile.
function Draggable({ id, children, onPick, onDrop, disabled = false, className = '' }: {
  id: string; children: ReactNode; onPick: () => void; onDrop: (id: string) => void
  disabled?: boolean; className?: string
}) {
  const start = useRef<{x:number;y:number} | null>(null)
  const dragged = useRef(false)
  const [pos, setPos] = useState<{x:number;y:number} | null>(null)
  function down(e: PointerEvent<HTMLButtonElement>) {
    if (disabled || e.button !== 0) return
    dragged.current = false; start.current = null
    // The card scrolls normally. Only the handle starts a touch drag.
    if (e.pointerType !== 'mouse' && !(e.target as HTMLElement).closest('.ch03-grip')) return
    start.current = {x:e.clientX,y:e.clientY}; dragged.current = false
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    if (!start.current) return
    if (Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y)>7) dragged.current=true
    if (dragged.current) setPos({x:e.clientX,y:e.clientY})
  }
  function up(e: PointerEvent<HTMLButtonElement>) {
    if (dragged.current) {
      const target = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-drop]')
      if (target?.dataset.drop) onDrop(target.dataset.drop)
    }
    start.current=null; setPos(null)
  }
  return <button type="button" className={'ch03-drag '+className} data-drop={id} aria-pressed={className.includes('is-selected')} disabled={disabled}
    onPointerDown={down} onPointerMove={move} onPointerUp={up}
    onPointerCancel={()=>{start.current=null; dragged.current=false; setPos(null)}}
    onClick={()=>{if(dragged.current){dragged.current=false;return} onPick()}}>
    <span className="ch03-drag-label">{children}</span>
    <span className="ch03-grip" aria-hidden="true" title="Перетащить">⠿</span>
    {pos && <span className="ch03-ghost" aria-hidden="true" style={{left:pos.x+12,top:pos.y-64}}>{children}</span>}
  </button>
}

function Paper({doc}: {doc:Doc}) {
  return <div className="ch03-paper"><strong>{doc.title}</strong>
    {doc.lines.map((line,i)=><span key={i}>{line}</span>)}</div>
}

export function Ledger({puzzle,busy,onSolve,onEdit}: ChapterPuzzleProps) {
  const {records=[],sources=[]} = (puzzle.data||{}) as Docs
  const [opened,setOpened]=useState(false)
  const [row,setRow]=useState('')
  const [tag,setTag]=useState('')
  const [reading,setReading]=useState('')
  const [message,setMessage]=useState('')
  function pick(id:string) {
    if(records.some(d=>d.id===id)) setRow(id)
    if(sources.some(d=>d.id===id)) setTag(id)
    setReading(id); setMessage(''); onEdit()
  }
  function drop(from:string,to:string) {
    if(records.some(d=>d.id===from)&&sources.some(d=>d.id===to)) {setRow(from);setTag(to);setReading(to)}
    else if(sources.some(d=>d.id===from)&&records.some(d=>d.id===to)){setRow(to);setTag(from);setReading(to)}
    setMessage('');onEdit()
  }
  function confirm() {
    const r=records.find(d=>d.id===row), t=sources.find(d=>d.id===tag)
    if(!r||!t)return
    if(r.lines[2]!==t.title){setMessage('Номер багажа не совпадает. Сверь номер в журнале с биркой.');return}
    if(r.lines[1]!==t.lines[1]){setMessage('Профессии не совпадают. Проверь выбранную бирку.');return}
    setMessage('Проверь, что выбрана запись Равеля и бирка издателя.');onSolve([row,tag])
  }
  const shown=[...records,...sources].find(d=>d.id===reading)
  return <section className="chapter-ch03 ch03-puzzle ch03-ledger">
    <p>{puzzle.prompt}</p>
    {!opened ? <button className="ch03-action" onClick={()=>{setOpened(true);setReading(records[0]?.id||'')}}>Открыть журнал</button> :
      <>
      <div className="ch03-doc-grid">
        <div><h3>Журнал регистрации</h3><div className="ch03-list">
          {records.map(d=><Draggable key={d.id} id={d.id} className={row===d.id?'is-selected':''}
            onPick={()=>pick(d.id)} onDrop={to=>drop(d.id,to)}>
            <b>{d.title}</b>{d.lines.map((line,i)=><small key={i}>{line}</small>)}</Draggable>)}
        </div></div>
        <div><h3>Багажные бирки</h3><div className="ch03-list">
          {sources.map(d=><Draggable key={d.id} id={d.id} className={tag===d.id?'is-selected':''}
            onPick={()=>pick(d.id)} onDrop={to=>drop(d.id,to)}>
            <b>{d.title}</b>{d.lines.map((line,i)=><small key={i}>{line}</small>)}</Draggable>)}
        </div></div>
      </div>
      {shown&&<Paper doc={shown}/>}
      <div className="ch03-link" aria-live="polite">
        <span className="ch03-link-card">{row?records.find(d=>d.id===row)?.title:'Выбери запись'}</span>
        <span className="ch03-link-line" aria-hidden="true"/>
        <span key={tag} className={'ch03-link-card '+(tag?'ch03-linked-tag':'')}>
          {tag?sources.find(d=>d.id===tag)?.title:'Выбери бирку'}
        </span>
      </div>
      <button className="ch03-action" disabled={busy||!row||!tag} onClick={confirm}>Подтвердить гипотезу</button>
      </>}
    {message&&<p role="status">{message}</p>}
  </section>
}

export function Proof({puzzle,busy,onSolve,onEdit}: ChapterPuzzleProps) {
  const {sources=[],conclusions=[]}=(puzzle.data||{}) as Docs & {conclusions:{id:string;label:string}[]}
  const [selected,setSelected]=useState<string[]>([])
  const [reading,setReading]=useState('')
  const [conclusion,setConclusion]=useState('')
  function toggle(id:string){setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id]);onEdit()}
  return <section className="chapter-ch03 ch03-puzzle">
    <p>{puzzle.prompt}</p><h3>Стол доказательств</h3>
    <div className="ch03-source-grid">
      {sources.map(d=><div key={d.id} className={'ch03-source '+(selected.includes(d.id)?'is-selected':'')}>
        <button onClick={()=>setReading(reading===d.id?'':d.id)} aria-expanded={reading===d.id}>{d.title}</button>
        {reading===d.id&&<Paper doc={d}/>}
        <button onClick={()=>toggle(d.id)} aria-pressed={selected.includes(d.id)}>
          {selected.includes(d.id)?'Убрать из связи':'Добавить в связь'}</button>
      </div>)}
    </div>
    <p className="ch03-link" aria-live="polite">Выбрано источников · {selected.length} из 4</p>
    <h3>Как связаны имена?</h3>
    <div className="ch03-conclusions">
      {conclusions.map(c=><button key={c.id} aria-pressed={conclusion===c.id}
        className={conclusion===c.id?'is-selected':''}
        onClick={()=>{setConclusion(c.id);onEdit()}}>{c.label}</button>)}
    </div>
    <button className="ch03-action" disabled={busy||selected.length!==4||!conclusion}
      onClick={()=>onSolve([...selected,conclusion])}>Проверить вывод</button>
  </section>
}

export function Archive({puzzle,busy,onSolve,onEdit}: ChapterPuzzleProps) {
  const data=(puzzle.data||{}) as {pieces:{id:string;text:string}[];clues:string[]}
  const [chosen,setChosen]=useState<string[]>([])
  function add(id:string){if(chosen.length<3&&!chosen.includes(id)){setChosen([...chosen,id]);onEdit()}}
  return <section className="chapter-ch03 ch03-puzzle">
    <p>{puzzle.prompt}</p>
    <div className="ch03-paper"><strong>Архивная помета</strong>
      {data.clues.map(c=><span key={c}>{c}</span>)}</div>
    <h3>Части шифра</h3>
    <div className="ch03-code-pieces">{data.pieces.map(p=><button key={p.id}
      disabled={chosen.includes(p.id)||chosen.length===3} onClick={()=>add(p.id)}>{p.text}</button>)}</div>
    <h3>Номер дела</h3>
    <div className="ch03-code-slots" aria-live="polite">
      {[0,1,2].map(i=><button key={i} disabled={!chosen[i]} onClick={()=>{
        setChosen(chosen.filter((_,n)=>n!==i));onEdit()
      }} aria-label={chosen[i]?'Убрать часть '+(i+1):'Пустая часть '+(i+1)}>
        {data.pieces.find(p=>p.id===chosen[i])?.text||'…'}</button>)}
    </div>
    <p>Нажми на часть номера, чтобы убрать её и выбрать заново.</p>
    <button className="ch03-action" disabled={busy||chosen.length!==3}
      onClick={()=>onSolve(chosen)}>Проверить архивный номер</button>
  </section>
}

function edgeShape(left:number,right:number) {
  // Matching tears use the same horizontal profile on the two adjoining sheets.
  const peaks:Record<number,number>={1:18,2:32,3:46,4:58,5:71,6:84}
  const top=(edge:number)=>edge
    ? ["0 8px",`${peaks[edge]-7}% 8px`,`${peaks[edge]}% 16px`,`${peaks[edge]+7}% 8px`,"100% 8px"]
    : ["0 0","100% 0"]
  const bottom=(edge:number)=>edge
    ? ["100% calc(100% - 8px)",`${peaks[edge]+7}% calc(100% - 8px)`,`${peaks[edge]}% 100%`,`${peaks[edge]-7}% calc(100% - 8px)`,"0 calc(100% - 8px)"]
    : ["100% 100%","0 100%"]
  return `polygon(${[...top(left),...bottom(right)].join(',')})`
}

export function Draft({puzzle,busy,onSolve,onEdit}: ChapterPuzzleProps) {
  const pieces=((puzzle.data||{}).pieces||[]) as Scrap[]
  const [groups,setGroups]=useState<string[][]>(()=>pieces.map(p=>[p.id]))
  const [history,setHistory]=useState<string[][][]>([])
  const [selected,setSelected]=useState('')
  const [message,setMessage]=useState('')
  const groupOf=(id:string)=>groups.find(g=>g.includes(id))
  const piece=(id:string)=>pieces.find(p=>p.id===id)
  function save(next:string[][]){setHistory(h=>[...h,groups]);setGroups(next);setSelected('');setMessage('');onEdit()}
  function join(a:string,b:string) {
    const ga=groupOf(a),gb=groupOf(b)
    if(!ga||!gb||ga===gb)return
    let merged:string[]|null=null
    if(piece(ga[ga.length-1])?.right!==0&&piece(ga[ga.length-1])?.right===piece(gb[0])?.left) merged=[...ga,...gb]
    else if(piece(gb[gb.length-1])?.right!==0&&piece(gb[gb.length-1])?.right===piece(ga[0])?.left) merged=[...gb,...ga]
    if(!merged){setMessage('Края не совпадают. Попробуй другую пару.');return}
    save([...groups.filter(g=>g!==ga&&g!==gb),merged])
  }
  function pick(id:string){if(selected&&groupOf(selected)!==groupOf(id))join(selected,id);else setSelected(id)}
  function split(){const g=groupOf(selected);if(g&&g.length>1)save([...groups.filter(x=>x!==g),...g.map(x=>[x])])}
  function undo(){if(!history.length)return;setGroups(history[history.length-1]);setHistory(h=>h.slice(0,-1));setSelected('');setMessage('');onEdit()}
  return <section className="chapter-ch03 ch03-puzzle">
    <p>{puzzle.prompt}</p><p>Выбери два фрагмента или перетащи один к другому.</p>
    <div className="ch03-scraps">
      {groups.map(g=><div className="ch03-scrap-group" key={g.join('-')}>
        {g.map(id=>{const p=piece(id)!;return <Draggable key={id} id={id} onPick={()=>pick(id)}
          onDrop={to=>join(id,to)} className={selected===id?'is-selected':''}>
          <span className="ch03-scrap" style={{clipPath:edgeShape(p.left,p.right)}}>{p.text}</span>
        </Draggable>})}
      </div>)}
    </div>
    <div className="ch03-controls">
      <button disabled={!selected||!(groupOf(selected)?.length!>1)} onClick={split}>Разъединить</button>
      <button disabled={!history.length} onClick={undo}>Отменить ход</button>
    </div>
    <button className="ch03-action" disabled={busy||groups.length!==1}
      onClick={()=>onSolve(groups[0])}>Проверить сборку</button>
    {message&&<p role="status">{message}</p>}
  </section>
}

export function Route({puzzle,busy,onSolve,onEdit}: ChapterPuzzleProps) {
  const data=(puzzle.data||{}) as {places:string[];times:string[];note:string[]}
  const [chosen,setChosen]=useState('')
  const [slots,setSlots]=useState<string[]>(()=>data.places.map(()=>''))
  function place(id:string,time=chosen){if(!time)return;const i=Number(id);if(!Number.isInteger(i)||i<0||i>=slots.length)return
    setSlots(s=>s.map((v,n)=>n===i?time:v===time?'':v));setChosen('');onEdit()}
  return <section className="chapter-ch03 ch03-puzzle">
    <p>{puzzle.prompt}</p><div className="ch03-paper"><strong>Записка Клары</strong>
      {data.note.map(n=><span key={n}>{n}</span>)}</div>
    <div className="ch03-times">{data.times.map(t=><Draggable key={t} id={t}
      className={chosen===t?'is-selected':''} onPick={()=>setChosen(t)} onDrop={id=>place(id,t)}>{t}</Draggable>)}</div>
    <div className="ch03-route-map" aria-label="Схема отеля и набережной">
      <svg className="ch03-map-art" viewBox="0 0 300 116" role="img" aria-label="Отель соединён с местом встречи на каменной набережной">
        <rect width="300" height="116" fill="#a9c5c6"/>
        <path d="M0 0H120L160 116H0Z" fill="#c7ad83"/>
        <path d="M119 0L160 116H206L159 0Z" fill="#ead7b2" stroke="#9c8058" strokeWidth="2"/>
        <g fill="#e9d8b8" stroke="#73563c" strokeWidth="2">
          <path d="M12 34L56 12L100 34V87H12Z"/>
          <path d="M22 39H90V81H22Z"/>
          <path d="M46 81V57Q56 43 66 57V81Z" fill="#96754d"/>
          <path d="M28 43H38V55H28ZM74 43H84V55H74Z" fill="#aa8a5d"/>
        </g>
        <g stroke="#668e91" strokeWidth="2" fill="none">
          <path d="M215 24q9 -5 18 0t18 0m-34 25q9 -5 18 0t18 0m-31 31q9 -5 18 0t18 0"/>
        </g>
        <path d="M73 87Q126 98 155 67L172 83" fill="none" stroke="#79502b" strokeWidth="3" strokeDasharray="5 4"/>
        <g fill="#754724" stroke="#fff0d3" strokeWidth="2">
          <circle cx="73" cy="87" r="5"/><circle cx="172" cy="83" r="6"/>
        </g>
        <g fill="#493522" fontFamily="Georgia,serif" fontSize="12">
          <text x="12" y="106">Отель</text><text x="109" y="16">Набережная</text>
          <text x="231" y="106">Море</text>
        </g>
      </svg>
      {data.places.map((p,i)=><button key={p} data-drop={String(i)} onClick={()=>place(String(i))}>
        <b>{p}</b><span>{slots[i]||'Поставить время'}</span></button>)}
    </div>
    <button className="ch03-action" disabled={busy||slots.some(v=>!v)}
      onClick={()=>onSolve(slots.map(t=>String(data.times.indexOf(t))))}>Проверить маршрут</button>
    <p>Встреча на набережной не устанавливает местонахождение Клары около 22:05.</p>
  </section>
}
