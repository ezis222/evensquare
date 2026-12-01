# Status: Ourfolio (formerly Kopā) — shared finances app
Updated: 2026-12-01
## Goal
An installable PWA for sharing finances (couples/families/solo). It auto-syncs via Google Drive, imports bank statements (CSV/XLSX/PDF) with cleaning and auto-categories, shows who owes whom per month and in total, and has strong analytics. **It may be sold on Etsy or elsewhere.** Full spec: `PROJECT_PROMPT.md`.
## Done (newest first)
- 2026-12-01: Set up in Claude Code at `~/Code/ourfolio`: CLAUDE.md, .gitignore, git repo. Local smoke test passed (create space, add expense, Revolut CSV import incl. reverted/top-up/duplicate handling, all views, mobile layout, 0 console errors).
- 2026-12-01: Moving to Claude Code (desktop). This folder is now the source of truth.
- Renamed to **Ourfolio** everywhere: UI, title, manifest, Drive folder `Ourfolio`, files `Ourfolio – <space>.json` / `Ourfolio – My spending (private).json`, appProperties key `ourfolio`, localStorage `ourfolio.v1` / `ourfolio.local` / `ourfolio.*`, `window.OURFOLIO_CONFIG`, SW cache `ourfolio-v1`. The JS namespace stays `K`.
- v0.2: private "My spending" space plus its own dashboard.
- v0.1: full app (dashboard, transactions, import Revolut/UBS/XLSX/PDF, splits, settle up, settings, Drive sync, PWA).
## In progress
- Hosting + Google OAuth setup (README.md).
## Decisions & facts
- Name chosen: **Ourfolio** (from shortlist: Even Keel, Pennypact, Togetherly). Avoid: Kinfolio, Hearth, Tandem (taken). "Our…" names are crowded (OurSpend, OurBudget, OurWallet), so do a trademark check before selling.
- Etsy listing idea: "Ourfolio – Couples & Family Shared Finance App".
- Before selling: buyers can't make their own OAuth client. Eddie must host one central OAuth app, and should switch the scope from `drive` (restricted, paid security review) to `drive.file` + Google Picker (non-restricted).
- Vanilla JS, no build. CDN: Chart.js 4.4.4, SheetJS 0.20.3, pdf.js 4.4.168, GIS.
## Open questions / blockers
- Google token expires after ~1h, then "Tap to sync" is needed.
- Drive sync is not yet tested live. localStorage is limited to ~5 MB (move to IndexedDB later).
## Next step
Host on GitHub Pages (repo e.g. `ourfolio`) + create the OAuth Client ID. Then: live-test sync, test real Revolut/UBS exports, then the selling prep (`drive.file` + Picker, landing page, Etsy listing) and v0.3 features.
## Session log
- 2026-12-01: Claude Code takeover, local smoke test OK, no fixes needed. Test file: `test-data/revolut-sample.csv` (gitignored).
- 2026-12-01: Exported to local folder for Claude Code.
- 2026-11-14: Renamed Kopā → Ourfolio.
- 2026-11-14: Private My spending space.
- 2026-11-14: v0.1 built, project prompt/status set up.
