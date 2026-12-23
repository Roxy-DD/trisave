import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useWorkspace } from './context'
import { Card, CardHeader, Empty } from './ui'
import { dayBefore, money } from './types'
import { accountKeys, accountObservations, cycleAccountFlows, type AccountKey } from './account-series'
import { AccountFlows } from './AccountMetrics'
import { Change, SavingsPlot } from './SavingsMarket'
import { periods, savingsSeries, type Period } from './savings-series'

export function AccountDetail() {
  const { account } = useParams()
  const { report } = useWorkspace()
  const key = accountKeys.find(k => k === account) as AccountKey | undefined
  const [period, setPeriod] = useState<Period>('all')
  const [mode, setMode] = useState<'balance' | 'growth' | 'drawdown'>('balance')
  const [page, setPage] = useState(0)
  if (!key) return <Empty title="账户不存在" description="请选择三张卡中的一张。"><Link className="card-link" to="/"><ArrowLeft size={15} />返回总览</Link></Empty>
  const rows = accountObservations(report.observations, key)
  const series = savingsSeries(rows, period)
  const last = rows.at(-1)
  const flows = cycleAccountFlows(report.observations, key, report.currentBounds.start, report.currentBounds.end, report.forecastBrief.asOf)
  const history = [...report.observations].reverse()
  const currentPage = Math.min(page, Math.max(0, Math.ceil(history.length / 15) - 1))
  return <div className="page-stack account-detail">
    <div className="page-heading"><div><h1>{report.accountProfiles[key].name} · 账户详情</h1>
      <p>{report.accountProfiles[key].bank || '独立账户'} · {report.cardTypes[key]} 类卡{report.accountProfiles[key].last4 ? ' · 尾号 ' + report.accountProfiles[key].last4 : ''}</p></div>
      <Link className="card-link" to="/"><ArrowLeft size={15} />返回总览</Link></div>
    <Card><div className="account-detail-head"><div><span>最新余额</span><strong>{last ? '¥' + money(last[key]) : '—'}</strong>
      <small>{last?.date || '等待记录'}</small></div><AccountFlows inflow={flows?.inflow ?? null} outflow={flows?.outflow ?? null} /></div>
      <p className="card-footnote">本月统计范围 {report.currentBounds.start} 至 {dayBefore(report.currentBounds.end)}。按相邻日余额变化累计，可能包含转账，缺记日期不计。</p></Card>
    <Card><CardHeader title="账户走势" description="切换时间区间查看余额变化" />
      <div className="account-detail-head"><div><span>{periods.find(p => p[0] === period)?.[1]} · 净变化</span>
        <strong className={series == null ? 'flat' : series.amount > 0 ? 'gain' : series.amount < 0 ? 'loss' : 'flat'}>
          {series ? (series.amount > 0 ? '+' : series.amount < 0 ? '−' : '') + '¥' + money(Math.abs(series.amount)) : '—'}</strong>
        <Change value={series?.growth} /></div>
        <div className="ui-tabs"><button aria-pressed={mode === 'balance'} onClick={() => setMode('balance')}>余额金额</button>
          <button aria-pressed={mode === 'growth'} onClick={() => setMode('growth')}>余额增长</button>
          <button aria-pressed={mode === 'drawdown'} onClick={() => setMode('drawdown')}>回撤走势</button></div></div>
      <div className="plot-slot"><SavingsPlot series={series} mode={mode} /></div>
      <div className="feature-periods" aria-label="账户表现时间区间">{periods.map(([k, label]) =>
        <button key={k} aria-pressed={k === period} onClick={() => setPeriod(k)}>{label}</button>)}</div>
      <p className="card-footnote">余额变化包含存入、支出和转账。历史不足时显示 —。</p>
    </Card>
    {key === 'c3' && <Link className="card-link" to="/savings">查看长期积累与回撤分析 <ChevronRight size={15} /></Link>}
    <Card><CardHeader title="余额记录" description="变化以相邻记录为基准，缺记期间可能跨多天" />
      {history.length ? <><div className="table-scroll"><table className="ui-table"><thead><tr><th>日期</th><th>余额</th><th>较上次变化</th></tr></thead>
        <tbody>{history.slice(currentPage * 15, currentPage * 15 + 15).map((r, i) => {
          const prev = history[currentPage * 15 + i + 1]
          const delta = prev ? r[key] - prev[key] : null
          return <tr key={r.date}><td>{r.date}</td><td>¥{money(r[key])}</td>
            <td className={delta == null ? 'flat' : delta > 0 ? 'gain' : delta < 0 ? 'loss' : 'flat'}>
              {delta == null ? '—' : (delta > 0 ? '+' : delta < 0 ? '−' : '') + '¥' + money(Math.abs(delta))}</td></tr>
        })}</tbody></table></div>
        <div className="table-pagination"><button disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>上一页</button>
          <span>{currentPage + 1} / {Math.ceil(history.length / 15)}</span>
          <button disabled={(currentPage + 1) * 15 >= history.length} onClick={() => setPage(currentPage + 1)}>下一页</button></div></>
        : <Empty title="暂无记录" description="记录余额后显示历史。" />}</Card>
  </div>
}
