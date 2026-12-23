'use strict';
const { report } = require('./service');
const money = n => n == null ? '' : (n / 100).toFixed(2);
const csvCell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
function csv(state, kind = 'observations') {
  const r = report(state);
  let rows;
  if (kind === 'cycles') rows = [['开始日', '结束日(不含)', '本期资金', '卡1计划', '卡2计划', '卡3计划', '净变化'],
    ...r.cycles.map(c => [c.start, c.end, money(c.income), money(c.plan.c1), money(c.plan.c2), money(c.plan.c3), money(c.actual?.net)])];
  else if (kind === 'scores') rows = [['周期', '预计净变化', '实际净变化', '绝对误差', '80%命中', '95%命中'],
    ...r.scores.map(s => [s.start, money(s.center), money(s.actual), money(s.error), s.hit80 ? '是' : '否', s.hit95 ? '是' : '否'])];
  else rows = [['日期', '卡1', '卡2', '卡3', '合计', '期间净变化'],
    ...r.observations.map(o => [o.date, money(o.c1), money(o.c2), money(o.c3), money(o.total), money(o.netChange)])];
  return '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
}
function aiPackage(state) {
  const r = report(state);
  return { format: 'trisave-analysis', version: 3, unit: 'CNY-cent',
    notice: '包含个人财务金额和日期。净变化包含未知收入与支出，不能视为真实消费。',
    cycles: r.cycles.map(({ start, end, income, plan, forecast, actual, score, engine, engineVersion }) =>
      ({ start, end, income, plan, forecast, actual, score, engine, engineVersion })),
    observations: r.observations, engines: r.engines, scores: r.scores, comparison: r.comparison,
    savingsPerformance: r.savingsPerformance, forecastBrief: r.forecastBrief, signals: r.signals,
    modelReliability: r.modelReliability, recentAdvice: r.advice };
}
const escape = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function printable(state) {
  const r = report(state);
  const table = (headers, rows) => '<table><thead><tr>' + headers.map(h => '<th>' + escape(h) + '</th>').join('') +
    '</tr></thead><tbody>' + (rows.length ? rows.map(row => '<tr>' + row.map(v => '<td>' + escape(v === '' || v == null ? '—' : v) + '</td>').join('') + '</tr>').join('') :
      '<tr><td colspan="' + headers.length + '">暂无记录</td></tr>') + '</tbody></table>';
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>Trisave 三卡月度报告</title>
  <style>body{font:14px system-ui;max-width:1000px;margin:40px auto;color:#171717;padding:0 16px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:9px;text-align:left}h2{margin-top:32px}p{color:#555}@media print{button{display:none}tr{break-inside:avoid}}</style>
  <h1>Trisave · 三卡储蓄分析报告</h1><p>金额单位为元。余额净变化可能包含转账，无法单独识别实际收入和支出。</p>
  <h2>模型表现</h2><p>完整回测 ${r.scores.length} 个周期 · 80% 范围命中率 ${r.coverage80 == null ? '—' : (r.coverage80 * 100).toFixed(1) + '%'} · 平均绝对误差 ${money(r.mae) || '—'} 元</p>
  ${table(['周期', '预计净变化', '实际净变化', '绝对误差', '80% 命中', '95% 命中'], r.scores.map(s => [s.start, money(s.center), money(s.actual), money(s.error), s.hit80 ? '是' : '否', s.hit95 ? '是' : '否']))}
  <h2>分配与预测</h2>${table(['开始日', '结束日（不含）', '资金', '卡1', '卡2', '卡3', '预计净变化', '实际净变化'], r.cycles.map(c => [c.start, c.end, money(c.income), money(c.plan.c1), money(c.plan.c2), money(c.plan.c3), money(c.forecast?.center), money(c.actual?.net)]))}
  <h2>每日余额</h2>${table(['日期', '卡1', '卡2', '卡3', '合计', '期间净变化'], r.observations.map(o => [o.date, money(o.c1), money(o.c2), money(o.c3), money(o.total), money(o.netChange)]))}
  <p>可使用浏览器打印为 PDF。</p><button onclick="window.print()">打印报告</button></html>`;
}
module.exports = { csv, aiPackage, printable };
