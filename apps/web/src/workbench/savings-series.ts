import type { Observation } from './types'

export const periods = [
  ['1w', '近一周', 0, 7], ['1m', '近1个月', 1, 0], ['3m', '近3个月', 3, 0],
  ['6m', '近6个月', 6, 0], ['1y', '近1年', 12, 0], ['2y', '近2年', 24, 0],
  ['3y', '近3年', 36, 0], ['5y', '近5年', 60, 0], ['10y', '近10年', 120, 0],
  ['ytd', '今年以来', 0, 0], ['all', '自记录以来', 0, 0],
] as const
export type Period = typeof periods[number][0]
const day = 86400000
const stamp = (s: string) => Date.parse(s + 'T00:00:00Z')
export function monthlySavings(observations: Observation[]) {
  const rows = [...observations].sort((a, b) => a.date.localeCompare(b.date))
  const byDate = new Map(rows.map(r => [r.date, r]))
  const months = [...new Set(rows.map(r => r.date.slice(0, 7)))]
  return months.map(month => {
    const first = month + '-01', before = new Date(stamp(first) - day).toISOString().slice(0, 10)
    const next = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10)
    const end = new Date(stamp(next) - day).toISOString().slice(0, 10)
    const inMonth = rows.filter(r => r.date >= first && r.date <= end)
    const start = byDate.get(before) || inMonth[0], last = inMonth.at(-1)!
    return { month, start: start.date, end: last.date, amount: last.c3 - start.c3,
      complete: start.date === before && last.date === end }
  })
}
function targetDate(end: string, period: Period): string | null {
  if (period === 'all') return null
  if (period === 'ytd') return end.slice(0, 4) + '-01-01'
  const [, , months, days] = periods.find(p => p[0] === period)!
  const d = new Date(stamp(end))
  if (days) return new Date(d.getTime() - days * day).toISOString().slice(0, 10)
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months, 1))
  const max = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(d.getUTCDate(), max))
  return first.toISOString().slice(0, 10)
}
export function savingsSeries(observations: Observation[], period: Period) {
  const rows = [...observations].sort((a, b) => a.date.localeCompare(b.date))
  const last = rows.at(-1)
  if (!last) return null
  const target = targetDate(last.date, period)
  const base = target == null ? rows[0] : rows.filter(r => r.date <= target).at(-1)
  // Avoid presenting a short or very sparse history as a full-period result.
  const tolerance = period === '1w' ? 2 : period === '1m' || period === 'ytd' ? 5 : 14
  if (!base || (target && (stamp(target) - stamp(base.date)) / day > tolerance)) return null
  const selected = rows.filter(r => r.date >= base.date)
  let peak = base, worst = 0, peakDate = base.date, troughDate = base.date, peakBalance = base.c3
  const points = selected.map(r => {
    if (r.c3 >= peak.c3) peak = r
    const drawdown = peak.c3 > 0 ? (r.c3 / peak.c3 - 1) * 100 : 0
    if (drawdown < worst) {
      worst = drawdown; peakDate = peak.date; troughDate = r.date; peakBalance = peak.c3
    }
    return { date: r.date, time: stamp(r.date), balance: r.c3, change: r.c3 - base.c3,
      growth: base.c3 > 0 ? (r.c3 / base.c3 - 1) * 100 : null, drawdown }
  })
  const recovered = worst < 0 ? selected.find(r => r.date > troughDate && r.c3 >= peakBalance) : null
  return { start: base.date, end: last.date, points, growth: points.at(-1)?.growth ?? null,
    amount: last.c3 - base.c3, maxDrawdown: worst, peakDate, troughDate,
    recovered: recovered?.date ?? null,
    recoveryDays: recovered ? (stamp(recovered.date) - stamp(troughDate)) / day : null }
}
