/**
 * EvenSquare ↔ Google Sheet sync (two-way).
 *
 * Paste this whole file into Extensions → Apps Script of the Sheet that EvenSquare created for you,
 * then run `setup` once and click Allow. After that it runs by itself:
 *   - your edits in the Sheet reach EvenSquare's Drive files within seconds,
 *   - changes from the app or from the other person show up here within about a minute.
 *
 * Data rules are the app's: every purchase is a record with `updatedAt`; per record the latest edit wins;
 * deleting writes a tombstone ({id, deleted, updatedAt}), so nothing is ever really gone.
 */

var ES_VERSION = 1;
var SH = { buy: 'Purchases', priv: 'Private', sum: 'Summary', snap: '_sync', cfg: '_config', chart: '_charts' };
var LAYOUT_V = '2'; // bump when the tabs' columns change: the Sheet then asks for "Set up again"
// rows at the top of Purchases and Private: 1 = Year/Month pickers + totals, 2 = column names, 3 = typing row, 4+ = purchases (newest first)
var TOP = { pick: 1, head: 2, entry: 3, first: 4 };
var HOLD_MS = 15000; // a new row someone is still typing in stays put this long after their last change
var TABS = {
  buy: { key: 'buy', name: SH.buy,
    keys: ['date', 'what', 'amount', 'priv', 'cur', 'cat', 'paid', 'share', 'note', 'year', 'month', 'id'],
    head: ['Date', 'What', 'Amount', 'Private', 'Currency', 'Category', 'Paid by', 'My share', 'Note', 'Year', 'Month', 'ID'],
    widths: [92, 260, 92, 64, 96, 160, 96, 92, 240, 60, 60, 90] },
  priv: { key: 'priv', name: SH.priv,
    keys: ['date', 'what', 'amount', 'priv', 'cur', 'cat', 'note', 'year', 'month', 'id'],
    head: ['Date', 'What', 'Amount', 'Private', 'Currency', 'Category', 'Note', 'Year', 'Month', 'ID'],
    widths: [92, 260, 92, 64, 96, 160, 300, 60, 60, 90] },
};
Object.keys(TABS).forEach(function (k) { var T = TABS[k]; T.n = T.keys.length; T.c = {}; T.keys.forEach(function (x, i) { T.c[x] = i; }); });
var MONTHS_ = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var FIELDS = ['date', 'what', 'amount', 'cat', 'paid', 'priv', 'note']; // the columns you can edit
var COLS = ['members', 'categories', 'rules', 'tx', 'recurring', 'asks'];
var MASS_DELETE = 25; // more rows than this vanishing in one go is treated as an accident

// =====================================================================================================
// Pure logic (no Google services): unit-tested in Node by sheets/test.js
// =====================================================================================================

function r2_(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function pad_(n) { return (n < 10 ? '0' : '') + n; }
function live_(o) { return Object.keys(o || {}).map(function (k) { return o[k]; }).filter(function (x) { return x && !x.deleted; }); }
function members_(s) { return live_(s.members).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]'; }
function norm_(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
function lc_(v) { return norm_(v).toLowerCase(); }

// Same as K.mergeSpaces in app.js: record by record, newer updatedAt wins; `a` = local, `b` = remote.
function mergeSpace_(a, b) {
  var localNewer = (a.settingsUpdatedAt || 0) > (b.settingsUpdatedAt || 0);
  var out = {};
  Object.keys(b).forEach(function (k) { out[k] = b[k]; });
  var st = localNewer ? a : b;
  out.name = st.name; out.currency = st.currency; out.rates = st.rates || {}; out.settingsUpdatedAt = st.settingsUpdatedAt || 0;
  out.id = b.id || a.id;
  COLS.forEach(function (k) {
    var m = {}, bk = b[k] || {}, ak = a[k] || {};
    Object.keys(bk).forEach(function (id) { m[id] = bk[id]; });
    Object.keys(ak).forEach(function (id) {
      var r = ak[id], o = m[id];
      if (!o || (r.updatedAt || 0) > (o.updatedAt || 0)) { m[id] = r; localNewer = true; }
    });
    out[k] = m;
  });
  return { merged: out, localNewer: localNewer };
}

// Same as shares() / balances() / settleUp() in app.js
function shares_(s, t) {
  var out = {};
  if (t.kind !== 'expense') return out;
  var sp = t.split || { mode: 'equal' };
  if (sp.mode === 'personal') { out[t.paidBy] = t.amount; return out; }
  var ids = sp.members && sp.members.length ? sp.members.filter(function (id) { return s.members[id]; }) : members_(s).map(function (m) { return m.id; });
  if (!ids.length) { out[t.paidBy] = t.amount; return out; }
  if (sp.mode === 'exact') { ids.forEach(function (id) { out[id] = +(sp.parts && sp.parts[id]) || 0; }); return out; }
  if (sp.mode === 'shares') {
    var w = ids.map(function (id) { return Math.max(0, +(sp.parts && sp.parts[id]) || 0); });
    var tot = w.reduce(function (a, x) { return a + x; }, 0) || 1;
    ids.forEach(function (id, i) { out[id] = t.amount * w[i] / tot; });
    return out;
  }
  ids.forEach(function (id) { out[id] = t.amount / ids.length; });
  return out;
}
function balances_(s, list) {
  var net = {};
  members_(s).forEach(function (m) { net[m.id] = 0; });
  list.forEach(function (t) {
    if (t.kind === 'expense') {
      net[t.paidBy] = (net[t.paidBy] || 0) + t.amount;
      var sh = shares_(s, t);
      Object.keys(sh).forEach(function (id) { net[id] = (net[id] || 0) - sh[id]; });
    } else if (t.kind === 'transfer') {
      net[t.paidBy] = (net[t.paidBy] || 0) + t.amount;
      net[t.toMember] = (net[t.toMember] || 0) - t.amount;
    }
  });
  return net;
}
function settleUp_(net) {
  var cred = [], debt = [];
  Object.keys(net).forEach(function (id) { var x = r2_(net[id]); if (x > 0.004) cred.push([id, x]); else if (x < -0.004) debt.push([id, -x]); });
  cred.sort(function (a, b) { return b[1] - a[1]; }); debt.sort(function (a, b) { return b[1] - a[1]; });
  var out = [], i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    var a = Math.min(debt[i][1], cred[j][1]);
    if (a > 0.004) out.push({ from: debt[i][0], to: cred[j][0], amount: r2_(a) });
    debt[i][1] -= a; cred[j][1] -= a;
    if (debt[i][1] < 0.005) i++;
    if (cred[j][1] < 0.005) j++;
  }
  return out;
}

// My spending categories hidden in the app: left out of the Private tab (filter) and the Summary
function hidNames_(priv) { return priv ? live_(priv.categories).filter(function (c) { return c.hidden === true; }).map(function (c) { return c.name; }).sort() : []; }
function hidCat_(priv, id) { var c = priv && priv.categories && priv.categories[id]; return !!(c && !c.deleted && c.hidden === true); }
function catName_(s, id) { var c = s && s.categories && s.categories[id]; return c && !c.deleted ? c.name : 'Other'; }
function catId_(s, name) {
  var n = lc_(name);
  if (!n) return null;
  var hit = live_(s.categories).filter(function (c) { return lc_(c.name) === n || lc_(c.id) === n; })[0];
  return hit ? hit.id : null;
}
// Same as foldCat() in app.js: a category the private file lacks folds into a close one, else Other
function foldCat_(s, c) {
  var has = function (x) { return s.categories[x] && !s.categories[x].deleted; };
  var f = { home: 'shopping', transport: 'car', gifts: 'shopping' }[c];
  return !c || has(c) ? c : f && has(f) ? f : 'other';
}
function memberName_(s, id) { var m = s.members[id]; return m && m.name ? m.name : 'Someone'; }
function memberId_(s, name) {
  var n = lc_(name);
  if (!n) return null;
  var hit = members_(s).filter(function (m) { return lc_(m.name) === n; })[0];
  return hit ? hit.id : null;
}

// Parse what a person typed or what Sheets holds → 'yyyy-mm-dd' or null. `fmt(date)` formats a Date in the Sheet's time zone.
function parseDate_(v, fmt, year) {
  if (isDate_(v)) return isNaN(v.getTime()) ? null : fmt(v);
  if (typeof v === 'number' && isFinite(v) && v > 20000 && v < 80000) { // a Sheets day number
    var d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return d.getUTCFullYear() + '-' + pad_(d.getUTCMonth() + 1) + '-' + pad_(d.getUTCDate());
  }
  var s = norm_(v), m, y, mo, da;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) { y = +m[1]; mo = +m[2]; da = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2}|\d{4})$/))) { da = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
  else if ((m = s.match(/^(\d{1,2})[./](\d{1,2})\.?$/))) { da = +m[1]; mo = +m[2]; y = year; }
  else return null;
  if (mo < 1 || mo > 12 || da < 1 || da > new Date(Date.UTC(y, mo, 0)).getUTCDate() || y < 2000 || y > 2100) return null;
  return y + '-' + pad_(mo) + '-' + pad_(da);
}
function parseAmount_(v) {
  if (typeof v === 'number') return isFinite(v) ? r2_(v) : null;
  var s = norm_(v).replace(/[^\d,.\-]/g, '');
  if (!s) return null;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.234 = one thousand two hundred…
  else if (/,\d{1,2}$/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); // 12,50 or 1.234,50
  else s = s.replace(/,/g, '');
  var n = parseFloat(s);
  return isFinite(n) ? r2_(n) : null;
}
function parseBool_(v) { return v === true || /^(true|yes|ja|jā|x|✓|1)$/i.test(norm_(v)); }

// One sheet row, read back into comparable fields. `raw` = 12 cells from getValues().
function readRow_(raw, fmt, year, T) {
  var C = T.c, v = function (k) { return raw[C[k]]; };
  return {
    id: norm_(v('id')),
    f: {
      date: parseDate_(v('date'), fmt, year),
      what: norm_(v('what')),
      amount: parseAmount_(v('amount')),
      cat: norm_(v('cat')),
      paid: 'paid' in C ? norm_(v('paid')) : null, // Private has no Paid by: filled in from the record (always me)
      priv: parseBool_(v('priv')),
      note: norm_(v('note')),
    },
    empty: rowEmpty_(raw, T),
  };
}
function rowEmpty_(raw, T) { return raw.every(function (c, i) { return i === T.c.priv ? !parseBool_(c) : norm_(isDate_(c) ? 'd' : c) === ''; }); }
// which tab a purchase lives on: Private = my own (my private file, or a shared purchase marked as mine alone)
function tabOf_(r) { return r.f.priv && r.mine ? 'priv' : 'buy'; }
function sameF_(a, b, k) { return k === 'amount' ? a[k] === b[k] : k === 'priv' ? !!a[k] === !!b[k] : (a[k] == null ? '' : String(a[k])) === (b[k] == null ? '' : String(b[k])); }

// Every purchase (expense) of both files, as the Sheet shows it, oldest first.
function rowsFrom_(shared, priv, cfg) {
  var me = cfg.me, out = [];
  live_(shared.tx).forEach(function (t) {
    if (t.kind !== 'expense') return;
    var sh = shares_(shared, t);
    var r = rowOf_(t, 's', shared, {
      cat: catName_(shared, t.category), paid: memberName_(shared, t.paidBy),
      priv: !!(t.split && t.split.mode === 'personal'), share: r2_(sh[me] || 0),
    });
    r.mine = t.paidBy === me; r.tab = tabOf_(r); out.push(r);
  });
  if (priv) live_(priv.tx).forEach(function (t) {
    if (t.kind !== 'expense') return;
    var r = rowOf_(t, 'p', priv, { cat: catName_(priv, t.category), paid: cfg.meName || 'Me', priv: true, share: r2_(t.amount) });
    r.mine = true; r.tab = 'priv'; out.push(r);
  });
  out.sort(function (a, b) { return a.f.date < b.f.date ? -1 : a.f.date > b.f.date ? 1 : (a.time < b.time ? -1 : a.time > b.time ? 1 : a.created - b.created); });
  return out;
}
function rowOf_(t, src, s, x) {
  var cur = t.currency || s.currency || 'CHF';
  if (t.origCurrency && t.origCurrency !== cur && t.origAmount != null) cur += ' (' + t.origCurrency + ' ' + (+t.origAmount).toFixed(2) + ')';
  return {
    id: t.id, src: src, time: t.time || '', created: t.createdAt || 0, share: x.share, cur: cur,
    f: { date: t.date, what: norm_(t.merchant || t.desc), amount: r2_(+t.amount || 0), cat: x.cat, paid: x.paid, priv: x.priv, note: norm_(t.note) },
  };
}

// Compare the Sheet with what was written last time (snapshot) → what the person changed.
// sheet: [{id, f, empty, raw}], snap: {id: {src, f}}, current: {id: {src, f}} (rows the data has now)
// gone(id) → { src, rec } when this script deleted it lately (Undo brings it back), 'dead' when it is deleted, else null
function plan_(sheet, snap, current, gone, today) {
  var seen = {}, edits = [], adds = [], pending = [], deletes = [], restores = [], dead = {};
  sheet.forEach(function (r, i) {
    r.kind = 'empty';
    if (r.empty) return;
    if (r.id && !seen[r.id] && (snap[r.id] || current[r.id])) {
      seen[r.id] = true; r.kind = 'known';
      var base = snap[r.id] || current[r.id], changed = {};
      if (r.f.paid == null) r.f.paid = base.f.paid; // Private tab: no Paid by column
      FIELDS.forEach(function (k) { if (!sameF_(r.f, base.f, k)) changed[k] = r.f[k]; });
      if (Object.keys(changed).length) edits.push({ id: r.id, changed: changed, row: r.f });
      return;
    }
    // a row of a purchase that was deleted: Undo of a recent delete restores it, otherwise the row goes
    var g = r.id && !seen[r.id] && !(snap[r.id] || current[r.id]) && gone ? gone(r.id) : null;
    if (g === 'dead') { dead[r.id] = true; r.kind = 'dead'; return; }
    if (g) { seen[r.id] = true; r.kind = 'known'; restores.push({ id: r.id, src: g.src, rec: g.rec }); return; }
    // no id, unknown id or a copied row: a new purchase once What and Amount are filled in (no date = today),
    // unless someone typed in it a moment ago (they may still be filling in Category, Note…)
    r.kind = 'pending';
    if (r.held || !r.f.what || r.f.amount == null) { pending.push(r.raw); return; }
    var f = JSON.parse(JSON.stringify(r.f));
    if (!f.date) f.date = today;
    if (r.tab === 'priv') { f.priv = true; f.paid = null; } // typed on Private: mine alone
    r.kind = 'add'; adds.push({ f: f, i: i, from: r.id, tab: r.tab, ti: r.i });
  });
  Object.keys(snap).forEach(function (id) { if (!seen[id] && current[id]) deletes.push(id); });
  return { edits: edits, adds: adds, pending: pending, deletes: deletes, restores: restores, dead: dead };
}

// Category for a typed row: learned rules, then the last purchase at the same shop, else Other.
function guessCat_(s, other, what) {
  var text = lc_(what);
  var rules = live_(s.rules).filter(function (r) { return r.match; }).sort(function (a, b) { return b.match.length - a.match.length; });
  for (var i = 0; i < rules.length; i++) if (text.indexOf(String(rules[i].match).toLowerCase()) >= 0 && s.categories[rules[i].category]) return rules[i].category;
  var best = null;
  [s, other].forEach(function (sp) {
    if (!sp) return;
    live_(sp.tx).forEach(function (t) {
      if (t.kind === 'expense' && lc_(t.merchant || t.desc) === text && (!best || t.date > best.t.date)) best = { t: t, sp: sp };
    });
  });
  if (best) { var id = best.sp === s ? best.t.category : catId_(s, catName_(best.sp, best.t.category)); if (id && s.categories[id] && !s.categories[id].deleted) return id; }
  return s.categories.other ? 'other' : null;
}
function equalSplit_(s) { return { mode: 'equal', members: members_(s).map(function (m) { return m.id; }), parts: {} }; }

// Apply the person's changes to copies of the files. Returns which files changed and the touched records.
function apply_(shared, priv, p, cfg, now, uid) {
  var me = cfg.me, touched = { s: {}, p: {} }, ch = { s: false, p: false }, created = [], trash = [];
  var put = function (src, rec) { (src === 's' ? shared : priv).tx[rec.id] = rec; touched[src][rec.id] = rec; ch[src] = true; };
  var tomb = function (src, id) {
    put(src, { id: id, deleted: true, updatedAt: now });
    if (src === 's' && shared.asks && shared.asks[id] && !shared.asks[id].deleted) { shared.asks[id] = { id: id, deleted: true, updatedAt: now }; ch.s = true; }
  };
  var find = function (id) {
    var a = shared.tx[id], b = priv && priv.tx[id];
    if (a && !a.deleted) return { src: 's', t: a };
    if (b && !b.deleted) return { src: 'p', t: b };
    return null;
  };

  p.deletes.forEach(function (id) { var x = find(id); if (x) { trash.push({ id: id, src: x.src, rec: x.t }); tomb(x.src, id); } });
  (p.restores || []).forEach(function (r) {
    if (find(r.id)) return;
    var src = r.src === 'p' && !priv ? 's' : r.src, rec = JSON.parse(JSON.stringify(r.rec));
    rec.updatedAt = now; put(src, rec);
  });

  p.edits.forEach(function (e) {
    var x = find(e.id); if (!x) return;
    var s = x.src === 's' ? shared : priv, t = JSON.parse(JSON.stringify(x.t)), c = e.changed, any = false;
    if ('date' in c && c.date) { t.date = c.date; any = true; }
    if ('what' in c && c.what) { t.merchant = c.what; any = true; }
    if ('amount' in c && c.amount != null) {
      // exact splits hold amounts per person: scale them, or the split would no longer add up
      if (t.split && t.split.mode === 'exact' && t.split.parts && t.amount) { var k = c.amount / t.amount; Object.keys(t.split.parts).forEach(function (m) { t.split.parts[m] = r2_(t.split.parts[m] * k); }); }
      t.amount = c.amount; any = true;
    }
    if ('note' in c) { t.note = c.note; any = true; }
    if ('cat' in c) { var cid = catId_(s, c.cat); if (cid) { t.category = cid; any = true; } }
    if ('paid' in c && x.src === 's') { var mid = memberId_(shared, c.paid); if (mid) { t.paidBy = mid; any = true; } }
    if ('priv' in c) {
      if (x.src === 's' && c.priv) {
        if (t.paidBy === me && priv) { // mine → my private file, the shared file keeps a tombstone (same as swipe in the app)
          var cat = foldCat_(priv, t.category);
          var moved = JSON.parse(JSON.stringify(t));
          moved.category = cat; moved.sharedCategory = cat !== t.category ? t.category : undefined;
          moved.paidBy = 'me'; moved.toMember = null; moved.split = { mode: 'personal', members: ['me'], parts: {} };
          moved.fromSpace = shared.id; moved.updatedAt = now;
          put('p', moved); tomb('s', t.id);
          return;
        }
        t.split = { mode: 'personal', members: [t.paidBy], parts: {} }; any = true; // paid by the other: it becomes theirs alone
      } else if (x.src === 's' && !c.priv) { t.split = equalSplit_(shared); any = true; }
      else if (x.src === 'p' && !c.priv) { // my private → shared, split equally, paid by me
        var back = JSON.parse(JSON.stringify(t));
        var orig = back.sharedCategory && shared.categories[back.sharedCategory] && !shared.categories[back.sharedCategory].deleted ? back.sharedCategory : null;
        delete back.fromSpace; delete back.sharedCategory;
        back.category = orig || catId_(shared, catName_(priv, back.category)) || (shared.categories.other ? 'other' : back.category);
        back.paidBy = me; back.split = equalSplit_(shared); back.updatedAt = now;
        put('s', back); tomb('p', t.id);
        if (shared.asks && shared.asks[t.id] && !shared.asks[t.id].deleted) shared.asks[t.id] = { id: t.id, deleted: true, updatedAt: now }; // no old question when it comes back
        return;
      }
    }
    if (any) { t.updatedAt = now; put(x.src, t); }
  });

  p.adds.forEach(function (a) {
    var f = a.f, payer = memberId_(shared, f.paid) || me, toPriv = f.priv && payer === me && priv;
    var s = toPriv ? priv : shared;
    var cid = catId_(s, f.cat) || guessCat_(s, toPriv ? shared : priv, f.what);
    var t = {
      id: uid(), kind: 'expense', date: f.date, amount: f.amount, merchant: f.what, desc: f.what, note: f.note || '',
      currency: s.currency || 'CHF', origAmount: null, origCurrency: null, category: cid,
      paidBy: toPriv ? 'me' : payer, toMember: null,
      split: toPriv ? { mode: 'personal', members: ['me'], parts: {} } : f.priv ? { mode: 'personal', members: [payer], parts: {} } : equalSplit_(shared),
      source: 'sheet', createdAt: now, updatedAt: now,
    };
    put(toPriv ? 'p' : 's', t);
    created.push({ i: a.i, id: t.id, f: f, from: a.from || '', tab: a.tab, ti: a.ti });
  });
  return { changed: ch, touched: touched, created: created, trash: trash };
}

// Sheet cells for one row. Text gets a leading ' so Sheets never turns it into a number, date or formula.
function cells_(r, T) {
  var t = function (v) { return "'" + String(v == null ? '' : v); };
  var v = { date: r.f.date, year: +r.f.date.slice(0, 4), month: +r.f.date.slice(5, 7), what: t(r.f.what), amount: r.f.amount, share: r.share, cur: t(r.cur),
    cat: t(r.f.cat), paid: t(r.f.paid), priv: !!r.f.priv, note: t(r.f.note), id: t(r.id) };
  return T.keys.map(function (k) { return v[k]; });
}
// What the same row looks like when read back from Sheets (for "is the Sheet already up to date?")
// what a row shows, as one string: a row is rewritten only when the Sheet shows something else than it should
function rowKey_(T, f, id, share, cur, year, month) {
  return [f.date, f.what, f.amount, f.cat, 'paid' in T.c ? f.paid : '', !!f.priv, f.note, id, 'share' in T.c ? share : '', cur, year, month].join('\u0001');
}
function wantKey_(r, T) { return rowKey_(T, r.f, r.id, r.share, r.cur, +r.f.date.slice(0, 4), +r.f.date.slice(5, 7)); }
function haveKey_(r, T) {
  var num = function (v) { return typeof v === 'number' ? v : norm_(v); };
  return rowKey_(T, r.f, r.id, 'share' in T.c ? parseAmount_(r.raw[T.c.share]) : '', norm_(r.raw[T.c.cur]), num(r.raw[T.c.year]), num(r.raw[T.c.month]));
}
// the Year / Month pickers → a filter formula on the ID column (the typing row and rows being typed always stay visible)
function pickFormula_(T, year, month) {
  var L = function (k) { return String.fromCharCode(65 + T.c[k]) + TOP.entry; }, cond = [];
  var y = parseInt(year, 10), m = MONTHS_.indexOf(String(month)) + 1;
  if (y > 0) cond.push('$' + L('year') + '=' + y);
  if (m > 0) cond.push('$' + L('month') + '=' + m);
  if (!cond.length) return null;
  return '=OR($' + L('id') + '="",' + (cond.length > 1 ? 'AND(' + cond.join(',') + ')' : cond[0]) + ')';
}
// Is the row I typed still the one at this place? (rows can move while a sync runs)
function sameTyped_(r, f, from) { return (r.id === '' || r.id === from) && (!r.f.date || r.f.date === f.date) && r.f.what === f.what && r.f.amount === f.amount; }

// Summary tab: who owes whom + my spending per category by month and by year.
// summary_ only decides WHAT goes where (cells, styles, chart specs); drawSummary_ (Google glue) paints it.
var MON_ = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var UI_ = { ink: '#0f1613', ink2: '#4a504c', muted: '#8a8981', accent: '#0f3d32', bar: '#1d5c4b', soft: '#f1eee7', paper: '#fffefb', band: '#f6f4ef', grid: '#ece8df',
  line: '#d9d3c6', rule: '#b9b2a2', accentSoft: '#e2ebe5', goldSoft: '#f4ecdc', good: '#1c7a4c', goodSoft: '#def0e5', bad: '#b4433a', badSoft: '#f7e3df' };
// soft tag colours for categories: [background, text]
var TAGS_ = [['#e2ebe5', '#1d5c4b'], ['#f4ecdc', '#7a5c2e'], ['#e3edf9', '#1f5fa8'], ['#fbe6dc', '#a4471d'], ['#fae3ec', '#a63a66'], ['#e9e6fa', '#4b3cb0'], ['#dcf3ea', '#127a55'], ['#fdf1d6', '#8a5a00'], ['#f9e1e1', '#a83232'], ['#ecebe6', '#4a504c']];
var PAL_ = ['#1d5c4b', '#c8a96a', '#2a78d6', '#eb6834', '#e87ba4', '#6250d6', '#1baf7a', '#b8b3a7'];
var DASH = { cols: 12, colW: 92, cardRow: 4, settleRow: 8, chartRow: 10, chartRows: 16 };
// the settle-up row on Summary: which column holds what (1-based)
var SETTLE = { amount: 4, date: 5, note: 6, tick: 9, del: 8 };

// record a payment / delete one / undo a delete (all in the shared space). req: {from, to, amount, date, note}; dels: [{id, undo}]
function settleApply_(shared, req, dels, trash, now, uid) {
  var out = { changed: false, made: false, late: false, touched: {}, trash: [], restored: [] };
  var put = function (rec) { shared.tx[rec.id] = rec; out.touched[rec.id] = rec; out.changed = true; };
  var live = function (id) { var m = shared.members[id]; return m && !m.deleted; };
  if (req && live(req.from) && live(req.to) && req.from !== req.to && req.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(req.date || '')) {
    put({ id: uid(), kind: 'transfer', date: req.date, amount: r2_(req.amount), merchant: 'Settle up', desc: 'Settle up', currency: shared.currency || 'CHF',
      category: null, paidBy: req.from, toMember: req.to, split: null, note: norm_(req.note), source: 'sheet', hash: '', createdAt: now, updatedAt: now });
    out.made = true;
  }
  (dels || []).forEach(function (d) {
    var t = shared.tx[d.id];
    if (!d.undo) {
      if (t && !t.deleted && t.kind === 'transfer') { out.trash.push({ id: d.id, src: 's', rec: t }); put({ id: d.id, deleted: true, updatedAt: now }); }
    } else {
      var g = trash[d.id];
      if (g && g.rec && (!t || t.deleted)) { var rec = JSON.parse(JSON.stringify(g.rec)); rec.updatedAt = now; put(rec); out.restored.push(d.id); }
      else if (!g && t && t.deleted) out.late = true;
    }
  });
  return out;
}
function monLabel_(k) { return MON_[+k.slice(5, 7) - 1] + ' ' + k.slice(2, 4); }
function addMonths_(k, n) { var y = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + pad_(m + 1); }
function money_(cur, n) {
  var p = Math.abs(r2_(n)).toFixed(2).split('.');
  return (n < -0.004 ? '-' : '') + cur + ' ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1];
}
function names_(list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; }

function summary_(shared, priv, cfg, stamp, today, extra) {
  extra = extra || {};
  var me = cfg.me, ms = members_(shared), cur = shared.currency || 'CHF', all = live_(shared.tx);
  var G = [], F = [], D = [], charts = [];
  var put = function (grid, r, c, v) { while (grid.length < r) grid.push([]); var row = grid[r - 1]; while (row.length < c) row.push(''); row[c - 1] = v; };
  var st = function (r, c, nr, nc, k, x) { F.push({ r: r, c: c, nr: nr, nc: nc, k: k, x: x || null }); };
  var who = function (id) { return id === me ? 'You' : memberName_(shared, id); };
  var thisM = today.slice(0, 7), thisY = today.slice(0, 4), lastM = addMonths_(thisM, -1);

  // ---- numbers ----
  // what I spent: my share of shared + my private, per month / year, and per category
  var spend = {}, cats = {};
  var add = function (date, cat, v) {
    if (!v) return;
    [date.slice(0, 7), date.slice(0, 4)].forEach(function (k) { spend[k] = (spend[k] || 0) + v; var o = cats[k] || (cats[k] = {}); o[cat] = (o[cat] || 0) + v; });
  };
  all.forEach(function (t) { if (t.kind === 'expense') add(t.date, catName_(shared, t.category), shares_(shared, t)[me] || 0); });
  if (priv) live_(priv.tx).forEach(function (t) { if (t.kind === 'expense' && !hidCat_(priv, t.category)) add(t.date, catName_(priv, t.category), t.amount); });

  // shared, per month: who paid, paid back, how my balance moved
  var months = {};
  all.forEach(function (t) {
    var m = t.date.slice(0, 7), o = months[m] || (months[m] = { total: 0, paid: {}, pay: 0, list: [] });
    o.list.push(t);
    if (t.kind === 'expense') { o.total += t.amount; o.paid[t.paidBy] = (o.paid[t.paidBy] || 0) + t.amount; }
    else if (t.kind === 'transfer') o.pay += t.amount;
  });
  var mKeys = Object.keys(months).sort(), run = 0, balAt = {}, lines = [];
  mKeys.forEach(function (m) {
    var o = months[m], d = balances_(shared, o.list)[me] || 0; run += d; balAt[m] = run;
    lines.push({ m: m, cells: [r2_(o.total)].concat(ms.map(function (x) { return r2_(o.paid[x.id] || 0); }), [r2_(o.pay), r2_(d), r2_(run)]) });
  });

  // chart window: the last 12 months up to this month (not before the first purchase)
  var firstM = Object.keys(spend).filter(function (k) { return k.length === 7; }).concat(mKeys).sort()[0] || thisM;
  var endM = thisM, startM = addMonths_(endM, -11); if (firstM > startM) startM = firstM < endM ? firstM : endM;
  var win = []; for (var k = startM; k <= endM; k = addMonths_(k, 1)) win.push(k);

  // ---- header + cards ----
  put(G, 1, 1, 'Summary'); st(1, 1, 1, 6, 'title');
  put(G, 2, 1, 'Updated ' + stamp + ' · same numbers as the app · amounts in ' + cur); st(2, 1, 1, 8, 'muted');

  var card = function (i, label, big, sub, tone) {
    var c = 1 + i * 3, r = DASH.cardRow;
    put(G, r, c, "'" + label); put(G, r + 1, c, "'" + big); put(G, r + 2, c, "'" + sub); // ' = always text
    st(r, c, 3, 3, 'card', tone || 'plain');
  };
  var net = balances_(shared, all), debts = settleUp_(net), mine = r2_(net[me] || 0);
  if (mine > 0.004) card(0, 'WHO OWES WHOM', money_(cur, mine), names_(debts.filter(function (d) { return d.to === me; }).map(function (d) { return who(d.from); })) + (debts.filter(function (d) { return d.to === me; }).length > 1 ? ' owe you' : ' owes you'), 'good');
  else if (mine < -0.004) card(0, 'WHO OWES WHOM', money_(cur, -mine), 'You owe ' + names_(debts.filter(function (d) { return d.from === me; }).map(function (d) { return who(d.to); })), 'bad');
  else card(0, 'WHO OWES WHOM', 'All square ✓', debts.length ? debts.map(function (d) { return who(d.from) + ' → ' + who(d.to) + ' ' + money_(cur, d.amount); }).join(' · ') : 'Nobody owes anything', 'good');

  card(1, 'YOU SPENT · ' + monLabel_(thisM).toUpperCase(), money_(cur, spend[thisM] || 0), monLabel_(lastM) + ': ' + money_(cur, spend[lastM] || 0));

  var yStart = firstM.slice(0, 4) === thisY ? +firstM.slice(5, 7) : 1, nMon = Math.max(1, +thisM.slice(5, 7) - yStart + 1);
  card(2, 'YOU SPENT · ' + thisY, money_(cur, spend[thisY] || 0), '≈ ' + money_(cur, (spend[thisY] || 0) / nMon) + ' a month');

  var Y = spend[thisY] ? thisY : (Object.keys(spend).filter(function (x) { return x.length === 4; }).sort().pop() || thisY);
  var yc = cats[Y] || {}, cl = Object.keys(yc).filter(function (c) { return yc[c] > 0.004; }).sort(function (a, b) { return yc[b] - yc[a]; });
  if (cl.length) card(3, 'TOP CATEGORY · ' + Y, cl[0], money_(cur, yc[cl[0]]) + (spend[Y] > 0.004 ? ' · ' + Math.round(100 * yc[cl[0]] / spend[Y]) + '% of ' + Y : ''));
  else card(3, 'TOP CATEGORY', '—', 'No spending yet');

  // ---- settle up: the suggested payment (one that involves me first); amount, date and note can be changed; tick = record ----
  var sr = DASH.settleRow, ui = { row: sr, ledger: {} };
  var d0 = debts.filter(function (d) { return d.from === me || d.to === me; })[0] || debts[0];
  if (d0) {
    var dr = extra.draft && extra.draft.from === d0.from && extra.draft.to === d0.to ? extra.draft : {};
    ui.from = d0.from; ui.to = d0.to; ui.date = dr.date || today;
    [['AMOUNT', SETTLE.amount], ['DATE', SETTLE.date], ['NOTE', SETTLE.note], ['RECORD', SETTLE.tick]].forEach(function (x) { put(G, sr - 1, x[1], "'" + x[0]); st(sr - 1, x[1], 1, 1, 'label'); });
    put(G, sr, 1, "'" + (d0.from === me ? 'You pay ' + who(d0.to) : who(d0.from) + (d0.to === me ? ' pays you' : ' pays ' + who(d0.to))));
    st(sr, 1, 1, 3, 'settleLabel', d0.to === me ? 'good' : d0.from === me ? 'bad' : 'plain');
    put(G, sr, SETTLE.amount, dr.amount > 0 ? dr.amount : d0.amount); st(sr, SETTLE.amount, 1, 1, 'input'); st(sr, SETTLE.amount, 1, 1, 'money');
    put(G, sr, SETTLE.date, dr.date || today); st(sr, SETTLE.date, 1, 1, 'input'); st(sr, SETTLE.date, 1, 1, 'date');
    put(G, sr, SETTLE.note, "'" + (dr.note || '')); st(sr, SETTLE.note, 1, SETTLE.tick - SETTLE.note, 'input');
    put(G, sr, SETTLE.tick, false); st(sr, SETTLE.tick, 1, 1, 'tick');
    put(G, sr, SETTLE.tick + 1, "'← tick to record this payment"); st(sr, SETTLE.tick + 1, 1, 3, 'muted');
  } else { put(G, sr, 1, "'Nothing to settle: all square ✓"); st(sr, 1, 1, 6, 'settleLabel', 'good'); }

  // ---- chart data (hidden _charts tab) + chart specs ----
  var dc = 1, block = function (head, rows) {
    var c0 = dc;
    head.forEach(function (h, j) { put(D, 1, c0 + j, "'" + h); });
    rows.forEach(function (r, i) { r.forEach(function (v, j) { put(D, i + 2, c0 + j, v); }); });
    dc += head.length + 1;
    return [1, c0, rows.length + 1, head.length];
  };
  var R0 = DASH.chartRow, R1 = DASH.chartRow + DASH.chartRows + 1;
  charts.push({ type: 'column', title: 'What you spent, per month', at: [R0, 1], colors: [UI_.bar],
    range: block(['Month', 'You spent'], win.map(function (m) { return ["'" + monLabel_(m), r2_(spend[m] || 0)]; })) });

  var top = cl.slice(0, 6), rest = cl.slice(6).reduce(function (a, c) { return a + yc[c]; }, 0);
  var pie = top.map(function (c) { return ["'" + c, r2_(yc[c])]; }); if (rest > 0.004) pie.push(['Everything else', r2_(rest)]);
  if (!pie.length) pie.push(['Nothing yet', 0]);
  charts.push({ type: 'pie', title: 'Where your money went · ' + Y, at: [R0, 7], colors: PAL_, range: block(['Category', 'Spent'], pie) });

  charts.push({ type: 'stacked', title: 'Who paid for shared things', at: [R1, 1], colors: PAL_,
    range: block(['Month'].concat(ms.map(function (x) { return who(x.id); })), win.map(function (m) {
      var o = months[m]; return ["'" + monLabel_(m)].concat(ms.map(function (x) { return o ? r2_(o.paid[x.id] || 0) : 0; }));
    })) });

  var carry = 0, bk = 0;
  charts.push({ type: 'line', title: 'Your balance (+ = owed to you)', at: [R1, 7], colors: [UI_.bar],
    range: block(['Month', 'Balance'], win.map(function (m) {
      while (bk < mKeys.length && mKeys[bk] <= m) carry = balAt[mKeys[bk++]];
      return ["'" + monLabel_(m), r2_(carry)];
    })) });

  // ---- tables below the charts ----
  var r = R1 + DASH.chartRows + 2;
  var table = function (title, head, rows, moneyFrom, signedCols) {
    put(G, r, 1, title); st(r, 1, 1, Math.max(6, head.length), 'section'); r++;
    head.forEach(function (h, j) { put(G, r, 1 + j, "'" + h); }); st(r, 1, 1, head.length, 'head'); r++;
    if (!rows.length) { put(G, r, 1, 'Nothing yet'); st(r, 1, 1, 3, 'muted'); r += 2; return; }
    rows.forEach(function (row, i) { row.forEach(function (v, j) { put(G, r + i, 1 + j, v); }); });
    st(r, 1, rows.length, head.length, 'body');
    st(r, moneyFrom, rows.length, head.length - moneyFrom + 1, 'money');
    (signedCols || []).forEach(function (c) { st(r, c, rows.length, 1, 'signed'); });
    r += rows.length + 1;
  };
  var n = ms.length;
  table('Shared, per month', ['Month', 'Shared spending'].concat(ms.map(function (x) { return who(x.id) + ' paid'; }), ['Paid back', 'Change for you', 'Balance (+ = owed to you)']),
    lines.slice().reverse().map(function (l) { return ["'" + monLabel_(l.m)].concat(l.cells); }), 2, [n + 4, n + 5]);

  var catList = Object.keys(cats).reduce(function (acc, p) { Object.keys(cats[p]).forEach(function (c) { if (acc.indexOf(c) < 0) acc.push(c); }); return acc; }, []);
  var catTot = {}; Object.keys(cats).filter(function (p) { return p.length === 4; }).forEach(function (p) { Object.keys(cats[p]).forEach(function (c) { catTot[c] = (catTot[c] || 0) + cats[p][c]; }); });
  catList.sort(function (a, b) { return (catTot[b] || 0) - (catTot[a] || 0); });
  var catRows = function (len, label) {
    return Object.keys(spend).filter(function (p) { return p.length === len; }).sort().reverse().map(function (p) {
      return ["'" + label(p), r2_(spend[p])].concat(catList.map(function (c) { return cats[p][c] ? r2_(cats[p][c]) : ''; }));
    });
  };
  table('Your spending by category, per month (your share of shared + your private)', ['Month', 'Total'].concat(catList), catRows(7, monLabel_), 2);
  table('Your spending by category, per year', ['Year', 'Total'].concat(catList), catRows(4, function (p) { return p; }), 2);

  // ---- every settle-up, newest first; Delete tick per row (a deleted one stays struck through for a while: tick again = Undo) ----
  var pays = all.filter(function (t) { return t.kind === 'transfer'; }).map(function (t) { return { t: t, dead: false }; })
    .concat((extra.trash || []).map(function (t) { return { t: t, dead: true }; }));
  pays.sort(function (a, b) { return a.t.date < b.t.date ? 1 : a.t.date > b.t.date ? -1 : (b.t.createdAt || 0) - (a.t.createdAt || 0); });
  put(G, r, 1, "'Settle-ups (payments between you)"); st(r, 1, 1, 6, 'section'); r++;
  ['Date', 'Paid by', 'To', 'Amount', 'Note', '', '', 'Delete'].forEach(function (h, j) { put(G, r, 1 + j, "'" + h); }); st(r, 1, 1, SETTLE.del, 'head'); r++;
  if (!pays.length) { put(G, r, 1, "'No settle-ups yet"); st(r, 1, 1, 3, 'muted'); r++; }
  else {
    st(r, 1, pays.length, SETTLE.del, 'body'); st(r, 1, pays.length, 1, 'date'); st(r, 4, pays.length, 1, 'money'); st(r, SETTLE.del, pays.length, 1, 'tick');
    pays.forEach(function (x, i) {
      var t = x.t;
      [t.date, "'" + who(t.paidBy), "'" + who(t.toMember), r2_(+t.amount || 0), "'" + (x.dead ? 'deleted · tick again to undo' : norm_(t.note))].forEach(function (v, j) { put(G, r + i, 1 + j, v); });
      put(G, r + i, SETTLE.del, false);
      if (x.dead) st(r + i, 1, 1, SETTLE.del - 1, 'struck');
      ui.ledger[r + i] = { id: t.id, undo: x.dead };
    });
    r += pays.length;
  }

  var w = Math.max(DASH.cols, G.reduce(function (a, x) { return Math.max(a, x.length); }, 1));
  G = G.map(function (x) { x = x.slice(); while (x.length < w) x.push(''); return x; });
  var dw = D.reduce(function (a, x) { return Math.max(a, x.length); }, 1);
  D = D.map(function (x) { x = x.slice(); while (x.length < dw) x.push(''); return x; });
  return { grid: G, styles: F, data: D, charts: charts, ui: ui };
}

// =====================================================================================================
// Google glue
// =====================================================================================================

function onOpen() {
  SpreadsheetApp.getUi().createMenu('EvenSquare').addItem('Sync now', 'syncNow').addItem('Set up again', 'setup').addToUi();
}

/** Run once (select "setup" above, click Run, then Allow). Safe to run again; after an update that changes the tabs it rebuilds them from Drive. */
function setup() {
  var ss = SpreadsheetApp.getActive();
  var cfgSheet = ss.getSheetByName(SH.cfg);
  if (!cfgSheet) throw new Error('This Sheet was not made by EvenSquare (no _config tab). Create it from the app: Settings → Google Sheet.');
  var cfg = {};
  cfgSheet.getDataRange().getValues().forEach(function (r) { if (r[0]) cfg[String(r[0])] = String(r[1]); });
  if (!cfg.sharedFileId || !cfg.me) throw new Error('The _config tab is missing sharedFileId or me. Create the Sheet again from the app.');
  var lock = LockService.getScriptLock(); // the old version's triggers may still be running: wait for them
  lock.waitLock(60000);
  try { setupLocked_(ss, cfgSheet, cfg); } finally { lock.releaseLock(); }
  ss.setActiveSheet(ss.getSheetByName(SH.buy));
  ss.toast('Done. Row 1: pick a Year / Month to filter. Gold row: type a new purchase.', 'EvenSquare', 10);
}
function setupLocked_(ss, cfgSheet, cfg) {
  var props = PropertiesService.getDocumentProperties();
  var rebuild = props.getProperty('layout') !== LAYOUT_V;
  props.setProperties({ cfg: JSON.stringify(cfg), dirty: '1' });
  props.deleteProperty('seen'); props.deleteProperty('lastEdit');
  cfgSheet.hideSheet();

  var buy = ss.getSheetByName(SH.buy) || ss.insertSheet(SH.buy, 0);
  var pv = ss.getSheetByName(SH.priv) || ss.insertSheet(SH.priv, 1);
  var sum = ss.getSheetByName(SH.sum) || ss.insertSheet(SH.sum, 2);
  var snap = ss.getSheetByName(SH.snap) || ss.insertSheet(SH.snap);
  snap.hideSheet();
  ss.getSheets().forEach(function (s) { if ([SH.buy, SH.priv, SH.sum, SH.snap, SH.cfg, SH.chart].indexOf(s.getName()) < 0 && s.getLastRow() === 0) ss.deleteSheet(s); });
  [buy, pv, sum].forEach(function (s, i) { ss.setActiveSheet(s); ss.moveActiveSheet(i + 1); });
  if (rebuild) {
    // new layout: everything is in the Drive files, so the tabs are rebuilt from them (the snapshot goes too,
    // otherwise the empty tabs would read as "every row deleted")
    [buy, pv].forEach(wipe_);
    snap.clear(); props.deleteProperty('sumHash');
  }
  props.setProperty('layout', LAYOUT_V); // only now: a sync before this would read the old columns
  formatTab_(buy, TABS.buy, 300); formatTab_(pv, TABS.priv, 300);

  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onEditSync').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('onChangeSync').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('minuteSync').timeBased().everyMinutes(1).create();

  oldFilterViews_(ss);
  syncLocked_(true);
}

function wipe_(sh) {
  if (sh.getFilter()) sh.getFilter().remove();
  sh.getBandings().forEach(function (b) { b.remove(); });
  sh.clearConditionalFormatRules();
  var all = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
  all.clearDataValidations(); all.clearNote();
  sh.clear();
  sh.setFrozenRows(0);
  sh.showColumns(1, sh.getMaxColumns());
}

// columns, colours, number formats, tick boxes, pinned rows, stripes, the filter. Run at setup and when the tab grows.
function formatTab_(sh, T, spare) {
  var n = T.n, vis = T.c.year; // Year, Month, ID are the last three columns: hidden
  ensureRows_(sh, TOP.first + (spare || 0));
  if (sh.getMaxColumns() < n) sh.insertColumnsAfter(sh.getMaxColumns(), n - sh.getMaxColumns());
  var max = sh.getMaxRows(), body = max - TOP.entry + 1;
  sh.setFrozenRows(TOP.entry);
  T.widths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.hideColumns(vis + 1, n - vis);

  sh.getRange(TOP.pick, 1, 1, vis).setBackground(UI_.accentSoft).setFontColor(UI_.accent).setFontWeight('bold').setVerticalAlignment('middle');
  sh.setRowHeight(TOP.pick, 34);
  sh.getRange(TOP.head, 1, 1, n).setValues([T.head]);
  sh.getRange(TOP.head, 1, 1, vis).setBackground(UI_.accent).setFontColor('#f7f2e6').setFontWeight('bold').setFontSize(10).setVerticalAlignment('middle');
  sh.setRowHeight(TOP.head, 30);
  sh.getRange(TOP.entry, 1, 1, vis).setBackground(UI_.goldSoft);
  sh.getRange(TOP.entry, 1).setNote('Type a new purchase in this gold row: What + Amount is enough (no date = today). It moves into the list by itself, and a new empty row appears here.');
  sh.setRowHeight(TOP.entry, 28);

  sh.getRange(TOP.entry, T.c.date + 1, body, 1).setNumberFormat('dd.mm.yyyy');
  sh.getRange(TOP.entry, T.c.amount + 1, body, 1).setNumberFormat('#,##0.00');
  sh.getRange(TOP.entry, T.c.year + 1, body, 2).setNumberFormat('0');
  // a tick-box rule, not insertCheckboxes(): that one would reset every tick to unticked
  sh.getRange(TOP.entry, T.c.priv + 1, body, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build()).setHorizontalAlignment('center');
  // filled in by the sync (typing there is undone): grey, so it is clear they are not for editing
  ['cur', 'share'].forEach(function (k) { if (k in T.c) sh.getRange(TOP.entry, T.c[k] + 1, body, 1).setFontColor(UI_.muted); });
  if ('share' in T.c) sh.getRange(TOP.entry, T.c.share + 1, body, 1).setNumberFormat('#,##0.00');

  sh.getBandings().forEach(function (b) { b.remove(); });
  sh.getRange(TOP.first, 1, max - TOP.first + 1, vis).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false)
    .setFirstRowColor(UI_.paper).setSecondRowColor(UI_.band);

  if (sh.getFilter()) sh.getFilter().remove();
  sh.getRange(TOP.head, 1, max - TOP.head + 1, n).createFilter();
  applyPick_(sh, T);
}

// Year / Month pickers in row 1, live totals of what is shown, category + Paid by dropdowns, colours per person and category
function dropdowns_(sh, T, shared, priv, years) {
  var max = sh.getMaxRows(), body = max - TOP.entry + 1, me = JSON.parse(PropertiesService.getDocumentProperties().getProperty('cfg') || '{}').me;
  var list = function (l) { return SpreadsheetApp.newDataValidation().requireValueInList(l, true).setAllowInvalid(false).build(); };
  var pick = sh.getRange(TOP.pick, 1, 1, 2), pv = pick.getValues()[0];
  sh.getRange(TOP.pick, 1).setDataValidation(list(['All years'].concat(years.map(String))));
  sh.getRange(TOP.pick, 2).setDataValidation(list(['All months'].concat(MONTHS_)));
  if (!pv[0] || years.map(String).indexOf(String(pv[0])) < 0) pv[0] = 'All years';
  if (!pv[1]) pv[1] = 'All months';
  pick.setValues([pv]);
  var L = function (k) { return String.fromCharCode(65 + T.c[k]); };
  var tot = function (k) { sh.getRange(TOP.pick, T.c[k] + 1).setFormula('=SUBTOTAL(109,' + L(k) + TOP.first + ':' + L(k) + ')').setNumberFormat('"Σ "#,##0.00'); };
  tot('amount'); if ('share' in T.c) tot('share');

  // tick boxes again on every redraw: deleting or moving rows can leave a cell with plain TRUE / FALSE text
  sh.getRange(TOP.entry, T.c.priv + 1, body, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build()).setHorizontalAlignment('center');
  var cats = {}; [shared, priv].forEach(function (s) { if (s) live_(s.categories).forEach(function (c) { cats[c.name] = 1; }); });
  var any = function (l) { return SpreadsheetApp.newDataValidation().requireValueInList(l, true).setAllowInvalid(true).build(); };
  var catNames = Object.keys(cats);
  if (catNames.length) sh.getRange(TOP.entry, T.c.cat + 1, body, 1).setDataValidation(any(catNames));
  var ms = members_(shared);
  if ('paid' in T.c && ms.length) sh.getRange(TOP.entry, T.c.paid + 1, body, 1).setDataValidation(any(ms.map(function (m) { return m.name; })));

  // colours: a soft tag colour per category, a tint per person on Paid by
  var rules = [], rng = function (k) { return sh.getRange(TOP.first, T.c[k] + 1, max - TOP.first + 1, 1); };
  catNames.sort().forEach(function (name, i) {
    var c = TAGS_[i % TAGS_.length];
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(name).setBackground(c[0]).setFontColor(c[1]).setRanges([rng('cat')]).build());
  });
  if ('paid' in T.c) ms.forEach(function (m) {
    var mine = m.id === me;
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(m.name).setBackground(mine ? UI_.goodSoft : UI_.goldSoft).setFontColor(mine ? UI_.good : '#7a5c2e').setBold(true).setRanges([rng('paid')]).build());
  });
  sh.setConditionalFormatRules(rules);
}

// row 1 picked → filter: keep the typing row and rows without ID, plus the chosen year / month
function applyPick_(sh, T) {
  var v = sh.getRange(TOP.pick, 1, 1, 2).getValues()[0];
  var f = sh.getFilter() || sh.getRange(TOP.head, 1, sh.getMaxRows() - TOP.head + 1, T.n).createFilter();
  var formula = pickFormula_(T, v[0], v[1]);
  if (formula) f.setColumnFilterCriteria(T.c.id + 1, SpreadsheetApp.newFilterCriteria().whenFormulaSatisfied(formula).build());
  else f.removeColumnFilterCriteria(T.c.id + 1);
  if (T.key === 'priv') { // hidden categories (set in the app) stay out of sight
    var hid = JSON.parse(PropertiesService.getDocumentProperties().getProperty('hidCats') || '[]');
    if (hid.length) f.setColumnFilterCriteria(T.c.cat + 1, SpreadsheetApp.newFilterCriteria().setHiddenValues(hid).build());
    else f.removeColumnFilterCriteria(T.c.cat + 1);
  }
}

// the tab's rows from the typing row down, without the empty rows at the end
// (not getLastRow(): tick boxes count as filled, so that is always the very last row)
function tabValues_(sh, T) {
  var max = sh.getMaxRows();
  if (max < TOP.entry) return [];
  var v = sh.getRange(TOP.entry, 1, max - TOP.entry + 1, T.n).getValues(), n = v.length;
  while (n > 1 && rowEmpty_(v[n - 1], T)) n--;
  return v.slice(0, n);
}
function sameVals_(a, b) {
  return a.length === b.length && JSON.stringify(a) === JSON.stringify(b);
}

// a thin line under the last purchase of each month
function monthLines_(sh, T, months, oldLen) {
  var vis = T.c.year, last = String.fromCharCode(64 + vis), len = Math.max(months.length, oldLen);
  if (len > 1) sh.getRange(TOP.first, 1, len - 1, vis).setBorder(false, false, false, false, false, false);
  var a1 = [];
  for (var j = 1; j < months.length; j++) {
    if (months[j] && months[j] !== months[j + 1] && months[j + 1] !== undefined) a1.push('A' + (TOP.entry + j) + ':' + last + (TOP.entry + j));
  }
  if (a1.length) sh.getRangeList(a1).setBorder(null, null, true, null, null, null, UI_.rule, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
}

// the sync made purchases but the tab changed meanwhile: just give those rows their ID (the next run draws the rest)
function stampIds_(x, vals, created, fmt, year) {
  var T = x.T, taken = {};
  created.forEach(function (c) {
    if (c.tab !== T.key) return;
    for (var i = 0; i < vals.length; i++) {
      if (taken[i]) continue;
      var r = readRow_(vals[i], fmt, year, T);
      if (sameTyped_(r, c.f, c.from)) { taken[i] = true; x.sh.getRange(TOP.entry + i, T.c.id + 1).setValue("'" + c.id); return; }
    }
    // changed meanwhile (e.g. a new amount): the row at the same place, if it still has no ID, is that purchase;
    // the next run then sees the change as an edit instead of making a second purchase
    var at = c.ti;
    if (at != null && vals[at] && !taken[at] && !norm_(vals[at][T.c.id]) && !rowEmpty_(vals[at], T)) { taken[at] = true; x.sh.getRange(TOP.entry + at, T.c.id + 1).setValue("'" + c.id); }
  });
}

function oldFilterViews_(ss) {
  try {
    if (typeof Sheets === 'undefined') return;
    var id = ss.getId(), reqs = [];
    var got = Sheets.Spreadsheets.get(id, { fields: 'sheets(filterViews(filterViewId,title))' });
    (got.sheets || []).forEach(function (s) { (s.filterViews || []).forEach(function (v) { if (/^ES · /.test(v.title)) reqs.push({ deleteFilterView: { filterId: v.filterViewId } }); }); });
    if (reqs.length) Sheets.Spreadsheets.batchUpdate({ requests: reqs }, id);
  } catch (e) { console.warn('Old filter views not removed: ' + e); }
}

function syncNow() { PropertiesService.getDocumentProperties().setProperty('dirty', '1'); sync_(true); SpreadsheetApp.getActive().toast('Synced', 'EvenSquare', 3); }
function onEditSync(e) {
  var sh = e && e.range ? e.range.getSheet() : null, name = sh ? sh.getName() : SH.buy;
  if (name === SH.sum) { summaryEdit_(e); return; }
  var T = name === SH.buy ? TABS.buy : name === SH.priv ? TABS.priv : null;
  if (!T) return;
  var props = PropertiesService.getDocumentProperties();
  if (sh && typeof e.range.getRow === 'function') {
    var r1 = e.range.getRow(), r2 = e.range.getLastRow();
    if (r1 === TOP.pick && r2 === TOP.pick) { // Year / Month picked: filter only (after a running sync, which may be redoing the filter)
      var lock = LockService.getScriptLock();
      if (lock.tryLock(5000)) { try { applyPick_(sh, T); } finally { lock.releaseLock(); } }
      else props.setProperty('dirty', '1');
      return;
    }
    props.setProperty('lastEdit', JSON.stringify({ tab: T.key, r1: r1, r2: r2, at: Date.now() }));
  }
  props.setProperty('dirty', '1');
  sync_(false);
}
function onChangeSync(e) {
  if (e && ['REMOVE_ROW', 'OTHER'].indexOf(e.changeType) < 0) return; // typing/pasting is handled by onEditSync
  PropertiesService.getDocumentProperties().setProperty('dirty', '1');
  sync_(false);
}
function minuteSync() { sync_(false); }

// Summary: the settle-up row (typing there is kept as a draft; the tick records) and the Delete / Undo ticks of the list.
// Each request is its own property, so two quick ticks never overwrite each other; unticking before the sync ran cancels.
function summaryEdit_(e) {
  if (!e || !e.range || typeof e.range.getRow !== 'function') return;
  var props = PropertiesService.getDocumentProperties(), ui = JSON.parse(props.getProperty('settleUi') || 'null');
  if (!ui) return;
  var ss = SpreadsheetApp.getActive(), sum = ss.getSheetByName(SH.sum), r1 = e.range.getRow(), r2 = e.range.getLastRow(), c = e.range.getColumn();
  var tz = ss.getSpreadsheetTimeZone(), fmt = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); };
  var cell = function (r, col) { return sum.getRange(r, col).getValue(); };
  if (r1 === ui.row && r2 === ui.row && ui.from) {
    var r = ui.row, date = parseDate_(cell(r, SETTLE.date), fmt, +fmt(new Date()).slice(0, 4));
    var form = { from: ui.from, to: ui.to, amount: parseAmount_(cell(r, SETTLE.amount)), date: date, note: norm_(cell(r, SETTLE.note)) };
    if (c !== SETTLE.tick) { // a draft: the date only when changed by hand, so an old draft does not keep an old "today"
      props.setProperty('settleDraft', JSON.stringify({ from: form.from, to: form.to, amount: form.amount, date: date && date !== ui.date ? date : null, note: form.note }));
      return;
    }
    if (cell(r, SETTLE.tick) !== true) { props.deleteProperty('settleReq'); return; }
    if (!(form.amount > 0) || !form.date) {
      sum.getRange(r, SETTLE.tick).setValue(false);
      ss.toast('Fill in an amount above 0 and a date first.', 'EvenSquare', 8); return;
    }
    props.setProperties({ settleReq: JSON.stringify(form), dirty: '1' });
    ss.toast('Recording the payment…', 'EvenSquare', 4);
    sync_(false); return;
  }
  if (c !== SETTLE.del) return;
  var any = false;
  for (var r = r1; r <= r2; r++) {
    var row = ui.ledger && ui.ledger[r]; if (!row) continue;
    if (cell(r, SETTLE.del) === true) { props.setProperty('settleDel:' + row.id, row.undo ? 'undo' : 'del'); any = true; }
    else props.deleteProperty('settleDel:' + row.id);
  }
  if (any) { props.setProperty('dirty', '1'); sync_(false); }
}

// [[i,…],[i+1,…],[i+5,…]] → [[[i,…],[i+1,…]], [[i+5,…]]]: one Sheets call per block of neighbouring rows
function runs_(list) {
  var out = [];
  list.forEach(function (w) { var last = out[out.length - 1]; if (last && last[last.length - 1][0] === w[0] - 1) last.push(w); else out.push([w]); });
  return out;
}
function ensureRows_(sh, n) { var max = sh.getMaxRows(); if (max < n) sh.insertRowsAfter(max, n - max); }
function drawSummary_(ss, out) {
  var was = ss.getActiveSheet(); // inserting a tab makes it active: put the person back afterwards
  var sum = ss.getSheetByName(SH.sum) || ss.insertSheet(SH.sum, 1);
  var dat = ss.getSheetByName(SH.chart) || ss.insertSheet(SH.chart);
  if (was && ss.getActiveSheet().getName() !== was.getName()) ss.setActiveSheet(was);
  var G = out.grid, W = G[0].length;
  ensureRows_(sum, G.length + 5);
  sum.getCharts().forEach(function (c) { sum.removeChart(c); });
  if (sum.getMaxColumns() < W) sum.insertColumnsAfter(sum.getMaxColumns(), W - sum.getMaxColumns());
  var whole = sum.getRange(1, 1, sum.getMaxRows(), sum.getMaxColumns());
  whole.breakApart(); whole.clearDataValidations(); sum.clear();
  whole.setFontColor(UI_.ink).setVerticalAlignment('middle');
  sum.getRange(1, 1, G.length, W).setValues(G);
  sum.setHiddenGridlines(true);
  for (var c = 1; c <= W; c++) sum.setColumnWidth(c, DASH.colW);
  sum.setRowHeight(1, 40); sum.setRowHeight(3, 10);
  sum.setRowHeights(DASH.cardRow, 3, 26); sum.setRowHeight(DASH.cardRow + 1, 40); sum.setRowHeight(DASH.settleRow - 1, 20); sum.setRowHeight(DASH.settleRow, 34); sum.setRowHeight(DASH.settleRow + 1, 12);

  out.styles.forEach(function (s) {
    var g = sum.getRange(s.r, s.c, s.nr, s.nc);
    if (s.k === 'title') g.setFontSize(20).setFontWeight('bold').setFontColor(UI_.accent);
    else if (s.k === 'muted') g.setFontSize(9).setFontColor(UI_.muted);
    else if (s.k === 'section') g.setFontSize(12).setFontWeight('bold').setFontColor(UI_.accent)
      .setBorder(null, null, true, null, null, null, UI_.line, SpreadsheetApp.BorderStyle.SOLID);
    else if (s.k === 'head') g.setBackground(UI_.accent).setFontColor('#f7f2e6').setFontWeight('bold').setFontSize(9).setWrap(true);
    else if (s.k === 'body') {
      var bg = []; for (var i = 0; i < s.nr; i++) { var row = []; for (var j = 0; j < s.nc; j++) row.push(i % 2 ? UI_.band : UI_.paper); bg.push(row); }
      g.setBackgrounds(bg).setFontSize(10);
      sum.getRange(s.r, s.c, s.nr, 1).setFontWeight('bold');
    }
    else if (s.k === 'money') g.setNumberFormat('#,##0.00');
    else if (s.k === 'signed') g.setNumberFormat('+#,##0.00;-#,##0.00;0.00').setFontWeight('bold');
    else if (s.k === 'label') g.setFontSize(8).setFontWeight('bold').setFontColor(UI_.muted).setVerticalAlignment('bottom');
    else if (s.k === 'settleLabel') g.merge().setFontSize(12).setFontWeight('bold').setFontColor(s.x === 'good' ? UI_.good : s.x === 'bad' ? UI_.bad : UI_.ink);
    else if (s.k === 'input') { if (s.nc > 1) g.merge(); g.setBackground('#ffffff').setFontWeight('bold').setBorder(true, true, true, true, null, null, UI_.line, SpreadsheetApp.BorderStyle.SOLID); }
    else if (s.k === 'date') g.setNumberFormat('dd.mm.yyyy').setHorizontalAlignment('left');
    else if (s.k === 'tick') g.setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build()).setHorizontalAlignment('center');
    else if (s.k === 'struck') g.setFontLine('line-through').setFontColor(UI_.muted);
    else if (s.k === 'card') {
      var bgc = s.x === 'good' ? UI_.goodSoft : s.x === 'bad' ? UI_.badSoft : UI_.soft, ink = s.x === 'good' ? UI_.good : s.x === 'bad' ? UI_.bad : UI_.ink;
      g.setBackground(bgc).setBorder(true, true, true, true, null, null, '#ffffff', SpreadsheetApp.BorderStyle.SOLID_THICK);
      for (var k = 0; k < 3; k++) sum.getRange(s.r + k, s.c, 1, s.nc).merge().setHorizontalAlignment('left');
      sum.getRange(s.r, s.c).setFontSize(8).setFontWeight('bold').setFontColor(UI_.muted).setVerticalAlignment('bottom');
      sum.getRange(s.r + 1, s.c).setFontSize(18).setFontWeight('bold').setFontColor(ink);
      sum.getRange(s.r + 2, s.c).setFontSize(9).setFontColor(UI_.ink2).setVerticalAlignment('top');
    }
  });
  // signed balance cells: green when owed to you, red when you owe
  sum.clearConditionalFormatRules();
  sum.setConditionalFormatRules(out.styles.filter(function (s) { return s.k === 'signed'; }).reduce(function (acc, s) {
    var g = sum.getRange(s.r, s.c, s.nr, s.nc);
    acc.push(SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0.004).setFontColor(UI_.good).setRanges([g]).build());
    acc.push(SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(-0.004).setFontColor(UI_.bad).setRanges([g]).build());
    return acc;
  }, []));

  // chart data lives on the hidden _charts tab
  dat.clear();
  if (out.data.length) dat.getRange(1, 1, out.data.length, out.data[0].length).setValues(out.data);
  if (!dat.isSheetHidden()) dat.hideSheet();

  var cw = DASH.colW * 6 - 10, ch = DASH.chartRows * 21 - 6;
  out.charts.forEach(function (spec) {
    var b = sum.newChart();
    b = spec.type === 'pie' ? b.asPieChart() : spec.type === 'line' ? b.asLineChart() : b.asColumnChart();
    if (spec.type === 'stacked') b.setStacked();
    b.addRange(dat.getRange(spec.range[0], spec.range[1], spec.range[2], spec.range[3]))
      .setNumHeaders(1)
      .setPosition(spec.at[0], spec.at[1], 4, 0)
      .setOption('title', spec.title)
      .setOption('titleTextStyle', { color: UI_.ink, fontSize: 13, bold: true })
      .setOption('width', cw).setOption('height', ch)
      .setOption('backgroundColor', { fill: UI_.paper, stroke: UI_.grid, strokeWidth: 1 })
      .setOption('colors', spec.colors);
    if (spec.type === 'pie') b.setOption('pieHole', 0.55).setOption('pieSliceText', 'percentage').setOption('legend', { position: 'right', textStyle: { color: UI_.ink2, fontSize: 10 } })
      .setOption('pieSliceBorderColor', UI_.paper);
    else {
      b.setOption('legend', { position: spec.type === 'stacked' ? 'top' : 'none', textStyle: { color: UI_.ink2, fontSize: 10 } })
        .setOption('vAxis', { format: '#,##0', gridlines: { color: UI_.grid }, minorGridlines: { count: 0 }, textStyle: { color: UI_.muted, fontSize: 9 } })
        .setOption('hAxis', { textStyle: { color: UI_.muted, fontSize: 9 } })
        .setOption('bar', { groupWidth: '62%' });
      if (spec.type === 'line') b.setOption('curveType', 'function').setOption('pointSize', 5).setOption('lineWidth', 3);
    }
    sum.insertChart(b.build());
  });
}

function fileAt_(id) { var f = DriveApp.getFileById(id); return { at: f.getLastUpdated().getTime(), file: f }; }
function readFile_(id) {
  var f = DriveApp.getFileById(id);
  return { at: f.getLastUpdated().getTime(), data: JSON.parse(f.getBlob().getDataAsString('UTF-8')), file: f };
}
function stripLocal_(s) { var o = {}; Object.keys(s).forEach(function (k) { if (k !== 'lastSyncedAt') o[k] = s[k]; }); return o; }

function sync_(force) {
  var lock = LockService.getScriptLock(); // the script belongs to this one Sheet; also works in time triggers
  if (!lock.tryLock(force ? 60000 : 25000)) return; // another run is busy; the dirty flag makes the next one pick this up
  try { syncLocked_(force); }
  finally { lock.releaseLock(); }
}

function syncLocked_(force) {
  var props = PropertiesService.getDocumentProperties();
  var cfg = JSON.parse(props.getProperty('cfg') || 'null');
  if (!cfg) return;
  var ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone();
  var fmt = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); };
  if (props.getProperty('layout') !== LAYOUT_V) { ss.toast('EvenSquare was updated: click EvenSquare → Set up again (once).', 'EvenSquare', 20); return; }
  var tabs = [TABS.buy, TABS.priv].map(function (T) { return { T: T, sh: ss.getSheetByName(T.name) }; });
  var lost_ = tabs.filter(function (x) { return !x.sh; })[0];
  if (lost_) { ss.toast('The "' + lost_.T.name + '" tab is missing: rename it back, or run Set up again.', 'EvenSquare', 15); return; }

  var S = fileAt_(cfg.sharedFileId), P = cfg.privateFileId ? fileAt_(cfg.privateFileId) : null; // dates only: cheap
  var seen = JSON.parse(props.getProperty('seen') || '{}');
  var dirty = props.getProperty('dirty') === '1' || Object.keys(props.getProperties()).some(function (k) { return k === 'settleReq' || k.indexOf('settleDel:') === 0; }); // a waiting settle-up counts too
  var cache = CacheService.getScriptCache();
  var recent = JSON.parse(cache.get('recent') || '{"s":{},"p":{}}');
  var trash = JSON.parse(cache.get('trash') || '{}'); // purchases deleted here lately: {id: {src, rec, at}}
  var stale = Date.now() - (+props.getProperty('full') || 0) > 15 * 60000; // full check every 15 min anyway
  if (!force && !dirty && !stale && seen.s === S.at && (!P || seen.p === P.at)) return; // nothing new anywhere: cheap exit
  props.deleteProperty('dirty'); // edits made from here on set it again
  S = readFile_(cfg.sharedFileId); if (P) P = readFile_(cfg.privateFileId);

  var shared = S.data, priv = P ? P.data : null;
  var hidJ = JSON.stringify(hidNames_(priv)), hidChanged = hidJ !== (props.getProperty('hidCats') || '[]');
  if (hidChanged) props.setProperty('hidCats', hidJ);
  // records written in the last minutes that another writer may have overwritten: put them back (newer wins anyway)
  var lost = { s: false, p: false };
  ['s', 'p'].forEach(function (k) {
    var sp = k === 's' ? shared : priv; if (!sp) return;
    Object.keys(recent[k]).forEach(function (id) { var r = recent[k][id], o = sp.tx[id]; if (!o || (o.updatedAt || 0) < (r.updatedAt || 0)) { sp.tx[id] = r; lost[k] = true; } });
  });

  // read both tabs + last snapshot, work out what the person changed
  var year = +Utilities.formatDate(new Date(), tz, 'yyyy'), today = fmt(new Date()), t0Edit = Date.now();
  var lastEdit = force ? null : JSON.parse(props.getProperty('lastEdit') || 'null'); // Sync now = done typing
  var sheet = [];
  tabs.forEach(function (x) {
    x.vals = tabValues_(x.sh, x.T);
    x.rows = x.vals.map(function (r, i) {
      var o = readRow_(r, fmt, year, x.T), at = TOP.entry + i;
      o.raw = r; o.tab = x.T.key; o.i = i;
      o.held = !!(lastEdit && lastEdit.tab === x.T.key && at >= lastEdit.r1 && at <= lastEdit.r2 && t0Edit - lastEdit.at < HOLD_MS);
      return o;
    });
    sheet = sheet.concat(x.rows);
  });
  var snapSheet = ss.getSheetByName(SH.snap) || ss.insertSheet(SH.snap).hideSheet();
  var snap = {};
  if (snapSheet.getLastRow() > 0) snapSheet.getRange(1, 1, snapSheet.getLastRow(), 3).getValues().forEach(function (r) { if (r[0]) try { snap[String(r[0])] = { src: String(r[1]), f: JSON.parse(r[2]) }; } catch (_) {} });
  var current = {};
  rowsFrom_(shared, priv, cfg).forEach(function (r) { current[r.id] = r; });

  var gone = function (id) {
    if (trash[id]) return trash[id];
    var a = shared.tx[id], b = priv && priv.tx[id];
    return (a && a.deleted) || (b && b.deleted) ? 'dead' : null;
  };
  var p = plan_(sheet, snap, current, gone, today);
  if (sheet.some(function (r) { return r.held && r.kind === 'pending'; })) props.setProperty('dirty', '1'); // look again in a minute
  var nSnap = Object.keys(snap).length;
  if ((p.deletes.length > MASS_DELETE && p.deletes.length > nSnap * 0.3) || (p.deletes.length >= 3 && p.deletes.length >= nSnap * 0.5)) {
    ss.toast(p.deletes.length + ' rows disappeared at once, so nothing was deleted and they are back. Delete fewer rows at a time, or in the app.', 'EvenSquare', 20);
    p.deletes = [];
  }

  var now = Date.now();
  var res = apply_(shared, priv, p, cfg, now, function () { return Utilities.getUuid(); });
  // settle-ups ticked on Summary (read and cleared together, so a tick made meanwhile waits for the next run)
  // (cleared only after Drive is written, so an error keeps them for the next run)
  var allProps = props.getProperties(), sreqRaw = allProps.settleReq || null, sreq = sreqRaw ? JSON.parse(sreqRaw) : null;
  var sdelKeys = Object.keys(allProps).filter(function (k) { return k.indexOf('settleDel:') === 0; });
  var sdel = sdelKeys.map(function (k) { return { id: k.slice(10), undo: allProps[k] === 'undo' }; });
  if (sreq || sdel.length) {
    var sres = settleApply_(shared, sreq, sdel, trash, now, function () { return Utilities.getUuid(); });
    if (sres.changed) { res.changed.s = true; Object.keys(sres.touched).forEach(function (id) { res.touched.s[id] = sres.touched[id]; }); }
    res.trash = res.trash.concat(sres.trash); sres.restored.forEach(function (id) { p.restores.push({ id: id }); });
    if (sreq && !sres.made) ss.toast('That payment could not be recorded: check the amount and date.', 'EvenSquare', 10);
    if (sres.late) ss.toast('Too late to undo that delete (only possible for 6 hours).', 'EvenSquare', 10);
    props.deleteProperty('sumHash'); // redraw Summary in any case, so the ticks go back
  }
  ['s', 'p'].forEach(function (k) {
    if (!res.changed[k] && !lost[k]) return;
    var F = k === 's' ? S : P, local = k === 's' ? shared : priv;
    var fresh = readFile_(F.file.getId()); // re-read right before writing: keeps what others wrote meanwhile
    var merged = mergeSpace_(local, fresh.data).merged;
    F.file.setContent(JSON.stringify(stripLocal_(merged)));
    if (k === 's') shared = merged; else priv = merged;
    Object.keys(res.touched[k]).forEach(function (id) { recent[k][id] = res.touched[k][id]; });
  });
  if (sreq || sdel.length) { // done: clear exactly what was read (a tick made meanwhile stays for the next run)
    if (sreq) { if (props.getProperty('settleReq') === sreqRaw) props.deleteProperty('settleReq'); props.deleteProperty('settleDraft'); }
    sdelKeys.forEach(function (k) { if (props.getProperty(k) === allProps[k]) props.deleteProperty(k); });
  }
  // keep written records for 10 minutes so an overwrite by a slower writer gets repaired on the next run
  var t0 = now - 10 * 60000;
  ['s', 'p'].forEach(function (k) { Object.keys(recent[k]).forEach(function (id) { if ((recent[k][id].updatedAt || 0) < t0) delete recent[k][id]; }); });
  var rj = JSON.stringify(recent);
  if (rj.length < 90000) cache.put('recent', rj, 900); else cache.remove('recent');
  res.trash.forEach(function (x) { trash[x.id] = { src: x.src, rec: x.rec, at: now }; });
  p.restores.forEach(function (x) { delete trash[x.id]; });
  Object.keys(trash).forEach(function (id) { if (trash[id].at < now - 6 * 3600000) delete trash[id]; });
  var tj = JSON.stringify(trash);
  if (tj.length < 90000) cache.put('trash', tj, 21600); else cache.remove('trash');

  // draw each tab newest first: the typing row on top, then the purchases; rows still being typed stay where they are.
  // Only rows that show something else than they should are written. If the person changed the tab while this
  // sync ran, it is not drawn now (that could hit what they just did): new purchases just get their ID, the next run draws.
  var rows = rowsFrom_(shared, priv, cfg).reverse(), aborted = false, changedSheet = false;
  var years = []; rows.forEach(function (r) { var y = +r.f.date.slice(0, 4); if (years.indexOf(y) < 0) years.push(y); });
  years.sort(function (a, b) { return b - a; });
  tabs.forEach(function (x) { x.now2 = tabValues_(x.sh, x.T); if (!sameVals_(x.now2, x.vals)) aborted = true; });
  if (aborted) { props.setProperty('dirty', '1'); tabs.forEach(function (x) { stampIds_(x, x.now2, res.created, fmt, year); }); }
  if (!aborted) tabs.forEach(function (x) {
    var T = x.T;
    var D = [x.rows[0] && x.rows[0].kind === 'pending' ? { keep: true } : { blank: true }];
    rows.forEach(function (r) { if (r.tab === T.key) D.push({ row: r }); });
    x.rows.forEach(function (r, i) { // a row being typed keeps its exact place (empty rows fill the gap if the list got shorter)
      if (i === 0 || r.kind !== 'pending') return;
      while (D.length < i) D.push({ blank: true });
      D.splice(i, 0, { keep: true });
    });
    var blank = T.keys.map(function (k) { return k === 'priv' ? false : ''; }), writes = [];
    for (var j = 0; j < Math.max(D.length, x.rows.length); j++) {
      var d = D[j], have = x.rows[j];
      if (d && d.keep) continue;
      if (d && d.row) { if (!have || have.empty || haveKey_(have, T) !== wantKey_(d.row, T)) writes.push([j, cells_(d.row, T)]); }
      else if (have && !have.empty) writes.push([j, blank]);
    }
    if (TOP.entry + D.length + 20 > x.sh.getMaxRows()) formatTab_(x.sh, T, D.length + 300);
    runs_(writes).forEach(function (run) {
      x.sh.getRange(TOP.entry + run[0][0], 1, run.length, T.n).setValues(run.map(function (w) { return w[1]; }));
    });
    if (writes.length || force || (hidChanged && T.key === 'priv')) {
      changedSheet = true;
      monthLines_(x.sh, T, D.map(function (d) { return d.row ? d.row.f.date.slice(0, 7) : ''; }), x.rows.length);
      dropdowns_(x.sh, T, shared, priv, years);
      applyPick_(x.sh, T); // a filter does not re-check rows by itself: rows moved, so filter again
    }
  });
  var want = rows.map(function (r) { return wantKey_(r, TABS[r.tab]); });

  // snapshot = what the Sheet now shows (not when a tab was left as it was: then it would not match)
  // (overwrite first, then clear what is left below: never a moment with no snapshot at all)
  if (!aborted) {
    var snapVals = rows.map(function (r) { return [r.id, r.src, JSON.stringify(r.f)]; });
    var oldN = snapSheet.getLastRow();
    if (snapVals.length) snapSheet.getRange(1, 1, snapVals.length, 3).setNumberFormat('@').setValues(snapVals);
    if (oldN > snapVals.length) snapSheet.getRange(snapVals.length + 1, 1, oldN - snapVals.length, 3).clearContent();
  }

  // summary only when the data changed
  var hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify([want, live_(shared.tx).length, fmt(new Date()).slice(0, 7), DASH, Object.keys(trash).sort(), hidJ])));
  if (force || hash !== props.getProperty('sumHash')) {
    var payTrash = Object.keys(trash).filter(function (id) { var x = trash[id], t = shared.tx[id]; return x.src === 's' && x.rec && x.rec.kind === 'transfer' && (!t || t.deleted); }).map(function (id) { return trash[id].rec; });
    try {
      var out = summary_(shared, priv, cfg, Utilities.formatDate(new Date(), tz, 'dd.MM.yyyy HH:mm'), fmt(new Date()), { draft: JSON.parse(props.getProperty('settleDraft') || 'null'), trash: payTrash });
      drawSummary_(ss, out); props.setProperties({ sumHash: hash, settleUi: JSON.stringify(out.ui) });
    }
    catch (e) { console.warn('Summary: ' + e); ss.toast('The Summary tab could not be drawn: ' + e, 'EvenSquare', 10); }
  }

  // remember the files' versions so the minute check can skip quietly
  // (a file written just now is not marked as seen: the next minute check reads it once more, so a write by the app
  // that landed right after mine is never skipped)
  var atS = res.changed.s || lost.s ? 0 : S.at;
  var atP = P ? (res.changed.p || lost.p ? 0 : P.at) : null;
  props.setProperties({ seen: JSON.stringify({ s: atS, p: atP }), full: String(Date.now()) });
}
