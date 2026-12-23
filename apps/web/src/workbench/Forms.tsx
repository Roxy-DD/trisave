import { useState, type FormEvent } from 'react'
import { api } from './api'
import { useWorkspace } from './context'
import { Button, Dialog, Field, Input } from './ui'
import { dayBefore, localToday, money } from './types'

export function RecordForm({ date, close }: { date: string; close: () => void }) {
  const { report, act } = useWorkspace()
  const initial = report.observations.find(o => o.date === date) || report.last
  const [day, setDay] = useState(date)
  const [values, setValues] = useState(initial ? [initial.c1, initial.c2, initial.c3].map(n => String(n / 100)) : ['', '', ''])
  const [busy, setBusy] = useState(false)
  const existing = report.observations.find(o => o.date === day)
  function selectDay(next: string) {
    setDay(next)
    const record = report.observations.find(o => o.date === next)
    if (record) setValues([record.c1, record.c2, record.c3].map(n => String(n / 100)))
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const saved = await act('record', { date: day, c1: Number(values[0]), c2: Number(values[1]), c3: Number(values[2]), replace: Boolean(existing) })
    setBusy(false)
    if (saved) close()
  }
  return <Dialog open={Boolean(date)} onClose={close} title="记录三卡余额" description="填写当天的真实余额。收入、消费和过账无需另行说明。">
    <form className="form-stack" onSubmit={save}>
      <Field label="记录日期"><Input type="date" required max={localToday()} value={day} onChange={e => selectDay(e.target.value)} /></Field>
      {existing && <p className="record-notice">该日期已有记录，已载入原余额。保存将更新这一天的记录。</p>}
  {['卡1 · 日常', '卡2 · 备用', '卡3 · 储蓄'].map((label, i) => <Field key={label} label={label + ' · ' + report.cardTypes[(['c1', 'c2', 'c3'] as const)[i]] + ' 类'}>
        <Input type="number" min="0" step="0.01" required placeholder="金额（元）" value={values[i]} onChange={e => setValues(v => v.map((x, j) => i === j ? e.target.value : x))} />
      </Field>)}
      <div className="dialog-actions"><Button type="button" variant="outline" onClick={close}>取消</Button><Button disabled={busy}>{busy ? '保存中…' : existing ? '更新已有记录' : '保存余额'}</Button></div>
    </form>
  </Dialog>
}

export function PlanForm({ date, close }: { date: string; close: () => void }) {
  const { act } = useWorkspace()
  const [day, setDay] = useState(date), [income, setIncome] = useState('')
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof api.preview>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function calculate(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try { setError(''); setPreview(await api.preview(day, Number(income))) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  async function save() {
    if (busy) return
    setBusy(true)
    const saved = await act('plan', { date: day, income: Number(income) })
    setBusy(false)
    if (saved) close()
  }
  return <Dialog open={Boolean(date)} onClose={close} title="生成周期分配" description="输入本期总资金，模型自动建议三卡金额。">
    <form className="form-stack" onSubmit={calculate}>
      <Field label="周期内日期"><Input type="date" value={day} required onChange={e => { setDay(e.target.value); setPreview(null) }} /></Field>
      <Field label="本期总资金" hint="使用整数元。三卡分配将取整并保持总额不变。">
        <Input type="number" min="1" step="1" required value={income} onChange={e => { setIncome(e.target.value); setPreview(null) }} placeholder="金额（元）" />
      </Field>
      {error && <p className="form-error" role="alert">{error}</p>}
      {preview && <div className="preview-box"><p>{preview.start} 至 {dayBefore(preview.end)}</p>
        {(['c1', 'c2', 'c3'] as const).map((k, i) => <div className="split-row" key={k}><span>卡{i + 1}</span><b>¥{money(preview.plan[k], 0)}</b></div>)}</div>}
      <div className="dialog-actions"><Button type="button" variant="outline" onClick={close}>取消</Button>
        {preview ? <Button type="button" disabled={busy} onClick={save}>{busy ? '保存中…' : '保存分配方案'}</Button> : <Button disabled={busy}>{busy ? '计算中…' : '计算建议'}</Button>}</div>
    </form>
  </Dialog>
}
