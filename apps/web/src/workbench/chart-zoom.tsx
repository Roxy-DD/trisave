import type { ReactNode } from 'react'
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import type { ChartZoom } from './chart-zoom-core'

export function ChartZoomSurface<T>({ zoom, className = '', busy, children }: { zoom: ChartZoom<T>; className?: string; busy?: boolean; children: ReactNode }) {
  const classes = ['chart-zoom-surface', className, zoom.zoomed ? 'is-zoomed' : '', zoom.dragging ? 'is-dragging' : ''].filter(Boolean).join(' ')
  return <div ref={zoom.ref} className={classes} aria-busy={busy || undefined} {...zoom.handlers}>{children}</div>
}
export function ChartZoomControls({ zoom, groupLabel = '图表缩放', overlay = false }: {
  zoom: Pick<ChartZoom<unknown>, 'canZoomOut' | 'canZoomIn' | 'zoomed' | 'zoomOut' | 'zoomIn' | 'reset' | 'zoomable'>; groupLabel?: string; overlay?: boolean
}) {
  return <div className={'chart-zoom' + (overlay ? ' chart-zoom-overlay' : '')} role="group" aria-label={groupLabel} data-chart-control="">
    <button type="button" aria-label="缩小图表" title={zoom.canZoomOut ? '缩小图表（也可在图上向下滚动滚轮）' : '已显示全部数据'} disabled={!zoom.canZoomOut} onClick={zoom.zoomOut}><ZoomOut size={15} /></button>
    <button type="button" aria-label="放大图表" title={zoom.canZoomIn ? '放大图表（也可在图上向上滚动滚轮）' : '已放大到最细'} disabled={!zoom.canZoomIn} onClick={zoom.zoomIn}><ZoomIn size={15} /></button>
    <button type="button" aria-label="复位图表缩放" title={zoom.zoomed ? '复位缩放（也可双击图表）' : '当前已是完整范围'} disabled={!zoom.zoomed} onClick={zoom.reset}><RotateCcw size={13} /><span>复位</span></button>
  </div>
}
export function ChartZoomHint({ zoom, className = '' }: { zoom: Pick<ChartZoom<unknown>, 'hint' | 'total'>; className?: string }) {
  return zoom.hint ? <p className={'chart-zoom-hint' + (className ? ' ' + className : '')}>{zoom.hint}</p> : null
}
