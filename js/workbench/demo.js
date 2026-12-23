'use strict';
const C = require('./calendar');
const M = require('./model');

// Deterministic synthetic scenarios. Values are cents and are never taken
// from a real workspace. Missing observations are omitted after simulation.
function create() {
  let seed = 20261223;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const between = (a, b) => Math.round((a + random() * (b - a)) * 100);
  const current = C.bounds(C.today(), 1);
  const starts = [current.start];
  for (let i = 0; i < 10; i++) starts.unshift(C.bounds(C.addDays(starts[0], -1), 1).start);
  const incomes = [4800, 9200, 6100, 13500, 4200, 7800, 10400, 5700, 15800, 6900, 8600];
  const state = { schemaVersion: 2, revision: 0, fixtureVersion: 'stress-2',
    settings: { cycleDay: 1, theme: 'system', cardFrost: 16, cardTypes: { c1: 'II', c2: 'I', c3: 'I' } },
    engine: 'adaptive-1', engineMode: 'auto', cycles: [], observations: [], widgets: [] };
  let balances = { c1: 0, c2: 0, c3: 1800000 };
  state.observations.push({ date: C.addDays(starts[0], -1), balances: { ...balances } });
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i], end = C.nextAnchor(start, 1), income = incomes[i] * 100;
    const result = M.recommend('adaptive-1', { state, income, start, end });
    state.cycles.push({ start, end, income, plan: result.plan, forecast: result.forecast, evidence: result.evidence,
      engine: 'adaptive-1', engineVersion: '1.0.0', createdOn: start, createdAt: start + 'T00:00:00Z' });
    balances.c1 += result.plan.c1; balances.c2 += result.plan.c2; balances.c3 += result.plan.c3;
    const days = C.daysBetween(start, end), currentCycle = i === starts.length - 1;
    for (let day = 1; day <= days; day++) {
      const date = C.addDays(start, day - 1);
      if (date > C.today()) break;
      const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
      let spend = random() < 0.20 ? 0 : between(18, weekday === 0 || weekday === 6 ? 185 : 95);
      // Intermittent rent, an occasional large purchase and irregular income.
      if ([0, 1, 2, 4, 6, 7, 9].includes(i) && day === 3) spend += between(650, 1750);
      if (day === 12 && [1, 4, 6, 8].includes(i)) spend += between(700, 2300);
      if (day === 19 && [0, 3, 7, 9].includes(i)) balances.c1 += between(120, 850);
      // Exercise both top-up paths and direct card 3 spending.
      if (day === 10 && i % 3 === 0) {
        const top = Math.min(balances.c3, between(180, 450));
        balances.c3 -= top; balances.c1 += top;
      }
      if (day === 17 && i % 3 === 1) {
        const top = Math.min(balances.c3, between(350, 900));
        balances.c3 -= top; balances.c2 += top;
      }
      if (day === 23 && i % 3 === 2) balances.c3 -= Math.min(balances.c3, between(250, 1100));
      const preferred = day % 5 === 0 || spend > 50000 ? 'c2' : 'c1';
      const other = preferred === 'c1' ? 'c2' : 'c1';
      const first = Math.min(balances[preferred], spend);
      balances[preferred] -= first; spend -= first;
      const second = Math.min(balances[other], spend);
      balances[other] -= second; spend -= second;
      balances.c3 -= Math.min(balances.c3, spend);
      if (!currentCycle && day === days) {
        balances.c3 += balances.c1 + balances.c2; balances.c1 = 0; balances.c2 = 0;
      }
      // Keep exact period boundaries while leaving realistic gaps in between.
      const missing = day !== days && day > 1 && ((i === 2 && day >= 14 && day <= 17) || random() < 0.08);
      if (!missing) state.observations.push({ date, balances: { ...balances } });
    }
  }
  return state;
}
module.exports = { create };
