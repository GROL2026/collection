/* Unit tests for ids.js. Run: node --test tests/ids.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const I = require('../ids.js');

test('colaId is stable, ignores case, punctuation, accents and spacing', () => {
  assert.strictEqual(I.colaId('Old Forester', 'Old Forester 1920'), I.colaId('OLD  FORESTER', "old forester '1920'"));
  assert.strictEqual(I.colaId('Café', 'Brûlée'), I.colaId('Cafe', 'Brulee'));
  assert.strictEqual(I.colaId('Smith & Sons', 'Rye'), I.colaId('Smith and Sons', 'Rye'));
  assert.notStrictEqual(I.colaId('A', 'B C'), I.colaId('A B', 'C'));
  assert.match(I.colaId('x', 'y'), /^c-[0-9a-z]+$/);
});

test('ids match the Python implementation (known values)', () => {
  assert.strictEqual(I.colaId('Old Forester', 'Old Forester 1920 Prohibition Style'), 'c-23lx6atxcd9');
  assert.strictEqual(I.colaId('Café Brûlée', 'Ü & Co'), 'c-25kpo0xios');
});

function sample() {
  return { v: 1,
    bottles: { 'c-old-a': { s: 'want', pri: 2 }, 'c-old-b': { s: 'own' }, 'h-handbook': { s: 'own' } },
    customBottles: [{ id: 'c-old-a', brand: 'Brand A', name: 'Brand A Reserve', src: 'cola', custom: true }, { id: 'c-old-b', brand: 'Brand B', name: 'Brand B', src: 'cola', custom: true }, { id: 'u-1', brand: 'Mine', name: 'Mine', custom: true }],
    customColls: [{ id: 'u-c', items: [{ bid: 'c-old-a' }], goals: [{ label: 'g', ids: ['c-old-a', 'h-handbook'] }] }],
    extra: { k1: [{ bid: 'c-old-b', role: 'Added' }] },
    cedits: { k1: { removed: ['c-old-a'], iedits: { 'c-old-b': { scope: 'core' } }, goals: [{ label: 'x', ids: ['c-old-b'] }] } },
    colls: {}, budget: 0 };
}

test('migrateColaIds moves an old id everywhere it is used', () => {
  const U = sample(), nA = I.colaId('Brand A', 'Brand A Reserve'), nB = I.colaId('Brand B', 'Brand B');
  const V = I.migrateColaIds(U);
  assert.deepStrictEqual(Object.keys(V.bottles).sort(), [nA, nB, 'h-handbook'].sort());
  assert.deepStrictEqual(V.bottles[nA], { s: 'want', pri: 2 });
  assert.deepStrictEqual(V.customBottles.map(b => b.id), [nA, nB, 'u-1']);
  assert.strictEqual(V.customColls[0].items[0].bid, nA);
  assert.deepStrictEqual(V.customColls[0].goals[0].ids, [nA, 'h-handbook']);
  assert.strictEqual(V.extra.k1[0].bid, nB);
  assert.deepStrictEqual(V.cedits.k1.removed, [nA]);
  assert.deepStrictEqual(Object.keys(V.cedits.k1.iedits), [nB]);
  assert.deepStrictEqual(V.cedits.k1.goals[0].ids, [nB]);
  assert.ok(U.bottles['c-old-a'], 'input is not modified');
});

test('migrateColaIds is a no-op (same object) when nothing needs moving, and idempotent', () => {
  const V = I.migrateColaIds(sample());
  assert.strictEqual(I.migrateColaIds(V), V);
  const plain = { v: 1, bottles: {}, customBottles: [{ id: 'u-1', custom: true }], extra: {}, cedits: {}, customColls: [] };
  assert.strictEqual(I.migrateColaIds(plain), plain);
});

test('when the stable id already exists, the two merge and the real state wins', () => {
  const nA = I.colaId('Brand A', 'Brand A Reserve');
  const U = { v: 1, bottles: { 'c-old-a': { s: 'own' }, [nA]: { s: '' } },
    customBottles: [{ id: 'c-old-a', brand: 'Brand A', name: 'Brand A Reserve', src: 'cola' }, { id: nA, brand: 'Brand A', name: 'Brand A Reserve', src: 'cola' }],
    extra: { k: [{ bid: 'c-old-a' }, { bid: nA }] }, cedits: {}, customColls: [] };
  const V = I.migrateColaIds(U);
  assert.deepStrictEqual(V.bottles, { [nA]: { s: 'own' } });
  assert.strictEqual(V.customBottles.length, 1); assert.strictEqual(V.extra.k.length, 1);
});
