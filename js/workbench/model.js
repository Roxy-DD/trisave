'use strict';
const { addDays, daysBetween } = require('./calendar');

const total = b => b.c1 + b.c2 + b.c3;
const pool = b => b.c1 + b.c2;
// A matched change is only a possible transfer. Other inflows and outflows
// between observations can produce the same balances.
function movement(previous, current) {
  const draw = Math.max(0, previous.c3 - current.c3);
  const rise1 = Math.max(0, current.c1 - previous.c1);
  const rise2 = Math.max(0, current.c2 - previous.c2);
  const matched = Math.min(draw, rise1 + rise2);
  const toC1 = rise1 + rise2 ? Math.round(matched * rise1 / (rise1 + rise2)) : 0;
  return { draw, toC1, toC2: matched - toC1, unmatched: draw - matched };
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function quantile(values, p) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const x = (s.length - 1) * clamp(p, 0, 1), i = Math.floor(x);
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (x - i);
}
function observationsIn(state, cycle) {
  return state.observations.filter(o => o.date >= cycle.start && o.date < cycle.end)
    .sort((a, b) => a.date.localeCompare(b.date));
}
function before(state, start) {
  return state.observations.filter(o => o.date < start).sort((a, b) => a.date.localeCompare(b.date)).at(-1) || null;
}
function outcome(state, cycle) {
  const first = before(state, cycle.start);
  const rows = observationsIn(state, cycle);
  const last = rows.at(-1);
  // Exact boundary observations are required for scoring a cycle.
  if (!first || first.date !== addDays(cycle.start, -1) || !last || last.date !== addDays(cycle.end, -1)) return null;
  const minPool = Math.min(...rows.map(r => pool(r.balances)));
  return {
    net: total(last.balances) - total(first.balances),
    residual: total(last.balances) - total(first.balances) - cycle.income,
    c3Change: last.balances.c3 - first.balances.c3,
    liquidity: Math.max(0, cycle.plan.c1 + cycle.plan.c2 - minPool),
  };
}
function training(state, cutoff) {
  return state.cycles.filter(c => c.end <= cutoff).sort((a, b) => a.start.localeCompare(b.start)).flatMap(c => {
    const rows = observationsIn(state, c);
    if (!rows.length || !(c.income > 0)) return [];
    // A closing sweep can make the consumption cards zero without spending.
    // Exclude a matching transfer into card 3 from the liquidity estimate.
    const usable = rows.filter((r, i) => {
      if (!i) return true;
      const prev = rows[i - 1].balances;
      const moved = pool(prev) - pool(r.balances);
      return !(moved > 0 && r.balances.c3 - prev.c3 >= moved - 1);
    });
    let replenished = 0;
    const adjusted = rows.map((r, i) => {
      if (i) {
        const move = movement(rows[i - 1].balances, r.balances);
        replenished += move.toC1 + move.toC2;
      }
      return { row: r, effectivePool: pool(r.balances) - replenished };
    });
    const minPool = Math.min(...adjusted.filter(x => usable.includes(x.row)).map(x => x.effectivePool));
    const plannedPool = c.plan.c1 + c.plan.c2;
    return [{ cycle: c, result: outcome(state, c), liquidity: Math.max(0, plannedPool - minPool),
      card2Draw: rows.slice(1).reduce((s, r, i) => s + Math.max(0, rows[i].balances.c2 - r.balances.c2), 0),
      card1Draw: rows.slice(1).reduce((s, r, i) => s + Math.max(0, rows[i].balances.c1 - r.balances.c1), 0) }];
  });
}

// Plugin contract: { id, version, label, recommend(context) }.
// All amounts are integer cents. Plugins return allocations and a forecast.
const engines = new Map();
function registerEngine(engine) {
  if (!engine || !/^[a-z][a-z0-9-]*$/.test(engine.id) || !engine.version || typeof engine.recommend !== 'function')
    throw new Error('模型插件格式无效');
  if (engines.has(engine.id)) throw new Error('模型已注册');
  engines.set(engine.id, engine);
}
function getEngine(id) {
  const e = engines.get(id);
  if (!e) throw new Error('模型版本不可用');
  return e;
}
function adaptive(context, recency) {
  const { state, income, start, end } = context;
  const samples = training(state, start);
  const weights = samples.map((_, i) => Math.pow(recency, samples.length - 1 - i));
  const needs = samples.map(s => clamp(s.liquidity / s.cycle.income, 0, 1));
  // Retain a prior until enough observed cycles exist. The reserve is an estimate
  // of observed net drawdown, not a reconstructed spending total.
  const distribution = needs.map((value, i) => ({ value, weight: weights[i] }));
  for (const [value, weight] of [[0.4, 0.2], [0.65, 1.6], [0.85, 0.2]]) distribution.push({ value, weight });
  // Minimize the estimated opportunity cost of idle funds plus a larger
  // penalty for a liquidity shortfall. This does not estimate causal effects.
  const candidates = [...new Set([0.05, 1, ...distribution.map(d => clamp(d.value, 0.05, 1))])];
  const loss = f => distribution.reduce((s, d) =>
    s + d.weight * (Math.max(0, f - d.value) + 6 * Math.max(0, d.value - f)), 0);
  const ranked = candidates.map(f => ({ fraction: f, loss: loss(f) })).sort((a, b) => a.loss - b.loss || a.fraction - b.fraction);
  const fraction = ranked[0].fraction;
  const budget = clamp(Math.round(income * fraction), 1, income);
  const draws1 = samples.reduce((s, r, i) => s + r.card1Draw * weights[i], 0);
  const draws2 = samples.reduce((s, r, i) => s + r.card2Draw * weights[i], 0);
  const priorAmount = Math.max(1, income * 0.2);
  const share2 = clamp((draws2 + priorAmount * 0.2) / (draws1 + draws2 + priorAmount), 0, 0.6);
  const c2 = Math.min(budget - 1, Math.round(budget * share2));
  const plan = { c1: budget - c2, c2, c3: income - budget };
  return { plan, forecast: forecast(state, income, start, end, samples, weights, recency),
    evidence: { cycles: samples.length, budgetFraction: fraction, card2Share: share2,
      alternatives: ranked.slice(0, 3).map(r => ({ budget: Math.round(income * r.fraction), loss: r.loss })),
      method: '对历史消费卡净回撤与冷启动先验计算资金闲置及不足的加权损失，选择损失最低的预算。卡间比例参考余额下降。无法从余额识别真实消费或证明分配的因果效果。' } };
}
function forecast(state, income, start, end, samples, weights, recency) {
  const valid = samples.map((s, i) => ({ result: s.result, income: s.cycle.income, weight: weights[i] }))
    .filter(s => s.result);
  function centerFor(amount, rows) {
    let sum = -0.45 * 2, weight = 2;
    for (const s of rows) { sum += (s.result.residual / s.income) * s.weight; weight += s.weight; }
    return Math.round(amount * (1 + sum / weight));
  }
  const center = centerFor(income, valid);
  // Walk-forward errors use only the observations available before each sample.
  const errors = valid.slice(2).map((s, i) => {
    const prior = valid.slice(0, i + 2).map((p, j) => ({ ...p, weight: Math.pow(recency, i + 1 - j) }));
    return Math.abs(s.result.net - centerFor(s.income, prior)) / s.income;
  }).sort((a, b) => a - b);
  function width(level, min, fallback) {
    if (errors.length < min) return income * fallback;
    return income * errors[Math.min(errors.length - 1, Math.ceil((errors.length + 1) * level) - 1)];
  }
  const width80 = width(0.8, 8, 0.45);
  const width95 = Math.max(width80, width(0.95, 19, 0.75));
  return { target: 'total-balance-change', center, low80: Math.round(center - width80), high80: Math.round(center + width80),
    low95: Math.round(center - width95), high95: Math.round(center + width95),
    samples: valid.length, calibrationSamples: errors.length,
    calibrated80: errors.length >= 8, calibrated95: errors.length >= 19, start, end,
    note: '预测三卡合计余额净变化，包含未知日常资金流。区间使用逐期误差校准；样本不足时使用宽范围先验。覆盖率不保证。' };
}
require('./engines')({ registerEngine, adaptive });
// Round all three shares to whole yuan, preserving the exact input total.
function roundPlan(plan, income) {
  if (!Number.isSafeInteger(income) || income < 100 || income % 100 !== 0)
    throw new Error('分配资金须为至少 1 元的整数金额');
  const keys = ['c1', 'c2', 'c3'];
  const units = Object.fromEntries(keys.map(k => [k, Math.round(plan[k] / 100)]));
  units.c1 = Math.max(1, units.c1);
  let remaining = income / 100 - keys.reduce((sum, k) => sum + units[k], 0);
  while (remaining !== 0) {
    const direction = Math.sign(remaining);
    const eligible = keys.filter(k => direction > 0 || units[k] > (k === 'c1' ? 1 : 0));
    const ordered = eligible.sort((a, b) =>
      direction * ((plan[b] / 100 - units[b]) - (plan[a] / 100 - units[a])) || keys.indexOf(a) - keys.indexOf(b));
    units[ordered[0]] += direction;
    remaining -= direction;
  }
  return Object.fromEntries(keys.map(k => [k, units[k] * 100]));
}
function recommend(id, context) {
  const result = getEngine(id).recommend(context);
  const p = result.plan;
  if (!p || !['c1', 'c2', 'c3'].every(k => Number.isSafeInteger(p[k]) && p[k] >= 0)
    || p.c1 < 1 || total(p) !== context.income) throw new Error('模型分配结果不符合三卡规则');
  return { ...result, plan: roundPlan(p, context.income) };
}
module.exports = { total, pool, movement, quantile, roundPlan, observationsIn, before, outcome, training, registerEngine, getEngine,
  listEngines: () => [...engines.values()].map(({ id, version, label }) => ({ id, version, label })), recommend };
