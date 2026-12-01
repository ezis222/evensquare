// EvenSquare — Google Drive sync (one JSON file per space, record-level merge)
(function () {
  'use strict';
  const K = (window.K = window.K || {});
  const SCOPE = 'https://www.googleapis.com/auth/drive';
  const FOLDER = 'EvenSquare';
  let token = null, tokenExp = 0, client = null;

  // One-time migration from the old name: copy ourfolio.* keys to evensquare.* (sync.js loads before app.js).
  // folderId is skipped on purpose: the Drive folder is now "EvenSquare", so it gets looked up / created fresh.
  try {
    Object.keys(localStorage).filter(k => k.startsWith('ourfolio.') && k !== 'ourfolio.folderId').forEach(k => {
      const nk = 'evensquare.' + k.slice(9);
      if (localStorage.getItem(nk) === null) localStorage.setItem(nk, localStorage.getItem(k));
    });
  } catch (e) { /* storage blocked: nothing to migrate */ }

  const S =(K.sync = { email: localStorage.getItem('evensquare.gemail') || '' });

  S.clientId = () => (window.EVENSQUARE_CONFIG && EVENSQUARE_CONFIG.googleClientId) || localStorage.getItem('evensquare.clientId') || '';
  S.configured = () => !!S.clientId();
  S.wasConnected = () => localStorage.getItem('evensquare.gconnected') === '1';
  S.hasToken = () => !!token && Date.now() < tokenExp - 60000;

  function ensureClient() {
    if (!S.clientId()) throw new Error('Google Client ID missing — add it in Settings → Sync.');
    if (!window.google || !google.accounts || !google.accounts.oauth2) throw new Error('Google sign-in not loaded (offline or blocked).');
    if (!client) client = google.accounts.oauth2.initTokenClient({ client_id: S.clientId(), scope: SCOPE, callback: () => {} });
  }

  // interactive=true must be called from a click (popup)
  S.connect = interactive => new Promise((resolve, reject) => {
    if (S.hasToken()) return resolve(token);
    try { ensureClient(); } catch (e) { return reject(e); }
    client.callback = async r => {
      if (r.error) return reject(new Error(r.error_description || r.error));
      token = r.access_token; tokenExp = Date.now() + r.expires_in * 1000;
      localStorage.setItem('evensquare.gconnected', '1');
      try {
        const me = await (await fetch('https://www.googleapis.com/drive/v3/about?fields=user', { headers: { Authorization: 'Bearer ' + token } })).json();
        S.email = me.user?.emailAddress || ''; localStorage.setItem('evensquare.gemail', S.email);
      } catch (_) {}
      resolve(token);
    };
    client.error_callback = e => reject(new Error(e && e.type === 'popup_closed' ? 'Sign-in window closed' : 'Google sign-in failed'));
    client.requestAccessToken({ prompt: interactive && !S.wasConnected() ? 'consent' : '', login_hint: S.email || undefined });
  });

  S.disconnect = () => {
    if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token, () => {});
    token = null; tokenExp = 0; localStorage.removeItem('evensquare.gconnected'); localStorage.removeItem('evensquare.gemail'); S.email = '';
  };

  async function api(path, opts = {}) {
    if (!S.hasToken()) throw Object.assign(new Error('Not signed in'), { needsAuth: true });
    const r = await fetch('https://www.googleapis.com' + path, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
    if (r.status === 401) { token = null; throw Object.assign(new Error('Session expired'), { needsAuth: true }); }
    if (!r.ok) throw new Error('Drive ' + r.status + ': ' + (await r.text()).slice(0, 160));
    return r;
  }

  async function folderId() {
    const cached = localStorage.getItem('evensquare.folderId');
    if (cached) return cached;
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
  const download = async id => (await api(`/drive/v3/files/${id}?alt=media`)).json();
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

  // the user's own private file (created on another of their computers)
  S.findPersonal = async () => {
    const q = encodeURIComponent(`appProperties has { key='evensquare' and value='personal' } and 'me' in owners and trashed=false`);
    return ((await (await api(`/drive/v3/files?q=${q}&fields=files(id)`)).json()).files || [])[0]?.id || null;
  };
  S.share = async (fileId, email) => {
    await api(`/drive/v3/files/${fileId}/permissions?sendNotificationEmail=true&emailMessage=${encodeURIComponent('Join me on EvenSquare to share our finances. Open the app → "Join a space" and sign in with this Google account.')}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email }),
    });
  };
  S.listShared = async () => {
    const q = encodeURIComponent(`appProperties has { key='evensquare' and value='1' } and trashed=false`);
    return (await (await api(`/drive/v3/files?q=${q}&fields=files(id,name,owners(displayName),modifiedTime)&includeItemsFromAllDrives=true&supportsAllDrives=true`)).json()).files || [];
  };
  S.join = async codeOrLink => {
    const m = String(codeOrLink).match(/[-\w]{25,}/);
    if (!m) throw new Error('That does not look like an EvenSquare share code.');
    const data = await download(m[0]);
    if (!data || !data.id || !data.tx) throw new Error('File is not an EvenSquare space.');
    return { ...data, driveFileId: m[0] };
  };
})();
