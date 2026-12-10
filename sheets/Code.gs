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
var SH = { buy: 'Purchases', sum: 'Summary', snap: '_sync', cfg: '_config' };
var HEAD = ['Date', 'Year', 'Month', 'What', 'Amount', 'My share', 'Currency', 'Category', 'Paid by', 'Private', 'Note', 'ID'];
var NCOL = HEAD.length;
var COL = { date: 0, year: 1, month: 2, what: 3, amount: 4, share: 5, cur: 6, cat: 7, paid: 8, priv: 9, note: 10, id: 11 };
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
function readRow_(raw, fmt, year) {
  return {
    id: norm_(raw[COL.id]),
    f: {
      date: parseDate_(raw[COL.date], fmt, year),
      what: norm_(raw[COL.what]),
      amount: parseAmount_(raw[COL.amount]),
      cat: norm_(raw[COL.cat]),
      paid: norm_(raw[COL.paid]),
      priv: parseBool_(raw[COL.priv]),
      note: norm_(raw[COL.note]),
    },
    empty: raw.every(function (c, i) { return i === COL.priv ? !parseBool_(c) : norm_(isDate_(c) ? 'd' : c) === ''; }),
  };
}
function sameF_(a, b, k) { return k === 'amount' ? a[k] === b[k] : k === 'priv' ? !!a[k] === !!b[k] : (a[k] == null ? '' : String(a[k])) === (b[k] == null ? '' : String(b[k])); }

// Every purchase (expense) of both files, as the Sheet shows it, oldest first.
function rowsFrom_(shared, priv, cfg) {
  var me = cfg.me, out = [];
  live_(shared.tx).forEach(function (t) {
    if (t.kind !== 'expense') return;
    var sh = shares_(shared, t);
    out.push(rowOf_(t, 's', shared, {
      cat: catName_(shared, t.category), paid: memberName_(shared, t.paidBy),
      priv: !!(t.split && t.split.mode === 'personal'), share: r2_(sh[me] || 0),
    }));
  });
  if (priv) live_(priv.tx).forEach(function (t) {
    if (t.kind !== 'expense') return;
    out.push(rowOf_(t, 'p', priv, { cat: catName_(priv, t.category), paid: cfg.meName || 'Me', priv: true, share: r2_(t.amount) }));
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
function plan_(sheet, snap, current, gone) {
  var seen = {}, edits = [], adds = [], pending = [], deletes = [], restores = [], dead = {};
  sheet.forEach(function (r, i) {
    if (r.empty) return;
    if (r.id && !seen[r.id] && (snap[r.id] || current[r.id])) {
      seen[r.id] = true;
      var base = snap[r.id] || current[r.id], changed = {};
      FIELDS.forEach(function (k) { if (!sameF_(r.f, base.f, k)) changed[k] = r.f[k]; });
      if (Object.keys(changed).length) edits.push({ id: r.id, changed: changed, row: r.f });
      return;
    }
    // a row of a purchase that was deleted: Undo of a recent delete restores it, otherwise the row goes
    var g = r.id && !seen[r.id] && !(snap[r.id] || current[r.id]) && gone ? gone(r.id) : null;
    if (g === 'dead') { dead[r.id] = true; return; }
    if (g) { seen[r.id] = true; restores.push({ id: r.id, src: g.src, rec: g.rec }); return; }
    // no id, unknown id or a copied row: a new purchase once Date, What and Amount are filled in
    if (r.f.date && r.f.what && r.f.amount != null) adds.push({ f: r.f, i: i, from: r.id });
    else if (!r.id || !(snap[r.id] || current[r.id])) pending.push(r.raw);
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
    created.push({ i: a.i, id: t.id, f: f, from: a.from || '' });
  });
  return { changed: ch, touched: touched, created: created, trash: trash };
}

// Sheet cells for one row. Text gets a leading ' so Sheets never turns it into a number, date or formula.
function cells_(r) {
  var t = function (v) { return "'" + String(v == null ? '' : v); };
  return [r.f.date, +r.f.date.slice(0, 4), r.f.date.slice(0, 7) + '-01', t(r.f.what), r.f.amount, r.share, t(r.cur), t(r.f.cat), t(r.f.paid), !!r.f.priv, t(r.f.note), t(r.id)];
}
// What the same row looks like when read back from Sheets (for "is the Sheet already up to date?")
function rowKey_(f, id, share, cur, year, month) { return [f.date, f.what, f.amount, f.cat, f.paid, !!f.priv, f.note, id, share, cur, year, month].join('\u0001'); }
function wantKey_(r) { return rowKey_(r.f, r.id, r.share, r.cur, +r.f.date.slice(0, 4), r.f.date.slice(0, 7)); }
function haveKey_(r, fmt) {
  var m = r.raw[COL.month], y = r.raw[COL.year];
  return rowKey_(r.f, r.id, parseAmount_(r.raw[COL.share]), norm_(r.raw[COL.cur]), typeof y === 'number' ? y : norm_(y), isDate_(m) ? fmt(m).slice(0, 7) : norm_(m));
}
// Is the row I typed still the one at this place? (rows can move while a sync runs)
function sameTyped_(r, f, from) { return (r.id === '' || r.id === from) && r.f.date === f.date && r.f.what === f.what && r.f.amount === f.amount; }

// Summary tab: who owes whom + my spending per category by month and by year.
function summary_(shared, priv, cfg, stamp) {
  var me = cfg.me, ms = members_(shared), grid = [], bold = [], money = [];
  var row = function (a) { grid.push(a); return grid.length; };
  var all = live_(shared.tx);
  var debts = settleUp_(balances_(shared, all)), cur = shared.currency || 'CHF';
  bold.push(row(['Who owes whom']));
  if (!debts.length) row(['All square ✓']);
  debts.forEach(function (d) {
    var from = d.from === me ? 'You owe' : memberName_(shared, d.from) + ' owes';
    var to = d.to === me ? 'you' : memberName_(shared, d.to);
    row([from + ' ' + to + ' ' + cur + ' ' + d.amount.toFixed(2)]);
  });
  row(['Updated ' + stamp + ' · same numbers as the app']);
  row(['']);

  // per month: shared spending, who paid, payments, how my balance moved
  var months = {};
  all.forEach(function (t) {
    var m = t.date.slice(0, 7), o = months[m] || (months[m] = { total: 0, paid: {}, pay: 0, list: [] });
    o.list.push(t);
    if (t.kind === 'expense') { o.total += t.amount; o.paid[t.paidBy] = (o.paid[t.paidBy] || 0) + t.amount; }
    else if (t.kind === 'transfer') o.pay += t.amount;
  });
  var keys = Object.keys(months).sort(), run = 0, lines = [];
  keys.forEach(function (m) {
    var o = months[m], d = balances_(shared, o.list)[me] || 0; run += d;
    lines.push([m].concat([r2_(o.total)], ms.map(function (x) { return r2_(o.paid[x.id] || 0); }), [r2_(o.pay), r2_(d), r2_(run)]));
  });
  bold.push(row(['Shared, per month']));
  bold.push(row(['Month', 'Shared spending'].concat(ms.map(function (x) { return (x.id === me ? 'You' : x.name) + ' paid'; }), ['Paid back', 'Change for you', 'Balance (+ = owed to you)'])));
  var top = grid.length + 1;
  lines.reverse().forEach(function (l) { row(["'" + l[0]].concat(l.slice(1))); });
  if (lines.length) money.push([top, 2, lines.length, ms.length + 4]);
  row(['']);

  // my spending (my share of shared + my private) per category
  var spend = {}, catTot = {};
  var add = function (date, name, v) {
    if (!v) return;
    [date.slice(0, 7), date.slice(0, 4)].forEach(function (k) { var o = spend[k] || (spend[k] = {}); o[name] = (o[name] || 0) + v; });
    catTot[name] = (catTot[name] || 0) + v;
  };
  all.forEach(function (t) { if (t.kind === 'expense') add(t.date, catName_(shared, t.category), shares_(shared, t)[me] || 0); });
  if (priv) live_(priv.tx).forEach(function (t) { if (t.kind === 'expense') add(t.date, catName_(priv, t.category), t.amount); });
  var catList = Object.keys(catTot).sort(function (a, b) { return catTot[b] - catTot[a]; });
  var table = function (title, len) {
    bold.push(row([title]));
    bold.push(row(['Period', 'Total'].concat(catList)));
    var ks = Object.keys(spend).filter(function (k) { return k.length === len; }).sort().reverse(), t0 = grid.length + 1;
    ks.forEach(function (k) {
      var o = spend[k], tot = catList.reduce(function (a, c) { return a + (o[c] || 0); }, 0);
      row(["'" + k, r2_(tot)].concat(catList.map(function (c) { return o[c] ? r2_(o[c]) : ''; })));
    });
    if (ks.length) money.push([t0, 2, ks.length, catList.length + 1]);
  };
  table('What you spent per category, by month (your share of shared + your private)', 7);
  row(['']);
  table('What you spent per category, by year', 4);

  var w = grid.reduce(function (a, r) { return Math.max(a, r.length); }, 1);
  grid = grid.map(function (r) { while (r.length < w) r.push(''); return r; });
  return { grid: grid, bold: bold, money: money };
}

// =====================================================================================================
// Google glue
// =====================================================================================================

function onOpen() {
  SpreadsheetApp.getUi().createMenu('EvenSquare').addItem('Sync now', 'syncNow').addItem('Set up again', 'setup').addToUi();
}

/** Run once (select "setup" above, click Run, then Allow). */
function setup() {
  var ss = SpreadsheetApp.getActive();
  var cfgSheet = ss.getSheetByName(SH.cfg);
  if (!cfgSheet) throw new Error('This Sheet was not made by EvenSquare (no _config tab). Create it from the app: Settings → Google Sheet.');
  var cfg = {};
  cfgSheet.getDataRange().getValues().forEach(function (r) { if (r[0]) cfg[String(r[0])] = String(r[1]); });
  if (!cfg.sharedFileId || !cfg.me) throw new Error('The _config tab is missing sharedFileId or me. Create the Sheet again from the app.');
  var props = PropertiesService.getDocumentProperties();
  props.setProperties({ cfg: JSON.stringify(cfg), dirty: '1' });
  props.deleteProperty('seen');
  cfgSheet.hideSheet();

  var buy = ss.getSheetByName(SH.buy) || ss.insertSheet(SH.buy, 0);
  var sum = ss.getSheetByName(SH.sum) || ss.insertSheet(SH.sum, 1);
  var snap = ss.getSheetByName(SH.snap) || ss.insertSheet(SH.snap);
  snap.hideSheet();
  ss.getSheets().forEach(function (s) { if ([SH.buy, SH.sum, SH.snap, SH.cfg].indexOf(s.getName()) < 0 && s.getLastRow() === 0) ss.deleteSheet(s); });

  buy.getRange(1, 1, 1, NCOL).setValues([HEAD]).setFontWeight('bold').setBackground('#eef1ec');
  buy.setFrozenRows(1);
  ensureRows_(buy, 500);
  formatBuy_(buy);
  [96, 52, 72, 240, 84, 84, 90, 150, 90, 64, 200].forEach(function (w, i) { buy.setColumnWidth(i + 1, w); });
  buy.hideColumns(COL.id + 1);
  if (buy.getFilter()) buy.getFilter().remove();
  buy.getRange('A:L').createFilter(); // whole columns, so rows added later are inside it
  // filled in by the sync (typing there is undone): grey, so it is clear they are not for editing
  [COL.year, COL.month, COL.share, COL.cur].forEach(function (c) { buy.getRange(2, c + 1, buy.getMaxRows() - 1, 1).setFontColor('#8a8f87'); });
  sum.setColumnWidth(1, 120);

  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onEditSync').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('onChangeSync').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('minuteSync').timeBased().everyMinutes(1).create();

  var views = filterViews_(ss, buy);
  sync_(true);
  ss.setActiveSheet(buy);
  ss.toast(views ? 'Done. Filter views: Data → Filter views.' : 'Done. (Filter views need the "Google Sheets API" service, see the app\'s steps.)', 'EvenSquare', 10);
}

function syncNow() { PropertiesService.getDocumentProperties().setProperty('dirty', '1'); sync_(true); SpreadsheetApp.getActive().toast('Synced', 'EvenSquare', 3); }
function onEditSync(e) {
  if (e && e.range && e.range.getSheet().getName() !== SH.buy) return;
  PropertiesService.getDocumentProperties().setProperty('dirty', '1');
  sync_(false);
}
function onChangeSync(e) {
  if (e && ['REMOVE_ROW', 'OTHER'].indexOf(e.changeType) < 0) return; // typing/pasting is handled by onEditSync
  PropertiesService.getDocumentProperties().setProperty('dirty', '1');
  sync_(false);
}
function minuteSync() { sync_(false); }

// [[i,…],[i+1,…],[i+5,…]] → [[[i,…],[i+1,…]], [[i+5,…]]]: one Sheets call per block of neighbouring rows
function runs_(list) {
  var out = [];
  list.forEach(function (w) { var last = out[out.length - 1]; if (last && last[last.length - 1][0] === w[0] - 1) last.push(w); else out.push([w]); });
  return out;
}
function ensureRows_(sh, n) { var max = sh.getMaxRows(); if (max < n) sh.insertRowsAfter(max, n - max); }
function formatBuy_(buy) {
  var n = buy.getMaxRows() - 1;
  buy.getRange(2, COL.date + 1, n, 1).setNumberFormat('dd.mm.yyyy');
  buy.getRange(2, COL.year + 1, n, 1).setNumberFormat('0');
  buy.getRange(2, COL.month + 1, n, 1).setNumberFormat('yyyy-mm');
  buy.getRange(2, COL.amount + 1, n, 2).setNumberFormat('#,##0.00');
  // a checkbox rule, not insertCheckboxes(): that one would reset every tick to unticked
  buy.getRange(2, COL.priv + 1, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
}
function dropdowns_(buy, shared, priv) {
  var n = buy.getMaxRows() - 1;
  var cats = {}; [shared, priv].forEach(function (s) { if (s) live_(s.categories).forEach(function (c) { cats[c.name] = 1; }); });
  var rule = function (list) { return SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build(); };
  if (Object.keys(cats).length) buy.getRange(2, COL.cat + 1, n, 1).setDataValidation(rule(Object.keys(cats)));
  var names = members_(shared).map(function (m) { return m.name; });
  if (names.length) buy.getRange(2, COL.paid + 1, n, 1).setDataValidation(rule(names));
}

// Saved filter views (needs the "Google Sheets API" advanced service; skipped without it)
function filterViews_(ss, buy) {
  try {
    if (typeof Sheets === 'undefined') return false;
    var sid = buy.getSheetId(), id = ss.getId();
    var got = Sheets.Spreadsheets.get(id, { fields: 'sheets(properties.sheetId,filterViews(filterViewId,title))' });
    var reqs = [];
    (got.sheets || []).forEach(function (s) { (s.filterViews || []).forEach(function (v) { if (/^ES · /.test(v.title)) reqs.push({ deleteFilterView: { filterId: v.filterViewId } }); }); });
    var fv = function (title, col, formula) {
      var spec = col == null ? [] : [{ columnIndex: col, filterCriteria: { condition: { type: 'CUSTOM_FORMULA', values: [{ userEnteredValue: formula }] } } }];
      return { addFilterView: { filter: { title: 'ES · ' + title, range: { sheetId: sid }, sortSpecs: [{ dimensionIndex: 0, sortOrder: 'DESCENDING' }], filterSpecs: spec } } };
    };
    reqs.push(
      fv('This month', COL.month, '=TEXT($C2,"yyyy-mm")=TEXT(TODAY(),"yyyy-mm")'),
      fv('Last month', COL.month, '=TEXT($C2,"yyyy-mm")=TEXT(EDATE(TODAY(),-1),"yyyy-mm")'),
      fv('This year', COL.year, '=$B2=YEAR(TODAY())'),
      fv('Last year', COL.year, '=$B2=YEAR(TODAY())-1'),
      fv('Shared only', COL.priv, '=$J2=FALSE'),
      fv('Private only', COL.priv, '=$J2=TRUE'),
      fv('All, newest first', null)
    );
    Sheets.Spreadsheets.batchUpdate({ requests: reqs }, id);
    return true;
  } catch (e) { console.warn('Filter views skipped: ' + e); return false; }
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
  var buy = ss.getSheetByName(SH.buy);
  if (!buy) { ss.toast('The "Purchases" tab is missing: rename it back, or run Set up again.', 'EvenSquare', 15); return; }

  var S = fileAt_(cfg.sharedFileId), P = cfg.privateFileId ? fileAt_(cfg.privateFileId) : null; // dates only: cheap
  var seen = JSON.parse(props.getProperty('seen') || '{}');
  var dirty = props.getProperty('dirty') === '1';
  var cache = CacheService.getScriptCache();
  var recent = JSON.parse(cache.get('recent') || '{"s":{},"p":{}}');
  var trash = JSON.parse(cache.get('trash') || '{}'); // purchases deleted here lately: {id: {src, rec, at}}
  var stale = Date.now() - (+props.getProperty('full') || 0) > 15 * 60000; // full check every 15 min anyway
  if (!force && !dirty && !stale && seen.s === S.at && (!P || seen.p === P.at)) return; // nothing new anywhere: cheap exit
  props.deleteProperty('dirty'); // edits made from here on set it again
  S = readFile_(cfg.sharedFileId); if (P) P = readFile_(cfg.privateFileId);

  var shared = S.data, priv = P ? P.data : null;
  // records written in the last minutes that another writer may have overwritten: put them back (newer wins anyway)
  var lost = { s: false, p: false };
  ['s', 'p'].forEach(function (k) {
    var sp = k === 's' ? shared : priv; if (!sp) return;
    Object.keys(recent[k]).forEach(function (id) { var r = recent[k][id], o = sp.tx[id]; if (!o || (o.updatedAt || 0) < (r.updatedAt || 0)) { sp.tx[id] = r; lost[k] = true; } });
  });

  // read the Sheet + last snapshot, work out what the person changed
  var year = +Utilities.formatDate(new Date(), tz, 'yyyy');
  var last = buy.getLastRow();
  var raw = last > 1 ? buy.getRange(2, 1, last - 1, NCOL).getValues() : [];
  var sheet = raw.map(function (r) { var x = readRow_(r, fmt, year); x.raw = r; return x; });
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
  var p = plan_(sheet, snap, current, gone);
  var nSnap = Object.keys(snap).length;
  if ((p.deletes.length > MASS_DELETE && p.deletes.length > nSnap * 0.3) || (p.deletes.length >= 3 && p.deletes.length >= nSnap * 0.5)) {
    ss.toast(p.deletes.length + ' rows disappeared at once, so nothing was deleted and they are back. Delete fewer rows at a time, or in the app.', 'EvenSquare', 20);
    p.deletes = [];
  }

  var now = Date.now();
  var res = apply_(shared, priv, p, cfg, now, function () { return Utilities.getUuid(); });
  ['s', 'p'].forEach(function (k) {
    if (!res.changed[k] && !lost[k]) return;
    var F = k === 's' ? S : P, local = k === 's' ? shared : priv;
    var fresh = readFile_(F.file.getId()); // re-read right before writing: keeps what others wrote meanwhile
    var merged = mergeSpace_(local, fresh.data).merged;
    F.file.setContent(JSON.stringify(stripLocal_(merged)));
    if (k === 's') shared = merged; else priv = merged;
    Object.keys(res.touched[k]).forEach(function (id) { recent[k][id] = res.touched[k][id]; });
  });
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

  // render in place: rows stay where they are (nothing jumps while you type), changed rows are rewritten,
  // rows of purchases that are gone are removed, purchases not in the Sheet yet are added at the bottom by date.
  // The Sheet is read again first and rows are matched by ID: the person may have sorted or deleted rows meanwhile.
  var rows = rowsFrom_(shared, priv, cfg), byId = {}, placed = {}, writes = [], dels = [], claimed = {};
  rows.forEach(function (r) { byId[r.id] = r; });
  var lastNow = buy.getLastRow();
  var cur = (lastNow > 1 ? buy.getRange(2, 1, lastNow - 1, NCOL).getValues() : []).map(function (r) { var x = readRow_(r, fmt, year); x.raw = r; return x; });
  res.created.forEach(function (c) { // where is the row that was typed? usually still at the same place
    var at = cur[c.i] && !claimed[c.i] && sameTyped_(cur[c.i], c.f, c.from) ? c.i : -1;
    for (var i = 0; at < 0 && i < cur.length; i++) if (!claimed[i] && sameTyped_(cur[i], c.f, c.from)) at = i;
    if (at >= 0) { claimed[at] = c.id; }
  });
  cur.forEach(function (r, i) {
    var isNew = claimed[i] != null;
    if (!isNew && (r.empty || !r.id)) return; // empty, or a row still being typed
    var id = isNew ? claimed[i] : r.id, w = byId[id];
    if (!isNew && placed[id]) return; // an unfinished copy of a row: left alone until Date, What and Amount make it a purchase
    if (!w) { if (snap[r.id] || current[r.id] || p.dead[r.id] || gone(r.id)) dels.push(i); return; } // purchase gone
    placed[id] = true;
    if (isNew || wantKey_(w) !== haveKey_(r, fmt)) writes.push([i, cells_(w)]);
  });
  // a row that was there when this sync started but is gone now was deleted meanwhile: not put back, the next run deletes it
  var had = {}; sheet.forEach(function (r) { if (r.id) had[r.id] = true; });
  var extra = rows.filter(function (r) { if (placed[r.id]) return false; if (had[r.id] && snap[r.id]) { props.setProperty('dirty', '1'); return false; } return true; });
  var grew = false;
  runs_(writes.sort(function (a, b) { return a[0] - b[0]; })).forEach(function (run) {
    buy.getRange(run[0][0] + 2, 1, run.length, NCOL).setValues(run.map(function (w) { return w[1]; }));
  });
  if (dels.length) {
    ensureRows_(buy, buy.getMaxRows() + dels.length); grew = true;
    runs_(dels.sort(function (a, b) { return a - b; }).map(function (i) { return [i]; })).reverse().forEach(function (run) { buy.deleteRows(run[0][0] + 2, run.length); });
  }
  if (extra.length) {
    var start = Math.max(2, buy.getLastRow() + 1);
    if (buy.getMaxRows() < start + extra.length + 200) { ensureRows_(buy, start + extra.length + 200); grew = true; }
    buy.getRange(start, 1, extra.length, NCOL).setValues(extra.map(cells_));
  }
  if (grew || force) formatBuy_(buy);
  var changedSheet = writes.length + dels.length + extra.length > 0;
  if (changedSheet || force) dropdowns_(buy, shared, priv);
  var want = rows.map(wantKey_);

  // snapshot = what the Sheet now shows
  // (overwrite first, then clear what is left below: never a moment with no snapshot at all)
  var snapVals = rows.map(function (r) { return [r.id, r.src, JSON.stringify(r.f)]; });
  var oldN = snapSheet.getLastRow();
  if (snapVals.length) snapSheet.getRange(1, 1, snapVals.length, 3).setNumberFormat('@').setValues(snapVals);
  if (oldN > snapVals.length) snapSheet.getRange(snapVals.length + 1, 1, oldN - snapVals.length, 3).clearContent();

  // summary only when the data changed
  var hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify([want, live_(shared.tx).length])));
  if (force || hash !== props.getProperty('sumHash')) {
    var sum = ss.getSheetByName(SH.sum) || ss.insertSheet(SH.sum, 1);
    var out = summary_(shared, priv, cfg, Utilities.formatDate(new Date(), tz, 'dd.MM.yyyy HH:mm'));
    sum.clear();
    sum.getRange(1, 1, out.grid.length, out.grid[0].length).setValues(out.grid);
    out.bold.forEach(function (r) { sum.getRange(r, 1, 1, out.grid[0].length).setFontWeight('bold'); });
    out.money.forEach(function (m) { sum.getRange(m[0], m[1], m[2], m[3]).setNumberFormat('#,##0.00'); });
    sum.getRange(1, 1).setFontSize(13);
    props.setProperty('sumHash', hash);
  }

  // remember the files' versions so the minute check can skip quietly
  // (a file written just now is not marked as seen: the next minute check reads it once more, so a write by the app
  // that landed right after mine is never skipped)
  var atS = res.changed.s || lost.s ? 0 : S.at;
  var atP = P ? (res.changed.p || lost.p ? 0 : P.at) : null;
  props.setProperties({ seen: JSON.stringify({ s: atS, p: atP }), full: String(Date.now()) });
}
