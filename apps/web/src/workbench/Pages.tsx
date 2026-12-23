import { useState, type FormEvent } from 'react'
import { Download, FileText, Plus, Trash2 } from 'lucide-react'
import { useWorkspace } from './context'
import { AllocationChart, BalanceChart, PluginWidget } from './Charts'
import { ForecastCard } from './Dashboard'
import { FinancialChange } from './FinancialChange'
import { ModelReview } from './ModelReview'
import { MonthPicker, Select } from './Select'
import { Badge, Button, Card, CardHeader, Dialog, Empty, Field, Input } from './ui'
import { dayBefore, localToday, money, percent, type Widget } from './types'

function Heading({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{action && <div className="heading-actions">{action}</div>}</div>
}
export function DailyPage() {
  const { report, openRecord, act } = useWorkspace()
  const [year, setYear] = useState(''), [month, setMonth] = useState(''), [day, setDay] = useState('')
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(20)
  const [remove, setRemove] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const observations = report.observations
  const years = [...new Set(observations.map(r => r.date.slice(0, 4)))].sort().reverse()
  const afterYear = observations.filter(r => !year || r.date.startsWith(year + '-'))
  const months = [...new Set(afterYear.map(r => r.date.slice(5, 7)))].sort().reverse()
  const afterMonth = afterYear.filter(r => !month || r.date.slice(5, 7) === month)
  const days = [...new Set(afterMonth.map(r => r.date.slice(8, 10)))].sort((a, b) => Number(a) - Number(b))
  const rows = [...afterMonth].reverse().filter(r => !day || r.date.slice(8, 10) === day)
  const filtered = Boolean(year || month || day)
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize)), currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * pageSize, visible = rows.slice(start, start + pageSize)
  const yearOptions = [{ value: '', label: '全部年份' }, ...years.map(v => ({ value: v, label: v + '年' }))]
  const monthOptions = [{ value: '', label: '全部月份' }, ...months.map(v => ({ value: v, label: Number(v) + '月' }))]
  const dayOptions = [{ value: '', label: '全部日期' }, ...days.map(v => ({ value: v, label: Number(v) + '日' }))]
  function changeYear(value: string) { setYear(value); setMonth(''); setDay(''); setPage(1) }
  function changeMonth(value: string) { setMonth(value); setDay(''); setPage(1) }
  function changeDay(value: string) { setDay(value); setPage(1) }
  function resetFilters() { setYear(''); setMonth(''); setDay(''); setPage(1) }
  function changePageSize(value: number) { setPageSize(value); setPage(1) }
  async function confirmRemove() {
    if (!remove || removing) return
    setRemoving(true)
    const removed = await act('deleteRecord', { date: remove })
    setRemoving(false)
    if (removed) setRemove(null)
  }
  return <div className="page-stack"><Heading title="每日余额" description="记录三张卡的真实余额，系统自动分析期间净变化。"
    action={<Button onClick={() => openRecord(localToday())}><Plus size={16} />记录余额</Button>} />
    <Card><CardHeader title="余额台账" description={filtered ? `筛选到 ${rows.length} 条 · 全部 ${observations.length} 条` : `共 ${observations.length} 条记录`} />
      <div className="ledger-filters" role="group" aria-label="按年月日筛选余额记录">
        <div className="ledger-filter"><span>年份</span><Select label="按年份筛选" value={year} options={yearOptions} onChange={changeYear} /></div>
        <div className="ledger-filter"><span>月份</span><Select label="按月份筛选" value={month} options={monthOptions} onChange={changeMonth} /></div>
        <div className="ledger-filter"><span>日期</span><Select label="按日期筛选" value={day} options={dayOptions} onChange={changeDay} /></div>
        {filtered && <Button type="button" variant="ghost" size="sm" className="ledger-reset" onClick={resetFilters}>清除筛选</Button>}
      </div>
      <div className="table-scroll"><table className="ui-table"><thead><tr><th>日期</th><th>卡1</th><th>卡2</th><th>卡3</th><th>合计</th><th>期间净变化</th><th>操作</th></tr></thead>
        <tbody>{visible.map(r => <tr key={r.date}><td>{r.date}</td>{[r.c1, r.c2, r.c3, r.total].map((v, i) => <td key={i}>¥{money(v)}</td>)}<td><FinancialChange value={r.netChange} /></td>
          <td><div className="inline-actions"><Button size="sm" variant="ghost" onClick={() => openRecord(r.date)}>编辑</Button>
            <Button size="icon" variant="ghost" aria-label={'删除 ' + r.date} onClick={() => setRemove(r.date)}><Trash2 size={15} /></Button></div></td></tr>)}</tbody>
      </table></div>
      {!rows.length && <Empty title="暂无余额记录" description={filtered ? '当前年月日筛选条件下没有记录，请调整或清除筛选。' : '记录余额后即可查看净变化。'} />}
      {rows.length > 0 && <div className="ledger-footer">
        <span className="ledger-range" role="status">第 {start + 1}–{Math.min(start + pageSize, rows.length)} 条，共 {rows.length} 条</span>
        <div className="ledger-pager">
          <div className="ledger-size"><span>每页</span><div className="ui-tabs ledger-size-tabs" role="group" aria-label="每页显示条数">
            {[10, 20, 50].map(n => <button key={n} type="button" aria-pressed={pageSize === n} onClick={() => changePageSize(n)}>{n}</button>)}
          </div></div>
          <div className="table-pagination ledger-pages">
            <Button type="button" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>上一页</Button>
            <span>第 {currentPage} / {totalPages} 页</span>
            <Button type="button" variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>下一页</Button>
          </div>
        </div>
      </div>}
    </Card>
    <Dialog open={Boolean(remove)} onClose={() => { if (!removing) setRemove(null) }} title="删除记录" description={'确认删除 ' + (remove || '') + ' 的余额记录？'}>
      <div className="dialog-actions"><Button variant="outline" disabled={removing} onClick={() => setRemove(null)}>取消</Button>
        <Button variant="destructive" disabled={removing} onClick={() => { void confirmRemove() }}>{removing ? '删除中…' : '删除'}</Button></div>
    </Dialog>
  </div>
}
export function PlanPage() {
  const { report, openPlan } = useWorkspace()
  return <div className="page-stack"><Heading title="分配规划" description="根据历史净变化自动生成三卡分配建议。"
    action={<Button onClick={() => openPlan(report.current ? report.nextBounds.start : report.currentBounds.start)}><Plus size={16} />生成分配</Button>} />
    {!report.cycles.length && <Card><Empty title="还没有分配计划" description="输入本期总资金，系统将给出三卡建议。" /></Card>}
    {[...report.cycles].reverse().map(c => <Card key={c.start}><CardHeader title={c.start + ' 至 ' + dayBefore(c.end)}
      description={'本期资金 ¥' + money(c.income, c.income % 100 === 0 ? 0 : 2)} action={<Badge>{c.start === report.currentBounds.start ? '当前周期' : c.start > report.currentBounds.start ? '未来周期' : '历史周期'}</Badge>} />
      <div className="plan-detail"><AllocationChart plan={c.plan} /><div className="plan-explanation"><h3>模型依据</h3><p>{c.evidence?.method || '历史导入计划'}</p>
        <p>模型 {c.engine} · {c.engineVersion} · {c.evidence?.cycles ?? 0} 个历史周期</p></div></div>
      <ForecastCard forecast={c.forecast} score={c.score} finished={c.end <= report.currentBounds.start} />
    </Card>)}
  </div>
}
const fields: Record<Widget['source'], string[]> = {
  observations: ['date', 'c1', 'c2', 'c3', 'total', 'netChange'], cycles: ['start', 'income', 'c1', 'c2', 'c3', 'net'],
  scores: ['start', 'actual', 'center', 'hit80', 'hit95'],
}
const fieldNames: Record<string, string> = { date: '日期', start: '周期', c1: '卡1', c2: '卡2', c3: '卡3', total: '合计',
  netChange: '期间净变化', income: '资金', net: '净变化', actual: '实际', center: '预测', hit80: '80%命中', hit95: '95%命中' }
function WidgetForm({ close, widget }: { close: () => void; widget?: Widget | null }) {
  const { act } = useWorkspace()
  const [title, setTitle] = useState(widget?.title || ''), [type, setType] = useState<Widget['type']>(widget?.type || 'table')
  const [source, setSource] = useState<Widget['source']>(widget?.source || 'observations'), [selected, setSelected] = useState(widget?.fields || ['date', 'total'])
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const saved = await act('widget', { id: widget?.id, title, type, source, fields: selected })
    setBusy(false)
    if (saved) close()
  }
  return <form className="form-stack" onSubmit={save}>
    <Field label="视图名称"><Input value={title} onChange={e => setTitle(e.target.value)} required maxLength={80} /></Field>
    <Field label="展示类型"><Select label="展示类型" value={type} onChange={setType} options={[
      { value: 'table', label: '表格' }, { value: 'line', label: '折线图' }, { value: 'bar', label: '柱状图' }, { value: 'metric', label: '指标' }
    ]} /></Field>
    <Field label="数据来源"><Select label="数据来源" value={source} onChange={s => { setSource(s); setSelected(fields[s].slice(0, 2)) }} options={[
      { value: 'observations', label: '每日余额' }, { value: 'cycles', label: '周期计划' }, { value: 'scores', label: '预测回测' }
    ]} /></Field>
    <div className="ui-field"><span>显示字段</span><div className="field-options">{fields[source].map(f => <label key={f}><input type="checkbox" checked={selected.includes(f)}
      onChange={e => setSelected(s => e.target.checked ? [...s, f] : s.filter(x => x !== f))} />{fieldNames[f]}</label>)}</div></div>
    <div className="dialog-actions"><Button type="button" variant="outline" onClick={close}>取消</Button><Button disabled={!selected.length || busy}>{busy ? '保存中…' : widget ? '保存视图' : '添加视图'}</Button></div>
  </form>
}
export function InsightsPage() {
  const { state, report, act } = useWorkspace()
  const [create, setCreate] = useState(false)
  const [editing, setEditing] = useState<Widget | null>(null)
  return <div className="page-stack"><Heading title="模型分析" description="查看预测覆盖率、模型比较和可插拔视图。"
    action={<Button onClick={() => setCreate(true)}><Plus size={16} />添加视图</Button>} />
    <div className="metric-grid">{[['80% 区间命中率', percent(report.coverage80)], ['95% 区间命中率', percent(report.coverage95)], ['平均绝对误差', report.mae == null ? '—' : '¥' + money(report.mae, 0)]].map(([a, b]) =>
      <Card className="metric-card" key={a}><div className="metric-top">{a}</div><strong className="metric-value">{b}</strong><p>{report.scores.length} 个完整周期</p></Card>)}</div>
    <ModelReview report={report} />
    <Card><CardHeader title="卡3动用观察" description="根据相邻余额推测可能的补款。未匹配部分也可能是直接转账或已消费的补款。" />
      {report.movements.length ? <div className="table-scroll"><table className="ui-table"><thead><tr>
        <th>记录期间</th><th>卡3减少</th><th>可能补至卡1</th><th>可能补至卡2</th><th>未识别部分</th></tr></thead>
        <tbody>{[...report.movements].reverse().slice(0, 12).map(m => <tr key={m.date}><td>{m.previousDate} 至 {m.date}</td>
          {[m.draw, m.toC1, m.toC2, m.unmatched].map((v, i) => <td key={i}>¥{money(v)}</td>)}</tr>)}</tbody>
      </table></div> : <Empty title="暂无卡3减少记录" description="记录余额后，系统会观察可能的补款迹象。" />}
    </Card>
    <Card><CardHeader title="预测回测" description="使用计划生成时保存的区间与完整周期结果比较。" />
      {report.scores.length ? <div className="table-scroll"><table className="ui-table"><thead><tr><th>周期</th><th>预计净变化</th><th>实际净变化</th><th>与预计相差</th><th>80% 范围内</th><th>95% 范围内</th></tr></thead>
        <tbody>{report.scores.map(s => <tr key={s.start}><td>{s.start}</td><td><FinancialChange value={s.center} /></td><td><FinancialChange value={s.actual} /></td>
          <td>{s.actual === s.center ? '一致' : (s.actual > s.center ? '高出 ' : '低于 ') + '¥' + money(Math.abs(s.actual - s.center))}</td>
          <td>{s.hit80 ? '是' : '否'}</td><td>{s.hit95 ? '是' : '否'}</td></tr>)}</tbody>
      </table></div> : <Empty title="等待完整周期" description="周期开始前一天和最后一天都有余额记录时，才能核算并回测。" />}
    </Card>
    <div className="widget-grid">{state.widgets.map(w => <div key={w.id}><PluginWidget widget={w} report={report} />
      <Button variant="outline" size="sm" onClick={() => setEditing(w)}>设置视图</Button>
      <Button variant="ghost" size="sm" onClick={() => act('removeWidget', { id: w.id })}><Trash2 size={14} />移除视图</Button></div>)}</div>
    <Dialog open={create} onClose={() => setCreate(false)} title="添加分析视图" description="也可通过 MCP 发布同样的图表配置。"><WidgetForm close={() => setCreate(false)} /></Dialog>
    <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title="设置分析视图">
      {editing && <WidgetForm key={editing.id} widget={editing} close={() => setEditing(null)} />}</Dialog>
  </div>
}
export function HistoryPage() {
  const { report } = useWorkspace()
  const [month, setMonth] = useState('')
  const rows = [...report.cycles].reverse().filter(c => !month || c.start.startsWith(month))
  const months = [...new Set(report.cycles.map(c => c.start.slice(0, 7)))].sort().reverse()
  return <div className="page-stack"><Heading title="历史台账" description="查看各周期的计划、预测与实际净变化。" />
    <BalanceChart observations={report.observations} />
    <Card><CardHeader title="周期记录" description="未记录完整边界余额的周期显示待核算。" />
      <div className="history-filter"><MonthPicker value={month} onChange={setMonth} months={months} /></div>
      <div className="table-scroll"><table className="ui-table"><thead><tr><th>周期开始</th><th>资金</th><th>卡1</th><th>卡2</th><th>卡3</th><th>实际净变化</th></tr></thead>
        <tbody>{rows.map(c => <tr key={c.start}><td>{c.start}</td>{[c.income, c.plan.c1, c.plan.c2, c.plan.c3].map((v, i) => <td key={i}>¥{money(v)}</td>)}<td>{c.actual == null ? '待核算' : <FinancialChange value={c.actual.net} />}</td></tr>)}</tbody>
      </table></div>{!rows.length && <Empty title="暂无周期记录" description="生成分配后将在这里显示。" />}
    </Card></div>
}
export function ExportLinks() {
  return <div className="export-list">{[
    ['backup', '完整备份', 'JSON · 可恢复工作区'], ['observations', '每日余额', 'CSV · 三卡余额与净变化'],
    ['cycles', '周期台账', 'CSV · 分配和净变化'], ['scores', '预测回测', 'CSV · 预测、实际与误差'], ['ai', 'AI 数据包', 'JSON · 包含财务金额与日期'], ['report', '分析报告', 'HTML · 可打印为 PDF'],
  ].map(([kind, name, description]) => <a key={kind} href={'/api/exports?kind=' + kind} {...(kind === 'report' ? { target: '_blank', rel: 'noreferrer' } : { download: true })}>
    <FileText size={18} /><span><b>{name}</b><small>{description}</small></span><Download size={16} /></a>)}</div>
}
