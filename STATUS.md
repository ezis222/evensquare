# Status: EvenSquare (formerly Ourfolio, originally Kopā) — shared finances app
Updated: 2026-12-01
## Goal
An installable PWA for sharing finances (couples/families/solo). It auto-syncs via Google Drive, imports bank statements (CSV/XLSX/PDF) with cleaning and auto-categories, shows who owes whom per month and in total, and has strong analytics. **It may be sold on Etsy or elsewhere.** Full spec: `PROJECT_PROMPT.md`.
## Done (newest first)
- 2026-12-01: Published: repo https://github.com/ezis222/evensquare (public), GitHub Pages https://ezis222.github.io/evensquare/ from `main` / root.
- 2026-12-01: Renamed **Ourfolio → EvenSquare** everywhere: UI, title, manifest, Drive folder `EvenSquare`, files `EvenSquare – <space>.json` / `EvenSquare – My spending (private).json`, appProperties key `evensquare`, localStorage `evensquare.*`, `window.EVENSQUARE_CONFIG`, SW cache `evensquare-v1`. sync.js copies old `ourfolio.*` keys to `evensquare.*` on first load (tested). New icon: two overlapping rounded squares.
- 2026-12-01: Set up in Claude Code at `~/Code/ourfolio`: CLAUDE.md, .gitignore, git repo. Local smoke test passed (create space, add expense, Revolut CSV import incl. reverted/top-up/duplicate handling, all views, mobile layout, 0 console errors).
- 2026-12-01: Moving to Claude Code (desktop). This folder is now the source of truth.
- Renamed to **Ourfolio** everywhere: UI, title, manifest, Drive folder `Ourfolio`, files `Ourfolio – <space>.json` / `Ourfolio – My spending (private).json`, appProperties key `ourfolio`, localStorage `ourfolio.v1` / `ourfolio.local` / `ourfolio.*`, `window.OURFOLIO_CONFIG`, SW cache `ourfolio-v1`. The JS namespace stays `K`.
- v0.2: private "My spending" space plus its own dashboard.
- v0.1: full app (dashboard, transactions, import Revolut/UBS/XLSX/PDF, splits, settle up, settings, Drive sync, PWA).
## In progress
- Google OAuth Client ID setup (README.md §2). Authorised JavaScript origin = `https://ezis222.github.io`.
## Decisions & facts
- Name: **EvenSquare** (2026-12-01), picked after screening ~80 names. `evensquare.app` was free on 2026-12-01; `evensquare.com` is taken. No app/company called EvenSquare found. "All square" stays as tagline/UI copy (AllSquare itself: all domains taken + US "ALL SQUARE" mark + Square/Block confusion). Formal trademark check still to do (TMview for EU/CH, USPTO): note "EVEN" alone is a live US mark of Even Responsible Finance (budgeting software).
- Name chosen: **Ourfolio** (from shortlist: Even Keel, Pennypact, Togetherly). Avoid: Kinfolio, Hearth, Tandem (taken). "Our…" names are crowded (OurSpend, OurBudget, OurWallet), so do a trademark check before selling.
- Etsy listing idea: "EvenSquare – Couples & Family Shared Finance App · keep it all square".
- Before selling: buyers can't make their own OAuth client. Eddie must host one central OAuth app, and should switch the scope from `drive` (restricted, paid security review) to `drive.file` + Google Picker (non-restricted).
- Vanilla JS, no build. CDN: Chart.js 4.4.4, SheetJS 0.20.3, pdf.js 4.4.168, GIS.
## Open questions / blockers
- Google token expires after ~1h, then "Tap to sync" is needed.
- Drive sync is not yet tested live. localStorage is limited to ~5 MB (move to IndexedDB later).
## Next step
Register `evensquare.app` (Eddie). Then: create the OAuth Client ID (hosting done). Then: live-test sync, test real Revolut/UBS exports, then the selling prep (`drive.file` + Picker, landing page, Etsy listing) and v0.3 features.
## Session log
- 2026-12-01: Name research → EvenSquare; full rename + key migration + new icon (branch `rename/evensquare`).
- 2026-12-01: Claude Code takeover, local smoke test OK, no fixes needed. Test file: `test-data/revolut-sample.csv` (gitignored).
- 2026-12-01: Exported to local folder for Claude Code.
- 2026-11-14: Renamed Kopā → Ourfolio.
- 2026-11-14: Private My spending space.
- 2026-11-14: v0.1 built, project prompt/status set up.
