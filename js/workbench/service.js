'use strict';
const storage = require('./storage');
const C = require('./calendar');
const M = require('./model');
const accounts = require('./accounts');

const defaultCardTypes = () => ({ c1: 'II', c2: 'I', c3: 'I' });
const defaultCardFrost = 16;
const adviceCategories = ['消费', '预算', '储蓄', '风险', '综合'];
const maxAdvice = 4;
const empty = () => ({ schemaVersion: 2, revision: 0, settings: { cycleDay: 1, theme: 'system', cardFrost: defaultCardFrost, cardTypes: defaultCardTypes(), accountProfiles: accounts.defaults() },
  engine: 'adaptive-1', engineMode: 'auto', cycles: [], observations: [], widgets: [], advice: [] });
const keys = ['c1', 'c2', 'c3'];
function cents(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 1e12) throw new Error('金额必须是有效的非负数');
  return Math.round(n * 100);
}
function yuan(n, digits = 0) {
  return '¥' + (n / 100).toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function read() { return storage.read(empty); }
function validateWidget(w) {
  const sources = { observations: ['date', 'c1', 'c2', 'c3', 'total', 'netChange'],
    cycles: ['start', 'income', 'c1', 'c2', 'c3', 'net'], scores: ['start', 'actual', 'center', 'hit80', 'hit95'] };
  if (!w || !['table', 'line', 'bar', 'metric'].includes(w.type) || !sources[w.source]
    || typeof w.title !== 'string' || !w.title.trim() || w.title.length > 80
    || !Array.isArray(w.fields) || !w.fields.length || w.fields.length > 6
    || w.fields.some(f => !sources[w.source].includes(f))) throw new Error('图表配置无效');
  return { id: String(w.id || '').slice(0, 60), title: w.title.trim(), type: w.type, source: w.source, fields: [...new Set(w.fields)] };
}
function adviceText(value, max, label) {
  if (typeof value !== 'string') throw new Error(label + '无效');
  const text = value.trim();
  if (!text || text.length > max) throw new Error(label + '无效');
  return text;
}
function normalizeSavedAdvice(list) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.length > maxAdvice) throw new Error('备份中的 AI 建议无效');
  const ids = new Set();
  return list.map((note, i) => {
    if (!note || typeof note !== 'object' || typeof note.id !== 'string' || !note.id.trim() || note.id.length > 80 || ids.has(note.id))
      throw new Error('备份中的 AI 建议无效');
    ids.add(note.id);
    const title = note.title === undefined ? '分析建议' : adviceText(note.title, 60, '备份中的 AI 建议');
    if (note.category !== undefined && !adviceCategories.includes(note.category)) throw new Error('备份中的 AI 建议无效');
    const source = note.source === undefined ? 'AI' : adviceText(note.source, 40, '备份中的 AI 建议');
    if (typeof note.createdAt !== 'string' || Number.isNaN(Date.parse(note.createdAt))) throw new Error('备份中的 AI 建议无效');
    return { id: note.id, title, text: adviceText(note.text, 600, '备份中的 AI 建议'), category: note.category || '综合', source, createdAt: note.createdAt };
  });
}
function newAdvice(items) {
  if (!Array.isArray(items) || !items.length || items.length > 5) throw new Error('每次请提交 1 至 5 条 AI 建议');
  return items.map(item => {
    if (!item || typeof item !== 'object') throw new Error('AI 建议格式无效');
    const title = item.title === undefined ? '分析建议' : adviceText(item.title, 40, 'AI 建议标题');
    if (item.category !== undefined && !adviceCategories.includes(item.category)) throw new Error('AI 建议类别须为 ' + adviceCategories.join('、'));
    const source = item.source === undefined ? 'AI' : adviceText(item.source, 30, 'AI 建议来源');
    return { id: 'advice-' + crypto.randomUUID(), title, text: adviceText(item.text, 160, 'AI 建议内容'), category: item.category || '综合', source, createdAt: new Date().toISOString() };
  });
}
function validateBackup(input) {
  if (!input || input.schemaVersion !== 2 || !Array.isArray(input.cycles) || !Array.isArray(input.observations)
    || !Array.isArray(input.widgets) || !Number.isInteger(input.settings?.cycleDay)
    || input.settings.cycleDay < 1 || input.settings.cycleDay > 31) throw new Error('备份格式或版本不支持');
  M.getEngine(input.engine);
  const dates = new Set();
  for (const r of input.observations) {
    if (!C.validDate(r.date) || dates.has(r.date) || !keys.every(k => Number.isSafeInteger(r.balances?.[k]) && r.balances[k] >= 0 && r.balances[k] <= 1e14))
      throw new Error('备份中的余额记录无效');
    dates.add(r.date);
  }
  let end = '';
  for (const c of [...input.cycles].sort((a, b) => a.start.localeCompare(b.start))) {
    if (!C.validDate(c.start) || !C.validDate(c.end) || c.end <= c.start || c.start < end
      || !Number.isSafeInteger(c.income) || c.income <= 0 || !keys.every(k => Number.isSafeInteger(c.plan?.[k]) && c.plan[k] >= 0)
      || c.plan.c1 < 1 || M.total(c.plan) !== c.income) throw new Error('备份中的周期或分配无效');
    M.getEngine(c.engine);
    const f = c.forecast;
    if (!f || !['center', 'low80', 'high80', 'low95', 'high95'].every(k => Number.isSafeInteger(f[k]))
      || f.low95 > f.low80 || f.low80 > f.center || f.center > f.high80 || f.high80 > f.high95
      || !Number.isSafeInteger(f.samples) || f.samples < 0
      || (c.createdOn && !C.validDate(c.createdOn))) throw new Error('备份中的预测数据无效');
    end = c.end;
  }
  const cardTypes = input.settings.cardTypes || defaultCardTypes();
  if (!keys.every(k => ['I', 'II'].includes(cardTypes[k]))) throw new Error('备份中的卡类别无效');
  const cardFrost = input.settings.cardFrost ?? defaultCardFrost;
  if (!Number.isInteger(cardFrost) || cardFrost < 0 || cardFrost > 32) throw new Error('备份中的卡面雾化程度无效');
  return { ...input, engineMode: input.engineMode === 'manual' ? 'manual' : 'auto', settings: { cycleDay: input.settings.cycleDay, theme: ['light', 'dark', 'system'].includes(input.settings.theme) ? input.settings.theme : 'system', cardTypes,
    cardFrost,
    accountProfiles: input.settings.accountProfiles ? accounts.validate(input.settings.accountProfiles) : accounts.defaults() },
    widgets: input.widgets.map(validateWidget), advice: normalizeSavedAdvice(input.advice) };
}
function act(state, type, p = {}) {
  if (type === 'record') {
    if (!C.validDate(p.date) || p.date > C.today()) throw new Error('请选择今天或之前的有效日期');
    const balances = Object.fromEntries(keys.map(k => [k, cents(p[k])]));
    const existing = state.observations.find(r => r.date === p.date);
    if (existing) {
      if (keys.every(k => existing.balances[k] === balances[k])) return state;
      if (p.replace !== true) throw new Error('该日期已有余额记录，请明确选择更新已有记录');
    }
    state.observations = state.observations.filter(r => r.date !== p.date);
    state.observations.push({ date: p.date, balances });
    state.observations.sort((a, b) => a.date.localeCompare(b.date));
  } else if (type === 'deleteRecord') {
    if (!C.validDate(p.date)) throw new Error('日期无效');
    state.observations = state.observations.filter(r => r.date !== p.date);
  } else if (type === 'plan') {
    if (!C.validDate(p.date)) throw new Error('周期日期无效');
    if (!Number.isSafeInteger(p.income)) throw new Error('分配资金须使用整数元');
    const income = cents(p.income);
    if (income < 1) throw new Error('资金须大于零');
    const { start, end } = C.cycleAt(state, p.date);
    const existing = state.cycles.find(c => c.start === start);
    if (state.cycles.some(c => c.start !== start && c.start < end && start < c.end)) throw new Error('周期与已有计划重叠');
    if (existing && M.observationsIn(state, existing).length) throw new Error('已有余额记录的周期不能重新生成分配');
    const engine = state.engineMode === 'manual' ? state.engine : chooseEngine(state);
    const result = M.recommend(engine, { state, income, start, end });
    const cycle = { start, end, income, plan: result.plan, forecast: result.forecast, evidence: result.evidence,
      engine, engineVersion: M.getEngine(engine).version, createdOn: C.today(), createdAt: new Date().toISOString() };
    state.engine = engine;
    state.cycles = state.cycles.filter(c => c.start !== start);
    state.cycles.push(cycle);
    state.cycles.sort((a, b) => a.start.localeCompare(b.start));
  } else if (type === 'settings') {
    if (p.accountProfiles !== undefined) state.settings.accountProfiles = accounts.validate(p.accountProfiles);
    if (p.cardTypes !== undefined) {
      if (!p.cardTypes || !keys.every(k => ['I', 'II'].includes(p.cardTypes[k]))) throw new Error('卡类别须为 I 类或 II 类');
      state.settings.cardTypes = { ...p.cardTypes };
    }
    if (p.cycleDay !== undefined) {
      if (!Number.isInteger(p.cycleDay) || p.cycleDay < 1 || p.cycleDay > 31) throw new Error('收入日须为 1 至 31');
      state.settings.cycleDay = p.cycleDay;
    }
    if (p.theme !== undefined) {
      if (!['light', 'dark', 'system'].includes(p.theme)) throw new Error('主题无效');
      state.settings.theme = p.theme;
    }
    if (p.cardFrost !== undefined) {
      if (!Number.isInteger(p.cardFrost) || p.cardFrost < 0 || p.cardFrost > 32) throw new Error('卡面雾化程度须为 0 至 32 的整数');
      state.settings.cardFrost = p.cardFrost;
    }
  } else if (type === 'engine') {
    if (p.id === 'auto') state.engineMode = 'auto';
    else { M.getEngine(p.id); state.engine = p.id; state.engineMode = 'manual'; }
  } else if (type === 'advice') {
    state.advice = [...newAdvice(p.items), ...(Array.isArray(state.advice) ? state.advice : [])].slice(0, maxAdvice);
  } else if (type === 'removeAdvice') {
    if (typeof p.id !== 'string') throw new Error('建议编号无效');
    state.advice = (Array.isArray(state.advice) ? state.advice : []).filter(note => note.id !== p.id);
  } else if (type === 'clearAdvice') {
    state.advice = [];
  } else if (type === 'widget') {
    const w = validateWidget({ ...p, id: p.id || 'widget-' + crypto.randomUUID() });
    state.widgets = state.widgets.filter(x => x.id !== w.id).concat(w);
  } else if (type === 'removeWidget') {
    state.widgets = state.widgets.filter(w => w.id !== p.id);
  } else if (type === 'restore') {
    return validateBackup(p);
  } else throw new Error('未知操作');
  return state;
}
function compareEngines(state, date = C.today()) {
  const completed = state.cycles.filter(c => c.end <= date && M.outcome(state, c))
    .sort((a, b) => a.start.localeCompare(b.start));
  return M.listEngines().map(engine => {
    const errors = completed.map(c => {
      const past = { ...state, cycles: state.cycles.filter(p => p.end <= c.start),
        observations: state.observations.filter(o => o.date < c.start) };
      const f = M.recommend(engine.id, { state: past, income: c.income, start: c.start, end: c.end }).forecast;
      const actual = M.outcome(state, c).net;
      return { error: Math.abs(actual - f.center), hit: actual >= f.low80 && actual <= f.high80 };
    });
    return { ...engine, samples: errors.length, mae: errors.length ? Math.round(errors.reduce((s, e) => s + e.error, 0) / errors.length) : null,
      coverage80: errors.length ? errors.filter(e => e.hit).length / errors.length : null };
  });
}
function chooseEngine(state) {
  const scores = compareEngines(state);
  const current = scores.find(e => e.id === state.engine) || scores[0];
  const best = [...scores].sort((a, b) => (a.mae ?? Infinity) - (b.mae ?? Infinity))[0];
  return best.samples >= 5 && current.mae > 0 && best.mae < current.mae * 0.95 ? best.id : current.id;
}
function modelReliability(scores, coverage80, coverage95, mae) {
  const samples = scores.length;
  if (!samples) return { level: 'unknown', label: '尚待验证', facts: '暂无完整周期回测', summary: '还没有完成回测的完整周期，预测区间使用较宽先验，请谨慎参考。', samples, coverage80, coverage95, mae };
  const pct = value => Math.round(value * 100) + '%';
  const facts = `${samples} 期 · 80% 命中 ${pct(coverage80)} · 平均误差 ${yuan(mae)}`;
  const detail = `${samples} 个完整周期中，80% 区间命中 ${pct(coverage80)}，95% 区间命中 ${pct(coverage95)}，平均绝对误差 ${yuan(mae)}`;
  if (samples < 5 || coverage80 < 0.6 || coverage95 < 0.8)
    return { level: 'low', label: '参考性有限', facts, summary: `${detail}。样本或覆盖率不足，预测只能作为方向参考，应为必要支出留出更多余量。`, samples, coverage80, coverage95, mae };
  if (samples >= 12 && coverage80 >= 0.75 && coverage95 >= 0.85)
    return { level: 'good', label: '参考性较好', facts, summary: `${detail}。历史区间覆盖较稳，但回测不代表未来结果。`, samples, coverage80, coverage95, mae };
  return { level: 'fair', label: '参考性中等', facts, summary: `${detail}。样本仍有限，建议结合区间上限安排预算，不要只看预测中枢。`, samples, coverage80, coverage95, mae };
}
function previewPlan(state, date, amount) {
  if (!Number.isSafeInteger(amount)) throw new Error('分配资金须使用整数元');
  const income = cents(amount);
  if (income < 1) throw new Error('资金须大于零');
  const bounds = C.cycleAt(state, date);
  const engine = state.engineMode === 'manual' ? state.engine : chooseEngine(state);
  return { ...bounds, income, engine, ...M.recommend(engine, { state, income, ...bounds }) };
}
function execute(type, payload, actor = 'ui') {
  return storage.update(empty, type, actor, state => act(state, type, payload || {}));
}
function report(state, date = C.today()) {
  const cycles = [...state.cycles].sort((a, b) => a.start.localeCompare(b.start)).map(c => {
    const actual = c.end <= date ? M.outcome(state, c) : null;
    const f = c.forecast;
    return { ...c, actual, score: actual && f && (c.createdOn || c.start) <= c.start ? { start: c.start, actual: actual.net, center: f.center,
      error: Math.abs(actual.net - f.center), hit80: actual.net >= f.low80 && actual.net <= f.high80,
      hit95: actual.net >= f.low95 && actual.net <= f.high95 } : null };
  });
  const rows = [...state.observations].sort((a, b) => a.date.localeCompare(b.date));
  const observations = rows.map((r, i) => ({ date: r.date, ...r.balances, total: M.total(r.balances),
    netChange: i ? M.total(r.balances) - M.total(rows[i - 1].balances) : null,
    previousDate: i ? rows[i - 1].date : null }));
  const scores = cycles.flatMap(c => c.score ? [c.score] : []);
  const currentBounds = C.cycleAt(state, date);
  const current = cycles.find(c => c.start === currentBounds.start) || null;
  const nextBounds = C.cycleAt(state, currentBounds.end);
  const last = observations.at(-1) || null, previous = observations.at(-2) || null;
  const currentRows = M.observationsIn(state, currentBounds);
  const movements = rows.slice(1).flatMap((r, i) => {
    const previous = rows[i];
    if (C.cycleAt(state, previous.date).start !== C.cycleAt(state, r.date).start) return [];
    const move = M.movement(previous.balances, r.balances);
    return move.draw ? [{ date: r.date, previousDate: previous.date, ...move }] : [];
  });
  const coverage80 = scores.length ? scores.filter(s => s.hit80).length / scores.length : null;
  const coverage95 = scores.length ? scores.filter(s => s.hit95).length / scores.length : null;
  const mae = scores.length ? Math.round(scores.reduce((s, x) => s + x.error, 0) / scores.length) : null;
  const reliability = modelReliability(scores, coverage80, coverage95, mae);
  const savingsPerformance = require('./savings-performance').build(state, date);
  const forecastBrief = require('./forecast-brief').build(state, date);
  const signals = [];
  if (current && currentRows.length) {
    const minPool = Math.min(...currentRows.map(r => M.pool(r.balances)));
    if (minPool <= Math.round((current.plan.c1 + current.plan.c2) * 0.1))
      signals.push({ kind: 'warn', title: '消费卡余额接近用尽', text: '本期消费卡最低余额已降至计划消费额度的 10% 以下。',
        action: '优先保障必要开支，必要时再评估是否从其他资金补足消费卡。', confidence: 'high' });
    if (currentRows.at(-1).balances.c3 < current.plan.c3)
      signals.push({ kind: 'warn', title: '卡3余额低于计划存入额', text: `卡3当前余额 ${yuan(currentRows.at(-1).balances.c3)}，低于本期计划存入额 ${yuan(current.plan.c3)}。`,
        action: '核对近期是否有转账、补款或大额支出，确认资金用途。', confidence: 'high' });
    if (M.pool(currentRows.at(-1).balances) === 0)
      signals.push({ kind: 'warn', title: '两张消费卡余额为零', text: '卡1与卡2当前余额合计为零。',
        action: '如需继续消费，请先安排资金并记录最新余额。', confidence: 'high' });
    const recentMove = movements.at(-1);
    if (recentMove && recentMove.date === currentRows.at(-1).date) {
      const matched = recentMove.toC1 + recentMove.toC2;
      signals.push({ kind: 'info', title: matched ? '发现疑似卡3补款' : '卡3余额出现下降',
        text: matched ? '卡3余额下降，同时卡1或卡2余额增加，可能发生了补款。' : '卡3余额下降，可能直接转账或用于消费卡补款。',
        action: '核对实际转账或消费记录；仅凭余额无法确认资金路径。', confidence: 'medium' });
    }
    const plannedPool = current.plan.c1 + current.plan.c2;
    const remainingPool = M.pool(currentRows.at(-1).balances);
    if (plannedPool > 0 && remainingPool / plannedPool > 0.1) {
      const ratio = remainingPool / plannedPool, percent = Math.round(ratio * 100);
      signals.push({ kind: ratio >= 0.5 ? 'positive' : 'info', title: `本期消费额度余量 ${percent}%`,
        text: `消费卡余额合计 ${yuan(remainingPool)}，相当于本期计划消费额度 ${yuan(plannedPool)} 的 ${percent}%。`,
        action: ratio <= 0.25 ? '余量偏紧，建议优先保障必要开支并压缩可选消费。' : '余量仍较充足，可按计划安排日常与备用消费，并持续记录余额。', confidence: 'high' });
    }
  }
  if (forecastBrief.tomorrow) {
    const t = forecastBrief.tomorrow;
    if (t.low == null || t.high == null)
      signals.push({ kind: 'info', title: `明日开销参考 ${yuan(t.center)}`, text: `模型估计明天净流出约 ${yuan(t.center)}，但近 ${t.samples} 天样本不足以给出稳定范围。`,
        action: '只宜作为方向参考，请为必要开销多留余量。', confidence: 'low' });
    else {
      const wide = t.low === 0 || t.high - t.low > Math.max(1, t.center) * 1.2;
      signals.push({ kind: 'info', title: `明日开销参考 ${yuan(t.center)}`,
        text: `模型估计明天净流出约 ${yuan(t.center)}，参考范围 ${yuan(t.low)}–${yuan(t.high)}（近 ${t.samples} 天样本）。`,
        action: wide ? (t.high > 0 ? `区间较宽，建议按参考上限 ${yuan(t.high)} 预留明日开销，不要把中枢值当作确定预测。` : '估计值接近零但仍可能波动，建议保留一定流动性。')
          : '区间相对可控，可按中枢值安排日常开销，并为参考上限留出弹性。', confidence: wide ? 'low' : 'medium' });
    }
  }
  if (scores.length) {
    const hit80 = scores.filter(s => s.hit80).length, hit95 = scores.filter(s => s.hit95).length;
    signals.push({ kind: 'info', title: `回测：${scores.length} 期命中 ${Math.round(coverage80 * 100)}%`,
      text: `80% 预测区间覆盖 ${hit80}/${scores.length} 次，95% 区间覆盖 ${hit95}/${scores.length} 次，平均绝对误差 ${yuan(mae)}。`,
      action: reliability.level === 'good' ? '历史区间覆盖较稳，但预测仍是概率范围，不代表未来结果。'
        : `样本只有 ${scores.length} 期，建议结合参考区间上限使用，不要只看预测中枢。`,
      confidence: reliability.level === 'good' ? 'high' : reliability.level === 'fair' ? 'medium' : 'low' });
  }
  const monthChange = savingsPerformance.month;
  if (monthChange && monthChange.days > 0) {
    if (monthChange.amount === 0) signals.push({ kind: 'info', title: '近1月储蓄余额基本持平', text: '卡3余额近1个月变化接近零。',
      action: '若近期有大额支出计划，可提前评估是否需要调整储蓄节奏。', confidence: 'high' });
    else {
      const amount = yuan(Math.abs(monthChange.amount), 2);
      const change = monthChange.percent == null ? `近1个月卡3余额${monthChange.amount > 0 ? '增加' : '减少'} ${amount}`
        : `卡3储蓄余额较1个月前${monthChange.amount > 0 ? '上升' : '下降'} ${Math.abs(monthChange.percent * 100).toFixed(2)}%`;
      signals.push({ kind: monthChange.amount > 0 ? 'positive' : 'info', title: `近1月储蓄余额${monthChange.amount > 0 ? '增加' : '减少'} ${amount}`,
        text: `${change}；余额变化也可能包含转账。`,
        action: monthChange.amount > 0 ? '若短期没有大额用途，可保持当前储蓄节奏；余额增加不等同于投资收益。'
          : '核对是否有计划内转账或大额支出；若为长期目标动用，建议重新评估后续储蓄安排。', confidence: 'high' });
    }
  }
  return { currentBounds, nextBounds, current, last, previous, cycles, observations, scores, signals, movements,
    savingsPerformance, forecastBrief,
    cardTypes: state.settings.cardTypes || defaultCardTypes(),
    accountProfiles: state.settings.accountProfiles || accounts.defaults(),
    advice: Array.isArray(state.advice) ? state.advice : [],
    coverage80, coverage95, mae, modelReliability: reliability,
    engines: M.listEngines(), comparison: compareEngines(state, date) };
}
module.exports = { empty, read, execute, report, previewPlan, validateBackup, validateWidget, compareEngines, chooseEngine };
