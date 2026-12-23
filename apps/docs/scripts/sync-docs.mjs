// Build the Starlight content tree from the canonical Markdown in /docs.
// Generated files are ignored by git; edit /docs/*.md (and README.md) instead.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(siteRoot, '..', '..')
const sourceDir = path.join(repoRoot, 'docs')
const outDir = path.join(siteRoot, 'src', 'content', 'docs', 'guides')
const publicDir = path.join(siteRoot, 'public')

const pages = {
  guide: '三卡使用指南：页面操作、三卡规则、余额口径与设置',
  'forecast-design': '预测方法、区间、当前周期、趋势与模型可靠性',
  charts: 'SVG 图表渲染、周期切换不闪烁、通用缩放平移与模型观察轮播',
  plugins: '内置模型版本、声明式展示视图、实时信号与 AI 顾问建议',
  api: 'HTTP 路由、动作、导出、MCP 工具、资源、提示词与真实心跳状态',
  changelog: '项目功能更新、兼容性与验证记录',
}

function rewriteLinks(text, file) {
  let fenced = false
  return text.split(/\r?\n/).map(line => {
    if (/^\s*```/.test(line)) { fenced = !fenced; return line }
    if (fenced) return line
    return line.replace(/\[([^\]]+)\]\((?:<([^>]+)>|([^)\s]+))\)/g, (whole, label, angled, plain) => {
      const raw = angled || plain
      if (/^(https?:|mailto:|#)/.test(raw)) return whole
      const [target, anchor] = raw.split('#')
      const decoded = decodeURIComponent(target)
      const resolved = path.resolve(sourceDir, decoded)
      if (resolved === sourceDir || resolved.startsWith(sourceDir + path.sep)) {
        const rel = path.relative(sourceDir, resolved).replace(/\\/g, '/')
        if (rel.endsWith('.md')) {
          const slug = path.basename(rel, '.md')
          return `[${label}](../${slug}/${anchor ? '#' + anchor : ''})`
        }
        if (rel === 'openapi.json') return `[${label}](../../openapi.json${anchor ? '#' + anchor : ''})`
        if (rel.startsWith('assets/')) return `[${label}](../../../${rel}${anchor ? '#' + anchor : ''})`
      }
      // Links to implementation files are useful on GitHub; on the rendered
      // docs site show their repository-relative path as inline code.
      const repoPath = raw.replace(/^\.\//, '').replace(/^\.\.\//, '')
      return '`' + repoPath + '`'
    })
  }).join('\n')
}

fs.rmSync(outDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })
fs.mkdirSync(path.join(publicDir, 'scalar'), { recursive: true })

for (const file of fs.readdirSync(sourceDir).filter(name => name.endsWith('.md')).sort()) {
  const slug = path.basename(file, '.md')
  const raw = fs.readFileSync(path.join(sourceDir, file), 'utf8')
  const lines = raw.split(/\r?\n/)
  const headingIndex = lines.findIndex(line => /^#\s+/.test(line))
  if (headingIndex < 0) throw new Error(`${file}: missing level-1 heading`)
  const title = lines[headingIndex].replace(/^#\s+/, '').trim()
  lines.splice(headingIndex, 1)
  const body = rewriteLinks(lines.join('\n').replace(/^\s+/, ''), file).trim()
  const callout = slug === 'api'
    ? '\n\n:::tip[交互式 API 参考]\n可在 [Scalar API 参考](../../api-reference/) 中搜索接口、查看参数与响应示例，并在本机后端运行时直接发送请求。\n:::'
    : ''
  const frontmatter = ['---', `title: ${JSON.stringify(title)}`, `description: ${JSON.stringify(pages[slug] || title)}`, '---', ''].join('\n')
  fs.writeFileSync(path.join(outDir, slug + '.md'), frontmatter + body + callout + '\n', 'utf8')
}

// Static assets for offline/local use: Scalar's UMD bundle is served from the
// docs origin instead of jsDelivr, and the live OpenAPI document is copied in.
const scalarBundle = path.join(siteRoot, 'node_modules', '@scalar', 'api-reference', 'dist', 'browser', 'standalone.js')
fs.copyFileSync(scalarBundle, path.join(publicDir, 'scalar', 'standalone.js'))
fs.copyFileSync(path.join(sourceDir, 'openapi.json'), path.join(publicDir, 'openapi.json'))
const assetsDir = path.join(sourceDir, 'assets')
fs.rmSync(path.join(publicDir, 'assets'), { recursive: true, force: true })
const srcAssets = path.join(siteRoot, 'src', 'assets')
fs.rmSync(srcAssets, { recursive: true, force: true })
if (fs.existsSync(assetsDir)) {
  // public/ serves raw homepage figures; src/assets lets Astro optimize and
  // base-prefix images referenced from generated guides pages.
  fs.cpSync(assetsDir, path.join(publicDir, 'assets'), { recursive: true })
  fs.cpSync(assetsDir, srcAssets, { recursive: true })
}
console.log(`Synced ${Object.keys(pages).length} docs pages, openapi.json, screenshots and Scalar standalone.js`)
