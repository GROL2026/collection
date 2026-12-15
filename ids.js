/* Stable bottle ids for label-registry products, and the one-time move from the old 'c-<slug>' ids.
   id = 'c-' + base36(cyrb53(normKey(brand) + '|' + normKey(name))). Same algorithm in tools/product_id.py.
   Pure functions; loaded before app.js and also required by the unit tests. */
(function (root) {
'use strict';
function normKey(s) {
  s = String(s == null ? '' : s);
  var raw = s.replace(/\s+/g, ' ').trim().toLowerCase();
  try { s = s.normalize('NFKD'); } catch (e) {}
  s = s.replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  return s || raw;
}
function cyrb53(str) {
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0, ch; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
function colaId(brand, name) { return 'c-' + cyrb53(normKey(brand) + '|' + normKey(name)).toString(36); }

/* Map every old registry id this data holds to its stable id. Only adopted registry bottles (src 'cola') carry the
   brand and name needed to work it out. */
function colaIdMap(U) {
  var map = {};
  (U.customBottles || []).forEach(function (b) {
    if (b && b.src === 'cola' && b.id) { var n = colaId(b.brand, b.name); if (n !== b.id) map[b.id] = n; }
  });
  return map;
}
function uniq(a) { var seen = {}; return a.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; }); }
/* Return a copy of U with ids replaced everywhere they can appear. Collisions merge: the entry that already
   holds the new id wins, unless it is empty and the old one has a state. */
function remapIds(U, map) {
  var ids = Object.keys(map || {});
  if (!ids.length) return U;
  var m = function (id) { return Object.prototype.hasOwnProperty.call(map, id) ? map[id] : id; };
  var V = JSON.parse(JSON.stringify(U));
  var nb = {};
  Object.keys(V.bottles || {}).forEach(function (id) {
    var n = m(id), o = V.bottles[id];
    if (!(n in nb) || (!nb[n].s && o && o.s)) nb[n] = o;
  });
  V.bottles = nb;
  var seen = {}; V.customBottles = (V.customBottles || []).map(function (b) { return b && map[b.id] ? Object.assign({}, b, { id: map[b.id] }) : b; })
    .filter(function (b) { if (!b || seen[b.id]) return false; seen[b.id] = 1; return true; });
  var goals = function (gl) { return (gl || []).map(function (g) { return Object.assign({}, g, { ids: uniq((g.ids || []).map(m)) }); }); };
  var items = function (arr) { var s2 = {}; return (arr || []).map(function (x) { return x && x.bid ? Object.assign({}, x, { bid: m(x.bid) }) : x; }).filter(function (x) { if (!x || !x.bid) return true; if (s2[x.bid]) return false; s2[x.bid] = 1; return true; }); };
  Object.keys(V.extra || {}).forEach(function (c) { V.extra[c] = items(V.extra[c]); });
  Object.keys(V.cedits || {}).forEach(function (c) {
    var e = V.cedits[c]; if (!e) return;
    if (e.removed) e.removed = uniq(e.removed.map(m));
    if (e.goals) e.goals = goals(e.goals);
    if (e.iedits) { var ni = {}; Object.keys(e.iedits).forEach(function (id) { var n = m(id); if (!(n in ni)) ni[n] = e.iedits[id]; }); e.iedits = ni; }
  });
  (V.customColls || []).forEach(function (c) { if (c.items) c.items = items(c.items); if (c.goals) c.goals = goals(c.goals); });
  return V;
}
/* One call for the app: returns the same object when nothing needs to change. */
function migrateColaIds(U) { var map = colaIdMap(U); return Object.keys(map).length ? remapIds(U, map) : U; }

var api = { normKey: normKey, cyrb53: cyrb53, colaId: colaId, colaIdMap: colaIdMap, remapIds: remapIds, migrateColaIds: migrateColaIds };
if (typeof module === 'object' && module.exports) module.exports = api;
if (root) root.CollectionIds = api;
})(typeof window !== 'undefined' ? window : null);
