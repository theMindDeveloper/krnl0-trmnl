// Makes the TRMNL-service copy of each template. Terminus hands the view to a
// template as source_1; TRMNL's service puts its fields at the top level. So
// the copy drops the `assign k = source_1` line and every `k.` prefix.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const src = join(root, 'templates')
const out = join(src, 'trmnl')
mkdirSync(out, { recursive: true })
for (const f of readdirSync(src).filter((f) => f.endsWith('.liquid'))) {
  let s = readFileSync(join(src, f), 'utf8')
  s = s.replace('{% assign k = source_1 %}\n', '')
  s = s.replace(/\bk\.(?=[a-zA-Z_])/g, '')
  s = s.replace(/\(source_1 in Terminus\)/g, '(its fields at the top level here)')
  s = s.replace('In Terminus the view is source_1. The TRMNL-service copy (templates/trmnl/)\n  is made from this file by scripts/build.mjs: do not edit that one.',
    'TRMNL-service copy: made from templates/' + f + ' by scripts/build.mjs.\n  Do not edit it here; the view\'s fields are at the top level.')
  if (/\bk\./.test(s) || s.includes('source_1')) throw new Error(`${f}: a k. or source_1 is left`)
  writeFileSync(join(out, f), s)
  console.log('built', join('templates', 'trmnl', f))
}
