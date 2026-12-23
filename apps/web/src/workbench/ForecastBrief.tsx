import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, CalendarDays, CircleHelp, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardHeader } from './ui'
import { dayBefore, money, type Estimate, type ForecastBrief as Brief } from './types'
import { ChartZoomControls, ChartZoomHint, ChartZoomSurface } from './chart-zoom'
import { useChartZoom } from './chart-zoom-core'

const amount = (n: number) => '¥' + money(n, 0)
function range(e: Estimate | null) {
  if (!e) return '等待更多记录'
  if (e.quality === 'known') return '已登记的下期资金'
  return e.low == null || e.high == null ? '样本不足，暂不显示区间' : amount(e.low) + ' – ' + amount(e.high)
}
function dateLabel(date: string) { return date.slice(5).replace('-', '月') + '日' }
export function ForecastSummary({ brief }: { brief: Brief }) {
  const tomorrow = brief.days.find(d => d.date > brief.asOf)?.date
  const after = brief.days.filter(d => d.date > brief.asOf)[1]?.date
  const items = [
    { title: '明天开销', period: tomorrow ? dateLabel(tomorrow) : '明天', estimate: brief.tomorrow, icon: ArrowDownRight },
    { title: '后天开销', period: after ? dateLabel(after) : '后天', estimate: brief.dayAfter, icon: ArrowDownRight },
    { title: '下月开销', period: dateLabel(brief.nextMonth.start) + ' – ' + dateLabel(dayBefore(brief.nextMonth.end)), estimate: brief.nextMonth.spending, icon: CalendarDays },
    { title: '下月资金收入', period: '月度规划资金', estimate: brief.nextMonth.income, icon: ArrowUpRight },
  ]
  return <section className="forecast-summary-panel" aria-label="资金预测摘要">
    <div className="forecast-summary-items">{items.map(({ title, period, estimate, icon: Icon }, i) =>
    <div className={'forecast-summary-item ' + (i === 3 ? 'forecast-tile-income' : 'forecast-tile-expense')} key={title}>
      <div className="forecast-tile-top"><span>{title}</span><Icon size={18} /></div>
      <div className="forecast-tile-value">{estimate ? amount(estimate.center) : '—'}</div>
      <div className="forecast-tile-period">{period}</div>
    </div>)}</div>
    <div className="forecast-summary-ranges"><div className="range-heading">参考范围</div>
      <div className="forecast-range-values">{items.map(({ title, estimate }) => <div key={title}>
        <span className="range-mobile-label">{title}</span>{range(estimate)}</div>)}</div></div>
  </section>
}
const tipStyle = { background: 'var(--popover)', color: 'var(--foreground)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }
export function ForecastTrend({ brief }: { brief: Brief }) {
  const [horizon, setHorizon] = useState(7)
  const rows = brief.days.filter(d => d.date <= brief.days.filter(x => x.date > brief.asOf)[horizon - 1].date)
  const firstForecast = rows.findIndex(d => d.forecast != null)
  const data = rows.map((d, i) => ({ date: d.date, label: d.date.slice(5), actual: d.actual == null ? null : d.actual / 100,
    observed: d.todayObserved == null ? null : d.todayObserved / 100,
    predicted: d.forecast ? d.forecast.center / 100 : null,
    forecastLine: d.forecast ? d.forecast.center / 100 : i === firstForecast - 1 && d.actual != null ? d.actual / 100 : null,
    band: d.forecast && d.forecast.low != null && d.forecast.high != null ? [d.forecast.low / 100, d.forecast.high / 100] : null }))
  const zoom = useChartZoom({ data, resetKey: `daily-outflow:${brief.asOf}:${brief.sampleDays}:${horizon}:${rows.length}:${rows.at(-1)?.date || ''}`,
    labelFor: d => d.date, axisLeft: 55, axisRight: 14 })
  return <Card className="forecast-trend"><CardHeader title="每日开销走势" description="过去的净流出与未来开销参考"
    action={<div className="card-header-actions"><div className="ui-tabs" aria-label="预测天数">{[7, 14].map(n => <button key={n} aria-pressed={n === horizon} onClick={() => setHorizon(n)}>未来 {n} 天</button>)}</div>
      {data.length > 1 && <ChartZoomControls zoom={zoom} groupLabel="每日开销走势缩放" />}</div>} />
    <div className="forecast-legend"><span><i className="actual-key" />历史净流出</span><span><i className="predicted-key" />预测中心</span><span><i className="band-key" />参考范围</span>
      {data.some(d => d.observed != null) && <span><i className="today-observed-key" />今日已记录</span>}</div>
    {brief.tomorrow ? <><ChartZoomSurface zoom={zoom} className="chart-frame forecast-chart"><ResponsiveContainer width="100%" height="100%">
      <AreaChart data={zoom.visible} margin={{ top: 12, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={22} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
        <YAxis width={55} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
        <Tooltip contentStyle={tipStyle} labelFormatter={(_, payload) => payload?.[0]?.payload?.date || ''} />
        <Area dataKey="band" name="参考范围" stroke="none" fill="var(--chart-2)" fillOpacity={0.16} isAnimationActive={false} />
        <Area dataKey="actual" name="历史净流出" stroke="var(--muted-foreground)" fill="none" strokeWidth={2} connectNulls={false} isAnimationActive={false} />
        <Line dataKey="forecastLine" name="预测中心" stroke="var(--chart-2)" strokeWidth={2.5} strokeDasharray="5 4" dot={false} connectNulls={false} isAnimationActive={false} />
        {data.some(d => d.observed != null) && <Line dataKey="observed" name="今日已记录" stroke="none"
          dot={{ r: 4, fill: 'var(--foreground)', stroke: 'var(--card)', strokeWidth: 1.5 }} isAnimationActive={false} />}
      </AreaChart>
    </ResponsiveContainer></ChartZoomSurface><ChartZoomHint zoom={zoom} /></> : <div className="forecast-empty">至少记录 4 个连续日期的余额后，才能生成每日预测。</div>}
    {brief.tomorrow && <p className="card-footnote">今天尚未结束：预测线从今天开始衔接，今日预测为全天估计；黑点仅为当前已记录余额快照，不是全天最终开销。</p>}
  </Card>
}
export function ForecastNote({ brief }: { brief: Brief }) {
  return <div className="forecast-note"><CircleHelp size={17} /><div>
    <b>如何理解预测</b><p>基于 {brief.sampleDays} 天可用余额变化。开销参考使用三卡合计净流出，假设期间没有未记录收入。下月收入参考来自已登记的月度资金。实际收支可能不同。</p>
    <Link className="card-link" to="/settings/help">查看计算口径</Link></div></div>
}
export function ForecastAllocationLink() {
  return <Link className="card-link" to="/plan"><Wallet size={14} />查看三卡分配规划</Link>
}
