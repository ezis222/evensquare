# EvenSquare — shared finances

Installable web app (PWA) for sharing expenses between couples, families, flatmates — or just yourself.
Data lives on each device and syncs through **your own Google Drive** (one JSON file per space, shared with the other members). There is no EvenSquare server.

Live: https://ezis222.github.io/evensquare/ · Privacy: [privacy.html](privacy.html)

## For users (a few clicks)
1. **Open the link and install it**
   - Windows / Mac with Chrome or Edge: click the install icon in the address bar (or Settings → *Install app*).
   - iPhone / iPad: Safari → Share → *Add to Home Screen*.
   - Mac Safari: File → *Add to Dock*.
2. **Create a space** (names of the people) → tap **Connect Google Drive** → pick your Google account → *Allow*.
   EvenSquare can only see the files it creates (Google's `drive.file` permission).
3. **Invite**: Settings → Google Drive sync → enter your partner's Gmail → *Invite*. They get an email with the invite link.
   They open the link (on iPhone: in Safari), sign in, tap the shared file, then *Select*. Done — they can install the app afterwards.

Other bits: import bank statements (Revolut, UBS, any CSV/XLSX, PDF best-effort), private "My spending" (stored in your own private Drive file, never shared), press **N** to add an expense, Settings → *Export backup* for a JSON backup.

## Owner setup (one time, already done for the hosted copy)
Google Cloud project **`evensquare`** (number `26918786480`), owner ezis222:
- APIs enabled: **Google Drive API**, **Google Picker API**.
- Google Auth Platform: External, app name EvenSquare, scope `…/auth/drive.file` only (non-sensitive). Status: **Testing** (only listed test users can sign in, max 100).
- OAuth client **EvenSquare web** (Web application):
  - JavaScript origins: `https://ezis222.github.io`, `http://localhost:8080`
  - Redirect URIs (full-page sign-in on iPhone/iPad home-screen app): `https://ezis222.github.io/evensquare/`, `http://localhost:8080/`
- API key **EvenSquare Picker (browser)**: restricted to the Google Picker API and the sites `https://ezis222.github.io/evensquare/*`, `http://localhost:8080/*`.
- All three values are in `config.js` (they are public by design).

**Adding a domain (e.g. evensquare.app):** add it to the client's JavaScript origins (`https://evensquare.app`) and redirect URIs (`https://evensquare.app/`), and to the API key's websites (`https://evensquare.app/*`).

**Going public (selling):** Google Auth Platform → Branding (homepage, privacy policy URL = `/privacy.html`, logo, verified domain) → Audience → *Publish app*. With only `drive.file` there is no security assessment; brand verification takes a few days.

## Develop
```bash
python3 -m http.server 8080
```
Open http://localhost:8080. Vanilla JS, no build step — see `CLAUDE.md`.
