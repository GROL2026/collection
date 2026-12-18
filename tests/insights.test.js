/* Unit tests for insights.js (shelf insights math).  node --test tests/*.test.js */
const test = require('node:test');
const assert = require('node:assert');
const I = require('../insights.js');

const G = {
  w12: { id: 'w12', p: 'Buffalo Trace', av: 3, sc: 62, m: 'wheated', pf: 90, age: '12 Year', msrp: 50, fl: ['caramel', 'vanilla'] },
  wsb: { id: 'wsb', p: 'Buffalo Trace', av: 4, sc: 76, m: 'wheated', pf: 97, msrp: 55, fl: ['caramel', 'honey'] },
  kc21: { id: 'kc21', p: 'James B. Beam', av: 4, sc: 78, m: 'traditional', pf: 100, age: '21 Year', msrp: 200, fl: ['nutty', 'caramel'] },
  of1920: { id: 'of1920', p: 'Old Forester', av: 1, sc: 18, m: 'high-rye', pf: 115, msrp: 60, fl: ['chocolate'] },
  ehtbp: { id: 'ehtbp', p: 'Buffalo Trace', av: 3, sc: 74, m: 'traditional', msrp: 80, fl: ['cherry'] }
};
const B = { st1: { id: 'st1', name: 'Stopper B', cat: 'accessory' }, st2: { id: 'st2', name: 'Stopper L', cat: 'accessory' }, odd: { id: 'odd', name: 'Registry rye', cat: 'rye', proof: 110, producer: 'Small Co' } };
const look = id => ({ b: B[id] || { id, name: 'Name ' + id }, g: G[id] || null });
let n = 0;
const rec = (e, o) => Object.assign({ id: 'r' + (n++), e, name: e, st: 'sealed', by: 'Kerri' }, o || {});

test('counts bottles, keeps stoppers apart, counts finished bottles', () => {
  const s = I.compute([rec('w12'), rec('w12'), rec('wsb', { st: 'open' }), rec('st1'), rec('kc21', { st: 'gone', gone: { why: 'Finished' } }), rec('of1920', { st: 'gone', gone: { why: 'Gifted' } })], look, [], []);
  assert.strictEqual(s.n, 3);
  assert.strictEqual(s.acc, 1);
  assert.strictEqual(s.exprs, 2);
  assert.strictEqual(s.open, 1);
  assert.strictEqual(s.sealed, 2);
  assert.strictEqual(s.kills, 1, 'a gifted bottle is not a kill');
});

test('rarity tiers, unicorns, shelf score and trophy case', () => {
  const s = I.compute([rec('w12'), rec('w12'), rec('wsb'), rec('kc21'), rec('of1920'), rec('odd')], look, [], []);
  assert.deepStrictEqual(s.tiers.map(t => [t.key, t.items.length]), [['unicorn', 2], ['alloc', 2], ['shelf', 1], ['unrated', 1]]);
  assert.deepStrictEqual(s.unicorns.map(x => x.id), ['wsb', 'kc21']);
  assert.strictEqual(s.rated, 5);
  assert.strictEqual(s.score, Math.round((62 + 62 + 76 + 78 + 18) / 5));
  assert.deepStrictEqual(s.trophies.map(x => x.id), ['kc21', 'wsb', 'w12', 'of1920'], 'one entry per expression');
});

test('makers, styles, proof ladder (label proof wins), ages and flavors', () => {
  const s = I.compute([rec('w12'), rec('wsb', { proof: 128 }), rec('kc21'), rec('ehtbp'), rec('odd')], look, [], []);
  assert.deepStrictEqual(s.makers.map(m => [m.name, m.items.length]), [['Buffalo Trace', 3], ['James B. Beam', 1], ['Small Co', 1]]);
  assert.deepStrictEqual(s.styles.map(m => [m.name, m.items.length]), [['Traditional', 2], ['Wheated', 2], ['Rye whiskey', 1]]);
  const p = Object.fromEntries(s.proof.map(x => [x.name, x.items.length]));
  assert.deepStrictEqual(p, { 'Up to 95': 1, '96 to 105': 1, '106 to 115': 1, '116 to 125': 0, 'Over 125': 1, Varies: 1 });
  assert.strictEqual(s.hiProof.v, 128);
  assert.strictEqual(s.loProof.v, 90);
  assert.strictEqual(s.oldest.x.id, 'kc21');
  assert.deepStrictEqual(s.ages.map(a => a.items.length), [3, 0, 1, 0, 1]);
  assert.deepStrictEqual(s.flavors.slice(0, 1), [{ name: 'caramel', n: 3 }]);
});

test('retail value uses a typed value first, then the guide; paid only where recorded', () => {
  const s = I.compute([rec('w12', { val: 120 }), rec('kc21', { cost: 199.99 }), rec('odd')], look, [], []);
  assert.strictEqual(s.retail, 320);
  assert.strictEqual(s.priced, 2);
  assert.strictEqual(s.paid, 199.99);
  assert.strictEqual(s.paidN, 1);
  assert.strictEqual(s.dear.x.id, 'kc21');
});

test('doubles, set completion (stoppers count), sets one bottle away, gaps', () => {
  const sets = [{ name: 'Stoppers', label: 'All', ids: ['st1', 'st2'] }, { name: 'Weller', label: 'Rainbow', ids: ['w12', 'wsb', 'wsr'] }, { name: 'Nothing', label: 'x', ids: ['zz'] }];
  const guide = [G.w12, G.wsb, G.kc21, G.of1920, G.ehtbp, { p: 'Heaven Hill' }, { p: 'Heaven Hill' }];
  const s = I.compute([rec('w12'), rec('w12'), rec('wsb'), rec('st1'), rec('st2')], look, sets, guide);
  assert.deepStrictEqual(s.doubles, [{ id: 'w12', name: 'Name w12', n: 2 }]);
  assert.deepStrictEqual(s.sets.map(c => [c.name, c.have, c.total]), [['Stoppers', 2, 2], ['Weller', 2, 3]]);
  assert.deepStrictEqual(s.sets[1].missing, ['wsr']);
  assert.deepStrictEqual(s.complete.map(c => c.name), ['Stoppers']);
  assert.deepStrictEqual(s.close.map(c => c.name), ['Weller']);
  assert.deepStrictEqual(s.gapStyles, ['High-rye', 'Traditional', 'Rye whiskey']);
  assert.deepStrictEqual(s.gapMakers, ['Heaven Hill', 'James B. Beam', 'Old Forester']);
});

test('persona picks a character from the numbers', () => {
  const bt = [rec('w12'), rec('wsb'), rec('ehtbp'), rec('of1920'), rec('kc21'), rec('kc21')];
  const s = I.compute(bt, look, [], []);
  assert.strictEqual(s.persona.title, 'The trophy room', 'three unicorns');
  const s2 = I.compute([rec('w12'), rec('w12'), rec('ehtbp'), rec('of1920'), rec('of1920')], look, [], []);
  assert.strictEqual(s2.persona.title, 'Buffalo Trace loyalist');
  assert.match(s2.persona.line, /tastes of caramel and/);
  assert.strictEqual(I.compute([], look, [], []).persona.title, 'An empty shelf');
});
