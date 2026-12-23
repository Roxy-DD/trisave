'use strict';

const DAY = 86400000;
const iso = d => d.toISOString().slice(0, 10);
function validDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
    && Number.isFinite(Date.parse(s + 'T00:00:00Z')) && iso(new Date(s + 'T00:00:00Z')) === s;
}
function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
function addDays(s, n) { return iso(new Date(Date.parse(s + 'T00:00:00Z') + n * DAY)); }
function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / DAY); }
function anchor(year, month, day) {
  const first = new Date(Date.UTC(year, month, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day, last))));
}
function nextAnchor(start, day) {
  const d = new Date(start + 'T00:00:00Z');
  const a = anchor(d.getUTCFullYear(), d.getUTCMonth(), day);
  return a > start ? a : anchor(d.getUTCFullYear(), d.getUTCMonth() + 1, day);
}
function bounds(date, day = 1) {
  if (!validDate(date) || !Number.isInteger(day) || day < 1 || day > 31) throw new Error('日期或周期设置无效');
  const d = new Date(date + 'T00:00:00Z');
  let start = anchor(d.getUTCFullYear(), d.getUTCMonth(), day);
  if (start > date) start = anchor(d.getUTCFullYear(), d.getUTCMonth() - 1, day);
  return { start, end: nextAnchor(start, day) }; // end is exclusive
}
function cycleAt(state, date) {
  if (!validDate(date)) throw new Error('日期无效');
  const cycles = [...state.cycles].sort((a, b) => a.start.localeCompare(b.start));
  const existing = cycles.find(c => c.start <= date && date < c.end);
  if (existing) return { start: existing.start, end: existing.end };
  const prior = cycles.filter(c => c.end <= date).at(-1);
  if (!prior) return bounds(date, state.settings.cycleDay);
  let start = prior.end, end = nextAnchor(start, state.settings.cycleDay);
  while (end <= date) { start = end; end = nextAnchor(start, state.settings.cycleDay); }
  return { start, end };
}
module.exports = { validDate, today, addDays, daysBetween, bounds, nextAnchor, cycleAt };
