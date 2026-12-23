'use strict';
const C = require('./calendar');
function change(last, base) {
  if (!last || !base || last.date === base.date) return null;
  const amount = last.balances.c3 - base.balances.c3;
  return { amount, percent: base.balances.c3 > 0 ? amount / base.balances.c3 : null,
    start: base.date, end: last.date, days: C.daysBetween(base.date, last.date) };
}
function build(state, date = C.today()) {
  const rows = state.observations.filter(r => r.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  const last = rows.at(-1);
  if (!last) return { latest: null, previous: null, month: null, year: null, recent: null, cumulative: null };
  const d = new Date(last.date + 'T00:00:00Z');
  const previousMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const monthBase = rows.filter(r => r.date.slice(0, 7) === previousMonth).at(-1);
  const year = d.getUTCFullYear() - 1, month = d.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const yearTarget = new Date(Date.UTC(year, month, Math.min(d.getUTCDate(), lastDay))).toISOString().slice(0, 10);
  function nearBefore(target, tolerance) {
    const r = rows.filter(x => x.date <= target).at(-1);
    return r && C.daysBetween(r.date, target) <= tolerance ? r : null;
  }
  const recent = change(last, nearBefore(C.addDays(last.date, -7), 3));
  return { latest: { date: last.date, balance: last.balances.c3 }, previous: change(last, rows.at(-2)),
    month: change(last, monthBase), year: change(last, nearBefore(yearTarget, 7)),
    recent: recent ? { ...recent, perDay: Math.round(recent.amount / recent.days) } : null,
    cumulative: change(last, rows[0]) };
}
module.exports = { build };
