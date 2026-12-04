// Renders every template with every sample the way Terminus does (the view
// as source_1) into preview/<template>-<sample>.html, 800 × 480.
// week.liquid takes samples/week-*.json; the others take the "today" samples.
// Usage: node scripts/render.mjs [samples dir] [out dir]
import { Liquid } from 'liquidjs'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, basename } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const samples = process.argv[2] ?? join(root, 'samples')
const out = process.argv[3] ?? join(root, 'preview')
mkdirSync(out, { recursive: true })
const engine = new Liquid({ strictFilters: true })
const frame = (body) => `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://usetrmnl.com/css/latest/plugins.css">
<style>html,body{margin:0;width:800px;height:480px;overflow:hidden;background:#fff}</style></head>
<body><div class="screen"><div class="view view--full"><div class="layout layout--col">${body}</div></div></div></body></html>`
const files = readdirSync(samples).filter((f) => f.endsWith('.json'))
for (const t of readdirSync(join(root, 'templates')).filter((f) => f.endsWith('.liquid'))) {
  const name = basename(t, '.liquid')
  const tpl = engine.parse(readFileSync(join(root, 'templates', t), 'utf8'))
  for (const f of files.filter((f) => (name === 'week') === f.startsWith('week-'))) {
    const source_1 = JSON.parse(readFileSync(join(samples, f), 'utf8'))
    const html = await engine.render(tpl, { source_1, model: { width: 800, height: 480, bit_depth: 2 }, extension: { device: { battery_percentage: 76, wifi_percentage: 62 } } })
    writeFileSync(join(out, `${name}-${basename(f, '.json')}.html`), frame(html))
  }
  console.log('rendered', t)
}
