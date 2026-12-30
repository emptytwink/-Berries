import { useEffect, useRef, useState } from 'react'
import type { ChapterPuzzleProps } from '../chapter-ui'
import { usePieceDrag } from './usePieceDrag'
import './minigames.css'
import './investigation.css'

type Option = { id: string; label: string }
type Card = { id: string; title: string; source: string; text: string }
type Data = { mode: string; cards: Card[]; slots: { label: string; options: Option[] }[] }

function useLinks(id: string, count: number) {
  const key = 'mini-links:' + id
  const [values, setValues] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
      return Array.isArray(saved) && saved.length === count ? saved.map(String) : Array(count).fill('')
    } catch { return Array(count).fill('') }
  })
  const [history, setHistory] = useState<string[][]>([])
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(values)) } catch { /* storage unavailable */ } }, [key, values])
  function change(index: number, value: string) {
    setHistory(h => [...h.slice(-39), values])
    setValues(v => v.map((x, i) => i === index ? value : x))
  }
  function undo() {
    if (!history.length) return
    setValues(history[history.length - 1]); setHistory(h => h.slice(0, -1))
  }
  return { values, change, undo, canUndo: !!history.length }
}

function DocumentIcon({ index }: { index: number }) {
  return <svg viewBox="0 0 48 52" className="mini-doc-icon" aria-hidden="true">
    <path d="M7 2H32L42 12V50H7Z" fill={['#f0dfb8','#e7d2a4','#f2e4c4','#d9c39d'][index % 4]} stroke="#84603b" strokeWidth="1.5"/>
    <path d="M32 2V12H42" fill="#c6a775" stroke="#84603b"/>
    <path d="M13 18H34M13 23H32M13 28H27" stroke="#97744c" strokeWidth="1.8" strokeLinecap="round"/>
    {index % 2 ? <circle cx="32" cy="39" r="6" fill="#9d593c" stroke="#75432f"/> :
      <path d="M14 41q5-10 8-4t12-3" fill="none" stroke="#765238" strokeWidth="2"/>}
  </svg>
}

/** Classify the four documents into archive drawers, then identify their sources. */
export function ArchiveDrawers({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const data = puzzle.data as unknown as Data
  const { values, change, undo, canUndo } = useLinks(puzzle.id, data.slots.length)
  const [selected, setSelected] = useState(''), [reading, setReading] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const targets = useRef(new Map<string, DOMRect>())
  const root = useRef<HTMLElement>(null)
  const bins = data.slots[0].options
  const docs = data.cards.slice(0, 4)
  function cache() {
    targets.current.clear()
    root.current?.querySelectorAll<HTMLElement>('[data-drawer]').forEach(el => targets.current.set(el.dataset.drawer!, el.getBoundingClientRect()))
  }
  function place(id: string, bin: string) {
    const index = docs.findIndex(d => d.id === id)
    if (index < 0 || !bins.some(b => b.id === bin)) return
    change(index, bin); setSelected(''); setReading(id); onEdit()
  }
  const drag = usePieceDrag({
    disabled: busy,
    getTarget: (_id, p) => {
      for (const [id, r] of targets.current) if (p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom) return id
      return null
    },
    getSnapRect: id => targets.current.get(id) || null,
    onPreview: id => setPreview(id), onDrop: place,
  })
  const current = docs.find(d => d.id === reading)
  return <section className="mini-game" ref={root} onPointerDownCapture={cache}>
    <p className="mini-goal">Разложи документы по ящикам.</p>
    <details className="mini-hint"><summary>Задача</summary>{puzzle.prompt}</details>
    <div className="mini-drawers">
      {bins.map(bin => <button key={bin.id} type="button" className="mini-drawer" data-drawer={bin.id}
        data-active={preview === bin.id || undefined} onClick={() => { if (selected) place(selected, bin.id) }}>
        <strong>{bin.label}</strong><span>{docs.filter((_, i) => values[i] === bin.id).map(d => d.title).join(' · ') || 'Пусто'}</span>
      </button>)}
    </div>
    <div className="mini-doc-tray">
      {docs.map((doc, i) => <button type="button" key={doc.id} data-doc-id={doc.id} className="mini-piece mini-doc-card"
        {...drag.bindPiece(doc.id)} aria-pressed={selected === doc.id}
        onClick={() => { setSelected(doc.id); setReading(doc.id) }}>
        <DocumentIcon index={i}/><span>{doc.title}</span><small>{values[i] ? bins.find(b => b.id === values[i])?.label : 'На столе'}</small>
      </button>)}
    </div>
    {current && <article className="mini-document"><strong>{current.title}</strong><small>{current.source}</small><p>{current.text}</p></article>}
    {selected && <p className="mini-feedback" role="status">Выбери ящик для документа.</p>}
    {data.slots.slice(4).map((slot, i) => <label className="game-field" key={slot.label}>{slot.label}
      <select value={values[i + 4]} onChange={e => { change(i + 4, e.target.value); onEdit() }}>
        <option value="">Выбери источник</option>{slot.options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>)}
    <div className="mini-controls"><button className="game-action" type="button" disabled={busy || values.some(v => !v)}
      onClick={() => onSolve(values)}>Проверить сортировку</button>
      <button className="game-plain" type="button" disabled={!canUndo} onClick={() => { drag.cancelDrag(); undo(); setSelected(''); onEdit() }}>Отменить ход</button></div>
  </section>
}

/** Connect a source card to each statement. A line marks each editable connection. */
export function EvidenceDomino({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const data = puzzle.data as unknown as Data
  const { values, change, undo, canUndo } = useLinks(puzzle.id, data.slots.length)
  const [selected, setSelected] = useState(''), [reading, setReading] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const root = useRef<HTMLElement>(null), targets = useRef(new Map<string, DOMRect>())
  const rows = data.slots.slice(0, -1), last = data.slots[data.slots.length - 1]
  function cache() {
    targets.current.clear()
    root.current?.querySelectorAll<HTMLElement>('[data-link-slot]').forEach(el => targets.current.set(el.dataset.linkSlot!, el.getBoundingClientRect()))
  }
  function place(id: string, target: string) {
    const i = Number(target)
    if (!rows[i]?.options.some(o => o.id === id)) return
    change(i, id); setSelected(''); setReading(id); onEdit()
  }
  const drag = usePieceDrag({
    disabled: busy,
    getTarget: (id, p) => {
      for (const [i, r] of targets.current) if (rows[Number(i)]?.options.some(o => o.id === id) &&
        p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom) return i
      return null
    },
    getSnapRect: id => targets.current.get(id) || null, onPreview: id => setPreview(id), onDrop: place,
  })
  const current = data.cards.find(c => c.id === reading)
  return <section className="mini-game" ref={root} onPointerDownCapture={cache}>
    <p className="mini-goal">Соедини выводы с уликами.</p>
    <details className="mini-hint"><summary>Задача</summary>{puzzle.prompt}</details>
    <div className="mini-links">
      {rows.map((row, i) => <button key={row.label} type="button" className="mini-link-slot" data-link-slot={i}
        data-active={preview === String(i) || undefined} onClick={() => { if (selected) place(selected, String(i)) }}>
        <strong>{row.label}</strong><span className="mini-link-line" aria-hidden="true"/>
        <span>{row.options.find(o => o.id === values[i])?.label || 'Выбери улику'}</span>
      </button>)}
    </div>
    <div className="mini-doc-tray">{data.cards.map((doc, i) => <button key={doc.id} type="button" data-doc-id={doc.id}
      className="mini-piece mini-doc-card" {...drag.bindPiece(doc.id)} aria-pressed={selected === doc.id}
      onClick={() => { setSelected(doc.id); setReading(doc.id) }}><DocumentIcon index={i}/><span>{doc.title}</span></button>)}</div>
    {current && <article className="mini-document"><strong>{current.title}</strong><small>{current.source}</small><p>{current.text}</p></article>}
    {selected && <p className="mini-feedback" role="status">Выбери связь для улики.</p>}
    <label className="game-field">{last.label}<select value={values[rows.length]} onChange={e => { change(rows.length, e.target.value); onEdit() }}>
      <option value="">Выбери вывод</option>{last.options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select></label>
    <div className="mini-controls"><button className="game-action" type="button" disabled={busy || values.some(v => !v)}
      onClick={() => onSolve(values)}>Проверить связи</button>
      <button className="game-plain" type="button" disabled={!canUndo} onClick={() => { drag.cancelDrag(); undo(); setSelected(''); onEdit() }}>Отменить ход</button></div>
  </section>
}
