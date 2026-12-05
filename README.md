# KRNL0 on an e-ink screen

Your day from [KRNL0](https://krnl0.com) on a TRMNL or any 800 × 480 e-ink screen. Five screens to choose from, or rotate through in a playlist:

| | |
|---|---|
| **Today** — what you are focusing on or what comes next, today's calendar, your to-dos, your habits. ![Today](docs/today.png) | **Day clock** — the day as the KRNL0 Clock shows it: two 12-hour dials, every block in its own shade, how long each takes, and the whole day as a bar. ![Day clock](docs/clock.png) |
| **Calendar** — today's calendar on the whole screen, blocks sized by their length, tasks without a time beside it. ![Calendar](docs/calendar.png) | **Week** — Monday to Sunday side by side, with how full each day is. ![Week](docs/week.png) |
| **Overview** — all of it together: the half of the day you are in, now, calendar, to-dos, habits. ![Overview](docs/overview.png) | |

Every screen shows your screen's battery, its Wi-Fi signal, and when it was last updated at the top (Terminus fetches your day each time it draws, so "Updated" is also the last sync).

The screens use only four greys (black, `#555`, `#aaa`, white) and a stripe pattern, which fall exactly on a 2-bit panel's levels, so nothing is dithered.

KRNL0 itself has no screen code. Your KRNL0 server gives out a read-only **view** of your day (the Views API: KRNL0 0.19 and KRNL0 server 0.3 or newer); the screen's own service fetches it and draws it with these templates.

| Folder | For |
|---|---|
| `templates/` | [Terminus](https://github.com/usetrmnl/terminus), the self-hosted TRMNL server: everything stays on your own machines |
| `templates/trmnl/` | TRMNL's own service (a private plugin) |

## 1. On your KRNL0 server

Turn the Views API on and restart the server:

```
krnl0 config set viewsApi on
```

Then make a key in the KRNL0 app: **Settings › Connected services › New key**, name it after the screen, tick **Today** and **Week**. Copy the key and the address (the key is shown only once).

## 2a. Terminus

The quick way, from this folder (Node 20 or newer):

```
node scripts/terminus-setup.mjs
```

It asks for your Terminus address and login, your KRNL0 server's address and the key, then makes one extension per screen ("KRNL0 · Today", "KRNL0 · Day clock", …) that fetches your day every minute, puts them in a "KRNL0" playlist, and gives that playlist to any screen that has none. Only some? `KRNL0_TEMPLATES=today,clock node scripts/terminus-setup.mjs`. Run it again after an update to get the newest templates.

By hand: **Extensions › New**, kind **Poll**; an exchange with the view address (`https://<server>:8443/api/v1/views/today`, or `…/views/week` for the Week screen) and the header `{"authorization": "Bearer k0v_…"}`; paste the template; schedule every minute; tick your screen's model.

### Old screens showing through, text breaking up

If after a few updates the screen shows the previous screens faintly behind the new one and the text turns into dots, the screen is drawing each update with a **partial refresh**: it only flips the pixels that changed and wipes itself clean once every 8 updates. A playlist moves to a different screen at every wake, so the leftovers pile up. Turn on a full refresh for the screen: **Devices › your screen › Edit › Display Compatibility**, save, and press the screen's button. Each update then blinks once and leaves a clean picture. `terminus-setup.mjs` turns this on for every screen that shows the KRNL0 playlist (`KRNL0_FULL_REFRESH=0` leaves it alone).

**Terminus must trust your KRNL0 server's certificate**: use a domain with a public certificate, or add the server's `https://<server>:8443/ca.crt` to Terminus (`CERTIFICATE_URLS` in its Docker setup).

### How fast changes show

Terminus fetches your day every minute, so whenever your screen wakes it gets your day as it is now. The screen itself sleeps between wakes to save its battery: set how often it wakes in Terminus, **Devices › your screen › Refresh rate** (900 = every 15 minutes, 300 = every 5). Pressing its button wakes it at once. Moving a task around many times changes nothing extra: the next fetch simply has where it ended up.

## 2b. TRMNL's service

**Plugins › Private Plugin**, strategy **Polling**: the view address as the polling URL, `authorization=Bearer k0v_…` as the polling header, and a file from `templates/trmnl/` as the Full markup. With TRMNL's service your day and the key pass through TRMNL's servers, and your KRNL0 server must be reachable from the internet.

## Changing a template

```
npm install
npm run build      # makes templates/trmnl/ from templates/
npm run preview    # renders samples/*.json to preview/*.png (needs Python with Playwright and Pillow)
```

The view's fields are listed in the KRNL0 server's [protocol](https://github.com/theMindDeveloper/krnl0-server/blob/main/docs/architecture/protocol.md).

## License

MIT
