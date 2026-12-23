import { useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardHeader, Empty } from './ui'
import { money, percent, type Report } from './types'
import { ChartZoomControls, ChartZoomHint, ChartZoomSurface } from './chart-zoom'
import { useChartZoom } from './chart-zoom-core'

const defaults = { predictions: true, versions: true }
type Views = typeof defaults
function savedViews(): Views {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem('model-review-views') || '{}') } } catch { return defaults }
}
export function ModelReview({ report }: { report: Report }) {
  const [views, setViews] = useState<Views>(savedViews)
  const [settings, setSettings] = useState(false)
  function toggle(key: keyof Views) {
    const next = { ...views, [key]: !views[key] }
    setViews(next); localStorage.setItem('model-review-views', JSON.stringify(next))
  }
  const points = report.cycles.filter(c => c.score).map(c => ({
    date: c.start.slice(0, 7), actual: c.score!.actual / 100, predicted: c.score!.center / 100,
    band80: [c.forecast.low80 / 100, c.forecast.high80 / 100],
    band95: [c.forecast.low95 / 100, c.forecast.high95 / 100],
  }))
  const plot = useChartZoom({ data: points, resetKey: `model-review:${points.length}:${points[0]?.date || ''}:${points.at(-1)?.date || ''}`,
    labelFor: d => d.date, axisLeft: 64, axisRight: 20 })
  const maxError = Math.max(1, ...report.comparison.map(e => e.mae ?? 0))
  const plans = report.cycles.filter(c => c.start <= report.currentBounds.start)
  const latest = plans.at(-1), previous = plans.at(-2)
  return <div className="model-review">
    <div className="section-heading"><div><h2>默认分析视图</h2><p>查看预测表现和版本比较</p></div>
      <button className="card-link" onClick={() => setSettings(!settings)} aria-expanded={settings}>设置视图</button></div>
    {settings && <div className="model-view-settings">{([['predictions', '预测与实际'], ['versions', '模型版本比较']] as const).map(([key, label]) =>
      <label key={key}><input type="checkbox" checked={views[key]} onChange={() => toggle(key)} />{label}</label>)}</div>}
    {views.predictions && <Card><CardHeader title="预测与实际" description="每个完整周期的预测范围与实际余额净变化，单位为元。"
      action={points.length > 1 ? <ChartZoomControls zoom={plot} groupLabel="模型预测与实际缩放" /> : undefined} />
      {points.length ? <><div className="model-legend"><span><i className="model-actual" />实际净变化</span><span><i className="model-predicted" />预计净变化</span>
        <span><i className="model-band80" />80% 范围</span><span><i className="model-band95" />95% 范围</span></div>
        <ChartZoomSurface zoom={plot} className="chart-frame"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={plot.visible} margin={{ top: 14, right: 20, left: 4, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="date" tickLine={false} axisLine={false} /><YAxis width={60} tickLine={false} axisLine={false} />
          <Tooltip formatter={(v) => Array.isArray(v) ? '¥' + v.map(n => Number(n).toLocaleString('zh-CN')).join(' – ¥') : '¥' + Number(v).toLocaleString('zh-CN')} />
          <Area dataKey="band95" name="95% 范围" fill="var(--band95)" stroke="none" isAnimationActive={false} />
          <Area dataKey="band80" name="80% 范围" fill="var(--band50)" stroke="none" isAnimationActive={false} />
          <Line dataKey="predicted" name="预计净变化" stroke="var(--muted-foreground)" strokeDasharray="5 4" strokeWidth={2} isAnimationActive={false} />
          <Line dataKey="actual" name="实际净变化" stroke="var(--foreground)" strokeWidth={2.5} isAnimationActive={false} />
        </ComposedChart></ResponsiveContainer></ChartZoomSurface><ChartZoomHint zoom={plot} />
        <p className="card-footnote">实际点落在色带内表示该次预测覆盖了结果。范围越宽，预测越不确定。</p></>
        : <Empty title="等待完整周期" description="记录周期边界余额后，可比较当时的预测和实际结果。" />}
    </Card>}
    {views.versions && <Card><CardHeader title="模型版本比较" description="按历史时间顺序回测。平均误差越小，预测金额越接近实际。" />
      <div className="model-version-list">{report.comparison.map(e => <div key={e.id}>
        <div><b>{e.label}</b><small>版本 {e.version} · {e.samples} 个周期 · 80% 范围命中率 {percent(e.coverage80)}</small></div>
        <strong>{e.mae == null ? '暂无数据' : '¥' + money(e.mae, 0)}</strong>
        <div className="model-error-track"><i style={{ width: (e.mae ?? 0) / maxError * 100 + '%' }} /></div>
      </div>)}</div>
      <p className="card-footnote">当前模型 {report.engines.find(e => e.id === report.current?.engine)?.label || '以当前设置为准'}。自动模式在样本足够且误差明显改善时选择版本。</p>
      {latest && <div className="insight-explanation"><b>最近分配调整</b>
        <p>{latest.start} 使用 {report.engines.find(e => e.id === latest.engine)?.label || latest.engine}。</p>
        {previous ? <p>与 {previous.start} 相比，{(['c1', 'c2', 'c3'] as const).map(k => {
          const change = latest.plan[k] / latest.income * 100 - previous.plan[k] / previous.income * 100
          return report.accountProfiles[k].name + '占比' + (Math.abs(change) < 0.05 ? '基本不变' : (change > 0 ? '增加 ' : '减少 ') + Math.abs(change).toFixed(1) + ' 个百分点')
        }).join('，')}。</p> : <p>还没有上一期分配可供比较。</p>}
      </div>}
    </Card>}
  </div>
}
