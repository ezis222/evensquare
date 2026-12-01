# EvenSquare — shared finances

Installable web app (PWA) for sharing expenses between couples, families, flatmates — or just yourself.
Data lives on each device and syncs through **your own Google Drive** (one JSON file per space, shared with the other members).

## 1. Host it (free, 5 min) — needs HTTPS
**GitHub Pages:** new repo → upload all files of this folder → Settings → Pages → Branch `main` / root → Save.
URL looks like `https://<you>.github.io/<repo>/`.
(Alternatives: drag the folder onto https://app.netlify.com/drop, or Cloudflare Pages.)

## 2. Enable Google Drive sync (one time)
1. https://console.cloud.google.com → create project "EvenSquare".
2. APIs & Services → Library → enable **Google Drive API**.
3. OAuth consent screen → External → app name "EvenSquare", your email → Scopes: add `.../auth/drive` → **Test users: add every family member's Gmail** → Save. (Testing mode = no Google review needed, up to 100 users.)
4. Credentials → Create credentials → OAuth client ID → **Web application** → Authorised JavaScript origins: `https://<you>.github.io` (origin only, no path) → Create.
5. Copy the Client ID into `config.js` (`googleClientId: '...'`) and re-upload, or paste it in the app under Settings → Google Drive sync.

## 3. Use it
- Open the URL → create a space (names of the people) → Settings → **Connect Google Drive** → creates `EvenSquare/EvenSquare – <space>.json` in your Drive.
- Settings → **Invite** partner's Gmail. Partner opens the same URL → **Join a shared space** → picks it → "Who are you?".
- Install: Chrome/Edge address-bar install icon · Android menu → Install app · iPhone Safari Share → Add to Home Screen.
- Import: Revolut (Statement → Excel/CSV), UBS (Transactions → Export CSV), any bank CSV/XLSX; PDF best-effort.
- **Private spending:** tap "Make personal" on any shared expense you paid (or pick Personal 🔒 when importing) → it moves to **My spending**, stored in your own private Drive file (`EvenSquare – My spending (private).json`, never shared). My spending shows your personal items + your share of shared costs.
- Shortcut: press **N** to add an expense.

## Notes
- Google tokens last ~1 h; when expired the sync pill says "Tap to sync" (one click, no password).
- Sync merges record by record (latest edit wins), so two people editing offline is fine.
- Backup: Settings → Export backup (JSON).
