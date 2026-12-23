import { chromium } from 'playwright-core'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const app = require('../../js/workbench/service')
let state = require('../../js/workbench/demo').create()
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const browser = await chromium.launch(existsSync(chrome) ? { executablePath: chrome, headless: true } : { headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/workbench') return route.fulfill({ json: { state, report: app.report(state) } })
    if (path === '/api/preview') {
      const { date, income } = request.postDataJSON()
      return route.fulfill({ json: app.previewPlan(state, date, income) })
    }
    if (path === '/api/forecast/trend') {
      const params = new URL(request.url()).searchParams
      return route.fulfill({ json: require('../../js/workbench/forecast-trend').build(state, undefined, params.get('scale'), params.get('range')) })
    }
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
    const file = join(root, 'dist', path === '/' ? 'index.html' : path.slice(1))
    try { return await route.fulfill({ body: await readFile(file), contentType: types[extname(file)] || 'application/octet-stream' }) }
    catch { return route.abort() }
  })
  await page.goto('http://workspace.test/')
  await page.getByRole('heading', { name: '账户总览' }).waitFor()
  await page.getByRole('heading', { name: '储蓄表现' }).waitFor()
  await page.getByText('明天开销参考', { exact: true }).waitFor()
  await page.getByRole('button', { name: '周', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: '周', exact: true }).getAttribute('aria-pressed'), 'true')
  await page.getByRole('button', { name: '总览', exact: true }).click()
  await page.locator('.recharts-wrapper').first().waitFor()
  await page.getByText('查看三卡余额走势').click()
  await page.getByRole('button', { name: '储蓄卡', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: '储蓄卡', exact: true }).getAttribute('aria-pressed'), 'true')
  await page.getByRole('button', { name: '三卡合计', exact: true }).click()
  if (process.env.SAVE_PREVIEW) await page.screenshot({ path: join(root, '../../ui-preview.png'), fullPage: true })
  for (const [label, heading] of [['每日余额', '每日余额'], ['分配规划', '分配规划'], ['模型分析', '模型分析'],
    ['历史台账', '历史台账'], ['设置', '设置'], ['帮助中心', '帮助中心']]) {
    await page.getByRole('link', { name: label, exact: true }).first().click()
    await page.getByRole('heading', { name: heading, exact: true }).first().waitFor()
  }
  await page.getByPlaceholder('搜索帮助内容').fill('余额')
  assert.ok(await page.locator('.help-item').count() > 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: '打开导航' }).click()
  await page.getByRole('link', { name: '每日余额', exact: true }).click()
  await page.getByRole('button', { name: '记录余额', exact: true }).click()
  await page.getByRole('dialog', { name: '记录三卡余额' }).waitFor()
  await page.keyboard.press('Escape')
  assert.deepEqual(errors, [])
  console.log('桌面、移动端、页面导航、图表和记账弹窗检查通过。')
} finally { await browser.close() }
