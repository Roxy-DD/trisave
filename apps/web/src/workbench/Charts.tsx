import { useId, useMemo, useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, BarChart, Bar, LineChart, Line } from 'recharts'
import { money, type Balances, type Observation, type Report, type Widget } from './types'
import { Card, CardHeader, Empty, Tabs } from './ui'
import { useWorkspace } from './context'
import { directionStops } from './chart-direction'
import { DirectionGradient, DirectionLegend } from './DirectionGradient'
import { FinancialChange } from './FinancialChange'
import { accountKeys, shareTenths } from './account-series'
import { ChartZoomControls, ChartZoomHint, ChartZoomSurface } from './chart-zoom'
import { useChartZoom } from './chart-zoom-core'

const colors = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)']
const labels = { c1: '日常卡', c2: '备用卡', c3: '储蓄卡', total: '三卡合计' }
type Series = keyof typeof labels
const tooltipStyle = { background: 'var(--popover)', color: 'var(--foreground)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }
export function BalanceChart({ observations }: { observations: Observation[] }) {
  const gradient = 'balance-direction-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [series, setSeries] = useState<Series>('total')
  const data = useMemo(() => observations.map(o => ({ ...o, label: o.date.slice(5), value: o[series] / 100 })), [observations, series])
  const zoom = useChartZoom({ data, resetKey: `balance:${observations.length}:${observations[0]?.date || ''}:${observations.at(-1)?.date || ''}`, labelFor: p => p.date, axisLeft: 58, axisRight: 12 })
  const stops = directionStops(zoom.visible.map((p, x) => ({ x, value: p.value })))
  const flat = stops.every(s => s.direction === 'flat')
  return <Card className="chart-card"><CardHeader title="三卡余额走势" description="切换账户查看每日余额，金额单位为元"
    action={data.length > 1 ? <ChartZoomControls zoom={zoom} groupLabel="三卡余额走势缩放" /> : undefined} />
    <Tabs value={series} onChange={setSeries} options={(Object.keys(labels) as Series[]).map(k => ({ value: k, label: labels[k] }))} />
    {data.length > 1 ? <><ChartZoomSurface zoom={zoom} className="chart-frame"><ResponsiveContainer width="100%" height="100%">
      <AreaChart data={zoom.visible} margin={{ left: 0, right: 12, top: 16, bottom: 4 }}>
        <defs><DirectionGradient id={gradient} stops={stops} /></defs>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} minTickGap={32} />
        <YAxis tickLine={false} axisLine={false} width={58} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} tickFormatter={v => v >= 10000 ? (v / 10000).toFixed(1) + '万' : String(v)} />
        <Tooltip contentStyle={tooltipStyle} formatter={v => ['¥' + Number(v).toLocaleString('zh-CN', { maximumFractionDigits: 2 }), labels[series]]} />
        <Area type="linear" dataKey="value" baseValue={0} stroke={flat ? 'var(--chart-neutral)' : 'url(#' + gradient + ')'} strokeWidth={2.5}
          fill={'url(#' + gradient + ')'} fillOpacity={0.14} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer></ChartZoomSurface><ChartZoomHint zoom={zoom} /></> : <Empty title="等待余额记录" description="记录至少两天余额后，走势将在这里出现。" />}
    {data.length > 1 && <DirectionLegend />}
  </Card>
}
export function AllocationChart({ plan }: { plan: Balances | null }) {
  const { report } = useWorkspace()
  const shares = plan ? shareTenths(plan) : [0, 0, 0]
  return <div className="allocation-breakdown">
    {plan && <div className="allocation-stack" aria-label="三卡分配比例">{accountKeys.map((k, i) =>
      <i key={k} style={{ width: shares[i] / 10 + '%', background: 'var(--card-' + (i + 1) + ')' }} />)}</div>}
    <div className="allocation-rows">{accountKeys.map((k, i) => <div key={k}>
      <span><i style={{ background: 'var(--card-' + (i + 1) + ')' }} /><b>{report.accountProfiles[k].name}</b>
        <small>{report.cardTypes[k]} 类</small></span>
      <strong>{plan ? '¥' + money(plan[k], plan[k] % 100 === 0 ? 0 : 2) : '—'}</strong>
      <em>{plan ? (shares[i] / 10).toFixed(1) + '%' : '—'}</em>
    </div>)}</div>
  </div>
}
export function PluginWidget({ widget, report }: { widget: Widget; report: Report }) {
  const rows: Record<string, unknown>[] = widget.source === 'observations' ? report.observations as unknown as Record<string, unknown>[]
    : widget.source === 'cycles' ? report.cycles.map(c => ({ start: c.start, income: c.income, ...c.plan, net: c.actual?.net }))
      : report.scores as unknown as Record<string, unknown>[]
  const label = (k: string) => ({ date: '日期', start: '周期', c1: '卡1', c2: '卡2', c3: '卡3', total: '合计', netChange: '净变化',
    income: '资金', net: '净增', actual: '实际', center: '预测', hit80: '80% 命中', hit95: '95% 命中' }[k] || k)
  const isLabel = (k: string) => k === 'date' || k === 'start'
  const fmt = (k: string, v: unknown) => v == null ? '—' : isLabel(k) ? String(v) : typeof v === 'boolean' ? (v ? '是' : '否') : '¥' + money(Number(v))
  const renderValue = (k: string, v: unknown) => k === 'netChange' || k === 'net'
    ? <FinancialChange value={v == null ? null : Number(v)} /> : fmt(k, v)
  const data = rows.slice(-40).map(r => Object.fromEntries(widget.fields.map(k => [k, r[k] == null ? null : isLabel(k) ? r[k] : Number(r[k]) / 100])))
  const numeric = widget.fields.filter(k => !isLabel(k) && !k.startsWith('hit'))
  const plotType = widget.type === 'line' || widget.type === 'bar'
  const xKey = widget.fields.find(isLabel)
  const plot = useChartZoom({ data: plotType ? data : [], resetKey: `widget:${widget.id}:${widget.type}:${widget.source}:${widget.fields.join(',')}:${String(rows[0]?.[xKey || ''] ?? '')}:${String(rows.at(-1)?.[xKey || ''] ?? '')}`,
    labelFor: row => String(row[xKey || ''] ?? ''), axisLeft: 60, axisRight: 20 })
  const chartShown = rows.length > 0 && plotType && numeric.length > 0
  return <Card><CardHeader title={widget.title} description={'扩展视图 · ' + widget.source}
    action={chartShown ? <ChartZoomControls zoom={plot} groupLabel={widget.title + '缩放'} /> : undefined} />
    {!rows.length ? <Empty title="暂无数据" description="有记录后将自动显示。" /> : widget.type === 'metric'
      ? <div className="metric-value">{renderValue(widget.fields[0], rows.at(-1)?.[widget.fields[0]])}</div>
      : widget.type === 'table' || !numeric.length ? <div className="table-scroll"><table className="ui-table"><thead><tr>{widget.fields.map(k => <th key={k}>{label(k)}</th>)}</tr></thead>
        <tbody>{rows.slice(-20).reverse().map((r, i) => <tr key={i}>{widget.fields.map(k => <td key={k}>{renderValue(k, r[k])}</td>)}</tr>)}</tbody></table></div>
        : <><ChartZoomSurface zoom={plot} className="chart-frame small-chart"><ResponsiveContainer width="100%" height="100%">
          {widget.type === 'bar' ? <BarChart data={plot.visible}><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey={xKey} /><YAxis /><Tooltip contentStyle={tooltipStyle} />{numeric.map((k, i) => <Bar key={k} dataKey={k} name={label(k)} fill={colors[i % 3]} />)}</BarChart>
            : <LineChart data={plot.visible}><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey={xKey} /><YAxis /><Tooltip contentStyle={tooltipStyle} />{numeric.map((k, i) => <Line key={k} dataKey={k} name={label(k)} stroke={colors[i % 3]} dot={false} />)}</LineChart>}
        </ResponsiveContainer></ChartZoomSurface><ChartZoomHint zoom={plot} /></>}
  </Card>
}
