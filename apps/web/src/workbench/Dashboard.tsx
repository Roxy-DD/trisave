import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Layers3, Plus, Sparkles, Pencil, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useWorkspace } from './context'
import { AllocationChart, BalanceChart, PluginWidget } from './Charts'
import { ForecastAllocationLink, ForecastNote, ForecastSummary } from './ForecastBrief'
import { MarketTrend } from './MarketTrend'
import { AccountOverview } from './Accounts'
import { SavingsMarketSummary } from './SavingsMarket'
import { Badge, Button, Card, CardHeader, Empty } from './ui'
import { dayBefore, localToday, money, type AdviceNote, type Forecast, type Score } from './types'
import { FinancialChange } from './FinancialChange'

export function ForecastCard({ forecast, score, finished = false }: { forecast: Forecast | null; score?: Score | null; finished?: boolean }) {
  if (!forecast) return <Card><CardHeader title="周期净变化预测" description="根据历史余额和本期资金估计" />
    <Empty title="等待本期计划" description="输入本期总资金后生成预测区间。" /></Card>
  const min = Math.min(forecast.low95, score?.actual ?? forecast.low95)
  const max = Math.max(forecast.high95, score?.actual ?? forecast.high95)
  const span = Math.max(1, max - min)
  const left = (forecast.low80 - min) / span * 100
  const width = (forecast.high80 - forecast.low80) / span * 100
  return <Card className="forecast-card"><CardHeader title="三卡余额变化预测" description="预计本期结束时，三卡合计余额比开始时增减多少。" />
    <div className="forecast-center"><span>预计净变化</span><strong><FinancialChange value={forecast.center} digits={0} spaced /></strong></div>
    <div className="range-track"><div className="range-inner" style={{ left: left + '%', width: width + '%' }} />
      <i title="预计净变化" style={{ left: (forecast.center - min) / span * 100 + '%' }} />
      {score && <i className="actual-marker" title="实际净变化" style={{ left: (score.actual - min) / span * 100 + '%' }} />}</div>
    <div className="range-labels"><span>¥{money(min, 0)}</span><span>¥{money(max, 0)}</span></div>
    <div className="range-row"><span><i className="range-key inner" />80% 预测范围</span><b>¥{money(forecast.low80, 0)} – ¥{money(forecast.high80, 0)}</b></div>
    <div className="range-row"><span><i className="range-key outer" />95% 预测范围</span><b>¥{money(forecast.low95, 0)} – ¥{money(forecast.high95, 0)}</b></div>
    {score ? <div className="forecast-result"><b>预测与实际</b><div><span>实际净变化</span><FinancialChange value={score.actual} digits={0} /></div>
      <div><span>与预计相差</span><strong>{score.actual === score.center ? '一致' : (score.actual > score.center ? '高出 ' : '低于 ') + '¥' + money(Math.abs(score.actual - score.center), 0)}</strong></div>
      <p>实际结果{score.hit80 ? '落在' : '未落在'} 80% 预测范围内，{score.hit95 ? '落在' : '未落在'} 95% 预测范围内。蓝色标记为实际结果。</p></div>
      : finished && <p className="card-footnote">缺少周期开始前一天或最后一天的余额，或没有当时保存的预测，暂时无法对比。</p>}
    <p className="card-footnote">80% 区间{forecast.calibrated80 ? '已校准' : '使用先验'} · 95% 区间{forecast.calibrated95 ? '已校准' : '使用先验'} · {forecast.samples} 个完整周期样本</p>
  </Card>
}
function adviceTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return [date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-') + ' '
    + [date.getHours(), date.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
}
type ObserverSlide = {
  key: string; type: 'signal' | 'advice' | 'ai-empty' | 'empty'; title: string; text: string
  kind?: string; action?: string; confidence?: 'high' | 'medium' | 'low'; note?: AdviceNote
}
const signalTones: Record<string, 'neutral' | 'success' | 'warning'> = { warn: 'warning', positive: 'success', info: 'neutral' }
const signalLabels: Record<string, string> = { warn: '关注', positive: '积极', info: '提示' }
const confidenceLabels: Record<'high' | 'medium' | 'low', string> = { high: '依据明确', medium: '参考使用', low: '不确定性较高' }
export function Dashboard() {
  const { state, report, act, openRecord, openPlan } = useWorkspace()
  const { current, currentBounds, forecastBrief } = report
  const advice = Array.isArray(report.advice) ? report.advice : []
  const slides: ObserverSlide[] = [
    ...report.signals.map((s, i) => ({ key: 'signal-' + i + '-' + (s.title || s.text), type: 'signal' as const, title: s.title || '模型提示', text: s.text,
      kind: s.kind, action: s.action, confidence: s.confidence })),
    ...(report.signals.length ? [] : [{ key: 'model-empty', type: 'empty' as const, title: '暂无模型信号',
      text: '记录余额并生成本期计划后，这里会按当前账本给出预测、回测与消费额度信号。' }]),
    ...(advice.length ? advice.map(note => ({ key: 'advice-' + note.id, type: 'advice' as const, title: note.title, text: note.text, note }))
      : [{ key: 'ai-empty', type: 'ai-empty' as const, title: 'AI 顾问建议', text: '尚未收到 AI 建议。' }]),
  ]
  const count = slides.length
  const [index, setIndex] = useState(0), [hovered, setHovered] = useState(false), [focused, setFocused] = useState(false)
  const paused = hovered || focused
  const active = ((index % count) + count) % count, slide = slides[active]
  useEffect(() => {
    if (count <= 1 || paused) return
    const timer = window.setInterval(() => {
      if (document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      setIndex(i => (i + 1) % count)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [count, paused])
  function advance(delta: number) { setIndex((active + delta + count) % count) }
  return <div className="page-stack dashboard-page">
    <SavingsMarketSummary />
    <div className="section-heading"><div><h2>本期规划</h2><p>分配方案与模型观察</p></div></div>
    <div className="dashboard-grid">
      <Card><CardHeader title="本期分配" description={current ? currentBounds.start + ' 至 ' + dayBefore(currentBounds.end) + ' · 资金 ¥' + money(current.income, current.income % 100 === 0 ? 0 : 2) : '输入本期资金生成分配建议'}
        action={<ForecastAllocationLink />} />
        <AllocationChart plan={current?.plan || null} /></Card>
      <Card className="model-observer"><div className="observer-inner">
        <CardHeader title="模型观察" />
        {report.modelReliability && <div className={'observer-reliability level-' + report.modelReliability.level} title={report.modelReliability.summary}>
          <span className="reliability-head"><i aria-hidden="true" />模型可靠性 <strong>{report.modelReliability.label}</strong></span>
          <span className="reliability-facts">{report.modelReliability.facts}</span>
        </div>}
        <div className="observer-carousel" role="region" aria-roledescription="carousel" aria-label="模型观察与 AI 顾问建议"
          onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
          onFocusCapture={e => { if ((e.target as HTMLElement).matches(':focus-visible')) setFocused(true) }}
          onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false) }}>
          <div className={'observer-slide observer-slide-' + slide.type} key={slide.key} aria-live={paused ? 'polite' : 'off'}>
            {slide.type === 'signal' && <>
              <div className="observer-slide-head"><Badge tone={signalTones[slide.kind || 'info'] || 'neutral'}>{signalLabels[slide.kind || 'info'] || '提示'}</Badge>
                <h3>{slide.title}</h3>
                {slide.confidence && <span className={'observer-confidence ' + slide.confidence}>{confidenceLabels[slide.confidence]}</span>}</div>
              <p className="observer-text">{slide.text}</p>
              {slide.action && <p className="observer-action"><b>建议</b><span>{slide.action}</span></p>}
            </>}
            {slide.type === 'advice' && slide.note && <>
              <div className="observer-slide-head"><Badge>{slide.note.category}</Badge><h3>{slide.note.title}</h3>
                <button type="button" className="advisor-remove" aria-label={'移除 AI 建议：' + slide.note.title} title="移除此建议"
                  onClick={() => { void act('removeAdvice', { id: slide.note!.id }) }}><X size={13} /></button></div>
              <p className="observer-text">{slide.text}</p>
              <p className="observer-source"><Sparkles size={12} aria-hidden="true" />AI 顾问 · {slide.note.source} · {adviceTime(slide.note.createdAt)}</p>
            </>}
            {slide.type === 'empty' && <>
              <div className="observer-slide-head"><Badge>提示</Badge><h3>{slide.title}</h3></div>
              <p className="observer-text">{slide.text}</p>
            </>}
            {slide.type === 'ai-empty' && <>
              <div className="observer-slide-head"><Badge>AI 顾问</Badge><h3>尚未接入 AI 建议</h3></div>
              <p className="observer-text">在支持 MCP 的 AI 客户端接入本工作台后，可调用 <code className="observer-code">publish_advice</code> 留下近期的消费、预算或储蓄建议。</p>
              <Link to="/settings" className="observer-inline-link">配置 AI 接入</Link>
            </>}
          </div>
          <div className="observer-controls">
            <div className="observer-dots" role="group" aria-label="切换观察内容">{slides.map((item, i) =>
              <button key={item.key} type="button" className={'observer-dot' + (i === active ? ' active' : '')} aria-label={`查看第 ${i + 1} 条：${item.title}`}
                aria-current={i === active ? 'true' : undefined} title={item.title} onClick={() => setIndex(i)} />)}</div>
            <div className="observer-nav">
              <span className="observer-count">{active + 1} / {count}</span>
              <button type="button" className="observer-arrow" aria-label="上一条观察" title="上一条" onClick={() => advance(-1)}><ChevronLeft size={16} /></button>
              <button type="button" className="observer-arrow" aria-label="下一条观察" title="下一条" onClick={() => advance(1)}><ChevronRight size={16} /></button>
            </div>
          </div>
        </div>
      </div></Card>
    </div>
    <div className="section-heading account-section-heading"><div><h2>三卡账户</h2><p>余额与本期额度进度</p></div>
      <div className="heading-actions"><Link to="/settings" className="card-link"><Pencil size={15} />编辑卡片</Link>
        <Button variant="outline" onClick={() => openPlan(current ? report.nextBounds.start : currentBounds.start)}><Layers3 size={16} />生成分配</Button>
        <Button onClick={() => openRecord(localToday())}><Plus size={16} />记录余额</Button></div></div>
    <AccountOverview />
    <BalanceChart observations={report.observations} />
    <div className="section-heading"><div><h2>现金流预测</h2><p>明后天及下月开销与资金参考</p></div></div>
    <ForecastSummary brief={forecastBrief} />
    <MarketTrend />
    <ForecastNote brief={forecastBrief} />
    {state.widgets.length > 0 && <><div className="section-heading"><h2>扩展视图</h2></div>
      <div className="widget-grid">{state.widgets.map(w => <PluginWidget key={w.id} widget={w} report={report} />)}</div></>}
  </div>
}
