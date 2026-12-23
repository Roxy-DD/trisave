'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const packaged = fs.existsSync(path.join(root, 'release-mode.json'));
function requestedMode(args = process.argv.slice(2), env = process.env) {
  const flag = args.find(a => a.startsWith('--mode='));
  const index = args.indexOf('--mode');
  const mode = flag ? flag.slice(7) : index >= 0 ? args[index + 1] : env.TRISAVE_MODE || 'production';
  if (!['development', 'production'].includes(mode)) throw new Error('模式须为 development 或 production');
  if (packaged && mode !== 'production') throw new Error('发布包只支持正式模式');
  return mode;
}
const mode = requestedMode();
const scenario = process.argv.find(a => a.startsWith('--scenario='))?.slice(11) || 'workspace';
if (!['workspace', 'stress'].includes(scenario) || (scenario !== 'workspace' && mode !== 'development'))
  throw new Error('场景测试仅可在开发模式使用');
function dataDirectory() {
  const base = path.resolve(process.env.TRISAVE_DATA_DIR || path.join(root, 'data'));
  if (mode === 'development') {
    const current = path.join(base, 'development');
    if (scenario === 'stress') return path.join(current, 'scenarios', 'stress');
    // Keep an existing pre-mode workbench as the development workspace.
    if (!fs.existsSync(path.join(current, 'workbench.sqlite')) && fs.existsSync(path.join(base, 'workbench.sqlite'))) return base;
    return current;
  }
  return path.join(base, 'production');
}
module.exports = { mode, scenario, packaged, requestedMode, dataDirectory };
