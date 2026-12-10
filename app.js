// EvenSquare — app core & UI
(function () {
  'use strict';
  const K = (window.K = window.K || {});

  // ---------- utils ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const thisMonth = () => today().slice(0, 7);
  const shiftMonth = (mk, n) => { let [y, m] = mk.split('-').map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${pad(m)}`; };
  const monthLabel = (mk, short) => new Date(mk + '-15').toLocaleDateString(undefined, short ? { month: 'short' } : { month: 'long', year: 'numeric' });
  const dayLabel = d => { const t = today(); if (d === t) return 'Today'; const y = new Date(); y.setDate(y.getDate() - 1); if (d === `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`) return 'Yesterday'; return new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: d.slice(0, 4) === t.slice(0, 4) ? undefined : 'numeric' }); };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (typeof f === 'string' ? x[f] : f(x)), 0);
  const fmt = (n, cur) => { cur = cur || (space() && space().currency) || 'CHF'; try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(n || 0); } catch (_) { return cur + ' ' + (n || 0).toFixed(2); } };
  const fmt0 = (n, cur) => { cur = cur || space().currency; try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n || 0); } catch (_) { return Math.round(n) + ''; } };
  const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let toastT, toastUndo = null;
  // toast(msg) or toast(msg, undoFn): the second form shows an Undo button for 5 s.
  // toast(msg, fn, label) shows `label` on the button instead (an offer, kept 8 s).
  const toast = (msg, undo, label) => {
    const t = $('#toast'); toastUndo = typeof undo === 'function' ? undo : null;
    t.innerHTML = `<span>${esc(msg)}</span>${toastUndo ? `<button type="button" class="toast-btn">${esc(label || 'Undo')}</button>` : ''}`;
    t.classList.toggle('act', !!toastUndo); t.classList.add('on'); clearTimeout(toastT);
    toastT = setTimeout(() => { t.classList.remove('on'); toastUndo = null; }, toastUndo ? (label ? 8000 : 5000) : 2800);
  };
  // money as HTML with the currency code set smaller (CHF 45.80 → <span class="cur">CHF</span>45.80)
  const fmtH = (n, cur) => {
    cur = cur || (space() && space().currency) || 'CHF';
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).formatToParts(n || 0).map(p => p.type === 'currency' ? `<span class="cur">${esc(p.value)}</span>` : p.type === 'literal' && /^\s+$/.test(p.value) ? '\u202f' : esc(p.value)).join(''); }
    catch (_) { return esc(fmt(n, cur)); }
  };

  const IC = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    scale: '<path d="M12 3v18M7 21h10M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
    left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
    cloud: '<path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 12 3.5 3.5 0 0 0 6 19z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 9v12"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.6a3.2 3.2 0 0 1 0 6.2M21 20a6 6 0 0 0-3.6-5.5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeOff: '<path d="M9.9 5.2A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.1M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M14.1 14.1a3 3 0 0 1-4.2-4.2M3 3l18 18"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  };
  const icon = n => `<svg class="i" viewBox="0 0 24 24">${IC[n]}</svg>`;

  // ---------- defaults ----------
  const MEMBER_VARS = ['--s1', '--s2', '--s3', '--s7', '--s5', '--s6', '--s4', '--s8'];
  const CURRENCIES = ['CHF', 'EUR', 'USD', 'GBP', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'CAD', 'AUD', 'JPY'];
  const DEFAULT_CATEGORIES = [
    ['groceries', 'Groceries', '🛒'], ['dining', 'Restaurants & cafés', '🍽️'], ['housing', 'Rent & housing', '🏠'], ['utilities', 'Utilities', '💡'],
    ['telecom', 'Phone & internet', '📶'], ['transport', 'Transport', '🚆'], ['car', 'Car & fuel', '⛽'], ['insurance', 'Insurance', '🛡️'],
    ['health', 'Health', '💊'], ['shopping', 'Shopping', '🛍️'], ['home', 'Home & garden', '🛋️'], ['leisure', 'Leisure & sport', '🎿'],
    ['travel', 'Travel', '✈️'], ['subscriptions', 'Subscriptions', '🔁'], ['kids', 'Kids & family', '🧸'], ['pets', 'Pets', '🐾'],
    ['gifts', 'Gifts', '🎁'], ['taxes', 'Taxes & fees', '🧾'], ['cash', 'Cash', '💵'], ['other', 'Other', '📦'], ['income', 'Income', '💰'],
  ];
  const COLS = ['members', 'categories', 'rules', 'tx', 'recurring', 'asks']; // asks: "?" questions, own records so asking never rewrites the expense

  // ---------- store ----------
  const STORE = 'evensquare.v1', LOCAL = 'evensquare.local';
  // Data (DB) lives in IndexedDB: no ~5 MB cap like localStorage. localStorage is the fallback where IndexedDB
  // is blocked, and where versions before IndexedDB kept it (moved over on first load, see loadDB at boot).
  // Device prefs (LOC) stay in localStorage: tiny, and needed synchronously.
  let DB = { spaces: {} }, LOC, loaded = false, useIDB = typeof indexedDB !== 'undefined', saveQueued = false, writing = false, saving = Promise.resolve();
  try { LOC = JSON.parse(localStorage.getItem(LOCAL)) || {}; } catch (_) { LOC = {}; }
  LOC.me = LOC.me || {};
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('IndexedDB timed out')), ms))]);
  const IDB = (() => {
    let dbp = null;
    const open = () => (dbp ||= withTimeout(new Promise((res, rej) => {
      const r = indexedDB.open('evensquare', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('IndexedDB blocked'));
    }), 4000).catch(e => { dbp = null; throw e; }));
    return {
      get: k => open().then(db => new Promise((res, rej) => { const t = db.transaction('kv', 'readonly'), g = t.objectStore('kv').get(k); t.oncomplete = () => res(g.result); t.onerror = t.onabort = () => rej(t.error); })),
      // read → change → write in ONE transaction, so another tab can't slip a write in between
      update: (k, fn) => open().then(db => new Promise((res, rej) => {
        const t = db.transaction('kv', 'readwrite'), st = t.objectStore('kv'); let out;
        const g = st.get(k); g.onsuccess = () => { out = fn(g.result); st.put(out.value, k); };
        t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error);
      })),
    };
  })();
  // Several tabs/windows share one store: every write merges with what is stored (record by record, latest edit
  // wins, deleted spaces stay deleted), and the other tabs are told to merge the result in too.
  const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('evensquare') : null;
  function mergeKeep(a, b) {
    const { merged } = K.mergeSpaces(a, b);
    merged.driveFileId = a.driveFileId || b.driveFileId; merged.personal = a.personal || b.personal;
    merged.lastSyncedAt = Math.max(a.lastSyncedAt || 0, b.lastSyncedAt || 0) || undefined;
    return merged;
  }
  // → { value: merged DB, gotNew: stored copy had something this one lacked }
  function mergeDB(cur, stored) {
    const removed = { ...(stored && stored.removed || {}), ...(cur.removed || {}) };
    const out = { ...cur, removed, spaces: {} }; let gotNew = false;
    const sp = stored && stored.spaces && typeof stored.spaces === 'object' ? stored.spaces : {};
    for (const id of new Set([...Object.keys(cur.spaces), ...Object.keys(sp)])) {
      if (removed[id]) { if (cur.spaces[id]) gotNew = true; continue; }
      const a = cur.spaces[id], b = sp[id];
      if (!b) out.spaces[id] = a;
      else if (!a) { try { out.spaces[id] = K.clean(b); gotNew = true; } catch (_) {} }
      else { out.spaces[id] = mergeKeep(a, b); if (K.mergeSpaces(b, a).localHadNewer) gotNew = true; }
    }
    return { value: out, gotNew };
  }
  const lsSave = () => { try { localStorage.setItem(STORE, JSON.stringify(DB)); return true; } catch (e) { toast('Storage full — export a backup'); return false; } };
  // Writes are coalesced: many quick edits → one IndexedDB write of the latest DB.
  const persist = () => {
    if (!loaded) return; // never overwrite stored data with the empty placeholder
    if (!useIDB) return lsSave();
    if (saveQueued) return;
    saveQueued = true;
    saving = saving.then(async () => {
      saveQueued = false; writing = true;
      const r = await IDB.update(STORE, stored => mergeDB(DB, stored));
      writing = false;
      // merge again with memory: edits made while the write was running must not be dropped
      if (r.gotNew) { DB = mergeDB(DB, r.value).value; softRender(); } else DB.removed = r.value.removed;
      if (localStorage.getItem(STORE) !== null) localStorage.removeItem(STORE);
      chan && chan.postMessage('saved');
    }).catch(e => { writing = false; console.warn('IndexedDB write failed, using localStorage', e); useIDB = false; lsSave(); toast('Saving on this device in backup mode'); });
  };
  // another tab saved → merge its data in (no write back unless we had something newer)
  chan && (chan.onmessage = () => { if (!loaded || !useIDB) return; IDB.get(STORE).then(v => { if (!v) return; const r = mergeDB(DB, v); if (r.gotNew) { DB = r.value; softRender(); } }).catch(() => {}); });
  // closing/reloading right after an edit: keep a synchronous copy (merged in on next start, then removed)
  addEventListener('pagehide', () => { if (loaded && useIDB && (saveQueued || writing)) lsSave(); });
  const cleanAll = spaces => Object.fromEntries(Object.entries(spaces).flatMap(([k, v]) => { try { return [[k, K.clean(v)]]; } catch (e) { console.warn('Skipped unreadable space', k, e); return []; } }));
  async function loadDB() {
    let ls = null, idb = null;
    const raw = localStorage.getItem(STORE);
    try { ls = JSON.parse(raw); } catch (_) {}
    if (raw !== null && !(ls && typeof ls === 'object')) { try { localStorage.setItem(STORE + '.corrupt', raw); } catch (_) {} localStorage.removeItem(STORE); ls = null; setTimeout(() => toast('Some saved data on this device was unreadable (kept a copy)'), 600); }
    if (useIDB) { try { idb = await IDB.get(STORE); } catch (e) { console.warn('IndexedDB unavailable, using localStorage', e); useIDB = false; } }
    const base = idb && typeof idb === 'object' ? idb : { spaces: {} };
    base.spaces = cleanAll(base.spaces && typeof base.spaces === 'object' ? base.spaces : {});
    // localStorage data (older version, fallback write, or the pagehide copy): merge record by record
    return ls ? mergeDB(base, ls).value : base;
  }
  const persistLoc = () => localStorage.setItem(LOCAL, JSON.stringify(LOC));
  const sharedSpace = () => { const x = DB.spaces[LOC.activeId]; return x && !x.personal ? x : null; };
  const space = () => route() === 'mine' && sharedSpace() ? personal(true) : sharedSpace();
  // Private "My spending" space: fixed ids so both of the user's computers merge into the same Drive file.
  function personal(create) {
    let p = DB.spaces.personal;
    if (!p && create) {
      const sh = sharedSpace();
      p = newSpace('My spending', sh ? sh.currency : 'CHF', []);
      p.id = 'personal'; p.personal = true;
      p.members = { me: { id: 'me', name: sh ? mem(sh, meId(sh)).name : 'Me', color: '--s1', order: 0, updatedAt: Date.now() } };
      DB.spaces.personal = p; if (DB.removed) delete DB.removed.personal; persist();
    }
    return p || null;
  }
  // Move an expense out of a shared space into the private space (shared file keeps only a bare tombstone)
  // a category My spending doesn't have folds into a close one (home/gifts → shopping, transport → car), else Other
  function foldCat(sp, c) {
    const has = x => sp.categories[x] && !sp.categories[x].deleted, fold = { home: 'shopping', transport: 'car', gifts: 'shopping' }[c];
    return !c || has(c) ? c : fold && has(fold) ? fold : 'other';
  }
  K.foldCat = foldCat;
  function moveToPersonal(sh, id) {
    const t = sh.tx[id], p = personal(true), now = Date.now();
    // My spending may use fewer categories (deleted ones fold into a close one, else Other)
    const category = foldCat(p, t.category);
    p.tx[id] = { ...t, category, sharedCategory: category !== t.category ? t.category : undefined, paidBy: 'me', toMember: null, split: { mode: 'personal', members: ['me'], parts: {} }, fromSpace: sh.id, updatedAt: now };
    sh.tx[id] = { id, deleted: true, updatedAt: now };
    if (sh.asks && sh.asks[id] && !sh.asks[id].deleted) sh.asks[id] = { id, deleted: true, updatedAt: now };
  }
  function moveToShared(p, id) {
    const t = p.tx[id], sh = (DB.spaces[t.fromSpace] && !DB.spaces[t.fromSpace].personal) ? DB.spaces[t.fromSpace] : sharedSpace();
    if (!sh) return false;
    const now = Date.now(), { fromSpace, sharedCategory, ...rest } = t;
    // back in shared it gets its original category again (My spending may have folded it)
    if (sh.asks && sh.asks[id] && !sh.asks[id].deleted) sh.asks[id] = { id, deleted: true, updatedAt: now }; // no old question when it comes back
    sh.tx[id] = { ...rest, category: sharedCategory && cat(sh, sharedCategory).id ? sharedCategory : rest.category, paidBy: meId(sh), split: { mode: 'equal', members: members(sh).map(m => m.id), parts: {} }, updatedAt: now };
    p.tx[id] = { id, deleted: true, updatedAt: now };
    return true;
  }
  function mutate(fn) { const s = space(); fn(s); persist(); scheduleSync(); render(); }
  const saved = () => { persist(); scheduleSync(); render(); };
  // shared → My spending, with Undo that puts the original record back exactly as it was (split included)
  function makePersonal(id) {
    const sh = sharedSpace(), t = sh && sh.tx[id];
    if (!t || t.deleted) return;
    const orig = { ...t }, shId = sh.id, origAsk = sh.asks && sh.asks[id] && !sh.asks[id].deleted ? { ...sh.asks[id] } : null;
    LOC.moves = (LOC.moves || 0) + 1; persistLoc();
    moveToPersonal(sh, id); const movedAt = personal().tx[id].updatedAt; saved();
    toast('Moved to My spending 🔒', () => {
      const s2 = DB.spaces[shId], p = personal(), now = Date.now(); if (!s2) return;
      if (p && p.tx[id] && p.tx[id].updatedAt !== movedAt) { toast('It was changed since, so it stays in My spending'); return; }
      s2.tx[id] = { ...orig, updatedAt: now }; if (p) p.tx[id] = { id, deleted: true, updatedAt: now };
      if (origAsk && s2.asks?.[id]?.deleted && s2.asks[id].updatedAt === movedAt) s2.asks[id] = { ...origAsk, updatedAt: now };
      saved(); toast('Back in shared');
    });
  }
  // "?" on a shared item someone else paid: the payer sees it on the Shared page and answers Shared ✓ or Mine 🔒.
  // Questions live in s.asks (key = expense id), so asking never rewrites the expense itself (no stale-copy overwrites).
  const openAsk = (s, t) => { const a = s.asks && s.asks[t.id]; return a && !a.deleted && !t.deleted && t.kind === 'expense' && t.split?.mode !== 'personal' && t.paidBy === a.to && a.by !== a.to ? a : null; };
  function setAsk(s, id, a) { (s.asks ||= {})[id] = a ? { ...a, id, updatedAt: Date.now() } : { id, deleted: true, updatedAt: Date.now() }; return s.asks[id].updatedAt; }
  function askToggle(id) {
    const s = space(), t = s && s.tx[id]; if (!t || t.deleted || s.personal) return;
    const me = meId(s), payer = mem(s, t.paidBy), a = openAsk(s, t);
    if (t.paidBy === me) return;
    if (a) {
      if (a.by !== me) return toast(`${mem(s, a.by).name} already asked ${payer.name}`);
      const at = setAsk(s, id, null); saved();
      toast('Question taken back', () => { const s2 = DB.spaces[s.id]; if (!s2 || s2.asks?.[id]?.updatedAt !== at) return toast('It changed since, so it stays as it is'); setAsk(s2, id, a); saved(); });
      return;
    }
    openModal(`<div class="modal-h"><div><h2>Ask ${esc(payer.name)}?</h2><div class="muted small">${esc(t.merchant || t.desc || '')} · <span class="num">${fmt(t.amount)}</span> · ${esc(dayLabel(t.date))}</div></div><button class="btn icon" data-act="close" aria-label="Close">${icon('x')}</button></div>
      <div class="stack"><p class="muted small" style="margin:0">It stays shared until ${esc(payer.name)} checks it.</p>
      <input class="input" id="askNote" maxlength="200" placeholder="Note (optional), e.g. Was this yours?" autofocus>
      <div class="row" style="justify-content:flex-end"><button class="btn primary" data-act="askSend" data-id="${esc(id)}">Ask</button></div></div>`);
  }
  function askSend(id) {
    const s = space(), t = s && s.tx[id]; if (!t || t.deleted) return closeModal();
    const me = meId(s), cur = openAsk(s, t);
    if (t.paidBy === me || t.kind !== 'expense') { closeModal(); return toast('This one is yours now, nothing to ask'); }
    if (cur && cur.by !== me) { closeModal(); return toast(`${mem(s, cur.by).name} already asked`); }
    const note = ($('#askNote')?.value || '').trim().slice(0, 200), at = setAsk(s, id, { by: me, to: t.paidBy, note, at: Date.now() });
    closeModal(); saved();
    toast(`Asked ${mem(s, t.paidBy).name} ✓`, () => { const s2 = DB.spaces[s.id]; if (!s2 || s2.asks?.[id]?.updatedAt !== at) return toast('It changed since, so it stays as it is'); setAsk(s2, id, null); saved(); });
  }
  function askAnswer(id, mine) {
    const s = space(), t = s && s.tx[id], a = t && openAsk(s, t); if (!a) return;
    if (mine) { makePersonal(id); return; } // closes the question; its Undo brings item + question back
    const at = setAsk(s, id, null); saved();
    toast('Kept shared ✓', () => { const s2 = DB.spaces[s.id]; if (!s2 || s2.asks?.[id]?.updatedAt !== at) return toast('It changed since, so it stays as it is'); setAsk(s2, id, a); saved(); });
  }
  function asksCard(s, all) {
    const me = meId(s), list = all.map(t => [t, openAsk(s, t)]).filter(([t, a]) => a && t.paidBy === me);
    if (!list.length) return '';
    const who = [...new Set(list.map(([, a]) => mem(s, a.by).name))].join(' & ');
    return `<div class="card asks"><div class="card-h"><h3>${list.length} question${list.length === 1 ? '' : 's'} from ${esc(who)}</h3></div>${list.map(([t, a]) => `<div class="ask-row">
      <div class="ask-b" data-act="edit" data-id="${t.id}"><div class="ask-l1"><span class="t">${esc(t.merchant || t.desc || '')}</span><span class="num">${fmt(t.amount)}</span></div><div class="muted small">${esc(dayLabel(t.date))}${a.note ? ` · “${esc(a.note)}”` : ''}</div></div>
      <div class="ask-a"><button class="btn sm" data-act="askShared" data-id="${t.id}">Shared ✓</button><button class="btn sm" data-act="askMine" data-id="${t.id}">${icon('lock')} Mine</button></div></div>`).join('')}</div>`;
  }
  function shareBack(id) {
    const p = personal(), t = p && p.tx[id];
    if (!t || t.deleted) return;
    const orig = { ...t };
    if (!moveToShared(p, id)) { toast('No shared space to move it to'); return; }
    const shId = Object.keys(DB.spaces).find(k => !DB.spaces[k].personal && DB.spaces[k].tx[id] && !DB.spaces[k].tx[id].deleted);
    const movedAt = shId && DB.spaces[shId].tx[id].updatedAt;
    saved();
    toast('Moved back to shared', () => {
      const p2 = personal(true), s2 = DB.spaces[shId], now = Date.now();
      if (s2 && s2.tx[id] && s2.tx[id].updatedAt !== movedAt) { toast('It was changed since, so it stays shared'); return; }
      p2.tx[id] = { ...orig, updatedAt: now }; if (s2) s2.tx[id] = { id, deleted: true, updatedAt: now };
      saved(); toast('Back in My spending');
    });
  }

  function newSpace(name, currency, names) {
    const t = Date.now();
    const s = { id: uid(), name, currency, rates: {}, settingsUpdatedAt: t, createdAt: t, members: {}, categories: {}, rules: {}, tx: {}, recurring: {}, asks: {}, driveFileId: null };
    names.forEach((n, i) => { const id = uid(); s.members[id] = { id, name: n, color: MEMBER_VARS[i % 8], order: i, updatedAt: t }; });
    DEFAULT_CATEGORIES.forEach(([id, name, icon], i) => { s.categories[id] = { id, name, icon, order: i, updatedAt: t }; });
    return s;
  }

  // ---------- recurring ----------
  // A rule {every, start, amount, …} is never advanced or rewritten: occurrence n is computed from the start date.
  // Each occurrence gets the fixed id rec-<rule>-<date> and updatedAt = its own date, so two devices create the
  // identical record, and a deletion (always made later) wins the merge instead of being re-created.
  const REPEATS = [['', 'Never'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']];
  function occurrence(r, n) {
    const [y, m, d] = r.start.split('-').map(Number);
    if (r.every === 'week') { const x = new Date(y, m - 1, d + 7 * n, 12); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; }
    const k = m - 1 + (r.every === 'year' ? 12 * n : n), yy = y + Math.floor(k / 12), mm = k % 12 + 1;
    return `${yy}-${pad(mm)}-${pad(Math.min(d, new Date(yy, mm, 0).getDate()))}`;
  }
  const nextOccurrence = r => { const t = today(); for (let n = 0; n < 3000; n++) { const d = occurrence(r, n); if (d > t) return d; } return null; };
  function runRecurring() {
    let made = 0; const t = today();
    for (const s of Object.values(DB.spaces)) {
      for (const r of Object.values(s.recurring || {})) {
        if (r.deleted || r.paused || !r.start || !r.every) continue;
        for (let n = 0, day = occurrence(r, 0); day <= t && n < 3000; day = occurrence(r, ++n)) {
          const id = 'rec-' + r.id + '-' + day;
          if (s.tx[id]) continue;
          const at = Date.parse(day + 'T00:00:00Z');
          s.tx[id] = { id, kind: r.kind, date: day, amount: r.amount, merchant: r.merchant, desc: r.merchant, currency: s.currency, origAmount: null, origCurrency: null, category: r.category,
            paidBy: r.paidBy, toMember: null, split: r.split || null, note: r.note || '', source: 'recurring', hash: K.txHash(day, r.amount, r.merchant), createdAt: at, updatedAt: at };
          made++;
        }
      }
    }
    if (made) persist();
    return made;
  }

  // ---------- model ----------
  const members = s => Object.values(s.members).filter(m => !m.deleted).sort((a, b) => a.order - b.order);
  const allMembers = s => Object.values(s.members).sort((a, b) => a.order - b.order);
  const cats = s => Object.values(s.categories).filter(c => !c.deleted).sort((a, b) => a.order - b.order);
  const cat = (s, id) => { const c = s.categories[id]; return c && !c.deleted ? c : { name: 'Other', icon: '📦' }; };
  const catKey = (s, id) => cat(s, id).id ? id : 'other'; // deleted / unknown categories group as Other
  const mem = (s, id) => { const m = s.members[id]; return m && m.name ? m : { ...(m || {}), name: 'Someone', color: '--muted' }; };
  const txOrder = (a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || (b.createdAt || 0) - (a.createdAt || 0);
  const txs = s => Object.values(s.tx).filter(t => !t.deleted).sort(txOrder);
  // Expenses I moved from shared space `sh` into My spending. They exist only in my private file (the shared file keeps a
  // bare tombstone), so the crossed-out rows built from them are seen on my devices only, never by the others.
  const movedFrom = sh => {
    const p = DB.spaces.personal; if (!p || !sh || sh.personal) return [];
    return Object.values(p.tx).filter(t => !t.deleted && t.kind === 'expense' && t.fromSpace === sh.id && !(sh.tx[t.id] && !sh.tx[t.id].deleted));
  };
  const showMoved = () => LOC.showMoved !== false;
  // a shared list plus my moved items (marked _moved), newest first; pass a filter to apply the same search to both
  const withMoved = (s, list, keep = () => true) => !showMoved() ? list : [...list, ...movedFrom(s).filter(t => keep(t, meId(s))).map(t => ({ ...t, _moved: true }))].sort(txOrder);
  const hintOn = s => members(s).length > 1 && !LOC.hintDone && (LOC.moves || 0) < 2;
  const swipeHint = () => `<div class="swipe-hint"><span class="sh-ic" aria-hidden="true">←</span><div class="sh-tx"><b><span class="on-touch">Swipe left to make it yours</span><span class="on-mouse">Tap 👥 to make it yours</span></b>
      <span>Anything you paid moves to Mine, private to you. It stays here crossed out, and the same move brings it back.</span></div><button class="sh-x" data-act="hintClose" aria-label="Hide tip">${icon('x')}</button></div>`;
  const meId = s => { const id = LOC.me[s.id]; return id && s.members[id] ? id : members(s)[0]?.id; };
  const mColor = m => `var(${m.color || '--s1'})`;
  const avatar = (m, sm) => `<span class="avatar${sm === 'xs' ? ' xs' : sm ? ' sm' : ''}" style="background:${mColor(m)}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`;
  K.txHash = (date, amount, merchant) => `${date}|${(+amount).toFixed(2)}|${String(merchant || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14)}`;

  function shares(s, t) {
    const out = {};
    if (t.kind !== 'expense') return out;
    const sp = t.split || { mode: 'equal' };
    if (sp.mode === 'personal') { out[t.paidBy] = t.amount; return out; }
    const ids = sp.members && sp.members.length ? sp.members.filter(id => s.members[id]) : members(s).map(m => m.id);
    if (!ids.length) { out[t.paidBy] = t.amount; return out; }
    if (sp.mode === 'exact') { ids.forEach(id => out[id] = +sp.parts?.[id] || 0); return out; }
    if (sp.mode === 'shares') { const w = ids.map(id => Math.max(0, +sp.parts?.[id] || 0)); const tot = sum(w) || 1; ids.forEach((id, i) => out[id] = t.amount * w[i] / tot); return out; }
    ids.forEach(id => out[id] = t.amount / ids.length);
    return out;
  }
  function balances(s, list) {
    const net = {}; members(s).forEach(m => net[m.id] = 0);
    for (const t of list) {
      if (t.kind === 'expense') { net[t.paidBy] = (net[t.paidBy] || 0) + t.amount; for (const [id, v] of Object.entries(shares(s, t))) net[id] = (net[id] || 0) - v; }
      else if (t.kind === 'transfer') { net[t.paidBy] = (net[t.paidBy] || 0) + t.amount; net[t.toMember] = (net[t.toMember] || 0) - t.amount; }
    }
    return net;
  }
  function settleUp(net) {
    const cred = [], debt = [];
    for (const [id, v] of Object.entries(net)) { const x = r2(v); if (x > 0.004) cred.push([id, x]); else if (x < -0.004) debt.push([id, -x]); }
    cred.sort((a, b) => b[1] - a[1]); debt.sort((a, b) => b[1] - a[1]);
    const out = []; let i = 0, j = 0;
    while (i < debt.length && j < cred.length) {
      const a = Math.min(debt[i][1], cred[j][1]);
      if (a > 0.004) out.push({ from: debt[i][0], to: cred[j][0], amount: r2(a) });
      debt[i][1] -= a; cred[j][1] -= a;
      if (debt[i][1] < 0.005) i++; if (cred[j][1] < 0.005) j++;
    }
    return out;
  }
  function debtText(s, d) {
    const me = meId(s), multi = members(s).length > 1;
    if (!multi) return '';
    if (d.from === me) return `You owe <b>${esc(mem(s, d.to).name)}</b>`;
    if (d.to === me) return `<b>${esc(mem(s, d.from).name)}</b> owes you`;
    return `<b>${esc(mem(s, d.from).name)}</b> owes <b>${esc(mem(s, d.to).name)}</b>`;
  }

  const pickSettings = s => ({ name: s.name, currency: s.currency, rates: s.rates || {}, settingsUpdatedAt: s.settingsUpdatedAt || 0 });
  K.mergeSpaces = (a, b) => {
    let localHadNewer = (a.settingsUpdatedAt || 0) > (b.settingsUpdatedAt || 0);
    const out = { ...b, ...pickSettings(localHadNewer ? a : b), id: b.id || a.id };
    for (const k of COLS) {
      const m = { ...(b[k] || {}) };
      for (const [id, r] of Object.entries(a[k] || {})) { const o = m[id]; if (!o || (r.updatedAt || 0) > (o.updatedAt || 0)) { m[id] = r; localHadNewer = true; } }
      out[k] = m;
    }
    return { merged: out, localHadNewer };
  };
  K.exportable = s => { const { lastSyncedAt, ...rest } = s; return rest; };

  // Data from outside this device (Drive file, shared space, backup, old local data) is validated before use:
  // ids, dates, currencies and colours end up in HTML attributes/CSS, so a tampered file must not carry markup.
  const RX = { id: /^[\w.:-]{1,80}$/, day: /^\d{4}-\d{2}-\d{2}$/, cur: /^[A-Z]{3}$/, color: /^--[a-z0-9-]{1,12}$/, file: /^[-\w]{10,128}$/ };
  const KINDS = ['expense', 'income', 'transfer'], MODES = ['equal', 'shares', 'exact', 'personal'];
  K.clean = s => {
    if (!s || typeof s !== 'object' || !RX.id.test(String(s.id)) || !s.tx || typeof s.tx !== 'object') throw new Error('Not an EvenSquare space');
    const str = (v, n = 300) => (typeof v === 'string' ? v.slice(0, n) : '');
    const num = v => (v === null || v === undefined || v === '' ? v : Number.isFinite(+v) ? +v : 0);
    const idOr = v => (v != null && RX.id.test(String(v)) ? String(v) : null);
    const coll = (o, fix) => {
      const r = {};
      for (const [k, v] of Object.entries(o && typeof o === 'object' ? o : {})) {
        if (!RX.id.test(k) || !v || typeof v !== 'object') continue;
        const x = v.deleted ? { id: k, deleted: true, updatedAt: num(v.updatedAt) || 0 } : fix({ ...v, id: k, updatedAt: num(v.updatedAt) || 0 });
        if (x) r[k] = x;
      }
      return r;
    };
    const out = { ...s, id: String(s.id), name: str(s.name, 80) || 'Space', currency: RX.cur.test(s.currency) ? s.currency : 'CHF', rates: {} };
    for (const [c, v] of Object.entries(s.rates && typeof s.rates === 'object' ? s.rates : {})) if (RX.cur.test(c) && Number.isFinite(+v)) out.rates[c] = +v;
    if (out.driveFileId != null && !RX.file.test(String(out.driveFileId))) out.driveFileId = null;
    out.members = coll(s.members, m => ({ ...m, name: str(m.name, 60) || '?', color: RX.color.test(m.color) ? m.color : '--s1', order: num(m.order) || 0 }));
    out.categories = coll(s.categories, c => ({ ...c, name: str(c.name, 60) || 'Other', icon: str(c.icon, 8).replace(/[<>&"'`]/g, ''), order: num(c.order) || 0, hidden: c.hidden === true || undefined }));
    out.rules = coll(s.rules, r => ({ ...r, match: str(r.match, 120), category: idOr(r.category) }));
    const cleanSplit = sp => sp && typeof sp === 'object' ? { mode: MODES.includes(sp.mode) ? sp.mode : 'equal', members: (Array.isArray(sp.members) ? sp.members : []).filter(x => RX.id.test(String(x))).map(String),
      parts: Object.fromEntries(Object.entries(sp.parts && typeof sp.parts === 'object' ? sp.parts : {}).filter(([k, v]) => RX.id.test(k) && Number.isFinite(+v)).map(([k, v]) => [k, +v])) } : null;
    out.recurring = coll(s.recurring, r => !RX.day.test(r.start) || !['week', 'month', 'year'].includes(r.every) || !['expense', 'income'].includes(r.kind) ? null
      : { ...r, amount: num(r.amount) || 0, merchant: str(r.merchant), note: str(r.note, 1000), category: idOr(r.category), paidBy: idOr(r.paidBy), split: cleanSplit(r.split), paused: !!r.paused });
    out.asks = coll(s.asks, a => idOr(a.by) && idOr(a.to) ? { id: a.id, by: idOr(a.by), to: idOr(a.to), note: str(a.note, 200), at: num(a.at) || 0, updatedAt: a.updatedAt } : null);
    out.tx = coll(s.tx, t => {
      if (!RX.day.test(t.date) || !KINDS.includes(t.kind)) return null;
      return {
        ...t, amount: num(t.amount) || 0, merchant: str(t.merchant), desc: str(t.desc), note: str(t.note, 1000), source: str(t.source, 20), hash: str(t.hash, 120),
        currency: RX.cur.test(t.currency) ? t.currency : out.currency,
        origAmount: t.origAmount == null ? null : num(t.origAmount), origCurrency: RX.cur.test(t.origCurrency) ? t.origCurrency : null, rate: +t.rate > 0 ? +t.rate : undefined, cash: t.cash === true || undefined, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time) ? t.time : undefined,
        category: idOr(t.category), paidBy: idOr(t.paidBy), toMember: idOr(t.toMember), fromSpace: t.fromSpace == null ? undefined : idOr(t.fromSpace) || undefined,
        split: cleanSplit(t.split),
        createdAt: num(t.createdAt) || 0,
      };
    });
    return out;
  };

  // ---------- sync orchestration ----------
  let syncTimer = null, syncSt = { st: 'off', msg: '' };
  function setSync(st, msg = '') { syncSt = { st, msg }; renderPill(); }
  function scheduleSync(delay = 2500) {
    const s = space();
    if (!s || !K.sync.configured() || !K.sync.canSync()) { renderPill(); return; }
    clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(false), delay);
  }
  // one sync at a time: overlapping runs could each create a Drive file for a new space
  let syncRun = null, sheetLooked = false;
  function syncNow(interactive) {
    if (syncRun) return syncRun;
    return (syncRun = runSync(interactive).finally(() => { syncRun = null; }));
  }
  async function runSync(interactive) {
    if (!sharedSpace()) return;
    if (!K.sync.configured()) { if (interactive) { location.hash = '#/settings'; toast('Add your Google Client ID first'); } return; }
    try {
      if (!K.sync.hasToken()) { if (!interactive && !K.sync.canSync()) return setSync('idle'); await K.sync.connect(interactive); }
      setSync('busy');
      let again = false;
      for (const id of Object.keys(DB.spaces)) {
        let s = DB.spaces[id];
        if (s.demo) continue; // sample data never leaves the device
        if (s.personal && !s.driveFileId) { const f = await K.sync.findPersonal(); if (f) s = { ...s, driveFileId: f }; }
        const res = await K.sync.syncSpace(s);
        const cur = DB.spaces[id] || s;
        const { merged, localHadNewer } = K.mergeSpaces(cur, res);
        merged.driveFileId = res.driveFileId; merged.lastSyncedAt = res.lastSyncedAt; merged.personal = cur.personal || res.personal;
        DB.spaces[id] = merged; if (localHadNewer) again = true;
      }
      if (runRecurring()) again = true;
      persist(); setSync('ok');
      // the Sheet made on another device: find it in Drive once per app start, so "Open my Sheet" shows here too
      if (!LOC.sheetId && !sheetLooked) { sheetLooked = true; try { const sid = await K.sync.findSheet(); if (sid) { LOC.sheetId = sid; persistLoc(); renderShell(); } } catch (e) { console.warn('findSheet', e); } }
      if (again) scheduleSync(1000);
      softRender();
    } catch (e) { console.warn(e); if (e.needsAuth) setSync('idle'); else { setSync('err', e.message); if (interactive) toast(e.message); } }
  }
  function renderPill() {
    const s = space(), p = $('#syncPill'); if (!p) return;
    let dot = '', txt = '';
    if (!K.sync.configured()) { txt = 'Local only · set up sync'; }
    else if (syncSt.st === 'busy') { dot = 'busy'; txt = 'Syncing…'; }
    else if (syncSt.st === 'err') { dot = 'err'; txt = 'Sync error · retry'; }
    else if (K.sync.canSync()) { dot = 'ok'; txt = s && s.lastSyncedAt ? 'Synced ' + new Date(s.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Connected'; }
    else { txt = K.sync.wasConnected() ? 'Tap to sync with Drive' : 'Connect Google Drive'; }
    p.innerHTML = `<span class="dot ${dot}"></span>${icon('cloud')}<span>${esc(txt)}</span>`;
    p.title = syncSt.msg || '';
  }

  // ---------- routing & shell ----------
  const VIEWS = [['dashboard', 'Shared', 'home'], ['analytics', 'Analytics', 'chart'], ['mine', 'My spending', 'lock'], ['transactions', 'Transactions', 'list'], ['import', 'Import', 'upload'], ['settle', 'Settle up', 'scale'], ['settings', 'Settings', 'settings']];
  const route = () => (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
  let viewMonth = thisMonth();
  let charts = [];
  const UI = { q: '', fMonth: 'all', fCat: '', fMem: '', drafts: null, draftPayer: null, importNote: '' };

  function renderShell() {
    const r = route();
    // "Google Sheet" opens my Sheet in a new tab (only once it is made: Settings → Google Sheet), just above Settings
    const sheetLink = LOC.sheetId ? `<a href="${esc(sheetUrl(LOC.sheetId))}" target="_blank" rel="noopener" title="Open my Google Sheet">${icon('sheet')}<span>Google Sheet</span></a>` : '';
    $('#nav').innerHTML = VIEWS.map(([id, label, ic]) => (id === 'settings' ? sheetLink : '') + `<a href="#/${id}" class="${r === id ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`).join('');
    const tab = (id, label, ic) => `<a href="#/${id}" class="${r === id || (id === 'dashboard' && r === 'analytics') ? 'on' : ''}">${icon(ic)}${label}</a>`;
    $('#tabbar').innerHTML = tab('dashboard', 'Shared', 'home') + tab('mine', 'Mine', 'lock') + `<a data-act="add" href="javascript:void 0"><span class="add">${icon('plus')}</span></a>` + tab('transactions', 'Activity', 'list') + tab('settle', 'Settle', 'scale') + tab('settings', 'Settings', 'settings');
    const ss = Object.values(DB.spaces).filter(x => !x.personal);
    $('#spaceSelect').innerHTML = ss.map(s => `<option value="${s.id}" ${s.id === LOC.activeId ? 'selected' : ''}>${esc(s.name)}</option>`).join('') + '<option value="__new">+ New space…</option><option value="__join">⇄ Join shared space…</option>';
    $('#fab').innerHTML = icon('plus');
    $('#fab').style.display = space() ? '' : 'none';
    $('.sidebar').style.visibility = space() ? '' : 'hidden';
    $('#tabbar').style.display = space() ? '' : 'none';
    renderPill();
  }

  let drawRaf = 0;
  function render() {
    charts.forEach(c => c.destroy()); charts = [];
    // invite link: #/join/<driveFileId>
    const jm = location.hash.match(/^#\/join\/([-\w]{20,})/);
    if (jm) { history.replaceState(null, '', location.pathname + location.search + '#/dashboard'); render(); openJoin(jm[1]); return; }
    // back from Google sign-in started on the welcome screen ("Already use EvenSquare?")
    if (location.hash === '#/signin') { history.replaceState(null, '', location.pathname + location.search + '#/dashboard'); render(); openJoin(undefined, true); return; }
    renderShell();
    const s = space(), m = $('#main');
    if (!s || !sharedSpace()) { m.innerHTML = vOnboarding(); return; }
    const r = route();
    const fn = { analytics: vAnalytics, mine: vMine, dashboard: vDashboard, transactions: vTransactions, import: vImport, settle: vSettle, settings: vSettings }[r] || vDashboard;
    m.innerHTML = fn(s);
    // one chart pass per frame: quick taps can render twice before the frame, and two passes would fight over a canvas
    cancelAnimationFrame(drawRaf);
    if (r === 'dashboard' || r === 'settle' || r === 'mine') drawRaf = requestAnimationFrame(() => drawCharts(s));
    if (r === 'analytics') drawRaf = requestAnimationFrame(anDraw);
  }
  function softRender() { const a = document.activeElement; if (a && $('#main').contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { renderShell(); return; } if ($('#modalRoot').children.length) { renderShell(); return; } render(); }

  // ---------- views ----------
  function vOnboarding() {
    return `<div class="onb">
      <img class="logo" src="icon.svg" alt="">
      <h1 style="margin:18px 0 6px">Money, together.</h1>
      <p class="muted" style="margin:0 0 14px">EvenSquare keeps shared spending simple: add or import expenses, see who owes whom each month, settle up in one tap. Your data stays on your devices and your own Google Drive.</p>
      <div class="promise"><span>No account</span><span>No subscription</span><span>No limits</span><span>No ads</span></div>
      <button class="btn" data-act="signIn" style="margin:0 auto 14px;display:flex;max-width:100%;white-space:normal;text-align:center">${icon('cloud')} Already use EvenSquare? Sign in with Google</button>
      <div class="card stack" style="display:flex;flex-direction:column;gap:16px">
        <label class="field"><span>Space name</span><input class="input" id="onName" value="Our finances" placeholder="e.g. Home, Ski trip, Family"></label>
        <label class="field"><span>Currency</span><select class="input" id="onCur">${CURRENCIES.map(c => `<option>${c}</option>`).join('')}</select></label>
        <div class="field"><span>Who's in? (start with yourself)</span>
          <div id="onMembers" style="display:flex;flex-direction:column;gap:8px">
            <div class="member-in"><input class="input" placeholder="Your name" value=""></div>
            <div class="member-in"><input class="input" placeholder="Partner / family member (optional)"></div>
          </div>
          <button class="btn sm" data-act="onAddMember" style="align-self:flex-start;margin-top:4px">${icon('plus')} Add person</button>
        </div>
        <button class="btn primary" data-act="onCreate">Create space ${icon('arrow')}</button>
      </div>
      <div class="row" style="justify-content:center;margin-top:18px;gap:8px">
        <button class="btn" data-act="demo">✨ Try with sample data</button>
        <button class="btn" data-act="joinSpace">${icon('share')} Join a shared space</button>
        <button class="btn" data-act="restoreBackup">${icon('file')} Restore backup</button>
        ${K.sync.standalone() ? '' : `<button class="btn" data-act="install">${icon('download')} Install app</button>`}
      </div>
    </div>`;
  }

  function monthSwitch() {
    return `<div class="month-switch"><button class="btn icon sm" data-act="month" data-d="-1" aria-label="Previous month">${icon('left')}</button><b>${monthLabel(viewMonth)}</b><button class="btn icon sm" data-act="month" data-d="1" aria-label="Next month">${icon('right')}</button></div>`;
  }

  // "Analytics" button under the hero: small, with a 6-month sparkline so it already says something
  function anEntry(s, all) {
    const ms = Array.from({ length: 6 }, (_, i) => shiftMonth(thisMonth(), i - 5));
    const v = ms.map(mk => sum(all.filter(t => t.kind === 'expense' && t.date.startsWith(mk)), 'amount')), mx = Math.max(1, ...v);
    const pts = v.map((x, i) => `${(i * 20).toFixed(1)},${(26 - x / mx * 22).toFixed(1)}`).join(' ');
    return `<a class="an-entry" href="#/analytics"><span class="an-e-ic">${icon('chart')}</span><span class="an-e-t"><b>Analytics</b><span>Categories, trends, compare</span></span>
      <svg class="an-spark" viewBox="-2 0 104 30" aria-hidden="true"><polyline points="${pts}"/><circle cx="100" cy="${(26 - v[5] / mx * 22).toFixed(1)}" r="2.6"/></svg>${icon('right')}</a>`;
  }
  function vDashboard(s) {
    const all = txs(s), ms = members(s), me = meId(s), multi = ms.length > 1;
    const debts = settleUp(balances(s, all));
    const monthTx = all.filter(t => t.date.startsWith(viewMonth));
    const exp = monthTx.filter(t => t.kind === 'expense');
    const total = sum(exp, 'amount');
    const prevTotal = sum(all.filter(t => t.kind === 'expense' && t.date.startsWith(shiftMonth(viewMonth, -1))), 'amount');
    const myShare = sum(exp, t => shares(s, t)[me] || 0);
    const income = sum(monthTx.filter(t => t.kind === 'income'), 'amount');
    const byCat = {}; exp.forEach(t => { const k = catKey(s, t.category); byCat[k] = (byCat[k] || 0) + t.amount; });
    const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const top = catRows[0];
    const delta = prevTotal ? (total - prevTotal) / prevTotal * 100 : null;
    const monthDebts = settleUp(balances(s, monthTx.filter(t => t.kind === 'expense')));

    const hero = !multi
      ? `<div class="label">${monthLabel(viewMonth)}</div><div class="big">${fmt(total)} spent</div><div style="opacity:.8">${income ? fmt(income) + ' income · ' : ''}${exp.length} expense${exp.length === 1 ? '' : 's'}</div>`
      : debts.length
        ? `<div class="label">Overall balance</div><div class="debts">${debts.map(d => `<div class="big" style="font-size:${debts.length > 1 ? 24 : 34}px">${debtText(s, d)} <span class="num">${fmt(d.amount)}</span></div>`).join('')}</div>
           <div class="row" style="margin-top:14px"><a class="btn sm" href="#/settle">Settle up ${icon('arrow')}</a></div>`
        : `<div class="label">Overall balance</div><div class="big">All square ✨</div><div style="opacity:.8">Nobody owes anything right now.</div>`;

    const maxCat = top ? top[1] : 1;
    const paidRows = ms.map(m => { const paid = sum(exp.filter(t => t.paidBy === m.id), 'amount'); const share = sum(exp, t => shares(s, t)[m.id] || 0); return { m, paid, share }; });
    const maxPS = Math.max(1, ...paidRows.map(r => Math.max(r.paid, r.share)));

    return `
      ${s.demo ? `<div class="card demo-bar"><div><b>You’re exploring sample data.</b> <span class="muted">Click around, add or delete anything. Nothing here is synced.</span></div><div class="row"><button class="btn sm" data-act="demoDelete">Remove sample</button><button class="btn sm primary" data-act="demoLeave">Start my own space ${icon('arrow')}</button></div></div>` : ''}
      <div class="page-head"><div><h1>${esc(s.name)}</h1><div class="sub">${ms.map(m => esc(m.name)).join(' · ')}</div></div><div class="row"><button class="btn sm" data-act="summary" title="Monthly summary" aria-label="Monthly summary">${icon('file')}<span class="hide-m">Monthly summary</span></button>${monthSwitch()}</div></div>
      ${multi ? asksCard(s, all) : ''}
      <div class="grid g-3-2" style="margin-bottom:16px">
        <div class="dash-l"><div class="card hero">${hero}</div>${anEntry(s, all)}</div>
        <div class="card">
          <div class="card-h"><h3>${monthLabel(viewMonth)} · this month only</h3></div>
          ${!multi ? `<p class="muted">Add a person in Settings to split costs.</p>` : monthDebts.length ? monthDebts.map(d => `<div class="row" style="justify-content:space-between;padding:6px 0"><span>${debtText(s, d)}</span><b class="num">${fmt(d.amount)}</b></div>`).join('') : `<p class="muted" style="margin:0">Even this month.</p>`}
          <div class="muted small" style="margin-top:10px">Based on expenses dated this month (payments not included).</div>
        </div>
      </div>
      <div class="grid g-4" style="margin-bottom:16px">
        <div class="card kpi"><div class="label">Spent in ${monthLabel(viewMonth, true)}</div><div class="value">${fmt0(total)}</div><div class="delta ${delta == null ? 'muted' : delta > 0 ? 'bad' : 'good'}">${delta == null ? 'No data last month' : (delta > 0 ? '▲ ' : '▼ ') + Math.abs(delta).toFixed(0) + '% vs last month'}</div></div>
        <div class="card kpi"><div class="label">${multi ? 'Your share' : 'Daily average'}</div><div class="value">${multi ? fmt0(myShare) : fmt0(total / daysIn(viewMonth))}</div><div class="delta muted">${multi ? (total ? Math.round(myShare / total * 100) + '% of total' : '—') : 'per day'}</div></div>
        <div class="card kpi"><div class="label">Top category</div><div class="value" style="font-size:22px">${top ? cat(s, top[0]).icon + ' ' + esc(cat(s, top[0]).name) : '—'}</div><div class="delta muted">${top ? fmt(top[1]) : ''}</div></div>
        <div class="card kpi"><div class="label">Transactions</div><div class="value">${exp.length}</div><div class="delta muted">${income ? fmt0(income) + ' income' : 'expenses this month'}</div></div>
      </div>
      <div class="grid g-2" style="margin-bottom:16px">
        <div class="card"><div class="card-h"><h3>Where the money went</h3><a class="btn sm" href="#/transactions" data-act="filterMonth">See all</a></div>
          ${catRows.length ? `<div class="hbars">${catRows.slice(0, 9).map(([c, v]) => `<div class="hbar" data-tip="${esc(cat(s, c).name)}: ${fmt(v)} · ${Math.round(v / total * 100)}%" data-act="filterCat" data-c="${esc(c)}" style="cursor:pointer"><span class="n">${cat(s, c).icon} ${esc(cat(s, c).name)}</span><span class="track"><span class="fill" style="display:block;width:${(v / maxCat * 100).toFixed(1)}%"></span></span><span class="v">${fmt0(v)}</span></div>`).join('')}</div>` : emptyState('🧾', 'No expenses this month yet.', true)}
        </div>
        <div class="card"><div class="card-h"><h3>Last 12 months${multi ? ' · who paid' : ''}</h3>${multi ? `<div class="legend">${ms.map(m => `<span><i style="background:${mColor(m)}"></i>${esc(m.name)}</span>`).join('')}</div>` : ''}</div>
          <div class="chart-box"><canvas id="chTrend" aria-label="Monthly spending, last 12 months"></canvas></div>
        </div>
      </div>
      ${multi ? `<div class="grid g-2" style="margin-bottom:16px">
        <div class="card"><div class="card-h"><h3>Paid vs. fair share · ${monthLabel(viewMonth, true)}</h3><div class="legend"><span><i style="background:var(--bar)"></i>Paid</span><span><i style="background:var(--line)"></i>Share</span></div></div>
          <div style="display:flex;flex-direction:column;gap:14px">${paidRows.map(r => `<div><div class="row" style="justify-content:space-between;margin-bottom:6px"><span class="row" style="gap:8px">${avatar(r.m, 1)}<b>${esc(r.m.name)}</b></span><span class="small ${r.paid - r.share >= 0 ? 'good' : 'bad'} num">${r.paid - r.share >= 0 ? '+' : ''}${fmt(r.paid - r.share)}</span></div>
            <div class="hbar" style="grid-template-columns:60px 1fr 96px" data-tip="${esc(r.m.name)} paid ${fmt(r.paid)}"><span class="muted small">Paid</span><span class="track"><span class="fill" style="display:block;width:${(r.paid / maxPS * 100).toFixed(1)}%"></span></span><span class="v">${fmt0(r.paid)}</span></div>
            <div class="hbar" style="grid-template-columns:60px 1fr 96px;margin-top:4px" data-tip="${esc(r.m.name)}'s share ${fmt(r.share)}"><span class="muted small">Share</span><span class="track"><span class="fill" style="display:block;background:var(--line);width:${(r.share / maxPS * 100).toFixed(1)}%"></span></span><span class="v">${fmt0(r.share)}</span></div></div>`).join('')}</div>
        </div>
        <div class="card"><div class="card-h"><h3>Balance over time</h3><div class="legend">${ms.map(m => `<span><i style="background:${mColor(m)}"></i>${esc(m.name)}</span>`).join('')}</div></div>
          <div class="chart-box"><canvas id="chBal" aria-label="Running balance per person"></canvas></div><div class="muted small">Above zero = is owed money. Below = owes.</div>
        </div>
      </div>` : ''}
      <div class="grid g-3-2">
        <div class="card"><div class="card-h"><h3>Month by month</h3>${new Set(txs(s).map(t => t.date.slice(0, 7))).size > 12 ? `<button class="btn sm" data-act="monthsAll">${UI.monthsAll ? 'Less' : 'All'}</button>` : ''}</div>${monthTable(s)}</div>
        <div class="card"><div class="card-h"><h3>Recent</h3><a class="btn sm" href="#/transactions">All</a></div>${hintOn(s) && all.length ? swipeHint() : ''}<div class="tx-list">${withMoved(s, all).slice(0, 10).map(t => txRow(s, t)).join('') || emptyState('✨', 'Nothing yet — add your first expense.', true)}</div></div>
      </div>`;
  }
  function mineItems(p) {
    const out = txs(p).filter(t => t.kind === 'expense' && !hidCat(p, t.category)).map(t => ({ date: t.date, amount: t.amount, category: t.category, src: 'p' }));
    Object.values(DB.spaces).filter(x => !x.personal).forEach(sh => { const me = meId(sh); txs(sh).filter(t => t.kind === 'expense').forEach(t => { const v = shares(sh, t)[me] || 0; if (v > 0.004) out.push({ date: t.date, amount: v, category: t.category, src: 's' }); }); });
    return out;
  }
  // hidden My spending categories: left out of Mine and Analytics until the eye is tapped (UI.peek, not saved: hidden again on reopen)
  const hidCat = (sp, id) => !UI.peek && !!(sp && sp.personal && sp.categories[id] && sp.categories[id].hidden && !sp.categories[id].deleted);
  const hidList = () => { const p = DB.spaces.personal; return p ? Object.values(p.categories).filter(c => c.hidden && !c.deleted) : []; };
  const peekBtn = () => hidList().length ? `<button class="btn icon sm peek ${UI.peek ? 'on' : ''}" data-act="peek" aria-pressed="${!!UI.peek}" aria-label="${UI.peek ? 'Hide' : 'Show'} hidden categories" title="${UI.peek ? 'Hide' : 'Show'} ${esc(hidList().map(c => c.name).join(', '))}">${icon(UI.peek ? 'eye' : 'eyeOff')}</button>` : '';
  const catAny = (p, id) => [p.categories[id], sharedSpace()?.categories[id]].find(c => c && !c.deleted) || { name: 'Other', icon: '📦' };
  function vMine(p) {
    const all = UI.mineShared === false ? mineItems(p).filter(x => x.src === 'p') : mineItems(p);
    const incl = UI.mineShared !== false;
    const month = all.filter(x => x.date.startsWith(viewMonth));
    const total = sum(month, 'amount'), pers = sum(month.filter(x => x.src === 'p'), 'amount'), shr = sum(month.filter(x => x.src === 's'), 'amount');
    const prev = sum(all.filter(x => x.date.startsWith(shiftMonth(viewMonth, -1))), 'amount');
    const delta = prev ? (total - prev) / prev * 100 : null;
    const byCat = {}; month.forEach(x => { const k = catAny(p, x.category).id || 'other'; byCat[k] = (byCat[k] || 0) + x.amount; });
    const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]), maxCat = catRows[0] ? catRows[0][1] : 1;
    const months = Array.from({ length: 12 }, (_, i) => shiftMonth(viewMonth, i - 11));
    UI.mineSeries = { months, p: months.map(mk => sum(all.filter(x => x.src === 'p' && x.date.startsWith(mk)), 'amount')), s: incl ? months.map(mk => sum(all.filter(x => x.src === 's' && x.date.startsWith(mk)), 'amount')) : null };
    const list = txs(p).filter(t => !hidCat(p, t.category)), mGroups = {}; list.slice(0, 600).forEach(t => (mGroups[t.date] = mGroups[t.date] || []).push(t));
    return `<div class="page-head"><div><h1>My spending</h1><div class="sub">🔒 Private — only you see this, on your devices. ${esc(members(p)[0].name)}</div></div>${monthSwitch()}</div>
      <div class="grid g-3-2" style="margin-bottom:16px">
        <div class="card hero"><div class="label">${incl ? 'Everything I spent' : 'Personal spending'} · ${monthLabel(viewMonth)}</div><div class="big">${fmt(total)}</div>
          <div style="opacity:.8">${fmt(pers)} personal${incl ? ` · ${fmt(shr)} my share of shared` : ''}</div></div>
        <div class="card"><div class="card-h"><h3>Show</h3></div><div class="seg"><button data-act="mineMode" data-v="all" class="${incl ? 'on' : ''}">Personal + my share</button><button data-act="mineMode" data-v="p" class="${incl ? '' : 'on'}">Personal only</button></div>
          <p class="muted small" style="margin:12px 0 0">Personal items live in a private file in your own Google Drive — never in the shared one. Swipe left on any shared expense you paid, or tap its 👥 icon, to move it here. Swipe it again, or tap 🔒, to bring it back.</p></div>
      </div>
      <div class="grid g-4" style="margin-bottom:16px">
        <div class="card kpi"><div class="label">Personal</div><div class="value">${fmt0(pers)}</div><div class="delta muted">${month.filter(x => x.src === 'p').length} items</div></div>
        <div class="card kpi"><div class="label">My share of shared</div><div class="value">${incl ? fmt0(shr) : '—'}</div><div class="delta muted">${incl ? 'from shared spaces' : 'hidden'}</div></div>
        <div class="card kpi"><div class="label">vs last month</div><div class="value">${delta == null ? '—' : (delta > 0 ? '+' : '') + delta.toFixed(0) + '%'}</div><div class="delta ${delta == null ? 'muted' : delta > 0 ? 'bad' : 'good'}">${prev ? fmt0(prev) + ' last month' : 'No data last month'}</div></div>
        <div class="card kpi"><div class="label">Top category</div><div class="value" style="font-size:22px">${catRows[0] ? catAny(p, catRows[0][0]).icon + ' ' + esc(catAny(p, catRows[0][0]).name) : '—'}</div><div class="delta muted">${catRows[0] ? fmt(catRows[0][1]) : ''}</div></div>
      </div>
      <div class="grid g-2" style="margin-bottom:16px">
        <div class="card"><div class="card-h"><h3>Where my money went</h3>${peekBtn()}</div>
          ${catRows.length ? `<div class="hbars">${catRows.slice(0, 9).map(([c, v]) => `<div class="hbar" data-tip="${esc(catAny(p, c).name)}: ${fmt(v)} · ${Math.round(v / total * 100)}%"><span class="n">${catAny(p, c).icon} ${esc(catAny(p, c).name)}</span><span class="track"><span class="fill" style="display:block;width:${(v / maxCat * 100).toFixed(1)}%"></span></span><span class="v">${fmt0(v)}</span></div>`).join('')}</div>` : `<div class="empty"><div class="e-ic">🔒</div>Nothing this month.</div>`}</div>
        <div class="card"><div class="card-h"><h3>Last 12 months</h3><div class="legend"><span><i style="background:var(--s1)"></i>Personal</span>${incl ? '<span><i style="background:var(--s3)"></i>My share of shared</span>' : ''}</div></div>
          <div class="chart-box"><canvas id="chMine" aria-label="My spending, last 12 months"></canvas></div></div>
      </div>
      <div class="card"><div class="card-h"><h3>Personal items</h3><button class="btn sm primary" data-act="add">${icon('plus')} Add personal</button></div>
        <div class="tx-list">${Object.entries(mGroups).map(([d, ts]) => `<div class="tx-day">${dayLabel(d)}</div>${ts.map(t => txRow(p, t)).join('')}`).join('') || '<p class="muted">Nothing here yet. Swipe left on a shared expense you paid to move it here.</p>'}</div>
        ${list.length > 600 ? '<p class="muted small">Showing the newest 600.</p>' : ''}</div>`;
  }
  const daysIn = mk => { const [y, m] = mk.split('-').map(Number); const full = new Date(y, m, 0).getDate(); return mk === thisMonth() ? new Date().getDate() : full; };
  const emptyState = (e, t, btn) => `<div class="empty"><div class="e-ic">${e}</div><div>${t}</div>${btn ? `<div class="row" style="justify-content:center;margin-top:12px"><button class="btn primary sm" data-act="add">${icon('plus')} Add expense</button><a class="btn sm" href="#/import">${icon('upload')} Import statement</a></div>` : ''}</div>`;

  function monthTable(s) {
    const all = txs(s), ms = members(s), multi = ms.length > 1;
    const allMonths = [...new Set(all.map(t => t.date.slice(0, 7)))].sort().reverse();
    if (!allMonths.length) return '<p class="muted">No data yet.</p>';
    const months = UI.monthsAll ? allMonths : allMonths.slice(0, 12);
    const rows = months.map(mk => {
      const list = all.filter(t => t.date.startsWith(mk));
      const exp = list.filter(t => t.kind === 'expense');
      const running = settleUp(balances(s, all.filter(t => t.date.slice(0, 7) <= mk)));
      const md = settleUp(balances(s, exp));
      return `<tr><td><b>${monthLabel(mk)}</b></td><td class="r">${fmt0(sum(exp, 'amount'))}</td>${multi ? ms.map(m => `<td class="r hide-m">${fmt0(sum(exp.filter(t => t.paidBy === m.id), 'amount'))}</td>`).join('') +
        `<td class="small">${md.map(d => `${esc(mem(s, d.from).name)} → ${esc(mem(s, d.to).name)} ${fmt0(d.amount)}`).join('<br>') || '<span class="muted">even</span>'}</td><td class="small hide-m">${running.map(d => `${esc(mem(s, d.from).name)} → ${esc(mem(s, d.to).name)} ${fmt0(d.amount)}`).join('<br>') || '<span class="muted">square</span>'}</td>` : ''}</tr>`;
    }).join('');
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Month</th><th class="r">Spent</th>${multi ? ms.map(m => `<th class="r hide-m">${esc(m.name)} paid</th>`).join('') + '<th>Owes (month)</th><th class="hide-m">Running total</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function txRow(s, t) {
    if (t._moved) {
      const c = s.categories[t.category] && !s.categories[t.category].deleted ? cat(s, t.category) : catAny(DB.spaces.personal || s, t.category);
      return `<div class="tx-sw to-shared" data-swipe="shareBack" data-id="${t.id}"><div class="tx-bg" aria-hidden="true">${icon('users')}<span>Back to shared</span></div>
        <div class="tx moved" data-act="movedTap" data-id="${t.id}"><div class="ic">${c.icon}</div><div class="tx-b">
        <div class="tx-l1"><span class="t">${esc(t.merchant || t.desc || c.name)}</span><span class="a num">${fmtH(t.amount, s.currency)}</span></div>
        <div class="tx-l2"><span class="mt">🔒&nbsp;Moved to Mine<i>·</i>${esc(c.name)}</span></div></div>
        <button class="tx-tg priv" data-act="shareBack" data-id="${t.id}" title="In My spending. Tap to bring it back to shared" aria-label="Bring back to shared">${icon('lock')}</button></div></div>`;
    }
    const c = t.kind === 'transfer' ? { icon: '⇄', name: 'Payment' } : cat(s, t.category);
    const payer = mem(s, t.paidBy), multi = members(s).length > 1, me = meId(s);
    const pers = t.split?.mode === 'personal';
    // line 2: who paid · category · time · small extras, always one line
    const bits = [];
    let who = '';
    if (multi && t.kind === 'transfer') bits.push(`${esc(payer.name)} → ${esc(mem(s, t.toMember).name)}`);
    else {
      if (multi) { who = avatar(payer, 'xs'); bits.push(t.paidBy === me ? 'You paid' : `${esc(payer.name)} paid`); }
      bits.push(esc(c.name));
    }
    if (LOC.showTimes && t.time) bits.push(`<span class="num">${esc(t.time)}</span>`);
    if (t.cash) bits.push('💵 Cash');
    if (t.origCurrency && t.origCurrency !== s.currency) bits.push(`<span class="num">${esc(t.origCurrency)} ${(+t.origAmount).toFixed(2)}</span>`);
    if (multi && t.kind === 'expense') { const md = t.split?.mode; if (md && !['equal', 'personal'].includes(md)) bits.push('Custom split'); }
    if (multi && t.kind === 'expense' && pers) bits.push('🔒 Personal');
    // tiny toggle + swipe-left: shared → My spending (only the payer), or back from My spending
    let tg = '', sw = '';
    if (s.personal && t.kind === 'expense' && sharedSpace()) { sw = 'shareBack'; tg = `<button class="tx-tg priv" data-act="shareBack" data-id="${t.id}" title="Private. Tap to move back to shared" aria-label="Move back to shared">${icon('lock')}</button>`; }
    else if (multi && t.kind === 'expense' && t.paidBy === me && !pers) { sw = 'toggleSplit'; tg = `<button class="tx-tg" data-act="toggleSplit" data-id="${t.id}" title="Shared. Tap to make it personal (only you see it)" aria-label="Make personal">${icon('users')}</button>`; }
    else if (multi && !s.personal && t.kind === 'expense' && t.paidBy !== me && !pers) {
      const a = openAsk(s, t), mine = a && a.by === me, other = a && !mine;
      if (!other) sw = 'ask';
      tg = `<button class="tx-tg q ${mine ? 'on' : other ? 'other' : ''}" data-act="askToggle" data-id="${t.id}" title="${mine ? 'Asked. Tap to take the question back' : other ? `Asked by ${esc(mem(s, a.by).name)}` : `Not sure it's shared? Ask ${esc(payer.name)}`}" aria-label="${mine ? 'Take question back' : other ? 'Asked by ' + esc(mem(s, a.by).name) : 'Ask ' + esc(payer.name)}">?</button>`;
    }
    else if (multi || (s.personal && sharedSpace())) tg = '<span class="tx-tg" aria-hidden="true"></span>'; // keeps amounts in one column
    const sign = t.kind === 'income' ? '+' : '';
    const row = `<div class="tx" data-act="edit" data-id="${t.id}"><div class="ic">${c.icon}</div><div class="tx-b">
        <div class="tx-l1"><span class="t">${esc(t.merchant || t.desc || c.name)}</span><span class="a num ${t.kind === 'income' ? 'good' : ''}">${sign}${fmtH(t.amount, s.currency)}</span></div>
        <div class="tx-l2">${who}<span class="mt">${bits.join('<i>·</i>')}</span></div></div>${tg}</div>`;
    if (!sw) return row;
    const back = sw === 'toggleSplit' ? `${icon('lock')}<span>Personal</span>` : sw === 'ask' ? `<b class="q-ic">?</b><span>${openAsk(s, t) ? 'Take back' : 'Ask ' + esc(payer.name)}</span>` : `${icon('users')}<span>Shared</span>`;
    return `<div class="tx-sw ${sw === 'shareBack' ? 'to-shared' : sw === 'ask' ? 'to-ask' : ''}" data-swipe="${sw}" data-id="${t.id}"><div class="tx-bg" aria-hidden="true">${back}</div>${row}</div>`;
  }

  function vTransactions(s) {
    const q = UI.q.toLowerCase();
    const months = [...new Set([...txs(s), ...(showMoved() ? movedFrom(s) : [])].map(t => t.date.slice(0, 7)))].sort().reverse();
    const keep = (t, payer = t.paidBy) => (UI.fMonth === 'all' || t.date.startsWith(UI.fMonth)) && (!UI.fCat || t.category === UI.fCat) && (!UI.fMem || payer === UI.fMem || t.toMember === UI.fMem) && (!q || ((t.merchant || '') + ' ' + (t.desc || '') + ' ' + (t.note || '') + ' ' + t.amount + (t.cash ? ' cash' : '') + (t.origCurrency ? ' ' + t.origCurrency : '')).toLowerCase().includes(q));
    const list = txs(s).filter(t => keep(t));
    const total = sum(list.filter(t => t.kind === 'expense'), 'amount');
    const shown = withMoved(s, list, keep), multi = members(s).length > 1;
    const groups = {}; shown.slice(0, 600).forEach(t => (groups[t.date] = groups[t.date] || []).push(t));
    return `<div class="page-head"><div><h1>Transactions</h1><div class="sub">${list.length} items · ${fmt(total)} spent</div></div>
        <div class="row"><button class="btn hide-m" data-act="exportCsv">${icon('download')} CSV</button><a class="btn" href="#/import">${icon('upload')} Import</a><button class="btn primary" data-act="add">${icon('plus')} Add</button></div></div>
      <div class="card" style="margin-bottom:16px;padding:14px"><div class="row">
        <div style="position:relative;flex:1;min-width:180px"><input class="input" id="fq" placeholder="Search merchant, note, amount…" value="${esc(UI.q)}" style="padding-left:36px"><span style="position:absolute;left:10px;top:10px;color:var(--muted)">${icon('search')}</span></div>
        <select class="input" id="fMonth" style="width:auto"><option value="all">All months</option>${months.map(m => `<option value="${m}" ${UI.fMonth === m ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
        <select class="input" id="fCat" style="width:auto"><option value="">All categories</option>${cats(s).map(c => `<option value="${c.id}" ${UI.fCat === c.id ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('')}</select>
        ${members(s).length > 1 ? `<select class="input" id="fMem" style="width:auto"><option value="">Everyone</option>${members(s).map(m => `<option value="${m.id}" ${UI.fMem === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>` : ''}
        ${UI.q || UI.fMonth !== 'all' || UI.fCat || UI.fMem ? `<button class="btn sm" data-act="clearFilters">Clear</button>` : ''}
        ${multi ? `<div class="seg" role="group" aria-label="Show"><button data-act="movedMode" data-v="1" class="${showMoved() ? 'on' : ''}">Shared + Mine</button><button data-act="movedMode" data-v="0" class="${showMoved() ? '' : 'on'}">Shared only</button></div>` : ''}
      </div></div>
      <div class="card">${hintOn(s) && shown.length ? swipeHint() : ''}${shown.length ? `<div class="tx-list">${Object.entries(groups).map(([d, ts]) => `<div class="tx-day">${dayLabel(d)}</div>${ts.map(t => txRow(s, t)).join('')}`).join('')}</div>${shown.length > 600 ? '<p class="muted small">Showing first 600 — narrow the filters.</p>' : ''}` : emptyState('🔍', txs(s).length ? 'No matches.' : 'No transactions yet.', !txs(s).length)}</div>`;
  }

  const DRAFT_PAGE = 200; // review table renders in pages: 10 000 rows with a select each would freeze the page
  function vImport(s) {
    const ms = members(s), multi = ms.length > 1;
    if (UI.importBusy) return `<div class="page-head"><div><h1>Import statement</h1></div></div>
      <div class="drop busy" aria-live="polite"><div class="spinner"></div><h2>${esc(UI.importBusy)}</h2><p class="muted" style="margin:6px 0 0">Everything happens on this device. Big files take a few seconds.</p></div>`;
    if (!UI.drafts) {
      return `<div class="page-head"><div><h1>Import statement</h1><div class="sub">Drop a CSV, Excel or PDF export from your bank. EvenSquare cleans it, sorts it into categories and skips duplicates.</div></div></div>
      <label class="drop" id="drop"><input type="file" id="fileIn" multiple accept=".csv,.tsv,.txt,.xls,.xlsx,.xlsm,.ods,.pdf" hidden>
        <div class="big-ic">${icon('upload')}</div><h2>Drop files here</h2><p class="muted" style="margin:6px 0 0">or click to choose · CSV, XLS/XLSX, PDF</p>
        <div class="banks"><span class="tag">Revolut</span><span class="tag">UBS</span><span class="tag">PostFinance</span><span class="tag">Raiffeisen</span><span class="tag">ZKB</span><span class="tag">Any bank</span></div></label>
      <div class="grid g-2" style="margin-top:16px">
        <div class="card"><h3>Revolut</h3><p class="muted small" style="margin:6px 0 0">App → Accounts → ··· → Statement → Excel/CSV → choose period → Generate.</p></div>
        <div class="card"><h3>UBS</h3><p class="muted small" style="margin:6px 0 0">e-banking → Accounts → Transactions → Export (CSV). Card statements: Credit cards → Export.</p></div>
      </div>
      ${UI.importNote ? `<p class="bad" style="margin-top:14px">${esc(UI.importNote)}</p>` : ''}`;
    }
    const d = UI.drafts, sel = d.filter(x => x.include), me = meId(s), mine = (UI.draftPayer || me) === me;
    const foreign = [...new Set(d.filter(x => x.currency && x.currency !== s.currency).map(x => x.currency))];
    const conv = x => x.currency && x.currency !== s.currency ? x.amount * (x.rate || +s.rates?.[x.currency] || 0) : x.amount;
    const daily = foreign.filter(c => d.every(x => x.currency !== c || x.rate)), manual = foreign.filter(c => !daily.includes(c));
    const counts = { hand: d.filter(x => x.existing?.kind === 'strong').length, maybe: d.filter(x => x.existing?.kind === 'weak').length, dup: d.filter(x => x.dup).length, internal: d.filter(x => x.internal).length, inc: d.filter(x => x.kind === 'income').length, pdf: d.some(x => x.fromPdf) };
    const f = UI.dFilter || 'all', newest = (LOC.importOrder || 'newest') === 'newest', showT = !!LOC.showTimes;
    const n = { all: 0, unsure: 0, personal: 0, skip: 0, auto: 0 };
    d.forEach(x => { if (x.auto) n.auto++; else { n.all++; if (x.unsure) n.unsure++; if (x.choice === 'personal') n.personal++; if (x.choice === 'skip') n.skip++; } });
    const idx = d.map((x, i) => i).filter(i => draftIn(d[i], f)).sort((a, b) => { const k = (d[a].date + (d[a].time || '')).localeCompare(d[b].date + (d[b].time || '')); return newest ? -k : k; });
    const shown = idx.slice(0, UI.draftShow || DRAFT_PAGE);
    const perMonth = {}; idx.forEach(i => { const m = d[i].date.slice(0, 7); perMonth[m] = (perMonth[m] || 0) + 1; });
    const groups = []; shown.forEach(i => { const m = d[i].date.slice(0, 7); if (!groups.length || groups[groups.length - 1].m !== m) groups.push({ m, ids: [] }); groups[groups.length - 1].ids.push(i); });
    const catOpts = cats(s);
    const row = i => { const x = d[i], fx = x.currency && x.currency !== s.currency, ok = draftChoices(s, x, multi, mine);
      return `<div class="dr ${x.unsure ? 'unsure' : ''} c-${x.choice}" data-row="${i}">
        <div class="dr-d">${x.date.slice(8)}.${x.date.slice(5, 7)}.${showT && x.time ? `<small>${x.time}</small>` : ''}</div>
        <div class="dr-m"><span class="nm" title="${esc(x.desc)}">${x.unsure ? '<span class="dot" title="Not sure"></span>' : ''}${esc(x.merchant)}</span>${x.dup ? '<span class="tag warn">Duplicate</span>' : ''}${x.existing ? `<span class="tag warn" title="Matches ${esc(x.existing.label)}">${x.existing.kind === 'strong' ? 'Already added' : 'Maybe already added'}</span><small class="ex">matches ${esc(x.existing.label)}</small>` : ''}${x.internal ? '<span class="tag">Transfer</span>' : ''}${x.kind === 'income' ? '<span class="tag good">In</span>' : ''}${x.auto ? '' : `<button class="lnk" data-act="draftAll" data-i="${i}" title="Use this row's choice for every row from this shop">all at this shop</button>`}</div>
        <div class="dr-a ${x.kind === 'income' ? 'good' : ''}">${x.kind === 'income' ? '+' : ''}${fx && conv(x) ? fmt(conv(x)) + `<small>${esc(x.currency)} ${x.amount.toFixed(2)}</small>` : fmt(x.amount, x.currency || s.currency)}</div>
        <select class="input d-cat" data-i="${i}" aria-label="Category">${catOpts.map(c => `<option value="${c.id}" ${x.category === c.id ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('')}</select>
        <button class="chip d-cash ${x.cash ? 'on' : ''}" data-act="draftCash" data-i="${i}" aria-pressed="${!!x.cash}" title="Paid in cash">💵<span class="hide-d"> Cash</span></button>
        <div class="seg d-ch">${ok.map(([v, l]) => `<button data-act="draftChoice" data-i="${i}" data-v="${v}" class="${x.choice === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>`; };
    const F = [['all', 'All', n.all], ['unsure', 'Not sure', n.unsure], ['personal', multi ? 'Personal' : '', n.personal], ['skip', 'Skipped', n.skip], ['auto', 'Skipped by the app', n.auto]].filter(x => x[1]);
    return `<div class="page-head"><div><h1>Review import</h1><div class="sub">${d.length} rows from ${esc([...new Set(d.map(x => x.bank))].join(', '))} · the app set aside ${counts.dup} duplicates, ${counts.hand} already typed in by hand, ${counts.internal} transfers/top-ups and ${counts.inc} incoming (filter “Skipped by the app”)${counts.maybe ? ` · ${counts.maybe} may already be typed in (yellow, set to Skip)` : ''}.</div></div>
        <div class="row"><button class="btn" data-act="cancelImport">Cancel</button><button class="btn primary" data-act="doImport" id="draftGo" ${sel.length ? '' : 'disabled'}>${icon('check')} Import ${sel.length}</button></div></div>
      ${counts.pdf ? `<div class="card" style="margin-bottom:12px;background:var(--warn-soft);border-color:transparent"><b>PDF import is best-effort.</b> Please check amounts and signs — CSV/Excel exports are more reliable.</div>` : ''}
      <div class="card" style="margin-bottom:12px"><div class="row" style="gap:18px;align-items:flex-end">
        ${multi ? `<label class="field"><span>Paid by (whose account is this?)</span><select class="input" id="draftPayer">${ms.map(m => `<option value="${m.id}" ${(UI.draftPayer || me) === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>${mine ? '' : `<span class="muted small">Only ${esc(mem(s, UI.draftPayer).name)} can make items personal.</span>`}</label>` : ''}
        <div class="field"><span>Set all <span id="draftShownN">${idx.length}</span> shown to</span><div class="seg">${draftChoices(s, { kind: 'expense' }, multi, mine).map(([v, l]) => `<button data-act="draftBulk" data-v="${v}">${l}</button>`).join('')}</div></div>
        ${daily.map(c => `<div class="field"><span>${esc(c)} → ${s.currency}</span><span class="small">ECB rate of each day · the ${esc(c)} amount is kept for info</span></div>`).join('')}
        ${manual.map(c => `<label class="field"><span>1 ${esc(c)} = ? ${s.currency}${d.some(x => x.currency === c && x.rate) ? ' (days with no ECB rate)' : ''}</span><input class="input rate-in" data-cur="${esc(c)}" type="number" step="0.0001" value="${s.rates?.[c] || ''}" placeholder="rate" style="width:120px"></label>`).join('')}
      </div>
      <div class="row d-filters" style="margin-top:12px;gap:6px">${F.map(([k, l, c]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="draftFilter" data-v="${k}">${k === 'unsure' ? '<span class="dot"></span>' : ''}${l} <span class="muted" data-cnt="${k}">${c}</span></button>`).join('')}</div>
      <div class="muted small" id="draftSum" style="margin-top:10px">${draftSummary(s, d, conv, multi)}</div></div>
      <div class="card d-list" style="padding:6px 12px">${groups.length ? groups.map(g => `<div class="d-month"><b>${monthLabel(g.m)}</b><span class="muted small">${perMonth[g.m]} rows</span></div>${g.ids.map(row).join('')}`).join('') : `<p class="muted" style="padding:16px 4px;margin:0">Nothing in this filter.</p>`}
      ${idx.length > shown.length ? `<div class="row" style="justify-content:center;padding:14px"><span class="muted small">Showing ${shown.length.toLocaleString()} of ${idx.length.toLocaleString()} · the rest are imported too as set</span><button class="btn sm" data-act="draftMore">Show ${Math.min(DRAFT_PAGE, idx.length - shown.length)} more</button></div>` : ''}</div>`;
  }
  // ---- import review helpers: every draft has choice 'shared' | 'personal' | 'skip' (include/split follow it) ----
  const IMPORT_BIZ = /etsy|fiverr|skool|udemy|coursera|openai|chatgpt|\bclaude\b|anthropic|midjourney|canva|adobe|hostinger|namecheap|godaddy|google|apple\.com|icloud|shopify|upwork|kittl|creative ?fabrica|erank|everbee|trading ?212|kucoin|binance|coinbase|mindvalley|notion|github|zapier|software|hosting|domain|\.ai\b|\.io\b/i;
  // ---- entries already typed by hand: a bank row with the same amount within 2 days (each entry matches one row) ----
  const normShop = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ');
  function sameShop(a, b) {
    const GENERIC = /^(bar|bars|cafe|caffe|coffee|restaurant|restaurante|ristorante|resto|pizzeria|trattoria|bistro|brasserie|shop|store|market|markt|marche|supermarket|kiosk|the|and|und|les|des|del|della|sarl|gmbh|ltd|llc|inc|srl|sas|sia|uab|card|payment|purchase|pos)$/;
    const toks = t => t.split(' ').filter(w => w.length >= 3 && !GENERIC.test(w));
    const x = normShop(a), y = normShop(b), xs = x.replace(/ /g, ''), ys = y.replace(/ /g, '');
    return toks(x).some(w => ys.includes(w.slice(0, 4))) || toks(y).some(w => xs.includes(w.slice(0, 4)));
  }
  function markExisting(s, drafts, payer) {
    const me = meId(s), pool = [], usedUp = new Map(UI.dupUsed || []);
    const take = t => { const n = usedUp.get(t.hash) || 0; if (n > 0) { usedUp.set(t.hash, n - 1); return false; } return true; };
    txs(s).forEach(t => { if (t.kind === 'expense' && take(t) && t.paidBy === payer) pool.push({ t, where: '' }); });
    if (personal()) txs(personal()).forEach(t => { if (t.kind === 'expense' && take(t) && payer === me) pool.push({ t, where: ' · My spending' }); });
    const day = d => Date.parse(d + 'T12:00:00Z') / 864e5, cands = [];
    const conv = x => x.currency && x.currency !== s.currency ? x.amount * (x.rate || +s.rates?.[x.currency] || 0) : x.amount;
    drafts.forEach((x, i) => {
      x.existing = null;
      if (x.kind !== 'expense' || x.dup || x.internal) return;
      const a = r2(conv(x)); if (!a) return;
      pool.forEach((p, j) => {
        const dd = Math.abs(day(p.t.date) - day(x.date)); if (dd > 2) return;
        const cents = Math.round(Math.abs(p.t.amount - a) * 100), sim = sameShop(x.merchant + ' ' + x.desc, (p.t.merchant || '') + ' ' + (p.t.desc || ''));
        if (cents <= 1) cands.push([dd + (sim ? 0 : 0.5), i, j, sim ? 'strong' : 'weak']);
        else if (sim && cents <= Math.max(100, Math.round(a * 5))) cands.push([3 + dd + cents / 100, i, j, 'weak']); // typed rounded
      });
    });
    cands.sort((a, b) => a[0] - b[0]);
    const usedD = new Set(), usedT = new Set();
    for (const [, i, j, kind] of cands) {
      if (usedD.has(i) || usedT.has(j)) continue; usedD.add(i); usedT.add(j);
      const t = pool[j].t;
      const nm = String(t.merchant || t.desc || 'Entry'); drafts[i].existing = { kind, label: `${nm.length > 40 ? nm.slice(0, 39) + '…' : nm} ${fmt(t.amount)} on ${t.date.slice(8)}.${t.date.slice(5, 7)}.${pool[j].where}` };
    }
  }
  // (re)apply the result: a clear match is set aside like a duplicate, a possible match starts as Skip and shows as Not sure
  function applyExisting(drafts) {
    drafts.forEach(x => {
      const strong = x.existing?.kind === 'strong', wasAuto = x.auto;
      x.auto = x.autoBase || strong;
      if (x.auto && !wasAuto) setChoice(x, 'skip');
      else if (!x.auto && wasAuto) setChoice(x, x.existing ? 'skip' : 'shared');
      else if (x.existing && !x.existingSeen && !x.userSet) setChoice(x, 'skip');
      else if (!x.existing && x.existingSeen && x.choice === 'skip' && !x.userSet) setChoice(x, 'shared'); // payer changed: no match any more
      x.existingSeen = !!x.existing;
      x.unsure = !x.auto && (x.unsureBase || !!x.existing);
    });
  }
  function setChoice(x, c) { x.choice = c; x.include = c !== 'skip'; x.split = c === 'personal' ? 'personal' : 'equal'; }
  function draftIn(x, f) { return f === 'auto' ? x.auto : !x.auto && (f === 'all' || (f === 'unsure' && x.unsure) || (f === 'personal' && x.choice === 'personal') || (f === 'skip' && x.choice === 'skip')); }
  function draftChoices(s, x, multi, mine) {
    const out = [['shared', multi && x.kind === 'expense' ? 'Shared' : 'Add']];
    if (multi && mine && x.kind === 'expense') out.push(['personal', 'Personal']);
    out.push(['skip', 'Skip']); return out;
  }
  function draftSummary(s, d, conv, multi) {
    const sh = d.filter(x => x.choice === 'shared' && x.kind === 'expense'), pe = d.filter(x => x.choice === 'personal'), inc = d.filter(x => x.choice === 'shared' && x.kind === 'income');
    return `${multi ? 'Shared' : 'Adding'} ${sh.length} · ${fmt(sum(sh, conv))}${multi ? ` · Personal ${pe.length} · ${fmt(sum(pe, conv))}` : ''}${inc.length ? ` · Income ${inc.length}` : ''} · Skipped ${d.filter(x => x.choice === 'skip').length}`;
  }
  function draftUpdate(i) { // refresh one row + the totals without re-rendering 200 rows (keeps scroll and focus)
    const s = space(), x = UI.drafts[i], el = $(`.dr[data-row="${i}"]`), multi = members(s).length > 1;
    if (el) { el.className = `dr ${x.unsure ? 'unsure' : ''} c-${x.choice}`; el.querySelectorAll('.d-ch button').forEach(b => b.classList.toggle('on', b.dataset.v === x.choice)); const c = el.querySelector('.d-cash'); if (c) { c.classList.toggle('on', !!x.cash); c.setAttribute('aria-pressed', !!x.cash); } }
    const conv = y => y.currency && y.currency !== s.currency ? y.amount * (y.rate || +s.rates?.[y.currency] || 0) : y.amount;
    const sm = $('#draftSum'); if (sm) sm.innerHTML = draftSummary(s, UI.drafts, conv, multi);
    const n = { all: 0, unsure: 0, personal: 0, skip: 0, auto: 0 };
    UI.drafts.forEach(y => { if (y.auto) n.auto++; else { n.all++; if (y.unsure) n.unsure++; if (y.choice === 'personal') n.personal++; if (y.choice === 'skip') n.skip++; } });
    $$('[data-cnt]').forEach(e => { e.textContent = n[e.dataset.cnt]; });
    const sn = $('#draftShownN'); if (sn) sn.textContent = UI.drafts.filter(y => draftIn(y, UI.dFilter || 'all')).length;
    const go = $('#draftGo'), k = UI.drafts.filter(y => y.include).length; if (go) { go.disabled = !k; go.innerHTML = `${icon('check')} Import ${k}`; }
  }

  function vSettle(s) {
    const ms = members(s), all = txs(s);
    if (ms.length < 2) return `<div class="page-head"><h1>Settle up</h1></div><div class="card">${emptyState('👥', 'Add at least two people in Settings to split and settle.')}</div>`;
    const net = balances(s, all), debts = settleUp(net);
    const pays = all.filter(t => t.kind === 'transfer');
    const maxAbs = Math.max(1, ...Object.values(net).map(Math.abs));
    return `<div class="page-head"><div><h1>Settle up</h1><div class="sub">Fewest payments to make everyone even.</div></div><button class="btn" data-act="addPayment">${icon('plus')} Record payment</button></div>
      <div class="grid g-2" style="margin-bottom:16px">
        <div class="card"><div class="card-h"><h3>Suggested payments</h3></div>
          ${debts.length ? debts.map(d => `<div class="row" style="justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--line)"><div class="row" style="gap:8px">${avatar(mem(s, d.from))}${icon('arrow')}${avatar(mem(s, d.to))}<span>${debtText(s, d)}</span></div><div class="row"><b class="num">${fmt(d.amount)}</b><button class="btn primary sm" data-act="settleDebt" data-from="${d.from}" data-to="${d.to}" data-amt="${d.amount}">Mark paid</button></div></div>`).join('') : `<div class="empty"><div class="e-ic">🎉</div>All square. Nothing to settle.</div>`}
        </div>
        <div class="card"><div class="card-h"><h3>Balances</h3></div>
          <div class="hbars">${ms.map(m => { const v = r2(net[m.id] || 0); return `<div class="hbar" style="grid-template-columns:120px 1fr 110px" data-tip="${esc(m.name)}: ${v >= 0 ? 'is owed' : 'owes'} ${fmt(Math.abs(v))}"><span class="n row" style="gap:6px">${avatar(m, 1)} ${esc(m.name)}</span><span class="track"><span class="fill" style="display:block;width:${(Math.abs(v) / maxAbs * 100).toFixed(1)}%;background:${v >= 0 ? 'var(--good)' : 'var(--bad)'}"></span></span><span class="v ${v >= 0 ? 'good' : 'bad'}">${v >= 0 ? '+' : '−'}${fmt(Math.abs(v))}</span></div>`; }).join('')}</div>
        </div>
      </div>
      <div class="card"><div class="card-h"><h3>Payment history</h3></div><div class="tx-list">${pays.map(t => txRow(s, t)).join('') || '<p class="muted">No payments recorded yet.</p>'}</div></div>`;
  }

  function vSettings(s) {
    const ms = allMembers(s).filter(m => !m.deleted), me = meId(s);
    const rules = Object.values(s.rules).filter(r => !r.deleted).sort((a, b) => a.match.localeCompare(b.match));
    const theme = LOC.theme || 'auto';
    return `<div class="page-head"><div><h1>Settings</h1><div class="sub">${esc(s.name)}</div></div></div>
    <div class="grid g-2">
      <div class="card"><div class="card-h"><h3>Space</h3></div><div style="display:flex;flex-direction:column;gap:12px">
        <label class="field"><span>Name</span><input class="input" id="setName" value="${esc(s.name)}"></label>
        <label class="field"><span>Currency</span><select class="input" id="setCur">${CURRENCIES.map(c => `<option ${c === s.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <div class="field"><span>Theme (this device)</span><div class="seg">${['auto', 'light', 'dark'].map(t => `<button data-act="theme" data-v="${t}" class="${theme === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
      </div></div>

      <div class="card"><div class="card-h"><h3>People</h3><button class="btn sm" data-act="addMember">${icon('plus')} Add</button></div>
        <div style="display:flex;flex-direction:column;gap:8px">${ms.map(m => `<div class="row" style="gap:8px">${avatar(m)}<input class="input m-name" data-id="${m.id}" value="${esc(m.name)}" style="flex:1"><button class="chip ${m.id === me ? 'on' : ''}" data-act="setMe" data-id="${m.id}" title="Who uses this device">${m.id === me ? 'This is me' : 'Me?'}</button>${ms.length > 1 ? `<button class="btn icon sm danger" data-act="delMember" data-id="${m.id}" title="Remove">${icon('trash')}</button>` : ''}</div>`).join('')}</div>
        <p class="muted small" style="margin:10px 0 0">“This is me” is remembered on this device only.</p>
      </div>

      <div class="card"><div class="card-h"><h3>Display (this device)</h3></div><div style="display:flex;flex-direction:column;gap:12px">
        <div class="field"><span>Show times next to dates</span><div class="seg" style="align-self:flex-start">${[['0', 'Off'], ['1', 'On']].map(([v, l]) => `<button data-act="setShowTimes" data-v="${v}" class="${(LOC.showTimes ? '1' : '0') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="field"><span>Import review order</span><div class="seg" style="align-self:flex-start">${[['newest', 'Newest first'], ['oldest', 'Oldest first']].map(([v, l]) => `<button data-act="setImportOrder" data-v="${v}" class="${(LOC.importOrder || 'newest') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      </div></div>

      <div class="card"><div class="card-h"><h3>Google Drive sync</h3></div>${syncCard(s)}</div>

      ${s.demo ? '' : `<div class="card"><div class="card-h"><h3>Google Sheet</h3></div>${sheetCard()}</div>`}

      <div class="card"><div class="card-h"><h3>Categories</h3><button class="btn sm" data-act="addCat">${icon('plus')} Add</button></div>
        <div class="chips">${cats(s).map(c => `<button class="chip" data-act="editCat" data-id="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}</div></div>
      ${DB.spaces.personal && !s.personal ? `<div class="card"><div class="card-h"><h3>My spending categories</h3><span class="muted small">🔒 private</span></div>
        <div class="chips">${cats(DB.spaces.personal).map(c => `<button class="chip ${c.hidden ? 'hid' : ''}" data-act="editCat" data-sp="personal" data-id="${c.id}">${c.icon} ${esc(c.name)}${c.hidden ? icon('eyeOff') : ''}</button>`).join('')}</div>
        ${hidList().length ? '<p class="muted small" style="margin:10px 0 0">Hidden ones stay out of My spending and Analytics. Tap the eye there to peek.</p>' : ''}</div>` : ''}

      <div class="card"><div class="card-h"><h3>Learned rules</h3><span class="muted small">${rules.length}</span></div>
        ${rules.length ? `<div style="max-height:260px;overflow:auto">${rules.map(r => `<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)"><span>“${esc(r.match)}” → ${cat(s, r.category).icon} ${esc(cat(s, r.category).name)}</span><button class="btn icon sm" data-act="delRule" data-id="${r.id}">${icon('x')}</button></div>`).join('')}</div>` : '<p class="muted small" style="margin:0">When you change a category, EvenSquare remembers it for next imports.</p>'}</div>

      <div class="card"><div class="card-h"><h3>Recurring</h3><button class="btn sm" data-act="add">${icon('plus')} Add</button></div>${recurringList(s)}</div>

      <div class="card"><div class="card-h"><h3>Backup & data</h3></div><div class="row">
        <button class="btn" data-act="backup">${icon('download')} Export backup</button><button class="btn" data-act="restoreBackup">${icon('file')} Restore</button>
        <button class="btn danger" data-act="deleteSpace">${icon('trash')} Delete space</button></div>
        <div class="row" style="margin-top:10px;justify-content:space-between">${K.sync.standalone() ? '<span class="muted small">Installed as an app ✓</span>' : `<button class="btn sm" data-act="install">${icon('download')} Install app</button>`}<a class="muted small" href="privacy.html">Privacy</a></div></div>
    </div>`;
  }
  function recurringList(s) {
    const rows = [s, personal()].filter(Boolean).flatMap(sp => Object.values(sp.recurring || {}).filter(r => !r.deleted).map(r => ({ sp, r })))
      .sort((a, b) => (a.r.paused - b.r.paused) || a.r.merchant.localeCompare(b.r.merchant));
    if (!rows.length) return '<p class="muted small" style="margin:0">Rent, subscriptions, salary… Add an expense and choose <b>Repeat</b>: EvenSquare adds it for you each week, month or year.</p>';
    const every = { week: 'weekly', month: 'monthly', year: 'yearly' };
    return `<div class="rec-list">${rows.map(({ sp, r }) => { const c = cat(sp, r.category); const nx = nextOccurrence(r);
      return `<div class="rec ${r.paused ? 'off' : ''}"><div class="ic">${c.icon}</div><div style="min-width:0"><div class="t">${esc(r.merchant || c.name)}${sp.personal ? ' <span class="tag">🔒 Mine</span>' : ''}</div>
        <div class="m">${fmt(r.amount, sp.currency)} · ${every[r.every]} · ${r.paused ? 'paused' : nx ? 'next ' + dayLabel(nx) : ''}</div></div>
        <div class="row" style="gap:6px"><button class="btn sm" data-act="recPause" data-sp="${esc(sp.id)}" data-id="${esc(r.id)}">${r.paused ? 'Resume' : 'Pause'}</button><button class="btn icon sm danger" data-act="recDel" data-sp="${esc(sp.id)}" data-id="${esc(r.id)}" aria-label="Stop">${icon('trash')}</button></div></div>`; }).join('')}</div>`;
  }
  function syncCard(s) {
    if (s.demo) return '<p class="small muted" style="margin:0">This is a sample space. It stays on this device and is never synced.</p>';
    if (!K.sync.configured()) return `<p class="small muted" style="margin-top:0">Sync uses your own Google Drive. One-time setup by whoever hosts EvenSquare: create an OAuth Client ID (see README) and put it in <code>config.js</code> — or paste it here for this device.</p>
      <div class="row"><input class="input" id="clientIdIn" placeholder="xxxx.apps.googleusercontent.com" style="flex:1"><button class="btn primary" data-act="saveClientId">Save</button></div>`;
    const on = K.sync.canSync();
    return `<div style="display:flex;flex-direction:column;gap:12px">
      <div class="row" style="justify-content:space-between"><span>${on ? `<span class="tag good">Connected</span> ${esc(K.sync.email)}` : '<span class="tag">Not connected</span>'}</span>
        <div class="row">${on ? `<button class="btn sm" data-act="syncNow">Sync now</button><button class="btn sm" data-act="disconnect">Disconnect</button>` : `<button class="btn primary sm" data-act="syncNow">${icon('cloud')} Connect Google Drive</button>`}</div></div>
      ${s.driveFileId ? `<div class="field"><span>Invite someone (they get edit access to this space's file)</span><div class="row"><input class="input" id="shareEmail" type="email" placeholder="partner@gmail.com" style="flex:1"><button class="btn" data-act="share" ${on ? '' : 'disabled'}>${icon('share')} Invite</button></div></div>
        <div class="field"><span>Invite link (send it after inviting their email above)</span><div class="row"><input class="input" readonly value="${esc(inviteLink(s))}" style="flex:1;font-size:12px"><button class="btn sm" data-act="copyInvite">${navigator.share ? 'Share' : 'Copy'}</button></div></div>` :`<p class="small muted" style="margin:0">Connect to create this space's file in your Drive folder “EvenSquare”.</p>`}
      <p class="small muted" style="margin:0">Last sync: ${s.lastSyncedAt ? new Date(s.lastSyncedAt).toLocaleString() : 'never'}${syncSt.msg ? ' · ' + esc(syncSt.msg) : ''}</p></div>`;
  }

  // ---------- Google Sheet: all my purchases (shared + my private) in one Sheet, kept in sync by sheets/Code.gs ----------
  const sheetUrl = id => 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(id) + '/edit';
  function sheetCard() {
    const id = LOC.sheetId, sh = sharedSpace(), others = sh ? members(sh).filter(m => m.id !== meId(sh)).map(m => m.name) : [];
    if (!id) return `<p class="small muted" style="margin-top:0">All your purchases in one Google Sheet: shared and your private ones together, with Year and Month to sort by, a Private tick on each row and a Summary tab. Edits there sync back here within a minute.${others.length ? ` ${esc(others.join(' and '))} makes their own Sheet the same way, so private stays private.` : ''}</p>
      <button class="btn primary" data-act="sheetCreate" ${K.sync.configured() ? '' : 'disabled'}>${icon('file')} Create my Google Sheet</button>`;
    return `<div style="display:flex;flex-direction:column;gap:10px"><div class="row"><a class="btn primary" href="${esc(sheetUrl(id))}" target="_blank" rel="noopener">${icon('file')} Open my Sheet</a><button class="btn" data-act="sheetSteps">Setup steps</button></div>
      <p class="small muted" style="margin:0">Only needs setting up once. If the Sheet stays empty, open the steps again.</p></div>`;
  }
  let sheetScript = null;
  const loadSheetScript = () => sheetScript ? Promise.resolve(sheetScript) : fetch('sheets/Code.gs', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('Could not load the script'); return r.text(); }).then(t => (sheetScript = t));
  function sheetSteps() {
    loadSheetScript().catch(() => {}); // ready before the Copy tap (iPhone only copies inside the tap itself)
    const steps = [
      `<a class="btn sm primary" href="${esc(sheetUrl(LOC.sheetId))}" target="_blank" rel="noopener">Open my Sheet</a> (easiest on a computer)`,
      'In the Sheet: menu <b>Extensions → Apps Script</b>.',
      `Select everything already there (<b>Ctrl+A</b> / <b>⌘A</b>), delete it and paste the script: <button class="btn sm" data-act="sheetCopy">Copy script</button>`,
      'Click 💾 <b>Save</b>. At the top pick <b>setup</b> and click <b>Run</b>.',
      'Google asks for permission: choose your account → <b>Advanced</b> → <b>Go to … (unsafe)</b> → <b>Allow</b>. Google shows this warning for every personal script; this one is your own copy and only talks to your EvenSquare files.',
      'Back in the Sheet it fills in within a minute. Done: from now on it keeps itself in sync.',
    ];
    openModal(`<div class="modal-h"><h2>Set up your Sheet</h2><button class="btn icon" data-act="close" aria-label="Close">${icon('x')}</button></div>
      <ol style="margin:0;padding-left:20px;line-height:1.7;display:flex;flex-direction:column;gap:6px">${steps.map(x => `<li>${x}</li>`).join('')}</ol>
      <p class="small muted" style="margin:12px 0 0"><b>Updating a Sheet you already have?</b> Same steps: paste the new script over the old one, Save, then run <b>setup</b> again (or in the Sheet: <b>EvenSquare → Set up again</b>). Nothing is lost: the tabs are rebuilt from your Drive files.</p>
      <p class="small muted" style="margin:8px 0 0">In the Sheet: row 1 picks a Year / Month, the gold row adds a purchase (What + Amount), tick <b>Private</b> to move it to your Private tab, delete a row to delete it. Settle up on the Summary tab.</p>`);
  }
  async function sheetCreate(btn) {
    const sh = sharedSpace();
    if (!sh || typeof XLSX === 'undefined') return toast('Still loading, try again in a moment');
    const who = mem(sh, meId(sh)).name;
    if (!confirm(`Create the Sheet for ${who}? (Not you? Pick "This is me" under People first.)`)) return;
    btn.disabled = true; btn.textContent = 'Creating…';
    try {
      if (!K.sync.hasToken()) await K.sync.connect(true);
      personal(true); // the Sheet needs my private file too
      await syncNow(false);
      if (!personal().driveFileId || !sharedSpace()?.driveFileId) await syncNow(false); // a sync already running may have started before My spending existed
      let id = await K.sync.findSheet(); // already made on another device → reuse it
      if (!id) {
        const sh = sharedSpace(), p = personal(), me = meId(sh); // fresh copies: the sync above replaced them
        if (!sh) throw new Error('No shared space');
        if (!sh.driveFileId || !p || !p.driveFileId) throw new Error('Sync with Google Drive first (Settings → Sync now)');
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Date', 'Year', 'Month', 'What', 'Amount', 'My share', 'Currency', 'Category', 'Paid by', 'Private', 'Note', 'ID']]), 'Purchases');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Not set up yet: in this Sheet open Extensions → Apps Script (steps in EvenSquare → Settings → Google Sheet).']]), 'Summary');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['sharedFileId', sh.driveFileId], ['privateFileId', p.driveFileId], ['me', me], ['meName', mem(sh, me).name], ['version', '1']]), '_config');
        const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
        id = await K.sync.createSheet(`EvenSquare – ${mem(sh, me).name}'s purchases`, bytes);
      }
      LOC.sheetId = id; persistLoc(); render(); sheetSteps();
    } catch (e) { console.warn(e); toast(e.message || 'Could not create the Sheet'); btn.disabled = false; btn.textContent = 'Create my Google Sheet'; }
  }

  // ---------- charts ----------
  function drawCharts(s) {
    if (!window.Chart) return;
    const ink2 = cssVar('--ink-2'), grid = cssVar('--grid'), surface = cssVar('--surface');
    Chart.defaults.font.family = "Geist, Inter, system-ui, sans-serif"; Chart.defaults.color = ink2;
    const ms = members(s), all = txs(s), multi = ms.length > 1;
    const months = Array.from({ length: 12 }, (_, i) => shiftMonth(viewMonth, i - 11));
    const tip = { backgroundColor: cssVar('--ink'), titleColor: cssVar('--bg'), bodyColor: cssVar('--bg'), padding: 10, cornerRadius: 8, displayColors: true, boxPadding: 4, callbacks: { label: c => ` ${c.dataset.label}: ${fmt(c.parsed.y)}` } };
    const scales = { x: { grid: { display: false }, border: { display: false } }, y: { grid: { color: grid }, border: { display: false }, ticks: { callback: v => fmt0(v), maxTicksLimit: 5 } } };
    const mc = $('#chMine');
    if (mc && UI.mineSeries) {
      const S = UI.mineSeries, ds = [{ label: 'Personal', data: S.p, backgroundColor: cssVar('--s1'), borderColor: surface, borderWidth: { top: 2 }, borderRadius: 4, borderSkipped: 'bottom', maxBarThickness: 28 }];
      if (S.s) ds.push({ label: 'My share of shared', data: S.s, backgroundColor: cssVar('--s3'), borderColor: surface, borderWidth: { top: 2 }, borderRadius: 4, borderSkipped: 'bottom', maxBarThickness: 28 });
      charts.push(new Chart(mc, { type: 'bar', data: { labels: S.months.map(m => monthLabel(m, true)), datasets: ds }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { ...tip, mode: 'index', intersect: false, callbacks: { ...tip.callbacks, footer: items => 'Total: ' + fmt(sum(items, i => i.parsed.y)) } } }, scales: { x: { ...scales.x, stacked: true }, y: { ...scales.y, stacked: true } }, onClick: (e, el) => { if (el[0]) { viewMonth = S.months[el[0].index]; render(); } } } }));
    }
    const tr = $('#chTrend');
    if (tr) {
      const ds = multi ? ms.map(m => ({ label: m.name, data: months.map(mk => sum(all.filter(t => t.kind === 'expense' && t.paidBy === m.id && t.date.startsWith(mk)), 'amount')), backgroundColor: cssVar(m.color), borderColor: surface, borderWidth: { top: 2 }, borderRadius: 4, borderSkipped: 'bottom', maxBarThickness: 28 }))
        : [{ label: 'Spent', data: months.map(mk => sum(all.filter(t => t.kind === 'expense' && t.date.startsWith(mk)), 'amount')), backgroundColor: cssVar('--bar'), borderRadius: 4, maxBarThickness: 28 }];
      charts.push(new Chart(tr, { type: 'bar', data: { labels: months.map(m => monthLabel(m, true)), datasets: ds }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { ...tip, mode: 'index', intersect: false, callbacks: { ...tip.callbacks, footer: items => multi ? 'Total: ' + fmt(sum(items, i => i.parsed.y)) : '' } } }, scales: { x: { ...scales.x, stacked: true }, y: { ...scales.y, stacked: true } }, onClick: (e, el) => { if (el[0]) { viewMonth = months[el[0].index]; render(); } } } }));
    }
    const bl = $('#chBal');
    if (bl && multi) {
      const ds = ms.map(m => ({ label: m.name, data: months.map(mk => r2(balances(s, all.filter(t => t.date.slice(0, 7) <= mk))[m.id] || 0)), borderColor: cssVar(m.color), backgroundColor: cssVar(m.color), borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, cubicInterpolationMode: 'monotone' }));
      charts.push(new Chart(bl, { type: 'line', data: { labels: months.map(m => monthLabel(m, true)), datasets: ds }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: tip }, scales } }));
    }
  }

  // ---------- analytics ----------
  // One screen, many angles: Shared / Mine / Both, a time range, categories over time, compare periods,
  // year heatmap + weekdays, top shops + who paid. Tapping a bar, row or day opens the expenses behind it.
  const AN = { src: 'shared', range: '12m', from: '', to: '', group: '', sel: [], chart: 'stack', cmp: 'mom', cmpA: '', cmpB: '', same: true, year: '', hmLeft: null, shops: 'total', shopsAll: false, catsAll: false, cmpAll: false, yrOpen: '', yrView: 'm', yrAnim: '', dd: null, _: null };
  const AN_COL = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#6250d6', '#e34948', '#0e9bb0', '#9a7b4f', '#7d9b2c', '#b85cc9', '#5e7890', '#d4813a', '#3f9e8f', '#c9577a', '#8f8f3a'];
  const dayMs = 864e5;
  const dDiff = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / dayMs); // b - a in days
  const mLast = mk => { const [y, m] = mk.split('-').map(Number); return `${mk}-${pad(new Date(y, m, 0).getDate())}`; };
  const monday = d => addDays(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const shortD = (d, yr) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, yr ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
  const longD = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const pct = (a, b) => b ? (a - b) / Math.abs(b) * 100 : null;
  // category picker: nothing picked = all categories; picked ones = only those
  const anOff = () => { const s = new Set(AN.sel); return { has: c => s.size > 0 && !s.has(c) }; };
  const pctS = p => Math.abs(p) >= 1000 ? '>999%' : Math.abs(p).toFixed(0) + '%';
  const liveCat = (sp, id) => sp && sp.categories[id] && !sp.categories[id].deleted ? sp.categories[id] : null;
  const anCat = id => liveCat(sharedSpace(), id) || liveCat(DB.spaces.personal, id) || { name: 'Other', icon: '📦' };
  // a period as words: "Dec 2026", "2026", "1 – 3 Dec 2026"
  function perLabel(a, b) {
    if (a.slice(5) === '01-01' && b.slice(5) === '12-31' && a.slice(0, 4) === b.slice(0, 4)) return a.slice(0, 4);
    if (a.slice(8) === '01' && b === mLast(a.slice(0, 7))) return monthLabel(a.slice(0, 7));
    const cy = a.slice(0, 4) === today().slice(0, 4) && b.slice(0, 4) === a.slice(0, 4);
    if (a === b) return shortD(a, !cy);
    if (a.slice(0, 7) === b.slice(0, 7)) return `${+a.slice(8)}–${+b.slice(8)} ${monthLabel(a.slice(0, 7), true)}${cy ? '' : ' ' + a.slice(0, 4)}`;
    return a.slice(0, 4) === b.slice(0, 4) ? `${shortD(a)} – ${shortD(b, !cy)}` : `${shortD(a, true)} – ${shortD(b, true)}`;
  }
  // every expense the chosen source covers, as flat rows (amount = what counts for this view)
  function anItems() {
    const sh = sharedSpace(), p = DB.spaces.personal, out = [];
    const known = id => liveCat(sh, id) || liveCat(p, id) ? id : 'other';
    const add = (t, amount, src, s) => out.push({ id: t.id, date: t.date, amount, full: t.amount, cat: known(t.category), merchant: String(t.merchant || t.desc || '').trim(), paidBy: t.paidBy, src, sp: s.id });
    if (AN.src !== 'mine' && sh) txs(sh).forEach(t => { if (t.kind === 'expense') add(t, t.amount, 's', sh); });
    if (AN.src !== 'shared' && p) txs(p).forEach(t => { if (t.kind === 'expense' && !hidCat(p, t.category)) add(t, t.amount, 'p', p); });
    if (AN.src === 'mine') Object.values(DB.spaces).filter(x => !x.personal).forEach(s => { const me = meId(s); txs(s).forEach(t => { if (t.kind !== 'expense') return; const v = shares(s, t)[me] || 0; if (Math.abs(v) > 0.004) add(t, r2(v), 'm', s); }); });
    return out;
  }
  function anRange(items) {
    const r = anRange0(items);
    if (['3m', 'y', '12m'].includes(AN.range) && items.length) { const minD = items.reduce((m, x) => x.date < m ? x.date : m, r[1]); if (minD > r[0] && minD <= r[1]) r[0] = AN.group === 'week' || dDiff(minD, r[1]) < 60 ? minD : minD.slice(0, 7) + '-01'; }
    return r;
  }
  function anRange0(items) {
    const t = today(), mk = thisMonth(), y = t.slice(0, 4);
    const maxD = items.reduce((m, x) => x.date > m ? x.date : m, t), minD = items.reduce((m, x) => x.date < m ? x.date : m, t);
    switch (AN.range) {
      case 'm': return [mk + '-01', maxD.slice(0, 7) === mk ? maxD : t];
      case '3m': return [shiftMonth(mk, -2) + '-01', t];
      case 'y': return [y + '-01-01', t];
      case 'ly': return [(+y - 1) + '-01-01', (+y - 1) + '-12-31'];
      case 'all': return [minD, maxD];
      case 'custom': { const a = AN.from || shiftMonth(mk, -2) + '-01', b = AN.to || t; return a <= b ? [a, b] : [b, a]; }
      default: return [shiftMonth(mk, -11) + '-01', t]; // 12m
    }
  }
  const anGroups = days => [['day', 'Day', days <= 120], ['week', 'Week', days > 10 && days <= 800], ['month', 'Month', days > 40], ['year', 'Year', days > 400]].filter(g => g[2]);
  function anGroup(days) { const ok = anGroups(days).map(g => g[0]); if (AN.group && ok.includes(AN.group)) return AN.group; return days <= 45 ? 'day' : days <= 190 ? 'week' : days <= 1460 ? 'month' : 'year'; }
  function anBuckets(from, to, g) {
    const out = [], multiYear = from.slice(0, 4) !== to.slice(0, 4);
    if (g === 'year') for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) out.push({ key: '' + y, from: `${y}-01-01`, to: `${y}-12-31`, label: '' + y });
    else if (g === 'month') { for (let mk = from.slice(0, 7), i = 0; mk <= to.slice(0, 7); mk = shiftMonth(mk, 1), i++) out.push({ key: mk, from: mk + '-01', to: mLast(mk), label: monthLabel(mk, true) + (multiYear && (i === 0 || mk.endsWith('-01')) ? ' ’' + mk.slice(2, 4) : '') }); }
    else if (g === 'week') { for (let w = monday(from); w <= to; w = addDays(w, 7)) out.push({ key: w, from: w, to: addDays(w, 6), label: shortD(w) }); }
    else { for (let d = from; d <= to; d = addDays(d, 1)) out.push({ key: d, from: d, to: d, label: shortD(d) }); }
    out.forEach(b => { if (b.from < from) b.from = from; if (b.to > to) b.to = to; });
    return out;
  }
  const bKey = (d, g) => g === 'year' ? d.slice(0, 4) : g === 'month' ? d.slice(0, 7) : g === 'week' ? monday(d) : d;
  const byCatSum = list => { const m = {}; list.forEach(x => m[x.cat] = (m[x.cat] || 0) + x.amount); return m; };
  // compare presets → [A from, A to, B from, B to]
  function anCmpRange(items) {
    const t = today(), mk = thisMonth(), y = +t.slice(0, 4), dom = +t.slice(8), same = AN.same;
    const cut = m => `${m}-${pad(Math.min(dom, +mLast(m).slice(8)))}`;
    if (AN.cmp === 'yoy') { const pm = (y - 1) + mk.slice(4); return [mk + '-01', same ? t : mLast(mk), pm + '-01', same ? cut(pm) : mLast(pm)]; }
    if (AN.cmp === 'ytd') return [y + '-01-01', same ? t : y + '-12-31', (y - 1) + '-01-01', same ? cut((y - 1) + t.slice(4, 7)) : (y - 1) + '-12-31'];
    if (AN.cmp === 'q') return [shiftMonth(mk, -2) + '-01', t, shiftMonth(mk, -5) + '-01', mLast(shiftMonth(mk, -3))];
    if (AN.cmp === '12') return [shiftMonth(mk, -11) + '-01', t, shiftMonth(mk, -23) + '-01', mLast(shiftMonth(mk, -12))];
    if (AN.cmp === 'custom') {
      const per = v => v.length === 4 ? [v + '-01-01', v + '-12-31'] : [v + '-01', mLast(v)];
      const opts = anPeriods(items); const a = opts.includes(AN.cmpA) ? AN.cmpA : mk, b = opts.includes(AN.cmpB) ? AN.cmpB : shiftMonth(mk, -1);
      return [...per(a), ...per(b)];
    }
    const pm = shiftMonth(mk, -1); return [mk + '-01', same ? t : mLast(mk), pm + '-01', same ? cut(pm) : mLast(pm)]; // mom
  }
  const anPeriods = items => { const ms = [...new Set([thisMonth(), shiftMonth(thisMonth(), -1), ...items.map(x => x.date.slice(0, 7))])].sort().reverse(); return [...new Set(ms.map(m => m.slice(0, 4)))].flatMap(y => [y, ...ms.filter(m => m.startsWith(y))]); };
  const inR = (list, a, b) => list.filter(x => x.date >= a && x.date <= b);

  // Year by year: every year (whatever range is picked), who paid, tap → months / categories
  function anYears(s, all, off, colOf, multi) {
    const list = all.filter(x => !off.has(x.cat));
    if (!list.length) return '';
    const t = today(), cy = t.slice(0, 4), firstD = all.reduce((m, x) => x.date < m ? x.date : m, t);
    const years = [...new Set(list.map(x => x.date.slice(0, 4)))].sort().reverse();
    const byY = {}; list.forEach(x => (byY[x.date.slice(0, 4)] = byY[x.date.slice(0, 4)] || []).push(x));
    const showWho = multi && AN.src !== 'mine', ms = members(s).slice();
    list.forEach(x => { if (x.src === 's' && x.paidBy && !ms.some(m => m.id === x.paidBy)) ms.push(mem(s, x.paidBy)); }); // removed people who paid
    const shareOf = (x, id) => { const tx = s.tx[x.id]; return tx ? shares(s, tx)[id] || 0 : 0; };
    const who = xs => { const sh = xs.filter(x => x.src === 's'); return ms.map(m => ({ m, paid: sum(sh.filter(x => x.paidBy === m.id), 'amount'), share: sum(sh, x => shareOf(x, m.id)) })); };
    const tots = {}; years.forEach(y => tots[y] = sum(byY[y], 'amount'));
    const maxY = Math.max(1, ...Object.values(tots));
    const anim = AN.yrAnim; AN.yrAnim = '';
    const block = y => {
      const xs = byY[y], tot = tots[y], open = AN.yrOpen === y, partial = y === cy;
      // vs the year before: same days so far for this year, whole year otherwise; only when that year has data from January
      let d = null;
      if (y <= cy && firstD <= `${+y - 1}-01-31`) {
        const prevTo = partial ? `${+y - 1}-${t.slice(5) === '02-29' ? '02-28' : t.slice(5)}` : `${+y - 1}-12-31`;
        const prev = sum(inR(list, `${+y - 1}-01-01`, prevTo), 'amount');
        d = prev ? pct(partial ? sum(inR(xs, y + '-01-01', t), 'amount') : tot, prev) : null;
      }
      const lastM = xs.reduce((m, x) => x.date.slice(0, 7) > m ? x.date.slice(0, 7) : m, ''), m0 = firstD.slice(0, 4) === y ? firstD.slice(0, 7) : y + '-01', m1 = partial ? (lastM > thisMonth() ? lastM : thisMonth()) : y + '-12';
      const nM = Math.max(1, (+m1.slice(5) - +m0.slice(5)) + 1);
      const sub = [d != null && Math.abs(d) >= 0.5 ? `<span class="${d > 0 ? 'bad' : 'good'}">${d > 0 ? '▲' : '▼'} ${pctS(d)}</span>` : '', fmt0(tot / nM) + '/mo'].filter(Boolean).join(' · ');
      const whoRows = showWho ? `<div class="yr-who">${who(xs).map(r => `<button class="an-wrow" data-act="anDd" data-k="who" data-v="${esc(r.m.id)}" data-a="${y}-01-01" data-b="${y}-12-31">${avatar(r.m, 1)}<span class="an-n">${esc(r.m.name)}</span>
          <span class="an-bars"><span class="fill" style="width:${(r.paid / maxY * 100).toFixed(1)}%;background:${mColor(r.m)}"></span><span class="fill b" style="width:${(r.share / maxY * 100).toFixed(1)}%"></span></span>
          <span class="an-v num">${fmt0(r.paid)}<small>share ${fmt0(r.share)}</small></span></button>`).join('')}</div>` : '';
      let body = '';
      if (open) {
        let rows;
        if (AN.yrView === 'c') {
          const ct = byCatSum(xs), ids = Object.keys(ct).sort((a, b) => ct[b] - ct[a]), mx = ct[ids[0]] || 1;
          rows = ids.map((c, i) => `<button class="an-row" data-act="anDd" data-k="cat" data-v="${esc(c)}" data-a="${y}-01-01" data-b="${y}-12-31"><span class="an-n">${anCat(c).icon} ${esc(anCat(c).name)}</span>
            <span class="track"><span class="fill" style="width:${(ct[c] / mx * 100).toFixed(1)}%;background:${colOf[c] || AN_COL[i % AN_COL.length]}"></span></span>
            <span class="an-v num">${fmt0(ct[c])}<small>${Math.round(ct[c] / (tot || 1) * 100)}% · ${fmt0(ct[c] / nM)}/mo</small></span></button>`).join('');
        } else {
          const mks = []; for (let mk = m0; mk <= m1; mk = shiftMonth(mk, 1)) mks.push(mk);
          const mt = {}; mks.forEach(mk => mt[mk] = xs.filter(x => x.date.startsWith(mk)));
          const mx = Math.max(1, ...mks.map(mk => sum(mt[mk], 'amount')));
          rows = mks.map(mk => { const v = sum(mt[mk], 'amount'); const w = showWho ? who(mt[mk]).filter(r => r.paid > 0.004).map(r => `<span class="nw">${esc(r.m.name)} ${Math.round(r.paid).toLocaleString()}</span>`).join(' · ') : '';
            return `<button class="an-row" data-act="anDd" data-k="per" data-a="${mk}-01" data-b="${mLast(mk)}"><span class="an-n">${monthLabel(mk, true)}</span>
            <span class="track">${v ? `<span class="fill" style="width:${(v / mx * 100).toFixed(1)}%"></span>` : ''}</span>
            <span class="an-v num">${v ? fmt0(v) : '<span class="muted">—</span>'}${w ? `<small>${w}</small>` : ''}</span></button>`; }).join('');
        }
        body = `<div class="yr-body${anim === y ? ' anim' : ''}"><div class="seg sm" role="group" aria-label="Show ${y} by">${[['m', 'Months'], ['c', 'Categories']].map(([v, l]) => `<button data-act="anYrView" data-v="${v}" class="${AN.yrView === v ? 'on' : ''}">${l}</button>`).join('')}</div>
          <div class="an-rows">${rows}</div></div>`;
      }
      return `<div class="yr${open ? ' open' : ''}${anim === y ? ' anim' : ''}"><button class="yr-h" data-act="anYr" data-y="${y}" aria-expanded="${open}"><span class="yr-chev">${icon('right')}</span><span class="yr-y">${y}${partial ? '<small>so far</small>' : ''}</span>
          <span class="track"><span class="fill" style="width:${(tot / maxY * 100).toFixed(1)}%"></span></span>
          <span class="an-v num">${fmt0(tot)}<small>${sub}</small></span></button>${whoRows}${body}</div>`;
    };
    return `<div class="card an-sec an-years"><div class="card-h"><h3>Year by year</h3>${showWho ? `<span class="muted small">${AN.src === 'both' ? 'people: shared only · ' : ''}bar = paid · grey = share</span>` : ''}</div>${years.map(block).join('')}</div>`;
  }

  function vAnalytics(s) {
    const all = anItems(), multi = members(s).length > 1;
    const [from, to] = anRange(all), days = dDiff(from, to) + 1;
    const g = anGroup(days), off = anOff();
    const inRange = inR(all, from, to);
    const totals = byCatSum(inRange), catIds = Object.keys(totals).sort((a, b) => totals[b] - totals[a]);
    const picked = AN.sel.length > 0, selN = catIds.filter(c => AN.sel.includes(c)).length;
    const colOf = {}; catIds.forEach((c, i) => colOf[c] = AN_COL[i % AN_COL.length]);
    const vis = inRange.filter(x => !off.has(x.cat));
    const total = sum(vis, 'amount');
    const pFrom = addDays(from, -days), pTo = addDays(from, -1), prevList = inR(all, pFrom, pTo).filter(x => !off.has(x.cat)), prev = sum(prevList, 'amount');
    const d = pct(total, prev), perMonth = days >= 58;
    const nMonths = (+to.slice(0, 4) - +from.slice(0, 4)) * 12 + (+to.slice(5, 7) - +from.slice(5, 7)) + 1;
    const avg = perMonth ? total / nMonths : total / days;
    const visTot = byCatSum(vis), visIds = catIds.filter(c => !off.has(c));
    AN._ = { all, from, to, g, buckets: anBuckets(from, to, g), visIds, colOf, vis, s };
    const srcSeg = `<div class="seg an-src" role="group" aria-label="Whose money">${[['shared', multi ? 'Shared' : 'Space'], ['mine', 'Mine'], ['both', 'Both']].map(([v, l]) => `<button data-act="anSrc" data-v="${v}" class="${AN.src === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const R = [['m', 'This month'], ['3m', '3 months'], ['y', 'This year'], ['12m', '12 months'], ['ly', 'Last year'], ['all', 'All time'], ['custom', 'Custom']];
    const srcNote = { shared: 'Whole shared space', mine: 'My private items + my share of shared', both: 'Shared space + my private items' }[AN.src];

    // insights: a few plain sentences worth reading
    const ins = [];
    if (d != null && Math.abs(d) >= 1) ins.push([d > 0 ? 'up' : 'down', `Spending is <b>${d > 0 ? 'up' : 'down'} ${Math.abs(d).toFixed(0)}%</b> on the ${days} days before (${fmt0(prev)}).`]);
    const pCat = byCatSum(prevList), movers = visIds.concat(Object.keys(pCat).filter(c => !visIds.includes(c) && !off.has(c))).map(c => [c, (visTot[c] || 0) - (pCat[c] || 0)]).filter(x => Math.abs(x[1]) >= 1).sort((a, b) => b[1] - a[1]);
    if (prev && movers.length && movers[0][1] > 0) ins.push(['up', `<b>${esc(anCat(movers[0][0]).name)}</b> grew most: +${fmt0(movers[0][1])}.`]);
    if (prev && movers.length && movers[movers.length - 1][1] < 0) { const m = movers[movers.length - 1]; ins.push(['down', `<b>${esc(anCat(m[0]).name)}</b> fell most: −${fmt0(-m[1])}.`]); }
    const shopMap = {}; vis.forEach(x => { const k = x.merchant.toLowerCase(); if (!k) return; const o = shopMap[k] = shopMap[k] || { name: x.merchant, total: 0, n: 0, last: '' }; o.total += x.amount; o.n++; if (x.date >= o.last) { o.last = x.date; o.name = x.merchant; } });
    const shops = Object.entries(shopMap).map(([k, o]) => ({ k, ...o, avg: o.total / o.n }));
    const freq = shops.slice().sort((a, b) => b.n - a.n)[0];
    if (freq && freq.n > 1) ins.push(['shop', `Most visited: <b>${esc(freq.name)}</b>, ${freq.n} times, ${fmt0(freq.total)} in all.`]);
    const dayTot = {}; vis.forEach(x => dayTot[x.date] = (dayTot[x.date] || 0) + x.amount);
    const big = Object.entries(dayTot).sort((a, b) => b[1] - a[1])[0];
    if (big) ins.push(['day', `Biggest day: <b>${longD(big[0])}</b>, ${fmt0(big[1])}.`]);

    const kpis = `<div class="grid g-4 an-kpis">
        <div class="card kpi"><div class="label">Spent</div><div class="value">${fmt0(total)}</div><div class="delta ${d == null ? 'muted' : d > 0 ? 'bad' : 'good'}">${d == null ? 'No data before' : (d > 0 ? '▲ ' : '▼ ') + pctS(d) + ' vs before'}</div></div>
        <div class="card kpi"><div class="label">${perMonth ? 'Per month' : 'Per day'}</div><div class="value">${fmt0(avg)}</div><div class="delta muted">average</div></div>
        <div class="card kpi"><div class="label">Expenses</div><div class="value">${vis.length.toLocaleString()}</div><div class="delta muted">${vis.length ? 'avg ' + fmt(total / vis.length) : '—'}</div></div>
        <div class="card kpi"><div class="label">Top category</div><div class="value an-topcat">${visIds[0] ? anCat(visIds[0]).icon + ' ' + esc(anCat(visIds[0]).name) : '—'}</div><div class="delta muted">${visIds[0] ? fmt0(visTot[visIds[0]]) + ' · ' + Math.round(visTot[visIds[0]] / (total || 1) * 100) + '%' : ''}</div></div>
      </div>`;

    // categories over time
    const groups = anGroups(days);
    const chips = catIds.map(c => `<button class="an-chip ${picked ? (AN.sel.includes(c) ? 'on' : 'dim') : ''}" data-act="anCat" data-c="${esc(c)}" aria-pressed="${AN.sel.includes(c)}"><i style="background:${colOf[c]}"></i>${anCat(c).icon} ${esc(anCat(c).name)}</button>`).join('');
    const catList = visIds.slice(0, AN.catsAll ? 99 : 8), maxC = visTot[visIds[0]] || 1, months = Math.max(1, nMonths);
    const catRows = catList.map(c => `<button class="an-row" data-act="anDd" data-k="cat" data-v="${esc(c)}"><span class="an-n">${anCat(c).icon} ${esc(anCat(c).name)}</span>
        <span class="track"><span class="fill" style="width:${(visTot[c] / maxC * 100).toFixed(1)}%;background:${colOf[c]}"></span></span>
        <span class="an-v num">${fmt0(visTot[c])}<small>${Math.round(visTot[c] / (total || 1) * 100)}%${perMonth ? ' · ' + fmt0(visTot[c] / months) + '/mo' : ''}</small></span></button>`).join('');
    const secCats = `<div class="card an-sec"><div class="card-h"><h3>Categories over time</h3><div class="row an-tools">
          <div class="seg sm" role="group" aria-label="Chart type">${[['stack', 'Stacked'], ['line', 'Lines'], ['share', '100%']].map(([v, l]) => `<button data-act="anChart" data-v="${v}" class="${AN.chart === v ? 'on' : ''}">${l}</button>`).join('')}</div>
          ${groups.length > 1 ? `<div class="seg sm" role="group" aria-label="Group by">${groups.map(([v, l]) => `<button data-act="anGroup" data-v="${v}" class="${g === v ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}</div></div>
        <div class="chart-box an-chart"><canvas id="chAnCat" aria-label="Spending per category over time"></canvas></div>
        <div class="an-chips">${chips}${picked ? `<button class="an-chip reset" data-act="anCatAll">Show all</button>` : catIds.length > 1 ? `<span class="muted small an-hint">Tap categories to show only those. Tap a bar for its expenses.</span>` : ''}</div>
        <div class="an-rows">${catRows}</div>
        ${visIds.length > 8 ? `<button class="lnk an-more" data-act="anCatsAll">${AN.catsAll ? 'Show fewer' : `Show all ${visIds.length} categories`}</button>` : ''}</div>`;

    // compare
    const [aF, aT, bF, bT] = anCmpRange(all);
    const A = inR(all, aF, aT).filter(x => !off.has(x.cat)), B = inR(all, bF, bT).filter(x => !off.has(x.cat));
    const sA = sum(A, 'amount'), sB = sum(B, 'amount'), cA = byCatSum(A), cB = byCatSum(B);
    const cmpCats = [...new Set([...Object.keys(cA), ...Object.keys(cB)])].map(c => ({ c, a: cA[c] || 0, b: cB[c] || 0 })).filter(x => Math.abs(x.a) > 0.004 || Math.abs(x.b) > 0.004).sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b));
    const maxAB = Math.max(1, ...cmpCats.map(x => Math.max(x.a, x.b))), dAB = pct(sA, sB);
    const canSame = ['mom', 'yoy', 'ytd'].includes(AN.cmp);
    const periods = AN.cmp === 'custom' ? anPeriods(all) : [];
    const perOpt = (sel, def) => periods.map(p => `<option value="${p}" ${(sel || def) === p ? 'selected' : ''}>${p.length === 4 ? 'Year ' + p : monthLabel(p)}</option>`).join('');
    const secCmp = `<div class="card an-sec"><div class="card-h"><h3>Compare periods</h3></div>
        <div class="an-scroll"><div class="an-pills">${[['mom', 'Month vs last'], ['yoy', 'Month vs a year ago'], ['ytd', 'Year vs last year'], ['q', '3 months vs 3 before'], ['12', '12 months vs 12 before'], ['custom', 'Pick two']].map(([v, l]) => `<button class="chip ${AN.cmp === v ? 'on' : ''}" data-act="anCmp" data-v="${v}">${l}</button>`).join('')}</div></div>
        ${AN.cmp === 'custom' ? `<div class="row an-pick"><select class="input" id="anCmpA" aria-label="Period A">${perOpt(AN.cmpA, thisMonth())}</select><span class="muted">vs</span><select class="input" id="anCmpB" aria-label="Period B">${perOpt(AN.cmpB, shiftMonth(thisMonth(), -1))}</select></div>` : ''}
        ${canSame ? `<label class="an-same"><input type="checkbox" id="anSame" ${AN.same ? 'checked' : ''}> Same days only <span class="muted small">(fair while the current period is still running)</span></label>` : ''}
        <div class="an-ab"><div><span class="an-dot a"></span><span class="muted small">${esc(perLabel(aF, aT))}</span><b class="num">${fmt0(sA)}</b></div>
          <div class="an-delta ${dAB == null ? '' : dAB > 0 ? 'bad' : 'good'}">${dAB == null ? '—' : (dAB > 0 ? '▲ ' : '▼ ') + pctS(dAB)}<small>${sA - sB >= 0 ? '+' : '−'}${fmt0(Math.abs(sA - sB))}</small></div>
          <div><span class="an-dot b"></span><span class="muted small">${esc(perLabel(bF, bT))}</span><b class="num">${fmt0(sB)}</b></div></div>
        <div class="an-cmp">${cmpCats.slice(0, AN.cmpAll ? 99 : 10).map(x => { const df = x.a - x.b, p = pct(x.a, x.b); return `<button class="an-crow" data-act="anDd" data-k="cmp" data-v="${esc(x.c)}">
            <span class="an-n">${anCat(x.c).icon} ${esc(anCat(x.c).name)}</span>
            <span class="an-bars"><span class="fill a" style="width:${(Math.max(0, x.a) / maxAB * 100).toFixed(1)}%"></span><span class="fill b" style="width:${(Math.max(0, x.b) / maxAB * 100).toFixed(1)}%"></span></span>
            <span class="an-v num">${fmt0(x.a)}<small>${fmt0(x.b)}</small></span>
            <span class="an-chg ${Math.abs(df) < 0.5 ? '' : df > 0 ? 'bad' : 'good'}">${Math.abs(df) < 0.5 ? '=' : (df > 0 ? '▲' : '▼') + (p == null ? ' new' : ' ' + pctS(p))}</span></button>`; }).join('') || '<p class="muted small">Nothing in these periods.</p>'}</div>
        ${cmpCats.length > 10 ? `<button class="lnk an-more" data-act="anCmpAll">${AN.cmpAll ? 'Show fewer' : `Show all ${cmpCats.length}`}</button>` : ''}</div>`;

    // year heatmap + weekdays
    const years = [...new Set([today().slice(0, 4), ...all.map(x => x.date.slice(0, 4))])].sort().reverse();
    const yr = years.includes(AN.year) ? AN.year : to.slice(0, 4);
    const yDay = {}; all.forEach(x => { if (!off.has(x.cat) && x.date.startsWith(yr)) yDay[x.date] = (yDay[x.date] || 0) + x.amount; });
    const pos = Object.values(yDay).filter(v => v > 0).sort((a, b) => a - b), q = f => pos[Math.min(pos.length - 1, Math.floor(pos.length * f))];
    const cuts = pos.length ? [q(.25), q(.5), q(.75), q(.92)] : [];
    const lvl = v => !(v > 0) ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4;
    const start = monday(yr + '-01-01'), end = yr + '-12-31';
    let cells = '', mlab = '', col = 0;
    for (let w = start; w <= end; w = addDays(w, 7), col++) {
      for (let i = 0; i < 7; i++) {
        const dd = addDays(w, i);
        if (!dd.startsWith(yr)) { cells += '<span class="hm-c x"></span>'; continue; }
        if (dd.slice(8) === '01') mlab += `<span style="grid-column:${col + 1}">${monthLabel(dd.slice(0, 7), true)}</span>`;
        const v = yDay[dd] || 0;
        cells += `<button class="hm-c l${lvl(v)}${dd === today() ? ' now' : ''}" data-act="anDay" data-d="${dd}" data-tip="${esc(longD(dd))}: ${v ? esc(fmt(v)) : 'nothing'}" aria-label="${esc(longD(dd))}: ${v ? esc(fmt(v)) : 'nothing'}"></button>`;
      }
    }
    const yTot = sum(Object.values(yDay)), activeDays = pos.length;
    const wd = [0, 0, 0, 0, 0, 0, 0], wn = [0, 0, 0, 0, 0, 0, 0];
    { const w0 = (new Date(from + 'T12:00:00Z').getUTCDay() + 6) % 7; for (let i = 0; i < 7; i++) wn[(w0 + i) % 7] = Math.floor(days / 7) + (i < days % 7 ? 1 : 0); }
    vis.forEach(x => { wd[(new Date(x.date + 'T12:00:00Z').getUTCDay() + 6) % 7] += x.amount; });
    const wAvg = wd.map((v, i) => wn[i] ? v / wn[i] : 0), wMax = Math.max(1, ...wAvg), wTop = wAvg.indexOf(Math.max(...wAvg));
    const wNames = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i, 12)).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }));
    const secHeat = `<div class="card an-sec"><div class="card-h"><h3>Every day of ${yr}</h3>${years.length > 1 ? `<select class="input an-sel" id="anYear" aria-label="Year">${years.map(y => `<option ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}</select>` : ''}</div>
        <div class="muted small" style="margin:-8px 0 12px">${fmt0(yTot)} on ${activeDays} day${activeDays === 1 ? '' : 's'}${activeDays ? ' · ' + fmt0(yTot / activeDays) + ' per spending day' : ''}</div>
        <div class="hm-wrap" id="hmWrap"><div class="hm-in"><div class="hm-m" style="grid-template-columns:repeat(${col},var(--hm))">${mlab}</div>
          <div class="hm-g"><div class="hm-d">${wNames.map((n, i) => `<span>${i % 2 ? '' : esc(n)}</span>`).join('')}</div><div class="hm" style="grid-template-columns:repeat(${col},var(--hm))">${cells}</div></div></div></div>
        <div class="hm-key muted small"><span>Less</span>${[0, 1, 2, 3, 4].map(i => `<span class="hm-c l${i}"></span>`).join('')}<span>More</span><span class="hm-tip">Tap a day for its expenses</span></div>
        <h3 class="an-sub">Average by weekday <span class="muted small">· ${esc(s.currency)} · ${esc(perLabel(from, to))}</span></h3>
        <div class="an-wd">${wAvg.map((v, i) => `<div class="an-wdc ${i === wTop && v > 0 ? 'top' : ''}" data-tip="${esc(wNames[i])}: ${esc(fmt(v))} on average"><span class="an-wdb"><span style="height:${(v / wMax * 100).toFixed(1)}%"></span></span><b class="num">${Math.round(v).toLocaleString()}</b><span>${esc(wNames[i])}</span></div>`).join('')}</div></div>`;

    // top shops + who paid
    const sk = { total: (a, b) => b.total - a.total, n: (a, b) => b.n - a.n || b.total - a.total, avg: (a, b) => b.avg - a.avg }[AN.shops] || ((a, b) => b.total - a.total);
    const shopList = shops.sort(sk), shown = shopList.slice(0, AN.shopsAll ? 200 : 10);
    const metric = o => AN.shops === 'n' ? o.n : AN.shops === 'avg' ? o.avg : o.total, maxS = Math.max(1, ...shown.map(metric));
    const secShops = `<div class="card an-sec"><div class="card-h"><h3>Top shops</h3><div class="seg sm" role="group" aria-label="Sort shops">${[['total', 'Total'], ['n', 'Visits'], ['avg', 'Average']].map(([v, l]) => `<button data-act="anShops" data-v="${v}" class="${AN.shops === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="an-shops">${shown.map((o, i) => `<button class="an-shop" data-act="anDd" data-k="shop" data-v="${esc(o.k)}"><span class="an-rk num">${i + 1}</span><span class="an-sb"><span class="an-n">${esc(o.name)}</span><span class="track"><span class="fill" style="width:${(metric(o) / maxS * 100).toFixed(1)}%"></span></span></span>
            <span class="an-v num">${AN.shops === 'n' ? o.n + '×' : fmt0(AN.shops === 'avg' ? o.avg : o.total)}<small>${AN.shops === 'n' ? fmt0(o.total) : o.n + '× · avg ' + fmt0(o.avg)}</small></span></button>`).join('') || '<p class="muted small">No shop names in this range.</p>'}</div>
        ${shopList.length > 10 ? `<button class="lnk an-more" data-act="anShopsAll">${AN.shopsAll ? 'Show fewer' : `Show all ${shopList.length} shops`}</button>` : ''}</div>`;
    const secYears = all.length ? anYears(s, all, off, colOf, multi) : '';
    let secWho = '';
    if (multi && AN.src !== 'mine') {
      const shared = vis.filter(x => x.src === 's'), ms = members(s);
      const rows = ms.map(m => { const paid = sum(shared.filter(x => x.paidBy === m.id), 'amount'); const share = sum(shared, x => { const t = s.tx[x.id]; return t ? shares(s, t)[m.id] || 0 : 0; }); return { m, paid, share }; });
      const maxW = Math.max(1, ...rows.map(r => Math.max(r.paid, r.share)));
      secWho = `<div class="card an-sec"><div class="card-h"><h3>Who paid</h3><span class="muted small">shared expenses</span></div>
        <div class="chart-box an-chart sm"><canvas id="chAnWho" aria-label="Who paid, over time"></canvas></div>
        <div class="an-who">${rows.map(r => `<button class="an-wrow" data-act="anDd" data-k="who" data-v="${esc(r.m.id)}">${avatar(r.m, 1)}<span class="an-n">${esc(r.m.name)}</span>
          <span class="an-bars"><span class="fill" style="width:${(r.paid / maxW * 100).toFixed(1)}%;background:${mColor(r.m)}"></span><span class="fill b" style="width:${(r.share / maxW * 100).toFixed(1)}%"></span></span>
          <span class="an-v num">${fmt0(r.paid)}<small>share ${fmt0(r.share)}</small></span></button>`).join('')}</div>
        <p class="muted small" style="margin:8px 0 0">Coloured bar = paid · grey bar = their share.</p></div>`;
    }

    return `<div class="page-head an-head"><div><a class="an-back" href="#/dashboard">${icon('left')}<span>${esc(s.name)}</span></a><h1>Analytics</h1><div class="sub">${esc(perLabel(from, to))} · ${esc(srcNote)}</div></div>${AN.src !== 'shared' ? peekBtn() : ''}</div>
      <div class="an-bar"><div class="an-scroll"><div class="an-pills">${srcSeg}<span class="an-sep"></span>${R.map(([v, l]) => `<button class="chip ${AN.range === v ? 'on' : ''}" data-act="anRange" data-v="${v}">${l}</button>`).join('')}</div></div>
        ${AN.range === 'custom' ? `<div class="row an-pick"><input class="input" type="date" id="anFrom" value="${esc(from)}" aria-label="From"><span class="muted">to</span><input class="input" type="date" id="anTo" value="${esc(to)}" aria-label="To"></div>` : ''}
        ${picked ? `<div class="an-focus">Showing ${selN} of ${catIds.length} categor${catIds.length === 1 ? 'y' : 'ies'}${selN <= 3 ? ': ' + esc(AN.sel.filter(c => catIds.includes(c)).map(c => anCat(c).name).join(', ')) : ''} <button class="lnk" data-act="anCatAll">Show all</button></div>` : ''}</div>
      ${inRange.length ? `${kpis}
      ${secYears}
      ${ins.length ? `<div class="card an-ins">${ins.map(([k, t]) => `<div class="an-i ${k}"><span class="an-ii">${{ up: '↗', down: '↘', shop: '🛍', day: '📅' }[k]}</span><span>${t}</span></div>`).join('')}</div>` : ''}
      ${secCats}
      <div class="grid g-2 an-two">${secCmp}${secShops}</div>
      ${secHeat}
      ${secWho}` : `${secYears}<div class="card">${emptyState('📊', all.length ? 'Nothing in this range. Try a longer one.' : 'No expenses yet. Add or import some to see analytics.', false)}</div>`}`;
  }

  function anDraw() {
    const X = AN._; if (!X || !window.Chart) return;
    const ink2 = cssVar('--ink-2'), grid = cssVar('--grid'), surface = cssVar('--surface');
    Chart.defaults.font.family = "Geist, Inter, system-ui, sans-serif"; Chart.defaults.color = ink2;
    const tip = { backgroundColor: cssVar('--ink'), titleColor: cssVar('--bg'), bodyColor: cssVar('--bg'), footerColor: cssVar('--bg'), padding: 10, cornerRadius: 10, boxPadding: 4, usePointStyle: true };
    const { buckets, g, visIds, colOf, vis } = X, idx = {}; buckets.forEach((b, i) => idx[b.key] = i);
    const grid0 = {}; visIds.forEach(c => grid0[c] = new Array(buckets.length).fill(0));
    vis.forEach(x => { const i = idx[bKey(x.date, g)]; if (i != null && grid0[x.cat]) grid0[x.cat][i] += x.amount; });
    const share = AN.chart === 'share', line = AN.chart === 'line';
    const colTot = buckets.map((_, i) => visIds.reduce((a, c) => a + grid0[c][i], 0));
    const ds = visIds.map(c => ({ label: `${anCat(c).icon} ${anCat(c).name}`, cat: c,
      data: grid0[c].map((v, i) => share ? (colTot[i] ? r2(v / colTot[i] * 100) : 0) : r2(v)),
      backgroundColor: colOf[c], borderColor: line ? colOf[c] : surface, borderWidth: line ? 2 : { top: 1 },
      borderRadius: line ? 0 : 3, borderSkipped: 'bottom', maxBarThickness: 34, pointRadius: line && buckets.length < 25 ? 2.5 : 0, pointHoverRadius: 5, tension: .35, fill: false }));
    const drill = (bi, c) => { const b = buckets[bi]; if (!b) return; anDrill(c ? 'cat' : 'all', c || '', b.from, b.to); };
    const el = $('#chAnCat');
    if (el) charts.push(new Chart(el, { type: line ? 'line' : 'bar', data: { labels: buckets.map(b => b.label), datasets: ds },
      options: { maintainAspectRatio: false, animation: { duration: 500, easing: 'easeOutQuart' }, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip: { ...tip, itemSort: (a, b) => b.parsed.y - a.parsed.y, filter: i => i.parsed.y > 0.004,
          callbacks: { title: it => { const b = buckets[it[0].dataIndex]; return b.from === b.to ? longD(b.from) : perLabel(b.from, b.to); }, label: c => ` ${c.dataset.label}: ${share ? c.parsed.y.toFixed(0) + '%' : fmt(c.parsed.y)}`, footer: it => share ? '' : 'Total: ' + fmt(colTot[it[0].dataIndex]) } } },
        scales: { x: { stacked: !line, grid: { display: false }, border: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 10 } },
          y: { stacked: !line, max: share ? 100 : undefined, grid: { color: grid }, border: { display: false }, ticks: { maxTicksLimit: 5, callback: v => share ? v + '%' : fmt0(v) } } },
        onClick: (e, els, ch) => { const hit = ch.getElementsAtEventForMode(e, 'nearest', { intersect: true }, false)[0]; if (hit) return drill(hit.index, ch.data.datasets[hit.datasetIndex].cat); const any = ch.getElementsAtEventForMode(e, 'index', { intersect: false }, false)[0]; if (any) drill(any.index); },
        onHover: (e, els) => { e.native && (e.native.target.style.cursor = els.length ? 'pointer' : 'default'); } } }));
    const who = $('#chAnWho');
    if (who) {
      const ms = members(X.s), sh = vis.filter(x => x.src === 's');
      const wds = ms.map(m => { const arr = new Array(buckets.length).fill(0); sh.forEach(x => { if (x.paidBy !== m.id) return; const i = idx[bKey(x.date, g)]; if (i != null) arr[i] += x.amount; }); return { label: m.name, mid: m.id, data: arr.map(r2), backgroundColor: cssVar(m.color || '--s1'), borderRadius: 3, maxBarThickness: 18 }; });
      charts.push(new Chart(who, { type: 'bar', data: { labels: buckets.map(b => b.label), datasets: wds },
        options: { maintainAspectRatio: false, animation: { duration: 500, easing: 'easeOutQuart' }, interaction: { mode: 'index', intersect: false },
          plugins: { legend: { display: false }, tooltip: { ...tip, callbacks: { title: it => { const b = buckets[it[0].dataIndex]; return perLabel(b.from, b.to); }, label: c => ` ${c.dataset.label}: ${fmt(c.parsed.y)}` } } },
          scales: { x: { grid: { display: false }, border: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 10 } }, y: { grid: { color: grid }, border: { display: false }, ticks: { maxTicksLimit: 4, callback: v => fmt0(v) } } },
          onClick: (e, els, ch) => { const hit = ch.getElementsAtEventForMode(e, 'nearest', { intersect: true }, false)[0]; if (hit) { const b = buckets[hit.index]; anDrill('who', ch.data.datasets[hit.datasetIndex].mid, b.from, b.to); } } } }));
    }
    const pl = $('.an-bar .an-scroll'), on = pl && pl.querySelector('.chip.on');
    if (on && (on.offsetLeft + on.offsetWidth > pl.scrollLeft + pl.clientWidth - 24 || on.offsetLeft < pl.scrollLeft)) pl.scrollLeft = on.offsetLeft - 60;
    const hw = $('#hmWrap');
    if (hw) {
      const cur = !AN.year || AN.year === today().slice(0, 4);
      hw.scrollLeft = AN.hmLeft != null ? AN.hmLeft : cur ? hw.scrollWidth : 0;
      hw.addEventListener('scroll', () => { AN.hmLeft = hw.scrollLeft; }, { passive: true });
    }
  }

  // the expenses behind a bar / row / day, in a sheet
  function anDrill(kind, v, a, b) {
    const X = AN._; if (!X) return;
    const off = anOff(); let list, title, sub = '', act = null;
    const from = a || X.from, to = b || X.to;
    if (kind === 'cmp') {
      const [aF, aT, bF, bT] = anCmpRange(X.all);
      const seen = new Set(); // periods can overlap (e.g. Year 2026 vs Dec 2026): list each expense once
      list = [...inR(X.all, aF, aT), ...inR(X.all, bF, bT)].filter(x => x.cat === v && !seen.has(x) && seen.add(x));
      title = `${anCat(v).icon} ${anCat(v).name}`; sub = `${perLabel(aF, aT)} and ${perLabel(bF, bT)}`;
    } else if (kind === 'day') {
      list = X.all.filter(x => x.date === v && !off.has(x.cat)); title = longD(v);
    } else {
      list = inR(X.all, from, to).filter(x => !off.has(x.cat));
      if (kind === 'cat') { list = list.filter(x => x.cat === v); title = `${anCat(v).icon} ${anCat(v).name}`; act = { cat: v }; }
      else if (kind === 'shop') { list = list.filter(x => x.merchant.toLowerCase() === v); title = list[0] ? list[0].merchant : v; act = { q: list[0] ? list[0].merchant : v }; }
      else if (kind === 'who') { list = list.filter(x => x.src === 's' && x.paidBy === v); title = `${mem(X.s, v).name} paid`; act = { mem: v }; }
      else if (kind === 'per') { title = perLabel(from, to); if (!AN.sel.length) act = {}; }
      else title = 'All categories';
      sub = kind === 'per' ? (AN.sel.length ? 'Picked categories' : '') : perLabel(from, to);
      if (act) { act.from = from; act.to = to; }
    }
    list.sort(txOrder);
    const tot = sum(list, 'amount'), byDay = {};
    list.slice(0, 400).forEach(x => (byDay[x.date] = byDay[x.date] || []).push(x));
    const oneMonth = act && act.from.slice(8) === '01' && act.from.slice(0, 7) === act.to.slice(0, 7) && (act.to === mLast(act.to.slice(0, 7)) || act.to >= today());
    const canAct = act && AN.src === 'shared' && oneMonth && list.length;
    AN.dd = act;
    openModal(`<div class="modal-h"><div><h2>${esc(title)}</h2><div class="muted small">${esc(sub)}</div></div><button class="btn icon" data-act="close" aria-label="Close">${icon('x')}</button></div>
      <div class="dd-sum"><b class="num">${fmt(tot)}</b><span class="muted">${list.length} expense${list.length === 1 ? '' : 's'}${list.length ? ' · avg ' + fmt(tot / list.length) : ''}</span></div>
      <div class="dd-list">${Object.entries(byDay).map(([d, xs]) => `<div class="tx-day">${dayLabel(d)}</div>${xs.map(x => { const c = anCat(x.cat); return `<div class="dd-row"><span class="ic">${c.icon}</span><span class="dd-b"><span class="t">${esc(x.merchant || c.name)}</span>
          <span class="m">${esc(c.name)}${x.src === 'p' ? ' · 🔒 Mine' : ''}${x.src === 'm' && Math.abs(x.full - x.amount) > 0.004 ? ' · my share of ' + esc(fmt(x.full)) : ''}${x.src === 's' && members(X.s).length > 1 ? ' · ' + esc(mem(X.s, x.paidBy).name) : ''}</span></span><b class="num">${esc(fmt(x.amount))}</b></div>`; }).join('')}`).join('') || '<p class="muted">Nothing here.</p>'}
        ${list.length > 400 ? '<p class="muted small">Showing the newest 400.</p>' : ''}</div>
      <div class="row dd-act">${kind === 'cat' || kind === 'cmp' ? `<button class="btn sm" data-act="anFocus" data-c="${esc(v)}">Show only ${esc(anCat(v).name)}</button>` : ''}${canAct ? `<button class="btn sm primary" data-act="anToActivity">Open in Activity ${icon('arrow')}</button>` : ''}</div>`);
  }

  // ---------- modals ----------
  let modalDirty = false; // something typed in a modal that is not a transaction form
  function openModal(html, wide) {
    document.querySelectorAll('body > .modal-bg.leaving').forEach(x => x.remove()); // no double backdrop when one sheet replaces another
    if (!$('#modalRoot').children.length) modalDirty = false;
    $('#modalRoot').innerHTML = `<div class="modal-bg" data-act="closeBg"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
    const f = $('#modalRoot [autofocus]'); if (f) setTimeout(() => f.focus(), 30);
  }
  const closeModal = () => {
    const bg = $('#modalRoot .modal-bg');
    if (bg && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (bg.contains(document.activeElement)) document.activeElement.blur();
      bg.querySelectorAll('[id],[data-act],[name]').forEach(x => { x.removeAttribute('id'); x.removeAttribute('data-act'); x.removeAttribute('name'); });
      bg.removeAttribute('data-act'); bg.classList.add('leaving'); bg.setAttribute('aria-hidden', 'true'); bg.inert = true;
      document.body.appendChild(bg); setTimeout(() => bg.remove(), 320);
    }
    $('#modalRoot').innerHTML = ''; UI.joinId = undefined; modalDirty = false;
  };
  let ED = null; // tx being edited
  // Unsaved input is never dropped silently: X, Esc, backdrop, back button and leaving the page ask first.
  const txSnap = e => JSON.stringify([e.kind, e.amount, e.merchant, e.date, e.note || '', e.category, e.paidBy, e.toMember, e.split, e.repeat || '', e.cur || '', e.rateManual ? e.rate : '', !!e.cash, e.time || '']);
  function modalHasEdits() {
    if (!$('#modalRoot').children.length) return false;
    if (ED && $('#tAmt')) { readTxForm(); return txSnap(ED) !== ED._snap; }
    return modalDirty;
  }
  const DISCARD = 'Discard what you typed?';
  function requestClose() { if (!modalHasEdits() || confirm(DISCARD)) closeModal(); }

  // ---------- exchange rates ----------
  // Daily ECB reference rates from frankfurter.dev (free, no key). Only currency codes and dates are sent, never amounts.
  // A rate for a weekend/holiday is the last business day before it.
  const FX = {}, FXC = {}; // 'EUR>CHF' → { 'YYYY-MM-DD': rate } and the date ranges already fetched
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  async function fxLoad(from, to, start, end) {
    const k = from + '>' + to, s0 = addDays(start, -7);
    const r = await fetch(`https://api.frankfurter.dev/v1/${s0}..${end}?base=${from}&symbols=${to}`);
    if (!r.ok) throw new Error('Exchange rates unavailable');
    const j = await r.json(), m = FX[k] ||= {};
    for (const [d, v] of Object.entries(j.rates || {})) if (+v?.[to] > 0) m[d] = +v[to];
    (FXC[k] ||= []).push([s0, end]);
  }
  // → [rate, the business day it is from] or null when that day's range was not fetched yet
  function fxDay(from, to, day) {
    if (from === to) return [1, day];
    const k = from + '>' + to;
    if (!(FXC[k] || []).some(([a, b]) => a <= addDays(day, -7) && day <= b)) return null;
    const m = FX[k] || {}; let best = null;
    for (const d of Object.keys(m)) if (d <= day && (!best || d > best)) best = d;
    return best && best >= addDays(day, -7) ? [m[best], best] : null;
  }
  const fxOn = (from, to, day) => fxDay(from, to, day)?.[0] ?? null;
  async function fxRate(from, to, day) {
    let v = fxDay(from, to, day);
    if (!v) { try { await fxLoad(from, to, day, day); } catch (e) { console.warn(e); } v = fxDay(from, to, day); }
    return v;
  }
  const isForeign = (s, e) => !!e.cur && e.cur !== s.currency;
  const mainAmount = (s, e) => { const a = Math.abs(parseFloat(String(e.amount).replace(',', '.'))) || 0; return isForeign(s, e) ? r2(a * (+e.rate || 0)) : a; };
  // Fill in the day's rate in the open form (unless the user typed their own rate).
  async function fxFill() {
    const s = space(), e = ED; if (!e || !isForeign(s, e) || e.rateManual) return;
    const want = e.cur + e.date; e.rateLoading = true; fxShow();
    const v = await fxRate(e.cur, s.currency, e.date);
    if (ED !== e || e.rateManual || want !== e.cur + e.date) return;
    e.rateLoading = false; e.rate = v ? +v[0].toFixed(4) : ''; e.rateSrc = v ? 'ECB' : ''; e.rateDay = v ? v[1] : '';
    const i = $('#tRate'); if (i) { i.value = e.rate; fxShow(); } else drawTx();
  }
  function fxShow() {
    const s = space(), e = ED, c = $('#tConv'), src = $('#tRateSrc');
    if (c) c.textContent = +e.rate > 0 ? '= ' + fmt(mainAmount(s, e)) : 'Enter the rate';
    if (src) src.textContent = e.rateLoading && !e.rateManual ? 'Looking up the rate…' : e.rateSrc === 'saved' ? 'Rate saved with this expense' : e.rateManual ? 'Your rate' : e.rateSrc === 'ECB' ? `ECB rate of ${e.rateDay}${e.rateDay !== e.date ? ' (last business day)' : ''}` : 'No rate found for this date — enter it';
    const hint = $('#tSplitHint'); if (hint && e.split.mode === 'equal' && e.split.members.length) hint.textContent = fmt(mainAmount(s, e) / e.split.members.length) + ' each';
  }

  function openTx(t, preset = {}) {
    const s = space(), ms = members(s), me = meId(s);
    ED = t ? JSON.parse(JSON.stringify(t)) : { id: null, kind: 'expense', date: today(), amount: '', desc: '', merchant: '', category: 'groceries', paidBy: me, toMember: ms.find(m => m.id !== me)?.id, split: { mode: 'equal', members: ms.map(m => m.id), parts: {} }, note: '', ...preset };
    // Foreign amounts are edited in their own currency; the stored amount is always in the space currency.
    ED.cur = ED.origCurrency && ED.origCurrency !== s.currency && ED.origAmount ? ED.origCurrency : s.currency;
    if (isForeign(s, ED)) { ED.rate = +ED.rate > 0 ? ED.rate : +(ED.amount / ED.origAmount).toFixed(4); ED.amount = ED.origAmount; ED.rateManual = true; ED.rateSrc = 'saved'; }
    ED.split = ED.split || { mode: 'equal', members: ms.map(m => m.id), parts: {} };
    if (!ED.split.members || !ED.split.members.length) ED.split.members = ms.map(m => m.id);
    ED.split.parts = ED.split.parts || {};
    ED._origCat = ED.category;
    drawTx(); readTxForm(); ED._snap = txSnap(ED);
  }
  function drawTx() {
    const s = space(), ms = members(s), multi = ms.length > 1, e = ED;
    const kinds = multi ? [['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Payment']] : [['expense', 'Expense'], ['income', 'Income']];
    const catList = cats(s).filter(c => e.kind === 'income' ? true : c.id !== 'income');
    const sp = e.split;
    // Only the person who paid may make an expense personal (it then moves to their private My spending).
    const canPersonal = e.paidBy === meId(s);
    const splitModes = [['equal', 'Equally'], ['shares', 'By shares'], ['exact', 'Exact'], ['personal', 'Personal']].filter(([k]) => k !== 'personal' || canPersonal || sp.mode === 'personal');
    let splitBody = '';
    if (e.kind === 'expense' && multi) {
      const amt = mainAmount(s, e);
      if (sp.mode === 'equal') splitBody = `<div class="chips">${ms.map(m => `<button class="chip ${sp.members.includes(m.id) ? 'on' : ''}" data-act="tSplitMem" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div><div class="muted small" id="tSplitHint">${sp.members.length ? fmt(amt / sp.members.length) + ' each' : 'Pick at least one person'}</div>`;
      else if (sp.mode === 'shares' || sp.mode === 'exact') {
        const tot = sum(ms, m => +sp.parts[m.id] || 0);
        splitBody = `<div style="display:flex;flex-direction:column;gap:8px">${ms.map(m => `<div class="row" style="gap:8px">${avatar(m, 1)}<span style="flex:1">${esc(m.name)}</span><input class="input t-part" data-id="${m.id}" type="number" step="0.01" inputmode="decimal" value="${sp.parts[m.id] ?? ''}" placeholder="${sp.mode === 'shares' ? 'shares' : '0.00'}" style="width:120px"></div>`).join('')}</div>
          <div class="small ${sp.mode === 'exact' && Math.abs(tot - amt) > 0.009 ? 'bad' : 'muted'}">${sp.mode === 'exact' ? `${fmt(tot)} of ${fmt(amt)} assigned` : `e.g. 2 and 1 → 2/3 and 1/3`}</div>`;
      } else splitBody = `<div class="muted small">${canPersonal ? 'Only you pay. It moves to My spending 🔒 and the others can’t see it.' : `Only ${esc(mem(s, e.paidBy).name)} pays — no one owes anything.`}</div>`;
      if (!canPersonal && sp.mode !== 'personal') splitBody += `<div class="muted small">Only ${esc(mem(s, e.paidBy).name)} can make this personal.</div>`;
    }
    openModal(`<div class="modal-h"><h2>${e.id ? 'Edit' : 'New'} ${e.kind === 'transfer' ? 'payment' : e.kind}</h2><button class="btn icon" data-act="close" aria-label="Close">${icon('x')}</button></div>
      <div class="stack">
        <div class="seg" style="align-self:flex-start">${kinds.map(([k, l]) => `<button data-act="tKind" data-v="${k}" class="${e.kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="amount-wrap"><select class="cur cur-sel" id="tCur" aria-label="Currency">${[...new Set([s.currency, ...CURRENCIES])].map(c => `<option ${c === (e.cur || s.currency) ? 'selected' : ''}>${c}</option>`).join('')}</select><input class="amount-in" id="tAmt" type="number" step="0.01" inputmode="decimal" placeholder="0.00" value="${e.amount}" autofocus></div>
        ${isForeign(s, e) ? `<div class="row fx-row"><label class="field"><span>1 ${esc(e.cur)} = ? ${esc(s.currency)}</span><input class="input" id="tRate" type="number" step="0.0001" inputmode="decimal" value="${e.rate || ''}" placeholder="rate" style="width:120px"></label>
          <div class="stack" style="gap:2px"><b class="num" id="tConv"></b><span class="muted small" id="tRateSrc">Looking up the rate…</span></div></div>` : ''}
        ${e.kind !== 'transfer' ? `<input class="input" id="tDesc" placeholder="What was it? (e.g. Migros)" value="${esc(e.merchant || e.desc)}">` : ''}
        <div class="row" style="align-items:flex-end"><label class="field" style="flex:1"><span>Date</span><input class="input" id="tDate" type="date" value="${e.date}"></label>${LOC.showTimes ? `<label class="field" style="width:116px"><span>Time</span><input class="input" id="tTime" type="time" value="${esc(e.time || '')}"></label>` : ''}<button class="chip ${e.cash ? 'on' : ''}" data-act="tCash" aria-pressed="${!!e.cash}" style="margin-bottom:6px" title="Paid in cash">💵 Cash</button></div>
        ${e.kind !== 'transfer' ? `<div class="field"><span>Category</span><div class="chips">${catList.map(c => `<button class="chip ${e.category === c.id ? 'on' : ''}" data-act="tCat" data-id="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}</div></div>` : ''}
        ${multi ? `<div class="field"><span>${e.kind === 'transfer' ? 'From' : e.kind === 'income' ? 'Received by' : 'Paid by'}</span><div class="chips">${ms.map(m => `<button class="chip ${e.paidBy === m.id ? 'on' : ''}" data-act="tPayer" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div></div>` : ''}
        ${e.kind === 'transfer' ? `<div class="field"><span>To</span><div class="chips">${ms.filter(m => m.id !== e.paidBy).map(m => `<button class="chip ${e.toMember === m.id ? 'on' : ''}" data-act="tTo" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div></div>` : ''}
        ${e.kind === 'expense' && multi ? `<div class="field"><span>Split</span><div class="seg" style="align-self:flex-start;flex-wrap:wrap">${splitModes.map(([k, l]) => `<button data-act="tSplit" data-v="${k}" class="${sp.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>${splitBody}</div>` : ''}
        ${!e.id && e.kind !== 'transfer' ? `<div class="field"><span>Repeat</span><div class="seg" style="align-self:flex-start">${REPEATS.map(([k, l]) => `<button data-act="tRepeat" data-v="${k}" class="${(e.repeat || '') === k ? 'on' : ''}">${l}</button>`).join('')}</div>${e.repeat ? `<div class="muted small">Added automatically every ${e.repeat} from this date. Manage in Settings → Recurring.</div>` : ''}</div>` : ''}
        <textarea class="input" id="tNote" rows="2" placeholder="Note (optional)">${esc(e.note || '')}</textarea>
        <div class="row" style="justify-content:space-between">${e.id ? `<button class="btn danger" data-act="tDelete">${icon('trash')} Delete</button>` : '<span></span>'}<div class="row"><button class="btn" data-act="cancel">Cancel</button><button class="btn primary" data-act="tSave">${icon('check')} Save</button></div></div>
      </div>`);
    if (isForeign(s, e)) { fxShow(); fxFill(); }
  }
  function readTxForm() {
    const a = $('#tAmt'); if (a) ED.amount = a.value;
    const r = $('#tRate'); if (r) ED.rate = r.value === '' ? '' : +r.value;
    const d = $('#tDesc'); if (d) { ED.merchant = d.value.trim(); }
    const dt = $('#tDate'); if (dt) ED.date = dt.value || today();
    const tt = $('#tTime'); if (tt) ED.time = tt.value;
    const n = $('#tNote'); if (n) ED.note = n.value;
    $$('.t-part').forEach(i => { ED.split.parts[i.dataset.id] = i.value === '' ? '' : +i.value; });
  }
  function saveTx() {
    readTxForm();
    const s = space(), e = ED, entered = r2(Math.abs(parseFloat(String(e.amount).replace(',', '.')))), foreign = isForeign(s, e);
    if (!entered) return toast('Enter an amount');
    if (foreign && !(+e.rate > 0)) return toast(`Enter the ${e.cur} → ${s.currency} rate`);
    const amt = foreign ? r2(entered * +e.rate) : entered;
    if (e.kind === 'transfer' && (!e.toMember || e.toMember === e.paidBy)) return toast('Choose who received the payment');
    if (e.kind === 'expense' && e.split.mode === 'equal' && !e.split.members.length) return toast('Pick who shares this');
    if (!s.personal && e.kind === 'expense' && e.split.mode === 'personal' && e.paidBy !== meId(s) && !(e.id && s.tx[e.id]?.split?.mode === 'personal')) return toast(`Only ${mem(s, e.paidBy).name} can make this personal`);
    if (e.kind === 'expense' && e.split.mode === 'exact' && Math.abs(sum(members(s), m => +e.split.parts[m.id] || 0) - amt) > 0.009) return toast('Exact amounts must add up to the total');
    const t = Date.now();
    const rid = !e.id && e.repeat && e.kind !== 'transfer' ? uid() : null; // first occurrence carries the rule's fixed id
    const rec = { id: e.id || (rid ? 'rec-' + rid + '-' + e.date : uid()), kind: e.kind, date: e.date, amount: amt, merchant: e.merchant, desc: e.desc || e.merchant, currency: s.currency, origAmount: foreign ? entered : null, origCurrency: foreign ? e.cur : null, rate: foreign ? +e.rate : undefined, cash: e.cash ? true : undefined, time: e.time || (!e.id && e.date === today() ? nowHM() : undefined),
      category: e.kind === 'transfer' ? null : e.category, paidBy: e.paidBy, toMember: e.kind === 'transfer' ? e.toMember : null, split: e.kind === 'expense' ? e.split : null, note: e.note, source: e.source || 'manual', hash: K.txHash(e.date, amt, e.merchant), createdAt: e.createdAt || t, updatedAt: t };
    let toPersonal = false;
    mutate(s => {
      const was = e.id && s.tx[rec.id];
      if (was && s.asks && s.asks[rec.id] && !s.asks[rec.id].deleted && (was.paidBy !== rec.paidBy || was.kind !== rec.kind)) s.asks[rec.id] = { id: rec.id, deleted: true, updatedAt: t };
      s.tx[rec.id] = rec;
      if (!s.personal && rec.kind === 'expense' && rec.split?.mode === 'personal' && rec.paidBy === meId(s)) { moveToPersonal(s, rec.id); toPersonal = true; }
      if (e.id && e.kind !== 'transfer' && e.category !== e._origCat && e.merchant && e.merchant.length >= 3) learnRule(s, e.merchant, e.category);
      if (rid) {
        const home = toPersonal ? personal(true) : s, x = home.tx[rec.id];
        (home.recurring ||= {})[rid] = { id: rid, kind: rec.kind, every: e.repeat, start: rec.date, amount: rec.amount, merchant: rec.merchant, category: x.category, paidBy: x.paidBy, split: x.split, note: rec.note, updatedAt: t };
      }
    });
    if (rid && runRecurring()) render();
    closeModal();
    if (e.id && !toPersonal && rec.kind === 'expense' && rec.category && e.category !== e._origCat && offerSameShop(rec)) return;
    toast(toPersonal ? 'Saved to My spending 🔒' : rid ? `Added ✓ · repeats ${e.repeat === 'week' ? 'weekly' : e.repeat + 'ly'}` : e.id ? 'Saved' : 'Added ✓');
  }
  // After a category change: offer to move every other expense from the same shop too (one tap, then Undo)
  const shopKey = v => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  function offerSameShop(rec) {
    const s = space(), key = shopKey(rec.merchant); if (!s || key.length < 2 || /^(twint|revolut|paypal|sumup|cash|card payment|payment|transfer|bargeld|atm)$/.test(key)) return false;
    const others = txs(s).filter(x => x.id !== rec.id && x.kind === 'expense' && x.category !== rec.category && shopKey(x.merchant || x.desc) === key);
    if (!others.length) return false;
    const sid = s.id, to = rec.category, name = cat(s, to).name;
    toast(`Saved · ${others.length} more from ${rec.merchant}`, () => {
      const s2 = DB.spaces[sid]; if (!s2) return;
      const now = Date.now(), before = [];
      for (const o of others) { const x = s2.tx[o.id]; if (!x || x.deleted || x.category === to) continue; before.push([o.id, x.category]); s2.tx[o.id] = { ...x, category: to, updatedAt: now }; }
      const recBefore = []; // repeating items of this shop follow too, so new ones don't come back in the old category
      for (const r of Object.values(s2.recurring || {})) if (!r.deleted && r.kind === 'expense' && r.category !== to && shopKey(r.merchant) === key) { recBefore.push([r.id, r.category]); s2.recurring[r.id] = { ...r, category: to, updatedAt: now }; }
      if (!before.length && !recBefore.length) { toast('Already done'); return; }
      saved();
      toast(before.length ? `Moved ${before.length} to ${name}` : `Repeating ${rec.merchant} now goes to ${name}`, () => {
        const s3 = DB.spaces[sid]; if (!s3) return; const t2 = Date.now(); let n = 0;
        for (const [id, c] of before) { const x = s3.tx[id]; if (x && !x.deleted && x.updatedAt === now) { s3.tx[id] = { ...x, category: c, updatedAt: t2 }; n++; } }
        for (const [id, c] of recBefore) { const r = s3.recurring[id]; if (r && !r.deleted && r.updatedAt === now) s3.recurring[id] = { ...r, category: c, updatedAt: t2 }; }
        saved(); toast(n === before.length ? 'Put back' : `Put back ${n} · ${before.length - n} changed since, left as they are`);
      });
    }, `Move all ${others.length}`);
    return true;
  }
  function learnRule(s, merchant, category) {
    const match = merchant.toLowerCase().trim();
    const ex = Object.values(s.rules).find(r => r.match === match);
    const id = ex ? ex.id : uid();
    s.rules[id] = { id, match, category, updatedAt: Date.now() };
  }

  // Icon choices for categories (the box above the grid still accepts any emoji typed or pasted)
  const EMOJI_GROUPS = [
    ['Food & drink', '🛒🍎🥖🥩🧀🥗🍕🍔🍣🍝🍽️☕🍺🍷🥂🍰🍫🧃'],
    ['Home', '🏠🛋️🛏️💡🔌🚿🧹🧺🔧🪴🔑📦🧴🪑🔥💧'],
    ['Travel & car', '🚆🚌🚕🚲🛴⛽🚗🅿️✈️🧳🏨🏖️⛰️🗺️🚢🛣️'],
    ['Shopping & style', '🛍️👕👗👟👜💄💍🎁🧸📱💻🎧📚🖥️⌚🕶️'],
    ['Fun & sport', '🎿🏋️⚽🎾🏊🎬🎮🎵🎟️🎨🎲🎤🏕️🎳🧘🎭'],
    ['Health & family', '💊🩺🦷👶🧒🐾🐶🐱💇🧼🩹🏥👓🧠❤️🎓'],
    ['Money & bills', '💰💵💳🧾🛡️📈🏦📄📶📞🔁🪙💸🧮⚖️📅'],
    ['Other', '📦🏷️⭐✨🔔🎉🌍🌱🔮🧩🎯🪄❓💬🚀🛠️'],
  ].map(([n, str]) => [n, [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str)].map(x => x.segment)]);
  function openCat(c, sp) {
    const isNew = !c; c = c || { id: null, name: '', icon: '🏷️' };
    const canHide = sp === 'personal' && !isNew && c.id !== 'income';
    openModal(`<div class="modal-h"><h2>${isNew ? 'New' : 'Edit'} category</h2><button class="btn icon" data-act="close">${icon('x')}</button></div>
      <div class="stack"><div class="row"><input class="input" id="cIcon" value="${esc(c.icon)}" style="width:70px;text-align:center;font-size:20px" maxlength="8" aria-label="Icon"><input class="input" id="cName" value="${esc(c.name)}" placeholder="Name" style="flex:1" autofocus></div>
      <div class="emoji-pick" aria-label="Choose an icon">${EMOJI_GROUPS.map(([n, list]) => `<div class="emoji-grp"><span>${n}</span><div>${list.map(e => `<button type="button" class="emoji ${e === c.icon ? 'on' : ''}" data-act="pickIcon" data-v="${e}" aria-label="${e}">${e}</button>`).join('')}</div></div>`).join('')}</div>
      ${canHide ? `<label class="hide-sw"><input type="checkbox" id="cHide" ${c.hidden ? 'checked' : ''}><span>${icon('eyeOff')} Hide in My spending</span><small class="muted">Only shows when you tap the eye</small></label>` : ''}
      <div class="row" style="justify-content:space-between">${!isNew && !['other', 'income'].includes(c.id) ? `<button class="btn danger" data-act="cDelete" data-sp="${sp || ''}" data-id="${c.id}">${icon('trash')} Delete</button>` : '<span></span>'}<button class="btn primary" data-act="cSave" data-sp="${sp || ''}" data-id="${c.id || ''}">Save</button></div></div>`);
  }

  // Monthly summary: one page to print / save as PDF, or copy as text for a chat message
  function openSummary() {
    const s = sharedSpace(); if (!s) return;
    const all = txs(s), ms = members(s), multi = ms.length > 1, mk = viewMonth;
    const monthTx = all.filter(t => t.date.startsWith(mk)), exp = monthTx.filter(t => t.kind === 'expense');
    const total = sum(exp, 'amount'), income = sum(monthTx.filter(t => t.kind === 'income'), 'amount');
    const prev = sum(all.filter(t => t.kind === 'expense' && t.date.startsWith(shiftMonth(mk, -1))), 'amount');
    const byCat = {}; exp.forEach(t => { const k = catKey(s, t.category); byCat[k] = (byCat[k] || 0) + t.amount; });
    const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const people = ms.map(m => ({ m, paid: sum(exp.filter(t => t.paidBy === m.id), 'amount'), share: sum(exp, t => shares(s, t)[m.id] || 0) }));
    const monthDebts = settleUp(balances(s, exp)), overall = settleUp(balances(s, all));
    const biggest = [...exp].sort((a, b) => b.amount - a.amount).slice(0, 5);
    const plain = d => `${mem(s, d.from).name} → ${mem(s, d.to).name}: ${fmt(d.amount)}`;
    const pct = v => total ? Math.round(v / total * 100) + '%' : '';
    UI.sumText = [`${s.name} · ${monthLabel(mk)}`, `Spent: ${fmt(total)} (${exp.length} expenses)${prev ? ` · ${total >= prev ? '+' : '−'}${Math.abs(Math.round((total - prev) / prev * 100))}% vs last month` : ''}`, income ? `Income: ${fmt(income)}` : '',
      '', 'By category:', ...catRows.map(([c, v]) => `  ${cat(s, c).icon} ${cat(s, c).name}: ${fmt(v)} (${pct(v)})`),
      ...(multi ? ['', 'Who paid:', ...people.map(p => `  ${p.m.name}: paid ${fmt(p.paid)}, share ${fmt(p.share)}`), '', 'To settle this month:', ...(monthDebts.length ? monthDebts.map(d => '  ' + plain(d)) : ['  Even']), 'Overall balance:', ...(overall.length ? overall.map(d => '  ' + plain(d)) : ['  All square'])] : []),
      '', 'Made with EvenSquare'].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
    const sec = (h, body) => `<div class="sum-sec"><h3>${h}</h3>${body}</div>`;
    const line = (l, r) => `<div class="sum-row"><span>${l}</span><b class="num">${r}</b></div>`;
    openModal(`<div class="modal-h"><h2>${esc(monthLabel(mk))}</h2><button class="btn icon no-print" data-act="close" aria-label="Close">${icon('x')}</button></div>
      <div class="sum">
        <div class="sum-head"><div class="muted small">${esc(s.name)} · monthly summary</div><div class="sum-total">${fmt(total)}</div>
          <div class="muted small">${exp.length} expense${exp.length === 1 ? '' : 's'}${income ? ' · ' + fmt(income) + ' income' : ''}${prev ? ` · ${total >= prev ? '▲' : '▼'} ${Math.abs(Math.round((total - prev) / prev * 100))}% vs ${monthLabel(shiftMonth(mk, -1), true)}` : ''}</div></div>
        ${sec('By category', catRows.length ? catRows.map(([c, v]) => line(`${cat(s, c).icon} ${esc(cat(s, c).name)} <span class="muted small">${pct(v)}</span>`, fmt(v))).join('') : '<p class="muted small">No expenses this month.</p>')}
        ${multi ? sec('Who paid', people.map(p => line(`${esc(p.m.name)} <span class="muted small">share ${fmt(p.share)}</span>`, fmt(p.paid))).join('')) : ''}
        ${multi ? sec('Settle up', `<div class="muted small" style="margin-bottom:4px">This month</div>${monthDebts.length ? monthDebts.map(d => line(debtText(s, d), fmt(d.amount))).join('') : '<p class="muted small" style="margin:0">Even this month.</p>'}
          <div class="muted small" style="margin:10px 0 4px">Overall, all months</div>${overall.length ? overall.map(d => line(debtText(s, d), fmt(d.amount))).join('') : '<p class="muted small" style="margin:0">All square.</p>'}`) : ''}
        ${biggest.length ? sec('Biggest expenses', biggest.map(t => line(`${dayLabel(t.date)} · ${esc(t.merchant || t.desc || cat(s, t.category).name)}`, fmt(t.amount))).join('')) : ''}
      </div>
      <div class="row no-print" style="justify-content:flex-end;margin-top:18px">${navigator.share ? '<button class="btn" data-act="sumShare">Share</button>' : ''}<button class="btn" data-act="sumCopy">Copy as text</button><button class="btn primary" data-act="print">${icon('download')} Print / Save PDF</button></div>`);
  }

  // Sample space so a new user (or an Etsy buyer) sees a filled app in one click. Never synced (s.demo).
  function makeDemo() {
    const d = newSpace('Sample · Alex & Sam', 'CHF', ['Alex', 'Sam']); d.demo = true;
    const [a, b] = Object.keys(d.members);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const add = (date, merchant, category, amount, paidBy, extra = {}) => { const id = uid(), t = Date.now(); d.tx[id] = { id, kind: 'expense', date, amount: r2(amount), merchant, desc: merchant, currency: 'CHF', origAmount: null, origCurrency: null, category, paidBy, toMember: null, split: { mode: 'equal', members: [a, b], parts: {} }, note: '', source: 'demo', hash: K.txHash(date, amount, merchant), createdAt: t, updatedAt: t, ...extra }; };
    const shops = [['Migros', 'groceries', 40, 120], ['Coop', 'groceries', 25, 95], ['Lidl', 'groceries', 30, 80], ['Café Bleu', 'dining', 12, 38], ['Pizzeria Roma', 'dining', 45, 90], ['SBB', 'transport', 8, 60], ['IKEA', 'home', 30, 220], ['Manor', 'shopping', 25, 140], ['Apotheke', 'health', 10, 55], ['Migrolino', 'groceries', 6, 25]];
    const t = today();
    for (let k = 3; k >= 0; k--) {
      const mk = shiftMonth(thisMonth(), -k), last = mk === thisMonth() ? +t.slice(8) : new Date(+mk.slice(0, 4), +mk.slice(5), 0).getDate();
      const day = n => `${mk}-${pad(Math.min(n, last))}`;
      if (last >= 1) add(day(1), 'Rent', 'housing', 2350, a);
      if (last >= 5) add(day(5), 'Swisscom', 'telecom', 69.9, b);
      if (last >= 12) add(day(12), 'Romande Energie', 'utilities', 84 + rnd() * 30, a);
      for (let i = 0, n = Math.round(last * .6); i < n; i++) { const [m, c, lo, hi] = shops[Math.floor(rnd() * shops.length)]; add(day(1 + Math.floor(rnd() * last)), m, c, lo + rnd() * (hi - lo), rnd() < .55 ? a : b); }
      if (k === 2) add(day(18), 'Hotel Zermatt', 'travel', 640, b, { split: { mode: 'shares', members: [a, b], parts: { [a]: 1, [b]: 1 } } });
      if (k >= 1) { const id = uid(), at = Date.now(); d.tx[id] = { id, kind: 'transfer', date: day(28), amount: 1150, merchant: 'Settle up', desc: 'Settle up', currency: 'CHF', category: null, paidBy: b, toMember: a, split: null, note: '', source: 'demo', hash: '', createdAt: at, updatedAt: at }; }
    }
    const nf = uid(); d.recurring[nf] = { id: nf, kind: 'expense', every: 'month', start: shiftMonth(thisMonth(), -3) + '-15', amount: 20.9, merchant: 'Netflix', category: 'subscriptions', paidBy: b, split: { mode: 'equal', members: [a, b], parts: {} }, note: '', updatedAt: Date.now() };
    DB.spaces[d.id] = d; LOC.me[d.id] = a; runRecurring(); persist(); persistLoc();
    return d;
  }

  const inviteLink = s => K.sync.appUrl() + '#/join/' + s.driveFileId;

  // ---------- install ----------
  let installEvt = null; // Chrome/Edge/Android give us a real install prompt; Safari needs instructions
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  window.addEventListener('appinstalled', () => { installEvt = null; toast('Installed ✓'); softRender(); });
  async function installApp() {
    if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); if (r && r.outcome === 'accepted') installEvt = null; return; }
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const mac = /Macintosh/.test(ua) && !ios, safari = /Safari/.test(ua) && !/Chrome|CriOS|Edg|Firefox|FxiOS/.test(ua);
    const steps = ios ? ['Tap the <b>Share</b> button (square with arrow).', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Tap <b>Add</b>. EvenSquare is now on your home screen.']
      : mac && safari ? ['In the menu bar choose <b>File → Add to Dock</b>.', 'Click <b>Add</b>. EvenSquare opens like a normal Mac app.']
      : /Firefox/.test(ua) ? ['Firefox can’t install apps. Open this page in <b>Chrome</b>, <b>Edge</b> or <b>Safari</b> and click Install app there.']
      : ['Click the <b>install icon</b> at the right end of the address bar (or menu ⋮ → <b>Install EvenSquare</b>).', 'Click <b>Install</b>. EvenSquare gets its own window and a desktop/Start-menu icon.'];
    openModal(`<div class="modal-h"><h2>Install EvenSquare</h2><button class="btn icon" data-act="close">${icon('x')}</button></div><ol style="margin:0;padding-left:20px;line-height:1.7">${steps.map(x => `<li>${x}</li>`).join('')}</ol>`);
  }

  // Join flow. fileId comes from an invite link (#/join/<id>). Invite path: one tap ("Continue with Google"), Google's own
  // screens, then the shared file opens by itself (Google's file window pops up only when Drive needs her OK), then "Yes, I'm X".
  // signIn: opened from "Already use EvenSquare?" — same flow, it lists your own spaces as well as shared ones.
  const DRIVE_NOTE = `<div class="drive-note">${icon('lock')}<div><b>Your Google Drive stays private.</b> EvenSquare can only use the files it makes itself (one folder called “EvenSquare”) and the shared file you open. It can’t see, change or delete anything else in your Drive.</div></div>`;
  async function openJoin(fileId, signIn) {
    if (!K.sync.configured()) { toast('Sync is not set up on this copy of EvenSquare yet'); return; }
    UI.joinId = fileId || '';
    await K.sync.ready(); // back from Google sign-in: wait until the sign-in code has been swapped
    const head = `<div class="modal-h"><h2>${fileId ? 'You’re invited 🎉' : signIn ? 'Sign in' : 'Join a shared space'}</h2><button class="btn icon" data-act="close">${icon('x')}</button></div>`;
    if (!K.sync.canSync()) { joinSignIn(head, fileId, signIn); return; }
    if (fileId) { joinInvite(fileId); return; }
    openModal(`${head}<div class="stack" id="joinBody"><p class="muted">${signIn ? 'Looking for your spaces' : 'Looking for spaces shared with'} ${esc(K.sync.email)}…</p></div>`);
    let files = [];
    try { files = await K.sync.listShared(); } catch (e) { console.warn(e); }
    const known = new Set(Object.values(DB.spaces).map(s => s.driveFileId));
    const avail = files.filter(f => !known.has(f.id));
    if (!$('#joinBody')) return;
    $('#joinBody').innerHTML = `${avail.map(f => `<button class="btn" style="justify-content:space-between" data-act="joinFile" data-id="${f.id}"><span>${esc(f.name.replace(/^EvenSquare – |\.json$/g, ''))}</span><span class="muted small">${esc(f.owners?.[0]?.displayName || '')}</span></button>`).join('')}
      <p class="muted small" style="margin:0">${avail.length ? 'Not listed? ' : ''}Open the invite link you got by email — or find the space in your Google Drive:</p>
      <button class="btn ${avail.length ? '' : 'primary'}" data-act="joinPick">${icon('cloud')} Choose from Google Drive</button>`;
  }
  function joinSignIn(head, fileId, signIn) {
    openModal(`${head}<div class="stack"><p class="muted" style="margin-top:0">${signIn ? 'Sign in with the Google account you use EvenSquare with. Your spaces come back from your Google Drive.' : `${fileId ? 'Someone shared their EvenSquare space with you. ' : ''}Sign in with the Google account the invite was sent to.`}</p>
        ${DRIVE_NOTE}<button class="btn primary" data-act="joinConnect" data-id="${esc(fileId || '')}" ${signIn ? 'data-signin="1"' : ''}>${icon('cloud')} Continue with Google</button></div>`);
  }
  // Signed in + invite link: open the file straight away. Only if Drive hasn't given this app the file yet does Google's
  // file window appear (drive.file rule: she confirms the one file once). One run at a time, even if sign-in fires twice.
  function joinStep(fileId, html) {
    openModal(`<div class="modal-h"><h2>You’re invited 🎉</h2><button class="btn icon" data-act="close">${icon('x')}</button></div><div class="stack">${html}</div>`);
  }
  // pick = Drive wants her OK for the file (button opens Google's file window); otherwise the button simply tries again.
  // "Use another Google account" only on a device with no shared spaces yet (switching would cut their sync).
  const joinRetry = (fileId, msg, pick) => joinStep(fileId, `<p class="muted" style="margin-top:0">${msg}</p>
    <button class="btn primary" data-act="${pick ? 'joinPick' : 'joinAgain'}" data-id="${esc(fileId)}">${pick ? 'Open the shared space' : 'Try again'} ${icon('arrow')}</button>
    <p class="muted small" style="margin:0">Signed in as ${esc(K.sync.email)}.${Object.values(DB.spaces).some(x => !x.personal && !x.demo) ? '' : ` Not the address the invite went to? <button class="linkbtn" data-act="joinSwitch">Use another Google account</button>`}</p>`);
  async function joinInvite(fileId) {
    if (UI.joinBusy) return; // already running: its own screens are showing
    UI.joinBusy = fileId; UI.joinId = fileId;
    const gone = () => UI.joinId !== fileId; // closed (X) meanwhile: stop quietly
    joinStep(fileId, `<p class="muted" style="margin:0">Opening the shared space…</p>`);
    try {
      let data;
      try { data = await K.sync.join(fileId); }
      catch (e) {
        if (!e.needsPick) throw e;
        if (gone()) return;
        joinStep(fileId, `<p class="muted" style="margin:0">Google asks you to confirm the file once: tap <b>EvenSquare – …</b>, then <b>Select</b>.</p>`);
        const picked = await K.sync.pickSpace(fileId);
        if (gone()) return;
        if (!picked) { joinRetry(fileId, 'Tap below and choose the shared file to open it.', true); return; }
        data = await K.sync.join(picked);
      }
      if (!gone()) joined(data);
    } catch (e) {
      console.warn(e);
      if (gone()) return;
      if (e.needsAuth) { joinSignIn(`<div class="modal-h"><h2>You’re invited 🎉</h2><button class="btn icon" data-act="close">${icon('x')}</button></div>`, fileId); return; }
      const denied = e.status === 404 || e.status === 403 || e.needsPick;
      joinRetry(fileId, denied ? 'This Google account can’t open the shared file. Check that you’re signed in with the address the invite was sent to.' : esc(e.message || 'Something went wrong.'), denied);
    } finally { UI.joinBusy = ''; }
  }
  async function joinPick(fileId) {
    if (UI.picking) return; UI.picking = true; // double tap = one picker
    try {
      const id = await K.sync.pickSpace(fileId || undefined);
      if (id) joinFile(id);
    } catch (e) { if (e.needsAuth) openJoin(fileId); else toast(e.message); }
    finally { UI.picking = false; }
  }
  function joined(data) {
    DB.spaces[data.id] = data.id in DB.spaces ? K.mergeSpaces(DB.spaces[data.id], data).merged : data; if (DB.removed) delete DB.removed[data.id];
    DB.spaces[data.id].driveFileId = data.driveFileId; DB.spaces[data.id].lastSyncedAt = Date.now();
    LOC.activeId = data.id; UI.joinId = undefined; persist(); persistLoc(); closeModal(); location.hash = '#/dashboard'; render();
    openWhoAmI();
  }
  async function joinFile(id) {
    try {
      let data;
      try { data = await K.sync.join(id); }
      catch (e) { if (!e.needsPick) throw e; const picked = await K.sync.pickSpace(e.fileId); if (!picked) return; data = await K.sync.join(picked); }
      joined(data);
    } catch (e) { toast(e.message); }
  }
  // Guess who this is from the Google name / email ("ieva.melko@…" → Ieva). Only a single clear match counts.
  function guessMe(s) {
    const first = x => String(x || '').trim().toLowerCase().split(/[\s._\-+0-9@]+/)[0];
    const keys = new Set([first(K.sync.name), first(K.sync.email)].filter(k => k.length >= 2));
    const hit = members(s).filter(m => keys.has(first(m.name)) || keys.has(String(m.name).trim().toLowerCase()));
    return hit.length === 1 ? hit[0] : null;
  }
  function openWhoAmI(all) {
    const s = space(), g = !all && guessMe(s);
    if (g) {
      openModal(`<div class="modal-h"><h2>Welcome, ${esc(g.name)} 👋</h2></div><p class="muted" style="margin-top:0">You’re in “${esc(s.name)}”. Is this you?</p>
        <div class="stack"><button class="btn primary" data-act="pickMe" data-id="${esc(g.id)}">Yes, I’m ${esc(g.name)}</button><button class="linkbtn" data-act="whoAll">I’m someone else</button></div>`);
      return;
    }
    openModal(`<div class="modal-h"><h2>Who are you?</h2></div><p class="muted">So EvenSquare can say “you owe” and pre-fill “paid by” on this device.</p><div class="chips">${members(s).map(m => `<button class="chip" data-act="pickMe" data-id="${esc(m.id)}">${esc(m.name)}</button>`).join('')}</div>`);
  }

  // ---------- import flow ----------
  async function handleFiles(files) {
    if (UI.importBusy) return;
    const s = space(); UI.importNote = '';
    const existing = new Set([...txs(s), ...(personal() ? txs(personal()) : [])].map(t => t.hash));
    const frame = () => new Promise(r => setTimeout(r, 30)); // let the progress paint before heavy work
    let drafts = [];
    try {
      for (const [i, f] of files.entries()) {
        UI.importBusy = `Reading ${f.name}${files.length > 1 ? ` (${i + 1} of ${files.length})` : ''}…`; render(); await frame();
        try { const rows = await K.importer.readFile(f); UI.importBusy = `Sorting ${rows.length.toLocaleString()} rows into categories…`; render(); await frame(); drafts = drafts.concat(K.importer.toDrafts(s, rows, existing)); }
        catch (e) { console.warn(e); UI.importNote = e.message; }
      }
    } finally { UI.importBusy = ''; }
    UI.draftShow = DRAFT_PAGE;
    // earlier entries: each cancels at most one bank row with the same date/amount/shop (two real coffees are two rows)
    UI.dupUsed = new Map(); const left = new Map(); [...txs(s), ...(personal() ? txs(personal()) : [])].forEach(t => left.set(t.hash, (left.get(t.hash) || 0) + 1));
    drafts.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    drafts.forEach(d => {
      if (!d.dup) return;
      const k = left.get(d.hash) > 0 ? d.hash : left.get(d.altHash) > 0 ? d.altHash : null;
      if (k) { left.set(k, left.get(k) - 1); UI.dupUsed.set(k, (UI.dupUsed.get(k) || 0) + 1); } else { d.dup = false; d.include = d.kind === 'expense' && !d.internal; }
    });
    // in-file duplicates
    const seen = new Set();
    drafts.forEach(d => { const k = d.hash + '|' + (d.time || ''); if (seen.has(k)) { d.dup = true; d.include = false; } seen.add(k); });
    drafts.sort((a, b) => b.date.localeCompare(a.date));
    // Foreign-currency rows: convert each at the ECB rate of its own day (manual rate below only where none is found)
    for (const c of [...new Set(drafts.filter(d => d.currency && d.currency !== s.currency).map(d => d.currency))]) {
      const days = drafts.filter(d => d.currency === c).map(d => d.date).sort();
      UI.importBusy = `Getting ${c} → ${s.currency} exchange rates…`; render(); await frame();
      try { await fxLoad(c, s.currency, days[0], days[days.length - 1]); } catch (e) { console.warn(e); }
      drafts.forEach(d => { if (d.currency === c) d.rate = fxOn(c, s.currency, d.date); });
    }
    UI.importBusy = '';
    // Every row starts Shared (the app's own skips: duplicates, transfers/top-ups, money in). "Not sure" = business/software-looking,
    // uncategorised, or a shop this space has never seen (once it has some history).
    const known = new Set([...txs(s), ...(personal() ? txs(personal()) : [])].map(t => (t.merchant || '').toLowerCase()));
    drafts.forEach(x => { x.autoBase = x.auto = !x.include; setChoice(x, x.include ? 'shared' : 'skip'); x.cash = false;
      x.unsureBase = x.unsure = !x.auto && x.kind === 'expense' && (IMPORT_BIZ.test(x.merchant + ' ' + x.desc) || ['other', 'subscriptions'].includes(x.category) || (known.size >= 30 && !known.has(x.merchant.toLowerCase()))); });
    markExisting(s, drafts, UI.draftPayer || meId(s)); applyExisting(drafts);
    UI.dFilter = 'all';
    UI.drafts = drafts.length ? drafts : null;
    UI.draftPayer = meId(s);
    render();
    if (drafts.length) toast(`${drafts.length} rows read · ${drafts.filter(d => d.include).length} pre-selected`);
  }
  function doImport() {
    const s = space(), payer = UI.draftPayer || meId(s), t = Date.now();
    const sel = UI.drafts.filter(d => d.include);
    const missingRate = sel.find(d => d.currency && d.currency !== s.currency && !d.rate && !(+s.rates?.[d.currency]));
    if (missingRate) return toast(`Enter the ${missingRate.currency} → ${s.currency} rate first`);
    const me = meId(s);
    let skipped = 0, priv = 0;
    mutate(s => {
      sel.forEach((d, i) => {
        if (d.kind === 'expense' && d.split === 'personal' && payer !== me) { skipped++; return; }
        const foreign = d.currency && d.currency !== s.currency;
        const rate = foreign ? d.rate || +s.rates[d.currency] : null, amount = r2(foreign ? d.amount * rate : d.amount);
        const id = uid();
        s.tx[id] = { id, kind: d.kind, date: d.date, amount, merchant: d.merchant, desc: d.desc, currency: s.currency, origAmount: foreign ? d.amount : null, origCurrency: foreign ? d.currency : null, rate: foreign ? +rate.toFixed(6) : undefined,
          category: d.category, paidBy: payer, toMember: null, split: d.kind === 'expense' ? { mode: d.split, members: members(s).map(m => m.id), parts: {} } : null,
          note: '', source: 'import:' + d.bank, hash: d.hash, createdAt: t + i, updatedAt: t, ...(d.cash ? { cash: true } : {}), ...(d.time ? { time: d.time } : {}) };
        if (d.catChanged && d.merchant.length >= 3) learnRule(s, d.merchant, d.category);
        if (d.kind === 'expense' && d.split === 'personal') { moveToPersonal(s, id); priv++; }
      });
    });
    UI.drafts = null; toast(`Imported ${sel.length - skipped - priv} shared${priv ? ` · ${priv} to My spending 🔒` : ''}${skipped ? ` · ${skipped} personal of ${mem(s, payer).name} skipped (private to them)` : ''}`); location.hash = '#/dashboard';
  }

  // ---------- actions ----------
  // the row stays in place after a move, so a double tap would hit the new toggle and undo the move at once: ignore the 2nd tap
  let lastTap = { id: '', t: 0 };
  const tapTooSoon = id => { const n = Date.now(), r = lastTap.id === id && n - lastTap.t < 700; lastTap = { id, t: n }; return r; };
  const ACT = {
    add: () => space() && openTx(null),
    edit: el => openTx(space().tx[el.dataset.id]),
    toggleSplit: el => { if (tapTooSoon(el.dataset.id)) return; makePersonal(el.dataset.id); flashRow(el.dataset.id); },
    shareBack: el => { if (tapTooSoon(el.dataset.id)) return; shareBack(el.dataset.id); flashRow(el.dataset.id); },
    askToggle: el => { if (tapTooSoon(el.dataset.id)) return; askToggle(el.dataset.id); },
    askSend: el => askSend(el.dataset.id),
    askShared: el => askAnswer(el.dataset.id, false),
    askMine: el => askAnswer(el.dataset.id, true),
    anSrc: el => { AN.src = el.dataset.v; render(); },
    anRange: el => { AN.range = el.dataset.v; AN.group = ''; AN.hmLeft = null; render(); },
    anGroup: el => { AN.group = el.dataset.v; render(); },
    anChart: el => { AN.chart = el.dataset.v; render(); },
    anCat: el => { const c = el.dataset.c, o = new Set(AN.sel); o.has(c) ? o.delete(c) : o.add(c); AN.sel = [...o]; render(); },
    anCatAll: () => { AN.sel = []; render(); },
    anCatsAll: () => { AN.catsAll = !AN.catsAll; render(); },
    anCmp: el => { AN.cmp = el.dataset.v; render(); },
    anCmpAll: () => { AN.cmpAll = !AN.cmpAll; render(); },
    anShops: el => { AN.shops = el.dataset.v; render(); },
    anShopsAll: () => { AN.shopsAll = !AN.shopsAll; render(); },
    monthsAll: () => { UI.monthsAll = !UI.monthsAll; render(); },
    anDd: el => anDrill(el.dataset.k, el.dataset.v, el.dataset.a, el.dataset.b),
    anYr: el => { const y = el.dataset.y; AN.yrOpen = AN.yrOpen === y ? '' : y; AN.yrAnim = AN.yrOpen; render(); },
    anYrView: el => { AN.yrView = el.dataset.v; render(); },
    anDay: el => anDrill('day', el.dataset.d),
    anFocus: el => { const c = el.dataset.c; AN.sel = [c]; closeModal(); render(); toast('Showing only ' + anCat(c).name); },
    anToActivity: () => { const a = AN.dd; if (!a) return; const mk = a.from.slice(0, 7); UI.fCat = a.cat || ''; UI.q = a.q || ''; UI.fMem = a.mem || ''; UI.fMonth = a.from === mk + '-01' && a.to.slice(0, 7) === mk ? mk : 'all'; closeModal(); location.hash = '#/transactions'; },
    movedMode: el => { LOC.showMoved = el.dataset.v === '1'; persistLoc(); render(); },
    movedTap: () => toast('This one is in Mine now. Swipe left or tap 🔒 to bring it back'),
    hintClose: el => { LOC.hintDone = true; persistLoc(); const h = el.closest('.swipe-hint'); if (h) { h.classList.add('bye'); setTimeout(render, 260); } else render(); },
    mineMode: el => { UI.mineShared = el.dataset.v === 'all'; render(); },
    close: requestClose,
    cancel: closeModal,
    closeBg: (el, ev) => { if (ev.target === el) requestClose(); },
    tRepeat: el => { readTxForm(); ED.repeat = el.dataset.v; drawTx(); },
    tCash: el => { ED.cash = !ED.cash; el.classList.toggle('on', ED.cash); el.setAttribute('aria-pressed', ED.cash); }, // in place: no re-render, focus stays put
    recPause: el => recEdit(el, r => ({ ...r, paused: !r.paused })),
    recDel: el => { if (confirm('Stop this recurring item? Entries already added stay.')) recEdit(el, r => ({ id: r.id, deleted: true })); },
    summary: () => openSummary(),
    sumCopy: async () => { try { await navigator.clipboard.writeText(UI.sumText || ''); toast('Summary copied'); } catch (_) { toast('Could not copy'); } },
    sumShare: async () => { try { await navigator.share({ title: 'EvenSquare summary', text: UI.sumText }); } catch (_) {} },
    print: () => window.print(),
    demo: () => { const d = Object.values(DB.spaces).find(x => x.demo) || makeDemo(); LOC.activeId = d.id; persistLoc(); location.hash = '#/dashboard'; render(); },
    demoLeave: () => { LOC.activeId = Object.keys(DB.spaces).find(k => !DB.spaces[k].personal && !DB.spaces[k].demo) || null; persistLoc(); render(); },
    demoDelete: () => { const d = space(); if (!d || !d.demo) return; delete DB.spaces[d.id]; (DB.removed ||= {})[d.id] = Date.now(); persist(); ACT.demoLeave(); toast('Sample data removed'); },
    month: el => { viewMonth = shiftMonth(viewMonth, +el.dataset.d); render(); },
    filterMonth: () => { UI.fMonth = viewMonth; UI.fCat = ''; },
    filterCat: el => { UI.fMonth = viewMonth; UI.fCat = el.dataset.c; location.hash = '#/transactions'; },
    clearFilters: () => { UI.q = ''; UI.fMonth = 'all'; UI.fCat = ''; UI.fMem = ''; render(); },
    tKind: el => { readTxForm(); ED.kind = el.dataset.v; if (ED.kind === 'income') ED.category = 'income'; else if (ED.category === 'income') ED.category = 'other'; if (ED.kind === 'transfer' && ED.toMember === ED.paidBy) ED.toMember = members(space()).find(m => m.id !== ED.paidBy)?.id; drawTx(); },
    tCat: el => { readTxForm(); ED.category = el.dataset.id; drawTx(); },
    tPayer: el => { readTxForm(); ED.paidBy = el.dataset.id; if (ED.split?.mode === 'personal' && ED.paidBy !== meId(space())) ED.split.mode = 'equal'; if (ED.toMember === ED.paidBy) ED.toMember = members(space()).find(m => m.id !== ED.paidBy)?.id; drawTx(); },
    tTo: el => { readTxForm(); ED.toMember = el.dataset.id; drawTx(); },
    tSplit: el => { readTxForm(); ED.split.mode = el.dataset.v; if (ED.split.mode === 'shares') members(space()).forEach(m => { if (ED.split.parts[m.id] === undefined || ED.split.parts[m.id] === '') ED.split.parts[m.id] = 1; }); drawTx(); },
    tSplitMem: el => { readTxForm(); const id = el.dataset.id, a = ED.split.members; ED.split.members = a.includes(id) ? a.filter(x => x !== id) : [...a, id]; drawTx(); },
    tSave: saveTx,
    tDelete: () => { if (!confirm('Delete this transaction?')) return; const id = ED.id; mutate(s => { s.tx[id] = { ...s.tx[id], deleted: true, updatedAt: Date.now() }; }); closeModal(); toast('Deleted'); },
    onAddMember: () => { const d = document.createElement('div'); d.className = 'member-in'; d.innerHTML = '<input class="input" placeholder="Name">'; $('#onMembers').appendChild(d); d.querySelector('input').focus(); },
    onCreate: () => {
      const names = $$('#onMembers input').map(i => i.value.trim()).filter(Boolean);
      if (!names.length) return toast('Enter at least your name');
      const s = newSpace($('#onName').value.trim() || 'Our finances', $('#onCur').value, names);
      DB.spaces[s.id] = s; LOC.activeId = s.id; LOC.me[s.id] = Object.values(s.members)[0].id; persist(); persistLoc();
      location.hash = '#/dashboard'; render(); toast('Space created ✓');
    },
    joinSpace: () => openJoin(),
    signIn: () => openJoin(undefined, true),
    joinConnect: async el => { const id = el.dataset.id || '', si = !!el.dataset.signin; try { await K.sync.connect(true, id ? '#/join/' + id : si ? '#/signin' : '#/dashboard'); closeModal(); render(); openJoin(id || undefined, si); } catch (e) { if (!/Opening/.test(e.message)) toast(e.message); } },
    joinPick: el => joinPick(el.dataset.id),
    install: () => installApp(),
    joinFile: el => { const id = el.dataset.id || ($('#joinCode') && $('#joinCode').value.trim()); if (id) joinFile(id); },
    pickMe: el => { LOC.me[space().id] = el.dataset.id; persistLoc(); closeModal(); render(); toast(`You’re in as ${mem(space(), el.dataset.id).name} ✓`); },
    whoAll: () => openWhoAmI(true),
    joinSwitch: () => { const id = UI.joinId; K.sync.signOut(); setSync('idle'); openJoin(id || undefined); },
    joinAgain: el => joinInvite(el.dataset.id),
    setMe: el => { LOC.me[space().id] = el.dataset.id; persistLoc(); render(); },
    addMember: () => { const name = prompt('Name'); if (!name) return; mutate(s => { const id = uid(); s.members[id] = { id, name: name.trim(), color: MEMBER_VARS[Object.keys(s.members).length % 8], order: Object.keys(s.members).length, updatedAt: Date.now() }; }); },
    delMember: el => { const s = space(), id = el.dataset.id; const used = txs(s).some(t => t.paidBy === id || t.toMember === id); if (!confirm(used ? 'This person has transactions. Hide them from lists? (history is kept)' : 'Remove this person?')) return; mutate(s => { s.members[id] = { ...s.members[id], deleted: true, updatedAt: Date.now() }; }); },
    addCat: () => openCat(null),
    editCat: el => el.dataset.sp === 'personal' ? openCat(DB.spaces.personal && DB.spaces.personal.categories[el.dataset.id], 'personal') : openCat(space().categories[el.dataset.id]),
    peek: () => { UI.peek = !UI.peek; render(); toast(UI.peek ? 'Showing hidden categories' : 'Hidden again'); },
    pickIcon: el => { $('#cIcon').value = el.dataset.v; modalDirty = true; $$('.emoji').forEach(b => b.classList.toggle('on', b === el)); },
    cSave: el => { const name = $('#cName').value.trim(); if (!name) return toast('Name it'); const ic = $('#cIcon').value.trim() || '🏷️', hb = $('#cHide');
      const edit = s => { const id = el.dataset.id || uid(), c = { ...(s.categories[id] || { order: Object.keys(s.categories).length }), id, name, icon: ic, updatedAt: Date.now() }; if (hb) { if (hb.checked) c.hidden = true; else delete c.hidden; } s.categories[id] = c; };
      if (el.dataset.sp === 'personal') { if (!DB.spaces.personal) return; edit(DB.spaces.personal); saved(); } else mutate(edit); closeModal(); },
    cDelete: el => { if (!confirm('Delete category? Its transactions move to Other.')) return; const id = el.dataset.id; (el.dataset.sp === 'personal' ? f => { if (DB.spaces.personal) { f(DB.spaces.personal); saved(); } } : mutate)(s => { const t = Date.now(); s.categories[id] = { ...s.categories[id], deleted: true, updatedAt: t }; Object.values(s.tx).forEach(x => { if (x.category === id) { x.category = 'other'; x.updatedAt = t; } }); }); closeModal(); },
    delRule: el => mutate(s => { s.rules[el.dataset.id] = { ...s.rules[el.dataset.id], deleted: true, updatedAt: Date.now() }; }),
    theme: el => { LOC.theme = el.dataset.v; persistLoc(); applyTheme(); render(); },
    saveClientId: () => { const v = $('#clientIdIn').value.trim(); if (!/apps\.googleusercontent\.com$/.test(v)) return toast('That does not look like a Client ID'); localStorage.setItem('evensquare.clientId', v); render(); },
    syncNow: () => syncNow(true),
    sheetCreate: el => sheetCreate(el),
    sheetSteps: () => sheetSteps(),
    sheetCopy: async () => { try { const t = sheetScript || await loadSheetScript(); await navigator.clipboard.writeText(t); toast('Script copied: paste it in Apps Script'); } catch (_) { toast('Could not copy. Open sheets/Code.gs on the site and copy it from there'); } },
    disconnect: () => { K.sync.disconnect(); setSync('idle'); render(); },
    share: async () => { const email = $('#shareEmail').value.trim(); if (!/@/.test(email)) return toast('Enter an email'); try { await K.sync.share(space().driveFileId, email, inviteLink(space())); toast('Invite sent to ' + email); $('#shareEmail').value = ''; } catch (e) { toast(e.message); } },
    copyInvite: async () => { const url = inviteLink(space()); if (navigator.share) { try { await navigator.share({ title: 'Join me on EvenSquare', text: 'Our shared finances on EvenSquare:', url }); } catch (_) {} } else { await navigator.clipboard.writeText(url); toast('Invite link copied'); } },
    backup: () => { const s = space(); download(`evensquare-${s.name.replace(/\W+/g, '-')}-${today()}.json`, JSON.stringify(K.exportable(s), null, 1), 'application/json'); },
    restoreBackup: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { let d; try { d = K.clean(JSON.parse(await i.files[0].text())); } catch (_) { throw new Error('Not an EvenSquare backup'); } // A "My spending" file goes into the private space (fixed id), never becomes the active shared space
        const mine = d.personal || d.id === 'personal'; if (mine) { d.id = 'personal'; d.personal = true; }
        if (mine && !sharedSpace()) { toast('Open or join your shared space first, then restore this file'); return; }
        const owner = mine && d.members.me && d.members.me.name, sh = sharedSpace(), myName = sh ? mem(sh, meId(sh)).name : '';
        if (owner && myName && owner.toLowerCase() !== myName.toLowerCase() && !confirm(`This file is ${owner}'s private spending. Add it to My spending on this device (${myName})?`)) return;
        if (!mine && !DB.spaces[d.id] && !Object.values(d.members).some(m => !m.deleted)) { toast('Open this shared space first (join it or sync), then restore this file'); return; }
        if (mine && !DB.spaces.personal && myName && d.members.me) d.members.me = { ...d.members.me, name: myName }; // the private space carries this device's owner name
        const n = Object.values(d.tx).filter(t => !t.deleted).length;
        DB.spaces[d.id] = DB.spaces[d.id] ? mergeKeep(DB.spaces[d.id], d) : d; if (DB.removed) delete DB.removed[d.id];
        if (mine) location.hash = '#/mine'; else LOC.activeId = d.id;
        persist(); persistLoc(); scheduleSync(); render(); toast(mine ? `Restored ${n} items to My spending 🔒` : 'Restored ✓'); } catch (e) { toast(e.message); } }; i.click(); },
    deleteSpace: () => { const s = space(); if (prompt(`Type the space name to delete it from this device:\n${s.name}`) !== s.name) return; delete DB.spaces[s.id]; (DB.removed ||= {})[s.id] = Date.now(); LOC.activeId = Object.keys(DB.spaces).find(k => !DB.spaces[k].personal) || null; persist(); persistLoc(); render(); toast('Deleted from this device (Drive file kept)'); },
    exportCsv: () => { const s = space(); const rows = [['Date', 'Time', 'Kind', 'Merchant', 'Description', 'Category', 'Amount', 'Currency', 'Paid by', 'To', 'Split', ...members(s).map(m => 'Share ' + m.name), 'Original amount', 'Original currency', 'Rate', 'Paid with', 'Note']]; txs(s).forEach(t => { const sh = shares(s, t); rows.push([t.date, t.time || '', t.kind, t.merchant, t.desc, t.category ? cat(s, t.category).name : '', t.amount.toFixed(2), s.currency, mem(s, t.paidBy).name, t.toMember ? mem(s, t.toMember).name : '', t.split?.mode || '', ...members(s).map(m => (sh[m.id] || 0).toFixed(2)), t.origCurrency ? (+t.origAmount).toFixed(2) : '', t.origCurrency || '', t.origCurrency ? (t.rate || (t.amount / t.origAmount)).toFixed(4) : '', t.cash ? 'Cash' : '', t.note || '']); }); download(`evensquare-${today()}.csv`, rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv'); },
    cancelImport: () => { UI.drafts = null; render(); },
    setShowTimes: el => { LOC.showTimes = el.dataset.v === '1'; persistLoc(); render(); },
    setImportOrder: el => { LOC.importOrder = el.dataset.v; persistLoc(); render(); },
    draftMore: () => { UI.draftShow = (UI.draftShow || DRAFT_PAGE) + DRAFT_PAGE; render(); },
    draftChoice: el => { const x = UI.drafts[+el.dataset.i]; setChoice(x, el.dataset.v); x.userSet = true; draftUpdate(+el.dataset.i); },
    draftCash: el => { const x = UI.drafts[+el.dataset.i]; x.cash = !x.cash; draftUpdate(+el.dataset.i); },
    draftFilter: el => { UI.dFilter = el.dataset.v; UI.draftShow = DRAFT_PAGE; render(); },
    draftAll: el => {
      const x = UI.drafts[+el.dataset.i], m = x.merchant.toLowerCase(), same = UI.drafts.filter(y => !y.auto && y.merchant.toLowerCase() === m);
      const label = { shared: 'Shared', personal: 'Personal', skip: 'Skip' }[x.choice];
      if (same.length < 2) return toast('No other rows from this shop');
      if (!confirm(`Set all ${same.length} rows from “${x.merchant}” to ${label}?`)) return;
      same.forEach(y => { setChoice(y, x.choice === 'personal' && y.kind !== 'expense' ? 'shared' : x.choice); y.userSet = true; }); render();
    },
    draftBulk: el => {
      const v = el.dataset.v, list = UI.drafts.filter(y => draftIn(y, UI.dFilter || 'all'));
      if (list.length > 20 && !confirm(`Set all ${list.length} rows in this view to ${{ shared: 'Shared', personal: 'Personal', skip: 'Skip' }[v]}?`)) return;
      list.forEach(y => { setChoice(y, v === 'personal' && y.kind !== 'expense' ? y.choice : v); y.userSet = true; }); render();
    },
    doImport,
    bulkSplit: el => { UI.drafts.forEach(d => { if (d.include && d.kind === 'expense') d.split = el.dataset.v; }); render(); },
    bulkSel: el => { const v = el.dataset.v; UI.drafts.forEach(d => d.include = v === 'all' ? true : v === 'none' ? false : (d.kind === 'expense' && !d.dup && !d.internal)); render(); },
    addPayment: () => { const s = space(), me = meId(s); openTx(null, { kind: 'transfer', category: null, paidBy: me, toMember: members(s).find(m => m.id !== me)?.id }); },
    settleDebt: el => { const s = space(); if (!confirm(`Record that ${mem(s, el.dataset.from).name} paid ${mem(s, el.dataset.to).name} ${fmt(+el.dataset.amt)}?`)) return; mutate(s => { const id = uid(), t = Date.now(); s.tx[id] = { id, kind: 'transfer', date: today(), amount: +el.dataset.amt, merchant: 'Settle up', desc: 'Settle up', currency: s.currency, category: null, paidBy: el.dataset.from, toMember: el.dataset.to, split: null, note: '', source: 'settle', hash: '', createdAt: t, updatedAt: t }; }); toast('Payment recorded ✓'); },
  };
  function recEdit(el, fn) {
    const sp = DB.spaces[el.dataset.sp], r = sp && sp.recurring?.[el.dataset.id]; if (!r) return;
    sp.recurring[r.id] = { ...fn(r), updatedAt: Date.now() };
    if (!sp.recurring[r.id].deleted) runRecurring();
    persist(); scheduleSync(); render();
  }
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

  // a row that just changed look (shared ↔ crossed out) glows softly once
  const flashRow = id => { const r = [...document.querySelectorAll('#main .tx')].find(x => x.dataset.id === id); if (r) r.classList.add('flash'); };
  // soft entrance for a new page: the page and its first list rows ease in, once (later re-renders stay still)
  let pageT;
  function pageIn() {
    const m = $('#main'); m.classList.remove('enter'); void m.offsetWidth; m.classList.add('enter');
    clearTimeout(pageT); pageT = setTimeout(() => m.classList.remove('enter'), 900);
  }
  $('#toast').addEventListener('click', ev => {
    if (!ev.target.closest('.toast-btn') || !toastUndo) return;
    const f = toastUndo; toastUndo = null; clearTimeout(toastT); $('#toast').classList.remove('on'); f();
  });
  // swipe left on a row: shared ↔ My spending. Touch/pen only; vertical scrolling stays native (touch-action: pan-y)
  let swipeEnd = 0, swipeEl = null;
  (() => {
    let g = null;
    const reset = (w, row) => { row.style.transition = ''; row.style.transform = ''; w.classList.remove('drag', 'arm'); w.style.removeProperty('--p'); };
    $('#main').addEventListener('pointerdown', ev => {
      if (ev.pointerType === 'mouse' || !ev.isPrimary) return;
      if (g) { if (g.lock === 'x' && g.w.isConnected) reset(g.w, g.row); g = null; } // lost pointerup/cancel
      const w = ev.target.closest('.tx-sw'); if (!w || ev.target.closest('button') || w.classList.contains('gone')) return;
      g = { w, row: w.querySelector('.tx'), id: ev.pointerId, x: ev.clientX, y: ev.clientY, dx: 0, lock: null, W: w.offsetWidth };
      g.th = Math.min(120, g.W * 0.32);
    });
    $('#main').addEventListener('pointermove', ev => {
      if (!g || ev.pointerId !== g.id) return;
      const dx = ev.clientX - g.x, dy = ev.clientY - g.y;
      if (!g.lock) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        g.lock = dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : 'y';
        if (g.lock === 'y') { g = null; return; }
        g.w.classList.add('drag'); g.row.style.transition = ''; try { g.w.setPointerCapture(g.id); } catch (_) {}
      }
      g.dx = Math.min(0, dx);
      const lim = g.W * 0.55, d = -g.dx > lim ? -(lim + (-g.dx - lim) * 0.25) : g.dx; // rubber band past the limit
      g.row.style.transform = `translateX(${d}px)`;
      g.w.style.setProperty('--p', Math.min(1, -g.dx / g.th).toFixed(3));
      const arm = -g.dx >= g.th;
      if (arm !== g.w.classList.contains('arm')) { g.w.classList.toggle('arm', arm); if (arm && navigator.vibrate) navigator.vibrate(8); }
    });
    const up = ev => {
      if (!g || ev.pointerId !== g.id) return;
      const { w, row, lock, dx, th } = g; g = null;
      if (lock !== 'x') return;
      swipeEnd = Date.now(); swipeEl = w;
      if (ev.type === 'pointerup' && -dx >= th) {
        const act = w.dataset.swipe, id = w.dataset.id, run = act === 'shareBack' ? shareBack : makePersonal;
        if (act === 'ask') { // the row stays: spring back, then ask / take back
          row.style.transition = 'transform .38s cubic-bezier(.34,1.2,.64,1)'; row.style.transform = 'translateX(0)'; w.classList.remove('arm'); w.style.removeProperty('--p');
          setTimeout(() => { if (g?.w !== w) reset(w, row); if (!tapTooSoon(id)) askToggle(id); }, 400);
          return;
        }
        if (route() !== 'mine' && (act === 'shareBack' || showMoved())) { // stays in this list: shared ↔ crossed out
          w.classList.add('gone-soft'); row.style.transition = 'transform .38s cubic-bezier(.34,1.2,.64,1)'; row.style.transform = 'translateX(0)';
          setTimeout(() => { run(id); if (w.isConnected) render(); flashRow(id); }, 300);
          return;
        }
        w.classList.add('gone'); w.style.height = w.offsetHeight + 'px';
        row.style.transition = 'transform .28s cubic-bezier(.4,0,.2,1)'; row.style.transform = 'translateX(-104%)';
        setTimeout(() => { w.style.height = '0px'; }, 180);
        setTimeout(() => { run(id); if (w.isConnected) render(); }, 440);
      } else {
        row.style.transition = 'transform .45s cubic-bezier(.34,1.3,.64,1)'; row.style.transform = 'translateX(0)';
        w.classList.remove('arm'); w.style.removeProperty('--p');
        setTimeout(() => { if (!w.classList.contains('drag') || g?.w === w) return; reset(w, row); }, 460);
      }
    };
    $('#main').addEventListener('pointerup', up); $('#main').addEventListener('pointercancel', up);
  })();

  document.addEventListener('click', ev => {
    if (Date.now() - swipeEnd < 400 && swipeEl && swipeEl.contains(ev.target)) { ev.preventDefault(); ev.stopPropagation(); return; }
    const el = ev.target.closest('[data-act]'); if (!el) return;
    const fn = ACT[el.dataset.act]; if (!fn) return;
    if (el.tagName === 'BUTTON' || el.getAttribute('href') === 'javascript:void 0') ev.preventDefault();
    fn(el, ev);
  });
  $('#syncPill').addEventListener('click', () => syncNow(true));
  $('#fab').addEventListener('click', () => openTx(null));
  $('#spaceSelect').addEventListener('change', e => {
    const v = e.target.value;
    if (v === '__new') { LOC.activeId = null; persistLoc(); render(); return; }
    if (v === '__join') { renderShell(); openJoin(); return; }
    LOC.activeId = v; persistLoc(); render(); scheduleSync(0);
  });
  let qT;
  document.addEventListener('input', e => {
    const t = e.target, s = space();
    if (t.closest && t.closest('#modalRoot')) modalDirty = true;
    if (t.id === 'fq') { UI.q = t.value; clearTimeout(qT); qT = setTimeout(() => { const pos = t.selectionStart; render(); const n = $('#fq'); n.focus(); n.setSelectionRange(pos, pos); }, 250); }
    if (t.id === 'tAmt' && ED) { ED.amount = t.value; fxShow(); } // live conversion + per-person preview
    if (t.id === 'tRate' && ED) { ED.rate = t.value === '' ? '' : +t.value; ED.rateManual = true; ED.rateSrc = ''; fxShow(); }
    if (t.classList.contains('d-merch')) UI.drafts[+t.dataset.i].merchant = t.value;
  });
  document.addEventListener('change', e => {
    const t = e.target, s = space();
    if (t.id === 'fMonth') { UI.fMonth = t.value; render(); }
    if (t.id === 'fCat') { UI.fCat = t.value; render(); }
    if (t.id === 'fMem') { UI.fMem = t.value; render(); }
    if (t.id === 'anFrom' || t.id === 'anTo') { if (t.value) { AN[t.id === 'anFrom' ? 'from' : 'to'] = t.value; AN.group = ''; render(); } }
    if (t.id === 'anCmpA' || t.id === 'anCmpB') { AN[t.id === 'anCmpA' ? 'cmpA' : 'cmpB'] = t.value; render(); }
    if (t.id === 'anSame') { AN.same = t.checked; render(); }
    if (t.id === 'anYear') { AN.year = t.value; AN.hmLeft = null; render(); }
    if (t.id === 'fileIn' && t.files.length) handleFiles([...t.files]);
    if (t.id === 'tCur' && ED) { readTxForm(); ED.cur = t.value; ED.rate = ''; ED.rateManual = false; ED.rateSrc = ''; drawTx(); }
    if (t.id === 'tDate' && ED && isForeign(s, ED) && (ED.rateSrc || !ED.rateManual)) { ED.date = t.value || today(); ED.rateManual = false; fxFill(); }
    if (t.id === 'draftPayer') { UI.draftPayer = t.value; if (t.value !== meId(s)) UI.drafts.forEach(x => { if (x.choice === 'personal') setChoice(x, 'shared'); }); markExisting(s, UI.drafts, t.value); applyExisting(UI.drafts); render(); }
    if (t.classList.contains('d-inc')) { UI.drafts[+t.dataset.i].include = t.checked; render(); }
    if (t.classList.contains('d-split')) UI.drafts[+t.dataset.i].split = t.value;
    if (t.classList.contains('d-cat')) { // apply to all rows of the same merchant
      const d = UI.drafts[+t.dataset.i], m = d.merchant.toLowerCase();
      UI.drafts.forEach(x => { if (x.merchant.toLowerCase() === m) { x.category = t.value; x.catChanged = true; } });
      render();
    }
    if (t.classList.contains('rate-in')) { const v = +t.value; mutate(s => { s.rates = { ...(s.rates || {}), [t.dataset.cur]: v }; s.settingsUpdatedAt = Date.now(); }); }
    if (t.id === 'setName' && t.value.trim()) mutate(s => { s.name = t.value.trim(); s.settingsUpdatedAt = Date.now(); });
    if (t.id === 'setCur') mutate(s => { s.currency = t.value; s.settingsUpdatedAt = Date.now(); });
    if (t.classList.contains('m-name') && t.value.trim()) mutate(s => { s.members[t.dataset.id] = { ...s.members[t.dataset.id], name: t.value.trim(), updatedAt: Date.now() }; });
  });
  // drag & drop
  document.addEventListener('dragover', e => { const d = $('#drop'); if (!d) return; e.preventDefault(); d.classList.add('over'); });
  document.addEventListener('dragleave', e => { const d = $('#drop'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('over'); });
  document.addEventListener('drop', e => { const d = $('#drop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); if (e.dataTransfer.files.length) handleFiles([...e.dataTransfer.files]); });
  // tooltips for HTML bars
  const tipEl = $('#tip');
  document.addEventListener('mousemove', e => { const el = e.target.closest('[data-tip]'); if (!el) { tipEl.style.opacity = 0; return; } tipEl.textContent = el.dataset.tip; tipEl.style.opacity = 1; tipEl.style.left = Math.min(e.clientX + 14, innerWidth - tipEl.offsetWidth - 8) + 'px'; tipEl.style.top = (e.clientY + 14) + 'px'; });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#modalRoot').children.length) { requestClose(); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { if (e.key === 'Enter' && document.activeElement.id === 'tAmt') saveTx(); if (e.key === 'Enter' && document.activeElement.id === 'askNote') { const b = $('[data-act="askSend"]'); if (b) askSend(b.dataset.id); } return; }
    if (e.key === 'n' && space() && !$('#modalRoot').children.length) { e.preventDefault(); openTx(null); }
  });
  window.addEventListener('hashchange', e => {
    // back button / a link while a form has typed input: ask, and stay on the form if they want to keep it
    if (modalHasEdits() && !confirm(DISCARD)) { history.replaceState(null, '', e.oldURL); return; }
    closeModal(); render(); window.scrollTo(0, 0); pageIn();
  });
  window.addEventListener('beforeunload', e => { if (modalHasEdits() || UI.drafts) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('focus', () => scheduleSync(0));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(0); });
  setInterval(() => { if (document.visibilityState !== 'visible') return; if (loaded && runRecurring()) softRender(); scheduleSync(0); }, 60000);

  function applyTheme() { const t = LOC.theme || 'auto'; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t; }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render());

  // ---------- boot ----------
  applyTheme();
  const booted = (async () => {
    try { DB = await loadDB(); }
    catch (e) { console.error('Could not load saved data', e); useIDB = false; try { DB = JSON.parse(localStorage.getItem(STORE)) || { spaces: {} }; } catch (_) { DB = { spaces: {} }; } DB.spaces = DB.spaces || {}; toast('Could not open saved data on this device'); }
    loaded = true;
    if (!sharedSpace()) LOC.activeId = Object.keys(DB.spaces).find(k => !DB.spaces[k].personal) || null;
    Object.values(DB.spaces).filter(x => !x.personal && LOC.me[x.id]).forEach(sh => {
      Object.values(sh.tx).filter(t => !t.deleted && t.kind === 'expense' && t.split?.mode === 'personal' && t.paidBy === LOC.me[sh.id]).forEach(t => moveToPersonal(sh, t.id));
    });
    runRecurring();
    persist();
    render(); pageIn();
    { const ae = sessionStorage.getItem('evensquare.authError'); if (ae) { sessionStorage.removeItem('evensquare.authError'); toast(ae); } }
  })();
  // the sign-in code is swapped for tokens in the background after a redirect (sync.js) → sync once it lands
  // takeAuth() hands each result over once, even if it landed before this listener existed
  const onAuth = () => booted.then(() => {
    const d = K.sync.takeAuth(); if (!d) return;
    if (d.error) { toast(d.error); setSync('idle'); return; }
    const jm = location.hash.match(/^#\/join\/([-\w]{20,})/);
    if (UI.joinBusy) { /* an invite is already opening: leave its screens alone */ }
    else if ($('#modalRoot').children.length && UI.joinId !== undefined) { const id = UI.joinId; closeModal(); openJoin(id || undefined); } else if (!jm) softRender();
    syncNow(false);
  });
  window.addEventListener('evensquare:auth', onAuth); onAuth();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  // reconnect silently once the page and Google's script are loaded (refresh token, or Google's own silent sign-in)
  const reconnect = () => booted.then(() => { if (K.sync.configured() && K.sync.wasConnected()) setTimeout(() => K.sync.connect(false).then(() => syncNow(false)).catch(() => setSync('idle')), 800); });
  if (document.readyState === 'complete') reconnect(); else window.addEventListener('load', reconnect);
  K.debug = { DB: () => DB, shares, balances, settleUp, occurrence, runRecurring };
})();
