/* Label photo -> catalog matching, on label reads taken from real scans (Dec 18-19 2026) that people had to retake.
   Loads shop.js with a minimal stand-in for the app. Run: node --test tests/scanmatch.test.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = path.join(__dirname, '..');
const S = require('../search.js');
const guide = require('../data/guide.json').b;
const curated = require('../data/bottles.json');
const cola = require('../data/cola.json').b.map((r) => ({ id: r[0], name: r[1], brand: r[2], producer: r[2], cat: r[3], place: r[4], y1: r[5], y2: r[6], src: 'cola' }));
const byId = new Map();
cola.forEach((b) => byId.set(b.id, b));
const gById = new Map(guide.map((g) => [g.id, g]));
guide.forEach((g) => { if (!byId.has(g.id)) byId.set(g.id, { id: g.id, name: g.n, brand: g.br, producer: g.p, cat: g.c, age: g.age }); });
curated.forEach((b) => byId.set(b.id, b));
const knownList = curated.concat(guide.filter((g) => !curated.some((b) => b.id === g.id)).map((g) => byId.get(g.id)));

let picks = [];   /* what the "pick" call was sent, and what it answers */
let pickAnswer = () => ({ id: '', confidence: 'low' });
const noop = () => {};
const el = { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [] };
const win = {
  CollectionSearch: S, CollectionProfile: { get: () => ({}), forAI: () => ({}), label: () => '' },
  CollectionApp: {
    known: () => knownList, bottle: (id) => byId.get(id), guide: (id) => gById.get(id), guideAll: () => guide,
    colaReady: () => true, cola: () => cola, loadCola: (cb) => cb && cb(),
    view: noop, after: noop, rowBadge: noop, toast: noop, render: noop,
  },
  CollectionSync: { signedIn: () => true, identify: async (b) => { picks.push(b); return { status: 200, data: { pick: pickAnswer(b) } }; } },
  addEventListener: noop, localStorage: { getItem: () => null, setItem: noop },
};
const ctx = vm.createContext({ window: win, document: Object.assign({ createElement: () => el, body: el, head: el }, el), location: { hash: '' }, localStorage: win.localStorage, console, setTimeout, clearTimeout, URL, navigator: {} });
vm.runInContext(fs.readFileSync(path.join(root, 'shop.js'), 'utf8'), ctx);
const shop = win.CollectionShop;
const nm = (id) => byId.get(id).name;

const read = (o) => Object.assign({ found: true, brand: '', producer: '', place: '', name: '', full_name: '', proof: '', age: '', more: true, confidence: 'high', other: '' }, o);

test('flagship label with no expression name opens the brand bottle without asking Claude', async () => {
  picks = [];
  const r = await shop.resolveLabel(read({ brand: 'Old Bourbon County', producer: 'Hartfield & Co.', place: 'Paris, KY', full_name: 'Old Bourbon County Kentucky Straight Bourbon Whiskey', proof: '110' }));
  assert.strictEqual(nm(r.id), 'Old Bourbon County');
  assert.strictEqual(r.how, 'exact');
  assert.strictEqual(picks.length, 0);
});

test('"part of the label is out of view" no longer blocks a clear match', async () => {
  const r = await shop.resolveLabel(read({ brand: 'Weller', name: '12 Year', age: '12 Year', full_name: 'W.L. Weller 12 Year', proof: '90', more: true }));
  assert.strictEqual(nm(r.id), 'W.L. Weller 12 Year');
});

test('ambiguous reads go to Claude with a deduplicated same-brand shortlist, and its pick opens the bottle', async () => {
  picks = [];
  pickAnswer = (b) => { const c = b.cands.find((x) => /Murray Hill Club Special Release/.test(x.name)); return { id: c ? c.id : '', confidence: 'high', why: 'Same brand and expression.' }; };
  const r = await shop.resolveLabel(read({ brand: 'Murray Hill Club', producer: 'Jos. A. Magnus & Co.', place: 'Holland, MI', name: 'Special Release', full_name: 'Murray Hill Club Special Release', batch: '5' }));
  if (picks.length) {
    const names = picks[0].cands.map((c) => c.name);
    assert.ok(names.length <= 30);
    assert.strictEqual(new Set(names.map((n) => S.norm(n))).size, names.length, 'no repeated names');
    assert.ok(names.every((n) => /murray|magnus/i.test(n)), names.join(' | '));
  }
  assert.strictEqual(nm(r.id), 'Murray Hill Club Special Release');
});

test('a low-confidence pick does not open anything; the choices are offered', async () => {
  pickAnswer = (b) => ({ id: b.cands[0].id, confidence: 'low', why: 'unsure' });
  const r = await shop.resolveLabel(read({ brand: 'Old Forester', name: 'Mystery', full_name: 'Old Forester Mystery' }));
  assert.strictEqual(r.id, null);
  assert.ok(r.cands.length > 0);
});

test('real reads all resolve (Claude stubbed to pick the first offered entry with the read words)', async () => {
  pickAnswer = (b) => {
    const w = S.words(b.label.full_name).filter((x) => x.length > 2);
    const c = b.cands.filter((x) => w.every((t) => S.words(x.name + ' ' + x.brand).includes(t)))[0] || b.cands[0];
    return { id: c.id, confidence: 'medium', why: 'stub' };
  };
  const cases = [
    [read({ brand: 'Old Forester', name: 'Tribute Series', full_name: 'Old Forester Tribute Series', confidence: 'medium' }), /Old Forester Tribute/],
    [read({ brand: 'Bruichladdich', producer: 'Bruichladdich Distillery', place: 'Isle of Islay, Scotland', name: 'The Classic Laddie', full_name: 'Bruichladdich The Classic Laddie', proof: '100', confidence: 'medium' }), /Classic Laddie/],
    [read({ brand: 'Wild Turkey', name: 'Rare Breed', full_name: 'Wild Turkey Rare Breed' }), /Rare Breed/],
  ];
  for (const [L, re] of cases) { const r = await shop.resolveLabel(L); assert.ok(r.id, L.full_name); assert.match(nm(r.id), re, L.full_name); }
});
