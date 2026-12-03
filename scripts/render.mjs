// Renders templates/today.liquid with each sample the way Terminus does
// (the view as source_1) into preview/<name>.html, 800 × 480.
// Usage: node scripts/render.mjs [samples dir] [out dir]
import { Liquid } from 'liquidjs'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, basename } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const samples = process.argv[2] ?? join(root, 'samples')
const out = process.argv[3] ?? join(root, 'preview')
mkdirSync(out, { recursive: true })
const engine = new Liquid({ strictFilters: true })
const tpl = engine.parse(readFileSync(join(root, 'templates', 'today.liquid'), 'utf8'))
const frame = (body) => `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://usetrmnl.com/css/latest/plugins.css">
<style>html,body{margin:0;width:800px;height:480px;overflow:hidden;background:#fff}</style></head>
<body><div class="screen"><div class="view view--full"><div class="layout layout--col">${body}</div></div></div></body></html>`
for (const f of readdirSync(samples).filter((f) => f.endsWith('.json'))) {
  const source_1 = JSON.parse(readFileSync(join(samples, f), 'utf8'))
  const html = await engine.render(tpl, { source_1, model: { width: 800, height: 480, bit_depth: 2 } })
  writeFileSync(join(out, basename(f, '.json') + '.html'), frame(html))
  console.log('rendered', f)
}
