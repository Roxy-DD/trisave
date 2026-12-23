#!/usr/bin/env node
'use strict';
const readline = require('node:readline');
const fs = require('node:fs');
const path = require('node:path');
const { tools, call } = require('./js/workbench/mcp');
const versions = ['2025-06-18', '2025-03-26', '2024-11-05'];
const prompts = [
  { name: 'review_forecasts', description: '复盘预测准确性和误差', text: '使用 get_model_review 和 get_forecast 复盘已完成周期。列出预测与实际的差异、区间命中情况和样本限制，说明模型版本比较结果。' },
  { name: 'analyze_savings', description: '分析长期储蓄变化', text: '使用 get_savings_analysis 分析储蓄余额的长期变化、回落和记录缺口。区分余额变化与投资收益，说明转账可能造成的影响。' },
  { name: 'plan_allocation', description: '预览三卡分配', text: '先询问用户目标日期和该月总资金，再使用 preview_allocation 预览三卡分配。说明预测范围和样本限制，等待用户自行决定实际转账。' },
  { name: 'leave_advice', description: '生成并发布近期消费、预算或储蓄建议', text: '先使用 get_workbench 和 get_model_review 读取账本、预测、回测与现有信号，再只依据这些数据给出 1–4 条具体、可执行、语气克制的近期建议。不得承诺收益或推荐高风险产品，须说明余额数据的局限；最后调用 publish_advice，为每条建议填写 title、category、text 和 source。' }
];
function handle(message) {
  if (!message || message.jsonrpc !== '2.0' || message.id === undefined) return null;
  const { id, method, params = {} } = message;
  const reply = result => ({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (method === 'initialize') return reply({ protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0],
    capabilities: { tools: {}, resources: {}, prompts: {} }, serverInfo: { name: 'trisave', version: '2.1.0' } });
  if (method === 'ping') return reply({});
  if (method === 'tools/list') return reply({ tools });
  if (method === 'tools/call') {
    try { return reply({ content: [{ type: 'text', text: JSON.stringify(call(params.name, params.arguments || {})) }] }); }
    catch (e) { return reply({ isError: true, content: [{ type: 'text', text: e.message }] }); }
  }
  const resources = [
    { uri: 'trisave://guide', name: '使用与模型口径', mimeType: 'text/markdown' },
    { uri: 'trisave://plugins', name: '插件与展示配置', mimeType: 'text/markdown' },
    { uri: 'trisave://api', name: 'OpenAPI 接口文档', mimeType: 'application/json' },
  ];
  if (method === 'resources/list') return reply({ resources });
  if (method === 'resources/read') {
    const files = { 'trisave://guide': 'docs/guide.md', 'trisave://plugins': 'docs/plugins.md', 'trisave://api': 'docs/openapi.json' };
    if (!files[params.uri]) return fail(-32602, '未知资源');
    return reply({ contents: [{ uri: params.uri, mimeType: params.uri === 'trisave://api' ? 'application/json' : 'text/markdown',
      text: fs.readFileSync(path.join(__dirname, files[params.uri]), 'utf8') }] });
  }
  if (method === 'prompts/list') return reply({ prompts: prompts.map(({ name, description }) => ({ name, description })) });
  if (method === 'prompts/get') {
    const prompt = prompts.find(p => p.name === params.name);
    if (!prompt) return fail(-32602, '未知提示词');
    return reply({ description: prompt.description, messages: [{ role: 'user', content: { type: 'text', text: prompt.text } }] });
  }
  return fail(-32601, '未知方法');
}
if (require.main === module) {
  const presence = require('./js/workbench/mcp-presence');
  let session = null;
  function disconnect() { if (session) { session.close(); session = null; } }
  const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  process.on('exit', disconnect);
  process.on('SIGINT', () => { disconnect(); process.exit(0); });
  process.on('SIGTERM', () => { disconnect(); process.exit(0); });
  input.on('close', disconnect);
  input.on('line', line => {
    if (!line.trim()) return;
    try {
      const message = JSON.parse(line), response = handle(message);
      if (response) {
        if (message.method === 'initialize' && response.result) {
          disconnect();
          try { session = presence.connect({ client: message.params?.clientInfo, protocolVersion: response.result.protocolVersion }); } catch { session = null; }
        } else if (session && typeof message.method === 'string') session.touch(message.method);
        process.stdout.write(JSON.stringify(response) + '\n');
      }
    }
    catch { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: '解析失败' } }) + '\n'); }
  });
}
module.exports = { handle };
