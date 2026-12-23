'use strict';
const app = require('./service');
const { aiPackage } = require('./export');
const string = { type: 'string' };
const number = { type: 'number', minimum: 0 };
const schema = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const viewCatalog = {
  types: ['table', 'line', 'bar', 'metric'],
  sources: { observations: ['date', 'c1', 'c2', 'c3', 'total', 'netChange'],
    cycles: ['start', 'income', 'c1', 'c2', 'c3', 'net'], scores: ['start', 'actual', 'center', 'hit80', 'hit95'] },
  unit: 'CNY-cent'
};
const tools = [
  { name: 'get_workbench', description: '读取当前账本、周期、余额、预测和信号。金额以分为单位。', inputSchema: schema() },
  { name: 'get_analysis', description: '读取可供分析的结构化数据和模型表现。金额以分为单位。', inputSchema: schema() },
  { name: 'get_savings_analysis', description: '读取长期储蓄区间比较、月度分析所需余额记录。金额以分为单位。', inputSchema: schema() },
  { name: 'get_model_review', description: '读取已保存预测的实际结果、误差、区间命中率和模型版本比较。', inputSchema: schema() },
  { name: 'get_forecast', description: '读取明后天及下月预测、周期预测。金额以分为单位。', inputSchema: schema() },
  { name: 'get_forecast_trend', description: '读取不同时间尺度的开销预测走势及预测范围。金额以分为单位。', inputSchema: schema({
    scale: { type: 'string', enum: ['day', 'week', 'month', 'year', 'overview'] },
    range: { type: 'string', enum: ['1w', '1m', '3m', '6m', '1y', '3y', '5y', '10y', 'all'] }
  }) },
  { name: 'get_view_catalog', description: '读取可用图表类型、数据来源、字段和单位，供发布视图前选择。', inputSchema: schema() },
  { name: 'list_views', description: '列出当前自定义分析视图。', inputSchema: schema() },
  { name: 'remove_view', description: '移除指定自定义视图。不会删除余额或周期记录。', inputSchema: schema({ id: string }, ['id']) },
  { name: 'preview_allocation', description: '预览指定日期所在周期的自动分配，不写入账本。income 使用元。', inputSchema: schema({ date: string, income: number }, ['date', 'income']) },
  { name: 'record_balance', description: '记录指定日期三卡余额，金额使用元。更新已有记录须显式传入 replace=true。不会发起真实转账。', inputSchema: schema({ date: string, c1: number, c2: number, c3: number, replace: { type: 'boolean' } }, ['date', 'c1', 'c2', 'c3']) },
  { name: 'publish_widget', description: '将数据表、图表或指标配置加入模型分析页。金额数据以分为单位。source 为 observations、cycles、scores。', inputSchema: schema({
    id: string, title: string, type: { type: 'string', enum: ['table', 'line', 'bar', 'metric'] },
    source: { type: 'string', enum: ['observations', 'cycles', 'scores'] }, fields: { type: 'array', items: string }
  }, ['title', 'type', 'source', 'fields']) },
  { name: 'publish_advice', description: '将 AI 近期分析建议发布到总览页的模型观察卡片。一次可提交 1–5 条，工作区保留最新 4 条。仅发布基于账本数据的消费、预算、储蓄或风险建议，不承诺收益。', inputSchema: schema({
    items: { type: 'array', minItems: 1, maxItems: 5, items: { type: 'object', properties: {
      title: { type: 'string' }, text: { type: 'string' }, category: { type: 'string', enum: ['消费', '预算', '储蓄', '风险', '综合'] }, source: { type: 'string' }
    }, required: ['text'], additionalProperties: false } }
  }, ['items']) },
];
function call(name, args = {}) {
  const state = app.read();
  switch (name) {
    case 'get_workbench': return { state, report: app.report(state) };
    case 'get_analysis': return { ...aiPackage(state), comparison: app.compareEngines(state) };
    case 'get_savings_analysis': { const r = app.report(state); return { performance: r.savingsPerformance, observations: r.observations, account: r.accountProfiles.c3, unit: 'CNY-cent' }; }
    case 'get_model_review': { const r = app.report(state); return { scores: r.scores, coverage80: r.coverage80, coverage95: r.coverage95, mae: r.mae, comparison: r.comparison, unit: 'CNY-cent' }; }
    case 'get_forecast': { const r = app.report(state); return { brief: r.forecastBrief, cycles: r.cycles.map(c => ({ start: c.start, end: c.end, forecast: c.forecast, actual: c.actual })), unit: 'CNY-cent' }; }
    case 'get_forecast_trend': return require('./forecast-trend').build(state, undefined, args.scale, args.range);
    case 'get_view_catalog': return viewCatalog;
    case 'list_views': return state.widgets;
    case 'remove_view': return app.execute('removeWidget', { id: args.id }, 'mcp').widgets;
    case 'preview_allocation': return app.previewPlan(state, args.date, args.income);
    case 'record_balance': return app.execute('record', args, 'mcp');
    case 'publish_widget': return app.execute('widget', args, 'mcp').widgets;
    case 'publish_advice': return { advice: app.execute('advice', { items: args.items }, 'mcp').advice };
    default: throw new Error('未知工具');
  }
}
module.exports = { tools, call };
