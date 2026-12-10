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
    getFilter: () => ({ remove() {} }), getProtections: () => [],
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
      setNumberFormat: () => P, setFontColor: () => P, setFontWeight: () => P, setBackground: () => P, setDataValidation: () => P, setFontSize: () => P,
      createFilter: () => P, protect: () => ({ setDescription: () => ({ setWarningOnly: () => {} }) }),
    };
    return (P = loose(R));
  }
  return loose(sh);
}
function makeEnv(drive, cfgRows) {
  const sheets = {}; const toasts = [];
  ['Purchases', 'Summary', '_sync', '_config'].forEach(n => (sheets[n] = makeSheet(n)));
  cfgRows.forEach((r, i) => sheets._config.edit(i + 1, 1, r[0]) || sheets._config.edit(i + 1, 2, "'" + r[1]));
  const props = {}, cache = {};
  const ss = {
    getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = makeSheet(n)), getSheets: () => Object.values(sheets), deleteSheet() {},
    getSpreadsheetTimeZone: () => 'UTC', setSpreadsheetLocale() {}, setActiveSheet() {}, getActiveSheet: () => sheets.Purchases, getId: () => 'ss', toast: m => toasts.push(m),
  };
  let n = 0;
  const ctx = {
    console, JSON, Math, Date, Object, String, Number, Array, RegExp, isFinite, isNaN, parseFloat,
    SpreadsheetApp: {
      getActive: () => ss, getUi: () => ({ createMenu: () => ({ addItem() { return this; }, addToUi() {} }) }),
      ProtectionType: { RANGE: 'RANGE' }, BorderStyle: {}, newConditionalFormatRule: chain,
      newDataValidation: () => { const b = { requireValueInList: () => b, requireCheckbox: () => b, setAllowInvalid: () => b, build: () => ({}) }; return b; },
    },
    DriveApp: drive.api,
    PropertiesService: { getDocumentProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, setProperties: o => Object.assign(props, o), deleteProperty: k => delete props[k] }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => delete cache[k] }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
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
  return { ctx, sheets, props, toasts, buy: sheets.Purchases, cache };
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
const H = { date: 1, year: 2, month: 3, what: 4, amount: 5, share: 6, cur: 7, cat: 8, paid: 9, priv: 10, note: 11, id: 12 };
const rowOf = (env, id) => { const i = env.buy.rows.findIndex((r, k) => k > 0 && r && r[11] === id); return i < 0 ? null : i + 1; };
const col = (env, id, k) => env.buy.rows[rowOf(env, id) - 1][H[k] - 1];
const run = env => { env.ctx.onEditSync({ range: { getSheet: () => ({ getName: () => 'Purchases' }) } }); };
const minute = env => { tick(61000); env.ctx.minuteSync(); };
let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n', e.stack); process.exitCode = 1; } };

// ---------- tests ----------
test('setup fills each Sheet: shared + own private only, oldest first, shares right', () => {
  const { eddie, ieva } = world();
  const ids = eddie.buy.rows.slice(1).filter(r => r && r[11]).map(r => r[11]);
  assert.deepStrictEqual(ids, ['c', 'a', 'b', 'p1']);
  const iv = ieva.buy.rows.slice(1).filter(r => r && r[11]).map(r => r[11]);
  assert.deepStrictEqual(iv, ['c', 'a', 'b', 'q1']);
  assert.strictEqual(col(eddie, 'c', 'share'), 900);
  assert.strictEqual(col(eddie, 'p1', 'priv'), true);
  assert.strictEqual(col(eddie, 'a', 'priv'), false);
  assert.strictEqual(col(eddie, 'c', 'cat'), 'Home & garden');
  assert.strictEqual(col(eddie, 'b', 'paid'), 'Ieva');
  assert.strictEqual(col(eddie, 'a', 'year'), 2026);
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
  eddie.buy.edit(rowOf(eddie, 'a'), H.amount, 42.5); tick(); run(eddie);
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
  eddie.buy.edit(rowOf(eddie, 'a'), H.priv, true); tick(); run(eddie);
  assert.strictEqual(drive.get('S').tx.a.deleted, true);
  const p = drive.get('PE').tx.a;
  assert.strictEqual(p.paidBy, 'me'); assert.strictEqual(p.split.mode, 'personal'); assert.strictEqual(p.fromSpace, 'us');
  assert.strictEqual(col(eddie, 'a', 'priv'), true); assert.strictEqual(col(eddie, 'a', 'share'), 40);
  minute(ieva);
  assert.strictEqual(rowOf(ieva, 'a'), null, 'gone from Ieva\'s Sheet');
});

test('tick Private on a purchase Ieva paid → hers alone (personal split), stays visible', () => {
  const { drive, eddie, ieva } = world();
  eddie.buy.edit(rowOf(eddie, 'b'), H.priv, true); tick(); run(eddie);
  const t = drive.get('S').tx.b;
  assert.strictEqual(t.split.mode, 'personal'); assert.strictEqual(t.paidBy, 'I');
  assert.strictEqual(col(eddie, 'b', 'share'), 0);
  minute(ieva); assert.strictEqual(col(ieva, 'b', 'priv'), true); assert.strictEqual(col(ieva, 'b', 'share'), 100);
});

test('untick Private on my private purchase → shared 50/50, Home category folding undone', () => {
  const { drive, eddie, ieva } = world();
  // move rent (home) to private: private file has no Home → folds to Shopping, remembers home
  eddie.buy.edit(rowOf(eddie, 'c'), H.priv, true); tick(); run(eddie);
  assert.strictEqual(drive.get('PE').tx.c.category, 'shopping'); assert.strictEqual(drive.get('PE').tx.c.sharedCategory, 'home');
  eddie.buy.edit(rowOf(eddie, 'c'), H.priv, false); tick(); run(eddie);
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
  const r = rowOf(eddie, 'b'); for (let c = 1; c <= 12; c++) eddie.buy.edit(r, c, c === 10 ? false : ''); tick(); run(eddie);
  assert.strictEqual(drive.get('S').tx.b.deleted, true);
});

test('typing a new row adds a purchase in place, guesses category from shop history', () => {
  const { drive, eddie } = world();
  const r = eddie.buy.getLastRow() + 1;
  eddie.buy.edit(r, H.date, '2026-12-01'); run(eddie);
  assert.strictEqual(Object.keys(drive.get('S').tx).length, 5, 'incomplete row is not added');
  eddie.buy.edit(r, H.what, 'Migros'); run(eddie);
  eddie.buy.edit(r, H.amount, '12,50'); tick(); run(eddie);
  const t = drive.get('S').tx['new-1'];
  assert.ok(t, 'added'); assert.strictEqual(t.amount, 12.5); assert.strictEqual(t.category, 'groceries'); assert.strictEqual(t.paidBy, 'E');
  assert.strictEqual(t.split.mode, 'equal');
  assert.strictEqual(eddie.buy.rows[r - 1][11], 'new-1', 'row got its ID where it was typed');
  assert.strictEqual(eddie.buy.rows[r - 1][5], 6.25);
});

test('typed row with Private ticked → my private file; with "dd.mm.yyyy" date', () => {
  const { drive, eddie } = world();
  const r = eddie.buy.getLastRow() + 1;
  eddie.buy.edit(r, H.priv, true); eddie.buy.edit(r, H.date, '02.12.2026'); eddie.buy.edit(r, H.what, 'Book'); eddie.buy.edit(r, H.amount, 20); tick(); run(eddie);
  const t = drive.get('PE').tx['new-1'];
  assert.ok(t); assert.strictEqual(t.date, '2026-12-02'); assert.strictEqual(t.paidBy, 'me');
  assert.ok(!drive.get('S').tx['new-1']);
});

test('pending row survives other changes and is not moved', () => {
  const { drive, eddie } = world();
  const r = eddie.buy.getLastRow() + 1;
  eddie.buy.edit(r, H.what, 'half typed');
  const s = drive.get('S'); s.tx.z = ex('z', '2026-12-05', 9, 'New', 'I', { updatedAt: clock + 5 }); drive.put('S', s);
  minute(eddie);
  assert.strictEqual(eddie.buy.rows[r - 1][3], 'half typed');
  assert.ok(rowOf(eddie, 'z') > r, 'remote addition appended below');
});

test('invalid edits are reverted, not saved', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(rowOf(eddie, 'a'), H.cat, 'Nonsense'); eddie.buy.edit(rowOf(eddie, 'a'), H.amount, 'abc'); tick(); run(eddie);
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
  for (let i = 0; i < 40; i++) e.buy.deleteRowByPerson(2);
  tick(); e.ctx.onChangeSync({ changeType: 'REMOVE_ROW' });
  assert.ok(Object.values(drive.get('S').tx).every(t => !t.deleted));
  assert.strictEqual(e.buy.rows.slice(1).filter(r => r && r[11]).length, 60);
  assert.ok(e.toasts.some(t => /disappeared/.test(t)));
});

test('a slower writer overwriting my edit gets repaired', () => {
  const { drive, eddie } = world();
  const old = drive.files.S.content;
  eddie.buy.edit(rowOf(eddie, 'a'), H.amount, 55); tick(); run(eddie);
  drive.files.S.content = old; drive.files.S.at = tick(5); // the app uploads its stale copy
  minute(eddie);
  assert.strictEqual(drive.get('S').tx.a.amount, 55);
  assert.strictEqual(col(eddie, 'a', 'amount'), 55);
});

test('formula-looking text stays text', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(rowOf(eddie, 'a'), H.what, "=IMPORTXML(\"x\")"); tick(); run(eddie);
  assert.strictEqual(drive.get('S').tx.a.merchant, '=IMPORTXML("x")');
  minute(eddie);
  assert.strictEqual(col(eddie, 'a', 'what'), '=IMPORTXML("x")');
});

test('change Paid by and category by name', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(rowOf(eddie, 'a'), H.paid, 'ieva'); eddie.buy.edit(rowOf(eddie, 'a'), H.cat, 'restaurants & cafés'); tick(); run(eddie);
  const t = drive.get('S').tx.a; assert.strictEqual(t.paidBy, 'I'); assert.strictEqual(t.category, 'dining');
});

test('output file still passes the app\'s validator (K.clean)', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(rowOf(eddie, 'a'), H.priv, true);
  const r = eddie.buy.getLastRow() + 1; eddie.buy.edit(r, H.date, '2026-12-03'); eddie.buy.edit(r, H.what, 'X'); eddie.buy.edit(r, H.amount, 3);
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
const ids = env => env.buy.rows.slice(1).filter(r => r && r[11]).map(r => r[11]);
function midSync(drive, fileId, fn) { // run fn when the file is re-read right before writing
  const orig = drive.api.getFileById; let n = 0;
  drive.api.getFileById = id => { const f = orig(id); if (id === fileId) { const gb = f.getBlob; f.getBlob = () => { n++; if (n === 2) { drive.api.getFileById = orig; fn(); } return gb(); }; } return f; };
}
test('sorting while a sync writes never hits another purchase', () => {
  const { drive, eddie } = world();
  eddie.buy.edit(rowOf(eddie, 'a'), H.amount, 44); tick();
  midSync(drive, 'S', () => {
    const hdr = eddie.buy.rows[0], body = eddie.buy.rows.slice(1).filter(r => r && r.some(c => c !== '' && c != null && c !== false));
    body.sort((x, y) => y[4] - x[4]); eddie.buy.rows.length = 0; eddie.buy.rows.push(hdr, ...body);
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
  eddie.buy.getRange = (...a) => { const R = orig(...a); if (!hooked && a[0] === 2 && a[3] === 12) { const gv = R.getValues; R.getValues = () => { const v = gv(); hooked = true; eddie.buy.deleteRowByPerson(rowOf(eddie, 'c')); return v; }; } return R; };
  tick(); minute(eddie); eddie.buy.getRange = orig;
  tick(); eddie.ctx.onChangeSync({ changeType: 'REMOVE_ROW' });
  const S = drive.get('S');
  assert.ok(!S.tx.a.deleted); assert.ok(S.tx.c.deleted, 'my delete went through'); assert.ok(S.tx.b.deleted, 'remote delete stays');
  assert.deepStrictEqual(ids(eddie).sort(), ['a', 'p1']);
});
test('exact split: new amount scales the parts', () => {
  const { drive, eddie } = world();
  const s = drive.get('S'); s.tx.a = { ...s.tx.a, split: { mode: 'exact', members: ['E', 'I'], parts: { E: 30, I: 10 } }, updatedAt: clock + 1 }; drive.put('S', s);
  minute(eddie); eddie.buy.edit(rowOf(eddie, 'a'), H.amount, 100); tick(); run(eddie);
  assert.deepStrictEqual(drive.get('S').tx.a.split.parts, { E: 75, I: 25 });
});
test('deleting most rows of a small Sheet is refused', () => {
  const { drive, eddie } = world();
  for (let i = 0; i < 4; i++) eddie.buy.deleteRowByPerson(2);
  tick(); eddie.ctx.onChangeSync({ changeType: 'REMOVE_ROW' });
  assert.ok(Object.values(drive.get('S').tx).filter(t => t.id !== 'gone').every(t => !t.deleted));
  assert.strictEqual(ids(eddie).length, 4);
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
  eddie.buy.edit(rowOf(eddie, 'a'), H.year, 1999); tick(); run(eddie);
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

console.log(`\n${passed} passed`);
