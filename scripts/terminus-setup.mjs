#!/usr/bin/env node
// Puts the KRNL0 screens on a Terminus server in one go, through Terminus's
// API: logs in, makes (or updates) one Poll extension per template, points
// each exchange at its KRNL0 view with the key, and ticks every model and
// device. Run it again to update; nothing is made twice.
//
//   node scripts/terminus-setup.mjs
//
// It asks for anything not set in the environment:
//   TERMINUS_URL       e.g. https://trmnl.example.com
//   TERMINUS_LOGIN, TERMINUS_PASSWORD
//   KRNL0_SERVER       your KRNL0 server, e.g. https://krnl0.example.com:8443
//   KRNL0_KEY          k0v_… (a key that may read "today" and "week")
//   KRNL0_TEMPLATES    which ones, e.g. today,clock (default: all five)
//   KRNL0_EVERY_MIN    how often Terminus fetches (default 1: the screen always gets the
//                      newest day when it wakes; an unchanged day costs the server nothing)
//   KRNL0_FULL_REFRESH=0  leave the screens' refresh mode alone (default: every screen that
//                      shows the KRNL0 playlist gets a full refresh on each update; see below)
//   TERMINUS_INSECURE=1  accept Terminus's self-signed certificate (this script only)

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout, env, exit } from 'node:process'

const TEMPLATES = {
  today: { label: 'KRNL0 · Today', view: 'today', about: 'Focus or next, calendar, to-dos, habits.' },
  clock: { label: 'KRNL0 · Day clock', view: 'today', about: 'The day in two 12-hour dials, each block in its own shade.' },
  calendar: { label: 'KRNL0 · Calendar', view: 'today', about: "Today's calendar on the whole screen." },
  week: { label: 'KRNL0 · Week', view: 'week', about: 'Monday to Sunday side by side.' },
  overview: { label: 'KRNL0 · Overview', view: 'today', about: 'Dial, now, calendar, to-dos and habits together.' },
}
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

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
const server = (await ask('KRNL0_SERVER', 'KRNL0 server address (https://…:8443)')).replace(/\/+$/, '').replace(/\/api\/v1.*$/, '')
const key = await ask('KRNL0_KEY', 'KRNL0 service key (k0v_…)', true)
const every = Math.min(59, Math.max(1, Number(env.KRNL0_EVERY_MIN ?? 1) || 1))
const fullRefresh = env.KRNL0_FULL_REFRESH !== '0'
rl.close()
const chosen = (env.KRNL0_TEMPLATES ?? Object.keys(TEMPLATES).join(',')).split(',').map((t) => t.trim()).filter(Boolean)
for (const t of chosen) if (!TEMPLATES[t]) { console.error(`No template called ${t} (${Object.keys(TEMPLATES).join(', ')}).`); exit(1) }
if (!/^k0v_/.test(key)) { console.error('That is not a KRNL0 service key (it starts with k0v_).'); exit(1) }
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

// 3. One extension per template (made once, then updated), each with its exchange.
const all = list(await call('GET', '/api/extensions'))
for (const t of chosen) {
  const def = TEMPLATES[t]
  const name = `krnl0_${t}`
  const extension = {
    label: def.label,
    name,
    description: def.about,
    kind: 'poll',
    tags: ['krnl0'],
    template: readFileSync(join(root, 'templates', `${t}.liquid`), 'utf8'),
    interval: every,
    unit: 'minute',
    days: [],
    last_day_of_month: false,
    start_at: new Date().toISOString().slice(0, 19),
  }
  const existing = all.find((e) => e.name === name)
  const saved = existing
    ? await call('PATCH', `/api/extensions/${existing.id}`, { extension, model_ids, device_ids })
    : await call('POST', '/api/extensions', { extension, model_ids, device_ids })
  const id = saved?.data?.id ?? existing?.id
  if (!id) throw new Error(`Terminus did not say which extension it saved for ${t}.`)
  const exchange = { template: `${server}/api/v1/views/${def.view}`, verb: 'get', headers: { authorization: `Bearer ${key}`, accept: 'application/json' } }
  const exchanges = list(await call('GET', `/api/extensions/${id}/exchanges`).catch(() => null))
  const ex = exchanges.find((x) => typeof x.template === 'string' && x.template.includes('/api/v1/views/'))
  if (ex) await call('PATCH', `/api/extensions/${id}/exchanges/${ex.id}`, { exchange })
  else await call('POST', `/api/extensions/${id}/exchanges`, { exchange })
  console.log(`${existing ? 'Updated' : 'Made'} "${def.label}" (#${id}): reads ${def.view}, every ${every} min.`)
}

// 4. A "KRNL0" playlist with the KRNL0 screens, for every device that has no
// playlist yet (a device without one shows "Can't find playlist with ID: nil").
// Devices that already have a playlist are left alone.
const screens = list(await call('GET', '/api/screens'))
const labels = chosen.map((t) => TEMPLATES[t].label)
const rank = (x) => labels.findIndex((l) => String(x.label ?? x.name ?? '').includes(l))
const ours = screens.filter((x) => rank(x) >= 0).sort((a, b) => rank(a) - rank(b))
if (ours.length === 0) {
  console.log('\nNo KRNL0 screens yet: open Extensions, press Build on each KRNL0 one, then run this again to make the playlist.')
} else {
  // Reuse a playlist called KRNL0, also one made by hand (Terminus wants labels unique).
  const pl = list(await call('GET', '/api/playlists')).find((x) => String(x.name ?? '').toLowerCase() === 'krnl0' || String(x.label ?? '').toLowerCase() === 'krnl0')
  const playlist = { name: pl?.name ?? 'krnl0', label: pl?.label ?? 'KRNL0', items: ours.map((x) => ({ screen_id: x.id })) }
  const saved = pl ? await call('PATCH', `/api/playlists/${pl.id}`, { playlist }) : await call('POST', '/api/playlists', { playlist })
  const plId = saved?.data?.id ?? pl?.id
  console.log(`${pl ? 'Updated' : 'Made'} the playlist "KRNL0" with ${ours.length} screen(s).`)
  // Full refresh on every update (Terminus's "Display Compatibility"). A black-and-white
  // picture is otherwise drawn with a partial refresh: the panel only flips the pixels that
  // differ and is wiped clean once every 8 updates. The playlist moves to a different screen
  // at each wake, so the old screens stay faintly behind the new one and the text breaks up
  // within a few updates. A full refresh blinks once and leaves a clean picture each time.
  for (const d of devices) {
    const name = d.label ?? d.friendly_id ?? `Device #${d.id}`
    if (d.playlist_id && d.playlist_id !== plId) { console.log(`${name} keeps its own playlist; pick "KRNL0" for it in Devices to show these screens.`); continue }
    const device = {}
    if (!d.playlist_id) device.playlist_id = plId
    if (fullRefresh && d.display_compatibility !== true) device.display_compatibility = true
    if (Object.keys(device).length > 0) await call('PATCH', `/api/devices/${d.id}`, { device })
    console.log(`${name} shows the "KRNL0" playlist${fullRefresh ? ', with a full refresh on each update' : ''}.`)
  }
}

console.log('\nDone. Press the button on your screen to fetch now, or wait for its next wake.')
console.log('A KRNL0 screen that says it cannot read your day means Terminus cannot reach your')
console.log('KRNL0 server or does not trust its certificate (see the README, "Terminus must trust").')
