import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

type Point = { x: number; y: number }
type View = { scale: number; x: number; y: number }
const initial: View = { scale: 1, x: 0, y: 0 }
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Pan and pinch use a compositor transform. The marking coordinates stay in image space. */
export function ZoomArtwork({ image, label, onMark, children }: {
  image: string; label: string; onMark?: (x: number, y: number) => void; children?: ReactNode
}) {
  const windowRef = useRef<HTMLDivElement>(null), surface = useRef<HTMLDivElement>(null)
  const view = useRef<View>({ ...initial }), points = useRef(new Map<number, Point>())
  const bounds = useRef<DOMRect | null>(null)
  const gesture = useRef<{ view: View; origin: Point; distance: number } | null>(null)
  const moved = useRef(false), frame = useRef<number | null>(null)
  const [zoom, setZoom] = useState(false)

  function paint() {
    frame.current = null
    const v = view.current
    if (surface.current) surface.current.style.transform = `translate3d(${v.x}px,${v.y}px,0) scale(${v.scale})`
  }
  function queue() { if (frame.current === null) frame.current = requestAnimationFrame(paint) }
  function constrain(v: View): View {
    const r = bounds.current
    if (!r) return v
    return { scale: v.scale, x: clamp(v.x, r.width * (1 - v.scale), 0), y: clamp(v.y, r.height * (1 - v.scale), 0) }
  }
  function baseline() {
    const p = [...points.current.values()]
    gesture.current = p.length ? { view: { ...view.current }, origin: p.length > 1 ? midpoint(p[0], p[1]) : p[0],
      distance: p.length > 1 ? Math.max(1, distance(p[0], p[1])) : 0 } : null
  }
  function cancel() {
    for (const id of points.current.keys()) {
      try { if (windowRef.current?.hasPointerCapture(id)) windowRef.current.releasePointerCapture(id) } catch { /* detached */ }
    }
    points.current.clear(); gesture.current = null; moved.current = true
    setZoom(view.current.scale > 1.01)
  }
  useEffect(() => {
    const visibility = () => { if (document.hidden) cancel() }
    const resize = () => {
      cancel()
      bounds.current = windowRef.current?.getBoundingClientRect() || null
      view.current = constrain(view.current)
      queue()
    }
    window.addEventListener('resize', resize)
    window.addEventListener('orientationchange', resize)
    window.addEventListener('blur', cancel)
    window.addEventListener('scroll', cancel, true)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('resize', resize); window.removeEventListener('orientationchange', resize)
      window.removeEventListener('blur', cancel); window.removeEventListener('scroll', cancel, true)
      document.removeEventListener('visibilitychange', visibility)
      if (frame.current !== null) cancelAnimationFrame(frame.current)
    }
  }, [])
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    if (!points.current.size) { bounds.current = e.currentTarget.getBoundingClientRect(); moved.current = false }
    else moved.current = true
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId); baseline()
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!points.current.has(e.pointerId) || !gesture.current || !bounds.current) return
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const p = [...points.current.values()], g = gesture.current, r = bounds.current
    const center = p.length > 1 ? midpoint(p[0], p[1]) : p[0]
    if (distance(center, g.origin) > 5 || p.length > 1) moved.current = true
    if (!moved.current) return
    const scale = clamp(g.view.scale * (p.length > 1 && g.distance ? distance(p[0], p[1]) / g.distance : 1), 1, 4)
    const ratio = scale / g.view.scale
    view.current = constrain({ scale,
      x: center.x - r.left - (g.origin.x - r.left - g.view.x) * ratio,
      y: center.y - r.top - (g.origin.y - r.top - g.view.y) * ratio })
    queue()
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    if (!points.current.has(e.pointerId)) return
    if (!moved.current && points.current.size === 1 && onMark && surface.current) {
      const r = surface.current.getBoundingClientRect()
      onMark(clamp((e.clientX - r.left) / r.width, 0, .99999), clamp((e.clientY - r.top) / r.height, 0, .99999))
    }
    points.current.delete(e.pointerId); baseline()
    if (!points.current.size) setZoom(view.current.scale > 1.01)
  }
  function toggle() {
    bounds.current = windowRef.current?.getBoundingClientRect() || null
    view.current = zoom ? { ...initial } : constrain({ scale: 2, x: -(bounds.current?.width || 0) / 2, y: -(bounds.current?.height || 0) / 2 })
    setZoom(!zoom); queue()
  }
  return <>
    <div ref={windowRef} className="ch06-image-window" style={{ overflow: 'hidden', touchAction: 'none' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
      onLostPointerCapture={e => { if (points.current.has(e.pointerId)) cancel() }}>
      <div ref={surface} className="ch06-image-surface" style={{ transformOrigin: '0 0', willChange: 'transform' }}>
        <img src={image} alt={label} draggable={false}/>{children}
      </div>
    </div>
    <div className="ch06-switch"><button type="button" aria-pressed={zoom} onClick={toggle}>
      {zoom ? 'Показать целиком' : 'Увеличить изображение'}</button></div>
  </>
}
