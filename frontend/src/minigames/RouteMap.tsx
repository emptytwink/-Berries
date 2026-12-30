import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type CSSProperties } from 'react'
import type { ChapterPuzzleProps } from '../chapter-ui'
import './route-map.css'

type RouteData = { places: string[]; times: string[]; note: string[] }
type End = { side: 'time' | 'place'; index: number }
type Point = { x: number; y: number }
type Geometry = { time: Point[]; place: Point[] }
type Drag = { pointer: number; element: HTMLButtonElement; end: End; start: Point; point: Point; moved: boolean; frame: number | null }
const colors = ['#805026', '#486b66', '#87504a', '#595a85']

// Draw coordinates in the same CSS pixels as the overlay SVG.
export function RouteMap({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const data = (puzzle.data || {}) as RouteData
  const places = data.places || [], times = data.times || [], note = data.note || []
  const key = 'game-puzzle:ch03:ch03-route'
  const [slots, setSlots] = useState<(number | null)[]>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || 'null') as unknown
      if (Array.isArray(saved) && saved.length === places.length &&
          saved.every(v => v === null || (Number.isInteger(v) && v >= 0 && v < times.length)) &&
          new Set(saved.filter(v => v !== null)).size === saved.filter(v => v !== null).length) return saved
    } catch { /* Storage can be unavailable. */ }
    return places.map(() => null)
  })
  const [history, setHistory] = useState<(number | null)[][]>([])
  const [selected, setSelected] = useState<End | null>(null)
  const [geometry, setGeometry] = useState<Geometry>({ time: [], place: [] })
  const board = useRef<HTMLDivElement>(null)
  const wire = useRef<SVGLineElement>(null)
  const nodes = useRef<{ time: (HTMLSpanElement | null)[]; place: (HTMLSpanElement | null)[] }>({ time: [], place: [] })
  const drag = useRef<Drag | null>(null)
  const suppress = useRef<{ end: End; until: number } | null>(null)
  const hovered = useRef<HTMLButtonElement | null>(null)
  const bounds = useRef<{ x: number; y: number; targets: { end: End; rect: DOMRect }[] } | null>(null)

  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify(slots)) } catch { /* Storage can be unavailable. */ }
  }, [slots])

  const measure = useCallback(() => {
    const el = board.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = rect.left + el.clientLeft, y = rect.top + el.clientTop
    const point = (node: HTMLSpanElement | null): Point => {
      if (!node) return { x: 0, y: 0 }
      const r = node.getBoundingClientRect()
      return { x: r.left + r.width / 2 - x, y: r.top + r.height / 2 - y }
    }
    setGeometry({ time: nodes.current.time.map(point), place: nodes.current.place.map(point) })
  }, [])

  const clearDrag = useCallback(() => {
    const d = drag.current
    if (!d) return
    drag.current = null
    if (d.frame !== null) cancelAnimationFrame(d.frame)
    if (d.moved) suppress.current = { end: d.end, until: Date.now() + 500 }
    try { if (d.element.hasPointerCapture(d.pointer)) d.element.releasePointerCapture(d.pointer) } catch { /* Detached node. */ }
    if (wire.current) wire.current.style.visibility = 'hidden'
    if (hovered.current) delete hovered.current.dataset.over
    hovered.current = null
    bounds.current = null
  }, [])

  useLayoutEffect(() => {
    measure()
    const observer = new ResizeObserver(measure)
    if (board.current) observer.observe(board.current)
    return () => observer.disconnect()
  }, [measure, places.length, times.length])

  useEffect(() => {
    const invalidate = () => { clearDrag(); measure() }
    const visibility = () => { if (document.visibilityState !== 'visible') clearDrag() }
    const secondPointer = (e: PointerEvent) => { if (drag.current && e.pointerId !== drag.current.pointer) clearDrag() }
    window.addEventListener('resize', invalidate)
    window.addEventListener('orientationchange', invalidate)
    window.addEventListener('scroll', clearDrag, true)
    window.addEventListener('blur', clearDrag)
    window.addEventListener('pointerdown', secondPointer, true)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('resize', invalidate)
      window.removeEventListener('orientationchange', invalidate)
      window.removeEventListener('scroll', clearDrag, true)
      window.removeEventListener('blur', clearDrag)
      window.removeEventListener('pointerdown', secondPointer, true)
      document.removeEventListener('visibilitychange', visibility)
      clearDrag()
    }
  }, [clearDrag, measure])
  useEffect(() => { if (busy) clearDrag() }, [busy, clearDrag])

  function connect(a: End, b: End) {
    if (a.side === b.side) return
    const t = a.side === 'time' ? a.index : b.index
    const p = a.side === 'place' ? a.index : b.index
    if (t >= times.length || p >= places.length) return
    if (slots[p] !== t) {
      setHistory(h => [...h.slice(-39), slots])
      setSlots(old => old.map((v, i) => i === p ? t : v === t ? null : v))
      onEdit()
    }
    setSelected(null)
  }
  function click(end: End) {
    const s = suppress.current
    if (s && s.end.side === end.side && s.end.index === end.index && Date.now() < s.until) {
      suppress.current = null
      return
    }
    if (selected && selected.side !== end.side) { connect(selected, end); return }
    setSelected(old => old?.side === end.side && old.index === end.index ? null : end)
  }
  function targetAt(p: Point, from: End): { end: End; rect: DOMRect } | undefined {
    return bounds.current?.targets.find(t => t.end.side !== from.side &&
      p.x >= t.rect.left && p.x <= t.rect.right && p.y >= t.rect.top && p.y <= t.rect.bottom)
  }
  function draw(d: Drag) {
    d.frame = null
    if (!d.moved && Math.hypot(d.point.x - d.start.x, d.point.y - d.start.y) < 6) return
    d.moved = true
    const line = wire.current, box = bounds.current
    if (!line || !box) return
    line.style.visibility = 'visible'
    line.setAttribute('x2', String(d.point.x - box.x))
    line.setAttribute('y2', String(d.point.y - box.y))
    const target = targetAt(d.point, d.end)
    const next = target?.rect && board.current?.querySelector<HTMLButtonElement>(
      '[data-route-side="' + target.end.side + '"][data-route-index="' + target.end.index + '"]') || null
    if (hovered.current !== next) {
      if (hovered.current) delete hovered.current.dataset.over
      hovered.current = next
      if (next) next.dataset.over = 'true'
    }
  }
  function down(e: ReactPointerEvent<HTMLButtonElement>, end: End) {
    if (busy || drag.current || !e.isPrimary || e.button !== 0 || !board.current) return
    const node = nodes.current[end.side][end.index]
    if (!node || !wire.current) return
    const r = board.current.getBoundingClientRect()
    const x = r.left + board.current.clientLeft, y = r.top + board.current.clientTop
    bounds.current = { x, y, targets: Array.from(board.current.querySelectorAll<HTMLButtonElement>('[data-route-side]')).map(el => ({
      end: { side: el.dataset.routeSide as End['side'], index: Number(el.dataset.routeIndex) }, rect: el.getBoundingClientRect(),
    })) }
    const dot = node.getBoundingClientRect()
    wire.current.setAttribute('x1', String(dot.left + dot.width / 2 - x))
    wire.current.setAttribute('y1', String(dot.top + dot.height / 2 - y))
    wire.current.style.stroke = colors[(end.side === 'time' ? end.index : slots[end.index] ?? 0) % colors.length]
    drag.current = { pointer: e.pointerId, element: e.currentTarget, end, start: { x: e.clientX, y: e.clientY },
      point: { x: e.clientX, y: e.clientY }, moved: false, frame: null }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { clearDrag() }
  }
  function move(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    d.point = { x: e.clientX, y: e.clientY }
    if (d.frame === null) d.frame = requestAnimationFrame(() => { if (drag.current === d) draw(d) })
  }
  function up(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    if (d.frame !== null) cancelAnimationFrame(d.frame)
    d.point = { x: e.clientX, y: e.clientY }
    draw(d)
    const target = d.moved ? targetAt(d.point, d.end) : undefined
    clearDrag()
    if (target) connect(d.end, target.end)
  }
  function undo() {
    clearDrag()
    if (!history.length) return
    setSlots(history[history.length - 1])
    setHistory(h => h.slice(0, -1))
    setSelected(null)
    onEdit()
  }
  function node(side: End['side'], index: number, label: string) {
    const end = { side, index }, active = selected?.side === side && selected.index === index
    const assigned = side === 'time' ? slots.includes(index) : slots[index] !== null
    return <button key={side + index} type="button" className={'route-map-node route-map-node--' + side}
      data-route-side={side} data-route-index={index} data-assigned={assigned || undefined}
      aria-pressed={active} disabled={busy} style={{ gridColumn: side === 'time' ? 1 : 3, gridRow: index + 1 }}
      onPointerDown={e => down(e, end)} onPointerMove={move} onPointerUp={up}
      onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}
      onClick={e => { if (e.detail === 0) suppress.current = null; click(end) }}>
      <span>{label}{side === 'place' && slots[index] !== null && <small>{times[slots[index]!]}</small>}</span>
      <span aria-hidden="true" className="route-map-dot" ref={el => { nodes.current[side][index] = el }} />
    </button>
  }
  return <section className="route-map-game">
    <p>{puzzle.prompt}</p>
    <div className="route-map-note"><strong>Записка Клары</strong>{note.map((n, i) => <span key={i}>{n}</span>)}</div>
    <p className="route-map-instruction">Соедини время с местом на карте. Можно провести пальцем или выбрать две точки.</p>
    <div className="route-map-board" ref={board} style={{ '--route-rows': Math.max(places.length, times.length, 1) } as CSSProperties}>
      <div className="route-map-art" aria-hidden="true">
        <svg viewBox="0 0 100 180" preserveAspectRatio="xMidYMid slice">
          <rect width="100" height="180" fill="#abc5c4" />
          <path d="M0 0H43L67 180H0Z" fill="#c5ad84" />
          <path d="M40 0H54L79 180H63Z" fill="#e9d7b1" stroke="#9c8058" strokeWidth="2" />
          <g fill="#e9d8b8" stroke="#73563c" strokeWidth="2">
            <path d="M3 43L20 31L37 43V75H3Z" /><path d="M14 75V55Q20 48 26 55V75Z" fill="#96754d" />
          </g>
          <path d="M76 37q6 -4 12 0m-9 24q6 -4 12 0m-7 32q6 -4 12 0m-6 28q6 -4 12 0" fill="none" stroke="#668e91" strokeWidth="2" />
        </svg>
      </div>
      <svg className="route-map-lines" aria-hidden="true">
        {slots.map((t, p) => t !== null && geometry.time[t] && geometry.place[p] && <line key={p}
          x1={geometry.time[t].x} y1={geometry.time[t].y} x2={geometry.place[p].x} y2={geometry.place[p].y}
          stroke={colors[t % colors.length]} strokeWidth="3" strokeLinecap="round" />)}
        <line ref={wire} className="route-map-live" x1="0" y1="0" x2="0" y2="0" />
      </svg>
      {times.map((t, i) => node('time', i, t))}
      {places.map((p, i) => node('place', i, p))}
    </div>
    <p className="route-map-status" role="status">{selected ? 'Выбери точку на другой стороне карты.' : 'Соединено ' + slots.filter(v => v !== null).length + ' из ' + places.length + '.'}</p>
    <div className="route-map-actions">
      <button type="button" className="game-plain" disabled={busy || !history.length} onClick={undo}>Отменить ход</button>
      <button type="button" className="ch03-action" disabled={busy || slots.some(v => v === null)}
        onClick={() => onSolve(slots.map(v => String(v)))}>Проверить маршрут</button>
    </div>
  </section>
}
