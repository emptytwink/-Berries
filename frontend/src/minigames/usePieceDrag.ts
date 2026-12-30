import { useCallback, useEffect, useRef, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'

/** Coordinates are in viewport CSS pixels. */
export type DragPoint = { x: number; y: number }
export type PieceDragOptions = {
  /** Resolve the target from the pointer position and the original grab offset.
   * Cache target geometry before dragging when possible. */
  getTarget: (id: string, point: DragPoint, grab: DragPoint) => string | null
  onDrop: (id: string, target: string) => void
  onPreview?: (target: string | null, id: string | null) => void
  onCancel?: (id: string) => void
  /** Optional destination rectangle for the short, independent drop animation. */
  getSnapRect?: (target: string) => DOMRectReadOnly | null
  disabled?: boolean
}

type InlineStyles = Pick<CSSStyleDeclaration, 'transform' | 'transition' | 'boxShadow' | 'zIndex' | 'position' | 'willChange'>
type Drag = {
  id: string
  pointer: number
  element: HTMLElement
  origin: DOMRect
  start: DragPoint
  point: DragPoint
  grab: DragPoint
  styles: InlineStyles
  baseTransform: string
  moved: boolean
  target: string | null
  frame: number | null
}

const snapshot = (el: HTMLElement): InlineStyles => ({
  transform: el.style.transform, transition: el.style.transition, boxShadow: el.style.boxShadow,
  zIndex: el.style.zIndex, position: el.style.position, willChange: el.style.willChange,
})
const restore = (d: Drag) => {
  Object.assign(d.element.style, d.styles)
  delete d.element.dataset.pointerDragging
}
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
let overlaySerial = 0
function isolateSvgIds(root:HTMLElement) {
  const suffix = '-drag-' + ++overlaySerial
  const nodes = [root, ...root.querySelectorAll<HTMLElement>('*')]
  const ids = new Map<string,string>()
  for (const node of nodes) if (node.id) { ids.set(node.id,node.id+suffix); node.id += suffix }
  for (const node of nodes) for (const attr of [...node.attributes]) {
    let value = attr.value
    for (const [oldId,newId] of ids) {
      value = value.split('url(#'+oldId+')').join('url(#'+newId+')')
      if (value === '#'+oldId) value = '#'+newId
    }
    if (value !== attr.value) node.setAttribute(attr.name,value)
  }
}
const transformAt = (d: Drag, dx: number, dy: number) =>
  `translate3d(${dx}px,${dy}px,0) ${d.baseTransform}`.trim()

/**
 * Pointer capture is limited to the piece. Only target changes cause React
 * updates; movement is written to the compositor in requestAnimationFrame.
 * The caller still owns keyboard/tap selection and the actual game action.
 */
export function usePieceDrag(options: PieceDragOptions) {
  const latest = useRef(options)
  latest.current = options
  const active = useRef<Drag | null>(null)
  const suppressed = useRef<{ id: string; until: number } | null>(null)
  const animations = useRef(new Set<{ node?: HTMLElement; source?: HTMLElement; animation: Animation }>())

  const track = useCallback((animation: Animation, node?: HTMLElement, source?: HTMLElement) => {
    const entry = { animation, node, source }
    animations.current.add(entry)
    const finish = () => {
      node?.remove()
      animations.current.delete(entry)
    }
    animation.finished.then(finish, finish)
  }, [])

  const renderMove = useCallback((d: Drag) => {
    d.frame = null
    const dx = d.point.x - d.start.x, dy = d.point.y - d.start.y
    if (!d.moved && Math.hypot(dx, dy) < 6) return
    if (!d.moved) {
      d.moved = true
      d.element.dataset.pointerDragging = 'true'
      d.element.style.transition = 'none'
      d.element.style.willChange = 'transform'
      d.element.style.zIndex = '1000'
      if (getComputedStyle(d.element).position === 'static') d.element.style.position = 'relative'
      d.element.style.boxShadow = '0 5px 12px #291b1455'
    }
    const target = latest.current.getTarget(d.id, d.point, d.grab)
    if (target !== d.target) {
      d.target = target
      latest.current.onPreview?.(target, d.id)
    }
    d.element.style.transform = transformAt(d, dx, dy)
  }, [])

  const finish = useCallback((drop: boolean, notify = true) => {
    const d = active.current
    if (!d) return
    active.current = null
    if (d.frame !== null) cancelAnimationFrame(d.frame)
    try {
      if (d.element.hasPointerCapture(d.pointer)) d.element.releasePointerCapture(d.pointer)
    } catch { /* The element may already be detached. */ }
    const target = drop && d.moved ? d.target : null
    if (d.moved) {
      suppressed.current = { id: d.id, until: Date.now() + 500 }
      const dx = d.point.x - d.start.x, dy = d.point.y - d.start.y
      const snap = target ? latest.current.getSnapRect?.(target) : null
      if (!reducedMotion() && typeof d.element.animate === 'function') {
        if (snap && d.element.isConnected) {
          // A separate overlay can finish even if onDrop unmounts the source.
          const ghost = d.element.cloneNode(true) as HTMLElement
          isolateSvgIds(ghost)
          ghost.setAttribute('aria-hidden', 'true')
          ghost.inert = true
          Object.assign(ghost.style, {
            position: 'fixed', left: `${d.origin.left}px`, top: `${d.origin.top}px`,
            width: `${d.origin.width}px`, height: `${d.origin.height}px`, margin: '0',
            boxSizing: 'border-box', pointerEvents: 'none', zIndex: '2147483000',
            transform: 'none', transition: 'none',
          })
          document.body.appendChild(ghost)
          const x = snap.left + (snap.width - d.origin.width) / 2 - d.origin.left
          const y = snap.top + (snap.height - d.origin.height) / 2 - d.origin.top
          track(ghost.animate([
            { transform: `translate3d(${dx}px,${dy}px,0)` },
            { transform: `translate3d(${x}px,${y}px,0)` },
          ], { duration: 190, easing: 'cubic-bezier(.2,.8,.25,1)' }), ghost)
        } else if (!target && d.element.isConnected) {
          track(d.element.animate([
            { transform: transformAt(d, dx, dy) },
            { transform: d.baseTransform || 'none' },
          ], { duration: 220, easing: 'cubic-bezier(.2,.75,.3,1)' }), undefined, d.element)
        }
      }
    }
    restore(d)
    if (!notify) return
    if (d.moved) latest.current.onPreview?.(null, null)
    if (target) latest.current.onDrop(d.id, target)
    else if (d.moved || !drop) latest.current.onCancel?.(d.id)
  }, [track])

  const cancelDrag = useCallback(() => finish(false), [finish])

  useEffect(() => {
    const cancel = () => finish(false)
    const secondPointer = (e: PointerEvent) => {
      if (active.current && e.pointerId !== active.current.pointer) cancel()
    }
    const visibility = () => { if (document.visibilityState !== 'visible') cancel() }
    window.addEventListener('pointerdown', secondPointer, true)
    window.addEventListener('resize', cancel)
    window.addEventListener('orientationchange', cancel)
    window.addEventListener('scroll', cancel, true)
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', visibility)
    const running = animations.current
    return () => {
      window.removeEventListener('pointerdown', secondPointer, true)
      window.removeEventListener('resize', cancel)
      window.removeEventListener('orientationchange', cancel)
      window.removeEventListener('scroll', cancel, true)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', visibility)
      finish(false, false)
      for (const entry of running) { entry.animation.cancel(); entry.node?.remove() }
      running.clear()
    }
  }, [finish])

  useEffect(() => { if (options.disabled) finish(false) }, [options.disabled, finish])

  const bindPiece = useCallback((id: string) => {
    const down = (e: ReactPointerEvent<HTMLElement>) => {
      if (latest.current.disabled || active.current || !e.isPrimary || e.button !== 0) return
      const el = e.currentTarget
      // A new gesture may start while an invalid drop is returning.
      for (const entry of animations.current) if (entry.source === el) {
        entry.animation.cancel()
        animations.current.delete(entry)
      }
      const rect = el.getBoundingClientRect()
      const base = getComputedStyle(el).transform
      suppressed.current = null
      active.current = {
        id, pointer: e.pointerId, element: el, origin: rect,
        start: { x: e.clientX, y: e.clientY }, point: { x: e.clientX, y: e.clientY },
        grab: { x: e.clientX - rect.left, y: e.clientY - rect.top },
        styles: snapshot(el), baseTransform: base === 'none' ? '' : base,
        moved: false, target: null, frame: null,
      }
      try { el.setPointerCapture(e.pointerId) } catch { finish(false) }
    }
    const move = (e: ReactPointerEvent<HTMLElement>) => {
      const d = active.current
      if (!d || d.pointer !== e.pointerId) return
      d.point = { x: e.clientX, y: e.clientY }
      if (d.frame === null) d.frame = requestAnimationFrame(() => { if (active.current === d) renderMove(d) })
    }
    const up = (e: ReactPointerEvent<HTMLElement>) => {
      const d = active.current
      if (!d || d.pointer !== e.pointerId) return
      if (d.frame !== null) cancelAnimationFrame(d.frame)
      d.point = { x: e.clientX, y: e.clientY }
      renderMove(d)
      finish(true)
    }
    const cancel = (e: ReactPointerEvent<HTMLElement>) => {
      if (active.current?.pointer === e.pointerId) finish(false)
    }
    const clickCapture = (e: ReactMouseEvent<HTMLElement>) => {
      const s = suppressed.current
      if (e.detail && s?.id === id && Date.now() < s.until) {
        e.preventDefault(); e.stopPropagation(); suppressed.current = null
      }
    }
    return {
      onPointerDown: down, onPointerMove: move, onPointerUp: up,
      onPointerCancel: cancel, onLostPointerCapture: cancel, onClickCapture: clickCapture,
      draggable: false as const, style: { touchAction: 'none', userSelect: 'none' } as CSSProperties,
    }
  }, [finish, renderMove])

  return { bindPiece, cancelDrag }
}
