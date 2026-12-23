import type { ColorStop } from './chart-direction'

export function DirectionGradient({ id, stops, opacity = 1 }: { id: string; stops: ColorStop[]; opacity?: number }) {
  const colors = { up: 'var(--gain)', down: 'var(--loss)', flat: 'var(--chart-neutral)' }
  return <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
    {stops.map((s, i) => <stop key={i} offset={s.offset} stopColor={colors[s.direction]} stopOpacity={opacity} />)}
  </linearGradient>
}
export function DirectionLegend({ valueMode = false }: { valueMode?: boolean }) {
  return <div className="direction-legend"><span><i className="direction-up" />{valueMode ? '数值上升' : '增长'}</span>
    <span><i className="direction-down" />下降</span><span><i className="direction-flat" />持平</span></div>
}
