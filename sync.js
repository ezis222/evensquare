// EvenSquare — Google Drive sync (one JSON file per space, record-level merge)
(function () {
  'use strict';
  const K = (window.K = window.K || {});
  // drive.file = only files this app created, or that the user picked in the Google Picker.
  // It is a non-sensitive scope: no "unverified app" screen, no 100-user cap, no security assessment.
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER = 'EvenSquare';
  const CFG = window.EVENSQUARE_CONFIG || {};
  // Optional token helper (worker/worker.js on Cloudflare). With it, each device signs in once and stays
  // connected (refresh tokens); without it, Google tokens last ~1 hour and then need a tap.
  const TS = String(CFG.tokenServer || '').replace(/\/+$/, '');
  const RT_KEY = 'evensquare.rt';
  let token = null, tokenExp = 0, client = null, exchanging = null, refreshing = null;

  // One-time migration from the old name: copy ourfolio.* keys to evensquare.* (sync.js loads before app.js).
  // folderId is skipped on purpose: the Drive folder is now "EvenSquare", so it gets looked up / created fresh.
  try {
    Object.keys(localStorage).filter(k => k.startsWith('ourfolio.') && k !== 'ourfolio.folderId').forEach(k => {
      const nk = 'evensquare.' + k.slice(9);
      if (localStorage.getItem(nk) === null) localStorage.setItem(nk, localStorage.getItem(k));
    });
  } catch (e) { /* storage blocked: nothing to migrate */ }

  const S = (K.sync = { email: localStorage.getItem('evensquare.gemail') || '', name: localStorage.getItem('evensquare.gname') || '' });

  // ---------- token (kept across reloads until it expires, so a reload doesn't need a new sign-in) ----------
  function setToken(t, expiresIn) {
    token = t; tokenExp = Date.now() + expiresIn * 1000;
    localStorage.setItem('evensquare.token', JSON.stringify({ t, exp: tokenExp }));
    localStorage.setItem('evensquare.gconnected', '1');
  }
  function clearToken() { token = null; tokenExp = 0; localStorage.removeItem('evensquare.token'); }
  try { const t = JSON.parse(localStorage.getItem('evensquare.token') || 'null'); if (t && t.exp > Date.now() + 60000) { token = t.t; tokenExp = t.exp; } } catch (_) {}

  async function fetchEmail() {
    try {
      const me = await (await fetch('https://www.googleapis.com/drive/v3/about?fields=user', { headers: { Authorization: 'Bearer ' + token } })).json();
      S.email = me.user?.emailAddress || ''; localStorage.setItem('evensquare.gemail', S.email);
      S.name = me.user?.displayName || ''; localStorage.setItem('evensquare.gname', S.name);
    } catch (_) {}
  }

  // ---------- config ----------
  S.clientId = () => CFG.googleClientId || localStorage.getItem('evensquare.clientId') || '';
  S.configured = () => !!S.clientId();
  S.pickerReady = () => !!(CFG.googleApiKey && CFG.googleAppId);
  S.wasConnected = () => localStorage.getItem('evensquare.gconnected') === '1';
  S.hasToken = () => !!token && Date.now() < tokenExp - 60000;
  S.hasRefresh = () => !!TS && !!localStorage.getItem(RT_KEY);
  // true when sync can run without a click (valid token now, or one can be fetched silently)
  S.canSync = () => S.hasToken() || S.hasRefresh();
  S.appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');

  // iPhone/iPad home-screen apps can't use Google's sign-in pop-up reliably → full-page redirect there.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  S.standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  S.useRedirect = () => isIOS && S.standalone();

  // Coming back from the full-page sign-in: #access_token=…&state=<nonce>|<hash to return to>
  (function readRedirect() {
    if (!/[#&](access_token|error)=/.test(location.hash)) return;
    const p = new URLSearchParams(location.hash.slice(1));
    const [nonce, back] = (p.get('state') || '').split('|');
    const ok = !!nonce && nonce === localStorage.getItem('evensquare.oauthNonce');
    localStorage.removeItem('evensquare.oauthNonce');
    if (ok && p.get('access_token')) { setToken(p.get('access_token'), +p.get('expires_in') || 3600); fetchEmail(); }
    else sessionStorage.setItem('evensquare.authError', p.get('error') === 'access_denied' ? 'Google sign-in was cancelled' : 'Google sign-in failed');
    history.replaceState(null, '', location.pathname + location.search + (ok && back ? decodeURIComponent(back) : '#/dashboard'));
  })();
  if (token && !S.email) fetchEmail();

  // ---------- token helper calls ----------
  async function tokenServer(path, body) {
    const r = await fetch(TS + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || 'Sign-in helper error ' + r.status), { status: r.status });
    return j;
  }
  // The result is also kept until app.js picks it up, in case it lands before app.js listens.
  let lastAuth = null;
  const authEvent = detail => { lastAuth = detail; window.dispatchEvent(new CustomEvent('evensquare:auth', { detail })); };
  S.takeAuth = () => { const d = lastAuth; lastAuth = null; return d; };
  S.ready = () => exchanging || Promise.resolve();
  // PKCE: a one-time secret proves the code coming back belongs to the sign-in this browser started
  const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  // Coming back from the code sign-in: ?code=…&state=<nonce>|<hash to return to>  → swap the code for tokens
  (function readCode() {
    const q = new URLSearchParams(location.search);
    if (!q.has('state') || !(q.has('code') || q.has('error'))) return;
    const [nonce, back] = (q.get('state') || '').split('|');
    const ok = !!nonce && nonce === localStorage.getItem('evensquare.oauthNonce');
    localStorage.removeItem('evensquare.oauthNonce');
    const code = q.get('code'), err = q.get('error'), verifier = sessionStorage.getItem('evensquare.pkce') || localStorage.getItem('evensquare.pkce');
    sessionStorage.removeItem('evensquare.pkce'); localStorage.removeItem('evensquare.pkce');
    ['code', 'scope', 'state', 'authuser', 'prompt', 'hd', 'error', 'iss'].forEach(k => q.delete(k));
    const rest = q.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + (ok && back ? decodeURIComponent(back) : '#/dashboard'));
    if (!ok || !code || !TS) { sessionStorage.setItem('evensquare.authError', err === 'access_denied' ? 'Google sign-in was cancelled' : 'Google sign-in failed'); return; }
    exchanging = tokenServer('/exchange', { code, redirect_uri: S.appUrl(), code_verifier: verifier || undefined })
      .then(async j => { setToken(j.access_token, j.expires_in); if (j.rt) localStorage.setItem(RT_KEY, j.rt); await fetchEmail(); authEvent({ ok: true }); })
      .catch(e => authEvent({ error: 'Google sign-in failed: ' + e.message }))
      .finally(() => { exchanging = null; });
  })();

  // New 1-hour token from the stored (sealed) refresh token. No click needed.
  function refresh() {
    return (refreshing ||= (async () => {
      try {
        const rt = localStorage.getItem(RT_KEY);
        const j = await tokenServer('/refresh', { rt });
        if (localStorage.getItem(RT_KEY) !== rt) throw Object.assign(new Error('Not signed in'), { needsAuth: true }); // disconnected meanwhile
        setToken(j.access_token, j.expires_in);
        return token;
      } catch (e) {
        // 401 = access was removed (Google account settings, secret rotated): sign in again. Anything else (offline): keep it, retry later.
        if (e.status === 401) { localStorage.removeItem(RT_KEY); throw Object.assign(new Error('Please connect Google Drive again'), { needsAuth: true }); }
        throw e;
      } finally { refreshing = null; }
    })());
  }
  async function ensureToken() {
    if (exchanging) await exchanging;
    if (S.hasToken()) return token;
    if (S.hasRefresh()) return refresh();
    throw Object.assign(new Error('Not signed in'), { needsAuth: true });
  }

  async function redirectSignIn(back) {
    const nonce = rand(12);
    localStorage.setItem('evensquare.oauthNonce', nonce);
    let challenge = null;
    if (TS && crypto.subtle) {
      const verifier = rand(32);
      // sessionStorage survives the same-tab redirect; localStorage copy covers browsers that drop it
      sessionStorage.setItem('evensquare.pkce', verifier); localStorage.setItem('evensquare.pkce', verifier);
      challenge = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    }
    const q = new URLSearchParams({ client_id: S.clientId(), redirect_uri: S.appUrl(), response_type: TS ? 'code' : 'token', scope: SCOPE, include_granted_scopes: 'true', state: nonce + '|' + encodeURIComponent(back || location.hash || '#/dashboard') });
    // code flow: offline access + consent, so Google hands out a refresh token for this device
    if (TS) { q.set('access_type', 'offline'); q.set('prompt', 'consent'); if (challenge) { q.set('code_challenge', challenge); q.set('code_challenge_method', 'S256'); } }
    else if (!S.wasConnected()) q.set('prompt', 'consent');
    if (S.email) q.set('login_hint', S.email);
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
  }

  function ensureClient() {
    if (!S.clientId()) throw new Error('Google Client ID missing — add it in config.js.');
    if (!window.google || !google.accounts || !google.accounts.oauth2) throw new Error('Google sign-in not loaded (offline or blocked).');
    if (!client) client = google.accounts.oauth2.initTokenClient({ client_id: S.clientId(), scope: SCOPE, callback: () => {} });
  }

  // interactive=true must be called from a click (pop-up, or full-page redirect).
  // back = route to return to after the redirect (defaults to the current one).
  S.connect = async (interactive, back) => {
    if (exchanging) await exchanging;
    if (S.hasToken()) return token;
    if (S.hasRefresh()) {
      try { return await refresh(); } catch (e) { if (!e.needsAuth || !interactive) throw e; }
    }
    // With the token helper every device signs in once by full-page redirect (no pop-up blockers);
    // without it, iPhone/iPad home-screen apps still need the redirect.
    if (TS || S.useRedirect()) {
      if (interactive && S.configured()) redirectSignIn(back);
      throw Object.assign(new Error(interactive ? 'Opening Google sign-in…' : 'Not signed in'), { needsAuth: true });
    }
    return popupToken(interactive);
  };
  const popupToken = interactive => new Promise((resolve, reject) => {
    try { ensureClient(); } catch (e) { return reject(e); }
    client.callback = async r => {
      if (r.error) return reject(new Error(r.error_description || r.error));
      setToken(r.access_token, r.expires_in);
      await fetchEmail();
      resolve(token);
    };
    client.error_callback = e => reject(new Error(e && e.type === 'popup_closed' ? 'Sign-in window closed' : 'Google sign-in failed'));
    client.requestAccessToken({ prompt: interactive && !S.wasConnected() ? 'consent' : '', login_hint: S.email || undefined });
  });

  // Removes EvenSquare's Drive access for this Google account (Google revokes the whole grant, so other devices reconnect too).
  // Sign out on this device only (no revoke, other devices stay signed in): for "Use another Google account".
  S.signOut = () => {
    localStorage.removeItem(RT_KEY); clearToken();
    ['evensquare.gconnected', 'evensquare.gemail', 'evensquare.gname', 'evensquare.folderId'].forEach(k => localStorage.removeItem(k)); S.email = ''; S.name = '';
  };
  S.disconnect = () => {
    const rt = localStorage.getItem(RT_KEY);
    if (rt && TS) tokenServer('/revoke', { rt }).catch(() => {});
    else if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token, () => {});
    localStorage.removeItem(RT_KEY);
    clearToken(); localStorage.removeItem('evensquare.gconnected'); localStorage.removeItem('evensquare.gemail'); localStorage.removeItem('evensquare.gname'); localStorage.removeItem('evensquare.folderId'); S.email = ''; S.name = '';
  };

  async function api(path, opts = {}, retried = false) {
    await ensureToken();
    const r = await fetch('https://www.googleapis.com' + path, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
    if (r.status === 401) {
      clearToken();
      if (!retried && S.hasRefresh()) return api(path, opts, true);
      throw Object.assign(new Error('Session expired'), { needsAuth: true });
    }
    if (!r.ok) throw Object.assign(new Error('Drive ' + r.status + ': ' + (await r.text()).slice(0, 160)), { status: r.status });
    return r;
  }

  async function folderId() {
    const cached = localStorage.getItem('evensquare.folderId');
    if (cached) return cached;
    // drive.file only sees folders this app created, so this finds the one made on any of the user's devices
    const q = encodeURIComponent(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false and 'root' in parents`);
    const res = await (await api(`/drive/v3/files?q=${q}&fields=files(id)`)).json();
    let id = res.files?.[0]?.id;
    if (!id) {
      id = (await (await api('/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
    }
    localStorage.setItem('evensquare.folderId', id);
    return id;
  }

  async function createFile(space) {
    const meta = { name: space.personal ? 'EvenSquare – My spending (private).json' : `EvenSquare – ${space.name}.json`, mimeType: 'application/json', parents: [await folderId()], appProperties: { evensquare: space.personal ? 'personal' : '1', spaceId: space.id } };
    const boundary = 'evensquare' + Date.now();
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(K.exportable(space))}\r\n--${boundary}--`;
    const r = await api('/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
    return (await r.json()).id;
  }
  // K.clean (app.js) validates everything that comes from Drive before the app uses it
  const download = async id => K.clean(await (await api(`/drive/v3/files/${id}?alt=media`)).json());
  const upload = (id, space) => api(`/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(K.exportable(space)) });

  // Pull → merge → push if local had something new. Returns merged space.
  S.syncSpace = async space => {
    if (!space.driveFileId) {
      const id = await createFile(space);
      return { ...space, driveFileId: id, lastSyncedAt: Date.now() };
    }
    const remote = await download(space.driveFileId);
    const { merged, localHadNewer } = K.mergeSpaces(space, remote);
    merged.driveFileId = space.driveFileId;
    if (localHadNewer) await upload(space.driveFileId, merged);
    merged.lastSyncedAt = Date.now();
    return merged;
  };

  // ---------- Google Sheet (sheets/Code.gs keeps it in two-way sync with the JSON files) ----------
  // An .xlsx made in the browser is uploaded with conversion to a Google Sheet: drive.file is enough, no Sheets API.
  S.createSheet = async (name, bytes) => {
    const meta = { name, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [await folderId()], appProperties: { evensquare: 'sheet' } };
    const boundary = 'evensquare' + Date.now();
    const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n`, bytes, `\r\n--${boundary}--`]);
    const r = await api('/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
    return (await r.json()).id;
  };
  // my Sheet, made on any of my devices (trashed ones don't count)
  S.findSheet = async () => {
    const q = encodeURIComponent(`appProperties has { key='evensquare' and value='sheet' } and 'me' in owners and trashed=false`);
    return ((await (await api(`/drive/v3/files?q=${q}&orderBy=createdTime desc&fields=files(id)`)).json()).files || [])[0]?.id || null;
  };

  // the user's own private file (created on another of their computers)
  S.findPersonal = async () => {
    const q = encodeURIComponent(`appProperties has { key='evensquare' and value='personal' } and 'me' in owners and trashed=false`);
    return ((await (await api(`/drive/v3/files?q=${q}&fields=files(id)`)).json()).files || [])[0]?.id || null;
  };
  S.share = async (fileId, email, link) => {
    const msg = `Join me on EvenSquare to share our finances. Open this link (on iPhone: in Safari) and sign in with this Google account: ${link}`;
    await api(`/drive/v3/files/${fileId}/permissions?sendNotificationEmail=true&emailMessage=${encodeURIComponent(msg)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email }),
    });
  };
  // Spaces this app can already open: your own (made on any of your devices) + shared ones you picked before
  S.listShared = async () => {
    const q = encodeURIComponent(`appProperties has { key='evensquare' and value='1' } and trashed=false`);
    return (await (await api(`/drive/v3/files?q=${q}&fields=files(id,name,owners(displayName),modifiedTime)`)).json()).files || [];
  };
  S.join = async codeOrLink => {
    const m = String(codeOrLink).match(/[-\w]{25,}/);
    if (!m) throw new Error('That does not look like an EvenSquare invite link.');
    let data;
    try { data = await download(m[0]); }
    catch (e) { if (e.status === 404 || e.status === 403) throw Object.assign(new Error('EvenSquare needs your OK to open this file'), { needsPick: true, fileId: m[0] }); throw e; }
    if (!data || !data.id || !data.tx) throw new Error('File is not an EvenSquare space.');
    return { ...data, driveFileId: m[0] };
  };

  // ---------- Google Picker: picking a file is what lets drive.file open someone else's shared space ----------
  let pickerLoad = null;
  function loadPicker() {
    return (pickerLoad ||= new Promise((res, rej) => {
      const fail = () => { pickerLoad = null; rej(new Error('Google file picker failed to load (offline?)')); };
      const s = document.createElement('script');
      s.src = 'https://apis.google.com/js/api.js';
      s.onload = () => gapi.load('picker', { callback: res, onerror: fail });
      s.onerror = fail;
      document.head.appendChild(s);
    }));
  }
  // fileId (from an invite link) shows just that file; otherwise search the user's Drive for EvenSquare spaces.
  // Resolves to the picked file id, or null if cancelled.
  S.pickSpace = async fileId => {
    if (!S.pickerReady()) throw new Error('File picker not configured (googleApiKey / googleAppId in config.js).');
    await ensureToken();
    await loadPicker();
    return new Promise(resolve => {
      const P = google.picker;
      const view = new P.DocsView(P.ViewId.DOCS).setMimeTypes('application/json').setMode(P.DocsViewMode.LIST).setIncludeFolders(false);
      if (fileId) view.setFileIds(fileId); else view.setQuery('EvenSquare');
      new P.PickerBuilder()
        .addView(view)
        .setOAuthToken(token).setDeveloperKey(CFG.googleApiKey).setAppId(String(CFG.googleAppId))
        .setOrigin(location.origin) // say the origin outright: the installed iPhone app may not send it
        .setTitle(fileId ? 'Select the shared space, then Select' : 'Choose a shared EvenSquare space')
        .setCallback(d => {
          if (d[P.Response.ACTION] === P.Action.PICKED) resolve(d[P.Response.DOCUMENTS][0][P.Document.ID]);
          else if (d[P.Response.ACTION] === P.Action.CANCEL) resolve(null);
        })
        .build().setVisible(true);
    });
  };
})();
