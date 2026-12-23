import test from 'node:test'
import assert from 'node:assert/strict'
import { savingsSeries, monthlySavings } from '../apps/web/src/workbench/savings-series.ts'
import { directionStops } from '../apps/web/src/workbench/chart-direction.ts'
import { accountObservations, dailyAccountChange, cycleAccountFlows } from '../apps/web/src/workbench/account-series.ts'

test('cycle flows sum consecutive daily changes and exclude gaps and other cycles', () => {
  const data = rows([['2025-12-31', 100], ['2026-01-01', 150], ['2026-01-02', 120],
    ['2026-01-04', 500], ['2026-01-05', 520], ['2026-02-01', 700]])
  assert.deepEqual(cycleAccountFlows(data, 'c3', '2026-01-01', '2026-02-01', '2026-01-05'),
    { inflow: 70, outflow: 30, days: 3 })
  assert.equal(cycleAccountFlows(data, 'c3', '2026-03-01', '2026-04-01', '2026-03-10'), null)
})

const rows = entries => entries.map(([date, c3]) => ({ date, c1: 0, c2: 0, c3, total: c3, netChange: null, previousDate: null }))
test('monthly accumulation uses boundary balances and labels partial months', () => {
  const result = monthlySavings(rows([['2026-01-15', 100], ['2026-01-31', 150],
    ['2026-02-01', 160], ['2026-02-28', 200], ['2026-03-05', 180]]))
  assert.deepEqual(result.map(m => [m.month, m.amount, m.complete]),
    [['2026-01', 50, false], ['2026-02', 50, true], ['2026-03', -20, false]])
})
test('growth, maximum drawdown and recovery use recorded balances', () => {
  const s = savingsSeries(rows([['2026-01-01', 10000], ['2026-01-02', 12000],
    ['2026-01-03', 9000], ['2026-01-06', 12000], ['2026-01-07', 13000]]), 'all')
  assert.ok(Math.abs(s.growth - 30) < 1e-8)
  assert.equal(s.amount, 3000)
  assert.ok(Math.abs(s.maxDrawdown + 25) < 1e-8)
  assert.equal(s.peakDate, '2026-01-02')
  assert.equal(s.troughDate, '2026-01-03')
  assert.equal(s.recovered, '2026-01-06')
  assert.equal(s.recoveryDays, 3)
})
test('calendar month clamps month end and incomplete periods remain unavailable', () => {
  const data = rows([['2026-02-28', 10000], ['2026-03-31', 11000]])
  assert.equal(savingsSeries(data, '1m').start, '2026-02-28')
  assert.equal(savingsSeries(data, '1y'), null)
  assert.equal(savingsSeries(rows([['2026-01-01', 100], ['2026-06-01', 200]]), '1m'), null)
})
test('zero starting balance has no percentage and an unrecovered decline is identified', () => {
  const s = savingsSeries(rows([['2026-01-01', 0], ['2026-01-02', 100], ['2026-01-03', 50]]), 'all')
  assert.equal(s.growth, null)
  assert.deepEqual(s.points.map(p => p.change), [0, 100, 50])
  assert.equal(s.maxDrawdown, -50)
  assert.equal(s.recovered, null)
  assert.equal(savingsSeries([], 'all'), null)
})
test('chart color stops follow segment direction and elapsed time', () => {
  assert.deepEqual(directionStops([{ x: 0, value: 10 }, { x: 2, value: 15 }, { x: 8, value: 12 }, { x: 10, value: 12 }]), [
    { offset: 0, direction: 'up' }, { offset: 0.2, direction: 'up' },
    { offset: 0.2, direction: 'down' }, { offset: 0.8, direction: 'down' },
    { offset: 0.8, direction: 'flat' }, { offset: 1, direction: 'flat' },
  ])
  assert.equal(directionStops([{ x: 0, value: null }])[0].direction, 'flat')
})
test('each account has its own history and daily net requires adjacent dates', () => {
  const data = [
    { date: '2026-01-01', c1: 100, c2: 200, c3: 300 },
    { date: '2026-01-02', c1: 80, c2: 250, c3: 300 },
    { date: '2026-01-04', c1: 90, c2: 250, c3: 310 },
  ]
  assert.equal(dailyAccountChange(data, 'c1', '2026-01-02'), -20)
  assert.equal(dailyAccountChange(data, 'c2', '2026-01-02'), 50)
  assert.equal(dailyAccountChange(data, 'c3', '2026-01-02'), 0)
  assert.equal(dailyAccountChange(data, 'c1', '2026-01-04'), null)
  assert.deepEqual(accountObservations(data, 'c2').map(r => r.c3), [200, 250, 250])
})
