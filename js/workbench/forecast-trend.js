'use strict';
const C = require('./calendar');
const { quantile, total } = require('./model');
const { dailySamples } = require('./forecast-brief');
const weekday = d => new Date(d + 'T00:00:00Z').getUTCDay();
function monthShift(d, n) {
  const x = new Date(d + 'T00:00:00Z');
  return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1)).toISOString().slice(0, 10);
}
function startOf(d, scale) {
  if (scale === 'day') return d;
  if (scale === 'week') return C.addDays(d, -((weekday(d) + 6) % 7));
  const x = new Date(d + 'T00:00:00Z');
  if (scale === 'year') return monthShift(d, -x.getUTCMonth());
  if (scale === 'quarter') return monthShift(d, -(x.getUTCMonth() % 3));
  return monthShift(d, 0);
}
function next(d, scale) {
  return scale === 'day' ? C.addDays(d, 1) : scale === 'week' ? C.addDays(d, 7)
    : monthShift(d, scale === 'year' ? 12 : scale === 'quarter' ? 3 : 1);
}
function historyStart(date, range, first) {
  if (range === 'all') return first || C.addDays(date, -30);
  if (range === '1w') return C.addDays(date, -7);
  const months = { '1m': 1, '3m': 3, '6m': 6, '1y': 12, '3y': 36, '5y': 60, '10y': 120 }[range];
  const d = new Date(date + 'T00:00:00Z');
  const firstDay = monthShift(date, -months);
  const lastDay = new Date(Date.parse(monthShift(firstDay, 1)) - 86400000).getUTCDate();
  return C.addDays(firstDay, Math.min(d.getUTCDate(), lastDay) - 1);
}
function build(state, date = C.today(), requestedScale = 'day', range = '1m') {
  if (!['day', 'week', 'month', 'year', 'overview'].includes(requestedScale) || !['1w', '1m', '3m', '6m', '1y', '3y', '5y', '10y', 'all'].includes(range))
    throw new Error('预测尺度或范围无效');
  const all = dailySamples(state, date, Infinity);
  const first = all[0]?.date;
  const scale = requestedScale === 'overview' && first && C.daysBetween(first, date) > 1095 ? 'year'
    : requestedScale === 'overview' && first && C.daysBetween(first, date) > 365 ? 'quarter'
    : requestedScale === 'overview' ? 'month' : requestedScale;
  const sample = all.slice(-180);
  const actual = new Map(all.map(r => [r.date, r.value]));
  const start = startOf(historyStart(date, range, first), scale);
  const current = startOf(date, scale);
  const todayRow = state.observations.find(r => r.date === date);
  const priorRow = state.observations.find(r => r.date === C.addDays(date, -1));
  const todayObserved = todayRow && priorRow && C.cycleAt(state, priorRow.date).start === C.cycleAt(state, date).start
    ? Math.max(0, total(priorRow.balances) - total(todayRow.balances)) : null;
  const horizon = { day: C.addDays(date, 15), week: C.addDays(current, 9 * 7),
    month: monthShift(date, 7), quarter: monthShift(current, 15), year: monthShift(current, 36) }[scale];
  const end = requestedScale === 'overview' ? monthShift(startOf(date, scale), scale === 'year' ? 36 : scale === 'quarter' ? 15 : 13) : horizon;
  const points = [];
  for (let p = start; p < end; p = next(p, scale)) {
    const stop = next(p, scale), days = C.daysBetween(p, stop);
    let sum = 0, count = 0;
    for (let d = p; d < stop && d < date; d = C.addDays(d, 1)) {
      if (actual.has(d)) { sum += actual.get(d); count++; }
    }
    points.push({ date: p, end: stop, actual: p < current && count ? sum : null, observed: sum,
      todayObserved: scale === 'day' && p === date ? todayObserved : null,
      currentObserved: p === current ? (scale === 'day' ? todayObserved : count ? sum : null) : null,
      observedDays: count, days, current: p === current, forecast: null });
  }
  if (sample.length < (scale === 'day' ? 3 : 7)) return { scale, points, samples: sample.length, asOf: date };
  const future = points.filter(p => p.date >= current);
  // Resample recent contiguous weeks. Preserve observed days in the current
  // period and impute missing days, including the unfinished current day.
  const blocks = sample.map((r, i) => ({ date: r.date, values: sample.slice(i, i + 7), weight: Math.pow(0.985, sample.length - 1 - i) }))
    .filter(b => b.values.length === 7 && C.addDays(b.date, 6) === b.values[6].date);
  function chooser(items) {
    let sum = 0;
    const cumulative = items.map(x => ({ x, end: sum += x.weight }));
    return random => {
      const target = random() * sum;
      let lo = 0, hi = cumulative.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cumulative[mid].end < target) lo = mid + 1; else hi = mid; }
      return cumulative[lo]?.x;
    };
  }
  const blockChoices = Array.from({ length: 7 }, (_, day) => chooser(blocks.filter(b => weekday(b.date) === day)));
  const singles = Array.from({ length: 7 }, (_, day) => chooser(sample.map((r, i) => ({
    value: r.value, weight: Math.pow(0.985, sample.length - 1 - i) * (weekday(r.date) === day ? 2.5 : 1) }))));
  const sequences = future.map(p => {
    const dates = [];
    for (let d = p.date; d < p.end; d = C.addDays(d, 1))
      dates.push({ day: weekday(d), known: d < date && actual.has(d) ? actual.get(d) : null });
    return dates;
  });
  let seed = Number(date.replace(/-/g, '')) >>> 0;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const draws = future.map(() => []);
  for (let sim = 0; sim < 400; sim++) {
    for (let i = 0; i < future.length; i++) {
      let sum = 0, block = null, offset = 7;
      for (const d of sequences[i]) {
        if (offset >= 7) { block = blockChoices[d.day](random); offset = 0; }
        const value = d.known ?? (block ? block.values[offset].value : singles[d.day](random).value);
        sum += value; offset++;
      }
      draws[i].push(sum);
    }
  }
  future.forEach((p, i) => {
    const q = n => Math.round(quantile(draws[i], n));
    p.forecast = { center: q(0.5), band25: [q(.375), q(.625)], band50: [q(.25), q(.75)],
      band75: [q(.125), q(.875)], band95: [q(.025), q(.975)] };
  });
  return { scale, points, samples: sample.length, asOf: date };
}
module.exports = { build, startOf, next };
