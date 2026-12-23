'use strict';
const C = require('./calendar');
const { total, quantile } = require('./model');

const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();
function monthAfter(date) {
  const d = new Date(date + 'T00:00:00Z');
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
}
function weightedQuantile(rows, p) {
  const sorted = [...rows].sort((a, b) => a.value - b.value);
  const target = sorted.reduce((s, r) => s + r.weight, 0) * p;
  let weight = 0;
  for (const r of sorted) { weight += r.weight; if (weight >= target) return r.value; }
  return sorted.at(-1)?.value ?? null;
}
// Balances reveal net flows. Negative changes are a spending proxy only when
// unrecorded inflows are absent. Never interpret transfers between cards as spending.
function dailySamples(state, date, limit = 90) {
  const rows = [...state.observations].filter(r => r.date < date).sort((a, b) => a.date.localeCompare(b.date));
  return rows.slice(1).flatMap((r, i) => {
    const previous = rows[i];
    if (C.addDays(previous.date, 1) !== r.date
      || C.cycleAt(state, previous.date).start !== C.cycleAt(state, r.date).start) return [];
    return [{ date: r.date, value: Math.max(0, total(previous.balances) - total(r.balances)) }];
  }).slice(-limit);
}
function dailyEstimate(samples, date) {
  if (samples.length < 3) return null;
  const weighted = samples.map((r, i) => ({ ...r, weight: Math.pow(0.985, samples.length - 1 - i) * (weekday(r.date) === weekday(date) ? 2.5 : 1) }));
  const weight = weighted.reduce((s, r) => s + r.weight, 0);
  return { center: Math.round(weighted.reduce((s, r) => s + r.value * r.weight, 0) / weight),
    low: Math.round(weightedQuantile(weighted, 0.1)), high: Math.round(weightedQuantile(weighted, 0.9)),
    samples: samples.length, quality: samples.length < 14 ? 'low' : 'exploratory' };
}
function monthSpending(samples, start, days) {
  if (samples.length < 7) return null;
  // Resample contiguous blocks where possible to retain multi-day variation.
  // The deterministic seed keeps the display stable across refreshes.
  let seed = Number(start.replace(/-/g, '')) >>> 0;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const blocks = samples.map((r, i) => ({ day: weekday(r.date), values: samples.slice(i, i + 7) }))
    .filter(b => b.values.length === 7 && C.addDays(b.values[0].date, 6) === b.values[6].date);
  const totals = [];
  for (let simulation = 0; simulation < 500; simulation++) {
    let amount = 0;
    for (let offset = 0; offset < days;) {
      const target = weekday(C.addDays(start, offset));
      const matching = blocks.filter(b => b.day === target);
      const choices = matching.length ? matching : blocks;
      if (choices.length) {
        const block = choices[Math.floor(random() * choices.length)].values;
        const count = Math.min(7, days - offset);
        for (let j = 0; j < count; j++) amount += block[j].value;
        offset += count;
      } else {
        amount += samples[Math.floor(random() * samples.length)].value; offset++;
      }
    }
    totals.push(amount);
  }
  return { center: Math.round(quantile(totals, 0.5)), low: Math.round(quantile(totals, 0.1)),
    high: Math.round(quantile(totals, 0.9)), samples: samples.length, quality: samples.length < 30 ? 'low' : 'exploratory' };
}
function incomeEstimate(state, date, start, end) {
  const known = state.cycles.filter(c => c.start >= start && c.start < end && (!c.createdOn || c.createdOn <= date));
  if (known.length) {
    const amount = known.reduce((s, c) => s + c.income, 0);
    return { center: amount, low: amount, high: amount, samples: known.length, quality: 'known' };
  }
  const past = state.cycles.filter(c => c.start <= date && (!c.createdOn || c.createdOn <= date))
    .sort((a, b) => a.start.localeCompare(b.start)).slice(-12).map(c => c.income);
  if (!past.length) return null;
  return { center: Math.round(quantile(past, 0.5)), low: past.length >= 3 ? Math.round(quantile(past, 0.1)) : null,
    high: past.length >= 3 ? Math.round(quantile(past, 0.9)) : null, samples: past.length,
    quality: past.length < 4 ? 'low' : 'exploratory' };
}
function build(state, date = C.today()) {
  const samples = dailySamples(state, date);
  const start = monthAfter(date), end = monthAfter(start);
  const history = new Map(samples.map(s => [s.date, s.value]));
  const todayRow = state.observations.find(r => r.date === date);
  const priorRow = state.observations.find(r => r.date === C.addDays(date, -1));
  const todayObserved = todayRow && priorRow && C.cycleAt(state, priorRow.date).start === C.cycleAt(state, date).start
    ? Math.max(0, total(priorRow.balances) - total(todayRow.balances)) : null;
  const days = [];
  for (let i = -7; i <= 14; i++) {
    const day = C.addDays(date, i);
    days.push({ date: day, actual: history.get(day) ?? null, todayObserved: i === 0 ? todayObserved : null,
      forecast: i >= 0 ? dailyEstimate(samples, day) : null });
  }
  return { asOf: date, sampleDays: samples.length, days, tomorrow: days.find(d => d.date === C.addDays(date, 1))?.forecast || null,
    dayAfter: days.find(d => d.date === C.addDays(date, 2))?.forecast || null,
    nextMonth: { start, end, spending: monthSpending(samples, start, C.daysBetween(start, end)),
      income: incomeEstimate(state, date, start, end) } };
}
module.exports = { build, dailySamples, dailyEstimate };
