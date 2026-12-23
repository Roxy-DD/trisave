'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'trisave-test-'));
process.env.TRISAVE_DATA_DIR = directory;
const C = require('../js/workbench/calendar');
const M = require('../js/workbench/model');
const app = require('../js/workbench/service');
const storage = require('../js/workbench/storage');
const exportsModule = require('../js/workbench/export');
const demo = require('../js/workbench/demo');
const mcp = require('../mcp-server');
const mcpPresence = require('../js/workbench/mcp-presence');
after(() => { storage.close(); fs.rmSync(directory, { recursive: true, force: true }); });

test('calendar handles leap years and short income months', () => {
  assert.deepEqual(C.bounds('2024-02-28', 31), { start: '2024-01-31', end: '2024-02-29' });
  assert.deepEqual(C.bounds('2024-02-29', 31), { start: '2024-02-29', end: '2024-03-31' });
  assert.equal(C.validDate('2025-02-29'), false);
  assert.deepEqual(C.bounds('2026-01-02', 1), { start: '2026-01-01', end: '2026-02-01' });
  const state = app.empty();
  state.cycles.push({ start: '2026-01-01', end: '2026-02-01' });
  state.settings.cycleDay = 15;
  assert.deepEqual(C.cycleAt(state, '2026-02-03'), { start: '2026-02-01', end: '2026-02-15' });
});

test('allocation conserves cents and nested forecast intervals', () => {
  const state = app.empty();
  for (const income of [100, 200, 1234500]) for (const engine of M.listEngines()) {
    const result = M.recommend(engine.id, { state, income, start: '2026-01-01', end: '2026-02-01' });
    assert.equal(M.total(result.plan), income);
    assert.ok(result.plan.c1 >= 1 && result.plan.c2 >= 0 && result.plan.c3 >= 0);
    assert.ok(Object.values(result.plan).every(v => v % 100 === 0));
    const f = result.forecast;
    assert.ok(f.low95 <= f.low80 && f.low80 <= f.center && f.center <= f.high80 && f.high80 <= f.high95);
  }
  assert.deepEqual(M.roundPlan({ c1: 1, c2: 49, c3: 50 }, 100), { c1: 100, c2: 0, c3: 0 });
  assert.throws(() => app.previewPlan(state, C.today(), 10.5));
});

test('net change is observable while spending remains unknown', () => {
  const state = app.empty();
  const cycle = { start: '2026-01-01', end: '2026-02-01', income: 10000, plan: { c1: 6000, c2: 1000, c3: 3000 } };
  state.observations = [
    { date: '2025-12-31', balances: { c1: 0, c2: 0, c3: 20000 } },
    { date: '2026-01-10', balances: { c1: 4000, c2: 1000, c3: 23000 } },
    { date: '2026-01-31', balances: { c1: 0, c2: 0, c3: 26000 } },
  ];
  const result = M.outcome(state, cycle);
  assert.equal(result.net, 6000);
  assert.equal(result.residual, -4000);
  assert.equal(result.c3Change, 6000);
  state.observations.pop();
  assert.equal(M.outcome(state, cycle), null);
});

test('possible card 3 replenishment is bounded and remains uncertain', () => {
  assert.deepEqual(M.movement({ c1: 100, c2: 100, c3: 1000 }, { c1: 300, c2: 200, c3: 650 }),
    { draw: 350, toC1: 200, toC2: 100, unmatched: 50 });
  assert.deepEqual(M.movement({ c1: 100, c2: 100, c3: 1000 }, { c1: 90, c2: 80, c3: 700 }),
    { draw: 300, toC1: 0, toC2: 0, unmatched: 300 });
  assert.deepEqual(app.report(app.empty()).cardTypes, { c1: 'II', c2: 'I', c3: 'I' });
});

test('forecast brief uses consecutive net flows, excludes transfers and future records', () => {
  const F = require('../js/workbench/forecast-brief');
  const state = app.empty();
  for (let i = 0; i < 18; i++) {
    state.observations.push({ date: C.addDays('2026-01-01', i), balances: { c1: 10000 - i * 100, c2: 0, c3: 10000 } });
  }
  state.observations.push({ date: '2026-01-19', balances: { c1: 7100, c2: 0, c3: 12800 } });
  state.observations.push({ date: '2026-02-10', balances: { c1: 0, c2: 0, c3: 0 } });
  state.cycles.push({ start: '2026-02-01', end: '2026-03-01', income: 500000, createdOn: '2026-01-18' });
  const brief = F.build(state, '2026-01-20');
  assert.equal(brief.sampleDays, 18);
  assert.ok(brief.tomorrow.center > 0 && brief.tomorrow.center <= 100);
  assert.ok(brief.nextMonth.spending.center >= 2400 && brief.nextMonth.spending.center <= 2800);
  assert.equal(brief.nextMonth.income.quality, 'known');
  assert.equal(brief.nextMonth.income.center, 500000);
  assert.ok(brief.days.find(d => d.date === '2026-01-20').forecast.center > 0);
  assert.equal(F.build(app.empty(), '2026-01-20').tomorrow, null);
});

test('synthetic scenario includes varied incomes, missing days and card 3 drawdowns', () => {
  const state = demo.create();
  const report = app.report(state);
  assert.ok(new Set(state.cycles.map(c => c.income)).size >= 8);
  assert.ok(report.movements.some(m => m.toC1 > 0));
  assert.ok(report.movements.some(m => m.toC2 > 0));
  assert.ok(state.observations.some((r, i, rows) => i > 0 && C.daysBetween(rows[i - 1].date, r.date) > 1));
  assert.ok(state.cycles.every(c => Object.values(c.plan).every(v => v % 100 === 0) && M.total(c.plan) === c.income));
});

test('market trend aggregates scales and nests predictive bands', () => {
  const T = require('../js/workbench/forecast-trend');
  const state = demo.create();
  for (const scale of ['day', 'week', 'month', 'year', 'overview']) {
    const result = T.build(state, C.today(), scale, 'all');
    assert.ok(result.points.some(p => p.actual != null || p.observedDays > 0));
    const f = result.points.find(p => p.forecast)?.forecast;
    assert.ok(f && f.band95[0] <= f.band75[0] && f.band75[0] <= f.band50[0] && f.band50[0] <= f.band25[0]);
    assert.ok(f.band25[1] <= f.band50[1] && f.band50[1] <= f.band75[1] && f.band75[1] <= f.band95[1]);
  }
  const yearly = T.build(state, C.today(), 'year', '5y');
  const weeklyRange = T.build(state, '2026-12-23', 'day', '1w');
  assert.equal(weeklyRange.points[0].date, '2026-12-16');
  assert.equal(T.build(state, '2026-12-23', 'week', '1w').points[0].date, '2026-12-14');
  assert.equal(yearly.scale, 'year');
  assert.ok(yearly.points.every(p => p.date.endsWith('-01-01') && p.end.endsWith('-01-01')));
  assert.throws(() => T.build(state, C.today(), 'invalid', 'all'));
});

test('forecast trends include the in-progress period and its observed portion at every scale', () => {
  const T = require('../js/workbench/forecast-trend');
  const F = require('../js/workbench/forecast-brief');
  const state = demo.create();
  for (const [scale, range] of [['day', '1w'], ['week', '3m'], ['month', '1y'], ['year', '5y'], ['overview', 'all']]) {
    const result = T.build(state, C.today(), scale, range);
    const index = result.points.findIndex(p => p.current);
    const current = result.points[index];
    assert.ok(index > 0 && current, scale + ' should have a current period and history');
    assert.equal(current.actual, null);
    assert.ok(current.forecast && current.forecast.band95[0] <= current.forecast.center, scale + ' current forecast');
    assert.ok(current.currentObserved != null && current.currentObserved >= 0, scale + ' observed portion');
    assert.ok(result.points.slice(0, index).every(p => p.forecast == null), scale + ' history has no forecast');
    assert.ok(result.points.slice(index + 1).every(p => p.forecast && p.actual == null), scale + ' future is predicted only');
  }
  const brief = F.build(state, C.today());
  const today = brief.days.find(d => d.date === C.today());
  assert.ok(today.forecast && today.forecast.center >= 0);
  assert.ok(today.todayObserved != null);
});

test('savings comparisons use balance dates and account profiles validate', () => {
  const P = require('../js/workbench/savings-performance');
  const state = app.empty();
  state.observations = [['2025-12-23', 10000], ['2026-11-30', 15000], ['2026-12-16', 16000], ['2026-12-23', 18000]]
    .map(([date, c3]) => ({ date, balances: { c1: 0, c2: 0, c3 } }));
  const p = P.build(state, '2026-12-23');
  assert.equal(p.month.amount, 3000);
  assert.equal(p.year.amount, 8000);
  assert.equal(p.recent.perDay, Math.round(2000 / 7));
  assert.equal(p.cumulative.amount, 8000);
  const accounts = require('../js/workbench/accounts');
  const profiles = accounts.defaults();
  profiles.c1.image = 'data:image/svg+xml;base64,AAAA';
  assert.throws(() => accounts.validate(profiles));
  profiles.c1.image = null; profiles.c1.last4 = '0123';
  assert.equal(accounts.validate(profiles).c1.last4, '0123');
  profiles.c1.themeColor = '#aabbcc';
  assert.equal(accounts.validate(profiles).c1.themeColor, '#aabbcc');
  profiles.c1.themeColor = 'red';
  assert.throws(() => accounts.validate(profiles));
  delete profiles.c1.themeColor;
  profiles.c1.last4 = '12345';
  assert.throws(() => accounts.validate(profiles));
});

test('development and production persist independently across processes', () => {
  const { spawnSync } = require('node:child_process');
  const root = path.resolve(__dirname, '..');
  const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'trisave-modes-test-'));
  function run(mode, code) {
    const child = spawnSync(process.execPath, ['-e', `
      const app = require('./js/workbench/service');
      const storage = require('./js/workbench/storage');
      ${code}
      storage.close();
    `], { cwd: root, env: { ...process.env, TRISAVE_MODE: mode, TRISAVE_DATA_DIR: isolated }, encoding: 'utf8' });
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  }
  try {
    const read = 'console.log(JSON.stringify(app.read()));';
    const dev = run('development', read);
    assert.ok(dev.cycles.length > 0 && dev.observations.length > 0);
    assert.equal(run('production', read).observations.length, 0);
    run('development', `app.execute('record', { date: require('./js/workbench/calendar').today(), c1: 123, c2: 0, c3: 456, replace: true }); ${read}`);
    const changed = run('development', read);
    assert.equal(changed.observations.at(-1).balances.c1, 12300);
    run('production', `app.execute('record', { date: require('./js/workbench/calendar').today(), c1: 10, c2: 0, c3: 20 }); ${read}`);
    assert.equal(run('development', read).observations.at(-1).balances.c1, 12300);
    assert.equal(run('production', read).observations.length, 1);
  } finally { fs.rmSync(isolated, { recursive: true, force: true }); }
});

test('history never trains on future cycles and backup is validated', () => {
  const state = demo.create();
  assert.equal(app.validateBackup(state).schemaVersion, 2);
  const cutoff = state.cycles[3].start;
  assert.ok(M.training(state, cutoff).every(s => s.cycle.end <= cutoff));
  const report = app.report(state);
  assert.equal(report.last.total, M.total(state.observations.find(o => o.date === report.last.date).balances));
  assert.equal(typeof report.last.c3, 'number');
  assert.ok(report.scores.length >= 7);
  assert.ok(report.comparison.every(e => e.samples >= 7));
  const broken = structuredClone(state);
  broken.cycles[0].forecast.low95 = broken.cycles[0].forecast.high95 + 1;
  assert.throws(() => app.validateBackup(broken));
  assert.throws(() => app.validateWidget({ title: 'x', type: 'line', source: 'observations', fields: ['unknown'] }));
});

test('HTTP actions, persistence, exports and MCP share the workspace', async () => {
  const server = require('../server').createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (url, data) => fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  try {
    assert.equal((await (await fetch(base + '/api/openapi')).json()).openapi, '3.1.0');
    const docsRedirect = await fetch(base + '/docs', { redirect: 'manual' });
    assert.equal(docsRedirect.status, 302);
    assert.equal(docsRedirect.headers.get('location'), '/docs/');
    if (fs.existsSync(path.join(__dirname, '..', 'apps/docs/dist/index.html'))) {
      const docs = await fetch(base + '/docs/');
      assert.equal(docs.status, 200);
      assert.match(docs.headers.get('content-type'), /^text\/html/);
      assert.ok((await docs.text()).includes('三卡储蓄工作台'));
    }
    const integration = await (await fetch(base + '/api/integrations')).json();
    assert.equal(integration.command, process.execPath);
    assert.ok(path.isAbsolute(integration.command));
    assert.equal(integration.args[0], path.join(__dirname, '..', 'mcp-server.js'));
    assert.ok(integration.args.includes('--mode=development') || integration.args.includes('--mode=production'));
    assert.ok(integration.args.includes('--scenario=workspace') || integration.args.includes('--scenario=stress'));
    assert.ok(integration.tools.includes('get_analysis'));
    assert.ok(integration.tools.includes('publish_advice'));
    assert.equal(integration.status.connected, false);
    const liveSession = mcpPresence.connect({ client: { name: '测试 MCP 客户端', version: '1.2.0' }, protocolVersion: '2025-06-18', heartbeatMs: 60000 });
    try {
      const connected = await (await fetch(base + '/api/integrations')).json();
      assert.equal(connected.status.connected, true);
      assert.equal(connected.status.sessions[0].clientName, '测试 MCP 客户端');
      assert.equal(connected.status.sessions[0].protocolVersion, '2025-06-18');
      assert.equal(connected.status.sessions[0].lastMethod, 'initialize');
      liveSession.touch('tools/call');
      assert.equal(mcpPresence.status().sessions[0].lastMethod, 'tools/call');
    } finally { liveSession.close(); }
    assert.equal(mcpPresence.status().connected, false);
    assert.equal((await (await fetch(base + '/api/integrations')).json()).status.connected, false);
    let response = await post('/api/actions', { type: 'plan', payload: { date: C.today(), income: 1000 } });
    assert.equal(response.status, 200);
    const plan = (await response.json()).state.cycles[0];
    assert.equal(M.total(plan.plan), 100000);
    response = await post('/api/actions', { type: 'record', payload: { date: C.today(), c1: 300, c2: 50, c3: 650 } });
    assert.equal(response.status, 200);
    assert.equal(app.read().observations.length, 1);
    assert.equal((await post('/api/actions', { type: 'record', payload: { date: C.today(), c1: 300, c2: 50, c3: 650 } })).status, 200);
    assert.equal((await post('/api/actions', { type: 'record', payload: { date: C.today(), c1: 301, c2: 50, c3: 650 } })).status, 400);
    assert.equal(app.read().observations[0].balances.c1, 30000);
    assert.equal((await post('/api/actions', { type: 'record', payload: { date: C.today(), c1: 301, c2: 50, c3: 650, replace: true } })).status, 200);
    assert.equal(app.read().observations.length, 1);
    assert.equal(app.read().observations[0].balances.c1, 30100);
    assert.equal((await post('/api/actions', { type: 'record', payload: { date: C.today(), c1: -1, c2: 0, c3: 0 } })).status, 400);
    assert.equal(app.read().observations.length, 1);
    assert.ok((await (await fetch(base + '/api/exports?kind=observations')).text()).includes('日期'));
    const backup = await (await fetch(base + '/api/exports?kind=backup')).json();
    assert.equal((await post('/api/import/preview', backup)).status, 200);
    assert.ok(exportsModule.printable(backup).includes('三卡储蓄分析报告'));
    assert.ok(exportsModule.printable(backup).includes('模型表现'));
    assert.ok((await (await fetch(base + '/api/exports?kind=scores')).text()).includes('绝对误差'));
    assert.equal((await (await fetch(base + '/api/exports?kind=ai')).json()).version, 3);
    const rpc = (method, params = {}) => mcp.handle({ jsonrpc: '2.0', id: 1, method, params });
    assert.ok(rpc('tools/list').result.tools.some(t => t.name === 'publish_widget'));
    assert.ok(rpc('prompts/list').result.prompts.some(p => p.name === 'review_forecasts'));
    assert.ok(rpc('prompts/list').result.prompts.some(p => p.name === 'leave_advice'));
    assert.ok(rpc('prompts/get', { name: 'review_forecasts' }).result.messages[0].content.text);
    assert.equal(JSON.parse(rpc('resources/read', { uri: 'trisave://api' }).result.contents[0].text).openapi, '3.1.0');
    assert.ok(JSON.parse(rpc('tools/call', { name: 'get_view_catalog' }).result.content[0].text).sources.scores);
    assert.ok(JSON.parse(rpc('tools/call', { name: 'get_model_review' }).result.content[0].text).scores);
    assert.ok(rpc('resources/read', { uri: 'trisave://guide' }).result.contents[0].text.includes('三卡'));
    assert.ok(rpc('tools/call', { name: 'get_analysis' }).result.content[0].text.includes('trisave-analysis'));
    rpc('tools/call', { name: 'publish_widget', arguments: { title: '储蓄', type: 'table', source: 'observations', fields: ['date', 'c3'] } });
    assert.equal(app.read().widgets.length, 1);
    const adviceReply = rpc('tools/call', { name: 'publish_advice', arguments: { items: [{ title: '预算提醒', text: '测试期间的大额支出可以提前拆分到每周预算。', category: '预算', source: '测试 AI' }] } });
    assert.equal(JSON.parse(adviceReply.result.content[0].text).advice.length, 1);
    assert.equal(app.read().advice[0].source, '测试 AI');
    assert.equal(rpc('tools/call', { name: 'publish_advice', arguments: { items: [] } }).result.isError, true);
    assert.equal((await post('/api/actions', { type: 'restore', payload: backup })).status, 200);
    assert.equal(app.read().widgets.length, 0);
    assert.equal(app.read().advice.length, 0);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('card frost intensity validates, persists, and defaults for older backups', () => {
  const backup = structuredClone(demo.create());
  delete backup.settings.cardFrost;
  assert.equal(app.validateBackup(backup).settings.cardFrost, 16);
  for (const bad of [-1, 33, 2.5, '16']) {
    const broken = structuredClone(backup);
    broken.settings.cardFrost = bad;
    assert.throws(() => app.validateBackup(broken));
    assert.throws(() => app.execute('settings', { cardFrost: bad }));
  }
  assert.equal(app.execute('settings', { cardFrost: 0 }).settings.cardFrost, 0);
  assert.equal(app.execute('settings', { cardFrost: 24 }).settings.cardFrost, 24);
  assert.equal(app.read().settings.cardFrost, 24);
  assert.equal(app.execute('settings', { cardFrost: 32 }).settings.cardFrost, 32);
  const restored = app.execute('restore', backup);
  assert.equal(restored.settings.cardFrost, 16);
  assert.equal(app.read().settings.cardFrost, 16);
});

test('MCP presence distinguishes live clients from expired heartbeats', () => {
  const session = mcpPresence.connect({ client: { name: '会话测试', version: '9.9' }, protocolVersion: '2025-06-18', heartbeatMs: 60000 });
  try {
    let live = mcpPresence.status();
    assert.equal(live.connected, true);
    assert.equal(live.activeSessions, 1);
    assert.equal(live.sessions[0].clientName, '会话测试');
    assert.equal(live.sessions[0].clientVersion, '9.9');
    assert.equal(live.sessions[0].lastMethod, 'initialize');
    session.touch('tools/list');
    live = mcpPresence.status();
    assert.equal(live.sessions[0].lastMethod, 'tools/list');
  } finally { session.close(); }
  assert.equal(mcpPresence.status().connected, false);
  session.close();
  const stale = mcpPresence.connect({ client: { name: '失联客户端' }, heartbeatMs: 60000 });
  const expired = mcpPresence.status(Date.now() + mcpPresence.TTL_MS + 1000);
  assert.equal(expired.connected, false);
  assert.equal(expired.sessions.length, 0);
  stale.close();
});

test('model observations carry actionable signals and AI advice is validated and bounded', () => {
  const state = demo.create();
  const report = app.report(state);
  assert.equal(report.advice.length, 0);
  const titles = report.signals.map(s => s.title);
  assert.equal(titles.length, 4);
  assert.ok(titles.some(t => t.startsWith('本期消费额度余量')));
  assert.ok(titles.some(t => t.startsWith('明日开销参考')));
  assert.ok(titles.some(t => t.startsWith('回测：')));
  assert.ok(titles.some(t => t.startsWith('近1月储蓄余额增加')));
  assert.ok(report.signals.every(s => ['warn', 'info', 'positive'].includes(s.kind) && s.title && s.text.length > 10
    && s.action && s.action.length > 8 && ['high', 'medium', 'low'].includes(s.confidence)));
  assert.equal(report.modelReliability.label, '参考性中等');
  assert.equal(report.modelReliability.samples, 10);
  assert.match(report.modelReliability.facts, /10 期.*80% 命中 90%.*平均误差/);
  assert.match(report.modelReliability.summary, /样本仍有限/);
  assert.equal(app.report(app.empty()).modelReliability.label, '尚待验证');
  assert.equal(app.report(app.empty()).signals.length, 0);

  const withAdvice = structuredClone(demo.create());
  withAdvice.advice = [{ id: 'advice-test', title: '预算提醒', text: '测试建议', category: '预算', source: '测试 AI', createdAt: new Date().toISOString() }];
  assert.equal(app.validateBackup(withAdvice).advice.length, 1);
  withAdvice.advice[0].text = '';
  assert.throws(() => app.validateBackup(withAdvice));

  const published = app.execute('advice', { items: [
    { title: '预算安排', text: '下周有较大支出，建议提前留出预算。', category: '预算', source: '测试 AI' },
    { text: '储蓄余额本月上升。', category: '储蓄' },
  ] });
  assert.equal(published.advice.length, 2);
  assert.equal(app.report(published).advice.length, 2);
  assert.throws(() => app.execute('advice', { items: [] }));
  assert.throws(() => app.execute('advice', { items: [{ text: 'x', category: '非法' }] }));
  assert.throws(() => app.execute('advice', { items: [{ text: '' }] }));
  assert.throws(() => app.execute('advice', { items: [{ text: '长'.repeat(161) }] }));
  for (let i = 0; i < 3; i++) app.execute('advice', { items: [{ text: '追加建议 ' + i }] });
  const bounded = app.read().advice;
  assert.equal(bounded.length, 4);
  assert.equal(bounded[0].text, '追加建议 2');
  assert.equal(app.execute('removeAdvice', { id: bounded[0].id }).advice.length, 3);
  assert.equal(app.execute('clearAdvice').advice.length, 0);
});

test('signals and model reliability are recomputed from new ledger data rather than fixed text', () => {
  const state = demo.create();
  const baseline = app.report(state);
  assert.ok(baseline.signals.some(s => s.title === '本期消费额度余量 93%'));
  assert.equal(baseline.modelReliability.label, '参考性中等');

  const tight = structuredClone(state), latest = tight.observations.at(-1);
  latest.balances.c1 = 100; latest.balances.c2 = 100;
  latest.balances.c3 = Math.max(0, latest.balances.c3 - 500000);
  const tightReport = app.report(tight);
  assert.ok(tightReport.signals.some(s => s.kind === 'warn' && s.title === '消费卡余额接近用尽'));
  assert.ok(tightReport.signals.some(s => s.title === '卡3余额出现下降' || s.title === '发现疑似卡3补款'));
  assert.ok(tightReport.signals.some(s => s.title.startsWith('近1月储蓄余额减少')));
  assert.ok(tightReport.signals.every(s => !s.title.startsWith('本期消费额度余量 93%')));

  const offTarget = structuredClone(state);
  for (const cycle of offTarget.cycles) cycle.forecast = { ...cycle.forecast,
    low80: cycle.forecast.center + 500000, high80: cycle.forecast.center + 600000,
    low95: cycle.forecast.center + 400000, high95: cycle.forecast.center + 700000 };
  const offReport = app.report(offTarget);
  assert.equal(offReport.modelReliability.level, 'low');
  assert.equal(offReport.modelReliability.coverage80, 0);
  assert.ok(offReport.signals.some(s => s.title === '回测：10 期命中 0%'));
  assert.ok(offReport.signals.some(s => s.title.startsWith('回测：') && s.confidence === 'low'));

  const unplanned = structuredClone(state);
  unplanned.cycles = [];
  const unplannedReport = app.report(unplanned);
  assert.equal(unplannedReport.modelReliability.level, 'unknown');
  assert.ok(unplannedReport.signals.every(s => !s.title.startsWith('本期消费额度')));
  assert.ok(unplannedReport.signals.some(s => s.title.startsWith('明日开销参考')));
});
