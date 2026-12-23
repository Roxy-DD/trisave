export type Balances = { c1: number; c2: number; c3: number }
export type CardTypes = Record<keyof Balances, 'I' | 'II'>
export type AccountProfile = { name: string; bank: string; last4?: string; image: string | null; themeColor?: string | null; useDefaultArt?: boolean }
export type AccountProfiles = Record<keyof Balances, AccountProfile>
export type SavingsChange = { amount: number; percent: number | null; start: string; end: string; days: number }
export type SavingsPerformance = {
  latest: { date: string; balance: number } | null; previous: SavingsChange | null; month: SavingsChange | null
  year: SavingsChange | null; recent: (SavingsChange & { perDay: number }) | null; cumulative: SavingsChange | null
}
export type Observation = Balances & { date: string; total: number; netChange: number | null; previousDate: string | null }
export type Bounds = { start: string; end: string }
export type Forecast = Bounds & {
  target: string; center: number; low80: number; high80: number; low95: number; high95: number
  samples: number; calibrationSamples: number; calibrated80: boolean; calibrated95: boolean; note: string
}
export type Score = { start: string; actual: number; center: number; error: number; hit80: boolean; hit95: boolean }
export type Cycle = Bounds & {
  income: number; plan: Balances; forecast: Forecast; engine: string; engineVersion: string
  evidence: { cycles: number; budgetFraction: number; card2Share: number; method: string }
  actual: { net: number; residual: number; c3Change: number; liquidity: number } | null
  score: Score | null
}
export type Widget = { id: string; title: string; type: 'table' | 'line' | 'bar' | 'metric'; source: 'observations' | 'cycles' | 'scores'; fields: string[] }
export type Engine = { id: string; version: string; label: string; samples?: number; mae?: number | null; coverage80?: number | null }
export type Estimate = { center: number; low: number | null; high: number | null; samples: number; quality: 'low' | 'exploratory' | 'known' }
export type AdviceNote = { id: string; title: string; text: string; category: string; source: string; createdAt: string }
export type ModelReliability = { level: 'good' | 'fair' | 'low' | 'unknown'; label: string; facts: string; summary: string; samples: number; coverage80: number | null; coverage95: number | null; mae: number | null }
export type ForecastBrief = {
  asOf: string; sampleDays: number
  days: { date: string; actual: number | null; todayObserved?: number | null; forecast: Estimate | null }[]
  tomorrow: Estimate | null; dayAfter: Estimate | null
  nextMonth: { start: string; end: string; spending: Estimate | null; income: Estimate | null }
}
export type State = {
  schemaVersion: 2; revision: number; settings: { cycleDay: number; theme: 'system' | 'light' | 'dark'; cardFrost?: number; cardTypes?: CardTypes; accountProfiles?: AccountProfiles }
  engine: string; engineMode: 'auto' | 'manual'; cycles: Cycle[]
  observations: { date: string; balances: Balances }[]; widgets: Widget[]; advice?: AdviceNote[]; isDemo?: boolean
}
export type Report = {
  currentBounds: Bounds; nextBounds: Bounds; current: Cycle | null; last: Observation | null; previous: Observation | null
  cycles: Cycle[]; observations: Observation[]; scores: Score[]
  signals: { kind: string; title?: string; text: string; action?: string; confidence?: 'high' | 'medium' | 'low' }[]
  advice: AdviceNote[]; modelReliability: ModelReliability
  coverage80: number | null; coverage95: number | null; mae: number | null
  engines: Engine[]; comparison: Engine[]
  cardTypes: CardTypes
  accountProfiles: AccountProfiles
  savingsPerformance: SavingsPerformance
  forecastBrief: ForecastBrief
  movements: { date: string; previousDate: string; draw: number; toC1: number; toC2: number; unmatched: number }[]
}
export type Workspace = { mode: 'development' | 'production'; scenario?: 'workspace' | 'stress'; state: State; report: Report }
export const DEFAULT_CARD_FROST = 16
export const MAX_CARD_FROST = 32
export function cardFrostValue(value?: number) {
  return value != null && Number.isInteger(value) && value >= 0 && value <= MAX_CARD_FROST ? value : DEFAULT_CARD_FROST
}
export const money = (cents: number | null | undefined, digits = 2) =>
  cents == null ? '—' : (cents / 100).toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
export const percent = (n: number | null | undefined) => n == null ? '—' : (n * 100).toFixed(1) + '%'
export const dayBefore = (s: string) => new Date(Date.parse(s + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10)
export const localToday = () => {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}
