import type { Balances, Observation } from './types'

export type AccountKey = keyof Balances
export const accountKeys = ['c1', 'c2', 'c3'] as const
export function shareTenths(balances: Balances): number[] {
  const total = accountKeys.reduce((sum, k) => sum + balances[k], 0)
  if (!total) return [0, 0, 0]
  const exact = accountKeys.map(k => balances[k] / total * 1000)
  const shares = exact.map(Math.floor)
  const order = exact.map((n, i) => ({ i, remainder: n - shares[i] }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i)
  const remaining = 1000 - shares.reduce((sum, n) => sum + n, 0)
  for (let i = 0; i < remaining; i++) shares[order[i].i]++
  return shares
}
export function accountObservations(rows: Observation[], key: AccountKey): Observation[] {
  return rows.map(r => ({ ...r, c3: r[key] }))
}
export function dailyAccountChange(rows: Observation[], key: AccountKey, date: string): number | null {
  const previousDate = new Date(Date.parse(date + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10)
  const current = rows.find(r => r.date === date), previous = rows.find(r => r.date === previousDate)
  return current && previous ? current[key] - previous[key] : null
}

// Sum observable day-to-day changes within the income cycle. Transfers remain included.
export function cycleAccountFlows(rows: Observation[], key: AccountKey, start: string, end: string, asOf: string) {
  let inflow = 0, outflow = 0, days = 0
  for (let i = 1; i < rows.length; i++) {
    const previous = rows[i - 1], current = rows[i]
    if (current.date < start || current.date >= end || current.date > asOf) continue
    if (Date.parse(current.date) - Date.parse(previous.date) !== 86400000) continue
    const delta = current[key] - previous[key]
    inflow += Math.max(0, delta); outflow += Math.max(0, -delta); days++
  }
  return days ? { inflow, outflow, days } : null
}
