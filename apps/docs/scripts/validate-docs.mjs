// Documentation quality gate used by `pnpm docs:dev` and `pnpm docs:build`.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validate } from '@scalar/openapi-parser'

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(siteRoot, '..', '..')
const docsDir = path.join(repoRoot, 'docs')

const specPath = path.join(docsDir, 'openapi.json')
const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'))
const result = await validate(spec)
if (!result.valid) {
  console.error('OpenAPI validation failed:')
  for (const error of result.errors || []) console.error('-', typeof error === 'string' ? error : JSON.stringify(error))
  process.exit(1)
}

const files = [
  path.join(repoRoot, 'README.md'),
  ...fs.readdirSync(docsDir).filter(name => name.endsWith('.md')).sort().map(name => path.join(docsDir, name)),
]
const broken = []
let links = 0
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const re = /\[[^\]]*\]\((?:<([^>]+)>|([^)\s]+))\)/g
  let match
  while ((match = re.exec(text))) {
    const raw = match[1] || match[2]
    if (/^(https?:|mailto:|#)/.test(raw)) continue
    links++
    const clean = raw.split('#')[0]
    if (!clean) continue
    const target = path.resolve(path.dirname(file), decodeURIComponent(clean))
    if (!fs.existsSync(target)) broken.push(`${path.relative(repoRoot, file)} -> ${raw}`)
  }
}
if (broken.length) {
  console.error('Broken local documentation links:')
  for (const item of broken) console.error('-', item)
  process.exit(1)
}

for (const required of ['guide.md', 'forecast-design.md', 'charts.md', 'plugins.md', 'api.md', 'changelog.md', 'openapi.json']) {
  if (!fs.existsSync(path.join(docsDir, required))) {
    console.error(`Missing required documentation source: docs/${required}`)
    process.exit(1)
  }
}

console.log(`Docs validation passed: OpenAPI ${spec.openapi} (${Object.keys(spec.paths).length} paths, ${Object.keys(spec.components?.schemas || {}).length} schemas), ${files.length} Markdown files, ${links} local links`)
