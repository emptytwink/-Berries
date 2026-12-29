import { useId, useRef, useState, type PointerEvent } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'

type CompareData = { feature: string; reference: string; images: string[]; choices: string[]; descriptions: Record<string,string> }
type ProofData = { mode: string; rows: { id: string; text: string }[]; options: string[]; image: string }
type Point = { x: number; y: number }
const features: Record<string, string> = { lighthouse: 'маяк', shore: 'берег', boat: 'парусник', painting: 'всё полотно' }
const points: Record<string, Record<string, Point>> = {
  lighthouse: { a: { x: .18, y: .30 }, b: { x: .87, y: .32 } },
  shore: { a: { x: .43, y: .48 }, b: { x: .48, y: .51 } },
  boat: { a: { x: .91, y: .53 }, b: { x: .10, y: .53 } },
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export function Compare({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const data = puzzle.data as unknown as CompareData
  const [art, setArt] = useState<'a' | 'b'>('a')
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 })
  const [seen, setSeen] = useState<string[]>([])
  const [observations, setObservations] = useState<Record<string,string>>({})
  const [match, setMatch] = useState('')
  const [visited, setVisited] = useState<string[]>(['a'])
  const [description, setDescription] = useState(false)
  const [message, setMessage] = useState('')
  const pointers = useRef(new Map<number, { x: number; y: number; startX: number; startY: number }>())
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const moved = useRef(false)
  const stage = useRef<HTMLDivElement>(null)
  const feature = features[data.feature]
  const whole = data.feature === 'painting'
  const verified = ['lighthouse','shore','boat'].slice(0, ['lighthouse','shore','boat','painting'].indexOf(data.feature))
  function edit() { setMessage(''); onEdit() }
  function switchArt(a: 'a' | 'b') {
    setArt(a); setVisited(v=>[...new Set([...v,a])]); setDescription(false)
    setZoom(1); setOffset({ x: 0, y: 0 }); edit()
  }
  function zoomTo(z: number) {
    const next = clamp(z, 1, 3)
    const p = points[data.feature]?.[art] || { x: .5, y: .5 }
    setZoom(next); setOffset({ x: clamp(.5 - p.x * next, 1-next, 0), y: clamp(.5 - p.y * next, 1-next, 0) })
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY })
    if (pointers.current.size === 1) moved.current = false
    if (pointers.current.size === 2) {
      const [a,b] = [...pointers.current.values()]
      pinch.current = { distance: Math.max(1, Math.hypot(a.x-b.x,a.y-b.y)), zoom }
      moved.current = true
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const p = pointers.current.get(e.pointerId)
    if (!p || !stage.current) return
    const dx = e.clientX-p.x, dy = e.clientY-p.y
    if (Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>8) moved.current = true
    p.x=e.clientX; p.y=e.clientY
    if (pointers.current.size===2 && pinch.current) {
      const [a,b]=[...pointers.current.values()]
      const z=clamp(pinch.current.zoom*Math.hypot(a.x-b.x,a.y-b.y)/pinch.current.distance,1,3)
      setZoom(z); setOffset(o=>({x:clamp(o.x,1-z,0),y:clamp(o.y,1-z,0)}))
    } else if (moved.current && zoom>1) {
      const r=stage.current.getBoundingClientRect()
      setOffset(o=>({x:clamp(o.x+dx/r.width,1-zoom,0),y:clamp(o.y+dy/r.height,1-zoom,0)}))
    }
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return
    const tap=!moved.current && pointers.current.size===1
    pointers.current.delete(e.pointerId)
    if (!pointers.current.size) pinch.current=null
    if (!tap || whole || !stage.current) return
    const r=stage.current.getBoundingClientRect(), p=points[data.feature][art]
    const x=((e.clientX-r.left)/r.width-offset.x)/zoom
    const y=((e.clientY-r.top)/r.height-offset.y)/zoom
    const radius=data.feature==='shore'?.24:.15
    if (Math.hypot(x-p.x,y-p.y)<radius) mark()
    else setMessage('Коснись области, где виден '+feature+'.')
  }
  function cancel(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId); moved.current=true
    if (!pointers.current.size) pinch.current=null
  }
  function mark() {
    setSeen(s=>[...new Set([...s,art])]); setMessage('Деталь отмечена на полотне '+art.toUpperCase()+'.'); onEdit()
  }
  const ready=!!match && (whole ? visited.length===2 : !!observations.a && !!observations.b && seen.length===2)
  return <section className="ch06-puzzle">
    <p>{puzzle.prompt}</p>
    <p className="ch06-paper">{data.reference}</p>
    {verified.length>0&&<p className="ch06-verified" aria-label="Подтверждённые признаки">
      {verified.map(v=><span key={v}>✓ {features[v]}</span>)}
    </p>}
    <div className="ch06-switch" aria-label="Выбор полотна">
      {(['a','b'] as const).map(a=><button key={a} type="button" aria-pressed={art===a}
        onClick={()=>switchArt(a)}>Полотно {a.toUpperCase()}{seen.includes(a)?' ✓':''}</button>)}
    </div>
    <div ref={stage} className="ch06-view" onPointerDown={down} onPointerMove={move}
      onPointerUp={up} onPointerCancel={cancel}>
      <img src={data.images[art==='a'?0:1]} alt={'Полотно '+art.toUpperCase()} draggable={false}
        style={{transform:`translate(${offset.x*100}%, ${offset.y*100}%) scale(${zoom})`}} />
      {seen.includes(art)&&!whole&&<span className="ch06-mark" aria-hidden="true"
        style={{left:`${(points[data.feature][art].x*zoom+offset.x)*100}%`,
                top:`${(points[data.feature][art].y*zoom+offset.y)*100}%`}}>✓</span>}
    </div>
    <div className="ch06-switch">
      <button type="button" onClick={()=>zoomTo(zoom>1?1:2)}>{zoom>1?'Показать целиком':'Увеличить деталь'}</button>
      {!whole&&<button type="button" aria-expanded={description} onClick={()=>{
        setDescription(v=>!v); mark()
      }}>Прочитать описание детали</button>}
    </div>
    {!whole&&description&&<p className="ch06-paper">{data.descriptions[art]}</p>}
    {!whole&&<p role="status">{message||'Коснись детали на каждом полотне и отметь наблюдение.'}</p>}
    {!whole&&<fieldset><legend>Полотно {art.toUpperCase()} · что видно?</legend>
      {data.choices.map(c=><label className="ch06-option" key={c}>
        <input type="radio" name={puzzle.id+'-'+art} checked={observations[art]===c}
          onChange={()=>{setObservations(o=>({...o,[art]:c}));edit()}}/>{c}
      </label>)}
    </fieldset>}
    <fieldset><legend>Какое полотно соответствует описи?</legend>
      {(['a','b'] as const).map(a=><label className="ch06-option" key={a}>
        <input type="radio" name={puzzle.id+'-match'} checked={match===a}
          onChange={()=>{setMatch(a);edit()}}/>Полотно {a.toUpperCase()}
      </label>)}
    </fieldset>
    <button className="game-action" type="button" disabled={busy||!ready}
      onClick={()=>onSolve(whole?[match]:[match,observations.a,observations.b])}>Проверить отметку</button>
  </section>
}

const paths: Record<string,string> = {
  tl:'M0 0 H100 V24 C115 13 119 42 100 42 V70 H85 C97 53 74 53 65 70 H0 Z',
  tr:'M100 0 H200 V70 H165 C177 53 157 53 147 70 H100 V42 C119 42 115 13 100 24 Z',
  bl:'M0 70 H65 C74 53 97 53 85 70 H100 V105 C117 92 119 124 100 123 V140 H0 Z',
  br:'M100 70 H147 C157 53 177 53 165 70 H200 V140 H100 V123 C119 124 117 92 100 105 Z',
}
const boxes: Record<string,string> = {tl:'0 0 120 90',tr:'95 0 105 85',bl:'0 55 120 85',br:'95 55 105 85'}
const positions = ['tl','tr','bl','br']
const names: Record<string,string> = {tl:'верхний левый',tr:'верхний правый',bl:'нижний левый',br:'нижний правый'}

function Piece({ id, image }: { id: string; image: string }) {
  const uid=useId().replace(/:/g,'')
  return <svg viewBox={boxes[id]} aria-hidden="true" className="ch06-piece">
    <defs><clipPath id={uid}><path d={paths[id]}/></clipPath></defs>
    <image href={image} x="0" y="0" width="200" height="140" preserveAspectRatio="none" clipPath={`url(#${uid})`}/>
    <path d={paths[id]} fill="none" stroke="#d8aa62" strokeWidth="1.5"/>
  </svg>
}

function BoardArt({ image, placed, preview }: { image: string; placed: string[]; preview: string }) {
  const uid=useId().replace(/:/g,'')
  return <svg className="ch06-board-art" viewBox="0 0 200 140" aria-hidden="true">
    <defs>
      <linearGradient id={uid+'wood'} x2="0" y2="1">
        <stop stopColor="#b29a73"/><stop offset="1" stopColor="#8e7555"/>
      </linearGradient>
      {positions.map(id=><clipPath key={id} id={uid+id}><path d={paths[id]}/></clipPath>)}
    </defs>
    <rect width="200" height="140" fill={`url(#${uid}wood)`}/>
    {positions.map(id=><g key={id}>
      {placed.includes(id)&&<image href={image} width="200" height="140" preserveAspectRatio="none"
        clipPath={`url(#${uid+id})`}/>}
      <path d={paths[id]} fill={preview===id?'#e1c59166':'none'}
        stroke={preview===id?'#ffe0a2':'#675039'} strokeWidth={preview===id?2:1}/>
    </g>)}
  </svg>
}

function Frame({ puzzle, busy, onSolve, onEdit, image }: ChapterPuzzleProps & { image: string }) {
  const [placed,setPlaced]=useState<string[]>([])
  const [selected,setSelected]=useState('')
  const [preview,setPreview]=useState('')
  const [message,setMessage]=useState('')
  const [ghost,setGhost]=useState<{id:string;x:number;y:number}|null>(null)
  const drag=useRef<{id:string; x:number; y:number; moved:boolean} | null>(null)
  function place(slot: string, id=selected) {
    if (!id || placed.includes(id) || placed.includes(slot)) return
    setPreview(slot)
    if (slot!==id) { setMessage('Края не сходятся. Выбери другое место.'); return }
    setPlaced(p=>[...p,id]); setSelected(''); setPreview(''); setMessage('Фрагмент совмещён.'); onEdit()
  }
  function down(e: PointerEvent<HTMLButtonElement>, id: string) {
    if (e.button!==0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={id,x:e.clientX,y:e.clientY,moved:false}; setSelected(id); setPreview('')
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return
    if (Math.hypot(e.clientX-drag.current.x,e.clientY-drag.current.y)>8) drag.current.moved=true
    if (drag.current.moved) {
      setGhost({id:drag.current.id,x:e.clientX,y:e.clientY})
      const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-ch06-slot]')?.getAttribute('data-ch06-slot')||''
      setPreview(slot)
    }
  }
  function up(e: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return
    const d=drag.current
    if (d.moved) {
      const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-ch06-slot]')?.getAttribute('data-ch06-slot')
      if (slot) place(slot,d.id)
    }
    drag.current=null
    setGhost(null)
  }
  return <section className="ch06-puzzle">
    <p>Соедини края старой фотографии. Перетащи фрагмент или выбери его и место касанием.</p>
    <div className="ch06-board">
      <BoardArt image={image} placed={placed} preview={preview}/>
      {positions.map(id=><button key={id} type="button" data-ch06-slot={id} disabled={busy||placed.includes(id)}
        className={'ch06-slot ch06-slot-'+id} aria-label={'Место: '+names[id]}
        onClick={()=>place(id)}/>)}
    </div>
    <div className="ch06-tray">
      {['br','tl','bl','tr'].filter(id=>!placed.includes(id)).map(id=><button type="button" key={id}
        aria-label={'Фрагмент: '+names[id]} aria-pressed={selected===id}
        onPointerDown={e=>down(e,id)} onPointerMove={move} onPointerUp={up}
        onPointerCancel={()=>{drag.current=null;setGhost(null);setPreview('');setSelected('')}}
        onClick={()=>setSelected(id)}><Piece id={id} image={image}/></button>)}
    </div>
    {ghost&&<div className="ch06-drag-ghost" style={{left:ghost.x,top:ghost.y}}><Piece id={ghost.id} image={image}/></div>}
    <p role="status">{message}</p>
    <div className="ch06-switch"><button type="button" disabled={!placed.length||busy}
      onClick={()=>{setPlaced(p=>p.slice(0,-1));setSelected('');setPreview('');onEdit()}}>Отменить ход</button>
      <button className="game-action" type="button" disabled={placed.length!==4||busy}
        onClick={()=>onSolve(positions)}>Проверить раму</button></div>
  </section>
}

function PhotoViewer({ image }: { image: string }) {
  const [large,setLarge]=useState(false)
  return <>
    <div className="ch06-photo-window" tabIndex={large?0:undefined} aria-label="Архивная фотография">
      <img className="ch06-photo" src={image} alt="Полотно в старой деревянной раме с металлической меткой"
        style={{width:large?'200%':'100%',maxWidth:'none'}}/>
    </div>
    <button type="button" className="ch06-photo-zoom" onClick={()=>setLarge(v=>!v)} aria-pressed={large}>
      {large?'Показать снимок целиком':'Увеличить снимок'}
    </button>
  </>
}

export function Proof(props: ChapterPuzzleProps) {
  const { puzzle, busy, onSolve, onEdit }=props
  const data=puzzle.data as unknown as ProofData
  const [checked,setChecked]=useState<string[]>([])
  const [choice,setChoice]=useState('')
  const [record,setRecord]=useState('')
  if (data.mode==='frame') return <Frame {...props} image={data.image}/>
  const proof=data.mode==='proof'
  function toggle(id: string) {
    setChecked(c=>c.includes(id)?c.filter(v=>v!==id):[...c,id]); onEdit()
  }
  return <section className="ch06-puzzle">
    <p>{puzzle.prompt}</p>
    {proof&&<PhotoViewer image={data.image}/>}
    <fieldset><legend>{proof?'Отметь каждый сверенный источник':'Выбери запись о работе'}</legend>
      {data.rows.map(r=><label key={r.id} className="ch06-option">
        <input type={proof?'checkbox':'radio'} name={puzzle.id+'-record'}
          checked={proof?checked.includes(r.id):record===r.id}
          onChange={()=>{if(proof)toggle(r.id);else {setRecord(r.id);onEdit()}}}/>{r.text}
      </label>)}
    </fieldset>
    <fieldset><legend>{proof?'Вывод':'Вид работы'}</legend>
      {data.options.map((o,i)=><label className="ch06-option" key={o}>
        <input type="radio" name={puzzle.id+'-choice'} checked={choice===o}
          onChange={()=>{setChoice(o);onEdit()}}/>{o}
      </label>)}
    </fieldset>
    <button type="button" className="game-action" disabled={busy||!choice||(proof?checked.length===0:!record)}
      onClick={()=>onSolve(proof?[...data.rows.filter(r=>checked.includes(r.id)).map(r=>r.id),
        ['same','title','replaced'][data.options.indexOf(choice)]]:[record,['replacement','move','owner'][data.options.indexOf(choice)]])}>
      Проверить вывод</button>
  </section>
}
