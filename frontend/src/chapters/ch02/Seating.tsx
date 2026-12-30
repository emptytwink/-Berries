import { useRef, useState, useEffect } from 'react'
import type { ChapterPuzzleProps } from '../../chapter-ui'
import { usePieceDrag } from '../../minigames/usePieceDrag'
import './seating.css'

type Seats = (string | null)[]

export function Seating({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const key = 'game-puzzle:belmor-2:villa-seating'
  const [seats, setSeats] = useState<Seats>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || 'null') as unknown
      if (Array.isArray(saved) && saved.length === puzzle.rows.length &&
          saved.every(v => v === null || (typeof v === 'string' && puzzle.options.includes(v))) &&
          new Set(saved.filter(v => v !== null)).size === saved.filter(v => v !== null).length) return saved
    } catch { /* Storage can be unavailable. */ }
    return puzzle.rows.map(() => null)
  })
  const [history, setHistory] = useState<Seats[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const targets = useRef(new Map<string, DOMRect>())

  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify(seats)) } catch { /* Storage can be unavailable. */ }
  }, [seats])

  function cacheTargets() {
    targets.current.clear()
    root.current?.querySelectorAll<HTMLButtonElement>('[data-seat]').forEach(el => {
      targets.current.set(el.dataset.seat!, el.getBoundingClientRect())
    })
  }
  function assign(name: string, index: number) {
    if (!puzzle.options.includes(name) || !Number.isInteger(index) || index < 0 || index >= seats.length) return
    if (seats[index] !== name) {
      const next = [...seats], from = next.indexOf(name), displaced = next[index]
      if (from >= 0) next[from] = displaced
      next[index] = name
      setHistory(h => [...h.slice(-39), seats])
      setSeats(next)
      onEdit()
    }
    setSelected(null)
  }
  const drag = usePieceDrag({
    disabled: busy,
    getTarget: (_id, point) => {
      for (const [id, r] of targets.current) {
        if (point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom) return id
      }
      return null
    },
    getSnapRect: id => targets.current.get(id) || null,
    onPreview: target => setPreview(target),
    onDrop: (name, id) => assign(name, Number(id)),
  })
  function seatClick(index: number) {
    if (selected) assign(selected, index)
    else if (seats[index]) setSelected(seats[index])
  }
  function undo() {
    drag.cancelDrag()
    if (!history.length) return
    setSeats(history[history.length - 1])
    setHistory(h => h.slice(0, -1))
    setSelected(null)
    onEdit()
  }
  return <div className="seating-game villa-seating" ref={root} onPointerDownCapture={cacheTargets}>
    <p>{puzzle.prompt}</p>
    <p className="puzzle-instruction">Право указано со стороны Верне, сидящего во главе. Перенеси таблички или выбери имя и место.</p>
    <div className="seating-table" aria-label="Стол для гостей">
      {puzzle.rows.map((label, i) => <div className={'seat-position seat-' + i} key={label}>
        <button type="button" data-seat={i} className="seat-target"
          {...(seats[i] ? drag.bindPiece(seats[i]!) : {})}
          aria-label={label + (seats[i] ? ', ' + seats[i] : ', свободно')}
          aria-pressed={!!seats[i] && selected === seats[i]} disabled={busy}
          data-preview={preview === String(i) || undefined}
          onClick={() => seatClick(i)}>
          {seats[i] ? <><span>{seats[i]}</span><small>{label}</small></> : label}
        </button>
      </div>)}
    </div>
    <div className="name-tray">
      {puzzle.options.filter(name => !seats.includes(name)).map(name => <button key={name}
        type="button" className={'name-card ' + (selected === name ? 'selected' : '')}
        {...drag.bindPiece(name)} disabled={busy} aria-pressed={selected === name}
        onClick={() => setSelected(old => old === name ? null : name)}>{name}</button>)}
    </div>
    <p className="seating-status" role="status">{selected ? 'Выбрано имя ' + selected + '. Укажи место за столом.'
      : 'Рассажено ' + seats.filter(Boolean).length + ' из ' + seats.length + '.'}</p>
    <div className="seating-actions">
      <button type="button" className="game-plain" disabled={busy || !history.length} onClick={undo}>Отменить ход</button>
      <button className="game-action" type="button" disabled={busy || seats.some(n => !n)}
        onClick={() => onSolve(seats as string[])}>Проверить рассадку</button>
    </div>
  </div>
}
