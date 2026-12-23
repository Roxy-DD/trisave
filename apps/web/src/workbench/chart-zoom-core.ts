import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

const ZOOM_STEP = 0.82
type ViewWindow = { key: string; start: number; end: number }
type DragState = { pointerId: number; x: number; start: number; end: number; moved: boolean }
export type ChartZoom<T> = {
  ref: RefObject<HTMLDivElement | null>; visible: T[]; total: number; zoomed: boolean; zoomable: boolean; dragging: boolean
  canZoomIn: boolean; canZoomOut: boolean; hint: string
  zoomIn: () => void; zoomOut: () => void; reset: () => void
  handlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void
    onLostPointerCapture: (event: ReactPointerEvent<HTMLDivElement>) => void
  }
}
function zoomWindow(start: number, end: number, maxIndex: number, minSpan: number, factor: number, ratio: number): [number, number] | null {
  const span = end - start
  if (span <= 0) return null
  const nextSpan = Math.max(minSpan, Math.min(maxIndex, Math.round(span * factor)))
  if (nextSpan === span) return null
  const nextStart = Math.max(0, Math.min(maxIndex - nextSpan, Math.round(start + (span - nextSpan) * ratio)))
  return [nextStart, nextStart + nextSpan]
}
function isControl(target: EventTarget | null) {
  return target instanceof Element && !!target.closest('[data-chart-control],button,a,input,select,textarea')
}
// Shared time-window zoom for every chart. Data stays in memory; the visible
// window is a contiguous slice of points, with wheel zoom, button zoom and drag pan.
export function useChartZoom<T>({ data, resetKey, labelFor, minVisible = 5, axisLeft = 60, axisRight = 16 }: {
  data: readonly T[]; resetKey: string; labelFor?: (item: T) => string; minVisible?: number; axisLeft?: number; axisRight?: number
}): ChartZoom<T> {
  const [view, setView] = useState<ViewWindow | null>(null), [dragging, setDragging] = useState(false)
  const ref = useRef<HTMLDivElement>(null), drag = useRef<DragState | null>(null)
  const lastClick = useRef<{ time: number; x: number; y: number } | null>(null)
  const total = data.length, fullEnd = Math.max(0, total - 1)
  const key = `${resetKey}|${total}`
  const saved = view && view.key === key ? view : null
  const viewStart = saved ? Math.max(0, Math.min(fullEnd, saved.start)) : 0
  const viewEnd = saved ? Math.max(viewStart, Math.min(fullEnd, saved.end)) : fullEnd
  const minSpan = Math.min(Math.max(1, minVisible - 1), fullEnd)
  const zoomable = fullEnd > minSpan
  const zoomed = viewStart > 0 || viewEnd < fullEnd
  const canZoomIn = zoomable && viewEnd - viewStart > minSpan
  const canZoomOut = (viewEnd - viewStart) < fullEnd
  const visible = data.slice(viewStart, viewEnd + 1)
  function zoom(factor: number, ratio: number) {
    const next = zoomWindow(viewStart, viewEnd, fullEnd, minSpan, factor, ratio)
    if (next) setView({ key, start: next[0], end: next[1] })
  }
  function reset() { setView(null) }
  useEffect(() => {
    const element = ref.current
    if (!element || !zoomable) return
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0 || isControl(event.target)) return
      const rect = element.getBoundingClientRect(), usable = Math.max(1, rect.width - axisLeft - axisRight)
      const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left - axisLeft) / usable))
      const next = zoomWindow(viewStart, viewEnd, fullEnd, minSpan, event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP, ratio)
      if (!next) return
      event.preventDefault()
      setView({ key, start: next[0], end: next[1] })
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [zoomable, key, viewStart, viewEnd, fullEnd, minSpan, axisLeft, axisRight])
  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!zoomable || !zoomed || isControl(event.target)) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    drag.current = { pointerId: event.pointerId, x: event.clientX, start: viewStart, end: viewEnd, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }
  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    if (Math.abs(event.clientX - active.x) > 3) active.moved = true
    const rect = event.currentTarget.getBoundingClientRect(), usable = Math.max(1, rect.width - axisLeft - axisRight)
    const span = active.end - active.start
    const delta = Math.round(-(event.clientX - active.x) / usable * span)
    const start = Math.max(0, Math.min(fullEnd - span, active.start + delta))
    if (start !== viewStart) setView({ key, start, end: start + span })
  }
  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    drag.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (active.moved) { lastClick.current = null; return }
    const now = performance.now(), previous = lastClick.current
    if (previous && now - previous.time < 350 && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 8) {
      lastClick.current = null
      reset()
    } else lastClick.current = { time: now, x: event.clientX, y: event.clientY }
  }
  function onLostPointerCapture(event: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId === event.pointerId) { drag.current = null; setDragging(false) }
  }
  const first = visible[0], last = visible.at(-1)
  const label = (item: T | undefined, index: number) => item === undefined ? '' : labelFor ? labelFor(item) : String(index + 1)
  const hint = total < 2 ? '' : zoomed
    ? `当前显示 ${label(first, viewStart)} – ${label(last, viewEnd)}（${visible.length}/${total} 个数据点）· 按住拖动平移 · 双击复位`
    : zoomable ? '滚轮或右上角按钮缩放 · 放大后按住拖动平移 · 双击复位' : '数据点较少，暂不支持进一步缩放'
  return { ref, visible, total, zoomed, zoomable, dragging, canZoomIn, canZoomOut, hint,
    zoomIn: () => zoom(ZOOM_STEP, 0.5), zoomOut: () => zoom(1 / ZOOM_STEP, 0.5), reset,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onLostPointerCapture } }
}
