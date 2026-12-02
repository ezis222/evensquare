// EvenSquare token helper — Cloudflare Worker.
// Why it exists: a browser-only app gets 1-hour Google tokens and has to ask again ("Tap to sync").
// Long-lived refresh tokens need the OAuth client secret, which must not ship to browsers. This Worker
// holds the secret, swaps sign-in codes for tokens, and refreshes them.
//
// It stores NOTHING. The refresh token goes back to the browser sealed (AES-GCM, key derived from the
// client secret), so only this Worker can use it. Rotating the client secret logs every device out.
//
// Settings (Cloudflare → Worker → Settings → Variables and secrets):
//   GOOGLE_CLIENT_ID      plain text  same Client ID as config.js
//   ALLOWED_ORIGINS       plain text  comma-separated sites allowed to call it, e.g. https://evensquare.app,http://localhost:8080
//   GOOGLE_CLIENT_SECRET  secret      from Google Cloud → Clients → EvenSquare web
//
// Endpoints (POST, JSON, called only by the app):
//   /exchange { code, redirect_uri, code_verifier? }  → { access_token, expires_in, rt? }   (PKCE verifier when the app sent a challenge)
//   /refresh  { rt }                  → { access_token, expires_in }   (401 { error:'invalid_grant' } = sign in again)
//   /revoke   { rt }                  → { ok:true }

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const MAX_BODY = 4096;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return new Response('Forbidden', { status: 403 });
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return json({ error: 'not_configured' }, 500);

    let body;
    try {
      const text = await req.text();
      if (text.length > MAX_BODY) return json({ error: 'too_large' }, 413);
      body = JSON.parse(text);
    } catch (_) { return json({ error: 'bad_json' }, 400); }

    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    try {
      if (path === '/exchange') {
        const { code, redirect_uri, code_verifier } = body;
        if (typeof code !== 'string' || !code || typeof redirect_uri !== 'string') return json({ error: 'bad_request' }, 400);
        if (code_verifier !== undefined && (typeof code_verifier !== 'string' || !/^[\w.~-]{43,128}$/.test(code_verifier))) return json({ error: 'bad_request' }, 400);
        // the code must come back to a page on the calling site
        if (!redirect_uri.startsWith(origin + '/')) return json({ error: 'bad_redirect_uri' }, 400);
        const t = await google(env, { grant_type: 'authorization_code', code, redirect_uri, ...(code_verifier ? { code_verifier } : {}) });
        if (t.error) return json({ error: t.error }, 400);
        const out = { access_token: t.access_token, expires_in: t.expires_in, scope: t.scope };
        if (t.refresh_token) out.rt = await seal(env, t.refresh_token);
        return json(out);
      }
      if (path === '/refresh') {
        const rt = await unseal(env, body.rt);
        if (!rt) return json({ error: 'invalid_grant' }, 401);
        const t = await google(env, { grant_type: 'refresh_token', refresh_token: rt });
        if (t.error) return json({ error: t.error }, t.error === 'invalid_grant' ? 401 : 400);
        return json({ access_token: t.access_token, expires_in: t.expires_in, scope: t.scope });
      }
      if (path === '/revoke') {
        const rt = await unseal(env, body.rt);
        if (rt) await fetch(REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: rt }) });
        return json({ ok: true });
      }
      return json({ error: 'not_found' }, 404);
    } catch (e) {
      return json({ error: 'server_error' }, 502);
    }
  },
};

async function google(env, params) {
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }),
  });
  return r.json();
}

// ---------- sealing: AES-GCM with a key derived (HKDF) from the client secret ----------
const enc = new TextEncoder();
let keyCache = null;
async function sealKey(env) {
  if (keyCache && keyCache.secret === env.GOOGLE_CLIENT_SECRET) return keyCache.key;
  const base = await crypto.subtle.importKey('raw', enc.encode(env.GOOGLE_CLIENT_SECRET), 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('evensquare'), info: enc.encode('refresh-token-seal-v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  keyCache = { secret: env.GOOGLE_CLIENT_SECRET, key };
  return key;
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(env.GOOGLE_CLIENT_ID) }, await sealKey(env), enc.encode(text)));
  const all = new Uint8Array(iv.length + ct.length); all.set(iv); all.set(ct, iv.length);
  return 'v1.' + b64u(all);
}
async function unseal(env, blob) {
  if (typeof blob !== 'string' || !blob.startsWith('v1.') || blob.length > 2048) return null;
  try {
    const all = unb64u(blob.slice(3));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12), additionalData: enc.encode(env.GOOGLE_CLIENT_ID) }, await sealKey(env), all.slice(12));
    return new TextDecoder().decode(pt);
  } catch (_) { return null; }
}
const b64u = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
