# KRNL0 on an e-ink screen

Your day from [KRNL0](https://krnl0.com) on a TRMNL or any 800 × 480 e-ink screen: the date, what you are focusing on (or what comes next), today's calendar, your to-dos and your habits.

![Today, on a busy day](docs/today-busy.png)

KRNL0 itself has no screen code. Your KRNL0 server gives out a read-only **view** of your day (the Views API, KRNL0 0.19 and server 0.3 or newer); the screen's own service fetches it and draws it with the template in this repository.

| File | For |
|---|---|
| `templates/today.liquid` | [Terminus](https://github.com/usetrmnl/terminus), the self-hosted TRMNL server: everything stays on your own machines |
| `templates/trmnl/today.liquid` | TRMNL's own service (a private plugin) |

## 1. On your KRNL0 server

Turn the Views API on and restart the server:

```
krnl0 config set viewsApi on
```

Then make a key in the KRNL0 app: **Settings › Connected services › New key**, name it after the screen, tick **Today**. Copy the key and the address (the key is shown only once).

## 2a. Terminus

The quick way, from this folder (Node 20 or newer):

```
node scripts/terminus-setup.mjs
```

It asks for your Terminus address and login, the view address and the key, then makes the extension "KRNL0 · Today", fetches every 5 minutes, and puts it on your screens.

By hand: **Extensions › New**, kind **Poll**; an exchange with the view address (`https://<server>:8443/api/v1/views/today`) and the header `{"authorization": "Bearer k0v_…"}`; paste `templates/today.liquid` as the template; schedule every 5 minutes; tick your screen's model.

Terminus must trust your KRNL0 server's certificate: use a domain, or add the server's `https://<server>:8443/ca.crt` to Terminus (`CERTIFICATE_URLS` in its Docker setup).

## 2b. TRMNL's service

**Plugins › Private Plugin**, strategy **Polling**: the view address as the polling URL, `authorization=Bearer k0v_…` as the polling header, and `templates/trmnl/today.liquid` as the Full markup. With TRMNL's service your day and the key pass through TRMNL's servers, and your KRNL0 server must be reachable from the internet.

## Changing the template

```
npm install
npm run build      # makes templates/trmnl/ from templates/
npm run preview    # renders samples/*.json to preview/*.png (needs Python with Playwright and Pillow)
```

The view's fields are listed in the KRNL0 server's [protocol](https://github.com/theMindDeveloper/krnl0-server/blob/main/docs/architecture/protocol.md). Keep to the four greys the template uses (black, `#555`, `#aaa`, white): they fall exactly on a 2-bit panel's levels.

## License

MIT
