import { useEffect, useId, useState, type FormEvent } from 'react'
import { ChevronRight, CreditCard, ImagePlus, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Link } from 'react-router-dom'
import { useWorkspace } from './context'
import { Select } from './Select'
import { Button, Card, CardHeader, Field, Input } from './ui'
import { cardFrostValue, dayBefore, MAX_CARD_FROST, money, type AccountProfiles, type AccountProfile, type Balances, type CardTypes } from './types'
import { accountKeys as keys, accountObservations, cycleAccountFlows, shareTenths } from './account-series'
import { savingsSeries } from './savings-series'
import { AccountFlows } from './AccountMetrics'
import { cardImage, cardPresets, imageThemeColor } from './card-theme'
import type { CSSProperties } from 'react'

const roles = ['日常消费', '备用消费', '长期储蓄']
function CardArt({ index, profile, children }: { index: number; profile: AccountProfile; children?: React.ReactNode }) {
  const image = cardImage(profile, index)
  return <div className={'account-art account-art-' + index + (image ? ' has-image' : '')}
    style={{ '--art-color': profile.themeColor || 'var(--card-' + (index + 1) + ')' } as CSSProperties}>
    {image && <img src={image} alt="" />}
    <div className="account-art-content">{children}</div>
  </div>
}
export function AccountOverview() {
  const { report } = useWorkspace()
  const { last, current, accountProfiles, cardTypes } = report
  const baseline = current ? report.observations.find(o => o.date === dayBefore(current.start)) : null
  const inCycle = Boolean(last && current && last.date >= current.start && last.date < current.end)
  const shares = last ? shareTenths(last) : []
  return <section className="account-overview">
    <div className="account-total">
      <div><span className="account-total-label"><Wallet size={16} /> 三卡余额合计</span>
        <strong>{last ? '¥' + money(last.total) : '—'}</strong>
        <small>{last ? '余额更新于 ' + last.date : '等待首次记录余额'}</small></div>
      {last && last.total > 0 && <div className="account-share">
        <div className="share-track">{keys.map((k, i) => <i key={k} className={'share-' + i} style={{ width: last[k] / last.total * 100 + '%' }} />)}</div>
        <div className="share-labels">{keys.map((k, i) => <span key={k}><i className={'share-' + i} />{accountProfiles[k].name} {(shares[i] / 10).toFixed(1)}%</span>)}</div>
      </div>}
    </div>
    <div className="account-grid">{keys.map((k, i) => {
      const profile = accountProfiles[k], balance = last?.[k], planned = current?.plan[k]
      const value = !inCycle || planned == null || balance == null ? null
        : i < 2 ? Math.max(0, planned - balance) : baseline ? Math.max(0, balance - baseline.c3) : null
      const ratio = value == null || !planned ? null : value / planned
      const flows = cycleAccountFlows(report.observations, k, report.currentBounds.start, report.currentBounds.end, report.forecastBrief.asOf)
      const month = savingsSeries(accountObservations(report.observations, k), '1m')?.growth
      return <Link className="account-card-link" key={k} to={'/accounts/' + k} aria-label={profile.name + '账户详情'}>
      <Card className="account-card">
        <CardArt index={i} profile={profile}>
          <div className="account-art-top"><CreditCard size={19} /><span>{cardTypes[k]} 类卡</span></div>
          <div><b>{profile.name}</b><small>{profile.bank || roles[i]}{profile.last4 ? ' · 尾号 ' + profile.last4 : ''}</small></div>
        </CardArt>
        <div className="account-card-body"><span className="account-muted">当前余额</span>
          <div className="account-balance-row"><strong className="account-balance">{balance == null ? '—' : '¥' + money(balance)}</strong><ChevronRight size={16} /></div>
          <AccountFlows inflow={flows?.inflow ?? null} outflow={flows?.outflow ?? null} />
          <div className="account-month"><span>近1个月变化</span><b className={month == null || month === 0 ? 'flat' : month > 0 ? 'gain' : 'loss'}>
            {month == null ? '—' : (month > 0 ? '+' : '') + month.toFixed(2) + '%'}</b></div>
          <div className="account-progress-head"><span>{i < 2 ? '余额减少参考' : '本期净增参考'}</span>
            <b>{ratio == null ? '—' : Math.round(ratio * 100) + '%'}</b></div>
          <div className="account-progress"><i className={'share-' + i} style={{ width: (ratio == null ? 0 : Math.min(1, ratio) * 100) + '%' }} /></div>
          <p className="account-foot">{planned == null || !inCycle ? '等待本期分配和余额记录'
            : value == null ? '需要周期开始前一天的余额'
            : '¥' + money(value, 0) + ' / 本期分配 ¥' + money(planned, 0)}</p>
        </div>
      </Card></Link>
    })}</div>
    <p className="account-disclaimer">本月净流入、净流出分别累计相邻日余额的增加和减少，包含可能的转账；缺记日期不计。本月统计范围 {report.currentBounds.start} 至 {dayBefore(report.currentBounds.end)}。进度根据余额与计划估算。</p>
  </section>
}
async function readImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw new Error('请选择 8 MB 以内的 JPG、PNG 或 WebP 图片')
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 640; canvas.height = 360
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法处理图片')
    const scale = Math.max(640 / bitmap.width, 360 / bitmap.height)
    const w = bitmap.width * scale, h = bitmap.height * scale
    ctx.drawImage(bitmap, (640 - w) / 2, (360 - h) / 2, w, h)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally { bitmap.close() }
}
export function AccountSettings() {
  const { state, report, act } = useWorkspace()
  const frostInput = useId()
  const savedFrost = cardFrostValue(state.settings.cardFrost)
  const [draft, setDraft] = useState<AccountProfiles>(report.accountProfiles)
  const [types, setTypes] = useState<CardTypes>(report.cardTypes)
  const [frost, setFrost] = useState(savedFrost)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const savedProfiles = JSON.stringify(report.accountProfiles), savedTypes = JSON.stringify(report.cardTypes)
  useEffect(() => { setDraft(JSON.parse(savedProfiles) as AccountProfiles); setTypes(JSON.parse(savedTypes) as CardTypes); setFrost(savedFrost) }, [savedProfiles, savedTypes, savedFrost])
  function update(k: keyof Balances, patch: Partial<AccountProfile>) { setDraft(d => ({ ...d, [k]: { ...d[k], ...patch } })) }
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    const saved = await act('settings', { accountProfiles: draft, cardTypes: types, cardFrost: frost })
    if (saved) setError('')
    setBusy(false)
  }
  async function selectImage(k: keyof Balances, file?: File) {
    if (!file) return
    try { const image = await readImage(file); const themeColor = await imageThemeColor(image); update(k, { image, themeColor, useDefaultArt: false }); setError('') }
    catch (err) {
      const message = (err as Error).message
      setError(message)
      toast.error('卡面图片无法使用', { description: message })
    }
  }
  return <Card><form onSubmit={save} aria-busy={busy} style={{ '--card-frost': frost + 'px' } as CSSProperties}>
      <CardHeader title="账户资料" description="统一设置三张卡的名称、银行、类别和卡面。" action={<div className="card-header-actions">
        <Button type="button" variant="outline" onClick={() => { setDraft(report.accountProfiles); setTypes(report.cardTypes); setFrost(savedFrost); setError('') }}>撤销更改</Button>
        <Button disabled={busy}>{busy ? '保存中…' : '保存三卡资料'}</Button></div>} />
      <div className="frost-control">
        <div className="frost-copy">
          <label htmlFor={frostInput}>卡面雾化程度</label>
          <p>对所有展示的卡面统一做磨砂雾化，让叠加的卡片文字保持清晰。拖动即可预览三张卡面。</p>
        </div>
        <div className="frost-slider">
          <input id={frostInput} type="range" className="frost-range" min="0" max={MAX_CARD_FROST} step="1" value={frost}
            aria-valuetext={`${frost} 像素`} style={{ '--range-progress': frost / MAX_CARD_FROST * 100 + '%' } as CSSProperties}
            onChange={e => setFrost(Number(e.target.value))} />
          <output htmlFor={frostInput} className="frost-output">{frost}<small> px</small></output>
        </div>
      </div>
      <div className="account-edit-grid">{keys.map((k, i) => <fieldset className="account-edit-panel" key={k}>
        <legend>卡{i + 1} · {roles[i]}</legend>
        <CardArt index={i} profile={draft[k]}><div><b>{draft[k].name || '账户名称'}</b><small>{types[k]} 类卡{draft[k].last4 ? ' · 尾号 ' + draft[k].last4 : ''}</small></div></CardArt>
        <Field label="账户名称"><Input required maxLength={24} value={draft[k].name} onChange={e => update(k, { name: e.target.value })} /></Field>
        <Field label="银行或机构（可选）"><Input maxLength={40} value={draft[k].bank} onChange={e => update(k, { bank: e.target.value })} /></Field>
        <Field label="卡号尾号（可选）"><Input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="例如 0123" value={draft[k].last4 ?? ''}
          onChange={e => update(k, { last4: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></Field>
        <Field label="银行卡类别"><Select label={`卡${i + 1} 银行卡类别`} value={types[k]} onChange={value => setTypes(t => ({ ...t, [k]: value as CardTypes[typeof k] }))}
          options={[{ value: 'I', label: 'I 类卡' }, { value: 'II', label: 'II 类卡' }]} /></Field>
        <Field label="卡片主题色" hint="上传卡面后自动识别，也可手动调整。">
          <span className="theme-color-control"><input type="color" aria-label={'卡' + (i + 1) + '主题色'}
            value={draft[k].themeColor || ['#b76532', '#16877f', '#326b91'][i]}
            onChange={e => update(k, { themeColor: e.target.value })} />
            <code>{draft[k].themeColor || ['#b76532', '#16877f', '#326b91'][i]}</code></span>
        </Field>
        <div className="account-image-actions">
          {cardImage(draft[k], i) && <Button type="button" variant="outline" size="sm" onClick={async () => {
            try { update(k, { themeColor: await imageThemeColor(cardImage(draft[k], i)!) }); setError('') }
            catch (e) {
              const message = (e as Error).message
              setError(message)
              toast.error('识别卡面主色失败', { description: message })
            }
          }}>识别卡面主色</Button>}
          <Button type="button" variant="ghost" size="sm" onClick={() => update(k, { themeColor: ['#b76532', '#16877f', '#326b91'][i] })}>恢复默认色</Button>
        </div>
        <div className="account-image-actions"><label className="file-button"><ImagePlus size={15} />选择图片<input type="file" accept="image/jpeg,image/png,image/webp"
          onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void selectImage(k, file) }} /></label>
          <label className="file-button">拍摄卡面<input type="file" accept="image/*" capture="environment"
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void selectImage(k, file) }} /></label>
          {cardImage(draft[k], i) && <Button type="button" variant="ghost" size="sm" onClick={() => update(k, { image: null, themeColor: null, useDefaultArt: false })}>移除图片</Button>}
          <Button type="button" variant="outline" size="sm" onClick={() => update(k, { image: cardPresets[i], themeColor: null, useDefaultArt: true })}>恢复预置卡面</Button>
        </div>
      </fieldset>)}</div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  </Card>
}
