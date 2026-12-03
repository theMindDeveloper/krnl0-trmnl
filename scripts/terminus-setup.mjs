#!/usr/bin/env node
// Puts "KRNL0 · Today" on a Terminus server in one go, through Terminus's API:
// logs in, makes (or updates) a Poll extension with templates/today.liquid,
// points its exchange at the KRNL0 view with the key, and ticks every model
// and device. Run it again to update the template; nothing is made twice.
//
//   node scripts/terminus-setup.mjs
//
// It asks for anything not set in the environment:
//   TERMINUS_URL       e.g. https://trmnl.example.com
//   TERMINUS_LOGIN, TERMINUS_PASSWORD
//   KRNL0_VIEW_URL     e.g. https://krnl0.example.com:8443/api/v1/views/today
//   KRNL0_KEY          k0v_…
//   KRNL0_EVERY_MIN    how often Terminus fetches (default 5)
//   TERMINUS_INSECURE=1  accept Terminus's self-signed certificate (this script only)

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout, env, exit } from 'node:process'

const NAME = 'krnl0_today'
const LABEL = 'KRNL0 · Today'
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const template = readFileSync(join(root, 'templates', 'today.liquid'), 'utf8')

if (env.TERMINUS_INSECURE === '1') env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const rl = createInterface({ input: stdin, output: stdout })
async function ask(name, question, secret = false) {
  if (env[name]) return env[name].trim()
  if (secret) stdout.write('(typed text is shown) ')
  const a = (await rl.question(`${question}: `)).trim()
  if (!a) { console.error(`${name} is needed.`); exit(1) }
  return a
}

const base = (await ask('TERMINUS_URL', 'Terminus address (https://…)')).replace(/\/+$/, '')
const login = await ask('TERMINUS_LOGIN', 'Terminus login (e-mail)')
const password = await ask('TERMINUS_PASSWORD', 'Terminus password', true)
const viewUrl = await ask('KRNL0_VIEW_URL', 'KRNL0 view address (…/api/v1/views/today)')
const key = await ask('KRNL0_KEY', 'KRNL0 service key (k0v_…)', true)
const every = Math.min(59, Math.max(1, Number(env.KRNL0_EVERY_MIN ?? 5) || 5))
rl.close()
if (!/^k0v_/.test(key)) { console.error('That is not a KRNL0 service key (it starts with k0v_).'); exit(1) }
if (!/\/api\/v1\/views\/today$/.test(viewUrl)) { console.error('The view address should end in /api/v1/views/today.'); exit(1) }

let token = ''
async function call(method, path, body) {
  const r = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', accept: 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await r.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { /* not JSON */ }
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`)
  return json
}
const list = (j) => (Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : [])

// 1. Log in.
const auth = await call('POST', '/login', { login, password })
token = auth?.access_token ?? ''
if (!token) throw new Error('Terminus gave no access token: check the login.')
console.log('Logged in to Terminus.')

// 2. Every model and device, so every screen gets it.
const models = list(await call('GET', '/api/models'))
const devices = list(await call('GET', '/api/devices'))
const model_ids = models.filter((m) => !m.width || (m.width >= 600 && m.height >= 400)).map((m) => m.id)
const device_ids = devices.map((d) => d.id)
console.log(`${device_ids.length} device(s), ${model_ids.length} model(s).`)

// 3. The extension (made once, then updated).
const extension = {
  label: LABEL,
  name: NAME,
  description: 'Your day from KRNL0: focus, calendar, to-dos, habits.',
  kind: 'poll',
  tags: ['krnl0'],
  template,
  interval: every,
  unit: 'minute',
  days: [],
  last_day_of_month: false,
  start_at: new Date().toISOString().slice(0, 19),
}
const existing = list(await call('GET', '/api/extensions')).find((e) => e.name === NAME)
const saved = existing
  ? await call('PATCH', `/api/extensions/${existing.id}`, { extension, model_ids, device_ids })
  : await call('POST', '/api/extensions', { extension, model_ids, device_ids })
const id = saved?.data?.id ?? existing?.id
if (!id) throw new Error('Terminus did not say which extension it saved.')
console.log(`${existing ? 'Updated' : 'Made'} the extension "${LABEL}" (#${id}), fetching every ${every} min.`)

// 4. Its exchange: the KRNL0 view with the key.
const exchange = { template: viewUrl, verb: 'get', headers: { authorization: `Bearer ${key}`, accept: 'application/json' } }
const exchanges = list(await call('GET', `/api/extensions/${id}/exchanges`).catch(() => null))
const ex = exchanges.find((x) => typeof x.template === 'string' && x.template.includes('/api/v1/views/'))
if (ex) await call('PATCH', `/api/extensions/${id}/exchanges/${ex.id}`, { exchange })
else await call('POST', `/api/extensions/${id}/exchanges`, { exchange })
console.log('The exchange reads your KRNL0 view.')

console.log(`\nDone. In Terminus, open Extensions › ${LABEL} and press Build to draw it now,`)
console.log('or wait for its next fetch. If the exchange shows an error about the certificate,')
console.log('Terminus does not trust your KRNL0 server yet (see the README, "Terminus must trust").')
