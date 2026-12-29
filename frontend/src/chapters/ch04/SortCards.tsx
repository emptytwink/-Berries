import { useRef, useState } from 'react'
import type { Entry } from './DocumentDesk'

export function SortCards({ entries, order, onChange, onRead, busy }: {
  entries: Entry[]; order: string[]; onChange: (v: string[]) => void
  onRead?: (id: string) => void; busy: boolean
}) {
  const [picked, setPicked] = useState('')
  const [history, setHistory] = useState<string[][]>([])
  const [dragging, setDragging] = useState('')
  const drag = useRef('')
  const change = (next: string[]) => {
    setHistory(h => [...h, order]); onChange(next); setPicked('')
  }
  const move = (id: string, index: number) => {
    const next = order.filter(x => x !== id)
    next.splice(index, 0, id)
    change(next)
  }
  const stop = (e: React.PointerEvent<HTMLButtonElement>, cancel: boolean) => {
    if (!drag.current) return
    const id = drag.current
    if (!cancel) {
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-order-id]')?.dataset.orderId
      if (target && target !== id && order.includes(target)) move(id, order.indexOf(target))
    }
    drag.current = ''; setDragging('')
  }
  return <div className="archive-sort">
    <p>Выбери карточку, затем место. Можно перетащить её за ручку.</p>
    <div className="archive-sort-pool">
      {entries.map(item => <button key={item.id} type="button" disabled={busy || order.includes(item.id)}
        aria-pressed={picked === item.id} onClick={() => { setPicked(item.id); onRead?.(item.id) }}>{item.text}</button>)}
    </div>
    <ol className="archive-sort-slots">
      {Array.from({ length: Math.max(entries.length === 7 ? 4 : entries.length, order.length) }, (_, i) => {
        const id = order[i], item = entries.find(e => e.id === id)
        return <li key={i} data-order-id={id} className={dragging === id && id ? 'archive-dragging' : ''}>
          {item ? <>
            <button type="button" className="archive-handle" aria-label={'Перетащить ' + item.text}
              onPointerDown={e => { if (busy) return; drag.current = id; setDragging(id); e.currentTarget.setPointerCapture(e.pointerId) }}
              onPointerUp={e => stop(e, false)} onPointerCancel={e => stop(e, true)}
              onLostPointerCapture={e => stop(e, true)}>↕</button>
            <span>{item.text}</span>
            <button type="button" aria-label={'Убрать ' + item.text} disabled={busy}
              onClick={() => change(order.filter(x => x !== id))}>×</button>
          </> : <button type="button" disabled={!picked || busy} onClick={() => move(picked, i)}>Место {i + 1}</button>}
        </li>
      })}
    </ol>
    {picked && order.length > 0 && <div className="archive-actions">
      {order.map((id, i) => <button key={id} type="button" onClick={() => move(picked, i)}>Перед {i + 1}</button>)}
    </div>}
    <button type="button" disabled={!history.length || busy} onClick={() => {
      onChange(history[history.length - 1]); setHistory(h => h.slice(0, -1)); setPicked('')
    }}>Отменить ход</button>
  </div>
}

