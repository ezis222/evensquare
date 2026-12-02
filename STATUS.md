# Status: EvenSquare (formerly Ourfolio, originally Kopā) — shared finances app
Updated: 2026-12-02
## Goal
An installable PWA for sharing finances (couples/families/solo). It auto-syncs via Google Drive, imports bank statements (CSV/XLSX/PDF) with cleaning and auto-categories, shows who owes whom per month and in total, and has strong analytics. **It may be sold on Etsy or elsewhere.** Full spec: `PROJECT_PROMPT.md`.
## Done (newest first)
- 2026-12-02 (4): **Pushed** sessions 2+3 (live, 36fe77c) and the font change (20296cb): big numbers in Geist, titles in Newsreader (Instrument Serif was hard to read). Cloudflare Worker live and verified. **Category icon picker** (130 emoji in 8 groups, tap to choose; the box still takes any emoji) — local, not pushed yet.
- 2026-12-02 (session 3, uncommitted): **Unsaved-form guard**: X, Esc, backdrop click, back button / nav links and closing the tab ask "Discard what you typed?" when a form has changes (Cancel button closes directly). **Big imports**: progress screen while reading/categorising; review table shows 200 rows at a time ("Show more"), 10 000 rows now reach review in 0.2 s (was ~5 s). **Recurring expenses/income**: "Repeat" (weekly/monthly/yearly) on new items; Settings → Recurring lists them with Pause/Resume/Stop. Occurrences get fixed ids `rec-<rule>-<date>` and updatedAt = their date, so two devices create identical records and a deleted occurrence never comes back (merge tested). Month-end and 29 Feb clamp. **Monthly summary** (dashboard button): totals, categories, who paid, settle-up, biggest items; Print / Save PDF, Copy as text, Share. **Sample space** ("Try with sample data" on the welcome screen, Alex & Sam, 4 months, recurring Netflix; never synced, banner to remove it). Welcome screen says "No account · No subscription · No limits · No ads". **Cloudflare**: Worker `evensquare-auth` deployed at https://evensquare-auth.ezis222.workers.dev (via `npx wrangler deploy` in worker/; dashboard code editor wouldn't load), secret `GOOGLE_CLIENT_SECRET` set by Eddie via `wrangler secret put`, `tokenServer` set in config.js (not pushed). Verified end to end on localhost.
- 2026-12-01 (session 2, uncommitted until pushed): **Live Drive sync verified** on the hosted site (push in ~3 s, a change written by a 2nd "device" pulled in and shown). **Sign-in helper** `worker/worker.js` (Cloudflare Worker: code→token exchange with PKCE, silent refresh, revoke; stateless, refresh token sealed AES-GCM) + app wiring in sync.js (`tokenServer` in config.js turns it on; not deployed yet). **IndexedDB storage** (no 5 MB cap; old localStorage data merged in; every write merges with what's stored so two tabs can't overwrite each other; BroadcastChannel between tabs; pagehide safety copy; boot fallback if IndexedDB hangs). **Validation of all outside data** (`K.clean`: Drive files, shared spaces, backups) against injected markup. One-sync-at-a-time guard (no duplicate Drive files). **Design refresh**: deep emerald + champagne, Newsreader (titles) + Geist (UI and numbers), new hero/cards/nav/inputs, glass tab bar on phones. Fixed Import screen overlap (drop zone label was inline). "1 expense" plural. Privacy policy mentions the sign-in helper. 4 review agents run (bugs, security, break-it, competitors); all critical/high items fixed and retested.
- 2026-12-01: OAuth app **published to production** (Branding: homepage + privacy URLs, no logo). Any Google account can sign in; consent screen shows only drive.file, no unverified warning (verified by probe). Test-user list stayed empty (console Save silently failed) — not needed now.
- 2026-12-01: **Buyer-ready sync.** Scope `drive` → `drive.file` (non-sensitive). Joining a shared space via Google Picker; invite link `#/join/<fileId>` (also put in the Drive invite email). Full-page OAuth redirect on iPhone/iPad home-screen app. Token kept until expiry. Install-app button (native prompt or per-platform steps). `privacy.html`. SW cache v2.
- 2026-12-01: **Google Cloud set up** (by Claude in Eddie's Chrome): project `evensquare` (no. 26918786480), Drive + Picker APIs, Auth Platform (External, scope drive.file; now In production), OAuth client "EvenSquare web", API key "EvenSquare Picker (browser)" (Picker only, site-restricted). Values in `config.js`. Details in README → Owner setup.
- 2026-12-01: Published: repo https://github.com/ezis222/evensquare (public), GitHub Pages https://ezis222.github.io/evensquare/ from `main` / root.
- 2026-12-01: Renamed **Ourfolio → EvenSquare** everywhere: UI, title, manifest, Drive folder `EvenSquare`, files `EvenSquare – <space>.json` / `EvenSquare – My spending (private).json`, appProperties key `evensquare`, localStorage `evensquare.*`, `window.EVENSQUARE_CONFIG`, SW cache `evensquare-v1`. sync.js copies old `ourfolio.*` keys to `evensquare.*` on first load (tested). New icon: two overlapping rounded squares.
- 2026-12-01: Set up in Claude Code at `~/Code/ourfolio`: CLAUDE.md, .gitignore, git repo. Local smoke test passed (create space, add expense, Revolut CSV import incl. reverted/top-up/duplicate handling, all views, mobile layout, 0 console errors).
- 2026-12-01: Moving to Claude Code (desktop). This folder is now the source of truth.
- Renamed to **Ourfolio** everywhere: UI, title, manifest, Drive folder `Ourfolio`, files `Ourfolio – <space>.json` / `Ourfolio – My spending (private).json`, appProperties key `ourfolio`, localStorage `ourfolio.v1` / `ourfolio.local` / `ourfolio.*`, `window.OURFOLIO_CONFIG`, SW cache `ourfolio-v1`. The JS namespace stays `K`.
- v0.2: private "My spending" space plus its own dashboard.
- v0.1: full app (dashboard, transactions, import Revolut/UBS/XLSX/PDF, splits, settle up, settings, Drive sync, PWA).
## In progress
- Push session-2 + 3 changes to GitHub (live site still runs the old version).
- Eddie: check sign-in once on the live site (https://ezis222.github.io/evensquare/) (one consent redirect per device; localhost test passed 2026-12-02: sign-in → sealed rt stored → token deleted + reload → silent /refresh → Drive sync, no prompt). Optional: drop `http://localhost:8080` from the Worker's ALLOWED_ORIGINS for production; add a rate-limit rule; delete old client secret `…4GNG` in Google Cloud once happy.
- Still to test with Eddie: invite + join with a 2nd Google account, iPhone home-screen app, real Revolut/UBS exports.
## Decisions & facts
- Name: **EvenSquare** (2026-12-01), picked after screening ~80 names. `evensquare.app` was free on 2026-12-01; `evensquare.com` is taken. No app/company called EvenSquare found. "All square" stays as tagline/UI copy (AllSquare itself: all domains taken + US "ALL SQUARE" mark + Square/Block confusion). Formal trademark check still to do (TMview for EU/CH, USPTO): note "EVEN" alone is a live US mark of Even Responsible Finance (budgeting software).
- Name chosen: **Ourfolio** (from shortlist: Even Keel, Pennypact, Togetherly). Avoid: Kinfolio, Hearth, Tandem (taken). "Our…" names are crowded (OurSpend, OurBudget, OurWallet), so do a trademark check before selling.
- Etsy listing idea: "EvenSquare – Couples & Family Shared Finance App · keep it all square".
- Selling model: one hosted copy + one central OAuth app (Eddie's, in production). Buyers only open the link, install, connect Drive. Scope `drive.file` → no security assessment. Optional later: brand verification so the consent screen says "EvenSquare" with logo instead of the domain.
- Vanilla JS, no build. CDN: Chart.js 4.4.4, SheetJS 0.20.3, pdf.js 4.4.168, GIS.
## Open questions / blockers
- Google token expires after ~1h, then "Tap to sync" (one click, no Google screens on desktop). Fixed by the Worker once deployed.
- From reviews, not done yet: focus trap in modals; the origin ezis222.github.io is shared with Eddie's other GitHub Pages projects (localStorage shared) → move to evensquare.app.
- Competitor ideas still open: budgets per category, income-proportional splits, receipt photos, more banks (Wise, N26). Etsy price idea: launch ~$14.90, later $19–24.
- Unverified: Google Picker + pop-up sign-in inside an installed iPhone app (redirect fallback is coded; invite links should be opened in Safari).
- Drive sync tested live on desktop Chrome only.
## Next step
1. Eddie: paste Worker code + client secret in Cloudflare (see In progress).
2. Claude: set `tokenServer`, test sign-in on localhost, then push (with Eddie's OK) → live site gets sessions 2 + 3 and no more "Tap to sync".
3. Invite/join test with a 2nd Google account + iPhone; real bank exports.
4. Register evensquare.app → custom domain (also fixes the shared-origin issue), then selling prep (landing page, Etsy listing).
## Session log
- 2026-12-02 (3): unsaved-form guard; import progress + paged review; recurring; monthly summary; sample space; "no limits" copy; Cloudflare Worker created + variables set.
- 2026-12-01 (2): live sync test OK; Worker sign-in helper; IndexedDB; data validation; design refresh; Import overlap fix; review agents + fixes.
- 2026-12-01: drive.file + Picker rework, invite links, iOS redirect sign-in, install button, privacy page; Google Cloud project/client/key created; README rewritten for users + owner.
- 2026-12-01: Name research → EvenSquare; full rename + key migration + new icon (branch `rename/evensquare`).
- 2026-12-01: Claude Code takeover, local smoke test OK, no fixes needed. Test file: `test-data/revolut-sample.csv` (gitignored).
- 2026-12-01: Exported to local folder for Claude Code.
- 2026-11-14: Renamed Kopā → Ourfolio.
- 2026-11-14: Private My spending space.
- 2026-11-14: v0.1 built, project prompt/status set up.
