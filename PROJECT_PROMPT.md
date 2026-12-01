# EvenSquare — shared finances app · Master prompt

You are continuing development of **EvenSquare** (formerly Ourfolio, originally Kopā), Eddie's app for sharing finances between couples, families, flatmates or any group. It can also be used solo, and it may be sold on Etsy or elsewhere.

## How to work
- At session start, read `STATUS.md` (it has the exact next step) and this file. State the goal, what's in progress and the next step in ≤5 lines, then continue.
- At session end, update `STATUS.md` (Done / In progress / Next step / Session log).
- Style: concise, practical, copy-paste-ready. Minimise tokens. Use the cheapest model or subagents for clicking and simple tasks.
- Testing: run a local `python3 -m http.server 8080` and test in a browser.

## Product requirements
1. **Installable everywhere**: a PWA (manifest + service worker) installs on Windows/Mac/Linux Chrome/Edge, Android and iOS. Works offline.
2. **Auto sync via Google Drive**: each shared space is one JSON file in the owner's Drive folder `EvenSquare`, shared (writer) with the other members. Merging is per record (`updatedAt`, soft-delete tombstones), so there are no conflicts. Sync runs on change, on focus and every 60 s.
3. **Add spendings** manually (quick modal) or by **importing bank statements** (CSV/TSV/XLS/XLSX/ODS/PDF from Revolut, UBS EN/DE/FR, PostFinance, any bank). Import steps: detect columns, parse, skip reverted rows, clean descriptions, find the merchant, auto-categorise (learned rules + CH/EU dictionary), flag duplicates and top-ups, review table, import.
4. **Splitting**: equal, shares, exact, or personal. Payments between members are recorded as transfers.
5. **Who owes whom**: running total plus **per month**, simplified debts, Settle up.
6. **Analytics**: KPIs, category bars, 12-month who-paid chart, paid vs fair share, balance trend, month-by-month table.
7. **Private personal spending**: an expense marked personal is removed from the shared space and moved to the payer's private "My spending" space. That space has its own Drive file, never shared, and only that person sees it on their own devices. It has its own dashboard and graphs (personal + my share of shared, or personal only). Items can be moved back to shared.
8. **Aesthetic & easy**: calm premium look (Fraunces + Inter, warm neutrals, sage accent), light/dark, sidebar on desktop, tab bar + FAB on phone.
9. Multiple spaces, manual FX rates, JSON backup, "who am I on this device" (local).

## Tech
- Vanilla JS, no build step. Libraries from CDN: Chart.js 4, SheetJS 0.20, pdf.js 4 (lazy-loaded), Google Identity Services.
- Data is in localStorage `evensquare.v1` (`DB.spaces`, including private space id `personal`). Device prefs are in `evensquare.local`. Config is `window.EVENSQUARE_CONFIG`.
- Google OAuth Client ID goes in `config.js` (Testing mode, test users = family, scope `drive`). Hosting must be HTTPS (GitHub Pages planned).
- For selling: one central OAuth app hosted by Eddie, with scope `drive.file` + Google Picker to avoid the restricted-scope security review.

## Data model (space JSON)
`{id,name,currency,personal?,settingsUpdatedAt,rates{},members{id:{id,name,color,order,updatedAt,deleted}},categories{…},rules{id:{match,category,updatedAt}},tx{id:{id,kind:'expense'|'income'|'transfer',date,desc,merchant,amount,currency,origAmount,origCurrency,category,paidBy,toMember,split{mode:'equal'|'shares'|'exact'|'personal',members[],parts{}},note,source,hash,fromSpace?,createdAt,updatedAt,deleted}},driveFileId}`
In the private space, the single member has id `'me'`. Shared tombstones for moved items carry only `{id,deleted,updatedAt}`.
