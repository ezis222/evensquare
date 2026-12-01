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
  const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (typeof f === 'string' ? x[f] : f(x)), 0);
  const fmt = (n, cur) => { cur = cur || (space() && space().currency) || 'CHF'; try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(n || 0); } catch (_) { return cur + ' ' + (n || 0).toFixed(2); } };
  const fmt0 = (n, cur) => { cur = cur || space().currency; try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n || 0); } catch (_) { return Math.round(n) + ''; } };
  const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let toastT;
  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); };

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
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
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
  const COLS = ['members', 'categories', 'rules', 'tx'];

  // ---------- store ----------
  const STORE = 'evensquare.v1', LOCAL = 'evensquare.local';
  let DB, LOC;
  try { DB = JSON.parse(localStorage.getItem(STORE)) || { spaces: {} }; } catch (_) { DB = { spaces: {} }; }
  try { LOC = JSON.parse(localStorage.getItem(LOCAL)) || {}; } catch (_) { LOC = {}; }
  LOC.me = LOC.me || {};
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(DB)); } catch (e) { toast('Storage full — export a backup'); } };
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
      DB.spaces.personal = p; persist();
    }
    return p || null;
  }
  // Move an expense out of a shared space into the private space (shared file keeps only a bare tombstone)
  function moveToPersonal(sh, id) {
    const t = sh.tx[id], p = personal(true), now = Date.now();
    p.tx[id] = { ...t, paidBy: 'me', toMember: null, split: { mode: 'personal', members: ['me'], parts: {} }, fromSpace: sh.id, updatedAt: now };
    sh.tx[id] = { id, deleted: true, updatedAt: now };
  }
  function moveToShared(p, id) {
    const t = p.tx[id], sh = (DB.spaces[t.fromSpace] && !DB.spaces[t.fromSpace].personal) ? DB.spaces[t.fromSpace] : sharedSpace();
    if (!sh) return false;
    const now = Date.now(), { fromSpace, ...rest } = t;
    sh.tx[id] = { ...rest, paidBy: meId(sh), split: { mode: 'equal', members: members(sh).map(m => m.id), parts: {} }, updatedAt: now };
    p.tx[id] = { id, deleted: true, updatedAt: now };
    return true;
  }
  function mutate(fn) { const s = space(); fn(s); persist(); scheduleSync(); render(); }

  function newSpace(name, currency, names) {
    const t = Date.now();
    const s = { id: uid(), name, currency, rates: {}, settingsUpdatedAt: t, createdAt: t, members: {}, categories: {}, rules: {}, tx: {}, driveFileId: null };
    names.forEach((n, i) => { const id = uid(); s.members[id] = { id, name: n, color: MEMBER_VARS[i % 8], order: i, updatedAt: t }; });
    DEFAULT_CATEGORIES.forEach(([id, name, icon], i) => { s.categories[id] = { id, name, icon, order: i, updatedAt: t }; });
    return s;
  }

  // ---------- model ----------
  const members = s => Object.values(s.members).filter(m => !m.deleted).sort((a, b) => a.order - b.order);
  const allMembers = s => Object.values(s.members).sort((a, b) => a.order - b.order);
  const cats = s => Object.values(s.categories).filter(c => !c.deleted).sort((a, b) => a.order - b.order);
  const cat = (s, id) => s.categories[id] || { name: 'Other', icon: '📦' };
  const mem = (s, id) => s.members[id] || { name: '?', color: '--muted' };
  const txs = s => Object.values(s.tx).filter(t => !t.deleted).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const meId = s => { const id = LOC.me[s.id]; return id && s.members[id] ? id : members(s)[0]?.id; };
  const mColor = m => `var(${m.color || '--s1'})`;
  const avatar = (m, sm) => `<span class="avatar${sm ? ' sm' : ''}" style="background:${mColor(m)}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`;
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

  // ---------- sync orchestration ----------
  let syncTimer = null, syncSt = { st: 'off', msg: '' };
  function setSync(st, msg = '') { syncSt = { st, msg }; renderPill(); }
  function scheduleSync(delay = 2500) {
    const s = space();
    if (!s || !K.sync.configured() || !K.sync.hasToken()) { renderPill(); return; }
    clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(false), delay);
  }
  async function syncNow(interactive) {
    if (!sharedSpace()) return;
    if (!K.sync.configured()) { if (interactive) { location.hash = '#/settings'; toast('Add your Google Client ID first'); } return; }
    try {
      if (!K.sync.hasToken()) { if (!interactive) return setSync('idle'); await K.sync.connect(true); }
      setSync('busy');
      let again = false;
      for (const id of Object.keys(DB.spaces)) {
        let s = DB.spaces[id];
        if (s.personal && !s.driveFileId) { const f = await K.sync.findPersonal(); if (f) s = { ...s, driveFileId: f }; }
        const res = await K.sync.syncSpace(s);
        const cur = DB.spaces[id] || s;
        const { merged, localHadNewer } = K.mergeSpaces(cur, res);
        merged.driveFileId = res.driveFileId; merged.lastSyncedAt = res.lastSyncedAt; merged.personal = cur.personal || res.personal;
        DB.spaces[id] = merged; if (localHadNewer) again = true;
      }
      persist(); setSync('ok');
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
    else if (K.sync.hasToken()) { dot = 'ok'; txt = s && s.lastSyncedAt ? 'Synced ' + new Date(s.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Connected'; }
    else { txt = K.sync.wasConnected() ? 'Tap to sync with Drive' : 'Connect Google Drive'; }
    p.innerHTML = `<span class="dot ${dot}"></span>${icon('cloud')}<span>${esc(txt)}</span>`;
    p.title = syncSt.msg || '';
  }

  // ---------- routing & shell ----------
  const VIEWS = [['dashboard', 'Shared', 'home'], ['mine', 'My spending', 'lock'], ['transactions', 'Transactions', 'list'], ['import', 'Import', 'upload'], ['settle', 'Settle up', 'scale'], ['settings', 'Settings', 'settings']];
  const route = () => (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
  let viewMonth = thisMonth();
  let charts = [];
  const UI = { q: '', fMonth: 'all', fCat: '', fMem: '', drafts: null, draftPayer: null, importNote: '' };

  function renderShell() {
    const r = route();
    $('#nav').innerHTML = VIEWS.map(([id, label, ic]) => `<a href="#/${id}" class="${r === id ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`).join('');
    const tab = (id, label, ic) => `<a href="#/${id}" class="${r === id ? 'on' : ''}">${icon(ic)}${label}</a>`;
    $('#tabbar').innerHTML = tab('dashboard', 'Shared', 'home') + tab('mine', 'Mine', 'lock') + `<a data-act="add" href="javascript:void 0"><span class="add">${icon('plus')}</span></a>` + tab('transactions', 'Activity', 'list') + tab('settle', 'Settle', 'scale') + tab('settings', 'Settings', 'settings');
    const ss = Object.values(DB.spaces).filter(x => !x.personal);
    $('#spaceSelect').innerHTML = ss.map(s => `<option value="${s.id}" ${s.id === LOC.activeId ? 'selected' : ''}>${esc(s.name)}</option>`).join('') + '<option value="__new">+ New space…</option><option value="__join">⇄ Join shared space…</option>';
    $('#fab').innerHTML = icon('plus');
    $('#fab').style.display = space() ? '' : 'none';
    $('.sidebar').style.visibility = space() ? '' : 'hidden';
    $('#tabbar').style.display = space() ? '' : 'none';
    renderPill();
  }

  function render() {
    charts.forEach(c => c.destroy()); charts = [];
    // invite link: #/join/<driveFileId>
    const jm = location.hash.match(/^#\/join\/([-\w]{20,})/);
    if (jm) { history.replaceState(null, '', location.pathname + location.search + '#/dashboard'); render(); openJoin(jm[1]); return; }
    renderShell();
    const s = space(), m = $('#main');
    if (!s || !sharedSpace()) { m.innerHTML = vOnboarding(); return; }
    const r = route();
    const fn = { mine: vMine, dashboard: vDashboard, transactions: vTransactions, import: vImport, settle: vSettle, settings: vSettings }[r] || vDashboard;
    m.innerHTML = fn(s);
    if (r === 'dashboard' || r === 'settle' || r === 'mine') requestAnimationFrame(() => drawCharts(s));
  }
  function softRender() { const a = document.activeElement; if (a && $('#main').contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { renderShell(); return; } if ($('#modalRoot').children.length) { renderShell(); return; } render(); }

  // ---------- views ----------
  function vOnboarding() {
    return `<div class="onb">
      <img class="logo" src="icon.svg" alt="">
      <h1 style="margin:18px 0 6px">Money, together.</h1>
      <p class="muted" style="margin:0 0 24px">EvenSquare keeps shared spending simple: add or import expenses, see who owes whom each month, settle up in one tap. Your data stays on your devices and your own Google Drive.</p>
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
        <button class="btn" data-act="joinSpace">${icon('share')} Join a shared space</button>
        <button class="btn" data-act="restoreBackup">${icon('file')} Restore backup</button>
        ${K.sync.standalone() ? '' : `<button class="btn" data-act="install">${icon('download')} Install app</button>`}
      </div>
    </div>`;
  }

  function monthSwitch() {
    return `<div class="month-switch"><button class="btn icon sm" data-act="month" data-d="-1" aria-label="Previous month">${icon('left')}</button><b>${monthLabel(viewMonth)}</b><button class="btn icon sm" data-act="month" data-d="1" aria-label="Next month">${icon('right')}</button></div>`;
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
    const byCat = {}; exp.forEach(t => byCat[t.category] = (byCat[t.category] || 0) + t.amount);
    const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const top = catRows[0];
    const delta = prevTotal ? (total - prevTotal) / prevTotal * 100 : null;
    const monthDebts = settleUp(balances(s, monthTx.filter(t => t.kind === 'expense')));

    const hero = !multi
      ? `<div class="label">${monthLabel(viewMonth)}</div><div class="big">${fmt(total)} spent</div><div style="opacity:.8">${income ? fmt(income) + ' income · ' : ''}${exp.length} expenses</div>`
      : debts.length
        ? `<div class="label">Overall balance</div><div class="debts">${debts.map(d => `<div class="big" style="font-size:${debts.length > 1 ? 24 : 34}px">${debtText(s, d)} <span class="num">${fmt(d.amount)}</span></div>`).join('')}</div>
           <div class="row" style="margin-top:14px"><a class="btn sm" href="#/settle">Settle up ${icon('arrow')}</a></div>`
        : `<div class="label">Overall balance</div><div class="big">All square ✨</div><div style="opacity:.8">Nobody owes anything right now.</div>`;

    const maxCat = top ? top[1] : 1;
    const paidRows = ms.map(m => { const paid = sum(exp.filter(t => t.paidBy === m.id), 'amount'); const share = sum(exp, t => shares(s, t)[m.id] || 0); return { m, paid, share }; });
    const maxPS = Math.max(1, ...paidRows.map(r => Math.max(r.paid, r.share)));

    return `
      <div class="page-head"><div><h1>${esc(s.name)}</h1><div class="sub">${ms.map(m => esc(m.name)).join(' · ')}</div></div>${monthSwitch()}</div>
      <div class="grid g-3-2" style="margin-bottom:16px">
        <div class="card hero">${hero}</div>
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
        <div class="card"><div class="card-h"><h3>Month by month</h3></div>${monthTable(s)}</div>
        <div class="card"><div class="card-h"><h3>Recent</h3><a class="btn sm" href="#/transactions">All</a></div><div class="tx-list">${all.slice(0, 10).map(t => txRow(s, t)).join('') || emptyState('✨', 'Nothing yet — add your first expense.', true)}</div></div>
      </div>`;
  }
  function mineItems(p) {
    const out = txs(p).filter(t => t.kind === 'expense').map(t => ({ date: t.date, amount: t.amount, category: t.category, src: 'p' }));
    Object.values(DB.spaces).filter(x => !x.personal).forEach(sh => { const me = meId(sh); txs(sh).filter(t => t.kind === 'expense').forEach(t => { const v = shares(sh, t)[me] || 0; if (v > 0.004) out.push({ date: t.date, amount: v, category: t.category, src: 's' }); }); });
    return out;
  }
  const catAny = (p, id) => p.categories[id] || sharedSpace()?.categories[id] || { name: 'Other', icon: '📦' };
  function vMine(p) {
    const all = UI.mineShared === false ? mineItems(p).filter(x => x.src === 'p') : mineItems(p);
    const incl = UI.mineShared !== false;
    const month = all.filter(x => x.date.startsWith(viewMonth));
    const total = sum(month, 'amount'), pers = sum(month.filter(x => x.src === 'p'), 'amount'), shr = sum(month.filter(x => x.src === 's'), 'amount');
    const prev = sum(all.filter(x => x.date.startsWith(shiftMonth(viewMonth, -1))), 'amount');
    const delta = prev ? (total - prev) / prev * 100 : null;
    const byCat = {}; month.forEach(x => byCat[x.category] = (byCat[x.category] || 0) + x.amount);
    const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]), maxCat = catRows[0] ? catRows[0][1] : 1;
    const months = Array.from({ length: 12 }, (_, i) => shiftMonth(viewMonth, i - 11));
    UI.mineSeries = { months, p: months.map(mk => sum(all.filter(x => x.src === 'p' && x.date.startsWith(mk)), 'amount')), s: incl ? months.map(mk => sum(all.filter(x => x.src === 's' && x.date.startsWith(mk)), 'amount')) : null };
    const list = txs(p).filter(t => t.date.startsWith(viewMonth));
    return `<div class="page-head"><div><h1>My spending</h1><div class="sub">🔒 Private — only you see this, on your devices. ${esc(members(p)[0].name)}</div></div>${monthSwitch()}</div>
      <div class="grid g-3-2" style="margin-bottom:16px">
        <div class="card hero"><div class="label">${incl ? 'Everything I spent' : 'Personal spending'} · ${monthLabel(viewMonth)}</div><div class="big">${fmt(total)}</div>
          <div style="opacity:.8">${fmt(pers)} personal${incl ? ` · ${fmt(shr)} my share of shared` : ''}</div></div>
        <div class="card"><div class="card-h"><h3>Show</h3></div><div class="seg"><button data-act="mineMode" data-v="all" class="${incl ? 'on' : ''}">Personal + my share</button><button data-act="mineMode" data-v="p" class="${incl ? '' : 'on'}">Personal only</button></div>
          <p class="muted small" style="margin:12px 0 0">Personal items live in a private file in your own Google Drive — never in the shared one. Tap <b>Make personal</b> on any shared expense you paid to move it here.</p></div>
      </div>
      <div class="grid g-4" style="margin-bottom:16px">
        <div class="card kpi"><div class="label">Personal</div><div class="value">${fmt0(pers)}</div><div class="delta muted">${month.filter(x => x.src === 'p').length} items</div></div>
        <div class="card kpi"><div class="label">My share of shared</div><div class="value">${incl ? fmt0(shr) : '—'}</div><div class="delta muted">${incl ? 'from shared spaces' : 'hidden'}</div></div>
        <div class="card kpi"><div class="label">vs last month</div><div class="value">${delta == null ? '—' : (delta > 0 ? '+' : '') + delta.toFixed(0) + '%'}</div><div class="delta ${delta == null ? 'muted' : delta > 0 ? 'bad' : 'good'}">${prev ? fmt0(prev) + ' last month' : 'No data last month'}</div></div>
        <div class="card kpi"><div class="label">Top category</div><div class="value" style="font-size:22px">${catRows[0] ? catAny(p, catRows[0][0]).icon + ' ' + esc(catAny(p, catRows[0][0]).name) : '—'}</div><div class="delta muted">${catRows[0] ? fmt(catRows[0][1]) : ''}</div></div>
      </div>
      <div class="grid g-2" style="margin-bottom:16px">
        <div class="card"><div class="card-h"><h3>Where my money went</h3></div>
          ${catRows.length ? `<div class="hbars">${catRows.slice(0, 9).map(([c, v]) => `<div class="hbar" data-tip="${esc(catAny(p, c).name)}: ${fmt(v)} · ${Math.round(v / total * 100)}%"><span class="n">${catAny(p, c).icon} ${esc(catAny(p, c).name)}</span><span class="track"><span class="fill" style="display:block;width:${(v / maxCat * 100).toFixed(1)}%"></span></span><span class="v">${fmt0(v)}</span></div>`).join('')}</div>` : `<div class="empty"><div class="e-ic">🔒</div>Nothing this month.</div>`}</div>
        <div class="card"><div class="card-h"><h3>Last 12 months</h3><div class="legend"><span><i style="background:var(--s1)"></i>Personal</span>${incl ? '<span><i style="background:var(--s3)"></i>My share of shared</span>' : ''}</div></div>
          <div class="chart-box"><canvas id="chMine" aria-label="My spending, last 12 months"></canvas></div></div>
      </div>
      <div class="card"><div class="card-h"><h3>Personal items · ${monthLabel(viewMonth, true)}</h3><button class="btn sm primary" data-act="add">${icon('plus')} Add personal</button></div>
        <div class="tx-list">${list.map(t => txRow(p, t)).join('') || '<p class="muted">No personal items this month.</p>'}</div></div>`;
  }
  const daysIn = mk => { const [y, m] = mk.split('-').map(Number); const full = new Date(y, m, 0).getDate(); return mk === thisMonth() ? new Date().getDate() : full; };
  const emptyState = (e, t, btn) => `<div class="empty"><div class="e-ic">${e}</div><div>${t}</div>${btn ? `<div class="row" style="justify-content:center;margin-top:12px"><button class="btn primary sm" data-act="add">${icon('plus')} Add expense</button><a class="btn sm" href="#/import">${icon('upload')} Import statement</a></div>` : ''}</div>`;

  function monthTable(s) {
    const all = txs(s), ms = members(s), multi = ms.length > 1;
    const months = [...new Set(all.map(t => t.date.slice(0, 7)))].sort().reverse().slice(0, 12);
    if (!months.length) return '<p class="muted">No data yet.</p>';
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
    const c = t.kind === 'transfer' ? { icon: '⇄', name: 'Payment' } : cat(s, t.category);
    const payer = mem(s, t.paidBy), multi = members(s).length > 1, me = meId(s);
    let meta = `<span>${esc(c.name)}</span>`;
    if (multi) {
      if (t.kind === 'transfer') meta = `<span>${esc(payer.name)} → ${esc(mem(s, t.toMember).name)}</span>`;
      else meta += ` · ${avatar(payer, 1)} <span>${esc(payer.name)}</span>`;
      if (t.kind === 'expense') { const md = t.split?.mode; meta += md && !['equal', 'personal'].includes(md) ? ' <span class="tag">Custom split</span>' : ''; }
    }
    if (t.kind === 'income') meta += ' <span class="tag good">Income</span>';
    if (t.origCurrency && t.origCurrency !== s.currency) meta += ` <span class="tag">${esc(t.origCurrency)} ${(+t.origAmount).toFixed(2)}</span>`;
    const myS = t.kind === 'expense' && multi ? shares(s, t)[me] || 0 : null;
    const sign = t.kind === 'income' ? '+' : '';
    const pers = t.split?.mode === 'personal';
    let tg = '<span></span>';
    if (s.personal && t.kind === 'expense' && sharedSpace()) tg = `<button class="split-tg personal" data-act="shareBack" data-id="${t.id}" title="Move back to the shared space (split equally)">🔒 Private · Share</button>`;
    else if (multi && t.kind === 'expense' && t.paidBy === me && !pers) tg = `<button class="split-tg" data-act="toggleSplit" data-id="${t.id}" title="Make personal: moves it to My spending, private to you">👥 Shared · Make personal</button>`;
    else if (multi && t.kind === 'expense' && pers) tg = '<span class="tag">Personal</span>';
    return `<div class="tx" data-act="edit" data-id="${t.id}"><div class="ic">${c.icon}</div><div style="min-width:0"><div class="t">${esc(t.merchant || t.desc || c.name)}</div><div class="m">${meta}</div></div>
      ${tg}<div class="a ${t.kind === 'income' ? 'good' : ''}">${sign}${fmt(t.amount)}${myS != null ? `<small>you ${fmt(myS)}</small>` : ''}</div></div>`;
  }

  function vTransactions(s) {
    const q = UI.q.toLowerCase();
    const months = [...new Set(txs(s).map(t => t.date.slice(0, 7)))].sort().reverse();
    let list = txs(s).filter(t => (UI.fMonth === 'all' || t.date.startsWith(UI.fMonth)) && (!UI.fCat || t.category === UI.fCat) && (!UI.fMem || t.paidBy === UI.fMem || t.toMember === UI.fMem) && (!q || ((t.merchant || '') + ' ' + (t.desc || '') + ' ' + (t.note || '') + ' ' + t.amount).toLowerCase().includes(q)));
    const total = sum(list.filter(t => t.kind === 'expense'), 'amount');
    const groups = {}; list.slice(0, 600).forEach(t => (groups[t.date] = groups[t.date] || []).push(t));
    return `<div class="page-head"><div><h1>Transactions</h1><div class="sub">${list.length} items · ${fmt(total)} spent</div></div>
        <div class="row"><button class="btn hide-m" data-act="exportCsv">${icon('download')} CSV</button><a class="btn" href="#/import">${icon('upload')} Import</a><button class="btn primary" data-act="add">${icon('plus')} Add</button></div></div>
      <div class="card" style="margin-bottom:16px;padding:14px"><div class="row">
        <div style="position:relative;flex:1;min-width:180px"><input class="input" id="fq" placeholder="Search merchant, note, amount…" value="${esc(UI.q)}" style="padding-left:36px"><span style="position:absolute;left:10px;top:10px;color:var(--muted)">${icon('search')}</span></div>
        <select class="input" id="fMonth" style="width:auto"><option value="all">All months</option>${months.map(m => `<option value="${m}" ${UI.fMonth === m ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
        <select class="input" id="fCat" style="width:auto"><option value="">All categories</option>${cats(s).map(c => `<option value="${c.id}" ${UI.fCat === c.id ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('')}</select>
        ${members(s).length > 1 ? `<select class="input" id="fMem" style="width:auto"><option value="">Everyone</option>${members(s).map(m => `<option value="${m.id}" ${UI.fMem === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>` : ''}
        ${UI.q || UI.fMonth !== 'all' || UI.fCat || UI.fMem ? `<button class="btn sm" data-act="clearFilters">Clear</button>` : ''}
      </div></div>
      <div class="card">${list.length ? `<div class="tx-list">${Object.entries(groups).map(([d, ts]) => `<div class="tx-day">${dayLabel(d)}</div>${ts.map(t => txRow(s, t)).join('')}`).join('')}</div>${list.length > 600 ? '<p class="muted small">Showing first 600 — narrow the filters.</p>' : ''}` : emptyState('🔍', txs(s).length ? 'No matches.' : 'No transactions yet.', !txs(s).length)}</div>`;
  }

  function vImport(s) {
    const ms = members(s), multi = ms.length > 1;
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
    const d = UI.drafts, sel = d.filter(x => x.include);
    const foreign = [...new Set(d.filter(x => x.currency && x.currency !== s.currency).map(x => x.currency))];
    const conv = x => x.currency && x.currency !== s.currency ? x.amount * (+s.rates?.[x.currency] || 0) : x.amount;
    const totalSel = sum(sel.filter(x => x.kind === 'expense'), conv);
    const counts = { dup: d.filter(x => x.dup).length, internal: d.filter(x => x.internal).length, inc: d.filter(x => x.kind === 'income').length, pdf: d.some(x => x.fromPdf) };
    return `<div class="page-head"><div><h1>Review import</h1><div class="sub">${d.length} rows from ${esc([...new Set(d.map(x => x.bank))].join(', '))}. Unticked: ${counts.dup} duplicates, ${counts.internal} transfers/top-ups, ${counts.inc} incoming.</div></div>
        <div class="row"><button class="btn" data-act="cancelImport">Cancel</button><button class="btn primary" data-act="doImport" ${sel.length ? '' : 'disabled'}>${icon('check')} Import ${sel.length} · ${fmt(totalSel)}</button></div></div>
      ${counts.pdf ? `<div class="card" style="margin-bottom:12px;background:var(--warn-soft);border-color:transparent"><b>PDF import is best-effort.</b> Please check amounts and signs — CSV/Excel exports are more reliable.</div>` : ''}
      <div class="card" style="margin-bottom:12px"><div class="row" style="gap:18px">
        ${multi ? `<label class="field"><span>Paid by (whose account is this?)</span><select class="input" id="draftPayer">${ms.map(m => `<option value="${m.id}" ${UI.draftPayer === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
        <div class="field"><span>Set all selected to</span><div class="seg"><button data-act="bulkSplit" data-v="equal">Shared</button><button data-act="bulkSplit" data-v="personal">Personal</button></div></div>` : ''}
        <div class="field"><span>Select</span><div class="seg"><button data-act="bulkSel" data-v="exp">Expenses</button><button data-act="bulkSel" data-v="all">All</button><button data-act="bulkSel" data-v="none">None</button></div></div>
        ${foreign.map(c => `<label class="field"><span>1 ${c} = ? ${s.currency}</span><input class="input rate-in" data-cur="${c}" type="number" step="0.0001" value="${s.rates?.[c] || ''}" placeholder="rate" style="width:120px"></label>`).join('')}
      </div></div>
      <div class="card" style="padding:8px"><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Date</th><th>Merchant</th><th class="r">Amount</th><th>Category</th>${multi ? '<th>Split</th>' : ''}<th></th></tr></thead><tbody>
      ${d.map((x, i) => `<tr class="${x.include ? '' : 'off'}"><td><input type="checkbox" data-i="${i}" class="d-inc" ${x.include ? 'checked' : ''}></td><td class="num small" style="white-space:nowrap">${x.date}</td>
        <td style="min-width:180px"><input class="input d-merch" data-i="${i}" value="${esc(x.merchant)}" title="${esc(x.desc)}"></td>
        <td class="r ${x.kind === 'income' ? 'good' : ''}" style="white-space:nowrap">${x.kind === 'income' ? '+' : ''}${fmt(x.amount, x.currency || s.currency)}</td>
        <td><select class="input d-cat" data-i="${i}">${cats(s).map(c => `<option value="${c.id}" ${x.category === c.id ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('')}</select></td>
        ${multi ? `<td><select class="input d-split" data-i="${i}" ${x.kind === 'income' ? 'disabled' : ''}><option value="equal" ${x.split === 'equal' ? 'selected' : ''}>Shared</option><option value="personal" ${x.split === 'personal' ? 'selected' : ''}>Personal 🔒</option></select></td>` : ''}
        <td>${x.dup ? '<span class="tag warn">Duplicate</span>' : ''}${x.internal ? '<span class="tag">Transfer</span>' : ''}${x.kind === 'income' ? '<span class="tag good">In</span>' : ''}</td></tr>`).join('')}
      </tbody></table></div></div>`;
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

      <div class="card"><div class="card-h"><h3>Google Drive sync</h3></div>${syncCard(s)}</div>

      <div class="card"><div class="card-h"><h3>Categories</h3><button class="btn sm" data-act="addCat">${icon('plus')} Add</button></div>
        <div class="chips">${cats(s).map(c => `<button class="chip" data-act="editCat" data-id="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}</div></div>

      <div class="card"><div class="card-h"><h3>Learned rules</h3><span class="muted small">${rules.length}</span></div>
        ${rules.length ? `<div style="max-height:260px;overflow:auto">${rules.map(r => `<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)"><span>“${esc(r.match)}” → ${cat(s, r.category).icon} ${esc(cat(s, r.category).name)}</span><button class="btn icon sm" data-act="delRule" data-id="${r.id}">${icon('x')}</button></div>`).join('')}</div>` : '<p class="muted small" style="margin:0">When you change a category, EvenSquare remembers it for next imports.</p>'}</div>

      <div class="card"><div class="card-h"><h3>Backup & data</h3></div><div class="row">
        <button class="btn" data-act="backup">${icon('download')} Export backup</button><button class="btn" data-act="restoreBackup">${icon('file')} Restore</button>
        <button class="btn danger" data-act="deleteSpace">${icon('trash')} Delete space</button></div>
        <div class="row" style="margin-top:10px;justify-content:space-between">${K.sync.standalone() ? '<span class="muted small">Installed as an app ✓</span>' : `<button class="btn sm" data-act="install">${icon('download')} Install app</button>`}<a class="muted small" href="privacy.html">Privacy</a></div></div>
    </div>`;
  }
  function syncCard(s) {
    if (!K.sync.configured()) return `<p class="small muted" style="margin-top:0">Sync uses your own Google Drive. One-time setup by whoever hosts EvenSquare: create an OAuth Client ID (see README) and put it in <code>config.js</code> — or paste it here for this device.</p>
      <div class="row"><input class="input" id="clientIdIn" placeholder="xxxx.apps.googleusercontent.com" style="flex:1"><button class="btn primary" data-act="saveClientId">Save</button></div>`;
    const on = K.sync.hasToken();
    return `<div style="display:flex;flex-direction:column;gap:12px">
      <div class="row" style="justify-content:space-between"><span>${on ? `<span class="tag good">Connected</span> ${esc(K.sync.email)}` : '<span class="tag">Not connected</span>'}</span>
        <div class="row">${on ? `<button class="btn sm" data-act="syncNow">Sync now</button><button class="btn sm" data-act="disconnect">Disconnect</button>` : `<button class="btn primary sm" data-act="syncNow">${icon('cloud')} Connect Google Drive</button>`}</div></div>
      ${s.driveFileId ? `<div class="field"><span>Invite someone (they get edit access to this space's file)</span><div class="row"><input class="input" id="shareEmail" type="email" placeholder="partner@gmail.com" style="flex:1"><button class="btn" data-act="share" ${on ? '' : 'disabled'}>${icon('share')} Invite</button></div></div>
        <div class="field"><span>Invite link (send it after inviting their email above)</span><div class="row"><input class="input" readonly value="${esc(inviteLink(s))}" style="flex:1;font-size:12px"><button class="btn sm" data-act="copyInvite">${navigator.share ? 'Share' : 'Copy'}</button></div></div>` :`<p class="small muted" style="margin:0">Connect to create this space's file in your Drive folder “EvenSquare”.</p>`}
      <p class="small muted" style="margin:0">Last sync: ${s.lastSyncedAt ? new Date(s.lastSyncedAt).toLocaleString() : 'never'}${syncSt.msg ? ' · ' + esc(syncSt.msg) : ''}</p></div>`;
  }

  // ---------- charts ----------
  function drawCharts(s) {
    if (!window.Chart) return;
    const ink2 = cssVar('--ink-2'), grid = cssVar('--grid'), surface = cssVar('--surface');
    Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.color = ink2;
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

  // ---------- modals ----------
  function openModal(html, wide) {
    $('#modalRoot').innerHTML = `<div class="modal-bg" data-act="closeBg"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
    const f = $('#modalRoot [autofocus]'); if (f) setTimeout(() => f.focus(), 30);
  }
  const closeModal = () => { $('#modalRoot').innerHTML = ''; };
  let ED = null; // tx being edited

  function openTx(t, preset = {}) {
    const s = space(), ms = members(s), me = meId(s);
    ED = t ? JSON.parse(JSON.stringify(t)) : { id: null, kind: 'expense', date: today(), amount: '', desc: '', merchant: '', category: 'groceries', paidBy: me, toMember: ms.find(m => m.id !== me)?.id, split: { mode: 'equal', members: ms.map(m => m.id), parts: {} }, note: '', ...preset };
    ED.split = ED.split || { mode: 'equal', members: ms.map(m => m.id), parts: {} };
    if (!ED.split.members || !ED.split.members.length) ED.split.members = ms.map(m => m.id);
    ED.split.parts = ED.split.parts || {};
    ED._origCat = ED.category;
    drawTx();
  }
  function drawTx() {
    const s = space(), ms = members(s), multi = ms.length > 1, e = ED;
    const kinds = multi ? [['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Payment']] : [['expense', 'Expense'], ['income', 'Income']];
    const catList = cats(s).filter(c => e.kind === 'income' ? true : c.id !== 'income');
    const sp = e.split;
    let splitBody = '';
    if (e.kind === 'expense' && multi) {
      const amt = +e.amount || 0;
      if (sp.mode === 'equal') splitBody = `<div class="chips">${ms.map(m => `<button class="chip ${sp.members.includes(m.id) ? 'on' : ''}" data-act="tSplitMem" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div><div class="muted small">${sp.members.length ? fmt(amt / sp.members.length) + ' each' : 'Pick at least one person'}</div>`;
      else if (sp.mode === 'shares' || sp.mode === 'exact') {
        const tot = sum(ms, m => +sp.parts[m.id] || 0);
        splitBody = `<div style="display:flex;flex-direction:column;gap:8px">${ms.map(m => `<div class="row" style="gap:8px">${avatar(m, 1)}<span style="flex:1">${esc(m.name)}</span><input class="input t-part" data-id="${m.id}" type="number" step="0.01" inputmode="decimal" value="${sp.parts[m.id] ?? ''}" placeholder="${sp.mode === 'shares' ? 'shares' : '0.00'}" style="width:120px"></div>`).join('')}</div>
          <div class="small ${sp.mode === 'exact' && Math.abs(tot - amt) > 0.009 ? 'bad' : 'muted'}">${sp.mode === 'exact' ? `${fmt(tot)} of ${fmt(amt)} assigned` : `e.g. 2 and 1 → 2/3 and 1/3`}</div>`;
      } else splitBody = `<div class="muted small">Only ${esc(mem(s, e.paidBy).name)} pays — no one owes anything.</div>`;
    }
    openModal(`<div class="modal-h"><h2>${e.id ? 'Edit' : 'New'} ${e.kind === 'transfer' ? 'payment' : e.kind}</h2><button class="btn icon" data-act="close" aria-label="Close">${icon('x')}</button></div>
      <div class="stack">
        <div class="seg" style="align-self:flex-start">${kinds.map(([k, l]) => `<button data-act="tKind" data-v="${k}" class="${e.kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="amount-wrap"><span class="cur">${esc(s.currency)}</span><input class="amount-in" id="tAmt" type="number" step="0.01" inputmode="decimal" placeholder="0.00" value="${e.amount}" autofocus></div>
        ${e.kind !== 'transfer' ? `<input class="input" id="tDesc" placeholder="What was it? (e.g. Migros)" value="${esc(e.merchant || e.desc)}">` : ''}
        <div class="row"><label class="field" style="flex:1"><span>Date</span><input class="input" id="tDate" type="date" value="${e.date}"></label></div>
        ${e.kind !== 'transfer' ? `<div class="field"><span>Category</span><div class="chips">${catList.map(c => `<button class="chip ${e.category === c.id ? 'on' : ''}" data-act="tCat" data-id="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}</div></div>` : ''}
        ${multi ? `<div class="field"><span>${e.kind === 'transfer' ? 'From' : e.kind === 'income' ? 'Received by' : 'Paid by'}</span><div class="chips">${ms.map(m => `<button class="chip ${e.paidBy === m.id ? 'on' : ''}" data-act="tPayer" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div></div>` : ''}
        ${e.kind === 'transfer' ? `<div class="field"><span>To</span><div class="chips">${ms.filter(m => m.id !== e.paidBy).map(m => `<button class="chip ${e.toMember === m.id ? 'on' : ''}" data-act="tTo" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div></div>` : ''}
        ${e.kind === 'expense' && multi ? `<div class="field"><span>Split</span><div class="seg" style="align-self:flex-start;flex-wrap:wrap">${[['equal', 'Equally'], ['shares', 'By shares'], ['exact', 'Exact'], ['personal', 'Personal']].map(([k, l]) => `<button data-act="tSplit" data-v="${k}" class="${sp.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>${splitBody}</div>` : ''}
        <textarea class="input" id="tNote" rows="2" placeholder="Note (optional)">${esc(e.note || '')}</textarea>
        <div class="row" style="justify-content:space-between">${e.id ? `<button class="btn danger" data-act="tDelete">${icon('trash')} Delete</button>` : '<span></span>'}<div class="row"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="tSave">${icon('check')} Save</button></div></div>
      </div>`);
  }
  function readTxForm() {
    const a = $('#tAmt'); if (a) ED.amount = a.value;
    const d = $('#tDesc'); if (d) { ED.merchant = d.value.trim(); }
    const dt = $('#tDate'); if (dt) ED.date = dt.value || today();
    const n = $('#tNote'); if (n) ED.note = n.value;
    $$('.t-part').forEach(i => { ED.split.parts[i.dataset.id] = i.value === '' ? '' : +i.value; });
  }
  function saveTx() {
    readTxForm();
    const s = space(), e = ED, amt = r2(Math.abs(parseFloat(String(e.amount).replace(',', '.'))));
    if (!amt) return toast('Enter an amount');
    if (e.kind === 'transfer' && (!e.toMember || e.toMember === e.paidBy)) return toast('Choose who received the payment');
    if (e.kind === 'expense' && e.split.mode === 'equal' && !e.split.members.length) return toast('Pick who shares this');
    if (e.kind === 'expense' && e.split.mode === 'exact' && Math.abs(sum(members(s), m => +e.split.parts[m.id] || 0) - amt) > 0.009) return toast('Exact amounts must add up to the total');
    const t = Date.now();
    const rec = { id: e.id || uid(), kind: e.kind, date: e.date, amount: amt, merchant: e.merchant, desc: e.desc || e.merchant, currency: s.currency, origAmount: e.origAmount, origCurrency: e.origCurrency,
      category: e.kind === 'transfer' ? null : e.category, paidBy: e.paidBy, toMember: e.kind === 'transfer' ? e.toMember : null, split: e.kind === 'expense' ? e.split : null, note: e.note, source: e.source || 'manual', hash: K.txHash(e.date, amt, e.merchant), createdAt: e.createdAt || t, updatedAt: t };
    let toPersonal = false;
    mutate(s => {
      s.tx[rec.id] = rec;
      if (!s.personal && rec.kind === 'expense' && rec.split?.mode === 'personal' && rec.paidBy === meId(s)) { moveToPersonal(s, rec.id); toPersonal = true; }
      if (e.id && e.kind !== 'transfer' && e.category !== e._origCat && e.merchant && e.merchant.length >= 3) learnRule(s, e.merchant, e.category);
    });
    closeModal(); toast(toPersonal ? 'Saved to My spending 🔒' : e.id ? 'Saved' : 'Added ✓');
  }
  function learnRule(s, merchant, category) {
    const match = merchant.toLowerCase().trim();
    const ex = Object.values(s.rules).find(r => r.match === match);
    const id = ex ? ex.id : uid();
    s.rules[id] = { id, match, category, updatedAt: Date.now() };
  }

  function openCat(c) {
    const isNew = !c; c = c || { id: null, name: '', icon: '🏷️' };
    openModal(`<div class="modal-h"><h2>${isNew ? 'New' : 'Edit'} category</h2><button class="btn icon" data-act="close">${icon('x')}</button></div>
      <div class="stack"><div class="row"><input class="input" id="cIcon" value="${esc(c.icon)}" style="width:70px;text-align:center;font-size:20px" maxlength="4"><input class="input" id="cName" value="${esc(c.name)}" placeholder="Name" style="flex:1" autofocus></div>
      <div class="row" style="justify-content:space-between">${!isNew && !['other', 'income'].includes(c.id) ? `<button class="btn danger" data-act="cDelete" data-id="${c.id}">${icon('trash')} Delete</button>` : '<span></span>'}<button class="btn primary" data-act="cSave" data-id="${c.id || ''}">Save</button></div></div>`);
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

  // Join flow. fileId comes from an invite link (#/join/<id>). Sign-in and the picker both need a click,
  // so every step is a button in the modal.
  async function openJoin(fileId) {
    if (!K.sync.configured()) { toast('Sync is not set up on this copy of EvenSquare yet'); return; }
    const head = `<div class="modal-h"><h2>${fileId ? 'You’re invited 🎉' : 'Join a shared space'}</h2><button class="btn icon" data-act="close">${icon('x')}</button></div>`;
    if (!K.sync.hasToken()) {
      openModal(`${head}<div class="stack"><p class="muted" style="margin-top:0">${fileId ? 'Someone shared an EvenSquare space with you. ' : ''}Sign in with the Google account the invite was sent to.</p>
        <button class="btn primary" data-act="joinConnect" data-id="${fileId || ''}">${icon('cloud')} Continue with Google</button></div>`);
      return;
    }
    if (fileId) {
      openModal(`${head}<div class="stack"><p class="muted" style="margin-top:0">Signed in as ${esc(K.sync.email)}. Google will now ask you to confirm the shared file — tap it, then <b>Select</b>.</p>
        <button class="btn primary" data-act="joinPick" data-id="${fileId}">Open the shared space ${icon('arrow')}</button></div>`);
      return;
    }
    openModal(`${head}<div class="stack" id="joinBody"><p class="muted">Looking for spaces shared with ${esc(K.sync.email)}…</p></div>`);
    let files = [];
    try { files = await K.sync.listShared(); } catch (e) { console.warn(e); }
    const known = new Set(Object.values(DB.spaces).map(s => s.driveFileId));
    const avail = files.filter(f => !known.has(f.id));
    $('#joinBody').innerHTML = `${avail.map(f => `<button class="btn" style="justify-content:space-between" data-act="joinFile" data-id="${f.id}"><span>${esc(f.name.replace(/^EvenSquare – |\.json$/g, ''))}</span><span class="muted small">${esc(f.owners?.[0]?.displayName || '')}</span></button>`).join('')}
      <p class="muted small" style="margin:0">${avail.length ? 'Not listed? ' : ''}Open the invite link you got by email — or find the space in your Google Drive:</p>
      <button class="btn ${avail.length ? '' : 'primary'}" data-act="joinPick">${icon('cloud')} Choose from Google Drive</button>`;
  }
  async function joinPick(fileId) {
    try {
      const id = await K.sync.pickSpace(fileId || undefined);
      if (id) joinFile(id);
    } catch (e) { if (e.needsAuth) openJoin(fileId); else toast(e.message); }
  }
  async function joinFile(id) {
    try {
      let data;
      try { data = await K.sync.join(id); }
      catch (e) { if (!e.needsPick) throw e; const picked = await K.sync.pickSpace(e.fileId); if (!picked) return; data = await K.sync.join(picked); }
      DB.spaces[data.id] = data.id in DB.spaces ? K.mergeSpaces(DB.spaces[data.id], data).merged : data;
      DB.spaces[data.id].driveFileId = data.driveFileId; DB.spaces[data.id].lastSyncedAt = Date.now();
      LOC.activeId = data.id; persist(); persistLoc(); closeModal(); location.hash = '#/dashboard'; render();
      openWhoAmI();
    } catch (e) { toast(e.message); }
  }
  function openWhoAmI() {
    const s = space();
    openModal(`<div class="modal-h"><h2>Who are you?</h2></div><p class="muted">So EvenSquare can say “you owe” and pre-fill “paid by” on this device.</p><div class="chips">${members(s).map(m => `<button class="chip" data-act="pickMe" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div>`);
  }

  // ---------- import flow ----------
  async function handleFiles(files) {
    const s = space(); UI.importNote = '';
    const existing = new Set([...txs(s), ...(personal() ? txs(personal()) : [])].map(t => t.hash));
    let drafts = [];
    for (const f of files) {
      try { const rows = await K.importer.readFile(f); drafts = drafts.concat(K.importer.toDrafts(s, rows, existing)); }
      catch (e) { console.warn(e); UI.importNote = e.message; }
    }
    // in-file duplicates
    const seen = new Set();
    drafts.forEach(d => { if (seen.has(d.hash)) { d.dup = true; d.include = false; } seen.add(d.hash); });
    drafts.sort((a, b) => b.date.localeCompare(a.date));
    UI.drafts = drafts.length ? drafts : null;
    UI.draftPayer = UI.draftPayer || meId(s);
    render();
    if (drafts.length) toast(`${drafts.length} rows read · ${drafts.filter(d => d.include).length} pre-selected`);
  }
  function doImport() {
    const s = space(), payer = UI.draftPayer || meId(s), t = Date.now();
    const sel = UI.drafts.filter(d => d.include);
    const missingRate = sel.find(d => d.currency && d.currency !== s.currency && !(+s.rates?.[d.currency]));
    if (missingRate) return toast(`Enter the ${missingRate.currency} → ${s.currency} rate first`);
    const me = meId(s);
    let skipped = 0, priv = 0;
    mutate(s => {
      sel.forEach((d, i) => {
        if (d.kind === 'expense' && d.split === 'personal' && payer !== me) { skipped++; return; }
        const foreign = d.currency && d.currency !== s.currency;
        const amount = r2(foreign ? d.amount * +s.rates[d.currency] : d.amount);
        const id = uid();
        s.tx[id] = { id, kind: d.kind, date: d.date, amount, merchant: d.merchant, desc: d.desc, currency: s.currency, origAmount: foreign ? d.amount : null, origCurrency: foreign ? d.currency : null,
          category: d.category, paidBy: payer, toMember: null, split: d.kind === 'expense' ? { mode: d.split, members: members(s).map(m => m.id), parts: {} } : null,
          note: '', source: 'import:' + d.bank, hash: d.hash, createdAt: t + i, updatedAt: t };
        if (d.catChanged && d.merchant.length >= 3) learnRule(s, d.merchant, d.category);
        if (d.kind === 'expense' && d.split === 'personal') { moveToPersonal(s, id); priv++; }
      });
    });
    UI.drafts = null; toast(`Imported ${sel.length - skipped - priv} shared${priv ? ` · ${priv} to My spending 🔒` : ''}${skipped ? ` · ${skipped} personal of ${mem(s, payer).name} skipped (private to them)` : ''}`); location.hash = '#/dashboard';
  }

  // ---------- actions ----------
  const ACT = {
    add: () => space() && openTx(null),
    edit: el => openTx(space().tx[el.dataset.id]),
    toggleSplit: el => { mutate(s => moveToPersonal(s, el.dataset.id)); toast('Moved to My spending 🔒 — only you can see it'); },
    shareBack: el => { let ok; mutate(p => { ok = moveToShared(p, el.dataset.id); }); toast(ok ? 'Moved back to shared ✓' : 'No shared space to move it to'); },
    mineMode: el => { UI.mineShared = el.dataset.v === 'all'; render(); },
    close: closeModal,
    closeBg: (el, ev) => { if (ev.target === el) closeModal(); },
    month: el => { viewMonth = shiftMonth(viewMonth, +el.dataset.d); render(); },
    filterMonth: () => { UI.fMonth = viewMonth; UI.fCat = ''; },
    filterCat: el => { UI.fMonth = viewMonth; UI.fCat = el.dataset.c; location.hash = '#/transactions'; },
    clearFilters: () => { UI.q = ''; UI.fMonth = 'all'; UI.fCat = ''; UI.fMem = ''; render(); },
    tKind: el => { readTxForm(); ED.kind = el.dataset.v; if (ED.kind === 'income') ED.category = 'income'; else if (ED.category === 'income') ED.category = 'other'; if (ED.kind === 'transfer' && ED.toMember === ED.paidBy) ED.toMember = members(space()).find(m => m.id !== ED.paidBy)?.id; drawTx(); },
    tCat: el => { readTxForm(); ED.category = el.dataset.id; drawTx(); },
    tPayer: el => { readTxForm(); ED.paidBy = el.dataset.id; if (ED.toMember === ED.paidBy) ED.toMember = members(space()).find(m => m.id !== ED.paidBy)?.id; drawTx(); },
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
    joinConnect: async el => { const id = el.dataset.id || ''; try { await K.sync.connect(true, id ? '#/join/' + id : '#/dashboard'); closeModal(); render(); openJoin(id || undefined); } catch (e) { if (!/Opening/.test(e.message)) toast(e.message); } },
    joinPick: el => joinPick(el.dataset.id),
    install: () => installApp(),
    joinFile: el => { const id = el.dataset.id || ($('#joinCode') && $('#joinCode').value.trim()); if (id) joinFile(id); },
    pickMe: el => { LOC.me[space().id] = el.dataset.id; persistLoc(); closeModal(); render(); },
    setMe: el => { LOC.me[space().id] = el.dataset.id; persistLoc(); render(); },
    addMember: () => { const name = prompt('Name'); if (!name) return; mutate(s => { const id = uid(); s.members[id] = { id, name: name.trim(), color: MEMBER_VARS[Object.keys(s.members).length % 8], order: Object.keys(s.members).length, updatedAt: Date.now() }; }); },
    delMember: el => { const s = space(), id = el.dataset.id; const used = txs(s).some(t => t.paidBy === id || t.toMember === id); if (!confirm(used ? 'This person has transactions. Hide them from lists? (history is kept)' : 'Remove this person?')) return; mutate(s => { s.members[id] = { ...s.members[id], deleted: true, updatedAt: Date.now() }; }); },
    addCat: () => openCat(null),
    editCat: el => openCat(space().categories[el.dataset.id]),
    cSave: el => { const name = $('#cName').value.trim(); if (!name) return toast('Name it'); const ic = $('#cIcon').value.trim() || '🏷️'; mutate(s => { const id = el.dataset.id || uid(); s.categories[id] = { ...(s.categories[id] || { order: Object.keys(s.categories).length }), id, name, icon: ic, updatedAt: Date.now() }; }); closeModal(); },
    cDelete: el => { if (!confirm('Delete category? Its transactions move to Other.')) return; const id = el.dataset.id; mutate(s => { const t = Date.now(); s.categories[id] = { ...s.categories[id], deleted: true, updatedAt: t }; Object.values(s.tx).forEach(x => { if (x.category === id) { x.category = 'other'; x.updatedAt = t; } }); }); closeModal(); },
    delRule: el => mutate(s => { s.rules[el.dataset.id] = { ...s.rules[el.dataset.id], deleted: true, updatedAt: Date.now() }; }),
    theme: el => { LOC.theme = el.dataset.v; persistLoc(); applyTheme(); render(); },
    saveClientId: () => { const v = $('#clientIdIn').value.trim(); if (!/apps\.googleusercontent\.com$/.test(v)) return toast('That does not look like a Client ID'); localStorage.setItem('evensquare.clientId', v); render(); },
    syncNow: () => syncNow(true),
    disconnect: () => { K.sync.disconnect(); setSync('idle'); render(); },
    share: async () => { const email = $('#shareEmail').value.trim(); if (!/@/.test(email)) return toast('Enter an email'); try { await K.sync.share(space().driveFileId, email, inviteLink(space())); toast('Invite sent to ' + email); $('#shareEmail').value = ''; } catch (e) { toast(e.message); } },
    copyInvite: async () => { const url = inviteLink(space()); if (navigator.share) { try { await navigator.share({ title: 'Join me on EvenSquare', text: 'Our shared finances on EvenSquare:', url }); } catch (_) {} } else { await navigator.clipboard.writeText(url); toast('Invite link copied'); } },
    backup: () => { const s = space(); download(`evensquare-${s.name.replace(/\W+/g, '-')}-${today()}.json`, JSON.stringify(K.exportable(s), null, 1), 'application/json'); },
    restoreBackup: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); if (!d.id || !d.tx) throw new Error('Not an EvenSquare backup'); DB.spaces[d.id] = DB.spaces[d.id] ? K.mergeSpaces(DB.spaces[d.id], d).merged : d; LOC.activeId = d.id; persist(); persistLoc(); render(); toast('Restored ✓'); } catch (e) { toast(e.message); } }; i.click(); },
    deleteSpace: () => { const s = space(); if (prompt(`Type the space name to delete it from this device:\n${s.name}`) !== s.name) return; delete DB.spaces[s.id]; LOC.activeId = Object.keys(DB.spaces).find(k => !DB.spaces[k].personal) || null; persist(); persistLoc(); render(); toast('Deleted from this device (Drive file kept)'); },
    exportCsv: () => { const s = space(); const rows = [['Date', 'Kind', 'Merchant', 'Description', 'Category', 'Amount', 'Currency', 'Paid by', 'To', 'Split', ...members(s).map(m => 'Share ' + m.name), 'Note']]; txs(s).forEach(t => { const sh = shares(s, t); rows.push([t.date, t.kind, t.merchant, t.desc, t.category ? cat(s, t.category).name : '', t.amount.toFixed(2), s.currency, mem(s, t.paidBy).name, t.toMember ? mem(s, t.toMember).name : '', t.split?.mode || '', ...members(s).map(m => (sh[m.id] || 0).toFixed(2)), t.note || '']); }); download(`evensquare-${today()}.csv`, rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv'); },
    cancelImport: () => { UI.drafts = null; render(); },
    doImport,
    bulkSplit: el => { UI.drafts.forEach(d => { if (d.include && d.kind === 'expense') d.split = el.dataset.v; }); render(); },
    bulkSel: el => { const v = el.dataset.v; UI.drafts.forEach(d => d.include = v === 'all' ? true : v === 'none' ? false : (d.kind === 'expense' && !d.dup && !d.internal)); render(); },
    addPayment: () => { const s = space(), me = meId(s); openTx(null, { kind: 'transfer', category: null, paidBy: me, toMember: members(s).find(m => m.id !== me)?.id }); },
    settleDebt: el => { const s = space(); if (!confirm(`Record that ${mem(s, el.dataset.from).name} paid ${mem(s, el.dataset.to).name} ${fmt(+el.dataset.amt)}?`)) return; mutate(s => { const id = uid(), t = Date.now(); s.tx[id] = { id, kind: 'transfer', date: today(), amount: +el.dataset.amt, merchant: 'Settle up', desc: 'Settle up', currency: s.currency, category: null, paidBy: el.dataset.from, toMember: el.dataset.to, split: null, note: '', source: 'settle', hash: '', createdAt: t, updatedAt: t }; }); toast('Payment recorded ✓'); },
  };
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

  document.addEventListener('click', ev => {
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
    if (t.id === 'fq') { UI.q = t.value; clearTimeout(qT); qT = setTimeout(() => { const pos = t.selectionStart; render(); const n = $('#fq'); n.focus(); n.setSelectionRange(pos, pos); }, 250); }
    if (t.id === 'tAmt' && ED && ED.kind === 'expense') { /* live per-person preview */ ED.amount = t.value; const hint = $('.modal .field .muted.small'); if (hint && ED.split.mode === 'equal' && ED.split.members.length) hint.textContent = fmt((+t.value || 0) / ED.split.members.length) + ' each'; }
    if (t.classList.contains('d-merch')) UI.drafts[+t.dataset.i].merchant = t.value;
  });
  document.addEventListener('change', e => {
    const t = e.target, s = space();
    if (t.id === 'fMonth') { UI.fMonth = t.value; render(); }
    if (t.id === 'fCat') { UI.fCat = t.value; render(); }
    if (t.id === 'fMem') { UI.fMem = t.value; render(); }
    if (t.id === 'fileIn' && t.files.length) handleFiles([...t.files]);
    if (t.id === 'draftPayer') UI.draftPayer = t.value;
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
    if (e.key === 'Escape') closeModal();
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { if (e.key === 'Enter' && document.activeElement.id === 'tAmt') saveTx(); return; }
    if (e.key === 'n' && space() && !$('#modalRoot').children.length) { e.preventDefault(); openTx(null); }
  });
  window.addEventListener('hashchange', () => { closeModal(); render(); window.scrollTo(0, 0); });
  window.addEventListener('focus', () => scheduleSync(0));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(0); });
  setInterval(() => { if (document.visibilityState === 'visible') scheduleSync(0); }, 60000);

  function applyTheme() { const t = LOC.theme || 'auto'; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t; }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render());

  // ---------- boot ----------
  if (!sharedSpace()) LOC.activeId = Object.keys(DB.spaces).find(k => !DB.spaces[k].personal) || null;
  Object.values(DB.spaces).filter(x => !x.personal && LOC.me[x.id]).forEach(sh => {
    Object.values(sh.tx).filter(t => !t.deleted && t.kind === 'expense' && t.split?.mode === 'personal' && t.paidBy === LOC.me[sh.id]).forEach(t => moveToPersonal(sh, t.id));
  });
  persist();
  applyTheme(); render();
  { const ae = sessionStorage.getItem('evensquare.authError'); if (ae) { sessionStorage.removeItem('evensquare.authError'); toast(ae); } }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  // try silent reconnect once Google script is ready (works when the browser allows it)
  window.addEventListener('load', () => { if (K.sync.configured() && K.sync.wasConnected()) setTimeout(() => K.sync.connect(false).then(() => syncNow(false)).catch(() => setSync('idle')), 800); });
  K.debug = { DB: () => DB, shares, balances, settleUp };
})();
