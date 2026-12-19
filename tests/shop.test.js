/* Shop tab: predictive search and the "For you" score. Run: node --test tests/shop.test.js */
const test = require('node:test');
const assert = require('node:assert');
const S = require('../search.js');
const P = require('../profile.js');
const guide = require('../data/guide.json').b;

const boost = (g) => 2 + (g.rel === 'core' || g.rel === 'sb' ? 1.5 : 0);
const L = guide.map((g) => S.entry(g, [g.n, g.br, g.p], g.al, boost(g)));
const top = (q, n = 1) => S.rank(L, q, { limit: n }).map((r) => r.ref.n);

test('normalises punctuation, accents and year shorthand', () => {
  assert.strictEqual(S.norm("Blanton's"), 'blantons');
  assert.strictEqual(S.norm('E.H. Taylor'), 'eh taylor');
  assert.strictEqual(S.norm('Weller 12yr'), 'weller 12 year');
  assert.strictEqual(S.norm('US*1'), 'us 1');
});

test('finds bottles despite typos and missing apostrophes', () => {
  assert.match(top('weler')[0], /Weller/);
  assert.match(top('blantons')[0], /Blanton's Original/);
  assert.match(top('henry mckena')[0], /Henry McKenna/);
  assert.match(top('stag')[0], /Stagg/);
});

test('nicknames and shorthand', () => {
  assert.match(top('owa')[0], /Antique 107/);
  assert.match(top('ecbp')[0], /Elijah Craig Barrel Proof/);
  assert.match(top('pappy 15')[0], /Pappy Van Winkle 15/);
  assert.match(top('kc15')[0], /Knob Creek 15/);
  assert.match(top('larceny bp')[0], /Larceny Barrel Proof/);
  assert.ok(top('btac', 8).every((n) => /Stagg|Weller|Eagle Rare 17|Handy|Sazerac 18|Taylor/.test(n)));
});

test('a typo match does not crowd out an exact one', () => {
  const r = top('barrell bourbon', 8);
  assert.strictEqual(r[0], 'Barrell Bourbon (batch)');
  assert.ok(r.every((n) => /^Barrell /.test(n)), r.join(', '));   /* no "barrel" typo matches (Elijah Craig Barrel Proof...) */
});

test('last word is matched as a prefix while typing', () => {
  assert.match(top('rare br')[0], /Rare Breed/);
  assert.match(top('four roses obs', 1)[0], /OBS/);
});

test('For you score follows the profile', () => {
  const g = guide.find((x) => x.id === 'weller-special-reserve');
  const b = { name: g.n, proof: g.pf, producer: g.p };
  assert.strictEqual(P.fit(P.blank(), b, g), null, 'empty profile gives no score');
  const likes = Object.assign(P.blank(), { lo: 88, hi: 95, likes: ['caramel', 'vanilla', 'butterscotch'], styles: ['wheated'], type: 'drink' });
  const hates = Object.assign(P.blank(), { lo: 110, hi: 125, avoids: ['caramel', 'vanilla', 'honey'], styles: ['rye'], type: 'drink' });
  const f1 = P.fit(likes, b, g), f2 = P.fit(hates, b, g);
  assert.ok(f1.score >= 75, 'strong match ' + f1.score);
  assert.ok(f2.score < 45, 'not your style ' + f2.score);
  assert.ok(f1.pros.some((x) => /in your 88/.test(x)));
});

test('price over the per-bottle ceiling counts against', () => {
  const g = guide.find((x) => x.id === 'pvw-15');
  const p = Object.assign(P.blank(), { ceiling: 150, type: 'drink' });
  const a = P.fit(p, { name: g.n, proof: g.pf }, g, 140), b = P.fit(p, { name: g.n, proof: g.pf }, g, 1200);
  assert.ok(b.score < a.score);
  assert.ok(b.cons.some((x) => /over your \$150/.test(x)));
});

test('guide data is well formed', () => {
  const ids = new Set();
  guide.forEach((g) => { assert.ok(!ids.has(g.id), 'dup ' + g.id); ids.add(g.id); assert.ok(g.sc >= 0 && g.sc <= 100); assert.ok(g.n && g.tk); });
  assert.ok(guide.length > 300);
});

test('barcode titles map to the right bottle', () => {
  const t = (title) => S.matchTitle(L, title, { limit: 1 }).map((r) => r.ref.n)[0];
  assert.strictEqual(t('Weller Antique 107 Kentucky Straight Wheated Bourbon Whiskey 750ml'), 'W.L. Weller Antique 107');
  assert.strictEqual(t('Eagle Rare 10 Year Old Bourbon 750ml'), 'Eagle Rare 10 Year');
  assert.strictEqual(t("Maker's Mark 46 750ml"), "Maker's 46");
  assert.strictEqual(t('Elijah Craig Barrel Proof Bourbon'), 'Elijah Craig Barrel Proof (batch)');
  assert.strictEqual(t('Old Forester 1920 Prohibition Style 750 ML'), 'Old Forester 1920 Prohibition Style');
  assert.strictEqual(S.matchTitle(L, 'Organic Apple Juice 1L').length, 0);
});

/* ---- completeness: search must not hide bottles (Dec 2026) ---- */
const LC = guide.map((g) => S.entry(g, [g.n, g.br, g.p, S.catWords(g.c)], g.al, boost(g)));
const all = (q, o) => S.rank(LC, q, Object.assign({ limit: 999 }, o));

test('reports how many bottles matched, not just the first page', () => {
  const r = S.rank(LC, 'weller', { limit: 3 });
  assert.strictEqual(r.length, 3);
  assert.ok(r.total > 3, 'total ' + r.total);
});

test('generic words like bourbon or kentucky never rule a bottle out', () => {
  assert.ok(all('stagg bourbon').some((r) => /Stagg/.test(r.ref.n)));
  assert.ok(all('eagle rare kentucky straight bourbon').some((r) => /Eagle Rare/.test(r.ref.n)));
  assert.ok(all('bourbon').length > 0);   /* on its own it is still a real search word */
});

test('category is searchable even when the name does not say it', () => {
  const reg = [S.entry('kc', ['Knob Creek', 'Knob Creek', 'Kentucky', S.catWords('rye')], null, 0), S.entry('kb', ['Knob Creek', 'Knob Creek', 'Kentucky', S.catWords('bourbon')], null, 0)];
  assert.deepStrictEqual(S.rank(reg, 'knob creek rye', { fuzzy: false }).map((r) => r.ref), ['kc']);
});

test('big-list search (fuzzy off) still corrects typos from its word list', () => {
  const reg = guide.map((g) => S.entry(g.n, [g.n, g.br, g.p], null, 0));
  assert.ok(S.rank(reg, 'wodford reserve', { fuzzy: false }).length > 0);
  assert.ok(S.rank(reg, 'henry mckena', { fuzzy: false }).some((r) => /McKenna/.test(r.ref)));
  assert.ok(S.rank(reg, 'fou roses', { fuzzy: false }).some((r) => /Four Roses/.test(r.ref)));
});

test('a long query with one unknown word offers close matches on the brand', () => {
  const r = S.rank(LC, 'weller antique 107 holiday', { limit: 5 });
  assert.strictEqual(r.length, 0);
  assert.ok(r.near.length > 0 && /Weller/.test(r.near[0].ref.n));
  assert.ok(r.near.every((x) => /Weller/.test(x.ref.n)), 'close matches must match the brand');
});
