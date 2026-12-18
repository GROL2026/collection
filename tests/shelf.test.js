/* Unit tests for shelf.js pure helpers and the shelf sync keys.  node --test tests/*.test.js */
const test = require('node:test');
const assert = require('node:assert');
const SH = require('../shelf.js');
const SY = require('../sync.js');

function U0() { return { v: 1, bottles: {}, colls: {}, customBottles: [], customColls: [], extra: {}, budget: 0, cedits: {}, shelf: {} }; }
const opts = { today: '2026-12-18', me: 'Wayne', nameOf: id => 'Name of ' + id };

test('first migration switches the household on, even with nothing owned', () => {
  const U = U0();
  assert.strictEqual(SH.migrate(U, [], opts), true);
  assert.deepStrictEqual(U.shelf._on, { on: '2026-12-18', done: [] });
  assert.strictEqual(SH.migrate(U, [], opts), false, 'second run changes nothing');
});

test('my Have flags become bottles with their details, and the flag is cleared', () => {
  const U = U0();
  U.bottles.weller12 = { s: 'own', date: '2026-11-02', cost: '59.99', src: 'Giant Eagle', loc: 'Bar', cond: 'box', notes: 'gift', pri: 2 };
  U.bottles.eh = { s: 'want', max: 70 };
  SH.migrate(U, [], opts);
  const r = U.shelf['m-weller12'];
  assert.deepStrictEqual(r, { id: 'm-weller12', e: 'weller12', name: 'Name of weller12', st: 'sealed', by: 'Wayne', at: '2026-12-18', migrated: true, acq: '2026-11-02', cost: 59.99, src: 'Giant Eagle', loc: 'Bar', notes: 'box \u00b7 gift' });
  assert.strictEqual(U.bottles.weller12.s, '');
  assert.strictEqual(U.bottles.weller12.cost, '59.99', 'old details stay on the old record');
  assert.strictEqual(U.bottles.eh.s, 'want', 'Want is untouched');
  assert.deepStrictEqual(U.shelf._on.done, ['weller12']);
});

test("another member's Have flags become bottles; their flags are left for their own browser", () => {
  const U = U0();
  const peers = [{ name: 'Kerri', bottles: { blantons: { s: 'own', date: '2026-10-01' }, stagg: { s: 'want' } } }];
  SH.migrate(U, peers, opts);
  assert.strictEqual(U.shelf['m-blantons'].by, 'Kerri');
  assert.strictEqual(U.shelf['m-stagg'], undefined);
  assert.strictEqual(peers[0].bottles.blantons.s, 'own');
  assert.strictEqual(SH.migrate(U, peers, opts), false, 'no change while her flag is still there');
});

test('both of us owning the same expression makes one bottle, not two', () => {
  const U = U0();
  U.bottles.blantons = { s: 'own' };
  SH.migrate(U, [{ name: 'Kerri', bottles: { blantons: { s: 'own' } } }], opts);
  assert.strictEqual(SH.records(U.shelf).length, 1);
});

test('a finished or deleted bottle is never re-created from an old flag', () => {
  const U = U0();
  const peers = [{ name: 'Kerri', bottles: { blantons: { s: 'own' } } }];
  SH.migrate(U, peers, opts);
  delete U.shelf['m-blantons'];
  assert.strictEqual(SH.migrate(U, peers, opts), false);
  assert.strictEqual(U.shelf['m-blantons'], undefined);
});

test('an expression already on the shelf is not duplicated by a later flag', () => {
  const U = U0();
  SH.migrate(U, [], opts);
  U.shelf.b1 = { id: 'b1', e: 'stagg', name: 'Stagg', st: 'open' };
  U.bottles.stagg = { s: 'own' };
  SH.migrate(U, [], opts);
  assert.strictEqual(SH.records(U.shelf).length, 1);
  assert.strictEqual(U.bottles.stagg.s, '');
});

test('two browsers migrating the same flags produce the same ids (sync merges them)', () => {
  const a = U0(), b = U0();
  a.bottles.x = { s: 'own' }; b.bottles.x = { s: 'own' };
  SH.migrate(a, [], opts); SH.migrate(b, [], Object.assign({}, opts, { me: 'Kerri' }));
  assert.deepStrictEqual(Object.keys(a.shelf).sort(), Object.keys(b.shelf).sort());
});

test('summary counts only bottles still on the shelf', () => {
  const list = [
    { e: 'a', st: 'sealed', cost: 50, val: 80, loc: 'Bar' },
    { e: 'a', st: 'open', cost: '30', loc: 'Kitchen' },
    { e: 'b', st: 'gone', cost: 100, val: 500 }
  ];
  const s = SH.summary(list);
  assert.strictEqual(s.n, 2); assert.strictEqual(s.open, 1); assert.strictEqual(s.sealed, 1); assert.strictEqual(s.gone, 1);
  assert.strictEqual(s.paid, 80); assert.strictEqual(s.value, 80); assert.strictEqual(s.valued, 1);
  assert.deepStrictEqual(Object.keys(s.locs).sort(), ['Bar', 'Kitchen']);
});

test('filters: status, location, expression and search words', () => {
  const r = { e: 'a', name: 'Four Roses Single Barrel', st: 'open', loc: 'Bar', pick: "Joe D's", barrel: '12-3B', laser: 'L2401' };
  assert.ok(SH.matches(r, { st: 'on', q: 'roses joe' }));
  assert.ok(SH.matches(r, { st: 'open', loc: 'Bar', e: 'a', q: 'l2401' }));
  assert.ok(!SH.matches(r, { st: 'sealed' }));
  assert.ok(!SH.matches(r, { st: 'all', loc: 'Kitchen' }));
  assert.ok(!SH.matches(Object.assign({}, r, { st: 'gone' }), { st: 'on' }));
  assert.ok(SH.matches(Object.assign({}, r, { st: 'gone' }), { st: 'gone' }));
});

test('CSV export quotes values and has one row per bottle', () => {
  const csv = SH.csvRows([{ name: 'Blanton\'s "Gold"', st: 'gone', gone: { why: 'Gifted', on: '2026-12-01', note: 'to Dad' }, cost: 120, ph: { label: 'x' } }]);
  const lines = csv.split('\r\n');
  assert.strictEqual(lines.length, 2);
  assert.ok(lines[1].startsWith('"Blanton\'s ""Gold""","Left the shelf"'));
  assert.ok(lines[1].includes('"Gifted","2026-12-01","to Dad"'));
});

test('shelf records sync as household_items kind "shelf"', () => {
  const U = U0();
  U.shelf = { _on: { on: 'd', done: [] }, b1: { id: 'b1', e: 'x', st: 'sealed' } };
  const items = SY.sharedItems(U, false);
  assert.deepStrictEqual(items['s:b1'], U.shelf.b1);
  assert.ok(items['s:_on']);
  assert.deepStrictEqual(SY.keyParts('s:b1'), { kind: 'shelf', id: 'b1' });
  assert.strictEqual(SY.rowKey('shelf', 'b1'), 's:b1');
  const V = U0(); delete V.shelf;
  SY.applyItem(V, 's:b2', { id: 'b2', e: 'y', st: 'open' });
  assert.strictEqual(V.shelf.b2.st, 'open');
  SY.removeItem(V, 's:b2');
  assert.strictEqual(V.shelf.b2, undefined);
});

test('groupList: by collection (Active first, shown under each, leftovers last) and by distillery', () => {
  const r = (id, e) => ({ id, e });
  const list = [r('1', 'w12'), r('2', 'wsr'), r('3', 'kc12'), r('4', 'odd')];
  const colls = [
    { id: 'kc', name: 'Knob Creek', status: 'Watch', ids: ['kc12', 'kc21'] },
    { id: 'wel', name: 'Weller', status: 'Active', ids: ['w12', 'wsr'] },
    { id: 'wheat', name: 'Wheaters', status: 'Watch', ids: ['w12', 'mm'] },
    { id: 'none', name: 'Empty', status: 'Active', ids: ['zz'] }
  ];
  const g = SH.groupList(list, 'coll', { colls });
  assert.deepStrictEqual(g.map(x => [x.name, x.items.map(i => i.id).join('')]), [['Weller', '12'], ['Knob Creek', '3'], ['Wheaters', '1'], ['Not in any collection', '4']]);
  const m = SH.groupList(list, 'maker', { makerOf: e => ({ w12: 'Buffalo Trace', wsr: 'Buffalo Trace', kc12: 'Beam' })[e] || '' });
  assert.deepStrictEqual(m.map(x => [x.name, x.items.length]), [['Buffalo Trace', 2], ['Beam', 1], ['Producer not known', 1]]);
  assert.strictEqual(SH.groupList(list, '', {}).length, 1);
});
