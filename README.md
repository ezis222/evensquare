# EvenSquare — shared finances

Installable web app (PWA) for sharing expenses between couples, families, flatmates — or just yourself.
Data lives on each device and syncs through **your own Google Drive** (one JSON file per space, shared with the other members). No EvenSquare server ever sees your data (an optional sign-in helper only renews Google sign-ins, see below).

Live: https://ezis222.github.io/evensquare/ · Privacy: [privacy.html](privacy.html)

## For users (a few clicks)
1. **Open the link and install it**
   - Windows / Mac with Chrome or Edge: click the install icon in the address bar (or Settings → *Install app*).
   - iPhone / iPad: Safari or Chrome → Share → *Add to Home Screen* (Chrome needs iOS 16.4+). Then open it from the home-screen icon: it keeps its own data, separate from the browser.
   - Already use EvenSquare on another device? On the welcome screen tap **Sign in with Google**, pick your account, then tap your space.
   - Mac Safari: File → *Add to Dock*.
2. **Create a space** (names of the people) → tap **Connect Google Drive** → pick your Google account → *Allow*.
   EvenSquare can only see the files it creates (Google's `drive.file` permission).
3. **Invite**: Settings → Google Drive sync → enter your partner's Gmail → *Invite*. They get an email with the invite link.
   They open the link (on iPhone: in Safari or Chrome), sign in, tap the shared file, then *Select*. Done — they can install the app afterwards.

Other bits: *Try with sample data* on the welcome screen, import bank statements (Revolut, UBS, any CSV/XLSX, PDF best-effort), recurring expenses (choose **Repeat** when adding; manage in Settings → Recurring), **Monthly summary** on the dashboard (print / PDF / copy as text), private "My spending" (stored in your own private Drive file, never shared), press **N** to add an expense, Settings → *Export backup* for a JSON backup. No account, no subscription, no limits, no ads.

## Owner setup (one time, already done for the hosted copy)
Google Cloud project **`evensquare`** (number `26918786480`), owner ezis222:
- APIs enabled: **Google Drive API**, **Google Picker API**.
- Google Auth Platform: External, app name EvenSquare, scope `…/auth/drive.file` only (non-sensitive). Status: **In production** (any Google account can sign in). Branding: homepage `https://ezis222.github.io/evensquare/`, privacy `…/privacy.html`, authorised domain `ezis222.github.io`, **no logo** (a logo would trigger Google verification). The consent screen names the app by its domain until brand verification.
- OAuth client **EvenSquare web** (Web application):
  - JavaScript origins: `https://ezis222.github.io`, `http://localhost:8080`
  - Redirect URIs (full-page sign-in on iPhone/iPad home-screen app): `https://ezis222.github.io/evensquare/`, `http://localhost:8080/`
- API key **EvenSquare Picker (browser)**: restricted to the Google Picker API + Google Drive API (the Picker calls Drive with the key) and the sites `https://ezis222.github.io/*`, `https://ezis222.github.io/evensquare/*`, `http://localhost:8080/*`. The Picker sends only the bare origin (`https://ezis222.github.io`, no path), so a path-only entry gives "The API developer key is invalid".
- All three values are in `config.js` (they are public by design).

**Adding a domain (e.g. evensquare.app):** add it to the client's JavaScript origins (`https://evensquare.app`) and redirect URIs (`https://evensquare.app/`), and to the API key's websites (`https://evensquare.app/*`, origin level, no path), and to the Worker's `ALLOWED_ORIGINS` (below).

### Stay signed in: token helper on Cloudflare (optional, recommended)
Without it, Google's sign-in lasts ~1 hour and then the app shows *Tap to sync*. With it, each device signs in once and stays connected. The helper (`worker/worker.js`) holds the OAuth client secret and stores nothing: the long-lived token goes back to the browser encrypted, so only the Worker can use it.
1. Cloudflare (free plan) → **Workers & Pages → Create → Worker**, name `evensquare-auth` → Deploy → **Edit code**: replace everything with `worker/worker.js` → Deploy.
2. Worker → **Settings → Variables and secrets**:
   - `GOOGLE_CLIENT_ID` (Text): the Client ID from `config.js`
   - `ALLOWED_ORIGINS` (Text): `https://ezis222.github.io,http://localhost:8080`
   - `GOOGLE_CLIENT_SECRET` (**Secret**): Google Cloud → Google Auth Platform → Clients → *EvenSquare web* → client secret. Paste it only here, never in the app.
3. Copy the Worker URL (e.g. `https://evensquare-auth.<you>.workers.dev`) into `config.js` as `tokenServer`, push.
   Users sign in once more (full page, consent screen) and then stay connected.
   Command-line alternative: `worker/wrangler.toml` (`npx wrangler deploy`, `npx wrangler secret put GOOGLE_CLIENT_SECRET`).
4. Recommended: Cloudflare → your domain/Worker → **Security → WAF → Rate limiting rules**: about 30 requests per minute per IP on the Worker URL. For the live deploy you can drop `http://localhost:8080` from `ALLOWED_ORIGINS`.
- Rotating the client secret signs every device out (they just sign in again).
- To turn it off: remove `tokenServer` from `config.js`; the app falls back to the 1-hour sign-in.

**Showing the name/logo "EvenSquare" on Google's consent screen:** verify the domain in Google Search Console, add the logo in Branding, then submit for brand verification (a few days; no security assessment with `drive.file`).

## Develop
```bash
python3 -m http.server 8080
```
Open http://localhost:8080. Vanilla JS, no build step — see `CLAUDE.md`.
