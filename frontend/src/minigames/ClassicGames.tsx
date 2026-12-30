import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import type { ChapterPuzzleProps } from '../chapter-ui'
import type { GamePuzzle } from '../game-types'
import { SceneCrop } from '../game-scene'
import { usePieceDrag } from './usePieceDrag'
import './minigames.css'

type Sequence = { slots: (string | null)[]; rotations: Record<string, number> }
type ClockDraft = { minutes: number; train: string; wait: string }

// Drafts use the same key as the game shell, which removes them after a
// successful server response. A rejected or interrupted submission stays editable.
function useDraft<T>(puzzle: GamePuzzle, initial: T) {
  const key = 'game-puzzle:belmor-1:' + puzzle.id
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || '{}') as Record<string, unknown>
      if (puzzle.id === 'lock' && typeof saved.answer === 'string' && !saved.code) saved.code = saved.answer
      if (puzzle.id === 'schedule' && typeof saved.clock === 'number' && saved.minutes === undefined) {
        saved.minutes = saved.clock
        if (typeof saved.answer === 'string') saved.train = saved.answer
      }
      return { ...initial, ...saved }
    } catch { return initial }
  })
  const [history, setHistory] = useState<T[]>([])
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable */ } }, [key, value])
  function change(next: T) {
    setHistory(h => [...h.slice(-39), value])
    setValue(next)
  }
  function undo() {
    if (!history.length) return
    setValue(history[history.length - 1])
    setHistory(h => h.slice(0, -1))
  }
  return { value, change, undo, canUndo: !!history.length }
}

function Actions({ canUndo, undo, children }: { canUndo: boolean; undo: () => void; children: ReactNode }) {
  return <div className="mini-controls">
    {children}
    <button type="button" className="game-plain" disabled={!canUndo} onClick={undo}>Отменить ход</button>
  </div>
}

function Details({ puzzle }: { puzzle: GamePuzzle }) {
  return <details className="mini-hint"><summary>Улики и подробности</summary>
    <p>{puzzle.prompt}</p>
    {puzzle.evidence?.map(e => <p key={e}>{e}</p>)}
  </details>
}

function Photo({ puzzle, piece, turn }: { puzzle: GamePuzzle; piece: string; turn: number }) {
  const [x, y, w, h] = puzzle.image_rect || [0, 0, 1, 1]
  const n = Math.max(0, Number(piece) - 1)
  return <div className="mini-art" aria-hidden="true" style={{
    width: '100%', aspectRatio: '1', overflow: 'hidden', display: 'grid', alignItems: 'center',
    background: '#d9c09a', borderRadius: 2,
  }}>
    <div style={{ transform: 'rotate(' + turn + 'deg)', width: '100%' }}>
      <SceneCrop image={puzzle.image || ''} rect={[x + (n % 2) * w / 2, y + Math.floor(n / 2) * h / 2, w / 2, h / 2]} label="" />
    </div>
  </div>
}

function SequenceGame({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const photo = puzzle.kind === 'photo'
  const timeline = puzzle.id === 'chronology'
  const count = puzzle.options.length
  const initial: Sequence = {
    slots: Array(count).fill(null),
    rotations: Object.fromEntries(puzzle.options.map((id, i) => [id, photo ? ((i + 1) % 4) * 90 : 0])),
  }
  const { value, change, undo, canUndo } = useDraft(puzzle, initial)
  const [selected, setSelected] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const targets = useRef(new Map<string, DOMRect>())
  function cacheTargets() {
    targets.current.clear()
    root.current?.querySelectorAll<HTMLElement>('[data-mini-target]').forEach(el => {
      targets.current.set(el.dataset.miniTarget!, el.getBoundingClientRect())
    })
  }
  function place(id: string, target: string) {
    const index = Number(target)
    if (!puzzle.options.includes(id) || !Number.isInteger(index) || index < 0 || index >= count) return
    const slots = value.slots.map((v, i) => i === index ? id : v === id ? null : v)
    change({ ...value, slots }); setSelected(null); onEdit()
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
    onDrop: place,
    onPreview: target => setPreview(target),
  })
  function slot(i: number) {
    if (selected) { place(selected, String(i)); return }
    if (value.slots[i]) {
      const slots = [...value.slots]; setSelected(slots[i]); slots[i] = null
      change({ ...value, slots }); onEdit()
    }
  }
  function rotate(id: string) {
    change({ ...value, rotations: { ...value.rotations, [id]: ((value.rotations[id] || 0) + 90) % 360 } })
    onEdit()
  }
  function art(id: string) {
    if (photo) return <Photo puzzle={puzzle} piece={id} turn={value.rotations[id] || 0} />
    return <span className={timeline ? 'mini-event' : 'mini-scrap'} style={timeline ? {
      display: 'block', borderLeft: '3px solid #a47a46', padding: '4px 8px', textAlign: 'left',
    } : {
      display: 'block', width: '100%', background: '#f7e8c9', padding: '10px 8px', fontFamily: 'Georgia, serif',
      clipPath: 'polygon(0 5%, 18% 0, 32% 5%, 50% 1%, 72% 5%, 89% 0, 100% 5%, 100% 95%, 84% 100%, 66% 95%, 48% 99%, 28% 95%, 12% 100%, 0 95%)',
    }}>{id}</span>
  }
  const complete = value.slots.length === count && value.slots.every(Boolean)
  const upright = !photo || value.slots.every(id => id && !value.rotations[id])
  const assembledPhoto = photo && upright && value.slots.every((id,i)=>Number(id)===i+1)
  const title = photo ? 'Собери фотографию' : timeline ? 'Расставь события по времени' : 'Соедини обрывки письма'
  return <div className="mini-game" ref={root} onPointerDownCapture={cacheTargets}>
    <p className="mini-goal">{title}.</p>
    <Details puzzle={puzzle} />
    {photo && puzzle.image && <details className="mini-hint"><summary>Показать образец</summary>
      <div style={{opacity:.75}}><SceneCrop image={puzzle.image} rect={puzzle.image_rect} label="Образец фотографии бухты"/></div>
    </details>}
    <div className="mini-board mini-board--plain" style={{ '--mini-columns': 2 } as CSSProperties}>
      {value.slots.map((id, i) => <button key={i} type="button" className="mini-slot"
        data-mini-target={String(i)} data-state={preview === String(i) ? 'valid' : id ? 'placed' : undefined}
        aria-label={'Место ' + (i + 1)} onClick={() => slot(i)}>
        {id ? art(id) : <span className="mini-label">{timeline ? 'Событие ' : 'Место '}{i + 1}</span>}
      </button>)}
    </div>
    {assembledPhoto && puzzle.image && <div className="mini-photo-finished">
      <SceneCrop image={puzzle.image} rect={puzzle.image_rect} label="Собранная фотография бухты"/>
    </div>}
    <div className="mini-tray" style={{ '--mini-tray-columns': 2 } as CSSProperties}>
      {puzzle.options.filter(id => !value.slots.includes(id)).map(id => <div key={id} style={{ display: 'grid', alignContent: 'start' }}>
        <button type="button" className="mini-piece" {...drag.bindPiece(id)}
          aria-label={photo ? 'Фрагмент ' + (puzzle.options.indexOf(id) + 1) : id}
          aria-pressed={selected === id} onClick={() => setSelected(id)}>{art(id)}</button>
        {photo && <button type="button" className="game-plain" aria-label={'Повернуть фрагмент ' + (puzzle.options.indexOf(id) + 1)}
          onClick={() => rotate(id)}>↻ Повернуть</button>}
      </div>)}
    </div>
    <p className="mini-feedback" role="status">{selected ? 'Выбери место для фрагмента.' : photo ? 'Поверни фрагменты ровно и поставь их на поле.' : 'Перетащи фрагмент или выбери его и место.'}</p>
    <Actions canUndo={canUndo} undo={() => { drag.cancelDrag(); undo(); setSelected(null); onEdit() }}>
      <button type="button" className="game-action" disabled={busy || !complete || !upright}
        onClick={() => onSolve(value.slots as string[])}>{photo ? 'Проверить сборку' : 'Проверить сборку'}</button>
    </Actions>
  </div>
}

function wrapAngle(n: number) { return n > Math.PI ? n - Math.PI * 2 : n < -Math.PI ? n + Math.PI * 2 : n }

function useCancelRotary(clear: () => void) {
  const latest = useRef(clear)
  latest.current = clear
  useEffect(() => {
    const reset = () => latest.current()
    const visibility = () => { if (document.visibilityState !== 'visible') reset() }
    window.addEventListener('resize', reset)
    window.addEventListener('orientationchange', reset)
    window.addEventListener('scroll', reset, true)
    window.addEventListener('blur', reset)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('resize', reset)
      window.removeEventListener('orientationchange', reset)
      window.removeEventListener('scroll', reset, true)
      window.removeEventListener('blur', reset)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])
}

// Quantize pointer motion to mechanical detents. Geometry is read only at
// pointer-down, so a moving hand never forces layout.
function Rotary({ label, steps, value, onStep, children }: {
  label: string; steps: number; value: number; onStep: (n: number) => void; children: ReactNode
}) {
  const drag = useRef<{ pointer: number; x: number; y: number; angle: number; carry: number } | null>(null)
  useCancelRotary(() => { drag.current = null })
  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const r = e.currentTarget.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    drag.current = { pointer: e.pointerId, x, y, angle: Math.atan2(e.clientY - y, e.clientX - x), carry: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    const angle = Math.atan2(e.clientY - d.y, e.clientX - d.x)
    d.carry += wrapAngle(angle - d.angle); d.angle = angle
    const step = Math.PI * 2 / steps, n = Math.trunc(d.carry / step)
    if (n) { d.carry -= n * step; onStep(n) }
  }
  return <div className="mini-rotary" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0}
    aria-valuemax={steps - 1} aria-valuenow={value} onPointerDown={down} onPointerMove={move}
    onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
    onLostPointerCapture={() => { drag.current = null }}
    onKeyDown={e => {
      if (['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(e.key)) {
        e.preventDefault(); onStep(e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1)
      }
    }} style={{ touchAction: 'none' }}>{children}</div>
}

function LockGame({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const count = puzzle.code_length || 3
  const { value, change, undo, canUndo } = useDraft(puzzle, { code: '0'.repeat(count) })
  function setCode(code: string) { change({ code }); onEdit() }
  function turn(i: number, n: number) {
    const chars = (value.code + '0'.repeat(count)).slice(0, count).split('')
    chars[i] = String((Number(chars[i]) + n % 10 + 10) % 10); setCode(chars.join(''))
  }
  return <div className="mini-game">
    <p className="mini-goal">Поверни диски замка.</p><Details puzzle={puzzle} />
    <div className="mini-board mini-board--plain mini-lock" style={{ '--mini-columns': count } as CSSProperties}>
      {Array.from({ length: count }, (_, i) => <div key={i} className="mini-lock-unit">
        <Rotary label={'Диск ' + (i + 1)} steps={10} value={Number(value.code[i] || 0)} onStep={n => turn(i, n)}>
          <svg className="mini-art" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="48" fill="#aa8050" stroke="#674522" strokeWidth="3" />
            <circle cx="50" cy="50" r="29" fill="#e1c38d" stroke="#795632" />
            <g style={{ transform: 'rotate(' + (-Number(value.code[i] || 0) * 36) + 'deg)', transformOrigin: '50px 50px',
              transition: 'transform 180ms ease-out' }}>
              {Array.from({ length: 10 }, (_, n) => {
                const a = n * Math.PI / 5
                return <text key={n} x={50 + 37 * Math.sin(a)} y={54 - 37 * Math.cos(a)} textAnchor="middle"
                  fontSize="12" fill="#382616">{n}</text>
              })}
            </g>
            <path d="M45 3L50 11L55 3" fill="#f3dcaa" stroke="#674522" />
            <text x="50" y="58" textAnchor="middle" fontSize="25" fill="#49321c">{value.code[i] || '0'}</text>
          </svg>
        </Rotary>
        <div className="mini-controls">
          <button type="button" aria-label={'Уменьшить цифру ' + (i + 1)} onClick={() => turn(i, -1)}>−</button>
          <button type="button" aria-label={'Увеличить цифру ' + (i + 1)} onClick={() => turn(i, 1)}>＋</button>
        </div>
      </div>)}
    </div>
    <label className="game-field">Код<input inputMode="numeric" pattern="[0-9]*" maxLength={count}
      value={value.code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label>
    <Actions canUndo={canUndo} undo={() => { undo(); onEdit() }}>
      <button type="button" className="game-action" disabled={busy || value.code.length !== count}
        onClick={() => onSolve(value.code)}>Открыть замок</button>
    </Actions>
  </div>
}

export function LockOpened() {
  return <div className="mini-lock-opened" role="status">
    <svg viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="37" fill="#d5ae6b" stroke="#76512a" strokeWidth="3"/>
      <path className="mini-lock-shackle" d="M29 36V25a11 11 0 0 1 22 0v11" fill="none"
        stroke="#684522" strokeWidth="5" strokeLinecap="round"/>
      <rect x="22" y="34" width="36" height="27" rx="5" fill="#986632" stroke="#684522" strokeWidth="2"/>
      <circle cx="40" cy="45" r="3" fill="#f5dda4"/><path d="M40 46v7" stroke="#f5dda4" strokeWidth="3"/>
    </svg>
    <span>Замок открыт</span>
  </div>
}

function ClockGame({ puzzle, busy, onSolve, onEdit }: ChapterPuzzleProps) {
  const { value, change, undo, canUndo } = useDraft<ClockDraft>(puzzle, { minutes: 1080, train: '', wait: '' })
  const hand = useRef<{ pointer: number; x: number; y: number; kind: 'hour' | 'minute' } | null>(null)
  useCancelRotary(() => { hand.current = null })
  const hour = Math.floor(value.minutes / 60), minute = value.minutes % 60
  const format = (n: number) => String(n).padStart(2, '0')
  const clock = format(hour) + ':' + format(minute)
  function patch(data: Partial<ClockDraft>) { change({ ...value, ...data }); onEdit() }
  function turn(which: 'hour' | 'minute', n: number) {
    const next = (value.minutes + n * (which === 'hour' ? 60 : 5) + 1440 * 10) % 1440
    patch({ minutes: next })
  }
  function moveHand(e: ReactPointerEvent<HTMLDivElement>) {
    const d = hand.current
    if (!d || d.pointer !== e.pointerId) return
    const angle = Math.atan2(e.clientX - d.x, d.y - e.clientY)
    const step = (Math.round(angle / (Math.PI / 6)) + 12) % 12
    let delta = step * 5 - minute
    if (delta > 30) delta -= 60
    if (delta < -30) delta += 60
    const minutes = d.kind === 'hour'
      ? (hour >= 12 ? 12 : 0) * 60 + step * 60 + minute
      : (value.minutes + delta + 1440) % 1440
    if (minutes !== value.minutes) patch({ minutes })
  }
  return <div className="mini-game">
    <p className="mini-goal">Установи точное время.</p>
    <Details puzzle={puzzle} />
    <div className="schedule-evidence">
      <svg viewBox="0 0 80 80" aria-label="Часы на платформе показывают 18:00" role="img">
        <circle cx="40" cy="40" r="37" fill="#eedab3" stroke="#79552d" strokeWidth="3" />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d="M40 8v5" stroke="#79552d" strokeWidth="2" transform={'rotate(' + i * 30 + ' 40 40)'} />)}
        <path d="M40 40v-24 M40 40v18" stroke="#5d4029" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <div><b>Часы на платформе · 18:00</b>{puzzle.evidence?.map(e => <p key={e}>{e}</p>)}</div>
    </div>
    <div className="mini-rings">
      <div style={{ position: 'absolute', inset: 0, touchAction: 'none', borderRadius: '50%' }}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return
          const r = e.currentTarget.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
          hand.current = { pointer: e.pointerId, x, y, kind: Math.hypot(e.clientX - x, e.clientY - y) > r.width * .31 ? 'minute' : 'hour' }
          e.currentTarget.setPointerCapture(e.pointerId)
          moveHand(e)
        }}
        onPointerMove={moveHand} onPointerUp={() => { hand.current = null }}
        onPointerCancel={() => { hand.current = null }} onLostPointerCapture={() => { hand.current = null }}>
      <svg className="mini-art" viewBox="0 0 100 100" role="img" aria-label={'Часы ' + clock} style={{ width: '100%' }}>
        <circle cx="50" cy="50" r="48" fill="#eddbb6" stroke="#795632" strokeWidth="3" />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i + 1) * Math.PI / 6
          return <text key={i} x={50 + 36 * Math.sin(a)} y={53 - 36 * Math.cos(a)}
            textAnchor="middle" fontSize="8" fill="#49321c">{i + 1}</text>
        })}
        <path d="M50 50V26" transform={'rotate(' + (hour * 30 + minute / 2) + ' 50 50)'} stroke="#55361f" strokeWidth="4" strokeLinecap="round" />
        <path d="M50 50V16" transform={'rotate(' + minute * 6 + ' 50 50)'} stroke="#76502a" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="50" cy="50" r="3" fill="#80572e" />
      </svg>
      </div>
    </div>
    <div className="mini-controls">
      <button type="button" aria-label="Убавить час" onClick={() => turn('hour', -1)}>− час</button>
      <output>{clock}</output>
      <button type="button" aria-label="Прибавить час" onClick={() => turn('hour', 1)}>+ час</button>
      <button type="button" aria-label="Убавить 5 минут" onClick={() => turn('minute', -1)}>− 5 мин</button>
      <button type="button" aria-label="Прибавить 5 минут" onClick={() => turn('minute', 1)}>+ 5 мин</button>
    </div>
    <fieldset><legend>Ближайший поезд</legend>{puzzle.options.map(o => {
      const name = o.split(', ')[0]
      return <label key={name} className="game-option"><input type="radio" name="next-train" aria-label={name} checked={value.train === name}
        onChange={() => patch({ train: name })} />{name} · {o.split(', ')[1]}</label>
    })}</fieldset>
    <label className="game-field">3. Сколько минут до прибытия?<input inputMode="numeric" value={value.wait}
      onChange={e => patch({ wait: e.target.value.replace(/\D/g, '').slice(0, 3) })} /></label>
    <Actions canUndo={canUndo} undo={() => { undo(); onEdit() }}>
      <button type="button" className="game-action" disabled={busy || !value.train || !value.wait}
        onClick={() => onSolve([clock, value.train, value.wait])}>Проверить</button>
    </Actions>
  </div>
}

export function ClassicGames(props: ChapterPuzzleProps) {
  if (props.puzzle.id === 'lock') return <LockGame {...props} />
  if (props.puzzle.id === 'schedule') return <ClockGame {...props} />
  return <SequenceGame {...props} />
}
