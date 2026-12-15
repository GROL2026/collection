/* Unit tests for the pure sync helpers. Run: node --test tests */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require("../sync.js");
const { plan, planReadOnly, friendSettings, canon } = S;
const sorted = (a) => a.slice().sort();

test('canon is key-order independent', () => {
  assert.strictEqual(canon({ a: 1, b: [2, { y: 1, x: 2 }] }), canon({ b: [2, { x: 2, y: 1 }], a: 1 }));
});

test('new key on one side is pushed or pulled', () => {
  let p = plan({ a: '1' }, {}, {});
  assert.deepStrictEqual(p.push, ['a']); assert.deepStrictEqual(p.next, { a: '1' });
  p = plan({}, {}, { b: '2' });
  assert.deepStrictEqual(p.pull, ['b']); assert.deepStrictEqual(p.next, { b: '2' });
});

test('unchanged keys need no work', () => {
  const p = plan({ a: '1' }, { a: '1' }, { a: '1' });
  assert.deepStrictEqual([p.push, p.pull, p.pushDel, p.pullDel], [[], [], [], []]);
});

test('local edit pushes, cloud edit pulls', () => {
  assert.deepStrictEqual(plan({ a: '2' }, { a: '1' }, { a: '1' }).push, ['a']);
  assert.deepStrictEqual(plan({ a: '1' }, { a: '1' }, { a: '2' }).pull, ['a']);
});

test('both edited: local wins', () => {
  const p = plan({ a: 'L' }, { a: '1' }, { a: 'C' });
  assert.deepStrictEqual(p.push, ['a']); assert.strictEqual(p.next.a, 'L');
});

test('deleted here (key gone locally, cloud unchanged) -> delete in cloud, and it stays gone', () => {
  const p = plan({}, { a: '1' }, { a: '1' });
  assert.deepStrictEqual(p.pushDel, ['a']); assert.deepStrictEqual(p.pull, []);
  assert.ok(!('a' in p.next));
  /* after the delete lands, the next sync is quiet */
  const q = plan({}, p.next, {});
  assert.deepStrictEqual([q.push, q.pull, q.pushDel, q.pullDel], [[], [], [], []]);
});

test('deleted elsewhere (cloud row gone, local unchanged) -> delete locally, and it stays gone', () => {
  const p = plan({ a: '1' }, { a: '1' }, {});
  assert.deepStrictEqual(p.pullDel, ['a']); assert.deepStrictEqual(p.push, []);
  const q = plan({}, p.next, {});
  assert.deepStrictEqual([q.push, q.pull, q.pushDel, q.pullDel], [[], [], [], []]);
});

test('deleted here but edited elsewhere: the edit is kept', () => {
  const p = plan({}, { a: '1' }, { a: '2' });
  assert.deepStrictEqual(p.pull, ['a']); assert.deepStrictEqual(p.pushDel, []); assert.strictEqual(p.next.a, '2');
});

test('deleted elsewhere but edited here: the edit is kept', () => {
  const p = plan({ a: '2' }, { a: '1' }, {});
  assert.deepStrictEqual(p.push, ['a']); assert.deepStrictEqual(p.pullDel, []); assert.strictEqual(p.next.a, '2');
});

test('no shadow entry: absence means created on the other side, never a delete', () => {
  const p = plan({ a: '1' }, {}, {});
  assert.deepStrictEqual(p.push, ['a']); assert.deepStrictEqual(p.pullDel, []);
  const q = plan({}, {}, { a: '1' });
  assert.deepStrictEqual(q.pull, ['a']); assert.deepStrictEqual(q.pushDel, []);
});

test('two devices editing different keys merge cleanly, in either order', () => {
  /* shadow: a,b both agreed. Device 1 edited a (pushed). Device 2 edited b and has not synced. */
  const shadow = { a: '1', b: '1' };
  const cloud = { a: '2', b: '1' };
  const dev2 = plan({ a: '1', b: '9' }, shadow, cloud);
  assert.deepStrictEqual(dev2.pull, ['a']); assert.deepStrictEqual(dev2.push, ['b']);
  assert.deepStrictEqual(dev2.next, { a: '2', b: '9' });
});

test('two devices: one deletes a, the other edits b', () => {
  const shadow = { a: '1', b: '1' };
  /* device 1 deleted a and synced: cloud has only b */
  const dev2 = plan({ a: '1', b: '9' }, shadow, { b: '1' });
  assert.deepStrictEqual(dev2.pullDel, ['a']); assert.deepStrictEqual(dev2.push, ['b']);
  assert.deepStrictEqual(dev2.next, { b: '9' });
});

test('mass-delete guard: a cleared browser does not wipe the cloud', () => {
  const shadow = {}, cloud = {};
  for (let i = 0; i < 40; i++) { shadow['k' + i] = '1'; cloud['k' + i] = '1'; }
  const p = plan({}, shadow, cloud, { maxDelete: 25 });
  assert.deepStrictEqual(p.pushDel, []); assert.strictEqual(p.pull.length, 40);
  assert.strictEqual(Object.keys(p.next).length, 40);
});

test('mass-delete guard: a wiped cloud does not wipe this device', () => {
  const shadow = {}, local = {};
  for (let i = 0; i < 40; i++) { shadow['k' + i] = '1'; local['k' + i] = '1'; }
  const p = plan(local, shadow, {}, { maxDelete: 25 });
  assert.deepStrictEqual(p.pullDel, []); assert.strictEqual(p.push.length, 40);
});

test('a few deletes under the limit still go through', () => {
  const p = plan({ b: '1' }, { a: '1', b: '1' }, { a: '1', b: '1' }, { maxDelete: 25 });
  assert.deepStrictEqual(p.pushDel, ['a']);
});

test('read-only plan: cloud wins, nothing is pushed, local-only keys are dropped', () => {
  const p = planReadOnly({ a: '1', b: 'x', z: 'local' }, { a: '1', b: '2', c: '3' });
  assert.deepStrictEqual(sorted(p.pull), ['b', 'c']); assert.deepStrictEqual(p.pullDel, ['z']);
  assert.deepStrictEqual([p.push, p.pushDel], [[], []]);
  assert.deepStrictEqual(p.next, { a: '1', b: '2', c: '3' });
});

test('read-only plan keeps a friend\'s own local-only bottles', () => {
  const p = planReadOnly({ 'b:mine': '1', 'cc:z': '1', 'b:hh': 'old' }, { 'b:hh': 'new' }, (k) => k.startsWith('b:'));
  assert.deepStrictEqual(p.pullDel, ['cc:z']); assert.deepStrictEqual(p.pull, ['b:hh']);
});

test('bottleRow / collObj / settingsObj basics', () => {
  assert.strictEqual(S.bottleRow({ s: 'want', pri: '2', max: '80', date: '2026-12-01', notes: 'n' }).max_price, 80);
  assert.strictEqual(S.bottleRow({ s: 'junk' }).state, '');
  assert.strictEqual(S.collObj({ status: 'Bogus' }).status, null);
  
});

test('keyParts / rowKey round-trip, including ids that contain colons', () => {
  assert.deepStrictEqual(S.keyParts('b:c-abc'), { kind: 'bottle', id: 'c-abc' });
  assert.deepStrictEqual(S.keyParts('x:a:b'), { kind: 'extra', id: 'a:b' });
  assert.deepStrictEqual(S.keyParts('budget'), { kind: 'budget', id: 'budget' });
  ['bottle', 'coll', 'extra', 'edit'].forEach((k) => assert.strictEqual(S.keyParts(S.rowKey(k, 'id1')).kind, k));
  assert.strictEqual(S.rowKey('nonsense', 'x'), null);
});

test('sharedItems: one entry per bottle, collection, extra list and edit; empty things are absent', () => {
  const U = { customBottles: [{ id: 'c-1' }, { id: 'u-2' }], customColls: [{ id: 'u-c' }], extra: { k1: [{ bid: 'c-1' }], k2: [] }, cedits: { k1: { hidden: true }, k2: {} }, budget: 0 };
  assert.deepStrictEqual(Object.keys(S.sharedItems(U, false)).sort(), ['b:c-1', 'b:u-2', 'cc:u-c', 'e:k1', 'x:k1']);
  assert.ok('budget' in S.sharedItems(Object.assign({}, U, { budget: 300 }), false));
  assert.deepStrictEqual(S.sharedItems(U, true).budget, { v: 0 }); /* budget cleared after it once had a value still syncs */
});

test('applyItem / removeItem work on every kind', () => {
  const U = { customBottles: [{ id: 'a', n: 1 }], customColls: [], extra: {}, cedits: {}, budget: 0 };
  S.applyItem(U, 'b:a', { id: 'a', n: 2 }); S.applyItem(U, 'b:b', { id: 'b' });
  assert.deepStrictEqual(U.customBottles, [{ id: 'a', n: 2 }, { id: 'b' }]);
  S.applyItem(U, 'cc:z', { id: 'z' }); S.applyItem(U, 'x:k', { v: [{ bid: 'a' }] }); S.applyItem(U, 'e:k', { v: { hidden: true } }); S.applyItem(U, 'budget', { v: 250 });
  assert.deepStrictEqual([U.customColls.length, U.extra.k.length, U.cedits.k.hidden, U.budget], [1, 1, true, 250]);
  ['b:a', 'cc:z', 'x:k', 'e:k', 'budget'].forEach((k) => S.removeItem(U, k));
  assert.deepStrictEqual([U.customBottles.map(b => b.id), U.customColls, U.extra, U.cedits, U.budget], [['b'], [], {}, {}, 0]);
});

test('two people adding different bottles to the household merge instead of overwriting', () => {
  /* shadow: nothing. Person A pushed bottle x. Person B (offline) made bottle y. */
  const cloud = { 'b:x': '{"id":"x"}' };
  const B = plan({ 'b:y': '{"id":"y"}' }, {}, cloud);
  assert.deepStrictEqual(B.push, ['b:y']); assert.deepStrictEqual(B.pull, ['b:x']);
  assert.deepStrictEqual(B.next, { 'b:x': '{"id":"x"}', 'b:y': '{"id":"y"}' });
});
