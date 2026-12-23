import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'

const rawBase = process.env.DOCS_BASE || '/docs/'
const base = rawBase.endsWith('/') ? rawBase : rawBase + '/'
const site = process.env.DOCS_SITE || 'http://127.0.0.1:8765'
const repo = process.env.DOCS_REPO_URL || ''
const apiTarget = process.env.DOCS_API_TARGET || `http://127.0.0.1:${process.env.PORT || '8765'}`

export default defineConfig({
  site,
  base,
  server: { host: '127.0.0.1', port: Number(process.env.DOCS_PORT || 4321) },
  vite: {
    // Match only /api or /api/… so the docs route /api-reference/ is not proxied.
    server: { proxy: { '^/api(?:/|$)': apiTarget } },
    preview: { proxy: { '^/api(?:/|$)': apiTarget } },
  },
  integrations: [
    starlight({
      title: 'Trisave · 三卡储蓄',
      description: '本地优先的三卡资金规划、余额记录、预测与储蓄分析工作台',
      defaultLocale: 'root',
      locales: { root: { label: '简体中文', lang: 'zh-CN' } },
      customCss: ['./src/styles/custom.css'],
      social: repo ? [{ icon: 'github', label: 'GitHub 仓库', href: repo }] : [],
      sidebar: [
        { label: '开始', items: [
          { label: '项目概览', slug: 'index' },
          { label: '使用指南', slug: 'guides/guide' },
        ] },
        { label: '口径与交互', items: [
          { label: '预测与模型可靠性', slug: 'guides/forecast-design' },
          { label: '图表、轮播与缩放', slug: 'guides/charts' },
          { label: '模型、视图与 AI 建议', slug: 'guides/plugins' },
        ] },
        { label: '接口与集成', items: [
          { label: '交互式 API 参考', slug: 'api-reference' },
          { label: 'HTTP 与 MCP 接口', slug: 'guides/api' },
        ] },
        { label: '更新', items: [
          { label: '更新记录', slug: 'guides/changelog' },
        ] },
      ],
    }),
  ],
})
