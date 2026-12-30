import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import type { GamePuzzle } from '../game-types'
import './minigames.css'
import './investigation.css'

type Props = {
  puzzle: GamePuzzle
  busy: boolean
  onBrush: (cells: string[]) => Promise<boolean>
  onSolve: (answer: string) => void
}

/** A stroke is submitted once, on release. The server owns the cleared cells. */
export function BrushReveal({ puzzle, busy, onBrush, onSolve }: Props) {
  const brush = puzzle.brush!
  const maskId = useId().replace(/:/g, '')
  const board = useRef<HTMLDivElement>(null)
  const previewLayer = useRef<SVGGElement>(null)
  const rendered = useRef(new Set<number>())
  const stroke = useRef<{ pointer: number; rect: DOMRect; last: { x: number; y: number }; cells: Set<number> } | null>(null)
  const frame = useRef<number | null>(null)
  const [choice, setChoice] = useState('')
  const [sending, setSending] = useState(false)
  const count = brush.columns * brush.rows

  function stop() {
    const current = stroke.current
    stroke.current = null
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    if (current && board.current?.hasPointerCapture(current.pointer)) {
      try { board.current.releasePointerCapture(current.pointer) } catch { /* detached */ }
    }
    previewLayer.current?.replaceChildren()
    rendered.current.clear()
  }
  useEffect(() => {
    const cancel = () => stop()
    const visibility = () => { if (document.hidden) cancel() }
    const secondPointer = (e: globalThis.PointerEvent) => {
      if (stroke.current && e.pointerId !== stroke.current.pointer) cancel()
    }
    window.addEventListener('pointerdown', secondPointer, true)
    window.addEventListener('resize', cancel)
    window.addEventListener('orientationchange', cancel)
    window.addEventListener('scroll', cancel, true)
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pointerdown', secondPointer, true)
      window.removeEventListener('resize', cancel)
      window.removeEventListener('orientationchange', cancel)
      window.removeEventListener('scroll', cancel, true)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', visibility)
      if (frame.current !== null) cancelAnimationFrame(frame.current)
      stroke.current = null
    }
  }, [])

  function add(x: number, y: number) {
    const s = stroke.current
    if (!s) return
    const { rect } = s
    const a = s.last
    const steps = Math.max(1, Math.ceil(Math.hypot(x - a.x, y - a.y) / Math.max(4, Math.min(rect.width / brush.columns, rect.height / brush.rows) / 3)))
    for (let i = 1; i <= steps; i++) {
      const px = a.x + (x - a.x) * i / steps, py = a.y + (y - a.y) * i / steps
      const col = Math.floor((px - rect.left) / rect.width * brush.columns)
      const row = Math.floor((py - rect.top) / rect.height * brush.rows)
      if (col >= 0 && col < brush.columns && row >= 0 && row < brush.rows) s.cells.add(row * brush.columns + col)
    }
    s.last = { x, y }
    if (frame.current === null) frame.current = requestAnimationFrame(() => {
      frame.current = null
      const layer = previewLayer.current
      if (!stroke.current || !layer) return
      for (const cell of stroke.current.cells) {
        if (rendered.current.has(cell)) continue
        rendered.current.add(cell)
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
        rect.setAttribute('x', String((cell % brush.columns) * 500 / brush.columns - 3))
        rect.setAttribute('y', String(Math.floor(cell / brush.columns) * 400 / brush.rows - 3))
        rect.setAttribute('width', String(500 / brush.columns + 6))
        rect.setAttribute('height', String(400 / brush.rows + 6))
        rect.setAttribute('rx', '22')
        layer.appendChild(rect)
      }
    })
  }
  async function submit(cells: number[]) {
    const fresh = cells.filter(c => !brush.cleared.includes(c))
    if (!fresh.length || busy || sending) { stop(); return }
    setSending(true)
    try { await onBrush(fresh.map(String)) } finally { stop(); setSending(false) }
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (busy || sending || brush.complete || e.button !== 0 || !e.isPrimary || stroke.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    stroke.current = { pointer: e.pointerId, rect, last: { x: e.clientX, y: e.clientY }, cells: new Set() }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { stop(); return }
    add(e.clientX, e.clientY)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (stroke.current?.pointer === e.pointerId) add(e.clientX, e.clientY)
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    if (stroke.current?.pointer !== e.pointerId) return
    add(e.clientX, e.clientY)
    const cells = [...stroke.current.cells]
    // Release capture before awaiting the request.
    stroke.current = null
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    void submit(cells)
  }
  return <section className="mini-game">
    <p className="mini-hint">Протри поверхность, чтобы открыть инвентарную метку.</p>
    <div ref={board} className="mini-brush-board" onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={stop} onLostPointerCapture={() => { if (stroke.current) stop() }}>
      <img className="mini-art" src="/chapters/ch06/reverse-base.webp" alt="Оборот полотна" draggable={false}/>
      <svg className="mini-brush-dust" viewBox="0 0 500 400" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="500" height="400">
            <rect width="500" height="400" fill="white"/>
            {brush.cleared.map(i => <rect key={i} x={(i % brush.columns) * 500 / brush.columns - 3}
              y={Math.floor(i / brush.columns) * 400 / brush.rows - 3} width={500 / brush.columns + 6}
              height={400 / brush.rows + 6} rx="22" fill="black"/>)}
            <g ref={previewLayer} fill="black"/>
          </mask>
          <pattern id={maskId + 'grain'} width="19" height="17" patternUnits="userSpaceOnUse">
            <path d="M2 3h3m8 7h4M7 15h2" stroke="#dac69c" strokeWidth="1.3" opacity=".55"/>
            <circle cx="11" cy="4" r="1.1" fill="#756447" opacity=".7"/>
          </pattern>
        </defs>
        <g mask={`url(#${maskId})`}>
          <rect width="500" height="400" fill="#998567" opacity=".78"/>
          <rect width="500" height="400" fill={`url(#${maskId}grain)`} opacity=".55"/>
        </g>
      </svg>
      {brush.complete && <span className="mini-brush-inscription" aria-hidden="true">{brush.inscription}</span>}
    </div>
    <p className="mini-feedback" role="status">{brush.complete ? 'Метка открыта · ' + brush.inscription : `Очищено участков · ${brush.cleared.length} из ${count}`}</p>
    {!brush.complete && <details className="mini-hint"><summary>Очистить кнопками</summary>
      <div className="mini-controls">{Array.from({ length: brush.rows }, (_, row) => <button key={row} type="button" disabled={busy || sending}
        onClick={() => void submit(Array.from({ length: brush.columns }, (_, col) => row * brush.columns + col))}>Ряд {row + 1}</button>)}</div>
    </details>}
    {brush.complete && <><div className="mini-controls">{puzzle.options.map(o => <button className="mini-piece" type="button" key={o}
      aria-pressed={choice === o} onClick={() => setChoice(o)}>{o}</button>)}</div>
      <button className="game-action" disabled={busy || !choice} onClick={() => onSolve(choice)}>Сверить метку</button></>}
  </section>
}
