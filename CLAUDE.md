# EvenSquare (formerly Ourfolio, originally Kopā)

Installable PWA for sharing finances (couples, families, flatmates, solo). Syncs through the user's own Google Drive (one JSON file per space, plus a private "My spending" file), imports bank statements (Revolut/UBS CSV/XLSX, PDF best-effort) with auto-categories, shows who owes whom, and has analytics. May be sold on Etsy.

Full product spec: `PROJECT_PROMPT.md`. Current state and next step: `STATUS.md`. Hosting + OAuth setup: `README.md`.

## Tech stack
- Vanilla JS, HTML, CSS. **No build step, no npm, no framework.**
- CDN libraries: Chart.js 4.4.4, SheetJS 0.20.3, pdf.js 4.4.168 (lazy-loaded), Google Identity Services.
- Storage: IndexedDB db `evensquare`, store `kv`, key `evensquare.v1` = data (localStorage fallback if IndexedDB is blocked; old localStorage data is merged in on first load). localStorage keeps `evensquare.local` = device prefs, `evensquare.token` / `evensquare.rt` (sealed refresh token) and other small `evensquare.*` keys.
- Optional sign-in helper `worker/worker.js` (Cloudflare Worker, holds the OAuth client secret, stateless). Enabled by `tokenServer` in `config.js`; without it the app uses 1-hour token sign-in. Setup in README.
- Service worker cache `evensquare-v1`. Bump it when the shell file list changes.
- Google OAuth Client ID in `config.js` (`window.EVENSQUARE_CONFIG.googleClientId`) or pasted in Settings.

## File map
| File | Role |
|---|---|
| `index.html` | App shell, loads CDN libs then `import.js`, `sync.js`, `app.js` |
| `app.js` | Main app: utils, store, model/merge, sync orchestration, routing, views, charts, modals, import flow, actions, boot |
| `sync.js` | Google Drive sync (`K.sync`): OAuth token, folder `EvenSquare`, read/write space files, sharing |
| `import.js` | Bank statement parsing, cleaning, merchant detection, auto-categorisation (CH/EU keyword dictionary) |
| `config.js` | Host config (Google Client ID, Picker key, optional `tokenServer`) |
| `worker/` | Cloudflare Worker sign-in helper (code exchange + refresh), `wrangler.toml` |
| `styles.css` | All styles (Newsreader (titles) + Geist (UI and numbers), warm neutrals, sage accent, light/dark) |
| `manifest.webmanifest`, `sw.js`, `icon*.{svg,png}` | PWA install + offline |

## Conventions
- Everything hangs off the global namespace `K` (`window.K`). Each file is an IIFE with `'use strict'`.
- Records carry `updatedAt` and use soft-delete tombstones (`deleted`); merging is per record, latest edit wins. Never hard-delete records in data that syncs.
- Keep it dependency-free; add libraries only via CDN with a pinned version.
- Check JS with `node --check <file>` after edits.

## Run locally
```bash
python3 -m http.server 8080
```
Then open http://localhost:8080. Drive sync only works on an origin listed in the OAuth client (localhost:8080 can be added for testing).

## Session rule
**Update `STATUS.md` at the end of every session:** Done / In progress / Next step / Session log.
