import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { useWorkspace } from './context'
import { Card, CardHeader } from './ui'
import { money, type SavingsChange } from './types'

function signed(n: number) { return (n > 0 ? '+' : n < 0 ? '−' : '') + '¥' + money(Math.abs(n), 0) }
function changePercent(n: number | null) {
  if (n != null && n !== 0 && Math.abs(n) < 0.0005) return (n > 0 ? '+' : '−') + '<0.1%'
  return n == null ? '—' : (n > 0 ? '+' : n < 0 ? '−' : '') + (Math.abs(n) * 100).toFixed(1) + '%'
}
function ChangeValue({ change, daily = false }: { change: SavingsChange | null; daily?: boolean }) {
  if (!change) return <span className="change-unavailable">—</span>
  const Icon = change.amount > 0 ? ArrowUpRight : change.amount < 0 ? ArrowDownRight : ArrowRight
  return <span className={'change-value ' + (change.amount > 0 ? 'gain' : change.amount < 0 ? 'loss' : 'flat')}>
    <Icon size={16} />{daily ? signed(Math.round(change.amount / change.days)) : changePercent(change.percent)}
  </span>
}
export function SavingsPerformanceCard() {
  const { report } = useWorkspace()
  const s = report.savingsPerformance
  const rows = report.observations.slice(-60)
  const min = Math.min(...rows.map(r => r.c3)), max = Math.max(...rows.map(r => r.c3))
  const path = rows.map((r, i) => {
    const span = rows.length > 1 ? Date.parse(rows[rows.length - 1].date) - Date.parse(rows[0].date) : 0
    const x = span > 0 ? 3 + (Date.parse(r.date) - Date.parse(rows[0].date)) / span * 174 : 3
    const y = 44 - (r.c3 - min) / Math.max(1, max - min) * 39
    return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
  }).join(' ')
  const color = s.cumulative && s.cumulative.amount < 0 ? 'loss' : s.cumulative && s.cumulative.amount > 0 ? 'gain' : 'flat'
  const metrics = [
    { title: '较上月 · 环比', change: s.month, detail: s.month ? s.month.start + ' 基准' : '缺少上月记录' },
    { title: '去年同期 · 同比', change: s.year, detail: s.year ? s.year.start + ' 基准' : '缺少去年同期记录' },
    { title: '近 7 天 · 日均', change: s.recent, detail: s.recent ? s.recent.days + ' 天 · ' + changePercent(s.recent.percent) : '缺少近期基准', daily: true },
    { title: '累计净增长', change: s.cumulative, detail: s.cumulative ? '自 ' + s.cumulative.start : '等待更多记录', total: true },
  ]
  return <Card className="savings-performance">
    <CardHeader title="储蓄表现" description="卡3余额变化 · 绿色上涨，红色下降" />
    <div className="savings-hero"><div><span>最新储蓄余额</span><strong>{s.latest ? '¥' + money(s.latest.balance) : '—'}</strong>
      {s.previous && <small>较上次记录 <ChangeValue change={s.previous} /></small>}</div>
      {rows.length > 1 && <svg className={'savings-spark ' + color} viewBox="0 0 180 50" role="img" aria-label="最近余额走势">
        <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>}
    </div>
    <div className="savings-metrics">{metrics.map(m => <div key={m.title}>
      <span>{m.title}</span>
      {m.total && m.change ? <strong className={'change-value ' + (m.change.amount > 0 ? 'gain' : m.change.amount < 0 ? 'loss' : 'flat')}>
        {m.change.amount > 0 ? <ArrowUpRight size={16} /> : m.change.amount < 0 ? <ArrowDownRight size={16} /> : <ArrowRight size={16} />}
        {signed(m.change.amount)}</strong> : <ChangeValue change={m.change} daily={m.daily} />}
      <small>{m.detail}{m.total && m.change ? ' · ' + changePercent(m.change.percent) : ''}</small>
    </div>)}</div>
    <p className="card-footnote">以最新余额为基准。余额变化包含转入和转出，累计净增不代表投资收益率。</p>
  </Card>
}
