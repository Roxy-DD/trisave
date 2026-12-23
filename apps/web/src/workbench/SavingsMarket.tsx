import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useWorkspace } from './context'
import { Card, CardHeader, Empty } from './ui'
import { money, type Observation } from './types'
import { monthlySavings, periods, savingsSeries, type Period } from './savings-series'
import { directionStops } from './chart-direction'
import { DirectionGradient, DirectionLegend } from './DirectionGradient'
import { changeTone as tone, FinancialChange, signedMoney } from './FinancialChange'
import { ChartZoomControls, ChartZoomHint, ChartZoomSurface } from './chart-zoom'
import { useChartZoom } from './chart-zoom-core'

function pct(n: number | null | undefined) {
  if (n == null) return '—'
  if (n !== 0 && Math.abs(n) < 0.005) return (n > 0 ? '+' : '−') + '<0.01%'
  return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2) + '%'
}
export function Change({ value }: { value: number | null | undefined }) {
  const Icon = value == null || value === 0 ? ArrowRight : value > 0 ? ArrowUpRight : ArrowDownRight
  return <span className={'change-value ' + tone(value)}><Icon size={15} />{pct(value)}</span>
}
export function SavingsMarketSummary() {
  const { report } = useWorkspace()
  const [period, setPeriod] = useState<Period>('all')
  const last = report.observations.at(-1)
  const series = savingsSeries(report.observations, period)
  return <Card className="savings-market-summary savings-feature">
    <div className="card-header"><div><h1>{report.accountProfiles.c3.name} · 储蓄表现</h1>
      <p>按卡3余额计算各区间变化</p></div>
      <Link className="card-link" to="/savings">长期分析 <ChevronRight size={15} /></Link></div>
    <div className="savings-market-head"><div className="feature-growth"><span>{periods.find(p => p[0] === period)?.[1]} · 净增长</span>
      <strong><FinancialChange value={series?.amount} /></strong>
      <Change value={series?.growth} /></div>
      <div><span>最新储蓄余额</span><strong>{last ? '¥' + money(last.c3) : '—'}</strong>
      <small>{last ? '记录于 ' + last.date : '等待余额记录'}</small></div></div>
    <div className="feature-plot"><SavingsPlot series={series} mode="growth" /></div>
    <div className="feature-periods" aria-label="储蓄表现时间区间">{periods.map(([key, label]) =>
      <button key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>)}</div>
    <p className="card-footnote">余额变化包含转入和转出。历史不足的区间显示为 —。</p>
  </Card>
}
function SeriesTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: { date: string; balance: number; change: number; growth: number | null; drawdown: number } }[] }) {
  const p = payload?.[0]?.payload
  if (!active || !p) return null
  return <div className="trend-tooltip"><b>{p.date}</b><p>余额 <strong>¥{money(p.balance)}</strong></p>
    {p.growth == null ? <p>区间净变化 <FinancialChange value={p.change} /></p>
      : <p>区间增长 <strong className={tone(p.growth)}>{pct(p.growth)}</strong></p>}
    <p>距区间高点 <strong>{pct(p.drawdown)}</strong></p></div>
}
export function SavingsPlot({ series, mode }: { series: ReturnType<typeof savingsSeries>; mode: 'growth' | 'drawdown' | 'balance' }) {
  const gradient = 'savings-direction-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const fullData = series?.points.map(p => ({ ...p, balanceY: p.balance / 100 })) ?? []
  const plot = useChartZoom({ data: fullData, resetKey: `savings:${series?.start || ''}:${series?.end || ''}:${series?.points.length || 0}`,
    labelFor: p => p.date, axisLeft: 64, axisRight: 16 })
  if (!series || series.points.length < 2)
    return <Empty title="暂无足够数据" description="所选区间需要至少两条余额记录。" />
  const metric = mode === 'growth' && series.growth == null ? 'change' : mode
  const data = plot.visible
  const stops = directionStops(data.map(p => ({ x: p.time, value: p[metric] })))
  const flat = stops.every(s => s.direction === 'flat')
  return <><ChartZoomSurface zoom={plot} className="market-chart directional-plot">
    {metric === 'change' && <span className="plot-unit">起点余额为零，显示净变化（元）</span>}
    {plot.zoomable && <ChartZoomControls zoom={plot} overlay groupLabel="储蓄走势缩放" />}
    <ResponsiveContainer width="100%" height="100%">
    <AreaChart data={data} margin={{ top: 40, right: 16, bottom: 6, left: 4 }}>
      <defs><DirectionGradient id={gradient} stops={stops} /></defs>
      <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
      <XAxis dataKey="time" type="number" scale="time" domain={['dataMin', 'dataMax']} tickLine={false} axisLine={false}
        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} minTickGap={44}
        tickFormatter={v => new Date(v).toISOString().slice(0, 10)} />
      <YAxis tickLine={false} axisLine={false} width={60} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
        tickFormatter={v => metric === 'balance' || metric === 'change' ? '¥' + Number(v / (metric === 'change' ? 100 : 1)).toLocaleString('zh-CN', { maximumFractionDigits: 0 }) : v + '%'} />
      <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeDasharray="3 3" />
      <Tooltip content={<SeriesTooltip />} />
      <Area type="linear" dataKey={metric === 'balance' ? 'balanceY' : metric} baseValue={0} stroke={flat ? 'var(--chart-neutral)' : 'url(#' + gradient + ')'} strokeWidth={2.5}
        fill={'url(#' + gradient + ')'} fillOpacity={0.14} isAnimationActive={false} />
    </AreaChart>
  </ResponsiveContainer></ChartZoomSurface><DirectionLegend /></>
}
function MonthlyAccumulation({ rows }: { rows: Observation[] }) {
  const months = monthlySavings(rows)
  const chart = months.map(m => ({ ...m, value: m.amount / 100 }))
  const plot = useChartZoom({ data: chart, resetKey: `monthly:${months.length}:${months[0]?.month || ''}:${months.at(-1)?.month || ''}`,
    labelFor: m => m.month, axisLeft: 66, axisRight: 16 })
  return <Card><CardHeader title="月度积累" description="按月比较储蓄余额净变化，帮助观察积累是否稳定。"
    action={months.length > 1 ? <ChartZoomControls zoom={plot} groupLabel="月度积累缩放" /> : undefined} />
    {months.length ? <><ChartZoomSurface zoom={plot} className="chart-frame"><ResponsiveContainer width="100%" height="100%">
      <BarChart data={plot.visible} margin={{ top: 12, right: 16, left: 4, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="month" tickLine={false} axisLine={false} minTickGap={28} />
        <YAxis width={62} tickLine={false} axisLine={false} />
        <ReferenceLine y={0} stroke="var(--muted-foreground)" />
        <Tooltip formatter={v => '¥' + Number(v).toLocaleString('zh-CN')} />
        <Bar dataKey="value" name="余额净变化" radius={[3, 3, 0, 0]} isAnimationActive={false}>
          {plot.visible.map(m => <Cell key={m.month} fill={m.value > 0 ? 'var(--gain)' : m.value < 0 ? 'var(--loss)' : 'var(--chart-neutral)'} />)}
        </Bar>
      </BarChart></ResponsiveContainer></ChartZoomSurface><ChartZoomHint zoom={plot} />
      <div className="table-scroll"><table className="ui-table"><thead><tr><th>月份</th><th>记录范围</th><th>净变化</th><th>记录状态</th></tr></thead>
        <tbody>{[...months].reverse().map(m => <tr key={m.month}><td>{m.month}</td><td>{m.start} 至 {m.end}</td>
          <td><FinancialChange value={m.amount} /></td><td>{m.complete ? '完整边界' : '部分记录'}</td></tr>)}</tbody></table></div>
      <p className="card-footnote">净变化包含转入和转出。缺少月初或月末余额时，按可用记录计算并标记为部分记录。</p></>
      : <Empty title="暂无余额记录" description="记录余额后显示月度积累。" />}
  </Card>
}
function PeriodHistory({ rows }: { rows: Observation[] }) {
  return <Card><CardHeader title="历史业绩" description="各时间区间的余额变化，以最新记录为终点" />
    <div className="table-scroll"><table className="ui-table"><thead><tr><th>时间区间</th><th>基准日期</th><th>涨跌幅</th><th>净变化</th><th>最大回撤</th></tr></thead>
      <tbody>{periods.map(([key, label]) => {
        const s = savingsSeries(rows, key)
        return <tr key={key}><td>{label}</td><td>{s?.start || '—'}</td><td><Change value={s?.growth} /></td>
          <td><FinancialChange value={s?.amount} /></td>
          <td><Change value={s?.maxDrawdown} /></td></tr>
      })}</tbody></table></div>
  </Card>
}
export function SavingsMarketPage() {
  const { report } = useWorkspace()
  const comparisons = report.savingsPerformance
  const [params, setParams] = useSearchParams()
  const requested = params.get('period')
  const period: Period = periods.find(p => p[0] === requested)?.[0] || 'all'
  const [mode, setMode] = useState<'growth' | 'drawdown'>('growth')
  const series = savingsSeries(report.observations, period)
  const all = savingsSeries(report.observations, 'all')
  const select = (p: Period) => setParams({ period: p }, { replace: true })
  return <div className="page-stack">
    <div className="page-heading"><div><h1>长期储蓄分析</h1>
      <p>分析 {report.accountProfiles.c3.name} 的积累速度、月度变化和余额回落。</p></div><Link className="card-link" to="/accounts/c3">查看储蓄卡账户 <ChevronRight size={15} /></Link></div>
    <Card className="savings-market-summary"><div className="savings-market-head"><div><span>自记录以来净积累</span>
      <strong><FinancialChange value={all?.amount} /></strong><small>{all ? all.start + ' 至 ' + all.end : '等待记录'}</small></div>
      <div><span>累计余额变化率</span><Change value={all?.growth} /><small>余额变化包含存入和转账</small></div></div>
      <div className="period-tiles">{periods.map(([key, label]) => <button key={key} aria-pressed={period === key} onClick={() => select(key)}>
        <span>{label}</span><Change value={savingsSeries(report.observations, key)?.growth} /></button>)}</div></Card>
    <Card><CardHeader title="积累与回撤" description={series ? series.start + ' 至 ' + series.end : '所选区间历史不足'} />
      <div className="series-controls"><div className="ui-tabs">
        <button aria-pressed={mode === 'growth'} onClick={() => setMode('growth')}>余额增长</button>
        <button aria-pressed={mode === 'drawdown'} onClick={() => setMode('drawdown')}>回撤走势</button></div></div>
      <div className="plot-slot"><SavingsPlot series={series} mode={mode} /></div>
      <div className="drawdown-stats"><div><span>区间最大回撤</span><strong className={tone(series?.maxDrawdown)}>{pct(series?.maxDrawdown)}</strong></div>
        <div><span>高点至低点</span><strong>{series && series.maxDrawdown < 0 ? series.peakDate + ' → ' + series.troughDate : '—'}</strong></div>
        <div><span>回撤修复</span><strong>{!series || ! (series.maxDrawdown < 0) ? '无需修复' : series.recovered ? series.recoveryDays + ' 天' : '尚未修复'}</strong></div></div>
      <p className="card-footnote">回撤为余额相对此前高点的下降幅度。修复天数从低点计至首次恢复高点，转账也会影响结果。</p>
      <details className="insight-explanation"><summary>如何理解回撤</summary>
        <p>回撤衡量余额从此前高点下降的幅度。幅度越大，说明余额相对高点下降越明显。修复时间反映余额恢复到原高点需要多久。</p>
        <p>如果回落来自生活开支，可以回看消费节奏和下月可用资金，评估是否需要调整非必要支出。转账也会造成回撤，单凭余额无法判断消费强度。</p>
      </details>
    </Card>
    <Card><CardHeader title="余额比较" description="按可用记录对比，基准日期随指标显示" />
      <div className="drawdown-stats">{[
        { label: '较上月最后记录', value: comparisons.month },
        { label: '去年同期', value: comparisons.year },
        { label: '近7天日均变化', value: comparisons.recent },
      ].map(({ label, value }, i) => <div key={label}><span>{label}</span>
        {i === 2 && value ? <strong className={tone(value.amount)}>{signedMoney(Math.round(value.amount / value.days))} / 天</strong>
          : <Change value={value?.percent == null ? null : value.percent * 100} />}
        <small>{value ? value.start + ' 至 ' + value.end : '缺少基准记录'}</small></div>)}</div>
    </Card>
    <MonthlyAccumulation rows={report.observations} />
    <PeriodHistory rows={report.observations} />
  </div>
}
