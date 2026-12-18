/* Unit tests for reviews.js (saved Claude reviews).  node --test tests/*.test.js */
const test = require('node:test');
const assert = require('node:assert');
const R = require('../reviews.js');

const x = (id, o) => Object.assign({ id, name: 'N ' + id, r: { st: 'sealed', by: 'Kerri' }, b: {}, g: null }, o || {});

test('shelf body groups bottles by expression and carries the app ratings', () => {
  const s = {
    items: [
      x('w12', { g: { p: 'Buffalo Trace', m: 'wheated', pf: 90, age: '12 Year', av: 3, sc: 62, msrp: 50 } }),
      x('w12', { r: { st: 'open', by: 'Wayne' }, g: { p: 'Buffalo Trace', m: 'wheated', pf: 90, av: 3, sc: 62 } }),
      x('rye', { b: { cat: 'rye', producer: 'Small Co', proof: 110 }, r: { st: 'sealed', proof: '112' } })
    ],
    acc: 8, kills: 1, score: 48, unicorns: [{}, {}], avgProof: 101,
    sets: [{ name: 'Weller', label: 'Rainbow', have: 5, total: 6, missing: ['cypb'] }]
  };
  const b = R.shelfBody(s, { fresh: true, profile: { lo: 80 }, household: ['Wayne', 'Kerri'], nameOf: id => id.toUpperCase() });
  assert.strictEqual(b.mode, 'shelf');
  assert.strictEqual(b.fresh, true);
  assert.deepStrictEqual(b.shelf.bottles.map(v => [v.name, v.n, v.open, v.rarity, v.style, v.proof]), [['N w12', 2, 1, 'Allocated', 'wheated', 90], ['N rye', 1, 0, '', 'rye', 112]]);
  assert.strictEqual(b.shelf.bottles[1].producer, 'Small Co');
  assert.deepStrictEqual(b.shelf.sets, [{ name: 'Weller', label: 'Rainbow', have: 5, total: 6, missing: ['CYPB'] }]);
  assert.strictEqual(b.shelf.unicorns, 2);
  assert.deepStrictEqual(b.shelf.household, ['Wayne', 'Kerri']);
  assert.strictEqual(b.shelf.stoppers, 8);
});

test('bottle reviews match by id, or by name for older rows without one', () => {
  const rows = [
    { kind: 'bottle', bottle_id: 'weller-12', bottle_name: 'W.L. Weller 12 Year' },
    { kind: 'bottle', bottle_id: '', bottle_name: 'W.L. Weller 12 Year' },
    { kind: 'bottle', bottle_id: 'other', bottle_name: 'W.L. Weller 12 Year' },
    { kind: 'shelf', bottle_id: '', bottle_name: 'Shelf review (22 bottles)' }
  ];
  assert.strictEqual(R.forBottle(rows, 'weller-12', 'W.L. Weller 12 Year').length, 2);
  assert.strictEqual(R.forBottle(rows, 'weller-12', '').length, 1);
  assert.strictEqual(R.forBottle(null, 'x', 'y').length, 0);
});
