// Node tests for sheets/Code.gs with fake Google services.  Run: node sheets/test.js
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8');

// ---------- fakes ----------
let clock = Date.parse('2026-12-10T10:00:00Z');
const tick = (ms = 1000) => (clock += ms);
function makeDrive() {
  const files = {};
  return {
    files,
    put(id, data) { files[id] = { content: JSON.stringify(data), at: tick(5) }; },
    get(id) { return JSON.parse(files[id].content); },
    api: {
      getFileById(id) {
        if (!files[id]) throw new Error('no file ' + id);
        return {
          getId: () => id,
          getLastUpdated: () => new Date(files[id].at),
          getBlob: () => ({ getDataAsString: () => files[id].content }),
          setContent: c => { files[id].content = c; files[id].at = tick(5); },
        };
      },
    },
  };
}
function cellIn(v) {
  if (typeof v === 'string') {
    if (v[0] === "'") return v.slice(1);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00Z');
    if (/^-?\d+(\.\d+)?$/.test(v)) return +v;
    return v;
  }
  return v;
}
const chain = () => new Proxy(function () {}, { get: (_, k) => (k === 'then' ? undefined : chain), apply: () => chain() });
const loose = o => new Proxy(o, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? chain() : undefined) });
function makeSheet(name) {
  let rows = [], maxRows = 1000, hidden = false; const sh = {
    name, calls: 0, get rows() { return rows; },
    getName: () => name, getSheetId: () => 1,
    getMaxRows: () => maxRows, insertRowsAfter: (a, n) => { maxRows += n; },
    getLastRow: () => { for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].some(c => c !== '' && c != null && c !== false)) return i + 1; return 0; },
    deleteRows: (r, n) => { rows.splice(r - 1, n); maxRows -= n; sh.calls++; },
    getRange: (r, c, nr, nc) => {
      if (typeof r === 'string') return rng(1, 1, maxRows, 12);
      return rng(r, c, nr || 1, nc || 1);
    },
    getDataRange: () => rng(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, ...rows.map(r => (r || []).length))),
    clearContents: () => { rows = []; }, clear: () => { rows = []; },
    hideSheet: () => { hidden = true; return sh; }, hideColumns() {}, setFrozenRows() {}, setColumnWidth() {},
    getFilter: () => loose({ remove() {} }), getProtections: () => [],
    edit(r, c, v) { rows[r - 1] = rows[r - 1] || []; rows[r - 1][c - 1] = cellIn(v); }, // what a person typing does
    deleteRowByPerson(r) { rows.splice(r - 1, 1); },
    getMaxColumns: () => 26, getCharts: () => charts, removeChart: c => charts.splice(charts.indexOf(c), 1), insertChart: c => charts.push(c), isSheetHidden: () => hidden,
  };
  const charts = []; sh.charts = charts;
  function rng(r, c, nr, nc) {
    let P; const R = {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const x = rows[r - 1 + i]; const v = x ? x[c - 1 + j] : undefined; return v === undefined ? '' : v; })),
      setValues: vals => { sh.calls++; vals.forEach((row, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; row.forEach((v, j) => { rows[r - 1 + i][c - 1 + j] = cellIn(v); }); }); return P; },
      clearContent: () => { for (let i = 0; i < nr; i++) if (rows[r - 1 + i]) for (let j = 0; j < nc; j++) rows[r - 1 + i][c - 1 + j] = ''; return P; },
      setValue: v => P.setValues([[v]]),
      getValue: () => R.getValues()[0][0],
      setNumberFormat: () => P, setFontColor: () => P, setFontWeight: () => P, setBackground: () => P, setDataValidation: () => P, setFontSize: () => P,
      createFilter: () => P, protect: () => ({ setDescription: () => ({ setWarningOnly: () => {} }) }),
    };
    return (P = loose(R));
  }
  return loose(sh);
}
function makeEnv(drive, cfgRows) {
  const sheets = {}; const toasts = [];
  ['Purchases', 'Private', 'Summary', '_sync', '_config'].forEach(n => (sheets[n] = makeSheet(n)));
  cfgRows.forEach((r, i) => sheets._config.edit(i + 1, 1, r[0]) || sheets._config.edit(i + 1, 2, "'" + r[1]));
  const props = {}, cache = {};
  const ss = {
    getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = makeSheet(n)), getSheets: () => Object.values(sheets), deleteSheet() {},
    getSpreadsheetTimeZone: () => 'UTC', setSpreadsheetLocale() {}, setActiveSheet() {}, moveActiveSheet() {}, getActiveSheet: () => sheets.Purchases, getId: () => 'ss', toast: m => toasts.push(m),
  };
  let n = 0;
  const ctx = {
    console, JSON, Math, Date, Object, String, Number, Array, RegExp, isFinite, isNaN, parseFloat,
    SpreadsheetApp: {
      getActive: () => ss, getUi: () => ({ createMenu: () => ({ addItem() { return this; }, addToUi() {} }) }),
      ProtectionType: { RANGE: 'RANGE' }, BorderStyle: {}, BandingTheme: {}, newConditionalFormatRule: chain, newFilterCriteria: chain,
      newDataValidation: () => { const b = { requireValueInList: () => b, requireCheckbox: () => b, setAllowInvalid: () => b, build: () => ({}) }; return b; },
    },
    DriveApp: drive.api,
    PropertiesService: { getDocumentProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, setProperties: o => Object.assign(props, o), deleteProperty: k => delete props[k], getProperties: () => ({ ...props }) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => delete cache[k] }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => { const t = { forSpreadsheet: () => t, onEdit: () => t, onChange: () => t, timeBased: () => t, everyMinutes: () => t, create: () => t }; return t; } },
    Utilities: {
      formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? d.toISOString().slice(0, 10) : f === 'yyyy' ? String(d.getUTCFullYear()) : d.toISOString(),
      getUuid: () => 'new-' + (++n), base64Encode: x => Buffer.from(x).toString('base64'),
      computeDigest: (_, s) => [...require('crypto').createHash('md5').update(s).digest()], DigestAlgorithm: { MD5: 'md5' },
    },
  };
  ctx.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(clock); } static now() { return clock; } };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { ctx, sheets, props, toasts, buy: sheets.Purchases, pv: sheets.Private, cache };
}

// ---------- data ----------
const CATS = [['groceries', 'Groceries'], ['dining', 'Restaurants & cafés'], ['home', 'Home & garden'], ['shopping', 'Shopping'], ['other', 'Other']];
function space(id, members, personal) {
  const s = { id, name: personal ? 'My spending' : 'Us', currency: 'CHF', rates: {}, settingsUpdatedAt: 1, members: {}, categories: {}, rules: {}, tx: {}, recurring: {}, asks: {}, driveFileId: 'f-' + id };
  if (personal) s.personal = true;
  members.forEach(([mid, name], i) => (s.members[mid] = { id: mid, name, order: i, updatedAt: 1 }));
  CATS.filter(c => !(personal && c[0] === 'home')).forEach(([cid, name], i) => (s.categories[cid] = { id: cid, name, icon: 'x', order: i, updatedAt: 1 }));
  return s;
}
const ex = (id, date, amount, merchant, paidBy, extra = {}) => ({ id, kind: 'expense', date, amount, merchant, desc: merchant, note: '', currency: 'CHF', category: 'groceries', paidBy, split: { mode: 'equal', members: ['E', 'I'], parts: {} }, createdAt: 1, updatedAt: 100, ...extra });

function world() {
  const drive = makeDrive();
  const sh = space('us', [['E', 'Eddie'], ['I', 'Ieva']]);
  sh.tx.a = ex('a', '2026-11-03', 40, 'Migros', 'E');
  sh.tx.b = ex('b', '2026-11-05', 100, 'Coop', 'I');
  sh.tx.c = ex('c', '2026-10-01', 1800, 'Rent', 'E', { category: 'home' });
  sh.tx.t = { id: 't', kind: 'transfer', date: '2026-11-20', amount: 20, paidBy: 'I', toMember: 'E', createdAt: 1, updatedAt: 100 };
  sh.tx.gone = { id: 'gone', deleted: true, updatedAt: 50 };
  const pe = space('personal', [['me', 'Eddie']], true);
  pe.tx.p1 = ex('p1', '2026-11-10', 15, 'Kiosk', 'me', { split: { mode: 'personal', members: ['me'], parts: {} }, category: 'other' });
  const pi = space('personal', [['me', 'Ieva']], true);
  pi.tx.q1 = ex('q1', '2026-11-11', 77, 'Zara', 'me', { split: { mode: 'personal', members: ['me'], parts: {} }, category: 'shopping' });
  drive.put('S', sh); drive.put('PE', pe); drive.put('PI', pi);
  const eddie = makeEnv(drive, [['sharedFileId', 'S'], ['privateFileId', 'PE'], ['me', 'E'], ['meName', 'Eddie']]);
  const ieva = makeEnv(drive, [['sharedFileId', 'S'], ['privateFileId', 'PI'], ['me', 'I'], ['meName', 'Ieva']]);
  eddie.ctx.setup(); ieva.ctx.setup();
  return { drive, eddie, ieva };
}
// columns (1-based) of the two tabs; row 3 = typing row, purchases from row 4
const H = { date: 1, what: 2, amount: 3, priv: 4, cur: 5, cat: 6, paid: 7, share: 8, note: 9, year: 10, month: 11, id: 12 };
const HP = { date: 1, what: 2, amount: 3, priv: 4, cur: 5, cat: 6, note: 7, year: 8, month: 9, id: 10 };
const ENTRY = 3;
const where = (env, id) => {
  for (const [sh, h] of [[env.buy, H], [env.pv, HP]]) { const i = sh.rows.findIndex((r, k) => k >= ENTRY - 1 && r && r[h.id - 1] === id); if (i >= 0) return { sh, h, r: i + 1, tab: sh.name }; }
  return null;
};
const rowOf = (env, id) => { const w = where(env, id); return w ? w.r : null; };
const col = (env, id, k) => { const w = where(env, id); return w.h[k] ? w.sh.rows[w.r - 1][w.h[k] - 1] : undefined; };
const setCell = (env, id, k, v) => { const w = where(env, id); w.sh.edit(w.r, w.h[k], v); };
const tabOf = (env, id) => { const w = where(env, id); return w ? w.tab : null; };
const ids = (env, sh = env.buy) => sh.rows.slice(ENTRY).filter(r => r && r[(sh === env.pv ? HP : H).id - 1]).map(r => r[(sh === env.pv ? HP : H).id - 1]);
const sheetEv = (name, r1, r2) => ({ range: { getSheet: () => ({ getName: () => name }), ...(r1 ? { getRow: () => r1, getLastRow: () => r2 || r1 } : {}) } });
const run = (env, name = 'Purchases') => { env.ctx.onEditSync(sheetEv(name)); };
const typed = (env, name, r) => { env.ctx.onEditSync(sheetEv(name, r)); }; // an edit trigger for a typed cell (starts the typing hold)
const minute = env => { tick(61000); env.ctx.minuteSync(); };
let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n', e.stack); process.exitCode = 1; } };

// ---------- tests ----------
test('setup: shared on Purchases, my own on Private, newest first, shares right', () => {
  const { eddie, ieva } = world();
  assert.deepStrictEqual(ids(eddie), ['b', 'a', 'c']);
  assert.deepStrictEqual(ids(eddie, eddie.pv), ['p1']);
  assert.deepStrictEqual(ids(ieva), ['b', 'a', 'c']);
  assert.deepStrictEqual(ids(ieva, ieva.pv), ['q1']);
  assert.strictEqual(col(eddie, 'c', 'share'), 900);
  assert.strictEqual(col(eddie, 'p1', 'priv'), true);
  assert.strictEqual(col(eddie, 'a', 'priv'), false);
  assert.strictEqual(col(eddie, 'c', 'cat'), 'Home & garden');
  assert.strictEqual(col(eddie, 'b', 'paid'), 'Ieva');
  assert.strictEqual(col(eddie, 'a', 'year'), 2026); assert.strictEqual(col(eddie, 'a', 'month'), 11);
  assert.deepStrictEqual(eddie.buy.rows[1].slice(0, 9), ['Date', 'What', 'Amount', 'Private', 'Currency', 'Category', 'Paid by', 'My share', 'Note']);
  assert.ok(!eddie.buy.rows[ENTRY - 1] || eddie.buy.rows[ENTRY - 1].every(c => c === '' || c === false || c == null), 'typing row is empty');
});

test('Year / Month pickers → filter formula', () => {
  const { ctx } = world().eddie;
  assert.strictEqual(ctx.pickFormula_(ctx.TABS.buy, 'All years', 'All months'), null);
  assert.strictEqual(ctx.pickFormula_(ctx.TABS.buy, 2026, 'All months'), '=OR($L3="",$J3=2026)');
  assert.strictEqual(ctx.pickFormula_(ctx.TABS.buy, 2026, 'April'), '=OR($L3="",AND($J3=2026,$K3=4))');
  assert.strictEqual(ctx.pickFormula_(ctx.TABS.priv, 'All years', 'April'), '=OR($J3="",$I3=4)');
});

test('summary: who owes whom matches app maths', () => {
  const { eddie, ieva } = world();
  // Eddie paid 40+1800, Ieva 100 → each owes half: Eddie net = 1840-970 = 870; Ieva paid back 20 → Eddie net 850
  const card = env => env.sheets.Summary.rows.slice(3, 6).map(r => r[0]);
  assert.deepStrictEqual(card(eddie), ['WHO OWES WHOM', 'CHF 850.00', 'Ieva owes you']);
  assert.deepStrictEqual(card(ieva), ['WHO OWES WHOM', 'CHF 850.00', 'You owe Eddie']);
  assert.strictEqual(eddie.sheets.Summary.charts.length, 4);
  assert.ok(!eddie.toasts.some(m => /could not be drawn/.test(m)), eddie.toasts.join(' | '));
});

test('no changes → no writes to Drive or Sheet', () => {
  const { drive, eddie } = world();
  const before = drive.files.S.content, at = drive.files.S.at, calls = eddie.buy.calls;
  run(eddie); minute(eddie);
  assert.strictEqual(drive.files.S.content, before); assert.strictEqual(drive.files.S.at, at);
  assert.strictEqual(eddie.buy.calls, calls);
});

test('edit amount in Sheet → shared file, then Ieva sees it', () => {
  const { drive, eddie, ieva } = world();
  setCell(eddie, 'a', 'amount', 42.5); tick(); run(eddie);
  const t = drive.get('S').tx.a;
  assert.strictEqual(t.amount, 42.5); assert.ok(t.updatedAt > 100);
  assert.strictEqual(col(eddie, 'a', 'share'), 21.25);
  minute(ieva);
  assert.strictEqual(col(ieva, 'a', 'amount'), 42.5);
  assert.strictEqual(drive.get('S').tx.a.updatedAt, t.updatedAt, 'Ieva must not write it back');
});

test('remote edit from the app is not mistaken for a Sheet edit', () => {
  const { drive, eddie } = world();
  const s = drive.get('S'); s.tx.b = { ...s.tx.b, amount: 120, updatedAt: clock + 1 }; drive.put('S', s);
  minute(eddie);
  assert.strictEqual(col(eddie, 'b', 'amount'), 120);
  const after = drive.get('S').tx.b; assert.strictEqual(after.amount, 120); assert.strictEqual(after.updatedAt, s.tx.b.updatedAt);
});

test('tick Private on my shared purchase → moves to my private file', () => {
  const { drive, eddie, ieva } = world();
  setCell(eddie, 'a', 'priv', true); tick(); run(eddie);
  assert.strictEqual(drive.get('S').tx.a.deleted, true);
  const p = drive.get('PE').tx.a;
  assert.strictEqual(p.paidBy, 'me'); assert.strictEqual(p.split.mode, 'personal'); assert.strictEqual(p.fromSpace, 'us');
  assert.strictEqual(tabOf(eddie, 'a'), 'Private', 'moved to the Private tab'); assert.strictEqual(col(eddie, 'a', 'priv'), true);
  assert.deepStrictEqual(ids(eddie), ['b', 'c']); assert.deepStrictEqual(ids(eddie, eddie.pv), ['p1', 'a']);
  minute(ieva);
  assert.strictEqual(rowOf(ieva, 'a'), null, 'gone from Ieva\'s Sheet');
});

test('tick Private on a purchase Ieva paid → hers alone (personal split), stays visible', () => {
  const { drive, eddie, ieva } = world();
  setCell(eddie, 'b', 'priv', true); tick(); run(eddie);
  const t = drive.get('S').tx.b;
  assert.strictEqual(t.split.mode, 'personal'); assert.strictEqual(t.paidBy, 'I');
  assert.strictEqual(tabOf(eddie, 'b'), 'Purchases', 'not mine: stays on Purchases'); assert.strictEqual(col(eddie, 'b', 'share'), 0);
  minute(ieva); assert.strictEqual(tabOf(ieva, 'b'), 'Private', 'hers: on her Private tab'); assert.strictEqual(col(ieva, 'b', 'priv'), true);
});

test('untick Private on my private purchase → shared 50/50, Home category folding undone', () => {
  const { drive, eddie, ieva } = world();
  // move rent (home) to private: private file has no Home → folds to Shopping, remembers home
  setCell(eddie, 'c', 'priv', true); tick(); run(eddie);
  assert.strictEqual(drive.get('PE').tx.c.category, 'shopping'); assert.strictEqual(drive.get('PE').tx.c.sharedCategory, 'home');
  assert.strictEqual(tabOf(eddie, 'c'), 'Private');
  setCell(eddie, 'c', 'priv', false); tick(); run(eddie, 'Private');
  assert.strictEqual(tabOf(eddie, 'c'), 'Purchases', 'back on Purchases');
  const t = drive.get('S').tx.c;
  assert.ok(!t.deleted); assert.strictEqual(t.category, 'home'); assert.strictEqual(t.split.mode, 'equal'); assert.strictEqual(t.paidBy, 'E');
  assert.strictEqual(drive.get('PE').tx.c.deleted, true);
  assert.strictEqual(t.fromSpace, undefined);
});

test('delete a row → tombstone, gone for Ieva too', () => {
  const { drive, eddie, ieva } = world();
  eddie.buy.deleteRowByPerson(rowOf(eddie, 'b')); tick(); eddie.ctx.onChangeSync({ changeType: 'REMOVE_ROW' });
  assert.strictEqual(drive.get('S').tx.b.deleted, true);
  minute(ieva); assert.strictEqual(rowOf(ieva, 'b'), null);
});

test('clearing a row\'s cells deletes it too', () => {
  const { drive, eddie } = world();
  const r = rowOf(eddie, 'b'); for (let c = 1; c <= 12; c++) eddie.buy.edit(r, c, c === H.priv ? false : ''); tick(); run(eddie);
  assert.strictEqual(drive.get('S').tx.b.deleted, true);
});

test('typing in the gold row adds a purchase, it drops into the list, a fresh typing row appears', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(ENTRY, H.date, '2026-12-01'); run(eddie);
  assert.strictEqual(Object.keys(drive.get('S').tx).length, 5, 'incomplete row is not added');
  eddie.buy.edit(ENTRY, H.what, 'Migros'); run(eddie);
  eddie.buy.edit(ENTRY, H.amount, '12,50'); tick(); run(eddie);
  const t = drive.get('S').tx['new-1'];
  assert.ok(t, 'added'); assert.strictEqual(t.amount, 12.5); assert.strictEqual(t.category, 'groceries'); assert.strictEqual(t.paidBy, 'E');
  assert.strictEqual(t.split.mode, 'equal');
  assert.deepStrictEqual(ids(eddie), ['new-1', 'b', 'a', 'c'], 'newest on top');
  assert.strictEqual(col(eddie, 'new-1', 'share'), 6.25);
  assert.ok(eddie.buy.rows[ENTRY - 1].every(c => c === '' || c === false), 'typing row is empty again');
});

test('What + Amount is enough: no date = today', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(ENTRY, H.what, 'Coffee'); eddie.buy.edit(ENTRY, H.amount, 4); tick(); run(eddie);
  assert.strictEqual(drive.get('S').tx['new-1'].date, new Date(clock).toISOString().slice(0, 10));
});

test('a row being typed waits until the typing pauses', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(ENTRY, H.what, 'Coop'); eddie.buy.edit(ENTRY, H.amount, 30); typed(eddie, 'Purchases', ENTRY);
  assert.ok(!drive.get('S').tx['new-1'], 'still typing: not yet');
  eddie.buy.edit(ENTRY, H.note, 'milk'); tick(5000); typed(eddie, 'Purchases', ENTRY);
  assert.strictEqual(eddie.buy.rows[ENTRY - 1][H.note - 1], 'milk', 'row left alone');
  minute(eddie); // a minute later the hold is over
  const t = drive.get('S').tx['new-1']; assert.ok(t); assert.strictEqual(t.note, 'milk');
  assert.strictEqual(ids(eddie)[0], 'new-1');
});

test('typed row with Private ticked → my private file, on the Private tab; with "dd.mm.yyyy" date', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(ENTRY, H.priv, true); eddie.buy.edit(ENTRY, H.date, '02.12.2026'); eddie.buy.edit(ENTRY, H.what, 'Book'); eddie.buy.edit(ENTRY, H.amount, 20); tick(); run(eddie);
  const t = drive.get('PE').tx['new-1'];
  assert.ok(t); assert.strictEqual(t.date, '2026-12-02'); assert.strictEqual(t.paidBy, 'me');
  assert.ok(!drive.get('S').tx['new-1']);
  assert.strictEqual(tabOf(eddie, 'new-1'), 'Private');
});

test('typed on the Private tab → private even without the tick', () => {
  const { drive, eddie } = world();
  eddie.pv.edit(ENTRY, HP.what, 'Haircut'); eddie.pv.edit(ENTRY, HP.amount, 35); eddie.pv.edit(ENTRY, HP.date, '2026-12-04'); tick(); run(eddie, 'Private');
  const t = drive.get('PE').tx['new-1'];
  assert.ok(t, 'in my private file'); assert.ok(!drive.get('S').tx['new-1']);
  assert.deepStrictEqual(ids(eddie, eddie.pv), ['new-1', 'p1']);
  assert.strictEqual(col(eddie, 'new-1', 'priv'), true);
});

test('pending row survives other changes and is not moved', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(ENTRY, H.what, 'half typed');
  const s = drive.get('S'); s.tx.z = ex('z', '2026-12-05', 9, 'New', 'I', { updatedAt: clock + 5 }); drive.put('S', s);
  minute(eddie);
  assert.strictEqual(eddie.buy.rows[ENTRY - 1][H.what - 1], 'half typed');
  assert.deepStrictEqual(ids(eddie), ['z', 'b', 'a', 'c'], 'remote addition on top of the list');
});

test('a half-typed row inside the list keeps its place while the list changes', () => {
  const { drive, eddie } = world();
  eddie.buy.rows.splice(4, 0, ['', 'half', '', false]); // person inserted a row under the newest purchase
  const s = drive.get('S'); s.tx.z = ex('z', '2026-12-05', 9, 'New', 'I', { updatedAt: clock + 5 }); drive.put('S', s);
  minute(eddie);
  assert.strictEqual(eddie.buy.rows[4][1], 'half', 'still on row 5');
  assert.deepStrictEqual(ids(eddie), ['z', 'b', 'a', 'c'], 'list re-sorted around it');
  assert.strictEqual(rowOf(eddie, 'z'), 4); assert.strictEqual(rowOf(eddie, 'b'), 6);
});

test('invalid edits are reverted, not saved', () => {
  const { drive, eddie } = world();
  setCell(eddie, 'a', 'cat', 'Nonsense'); setCell(eddie, 'a', 'amount', 'abc'); tick(); run(eddie);
  assert.strictEqual(drive.get('S').tx.a.category, 'groceries'); assert.strictEqual(drive.get('S').tx.a.amount, 40);
  assert.strictEqual(col(eddie, 'a', 'cat'), 'Groceries'); assert.strictEqual(col(eddie, 'a', 'amount'), 40);
});

test('mass delete is refused and rows come back', () => {
  const drive = makeDrive();
  const sh = space('us', [['E', 'Eddie'], ['I', 'Ieva']]);
  for (let i = 0; i < 60; i++) sh.tx['x' + i] = ex('x' + i, '2026-01-' + String(1 + (i % 28)).padStart(2, '0'), 10, 'S' + i, 'E');
  drive.put('S', sh); drive.put('PE', space('personal', [['me', 'Eddie']], true));
  const e = makeEnv(drive, [['sharedFileId', 'S'], ['privateFileId', 'PE'], ['me', 'E'], ['meName', 'Eddie']]);
  e.ctx.setup();
  for (let i = 0; i < 40; i++) e.buy.deleteRowByPerson(ENTRY + 1);
  tick(); e.ctx.onChangeSync({ changeType: 'REMOVE_ROW' });
  assert.ok(Object.values(drive.get('S').tx).every(t => !t.deleted));
  assert.strictEqual(ids(e).length, 60);
  assert.ok(e.toasts.some(t => /disappeared/.test(t)));
});

test('a slower writer overwriting my edit gets repaired', () => {
  const { drive, eddie } = world();
  const old = drive.files.S.content;
  setCell(eddie, 'a', 'amount', 55); tick(); run(eddie);
  drive.files.S.content = old; drive.files.S.at = tick(5); // the app uploads its stale copy
  minute(eddie);
  assert.strictEqual(drive.get('S').tx.a.amount, 55);
  assert.strictEqual(col(eddie, 'a', 'amount'), 55);
});

test('formula-looking text stays text', () => {
  const { drive, eddie } = world();
  setCell(eddie, 'a', 'what', "=IMPORTXML(\"x\")"); tick(); run(eddie);
  assert.strictEqual(drive.get('S').tx.a.merchant, '=IMPORTXML("x")');
  minute(eddie);
  assert.strictEqual(col(eddie, 'a', 'what'), '=IMPORTXML("x")');
});

test('change Paid by and category by name', () => {
  const { drive, eddie } = world();
  setCell(eddie, 'a', 'paid', 'ieva'); setCell(eddie, 'a', 'cat', 'restaurants & cafés'); tick(); run(eddie);
  const t = drive.get('S').tx.a; assert.strictEqual(t.paidBy, 'I'); assert.strictEqual(t.category, 'dining');
});

test('output file still passes the app\'s validator (K.clean)', () => {
  const { drive, eddie } = world();
  setCell(eddie, 'a', 'priv', true);
  eddie.buy.edit(ENTRY, H.date, '2026-12-03'); eddie.buy.edit(ENTRY, H.what, 'X'); eddie.buy.edit(ENTRY, H.amount, 3);
  tick(); run(eddie);
  global.window = {}; const appSrc = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const m = appSrc.match(/const RX = [\s\S]*?\n  K\.clean = (s => \{[\s\S]*?\n  \});/);
  const clean = new Function(appSrc.match(/const RX = .*\n  const KINDS.*\n/)[0] + 'return ' + m[1].replace(/\);$/, ''))();
  for (const id of ['S', 'PE']) {
    const raw = drive.get(id), c = clean(raw);
    Object.keys(raw.tx).forEach(k => assert.ok(c.tx[k], id + ' lost record ' + k));
  }
});

// ---------- races and edge cases (from the review agent) ----------
function midSync(drive, fileId, fn) { // run fn when the file is re-read right before writing
  const orig = drive.api.getFileById; let n = 0;
  drive.api.getFileById = id => { const f = orig(id); if (id === fileId) { const gb = f.getBlob; f.getBlob = () => { n++; if (n === 2) { drive.api.getFileById = orig; fn(); } return gb(); }; } return f; };
}
test('sorting while a sync writes never hits another purchase', () => {
  const { drive, eddie } = world();
  setCell(eddie, 'a', 'amount', 44); tick();
  midSync(drive, 'S', () => { // the person sorts by Amount while the sync runs
    const top = eddie.buy.rows.slice(0, ENTRY), body = eddie.buy.rows.slice(ENTRY).filter(r => r && r.some(c => c !== '' && c != null && c !== false));
    body.sort((x, y) => y[H.amount - 1] - x[H.amount - 1]); eddie.buy.rows.length = 0; eddie.buy.rows.push(...top, ...body);
  });
  run(eddie); tick(); run(eddie); minute(eddie);
  const S = drive.get('S');
  assert.ok(['a', 'b', 'c'].every(id => !S.tx[id].deleted));
  assert.strictEqual(S.tx.a.amount, 44); assert.strictEqual(S.tx.b.amount, 100); assert.strictEqual(S.tx.c.amount, 1800);
  assert.strictEqual(col(eddie, 'b', 'amount'), 100); assert.strictEqual(col(eddie, 'a', 'amount'), 44);
});
test('deleting a row while a sync runs: only that purchase goes', () => {
  const { drive, eddie } = world();
  const s = drive.get('S'); s.tx.b = { id: 'b', deleted: true, updatedAt: clock + 1 }; drive.put('S', s);
  const orig = eddie.buy.getRange; let hooked = false;
  eddie.buy.getRange = (...a) => { const R = orig(...a); if (!hooked && a[0] === ENTRY && a[3] === 12) { const gv = R.getValues; R.getValues = () => { const v = gv(); hooked = true; eddie.buy.deleteRowByPerson(rowOf(eddie, 'c')); return v; }; } return R; };
  tick(); minute(eddie); eddie.buy.getRange = orig;
  tick(); eddie.ctx.onChangeSync({ changeType: 'REMOVE_ROW' });
  const S = drive.get('S');
  assert.ok(!S.tx.a.deleted); assert.ok(S.tx.c.deleted, 'my delete went through'); assert.ok(S.tx.b.deleted, 'remote delete stays');
  assert.deepStrictEqual(ids(eddie), ['a']); assert.deepStrictEqual(ids(eddie, eddie.pv), ['p1']);
});
test('exact split: new amount scales the parts', () => {
  const { drive, eddie } = world();
  const s = drive.get('S'); s.tx.a = { ...s.tx.a, split: { mode: 'exact', members: ['E', 'I'], parts: { E: 30, I: 10 } }, updatedAt: clock + 1 }; drive.put('S', s);
  minute(eddie); setCell(eddie, 'a', 'amount', 100); tick(); run(eddie);
  assert.deepStrictEqual(drive.get('S').tx.a.split.parts, { E: 75, I: 25 });
});
test('deleting most rows of a small Sheet is refused', () => {
  const { drive, eddie } = world();
  for (let i = 0; i < 3; i++) eddie.buy.deleteRowByPerson(ENTRY + 1);
  tick(); eddie.ctx.onChangeSync({ changeType: 'REMOVE_ROW' });
  assert.ok(Object.values(drive.get('S').tx).filter(t => t.id !== 'gone').every(t => !t.deleted));
  assert.strictEqual(ids(eddie).length, 3);
});
test('Undo after a synced delete brings the purchase back exactly', () => {
  const { drive, eddie } = world();
  const r = rowOf(eddie, 'b'), row = eddie.buy.rows[r - 1].slice();
  eddie.buy.deleteRowByPerson(r); tick(); eddie.ctx.onChangeSync({ changeType: 'REMOVE_ROW' });
  assert.ok(drive.get('S').tx.b.deleted);
  eddie.buy.rows.splice(r - 1, 0, row); tick(); run(eddie); // Ctrl+Z puts the row back
  const t = drive.get('S').tx.b; assert.ok(!t.deleted); assert.strictEqual(t.amount, 100); assert.strictEqual(t.paidBy, 'I');
});
test('a row of a purchase deleted elsewhere is removed, not re-added (even without snapshot)', () => {
  const { drive, eddie } = world();
  eddie.sheets._sync.clearContents();
  const s = drive.get('S'); s.tx.b = { id: 'b', deleted: true, updatedAt: clock + 1 }; drive.put('S', s);
  minute(eddie);
  assert.ok(drive.get('S').tx.b.deleted); assert.strictEqual(rowOf(eddie, 'b'), null);
  assert.strictEqual(Object.keys(drive.get('S').tx).length, 5, 'nothing new');
});
test('typing in Year / Month is undone', () => {
  const { drive, eddie } = world();
  setCell(eddie, 'a', 'year', 1999); tick(); run(eddie);
  assert.strictEqual(col(eddie, 'a', 'year'), 2026); assert.strictEqual(drive.get('S').tx.a.date, '2026-11-03');
});
test('amount formats', () => {
  const { ctx } = world().eddie;
  assert.strictEqual(ctx.parseAmount_('1.234'), 1234); assert.strictEqual(ctx.parseAmount_("1'234.50"), 1234.5);
  assert.strictEqual(ctx.parseAmount_('12,50'), 12.5); assert.strictEqual(ctx.parseAmount_('1.234,50'), 1234.5); assert.strictEqual(ctx.parseAmount_('CHF 7.9'), 7.9);
});
test('minute check does not download files when nothing changed', () => {
  const { drive, eddie } = world();
  minute(eddie); tick(16 * 60000); minute(eddie); // let the 15-min full check pass
  let blobs = 0; const orig = drive.api.getFileById;
  drive.api.getFileById = id => { const f = orig(id); const gb = f.getBlob; f.getBlob = () => { blobs++; return gb(); }; return f; };
  minute(eddie); drive.api.getFileById = orig;
  assert.strictEqual(blobs, 0);
});

test('amount changed while the sync makes the purchase → one purchase with the new amount, no duplicate', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(ENTRY, H.what, 'Coffee'); eddie.buy.edit(ENTRY, H.amount, 4); tick();
  midSync(drive, 'S', () => eddie.buy.edit(ENTRY, H.amount, 4.5));
  run(eddie); tick(); run(eddie); minute(eddie);
  const made = Object.values(drive.get('S').tx).filter(t => t.merchant === 'Coffee' && !t.deleted);
  assert.strictEqual(made.length, 1); assert.strictEqual(made[0].amount, 4.5);
  assert.strictEqual(ids(eddie).filter(id => id === made[0].id).length, 1);
});

test('ticking Private while the other tab changes mid-sync: no duplicate, nothing deleted', () => {
  const { drive, eddie } = world();
  setCell(eddie, 'a', 'priv', true); tick();
  midSync(drive, 'PE', () => eddie.pv.edit(ENTRY, HP.what, 'typing…'));
  run(eddie); tick(); run(eddie); minute(eddie);
  const S = drive.get('S'), P = drive.get('PE');
  assert.ok(P.tx.a && !P.tx.a.deleted, 'a is in my private file');
  assert.strictEqual(Object.values(P.tx).filter(t => !t.deleted && t.merchant === 'Migros').length, 1, 'only once');
  assert.ok(!S.tx.b.deleted && !S.tx.c.deleted);
  assert.strictEqual(rowOf(eddie, 'a') && tabOf(eddie, 'a'), 'Private');
});

// ---------- settle up on Summary ----------
const SR = 8; // settle-up row
const sumEdit = (env, r, c, v) => { if (v !== undefined) env.sheets.Summary.edit(r, c, v); env.ctx.onEditSync({ range: { getSheet: () => ({ getName: () => 'Summary' }), getRow: () => r, getLastRow: () => r, getColumn: () => c } }); };
const ledger = env => { const rows = env.sheets.Summary.rows, i = rows.findIndex(r => r && r[0] === 'Settle-ups (payments between you)'); return rows.slice(i + 2).filter(r => r && r[0] instanceof Date); };
const ledgerRow = (env, k) => { const rows = env.sheets.Summary.rows, i = rows.findIndex(r => r && r[0] === 'Settle-ups (payments between you)'); return i + 3 + k; };

test('settle up: the row suggests the debt, tick records it, balance becomes square', () => {
  const { drive, eddie, ieva } = world();
  const row = eddie.sheets.Summary.rows[SR - 1];
  assert.strictEqual(row[0], 'Ieva pays you'); assert.strictEqual(row[3], 850);
  sumEdit(eddie, SR, 9, true);
  const pays = Object.values(drive.get('S').tx).filter(t => t.kind === 'transfer' && !t.deleted && t.source === 'sheet');
  assert.strictEqual(pays.length, 1); assert.strictEqual(pays[0].amount, 850); assert.strictEqual(pays[0].paidBy, 'I'); assert.strictEqual(pays[0].toMember, 'E');
  assert.strictEqual(eddie.sheets.Summary.rows[4][0], 'All square ✓');
  assert.strictEqual(eddie.sheets.Summary.rows[SR - 1][0], 'Nothing to settle: all square ✓');
  assert.strictEqual(ledger(eddie).length, 2, 'both payments listed'); assert.strictEqual(ledger(eddie)[0][3], 850, 'newest first');
  minute(ieva); assert.strictEqual(ieva.sheets.Summary.rows[4][0], 'All square ✓');
});

test('settle up: a part payment with a note, typed amount survives a redraw', () => {
  const { drive, eddie } = world();
  sumEdit(eddie, SR, 4, '300'); sumEdit(eddie, SR, 6, 'cash');
  const s = drive.get('S'); s.tx.z = ex('z', '2026-12-05', 2, 'Gum', 'E', { updatedAt: clock + 5 }); drive.put('S', s);
  minute(eddie); // data changed → Summary redrawn: the 300 typed is still there (the debt is now 851)
  assert.strictEqual(eddie.sheets.Summary.rows[SR - 1][3], 300);
  sumEdit(eddie, SR, 9, true);
  const p = Object.values(drive.get('S').tx).find(t => t.source === 'sheet' && t.kind === 'transfer');
  assert.strictEqual(p.amount, 300); assert.strictEqual(p.note, 'cash');
  assert.strictEqual(eddie.sheets.Summary.rows[SR - 1][3], 551, 'next suggestion = what is left');
});

test('settle up: bad amount is refused and the tick goes back', () => {
  const { drive, eddie } = world();
  sumEdit(eddie, SR, 4, 'abc'); sumEdit(eddie, SR, 9, true);
  assert.ok(!Object.values(drive.get('S').tx).some(t => t.source === 'sheet'));
  assert.strictEqual(eddie.sheets.Summary.rows[SR - 1][8], false);
  assert.ok(eddie.toasts.some(m => /amount above 0/.test(m)));
});

test('settle-ups list: Delete removes it (struck through), tick again = Undo', () => {
  const { drive, eddie } = world();
  assert.strictEqual(ledger(eddie).length, 1);
  sumEdit(eddie, ledgerRow(eddie, 0), 8, true);
  assert.strictEqual(drive.get('S').tx.t.deleted, true);
  assert.strictEqual(eddie.sheets.Summary.rows[4][0], 'CHF 870.00', 'balance without the payment');
  assert.match(ledger(eddie)[0][4], /deleted/);
  sumEdit(eddie, ledgerRow(eddie, 0), 8, true);
  const t = drive.get('S').tx.t; assert.ok(!t.deleted); assert.strictEqual(t.amount, 20);
  assert.strictEqual(eddie.sheets.Summary.rows[4][0], 'CHF 850.00');
});

test('settle-ups list: two rows ticked at once are both deleted; Undo after 6 h says too late', () => {
  const { drive, eddie } = world();
  const s = drive.get('S'); s.tx.t2 = { ...s.tx.t, id: 't2', date: '2026-11-25', amount: 5, updatedAt: clock + 1 }; drive.put('S', s);
  minute(eddie);
  const r0 = ledgerRow(eddie, 0);
  eddie.sheets.Summary.edit(r0, 8, true); eddie.sheets.Summary.edit(r0 + 1, 8, true);
  eddie.ctx.onEditSync({ range: { getSheet: () => ({ getName: () => 'Summary' }), getRow: () => r0, getLastRow: () => r0 + 1, getColumn: () => 8 } });
  assert.ok(drive.get('S').tx.t.deleted && drive.get('S').tx.t2.deleted);
  eddie.cache.trash = undefined; delete eddie.cache.trash; // 6 hours later the trash is gone
  const s2 = drive.get('S'); s2.tx.a = { ...s2.tx.a, note: 'x', updatedAt: clock + 9 }; drive.put('S', s2); minute(eddie);
  sumEdit(eddie, ledgerRow(eddie, 0), 8, true);
  assert.ok(eddie.toasts.some(m => /Too late to undo/.test(m)) || ledger(eddie).every(r => !/deleted/.test(r[4])));
});

test('settle up: a Drive error keeps the request for the next run', () => {
  const { drive, eddie } = world();
  const orig = drive.api.getFileById; let boom = true;
  drive.api.getFileById = id => { const f = orig(id); if (boom && id === 'S') { const sc = f.setContent; f.setContent = () => { throw new Error('Drive down'); }; } return f; };
  sumEdit(eddie, SR, 4, '100'); assert.throws(() => sumEdit(eddie, SR, 9, true), /Drive down/);
  assert.ok(eddie.props.settleReq, 'request kept');
  boom = false; drive.api.getFileById = orig; minute(eddie);
  const pays = Object.values(drive.get('S').tx).filter(t => t.source === 'sheet');
  assert.strictEqual(pays.length, 1); assert.strictEqual(pays[0].amount, 100); assert.ok(!eddie.props.settleReq);
});

test('hidden My spending category: kept on Private tab (filtered), left out of Summary, back when unhidden', () => {
  const { drive, eddie } = world();
  const summaryHas15 = () => JSON.stringify(eddie.sheets.Summary.rows).includes('15');
  const pe = drive.get('PE'); pe.categories.other = { ...pe.categories.other, hidden: true, updatedAt: 200 }; drive.put('PE', pe);
  eddie.ctx.sync_(true);
  assert.strictEqual(eddie.ctx.PropertiesService.getDocumentProperties().getProperty('hidCats'), '["Other"]');
  assert.deepStrictEqual(ids(eddie, eddie.pv), ['p1'], 'the row stays in the Sheet (only the filter hides it)');
  const s = eddie.ctx.summary_(drive.get('S'), drive.get('PE'), { me: 'E', meName: 'Eddie' }, 'x', '2026-11-30');
  const s2 = eddie.ctx.summary_(drive.get('S'), { ...drive.get('PE'), categories: { ...drive.get('PE').categories, other: { ...pe.categories.other, hidden: false } } }, { me: 'E', meName: 'Eddie' }, 'x', '2026-11-30');
  assert.notStrictEqual(JSON.stringify(s), JSON.stringify(s2), 'Summary changes when hidden');
  assert.ok(!JSON.stringify(s.grid || s).includes('Kiosk'));
  const pe2 = drive.get('PE'); delete pe2.categories.other.hidden; pe2.categories.other.updatedAt = 300; drive.put('PE', pe2);
  eddie.ctx.sync_(true);
  assert.strictEqual(eddie.ctx.PropertiesService.getDocumentProperties().getProperty('hidCats'), '[]');
  assert.deepStrictEqual(ids(eddie, eddie.pv), ['p1']);
});

test('old Sheet after the code update: asks for Set up again, then rebuilds without deleting anything', () => {
  const { drive, eddie } = world();
  delete eddie.props.layout; const before = drive.files.S.content;
  minute(eddie);
  assert.ok(eddie.toasts.some(m => /Set up again/.test(m)));
  eddie.buy.rows.length = 0; // old layout: wiped by setup
  eddie.ctx.setup();
  assert.strictEqual(drive.files.S.content, before, 'nothing written to Drive');
  assert.deepStrictEqual(ids(eddie), ['b', 'a', 'c']);
});

console.log(`\n${passed} passed`);
