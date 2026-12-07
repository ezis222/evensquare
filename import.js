// EvenSquare — bank statement import: parse → clean → categorise
(function () {
  'use strict';
  const K = (window.K = window.K || {});

  // ---------- keyword dictionary (CH / EU focus, EN/DE/FR) ----------
  const KEYWORDS = {
    groceries: ['agrol', 'narvesen', 'supermercado', 'mercadona', 'top!', 'elvi', 'migros', 'coop', 'denner', 'lidl', 'aldi', 'volg', 'spar', 'aligro', 'carrefour', 'intermarche', 'intermarché', 'leclerc', 'rewe', 'edeka', 'rimi', 'maxima', 'farmy', 'too good to go', 'manor food', 'coop pronto', 'migrolino', 'avec', 'k kiosk', 'boucherie', 'metzgerei', 'supermarket', 'supermarché', 'grocery', 'épicerie', 'epicerie', 'lebensmittel'],
    dining: ['restaurant', 'ristorante', 'café', 'cafe', 'coffee', 'starbucks', 'mcdonald', 'mcdonalds', 'burger king', 'kfc', 'subway', 'pizza', 'sushi', 'bistro', 'brasserie', 'boulangerie', 'bakery', 'bäckerei', 'baeckerei', 'uber eats', 'ubereats', 'just eat', 'eat.ch', 'smood', 'deliveroo', 'wolt', 'takeaway', 'kebab', 'tea room', 'tearoom', 'pub', 'bar', 'trattoria', 'pizzeria', 'confiserie', 'auberge', 'gasthaus', 'grill'],
    transport: ['publibike', 'mobilly', 'asfinag', 'trenitalia', 'sbb', 'cff', 'ffs', 'postauto', 'carpostal', 'car postal', 'tpg', 'mobility', 'uber', 'bolt', 'lyft', 'taxi', 'parking', 'parkhaus', 'easypark', 'parkingpay', 'tmr', 'regionalps', 'flixbus', 'bls', 'zvv', 'mbc', 'tl lausanne', 'swisspass', 'funicular', 'funiculaire', 'bus ', 'train'],
    car: ['virši', 'virsi', 'circle k', 'neste', 'coop tankstelle', 'shell', 'bp', 'avia', 'esso', 'tamoil', 'agrola', 'socar', 'migrol', 'eni', 'ruedi rüssel', 'tankstelle', 'station service', 'garage', 'vignette', 'car wash', 'carwash', 'lavage', 'pneu', 'reifen', 'tcs', 'strassenverkehrsamt', 'service des automobiles'],
    telecom: ['swisscom', 'salt', 'sunrise', 'wingo', 'yallo', 'upc', 'iway', 'init7', 'm-budget mobile', 'quickline', 'netplus', 'lebara', 'lyca', 'digital republic'],
    utilities: ['oiken', 'romande energie', 'ewz', 'bkw', 'sig', 'esr', 'groupe e', 'serafe', 'billag', 'electricity', 'electricite', 'électricité', 'strom', 'gaz', 'gas', 'wasser', 'eau', 'energie', 'energy', 'services industriels'],
    housing: ['rent', 'miete', 'loyer', 'régie', 'regie', 'immobilier', 'immobilien', 'hypothek', 'mortgage', 'nebenkosten', 'charges', 'verwaltung', 'gérance', 'gerance', 'ppe'],
    insurance: ['assura', 'css', 'helsana', 'swica', 'groupe mutuel', 'sanitas', 'visana', 'concordia', 'kpt', 'atupri', 'sympany', 'axa', 'allianz', 'zurich insurance', 'zurich versicherung', 'generali', 'baloise', 'mobilière', 'mobiliere', 'mobiliar', 'vaudoise', 'helvetia', 'smile', 'tcs assurance', 'insurance', 'versicherung', 'assurance'],
    health: ['aptieka', 'apotheka', 'slimnīca', 'klinika', 'gulbja', 'veselības', 'veselibas', 'pharmacie', 'apotheke', 'pharmacy', 'amavita', 'sun store', 'sunstore', 'benu', 'coop vitality', 'doctor', 'arzt', 'médecin', 'medecin', 'dentist', 'zahnarzt', 'dentiste', 'hospital', 'hôpital', 'hopital', 'spital', 'clinic', 'clinique', 'klinik', 'optic', 'fielmann', 'visilab', 'physio', 'drogerie', 'droguerie', 'medbase'],
    shopping: ['gifi', 'pepco', 'jysk', 'tezenis', 'intimissimi', 'about you', 'ovs', 'claire\'s', 'amazon', 'galaxus', 'digitec', 'zalando', 'h&m', 'zara', 'manor', 'interdiscount', 'media markt', 'mediamarkt', 'fust', 'decathlon', 'ochsner', 'aliexpress', 'temu', 'shein', 'ebay', 'ricardo', 'tutti', 'apple store', 'uniqlo', 'c&a', 'globus', 'brack', 'microspot', 'nike', 'adidas', 'vögele', 'chicorée', 'bershka', 'mango', 'dosenbach', 'kiabi', 'tchibo', 'müller', 'dm drogerie', 'nespresso', 'fnac', 'pull & bear'],
    home: ['maxibazar', 'ikea', 'jumbo', 'hornbach', 'bauhaus', 'obi', 'do it', 'conforama', 'pfister', 'micasa', 'landi', 'coop bau', 'depot', 'maisons du monde', 'interio', 'lipo', 'qualipet garten', 'brico', 'otto\'s', 'ottos'],
    leisure: ['biļešu paradīze', 'bilesu paradize', 'kids fun park', 'skypark', 'cinema', 'cinéma', 'kino', 'pathe', 'pathé', 'ticketcorner', 'starticket', 'eventfrog', 'fitness', 'gym', 'activ fitness', 'basefit', 'update fitness', 'ski', 'téléverbier', 'remontées', 'remontees', 'bergbahn', 'skipass', 'piscine', 'swimming', 'hallenbad', 'museum', 'musée', 'concert', 'golf', 'steam', 'playstation', 'nintendo', 'xbox', 'bowling', 'escape', 'cma', 'zoo', 'theatre', 'théâtre', 'theater'],
    travel: ['pestana', 'dorint', 'autograph collection', 'campanile', 'aena', 'booking.com', 'airbnb', 'hotel', 'hôtel', 'easyjet', 'swiss int', 'swiss air', 'lufthansa', 'ryanair', 'wizz', 'airbaltic', 'air baltic', 'expedia', 'trivago', 'hostel', 'hostelworld', 'sixt', 'hertz', 'europcar', 'avis', 'edelweiss', 'airport', 'flughafen', 'aéroport', 'aeroport', 'trip.com', 'agoda', 'hotels.com', 'tui'],
    subscriptions: ['netflix', 'spotify', 'disney', 'apple.com', 'icloud', 'google storage', 'google one', 'youtube', 'amazon prime', 'prime video', 'chatgpt', 'openai', 'anthropic', 'claude.ai', 'microsoft', 'adobe', 'dropbox', 'patreon', 'audible', 'dazn', 'zattoo', 'teleboy', 'blue+', 'canva', 'notion', 'midjourney', 'github'],
    kids: ['lillydoo', 'pampers', 'okaïdi', 'okaidi', 'kita', 'crèche', 'creche', 'krippe', 'école', 'ecole', 'schule', 'smyths', 'franz carl weber', 'babywalz', 'vertbaudet', 'toys', 'spielwaren', 'jouets', 'nanny', 'garderie', 'uape'],
    pets: ['fressnapf', 'qualipet', 'tierarzt', 'vétérinaire', 'veterinaire', 'vet ', 'zooplus', 'animalerie', 'zoohandlung'],
    gifts: ['gift', 'geschenk', 'cadeau', 'florist', 'fleuriste', 'fleurs', 'blumen', 'interflora', 'fleurop'],
    taxes: ['tax', 'steuer', 'impôt', 'impot', 'kontoführung', 'kontofuehrung', 'frais de tenue', 'account fee', 'gebühr', 'gebuehr', 'frais', 'commission', 'amende', 'busse', 'bussgeld', 'serafe'],
    cash: ['atm', 'bancomat', 'cash withdrawal', 'bargeld', 'retrait', 'geldautomat', 'postomat'],
  };
  const INCOME_WORDS = ['salary', 'salaire', 'lohn', 'gehalt', 'payroll', 'wages', 'paiement salaire', 'allocation', 'kinderzulage', 'rente', 'pension', 'chômage', 'chomage', 'arbeitslosen'];
  const INTERNAL_WORDS = ['top-up', 'topup', 'top up', 'exchanged to', 'exchange to', 'transfer to own', 'to savings', 'from savings', 'to pocket', 'from pocket', 'vault', 'übertrag', 'uebertrag', 'compte épargne', 'own account', 'eigenes konto', 'card top'];

  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const L = 'a-z0-9à-ÿ';
  const wordRe = w => new RegExp('(^|[^' + L + '])' + reEsc(w.trim()) + '($|[^' + L + '])', 'i');
  // place words (airport…) are weak: they only win when no shop/brand word matches ('Migros Flughafen' stays groceries)
  const WEAK = new Set(['airport', 'flughafen', 'aéroport', 'aeroport']);
  const COMPILED = Object.entries(KEYWORDS).flatMap(([cat, words]) => words.map(w => [cat, wordRe(w), WEAK.has(w) ? 0.5 : w.trim().length]));
  const INCOME_RE = INCOME_WORDS.map(wordRe);
  const INTERNAL_RE = INTERNAL_WORDS.map(wordRe);

  // ---------- value parsing ----------
  function parseAmount(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim();
    if (!s) return null;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/-\s*$/.test(s)) { neg = true; s = s.replace(/-\s*$/, ''); }
    if (/^\s*[-−–]/.test(s)) { neg = true; }
    s = s.replace(/[^\d.,]/g, '');
    if (!s) return null;
    const lastDot = s.lastIndexOf('.'), lastCom = s.lastIndexOf(',');
    if (lastDot > -1 && lastCom > -1) {
      if (lastCom > lastDot) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (lastCom > -1) {
      const dec = s.length - lastCom - 1;
      s = (dec === 1 || dec === 2) && s.split(',').length === 2 ? s.replace(',', '.') : s.replace(/,/g, '');
    } else if (lastDot > -1 && s.split('.').length > 2) {
      s = s.replace(/\./g, '');
    }
    const n = parseFloat(s);
    if (!isFinite(n)) return null;
    return neg ? -n : n;
  }

  const MONTHS = { jan: 1, janv: 1, januar: 1, january: 1, janvier: 1, feb: 2, febr: 2, févr: 2, fevr: 2, februar: 2, february: 2, février: 2, fevrier: 2, mar: 3, mär: 3, märz: 3, maerz: 3, march: 3, mars: 3, apr: 4, april: 4, avr: 4, avril: 4, may: 5, mai: 5, jun: 6, june: 6, juni: 6, juin: 6, jul: 7, july: 7, juli: 7, juil: 7, juillet: 7, aug: 8, august: 8, août: 8, aout: 8, sep: 9, sept: 9, september: 9, septembre: 9, oct: 10, okt: 10, october: 10, oktober: 10, octobre: 10, nov: 11, november: 11, novembre: 11, dec: 12, dez: 12, déc: 12, december: 12, dezember: 12, décembre: 12, decembre: 12 };
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1990 && y < 2100) ? `${y}-${pad(m)}-${pad(d)}` : null;

  function parseDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date && !isNaN(v)) return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
    if (typeof v === 'number' && v > 20000 && v < 80000) { // Excel serial
      const d = new Date(Math.round((v - 25569) * 86400000));
      return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    const s = String(v).trim();
    let m;
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/))) {
      let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
      if (b > 12 && a <= 12) [a, b] = [b, a]; // US style
      return iso(y, b, a);
    }
    if ((m = s.match(/^(\d{1,2})\.?\s+([A-Za-zÀ-ÿ]{3,9})\.?,?\s+(\d{4})/))) {
      const mo = MONTHS[m[2].toLowerCase()]; if (mo) return iso(+m[3], mo, +m[1]);
    }
    if ((m = s.match(/^([A-Za-zÀ-ÿ]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/))) {
      const mo = MONTHS[m[1].toLowerCase()]; if (mo) return iso(+m[3], mo, +m[2]);
    }
    return null;
  }

  // Time of day from the same date cell ('2024-04-01 08:27:54', '2025/4/1 02:48', a Date, or an Excel serial with a fraction) → 'HH:MM' or ''
  function parseTime(v) {
    if (v == null || v === '') return '';
    const hm = (h, m) => (h >= 0 && h < 24 && m >= 0 && m < 60 && (h || m)) ? `${pad(h)}:${pad(m)}` : '';
    if (v instanceof Date && !isNaN(v)) return hm(v.getHours(), v.getMinutes());
    if (typeof v === 'number') { const mins = Math.round((v % 1) * 1440); return v % 1 ? hm(Math.floor(mins / 60) % 24, mins % 60) : ''; }
    const m = String(v).match(/(?:^|[\sT,])(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i);
    if (!m) return '';
    let h = +m[1]; if (m[3]) { if (/pm/i.test(m[3]) && h < 12) h += 12; if (/am/i.test(m[3]) && h === 12) h = 0; }
    return hm(h, +m[2]);
  }

  // ---------- description cleaning ----------
  function cleanDesc(s) {
    let d = String(s || '').replace(/\s+/g, ' ').trim();
    d = d.replace(/\b(\d{4}[ -]?){3}\d{4}\b/g, ' ')
      .replace(/[X*]{4,}\s?\d{0,4}/gi, ' ')
      .replace(/\b(karten-?nr\.?|card no\.?|n° de carte)\s*[\w*]+/gi, ' ')
      .replace(/\b(card payment|kartenzahlung|paiement carte|paiement par carte|debit card payment|debitkarte|zahlung debitkarte|debit mastercard|debit visa|e-banking[- ]?(auftrag|order|ordre)?|einkauf|achat|purchase|pos|maestro|v pay)\b[:\s-]*/gi, ' ')
      .replace(/\b(transaction|transaktions|trx|referenz|reference|référence|ref)[- ]?(no|nr|n°|number)?\.?:?\s*[\w-]{6,}/gi, ' ')
      .replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b(\s\d{1,2}:\d{2}(:\d{2})?)?/g, ' ')
      .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' ')
      .replace(/\b(CHF|EUR|USD|GBP)\s?-?[\d'’.,]+/g, ' ')
      .replace(/\b[A-Z]{2}\d{2}[A-Z0-9 ]{10,30}\b/g, ' ') // IBAN
      .replace(/\b\d{7,}\b/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s,;:·\-–]+|[\s,;:·\-–]+$/g, '');
    return d;
  }
  function titleCase(s) {
    if (s !== s.toUpperCase() || !/[A-Z]/.test(s)) return s;
    return s.toLowerCase().replace(/(^|[\s\-/&(.])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
  }
  function merchantOf(d) {
    let m = d.split(/ · |;|,|\s-\s|\s{2,}/)[0].trim() || d;
    m = m.replace(/[-#]\s?\d{2,}\b/g, '').replace(/\b(ag|sa|gmbh|sàrl|sarl|ltd|inc|bv|s\.a\.)\b\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    if (m.length > 40) m = m.slice(0, 40).replace(/\s\S*$/, '');
    return titleCase(m || d);
  }

  // ---------- categorisation ----------
  function categorize(space, merchant, desc, amount) {
    const text = (merchant + ' ' + desc).toLowerCase();
    const rules = Object.values(space.rules || {}).filter(r => !r.deleted && r.match).sort((a, b) => b.match.length - a.match.length);
    for (const r of rules) if (text.includes(r.match.toLowerCase())) return r.category;
    if (amount > 0) return 'income';
    // the longest matching keyword wins, so 'coop tankstelle' (car) beats 'coop' (groceries)
    let best = null, len = 0;
    for (const [cat, re, n] of COMPILED) if (n > len && re.test(text)) { best = cat; len = n; }
    if (!best) return 'other';
    return K.foldCat ? K.foldCat(space, best) : space.categories[best] && !space.categories[best].deleted ? best : 'other';
  }
  const isInternal = (text, type) => ['TOPUP', 'EXCHANGE'].includes(String(type || '').toUpperCase().replace(/[\s_-]/g, '')) || INTERNAL_RE.some(re => re.test(text));
  const isIncomeWord = text => INCOME_RE.some(re => re.test(text));

  // ---------- CSV ----------
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const sample = text.split(/\r?\n/).slice(0, 30).join('\n');
    const cands = [',', ';', '\t', '|'];
    const delim = cands.map(c => [c, (sample.match(new RegExp(reEsc(c), 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  }

  // ---------- table → transactions ----------
  const H = {
    date: ['started date', 'completed date', 'booking date', 'buchungsdatum', 'date de comptabilisation', 'date comptable', 'transaction date', 'trade date', 'abschlussdatum', 'date de transaction', 'datum', 'date', 'valuta', 'value date', 'valutadatum', 'date de valeur', 'data', 'datums'],
    desc: ['description1', 'beschreibung1', 'description 1', 'description', 'beschreibung', 'buchungstext', 'avisierungstext', 'libellé', 'libelle', 'texte', 'text', 'details', 'détails', 'merchant', 'payee', 'counterparty', 'empfänger', 'auftraggeber', 'name', 'verwendungszweck', 'mitteilung', 'communication', 'reference', 'notes', 'apraksts', 'description2', 'beschreibung2', 'description 2'],
    amount: ['amount', 'betrag', 'montant', 'value', 'sum', 'summa', 'transaction amount', 'amount (chf)', 'betrag (chf)'],
    debit: ['debit', 'débit', 'belastung', 'lastschrift', 'withdrawal', 'paid out', 'money out', 'ausgang', 'soll', 'debet'],
    credit: ['credit', 'crédit', 'gutschrift', 'deposit', 'paid in', 'money in', 'eingang', 'haben', 'kredīts'],
    currency: ['currency', 'währung', 'waehrung', 'devise', 'monnaie', 'ccy', 'valūta'],
    state: ['state', 'status'],
    fee: ['fee', 'gebühr', 'gebuehr', 'frais'],
    type: ['type', 'typ', 'transaction type', 'art'],
  };
  const norm = s => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/[:*]/g, '').trim();
  function findCol(hdr, keys, used) {
    for (const k of keys) { const i = hdr.findIndex((h, j) => !used.has(j) && h === k); if (i > -1) return i; }
    for (const k of keys) { if (k.length < 4) continue; const i = hdr.findIndex((h, j) => !used.has(j) && h.includes(k) && !/(sous|einzel|individual|sub)/.test(h)); if (i > -1) return i; }
    return -1;
  }

  function tableToRows(table, fileName) {
    let hIdx = -1, map = null;
    for (let i = 0; i < Math.min(table.length, 60); i++) {
      const hdr = table[i].map(norm);
      const used = new Set();
      const date = findCol(hdr, H.date, used); if (date < 0) continue; used.add(date);
      const debit = findCol(hdr, H.debit, used); if (debit > -1) used.add(debit);
      const credit = findCol(hdr, H.credit, used); if (credit > -1) used.add(credit);
      const amount = findCol(hdr, H.amount, used); if (amount > -1) used.add(amount);
      if (amount < 0 && debit < 0 && credit < 0) continue;
      const currency = findCol(hdr, H.currency, used); if (currency > -1) used.add(currency);
      const state = findCol(hdr, H.state, used); if (state > -1) used.add(state);
      const fee = findCol(hdr, H.fee, used); if (fee > -1) used.add(fee);
      const type = findCol(hdr, H.type, used); if (type > -1) used.add(type);
      const descs = [];
      for (const k of H.desc) hdr.forEach((h, j) => { if (!used.has(j) && !descs.includes(j) && (h === k || (k.length > 3 && h.includes(k)))) descs.push(j); });
      const alt = hdr.findIndex((h, j) => j !== date && h === 'completed date'); // Revolut: older imports were dated by this column
      map = { date, alt, debit, credit, amount, currency, state, fee, type, descs, hdr };
      hIdx = i; break;
    }
    if (!map) throw new Error('Could not find date and amount columns in ' + fileName);
    const hdr = map.hdr.join('|');
    const bank = /started date/.test(hdr) && /product/.test(hdr) ? 'Revolut' : /(transaction no|transaktions-nr|n° de transaction|description1|beschreibung1)/.test(hdr) ? 'UBS' : /postfinance|avisierungstext/.test(hdr) ? 'PostFinance' : 'Bank';
    const out = [];
    for (let i = hIdx + 1; i < table.length; i++) {
      const r = table[i];
      const date = parseDate(r[map.date]);
      if (!date) continue;
      const st = map.state > -1 ? String(r[map.state] || '').toUpperCase() : '';
      if (/REVERTED|DECLINED|FAILED|CANCEL/.test(st)) continue;
      let amt = null;
      if (map.debit > -1 || map.credit > -1) {
        const d = map.debit > -1 ? parseAmount(r[map.debit]) : null;
        const c = map.credit > -1 ? parseAmount(r[map.credit]) : null;
        if (d != null || c != null) amt = Math.abs(c || 0) - Math.abs(d || 0);
      }
      if ((amt == null || amt === 0) && map.amount > -1) amt = parseAmount(r[map.amount]);
      if (amt == null || amt === 0) continue;
      if (map.fee > -1) { const f = parseAmount(r[map.fee]); if (f) amt -= Math.abs(f); }
      const raw = map.descs.map(j => String(r[j] ?? '').trim()).filter(Boolean);
      const uniq = raw.filter((x, k) => raw.indexOf(x) === k);
      const desc = cleanDesc(uniq.join(' · '));
      out.push({ date, altDate: map.alt > -1 ? parseDate(r[map.alt]) || '' : '', time: parseTime(r[map.date]), amount: Math.round(amt * 100) / 100, currency: map.currency > -1 ? String(r[map.currency] || '').trim().toUpperCase().slice(0, 3) : '', desc: desc || uniq.join(' '), rawDesc: uniq.join(' · '), type: map.type > -1 ? String(r[map.type] || '') : '', bank });
    }
    return out;
  }

  // ---------- PDF (best effort) ----------
  async function pdfToRows(buf, fileName) {
    const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: buf }).promise;
    const lines = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const byY = new Map();
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const y = Math.round(it.transform[5] / 3) * 3;
        if (!byY.has(y)) byY.set(y, []);
        byY.get(y).push({ x: it.transform[4], s: it.str });
      }
      [...byY.entries()].sort((a, b) => b[0] - a[0]).forEach(([, its]) => lines.push(its.sort((a, b) => a.x - b.x).map(i => i.s).join(' ').replace(/\s+/g, ' ').trim()));
    }
    const text = lines.join('\n').toLowerCase();
    const bank = text.includes('revolut') ? 'Revolut' : text.includes('ubs') ? 'UBS' : text.includes('postfinance') ? 'PostFinance' : 'Bank';
    const cur = (text.match(/\b(chf|eur|usd|gbp)\b/) || [])[1]?.toUpperCase() || '';
    const dateRe = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\.?\s+[A-Za-zÀ-ÿ]{3,9}\.?,?\s+\d{4}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})\s+/;
    const amtRe = /[-−]?\s?\d{1,3}(?:['’ .,]\d{3})*[.,]\d{2}-?/g;
    const out = []; let prevBal = null;
    for (const ln of lines) {
      const dm = ln.match(dateRe); if (!dm) continue;
      const date = parseDate(dm[1]); if (!date) continue;
      let rest = ln.slice(dm[0].length);
      // drop a second (value) date
      const dm2 = rest.match(dateRe); if (dm2 && parseDate(dm2[1])) rest = rest.slice(dm2[0].length);
      const amts = rest.match(amtRe); if (!amts) continue;
      let amt, bal = null;
      if (amts.length >= 2) { amt = parseAmount(amts[amts.length - 2]); bal = parseAmount(amts[amts.length - 1]); }
      else amt = parseAmount(amts[0]);
      if (amt == null || amt === 0) continue;
      const descPart = rest.slice(0, rest.indexOf(amts[0])).trim();
      const low = descPart.toLowerCase();
      const explicitNeg = /^[-−]/.test(amts[amts.length >= 2 ? amts.length - 2 : 0].trim());
      let sign = -1;
      if (!explicitNeg) {
        if (bal != null && prevBal != null) sign = bal >= prevBal ? 1 : -1;
        else if (/(gutschrift|credit|crédit|received|from |eingang|top-up|topup|salary|lohn|salaire|refund|rückerstattung|remboursement)/.test(low)) sign = 1;
      }
      if (bal != null) prevBal = bal;
      const desc = cleanDesc(descPart);
      out.push({ date, amount: Math.round(Math.abs(amt) * sign * 100) / 100, currency: cur, desc: desc || descPart, rawDesc: descPart, type: '', bank, fromPdf: true });
    }
    if (!out.length) throw new Error('No transactions recognised in PDF ' + fileName + '. Try the CSV/Excel export of your bank.');
    return out;
  }

  // ---------- main entry ----------
  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.pdf')) return pdfToRows(await file.arrayBuffer(), file.name);
    if (/\.(xlsx|xls|xlsm|ods)$/.test(name)) {
      if (!window.XLSX) throw new Error('Excel library not loaded (offline?)');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      let best = [];
      for (const sn of wb.SheetNames) {
        const t = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
        if (t.length > best.length) best = t;
      }
      return tableToRows(best, file.name);
    }
    let text = await file.text();
    if (text.includes('�')) { // probably Latin-1 (older UBS / PostFinance exports)
      text = new TextDecoder('windows-1252').decode(await file.arrayBuffer());
    }
    return tableToRows(parseCSV(text), file.name);
  }

  // Turn parsed rows into reviewable drafts
  function toDrafts(space, rows, existingHashes) {
    return rows.map(r => {
      const merchant = merchantOf(r.desc);
      const text = (r.rawDesc + ' ' + r.desc).toLowerCase();
      const internal = isInternal(text, r.type);
      let category = categorize(space, merchant, r.desc, r.amount);
      if (/^ATM$/i.test(r.type)) category = space.categories.cash ? 'cash' : category;
      const kind = r.amount > 0 ? 'income' : 'expense';
      const hash = K.txHash(r.date, Math.abs(r.amount), merchant);
      const altHash = r.altDate && r.altDate !== r.date ? K.txHash(r.altDate, Math.abs(r.amount), merchant) : '';
      const dup = existingHashes.has(hash) || (!!altHash && existingHashes.has(altHash));
      return {
        key: Math.random().toString(36).slice(2), date: r.date, time: r.time || '', desc: r.desc, merchant, amount: Math.abs(r.amount), signed: r.amount,
        currency: r.currency || space.currency, category, kind, internal, dup, altHash, bank: r.bank, fromPdf: !!r.fromPdf, hash,
        include: !dup && !internal && kind === 'expense', split: 'equal',
      };
    });
  }

  K.importer = { readFile, toDrafts, parseAmount, parseDate, parseTime, cleanDesc, merchantOf, categorize, parseCSV, tableToRows };
})();
