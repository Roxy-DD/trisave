'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const project = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const dist = path.join(root, 'apps/web/dist');
const docsDist = path.join(root, 'apps/docs/dist');
if (!fs.existsSync(path.join(dist, 'index.html')) || !fs.existsSync(path.join(docsDist, 'index.html'))) {
  console.error('请先运行 pnpm build 与 pnpm docs:build。'); process.exit(1);
}
const base = path.resolve(process.env.TRISAVE_RELEASE_DIR || path.join(root, 'release'));
const target = path.join(base, `${project.name}-` + new Date().toISOString().replace(/[:.]/g, '-') + '-' + process.pid);
fs.mkdirSync(target, { recursive: true });
function copy(relative) {
  const destination = path.join(target, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, relative), destination);
}
for (const file of ['server.js', 'mcp-server.js', 'LICENSE', '启动正式版.cmd', 'docs/guide.md', 'docs/plugins.md', 'docs/api.md', 'docs/openapi.json',
  'docs/forecast-design.md', 'docs/charts.md', 'docs/changelog.md']) copy(file);
fs.cpSync(path.join(root, 'docs/assets'), path.join(target, 'docs/assets'), { recursive: true });
for (const name of fs.readdirSync(path.join(root, 'js/workbench'))) {
  if (name === 'demo.js') continue;
  if (name === 'engines') { copy('js/workbench/engines/index.js'); continue; }
  if (name.endsWith('.js')) copy('js/workbench/' + name);
}
fs.mkdirSync(path.join(target, 'apps/web'), { recursive: true });
fs.cpSync(dist, path.join(target, 'apps/web/dist'), { recursive: true });
fs.mkdirSync(path.join(target, 'apps/docs'), { recursive: true });
fs.cpSync(docsDist, path.join(target, 'apps/docs/dist'), { recursive: true });
fs.writeFileSync(path.join(target, 'release-mode.json'), JSON.stringify({ mode: 'production', version: 2 }, null, 2));
fs.writeFileSync(path.join(target, 'package.json'), JSON.stringify({
  name: project.name, version: project.version, private: true, license: project.license,
  scripts: { start: 'node server.js --mode=production', mcp: 'node mcp-server.js --mode=production' },
  engines: { node: '>=24' }
}, null, 2));
fs.writeFileSync(path.join(target, 'README.md'), [
  '# Trisave · 正式发布包',
  '',
  '需要 Node.js 24 或更新版本。双击「启动正式版.cmd」，或在当前目录运行 `node server.js`。',
  '首次使用会创建空工作区，数据保存在本目录的 `data/production/workbench.sqlite`；本包只支持正式模式，不含开发数据或本地账本。',
  '',
  '默认访问 `http://127.0.0.1:8765`；可用 `PORT` 指定端口。设置页可导出完整备份、CSV、AI 数据包并查看 MCP 真实连接状态。',
  '内置文档站可从 `http://127.0.0.1:8765/docs/` 打开（实际端口以启动日志为准），含全文搜索与交互式 API 参考。',
  '许可证：GNU Affero General Public License v3.0（AGPL-3.0-only），完整条文见 [LICENSE](LICENSE)。',
  '',
  '## 文档',
  '',
  '- [使用与计算口径](docs/guide.md)',
  '- [预测、趋势与模型可靠性](docs/forecast-design.md)',
  '- [图表、轮播与缩放](docs/charts.md)',
  '- [模型、视图与 AI 建议](docs/plugins.md)',
  '- [HTTP 与 MCP 接口](docs/api.md)',
  '- [OpenAPI 3.1 规范](docs/openapi.json)',
  '- [更新记录](docs/changelog.md)',
  '',
].join('\n'));
console.log('发布包已生成：' + target);
