import { useId, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useWorkspace } from './context'
import { Card, CardHeader } from './ui'
import { money } from './types'
import { directionStops } from './chart-direction'
import { DirectionGradient, DirectionLegend } from './DirectionGradient'
import { ChartZoomControls, ChartZoomHint, ChartZoomSurface } from './chart-zoom'
import { useChartZoom } from './chart-zoom-core'

type Scale = 'day' | 'week' | 'month' | 'year' | 'overview'
type Range = '1w' | '1m' | '3m' | '6m' | '1y' | '3y' | '5y' | '10y' | 'all'
type Band = 'band25' | 'band50' | 'band75' | 'band95'
type Point = { date: string; end: string; actual: number | null; observed: number; observedDays: number; days: number;
  current: boolean; todayObserved: number | null; currentObserved?: number | null;
  forecast: ({ center: number } & Record<Band, [number, number]>) | null }
type Trend = { scale: 'day' | 'week' | 'month' | 'quarter' | 'year'; points: Point[]; samples: number; asOf: string }
const scales: [Scale, string][] = [['day', '日'], ['week', '周'], ['month', '月'], ['year', '年'], ['overview', '总览']]
const ranges: [Range, string][] = [['1w', '近一周'], ['1m', '1个月'], ['3m', '3个月'], ['6m', '6个月'], ['1y', '1年'], ['3y', '3年'], ['5y', '5年'], ['10y', '10年'], ['all', '全部']]
const defaultRange: Record<Scale, Range> = { day: '1w', week: '3m', month: '1y', year: '5y', overview: 'all' }
const rangeScale: Record<Range, Scale> = {
  '1w': 'day', '1m': 'week', '3m': 'week', '6m': 'week', '1y': 'month',
  '3y': 'month', '5y': 'year', '10y': 'year', all: 'overview'
}
const bands: [Band, string][] = [['band25', '25%'], ['band50', '50%'], ['band75', '75%'], ['band95', '95%']]
const labels = { day: '日', week: '周', month: '月', quarter: '季度', year: '年' }
const periods = { day: '今天', week: '本周', month: '本月', quarter: '本季度', year: '今年' }
function label(date: string, scale: Trend['scale']) {
  if (scale === 'year') return date.slice(0, 4)
  if (scale === 'quarter') return date.slice(0, 4) + ' Q' + Math.ceil(Number(date.slice(5, 7)) / 3)
  if (scale === 'month') return date.slice(0, 7)
  return date.slice(5).replace('-', '/')
}
function TrendTooltip({ active, payload, scale }: { active?: boolean; payload?: readonly { payload?: unknown }[]; scale: Trend['scale'] }) {
  const p = payload?.[0]?.payload as Point | undefined
  if (!active || !p) return null
  const observed = p.currentObserved ?? p.todayObserved
  return <div className="trend-tooltip"><b>{label(p.date, scale)} · {labels[scale]}</b>
    {p.actual != null && <p>历史净流出 <strong>¥{money(p.actual, 0)}</strong></p>}
    {observed != null && <p>{scale === 'day' ? '今日已记录净流出' : '本期已记录净流出'} <strong>¥{money(observed, 0)}</strong></p>}
    {p.forecast && <><p>预测中心 <strong>¥{money(p.forecast.center, 0)}</strong></p>
      {bands.map(([k, name]) => <p key={k}><span><i className={'legend-dot ' + k} />{name} 区间</span>
        <strong>{money(p.forecast![k][0], 0)} – {money(p.forecast![k][1], 0)}</strong></p>)}</>}
    {p.observedDays > 0 && p.observedDays < p.days && <small>已观察 {p.observedDays}/{p.days} 天，可能包含缺记或未结束日期。</small>}
    {observed != null && <small>{scale === 'day' ? '今日尚未结束，黑点仅为当前余额快照，不是全天最终开销。' : '本期尚未结束，黑点为已记录部分，不是整期最终开销。'}</small>}
  </div>
}
export function MarketTrend() {
  const id = 'trend-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const { state, report } = useWorkspace()
  const [scale, setScale] = useState<Scale>('day')
  const [range, setRange] = useState<Range>(defaultRange.day)
  const [zoomEpoch, setZoomEpoch] = useState(0)
  function selectScale(next: Scale) {
    setScale(next); setRange(defaultRange[next]); setZoomEpoch(n => n + 1)
  }
  function selectRange(next: Range) {
    setRange(next); setScale(rangeScale[next]); setZoomEpoch(n => n + 1)
  }
  const [visible, setVisible] = useState<Record<Band | 'actual' | 'center', boolean>>({
    actual: true, center: true, band25: true, band50: true, band75: true, band95: true,
  })
  const query = useQuery({ queryKey: ['forecast-trend', scale, range, state.revision, report.forecastBrief.asOf],
    queryFn: async (): Promise<Trend> => {
      const res = await fetch('/api/forecast/trend?scale=' + scale + '&range=' + range)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '预测加载失败')
      return data
    }, placeholderData: keepPreviousData, staleTime: 60000 })
  const toggle = (key: keyof typeof visible) => setVisible(v => ({ ...v, [key]: !v[key] }))
  const trend = query.data
  const points = trend?.points || []
  const firstForecast = points.findIndex(p => p.forecast != null)
  const anchor = firstForecast > 0 && points[firstForecast - 1].actual != null ? firstForecast - 1 : -1
  const fullData = points.map((p, i) => ({
    ...p,
    actual: p.actual == null ? null : p.actual / 100,
    center: p.forecast ? p.forecast.center / 100 : null,
    // The dashed forecast starts from the last completed value so the eye can follow one continuous path.
    forecastLine: p.forecast ? p.forecast.center / 100 : i === anchor ? p.actual! / 100 : null,
    currentObserved: p.currentObserved == null ? (p.todayObserved == null ? null : p.todayObserved / 100) : p.currentObserved / 100,
    band25: p.forecast?.band25.map(v => v / 100) || null, band50: p.forecast?.band50.map(v => v / 100) || null,
    band75: p.forecast?.band75.map(v => v / 100) || null, band95: p.forecast?.band95.map(v => v / 100) || null,
    detail: p,
  }))
  const chartLabel = (point: Point) => label(point.date, trend?.scale || 'day')
  const zoom = useChartZoom({ data: fullData, resetKey: `${scale}|${range}|${trend?.scale || ''}|${trend?.asOf || ''}|${zoomEpoch}`,
    labelFor: chartLabel })
  const data = zoom.visible
  const currentPoint = points.find(p => p.current)
  const visibleCurrent = data.find(p => p.current)?.date
  const currentRaw = currentPoint ? (currentPoint.currentObserved ?? currentPoint.todayObserved) : null
  const scaleNow = trend?.scale || 'day'
  const period = periods[scaleNow]
  const observedLegend = scaleNow === 'day' ? '今日已记录' : '本期已记录'
  const actualStops = directionStops(data.map((p, x) => ({ x, value: p.actual })))
  const forecastStops = directionStops(data.map((p, x) => ({ x, value: p.forecastLine })))
  const actualFlat = actualStops.every(s => s.direction === 'flat')
  const forecastFlat = forecastStops.every(s => s.direction === 'flat')
  return <Card className="market-trend"><CardHeader title="开销预测走势" description="按所选周期汇总净流出，作为开销参考 · 单位为元"
    action={<div className="ui-tabs scale-tabs" aria-label="时间尺度">{scales.map(([k, name]) =>
      <button key={k} aria-pressed={scale === k} onClick={() => selectScale(k)}>{name}</button>)}</div>} />
    <div className="trend-toolbar"><div className="range-select" aria-label="历史范围">{ranges.map(([k, name]) =>
      <button key={k} aria-pressed={range === k} onClick={() => selectRange(k)}>{name}</button>)}</div>
      <div className="trend-toolbar-side">
        {trend && <span>{labels[trend.scale]}视图 · 预测至 {trend.points.at(-1)?.end ? label(trend.points.at(-1)!.end, trend.scale) : '—'}</span>}
        {trend && <ChartZoomControls zoom={zoom} groupLabel="开销预测走势缩放" />}
      </div>
    </div>
    <div className="trend-guide">
      <div className="trend-legend"><span className="legend-heading">数据线</span>
        <button aria-pressed={visible.actual} onClick={() => toggle('actual')}><i className="legend-line actual-key" />历史净流出</button>
        <button aria-pressed={visible.center} onClick={() => toggle('center')}><i className="legend-line forecast-dash" />预测中位数</button>
        {data.some(p => p.currentObserved != null) && <span className="trend-observed-legend"><i className="today-observed-key" />{observedLegend}</span>}
      </div>
      <div className="trend-legend band-legend"><span className="legend-heading">预测范围</span>
        {bands.map(([k, name]) => <button key={k} aria-pressed={visible[k]} onClick={() => toggle(k)}
          title={'显示或隐藏模拟结果中间 ' + name + ' 的范围'}><i className={'legend-dot ' + k} />{name}</button>)}
      </div>
      <p className="legend-caption">范围用于查看预测的不确定性。百分比越高，范围通常越宽。</p>
      <DirectionLegend valueMode />
      {currentPoint && <p className="trend-current-note"><i className={currentRaw != null ? 'today-observed-key' : 'trend-boundary-key'} aria-hidden="true" />
        <span>{scaleNow === 'day'
          ? <>今天（{label(currentPoint.date, 'day')}）尚未结束：虚线右侧从今天开始给出全天预测与区间{currentRaw != null && <>；黑点 <strong>¥{money(currentRaw, 2)}</strong> 是今日已记录净流出，仅代表当前余额快照，不是全天最终开销</>}。</>
          : <>{period}尚未结束：虚线右侧从{period}开始给出整期预测与区间{currentRaw != null && <>；黑点 <strong>¥{money(currentRaw, 2)}</strong> 是{period}已记录的净流出（{currentPoint.observedDays}/{currentPoint.days} 天），不是整期最终开销</>}。</>}</span></p>}
      <details className="trend-help"><summary>如何看图</summary>
        <p>实线为已记录的净流出，虚线为模拟预测的中位数。彩色区域表示模拟结果的范围，25% 较窄，95% 较宽。点击图例可显示或隐藏对应内容。</p>
        <p>线段和区域的绿、红、灰分别表示数值较前一时点上升、下降、持平。开销上升不代表收益增长。预测区间尚未校准实际覆盖率。</p>
        <p>竖向虚线标出当前期间的分界：左侧是完整的历史实际值，右侧从当前期间开始预测。预测线从最后一个历史实际点衔接出发，预测区间只覆盖当前期间及未来。</p>
        <p>今天、本周、本月等当前期间尚未结束，预测为整期估计；黑点只是已记录部分，全天或整期结果仍可能改变。</p>
      </details>
    </div>
    <ChartZoomSurface zoom={zoom} className="chart-frame market-chart" busy={query.isFetching}>
      {trend ? <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 16, right: 16, bottom: 4, left: 0 }}>
          <defs><DirectionGradient id={id + '-actual'} stops={actualStops} />
            <DirectionGradient id={id + '-forecast'} stops={forecastStops} /></defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={d => label(d, trend?.scale || 'day')} tickLine={false} axisLine={false}
            minTickGap={28} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
          <YAxis width={60} tickLine={false} axisLine={false} domain={[0, 'auto']}
            tickFormatter={v => v >= 10000 ? (v / 10000).toFixed(1) + '万' : String(v)}
            tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} />
          <Tooltip content={props => <TrendTooltip active={props.active}
            payload={props.payload?.map(x => ({ payload: (x.payload as { detail: Point }).detail }))} scale={trend?.scale || 'day'} />} />
          {([...bands].reverse()).filter(([k]) => visible[k]).map(([k, name]) =>
            <Area key={k} dataKey={k} name={name} type="linear" stroke="none" fill={'url(#' + id + '-forecast)'}
              fillOpacity={{ band25: 0.30, band50: 0.22, band75: 0.15, band95: 0.09 }[k]} isAnimationActive={false} />)}
          {visible.actual && <Area dataKey="actual" name="历史" type="linear" fill="none" stroke={actualFlat ? 'var(--chart-neutral)' : 'url(#' + id + '-actual)'} strokeWidth={2}
            dot={{ r: 2 }} connectNulls={false} isAnimationActive={false} />}
          {visible.center && <Line dataKey="forecastLine" name="预测中心" type="linear" stroke={forecastFlat ? 'var(--chart-neutral)' : 'url(#' + id + '-forecast)'} strokeWidth={2.5}
            strokeDasharray="5 4" dot={false} connectNulls={false} isAnimationActive={false} />}
          {data.some(p => p.currentObserved != null) && <Line dataKey="currentObserved" name={observedLegend} stroke="none"
            dot={{ r: 4, fill: 'var(--foreground)', stroke: 'var(--card)', strokeWidth: 1.5 }} isAnimationActive={false} />}
          {visibleCurrent && <ReferenceLine x={visibleCurrent} stroke="var(--muted-foreground)" strokeDasharray="3 4"
            label={{ value: period, position: 'insideTopLeft', fill: 'var(--muted-foreground)', fontSize: 11 }} />}
        </AreaChart>
      </ResponsiveContainer> : <div className="chart-state">{query.isError ? <>预测加载失败 <button type="button" onClick={() => { void query.refetch() }}>重试</button></> : <><span className="chart-spinner" aria-hidden="true" />正在计算预测区间…</>}</div>}
      {trend && query.isFetching && <div className="chart-updating" role="status"><span className="chart-spinner" aria-hidden="true" />更新中…</div>}
      {trend && query.isError && <div className="chart-updating chart-update-error" role="status">刷新失败 <button type="button" onClick={() => { void query.refetch() }}>重试</button></div>}
    </ChartZoomSurface>
    <ChartZoomHint zoom={zoom} />
    <p className="card-footnote">线条与区间颜色随走势方向变化，区间深浅区分覆盖范围。区间来自历史重采样，尚未校准实际覆盖率。{trend && ' · ' + trend.samples + ' 天样本'}。
      日、周、月、年及总览视图都从当前期间开始给出整期预测；黑点是已记录部分，不代表最终值。历史缺记期间仅汇总已观察值。</p>
  </Card>
}
