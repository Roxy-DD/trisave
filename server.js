'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const app = require('./js/workbench/service');
const exportsModule = require('./js/workbench/export');
const { mode, scenario } = require('./js/workbench/mode');
const dist = path.join(__dirname, 'apps/web/dist');
const docsDist = path.join(__dirname, 'apps/docs/dist');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.map': 'application/json; charset=utf-8' };

function respond(res, status, data, type = mime['.json']) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === mime['.json'] && !Buffer.isBuffer(data) ? JSON.stringify(data) : data);
}
async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 16_000_000) throw new Error('文件过大');
  }
  return JSON.parse(body || '{}');
}
function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/api/openapi')
        return respond(res, 200, JSON.parse(fs.readFileSync(path.join(__dirname, 'docs/openapi.json'), 'utf8')));
      if (req.method === 'GET' && url.pathname === '/api/workbench') {
        const state = app.read();
        return respond(res, 200, { mode, scenario, state, report: app.report(state) });
      }
      if (req.method === 'GET' && url.pathname === '/api/integrations') {
        const args = [path.join(__dirname, 'mcp-server.js'), '--mode=' + mode, '--scenario=' + scenario];
        // Resolve both the Node executable and entry script from the running
        // process/package, so copied release folders always show their own paths.
        return respond(res, 200, { command: process.execPath, args, tools: require('./js/workbench/mcp').tools.map(t => t.name),
          status: require('./js/workbench/mcp-presence').status() });
      }
      if (req.method === 'POST' && url.pathname === '/api/actions') {
        const { type, payload } = await readBody(req);
        const state = app.execute(type, payload);
        return respond(res, 200, { mode, scenario, state, report: app.report(state) });
      }
      if (req.method === 'POST' && url.pathname === '/api/import/preview') {
        const state = app.validateBackup(await readBody(req));
        return respond(res, 200, { cycles: state.cycles.length, observations: state.observations.length, widgets: state.widgets.length });
      }
      if (req.method === 'POST' && url.pathname === '/api/preview') {
        const { date, income } = await readBody(req);
        return respond(res, 200, app.previewPlan(app.read(), date, income));
      }
      if (req.method === 'GET' && url.pathname === '/api/forecast/trend') {
        const trend = require('./js/workbench/forecast-trend').build(app.read(), undefined,
          url.searchParams.get('scale') || 'day', url.searchParams.get('range') || '1m');
        return respond(res, 200, trend);
      }
      if (req.method === 'GET' && url.pathname === '/api/exports') {
        const state = app.read(), kind = url.searchParams.get('kind');
        if (kind === 'backup') return respond(res, 200, state);
        if (kind === 'ai') return respond(res, 200, exportsModule.aiPackage(state));
        if (kind === 'observations' || kind === 'cycles' || kind === 'scores')
          return respond(res, 200, exportsModule.csv(state, kind), 'text/csv; charset=utf-8');
        if (kind === 'report') return respond(res, 200, exportsModule.printable(state), mime['.html']);
        return respond(res, 400, { error: '未知导出格式' });
      }
      if (url.pathname.startsWith('/api/')) return respond(res, 404, { error: '接口不存在' });
      if (req.method !== 'GET') return respond(res, 405, { error: '不支持的请求' });
      if (url.pathname === '/docs') {
        res.writeHead(302, { Location: '/docs/', 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (url.pathname.startsWith('/docs/')) {
        if (!fs.existsSync(path.join(docsDist, 'index.html')))
          return respond(res, 404, '文档站尚未构建，请先运行 pnpm docs:build。', 'text/plain; charset=utf-8');
        const relative = decodeURIComponent(url.pathname.slice('/docs'.length));
        const resolved = path.resolve(docsDist, '.' + relative);
        const file = relative.endsWith('/') ? path.join(resolved, 'index.html') : resolved;
        if (!file.startsWith(docsDist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
          return respond(res, 404, '文档页面不存在', 'text/plain; charset=utf-8');
        return respond(res, 200, fs.readFileSync(file), mime[path.extname(file).toLowerCase()] || 'application/octet-stream');
      }
      const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const file = path.resolve(dist, '.' + relative);
      if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
        return respond(res, 404, { error: '页面不存在，请先构建前端' });
      return respond(res, 200, fs.readFileSync(file), mime[path.extname(file)] || 'application/octet-stream');
    } catch (error) {
      if (!res.headersSent) respond(res, 400, { error: error.message || '操作失败' });
      else res.end();
    }
  });
}
if (require.main === module) {
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error('前端尚未构建。请先运行 pnpm install 和 pnpm build。');
    process.exit(1);
  }
  const preferred = process.env.PORT ? Number(process.env.PORT) : 8765;
  if (!Number.isInteger(preferred) || preferred < 1 || preferred > 65535) {
    console.error('PORT 必须为 1 至 65535 的整数。'); process.exit(1);
  }
  const server = createServer();
  let port = preferred;
  server.on('error', error => {
    if (error.code === 'EADDRINUSE' && !process.env.PORT && port < Math.min(65535, preferred + 9)) {
      console.log('端口 ' + port + ' 已占用，尝试 ' + (port + 1));
      server.listen(++port, '127.0.0.1');
    } else {
      console.error('启动失败：' + error.message); process.exitCode = 1;
    }
  });
  server.on('listening', () => {
    const url = 'http://127.0.0.1:' + port;
    console.log('Trisave 三卡储蓄工作台 · ' + (mode === 'development' ? '开发模式' : '正式模式') + ' ' + url);
    console.log('请保持此窗口打开。按 Ctrl+C 停止服务。');
    if (process.argv.includes('--open')) {
      const { spawn } = require('node:child_process');
      const [command, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
        : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
      const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
      child.on('error', () => console.log('请手动打开上面的地址。'));
      child.unref();
    }
  });
  server.listen(port, '127.0.0.1');
}
module.exports = { createServer };
