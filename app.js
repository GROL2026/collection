(function () {
'use strict';
var KEY = 'collection.fairclouds.v1';
var STATUSES = ['Active', 'Watch', 'Paused', 'Complete', 'Archive'];
var PHASES = { 1: 'Foundation', 2: 'Diversify', 3: 'Premium', 4: 'Prestige' };
var CATS = { bourbon: 'Bourbon', rye: 'Rye', 'wheat-whiskey': 'Wheat whiskey', 'corn-whiskey': 'Corn whiskey', malt: 'Malt', blend: 'Blend', 'american-whiskey': 'American whiskey', accessory: 'Accessory', other: 'Other' };
var $ = function (s, e) { return (e || document).querySelector(s); };
var $$ = function (s, e) { return Array.prototype.slice.call((e || document).querySelectorAll(s)); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n) { return n || n === 0 ? '$' + Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 }) : ''; }
function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

var CAT = { bottles: [], colls: [], edition: '' };
var U = loadU();
var BM, CM, INC;
var F = { grp: 'all', status: 'all', q: '' };
var CATQ = { q: '', prod: '', cat: '', cola: true };
var WF = { active: false };
/* TTB label registry: ~20k domestic whiskey products, loaded on demand from data/cola.json. A bottle only enters your own data
   (U.customBottles, which syncs to the household) when you act on it - see adopt(). */
var COLA = { list: null, byId: null, loading: false, err: false, cbs: [], built: '', cats: [] };
function loadCola(cb) {
  if (COLA.list || COLA.err) { if (cb) cb(); return; }
  if (cb) COLA.cbs.push(cb);
  if (COLA.loading) return;
  COLA.loading = true;
  fetch('data/cola.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) {
    var cats = {};
    COLA.list = d.b.map(function (r) {
      cats[r[3]] = 1;
      return { id: r[0], name: r[1], brand: r[2], producer: r[2], cat: r[3], place: r[4], y1: r[5], y2: r[6], labels: r[7], tid: r[8] || '', src: 'cola', h: (r[1] + ' ' + r[2] + ' ' + r[4]).toLowerCase() };
    });
    COLA.byId = new Map(); COLA.list.forEach(function (b) { COLA.byId.set(b.id, b); });
    COLA.built = d.built || ''; COLA.cats = Object.keys(cats);
    COLA.loading = false; flushCola();
  }).catch(function () { COLA.err = true; COLA.loading = false; try { toast('Could not load the label registry.'); } catch (e) {} flushCola(); });
}
/* Shopper's guide (data/guide.json): ~380 well-known expressions with a built-in collectability rating, used by the Bottles tab
   and the Catalog. Entries with a Handbook id just add a rating to that bottle; the rest are copied into the household's own
   bottles on first use, like registry bottles (adopt). */
var GUIDE = { list: [], byId: new Map(), bot: new Map(), av: {}, rel: {}, built: '' };
function setGuide(d) {
  if (!d || !d.b) return;
  GUIDE.list = d.b; GUIDE.av = d.av || {}; GUIDE.rel = d.rel || {}; GUIDE.built = d.built || '';
  GUIDE.byId = new Map(); GUIDE.bot = new Map();
  d.b.forEach(function (g) {
    GUIDE.byId.set(g.id, g);
    if (!g.hb) GUIDE.bot.set(g.id, { id: g.id, brand: g.br, name: g.n, producer: g.p, cat: g.c, proof: g.pf, age: g.age, src: 'guide' });
  });
}
function guideBottle(id) { return GUIDE.bot.get(id) || null; }
function flushCola() { var f = COLA.cbs; COLA.cbs = []; f.forEach(function (cb) { try { cb(); } catch (e) {} }); }
function colaReady() { return !!(COLA.list || COLA.err); }
/* Copy a registry bottle into the household's own bottles the first time it is wanted, owned or added to a collection. */
function adopt(id) {
  if (!id || BM.has(id)) return false;
  var gb = guideBottle(id);
  if (gb) { var nb = Object.assign({}, gb, { custom: true }); Object.keys(nb).forEach(function (k) { if (nb[k] == null) delete nb[k]; }); U.customBottles.push(nb); rebuild(); save(); return true; }
  if (!COLA.byId || !COLA.byId.has(id)) return false;
  var c = COLA.byId.get(id);
  U.customBottles.push({ id: c.id, brand: c.brand, name: c.name, producer: c.brand, cat: c.cat, custom: true, src: 'cola', place: c.place, y1: c.y1, y2: c.y2, labels: c.labels, tid: c.tid });
  rebuild(); save(); return true;
}

/* Another tab or window of this site saved: take its data, or the two copies undo each other's changes on every sync
   (an addition in one tab is seen as a deletion by the other). Returns true when the data changed. */
function fromStorage() {
  var raw; try { raw = localStorage.getItem(KEY); } catch (e) { return false; }
  if (!raw || raw === LASTRAW) return false;
  try { var o = JSON.parse(raw); if (!o || o.v !== 1) return false; U = stableIds(Object.assign(blankU(), o)); } catch (e) { return false; }
  LASTRAW = raw; SHV++; rebuild();
  var ae = document.activeElement;
  if ($('#dlg').open || (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) DIRTY = true; else render();
  return true;
}
var LASTRAW = null;
window.addEventListener('storage', function (e) { if (e.key === KEY && U) fromStorage(); });
function blankU() { return { v: 1, bottles: {}, colls: {}, customBottles: [], customColls: [], extra: {}, budget: 0, cedits: {}, shelf: {} }; }
/* Registry bottles used to have ids made from their name ('c-old-forester-...'); they now have stable ids (ids.js).
   Any adopted registry bottle still on an old id is moved to its stable id, everywhere it is referenced. */
function stableIds(o) { try { return window.CollectionIds ? window.CollectionIds.migrateColaIds(o) : o; } catch (e) { return o; } }
function loadU() {
  try {
    var o = JSON.parse(localStorage.getItem(KEY));
    if (o && o.v === 1) {
      var u = Object.assign(blankU(), o), m = stableIds(u);
      if (m !== u) { u = m; try { localStorage.setItem(KEY, JSON.stringify(u)); } catch (e) {} }
      return u;
    }
  } catch (e) {}
  return blankU();
}
function save() { SHV++; try { LASTRAW = JSON.stringify(U); localStorage.setItem(KEY, LASTRAW); } catch (e) { toast('Could not save - browser storage is blocked.'); } try { window.dispatchEvent(new Event('collection:saved')); } catch (e) {} }

/* Handbook collections are a starting point: U.cedits[id] holds the household's edits on top of them
   (text fields, goals, removed bottles, per-bottle scope/role, hidden). Custom collections are edited in place. */
var TEXTF = ['name', 'producer', 'kind', 'summary', 'completion', 'priority', 'watch', 'guidance'];
var TEXTL = { name: 'Name', producer: 'Producer / theme', kind: 'Type (family, vertical, age ladder...)', summary: 'What is this collection?', completion: 'Completion rule (definition of done)', priority: 'Acquisition priority', watch: 'Watch for', guidance: 'Tip' };
function ced(id) { return U.cedits[id] || (U.cedits[id] = {}); }
function eff(c) {
  var e = U.cedits[c.id]; if (!e) return c;
  var r = Object.assign({}, c);
  TEXTF.forEach(function (k) { if (e[k] !== undefined) r[k] = e[k]; });
  if (e.goals) { r.goals = e.goals; r.goalsEdited = true; }
  r.removed = e.removed || [];
  if (r.removed.length) r.items = (c.items || []).filter(function (i) { return r.removed.indexOf(i.bid) < 0; });
  if (e.iedits) r.items = (r.items || c.items || []).map(function (i) { return e.iedits[i.bid] ? Object.assign({}, i, e.iedits[i.bid]) : i; });
  r.hidden = !!e.hidden; r.edited = true;
  return r;
}
function allColls() { return CAT.colls.map(eff).filter(function (c) { return !c.hidden; }).concat(U.customColls); }
function items(c) {
  var ex = (U.extra[c.id] || []).map(function (e) { return Object.assign({}, e, { user: true }); });
  return (c.items || []).concat(ex);
}
function rebuild() {
  BM = new Map(); CAT.bottles.forEach(function (b) { BM.set(b.id, b); }); U.customBottles.forEach(function (b) { BM.set(b.id, b); });
  CM = new Map(); allColls().forEach(function (c) { CM.set(c.id, c); });
  INC = new Map();
  allColls().forEach(function (c) { items(c).forEach(function (i) { if (!INC.has(i.bid)) INC.set(i.bid, new Set()); INC.get(i.bid).add(c.id); }); });
}
function bs(id) { return (U.bottles[id] && U.bottles[id].s) || ''; }
/* Shared Have: a bottle counts as owned if you or anyone in your household owns it. Want stays personal. */
var PO = null;
function peerOwn() {
  if (PO) return PO;
  PO = {};
  var S = window.CollectionSync, P = S && S.peers ? S.peers() : [];
  P.forEach(function (p) { Object.keys(p.bottles || {}).forEach(function (id) { if (p.bottles[id] && p.bottles[id].s === 'own') (PO[id] = PO[id] || []).push(p.name); }); });
  return PO;
}
function ownersOf(id) { return peerOwn()[id] || []; }
/* Shelf (Phase 1): once the household has switched to the shelf (U.shelf._on), "Have" means at least one physical bottle
   of that expression is on the shelf (shelf.js). Before that, the old per-person Have flags still count. */
var SHV = 0, SHXV = -1, SHX = {};
function shelfOn() { return !!(U.shelf && U.shelf._on); }
function shx() {
  if (SHXV === SHV) return SHX;
  SHX = {}; SHXV = SHV;
  Object.keys(U.shelf || {}).forEach(function (k) {
    var r = U.shelf[k]; if (k.charAt(0) === '_' || !r || !r.e || r.st === 'gone') return;
    var o = SHX[r.e] || (SHX[r.e] = { n: 0, open: 0 }); o.n++; if (r.st === 'open') o.open++;
  });
  return SHX;
}
function shelfOf(id) { return shx()[id] || { n: 0, open: 0 }; }
function hasIt(id) { return shelfOn() ? shelfOf(id).n > 0 : (bs(id) === 'own' || ownersOf(id).length > 0); }
function ds(id) { return hasIt(id) ? 'own' : (bs(id) === 'want' ? 'want' : shelfOn() ? '' : bs(id)); }
function ownerNote(id) {
  if (shelfOn()) { var x = shelfOf(id); return x.n ? '<div class="meta"><a href="#/shelf/e/' + esc(encodeURIComponent(id)) + '">On shelf: ' + x.n + (x.open ? ' (' + x.open + ' open)' : '') + '</a></div>' : ''; }
  var o = ownersOf(id); return o.length ? '<div class="meta">' + (bs(id) === 'own' ? 'Also owned by ' : 'Owned by ') + esc(o.join(' and ')) + '</div>' : '';
}
function cstatus(c) { return (U.colls[c.id] && U.colls[c.id].status) || c.status || 'Watch'; }
function goalsOf(c) {
  var its = items(c);
  var userCore = its.filter(function (i) { return i.user && i.scope === 'core'; }).map(function (i) { return i.bid; });
  var rmd = c.removed || [];
  var gs = (c.goals || []).map(function (g) { return { label: g.label, ids: g.ids.filter(function (id) { return rmd.indexOf(id) < 0; }) }; });
  if (!gs.length) {
    var ids = its.filter(function (i) { return i.scope === 'core'; }).map(function (i) { return i.bid; });
    gs = [{ label: 'Core set', ids: ids }];
  } else if (userCore.length && !c.goalsEdited) {
    gs[0].ids = Array.from(new Set(gs[0].ids.concat(userCore)));
  }
  return gs;
}
function prog(ids) {
  var own = 0, want = 0;
  ids.forEach(function (id) { var s = ds(id); if (s === 'own') own++; else if (s === 'want') want++; });
  var t = ids.length;
  return { own: own, want: want, total: t, pct: t ? Math.round(100 * own / t) : 0, done: t > 0 && own === t };
}
function bmeta(b) {
  var m = [];
  if (b.src === 'cola') {
    if (b.proof) m.push(b.proof + ' proof');
    if (b.age) m.push(b.age);
    if (b.year) m.push(String(b.year));
    if (b.cat && b.cat !== 'bourbon') m.push(CATS[b.cat] || b.cat);
    if (b.place) m.push(b.place);
    if (b.producer && b.producer !== b.brand) m.push(b.producer);
    if (b.y1) m.push('label approved ' + b.y1 + (b.y2 && b.y2 !== b.y1 ? '-' + b.y2 : '') + (b.labels > 1 ? ' (' + b.labels + ' labels)' : ''));
    return m.join(' · ');
  }
  if (b.proof) m.push(b.proof + ' proof');
  if (b.age) m.push(b.age);
  if (b.year) m.push(String(b.year));
  if (b.cat && b.cat !== 'bourbon') m.push(CATS[b.cat] || b.cat);
  m.push(b.producer);
  return m.join(' · ');
}

/* ---------- toast / dialog ---------- */
var tt;
function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('show'); }, 2600); }
function openDlg(html) { var d = $('#dlg'); d.innerHTML = html; if (!d.open) d.showModal(); }
function closeDlg() { var d = $('#dlg'); if (d.open) d.close(); }
/* changes made inside a dialog redraw the page once, after it closes, so nothing flashes behind it */
var DIRTY = false;
function later() { DIRTY = true; }
function hookDlg() { var d = $('#dlg'); if (!d) return false; d.addEventListener('close', function () { if (DIRTY) { DIRTY = false; render(); } }); return true; }
if (!hookDlg()) document.addEventListener('DOMContentLoaded', hookDlg);

/* ---------- views ---------- */
function setNav(n) { $$('#nav a').forEach(function (a) { a.classList.toggle('on', a.dataset.nav === n); }); }
function chips(list, cur, key) {
  return '<div class="chips">' + list.map(function (x) { return '<button class="chip' + (cur === x[0] ? ' on' : '') + '" data-act="flt" data-k="' + key + '" data-v="' + esc(x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>';
}
function sortKey(c) { return [c.phase || 9, c.rank || c.annualRank || 99, c.name]; }
function sortColls(a, b) {
  var ka = sortKey(a), kb = sortKey(b);
  if (a.custom !== b.custom) return a.custom ? 1 : -1;
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1] - kb[1];
  return ka[2].localeCompare(kb[2]);
}
function collRow(c) {
  var g = goalsOf(c)[0], p = prog(g.ids), st = cstatus(c);
  var sub = [c.producer, c.kind].concat(c.phase ? ['Phase ' + c.phase + ' ' + PHASES[c.phase]] : []).filter(Boolean).join(' · ');
  var ptxt = p.total ? p.own + ' of ' + p.total + (p.want ? ' · ' + p.want + ' wanted' : '') : 'No items yet';
  return '<a class="crow" href="#/c/' + esc(c.id) + '"><div><div class="cname">' + esc(c.name) + '</div><div class="csub">' + esc(sub) + '</div></div>' +
    '<div class="cprog"><div class="bar' + (p.done ? ' done' : '') + '"><i style="width:' + p.pct + '%"></i></div><div class="ptxt">' + esc(g.label) + ': ' + ptxt + '</div></div>' +
    '<span class="pill ' + st + '">' + st + '</span></a>';
}
function dashList() {
  var q = F.q.toLowerCase();
  var list = allColls().filter(function (c) {
    if (F.status !== 'all' && cstatus(c) !== F.status) return false;
    if (F.grp === 'yours' && !c.custom) return false;
    if (F.grp !== 'all' && F.grp !== 'yours' && c.group !== F.grp) return false;
    if (q && (c.name + ' ' + c.producer + ' ' + c.kind).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).sort(sortColls);
  if (!list.length) return '<div class="empty">No collections match.</div>';
  return list.map(collRow).join('');
}
function viewDash() {
  setNav('dash');
  var colls = allColls();
  var act = colls.filter(function (c) { return cstatus(c) === 'Active'; });
  var ownN = 0, wantN = 0, seen = {};
  var shared = Object.keys(peerOwn()).length > 0 || (window.CollectionSync && window.CollectionSync.peers && window.CollectionSync.peers().length > 0);
  if (shelfOn()) {
    Object.keys(shx()).forEach(function (k) { var b = BM.get(k); if (!b || b.cat !== 'accessory') ownN += SHX[k].n; });   /* stoppers are not bottles */
    Object.keys(U.bottles).forEach(function (k) { if (U.bottles[k].s === 'want' && !hasIt(k)) wantN++; });
  } else {
    Object.keys(U.bottles).forEach(function (k) { var s = U.bottles[k].s; if (s === 'own') { ownN++; seen[k] = 1; } else if (s === 'want' && !hasIt(k)) wantN++; });
    Object.keys(peerOwn()).forEach(function (k) { if (!seen[k]) ownN++; });
  }
  var h = '<h1>Dashboard</h1><div class="stats">' +
    '<a class="card stat" href="' + (shelfOn() ? '#/shelf' : '#/') + '" style="text-decoration:none">' + ownN + '<small>' + (shelfOn() ? 'bottles on the shelf' : shared ? 'bottles owned (household)' : 'bottles owned') + '</small></a><div class="card stat">' + wantN + '<small>on wishlist</small></div>' +
    '<div class="card stat">' + act.length + '<small>active collections</small></div><div class="card stat">' + colls.length + '<small>collections</small></div></div>';
  if (act.length > 5) h += '<p class="tag warn" style="margin:.4rem 0">You have ' + act.length + ' active collections. The handbook suggests no more than three to five funded at once.</p>';
  if (U.budget > 0) {
    var b = U.budget;
    h += '<div class="card small"><b>Annual budget ' + money(b) + '</b> · Core sets and missing labels ' + money(b * .4) + ' · Premium limited ' + money(b * .3) + ' · Trophy reserve ' + money(b * .2) + ' · Storage/travel/fees ' + money(b * .1) + '</div>';
  }
  // next targets
  var next = [];
  act.sort(sortColls).forEach(function (c) {
    var g = goalsOf(c)[0];
    var miss = g.ids.filter(function (id) { return !hasIt(id); });
    if (miss.length) next.push({ c: c, miss: miss });
  });
  if (next.length) {
    h += '<h2>Next targets in active collections</h2>';
    next.forEach(function (n) {
      h += '<div class="card"><div class="row spread"><b><a href="#/c/' + esc(n.c.id) + '">' + esc(n.c.name) + '</a></b><span class="muted small">' + n.miss.length + ' missing</span></div>';
      n.miss.slice(0, 5).forEach(function (id) { h += miniItem(id); });
      if (n.miss.length > 5) h += '<p class="small"><a href="#/c/' + esc(n.c.id) + '">+ ' + (n.miss.length - 5) + ' more</a></p>';
      h += '</div>';
    });
  } else if (!act.length) {
    h += '<div class="empty" style="margin-top:1rem">No active collections. Open a collection and set it to Active to see its next targets here.</div>';
  }
  h += '<h2>All collections</h2><div class="row"><input id="dq" placeholder="Search collections" value="' + esc(F.q) + '" style="max-width:260px"><button class="primary" data-act="new-coll">+ New collection</button></div>';
  h += chips([['all', 'All'], ['Core families', 'Core families'], ['Annual & limited series', 'Annual & limited'], ['Additional opportunities', 'Additional'], ['yours', 'Yours']], F.grp, 'grp');
  h += chips([['all', 'Any status']].concat(STATUSES.map(function (s) { return [s, s]; })), F.status, 'status');
  h += '<div id="dashlist">' + dashList() + '</div>';
  return h;
}
function miniItem(id) {
  var b = BM.get(id); if (!b) return '';
  var s = ds(id);
  return '<div class="res"><div><span class="nm">' + esc(b.name) + '</span><div class="meta">' + esc(bmeta(b)) + '</div>' + ownerNote(id) + '</div>' + togglesHtml(id, s) + '</div>';
}
function togglesHtml(id, s) {
  return '<div class="row" style="flex-wrap:nowrap"><button class="tg own' + (s === 'own' ? ' on' : '') + '" data-act="own" data-b="' + esc(id) + '">Have</button><button class="tg want' + (s === 'want' ? ' on' : '') + '" data-act="want" data-b="' + esc(id) + '">Want</button></div>';
}
function alsoHtml(id, curC) {
  var set = INC.get(id); if (!set) return '';
  var o = Array.from(set).filter(function (x) { return x !== curC && CM.get(x); });
  if (!o.length) return '';
  return '<div class="also">Also in: ' + o.map(function (x) { return '<a href="#/c/' + esc(x) + '">' + esc(CM.get(x).name) + '</a>'; }).join(', ') + '</div>';
}
function itemRow(i, c) {
  var b = BM.get(i.bid); if (!b) return '';
  var s = ds(i.bid), d = U.bottles[i.bid] || {};
  var extra = '';
  if (s === 'want' && (d.max || d.pri)) extra = '<div class="meta">' + (d.pri ? 'Priority ' + ['', 'High', 'Medium', 'Low'][d.pri] : '') + (d.max ? ' · max all-in ' + money(d.max) : '') + '</div>';
  if (s === 'own' && !shelfOn() && (d.cost || d.date || d.loc)) extra = '<div class="meta">' + [d.date, d.cost ? 'paid ' + money(d.cost) : '', d.loc].filter(Boolean).map(esc).join(' · ') + '</div>';
  extra += ownerNote(i.bid);
  var note = [i.note, b.note].filter(Boolean)[0];
  return '<div class="item ' + s + '">' + '<div class="tgs"><button class="tg own' + (s === 'own' ? ' on' : '') + '" data-act="own" data-b="' + esc(i.bid) + '">Have</button><button class="tg want' + (s === 'want' ? ' on' : '') + '" data-act="want" data-b="' + esc(i.bid) + '">Want</button></div>' +
    '<div><div class="nm">' + esc(b.name) + '<span class="role">' + esc(i.role) + '</span>' + (i.user ? '<span class="role">added</span>' : '') + '</div><div class="meta">' + esc(bmeta(b)) + '</div>' +
    (note ? '<div class="note">' + esc(note) + '</div>' : '') + extra + alsoHtml(i.bid, c.id) + '</div>' +
    '<div class="row" style="flex-wrap:nowrap"><button class="ghost" title="Details" data-act="edit-b" data-b="' + esc(i.bid) + '">Details</button>' +
    '<button class="ghost" title="Change role, goals or remove" data-act="edit-item" data-c="' + esc(c.id) + '" data-b="' + esc(i.bid) + '">Edit</button>' +
    (i.user ? '<button class="ghost danger" title="Remove from this collection" data-act="rm-item" data-c="' + esc(c.id) + '" data-b="' + esc(i.bid) + '">Remove</button>' : '') + '</div></div>';
}
function viewColl(id) {
  var c = CM.get(id);
  if (!c) return '<p>Collection not found. <a href="#/">Back to dashboard</a></p>';
  setNav('dash');
  var st = cstatus(c), gs = goalsOf(c), uc = U.colls[c.id] || {};
  var h = '<div class="crumb"><a href="#/">&larr; Dashboard</a></div><h1>' + esc(c.name) + '</h1><div class="muted">' + esc([c.producer, c.kind].filter(Boolean).join(' · ')) + '</div>';
  var ch = [];
  if (c.rank) ch.push('Family rank #' + c.rank); if (c.annualRank) ch.push('Annual-series rank #' + c.annualRank);
  if (c.appeal) ch.push('Appeal: ' + c.appeal); if (c.difficulty) ch.push('Difficulty: ' + c.difficulty);
  if (c.target) ch.push('Target: ' + c.target); if (c.phase) ch.push('Phase ' + c.phase + ' ' + PHASES[c.phase]);
  if (ch.length) h += '<div class="chips">' + ch.map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>';
  h += '<div class="row" style="margin:.6rem 0"><label style="margin:0">Status</label><select id="cst" data-c="' + esc(c.id) + '" style="width:auto">' +
    STATUSES.map(function (s) { return '<option' + (s === st ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
    '<span class="muted small">Active = funded and seeking missing bottles · Watch = track releases · Complete = everything in scope owned · Paused · Archive</span></div>';
  if (c.summary) h += '<p>' + esc(c.summary) + '</p>';
  // goals
  h += '<h2>Progress</h2>';
  if (gs.every(function (g) { return !g.ids.length; })) h += '<div class="empty">No bottles yet. Use <b>Add bottle</b> below to build this collection.</div>';
  else gs.forEach(function (g, ix) {
    var p = prog(g.ids);
    h += '<div class="goal"><div class="row spread"><span>' + (ix === 0 ? '<b>' + esc(g.label) + '</b>' : esc(g.label)) + '</span><span class="muted small">' + p.own + ' of ' + p.total + (p.want ? ' · ' + p.want + ' wanted' : '') + (p.done ? ' · complete' : '') + '</span></div><div class="bar' + (p.done ? ' done' : '') + '"><i style="width:' + p.pct + '%"></i></div></div>';
  });
  [['completion', 'Completion rule'], ['priority', 'Acquisition priority'], ['watch', 'Watch for'], ['guidance', 'Tip']].forEach(function (x) {
    if (c[x[0]]) h += '<div class="ruleblock"><b>' + x[1] + '</b>' + esc(c[x[0]]) + '</div>';
  });
  if (c.related && c.related.length) {
    var rel = c.related.filter(function (r) { return CM.get(r); });
    if (rel.length) h += '<p class="small">Related: ' + rel.map(function (r) { return '<a href="#/c/' + esc(r) + '">' + esc(CM.get(r).name) + '</a>'; }).join(' · ') + '</p>';
  }
  // items
  var its = items(c);
  var sec = [['core', 'In the set'], ['ext', 'Extensions, archive and trophies'], ['opt', 'Optional'], ['open', 'Open-ended']];
  h += '<div class="row spread" style="margin-top:1.2rem"><h2 style="margin:0">Bottles</h2><div class="row"><button class="primary" data-act="add-item" data-c="' + esc(c.id) + '">+ Add bottle</button><button data-act="new-bottle" data-c="' + esc(c.id) + '">New bottle</button></div></div>';
  sec.forEach(function (s) {
    var l = its.filter(function (i) { return i.scope === s[0]; });
    if (!l.length) return;
    h += '<h3 style="margin-top:1rem;color:var(--muted)">' + s[1] + ' (' + l.length + ')</h3>' + l.map(function (i) { return itemRow(i, c); }).join('');
  });
  h += '<h2>Your notes</h2><label style="margin-top:0">Cutoff, scope decisions, budget ceiling for this collection</label><textarea id="cnote" data-c="' + esc(c.id) + '">' + esc(uc.note || '') + '</textarea>';
  h += '<div class="row" style="margin-top:1rem"><button data-act="edit-coll" data-c="' + esc(c.id) + '">Edit collection</button>' +
    (c.custom ? '<button class="danger" data-act="del-coll" data-c="' + esc(c.id) + '">Delete collection</button>' : '<button class="danger" data-act="hide-coll" data-c="' + esc(c.id) + '">Hide collection</button>') + '</div>' +
    (c.edited ? '<p class="muted small">Edited from the Handbook. Open Edit collection to reset it.</p>' : '');
  return h;
}
function activeSet() {
  var s = new Set();
  allColls().forEach(function (c) { if (cstatus(c) === 'Active') items(c).forEach(function (i) { s.add(i.bid); }); });
  return s;
}
function wishRows() {
  var act = activeSet();
  var list = Object.keys(U.bottles).filter(function (id) { return U.bottles[id].s === 'want' && BM.get(id); });
  list.sort(function (a, b) { var pa = U.bottles[a].pri || 2, pb = U.bottles[b].pri || 2; return pa - pb || BM.get(a).name.localeCompare(BM.get(b).name); });
  return list.map(function (id) { return { id: id, plan: act.has(id), inAny: INC.has(id) && INC.get(id).size > 0 }; });
}
function viewWish() {
  setNav('wishlist');
  var rows = wishRows();
  var out = rows.filter(function (r) { return !r.plan; }).length;
  var tot = rows.reduce(function (a, r) { return a + (Number(U.bottles[r.id].max) || 0); }, 0);
  var h = '<h1>Wishlist</h1><p class="muted">' + rows.length + ' bottles' + (tot ? ' · combined max all-in ' + money(tot) : '') + '. Add bottles from <a href="#/bottles">Bottles</a> or from any collection.</p>';
  h += '<div class="row"><label style="margin:0"><input type="checkbox" id="wact"' + (WF.active ? ' checked' : '') + '> Only bottles in active collections</label><button data-act="csv">Export CSV</button></div>';
  if (out) h += '<p class="small muted">' + out + ' wishlist bottle' + (out > 1 ? 's are' : ' is') + ' outside your active collections. The handbook\'s gap-closing rule: buy to fill a missing identity in an active set, meet a prestige objective, or replace a damaged bottle.</p>';
  var shown = rows.filter(function (r) { return !WF.active || r.plan; });
  if (!shown.length) return h + '<div class="empty" style="margin-top:1rem">Nothing here yet. Tap <b>Want</b> on any bottle.</div>';
  var cur = null;
  shown.forEach(function (r) {
    var d = U.bottles[r.id], b = BM.get(r.id), pri = d.pri || 2;
    if (pri !== cur) { cur = pri; h += '<h2>' + ['', 'High priority', 'Medium priority', 'Low priority'][pri] + '</h2>'; }
    var cs = INC.get(r.id) ? Array.from(INC.get(r.id)).filter(function (x) { return CM.get(x); }) : [];
    h += '<div class="item want"><div class="tgs"><button class="tg own" data-act="own" data-b="' + esc(r.id) + '">Have</button><button class="tg want on" data-act="want" data-b="' + esc(r.id) + '">Want</button></div>' +
      '<div><div class="nm">' + esc(b.name) + (r.plan ? '<span class="tag good">active plan</span>' : (r.inAny ? '<span class="tag warn">not in an active collection</span>' : '<span class="tag warn">unplanned</span>')) + '</div><div class="meta">' + esc(bmeta(b)) + (d.max ? ' · max all-in ' + money(d.max) : '') + '</div>' +
      (cs.length ? '<div class="also">' + cs.map(function (x) { return '<a href="#/c/' + esc(x) + '">' + esc(CM.get(x).name) + '</a> <span class="pill ' + cstatus(CM.get(x)) + '">' + cstatus(CM.get(x)) + '</span>'; }).join(' ') + '</div>' : '') +
      (d.notes ? '<div class="note">' + esc(d.notes) + '</div>' : '') + '</div>' +
      '<div class="row" style="flex-wrap:nowrap"><button class="ghost" data-act="edit-b" data-b="' + esc(r.id) + '">Details</button><button class="ghost" data-act="add-to-coll" data-b="' + esc(r.id) + '">+ Collection</button></div></div>';
  });
  return h;
}
function hayOf(b) { return b.h || (b.name + ' ' + b.brand + ' ' + b.producer + ' ' + (b.note || '') + ' ' + (b.year || '')).toLowerCase(); }
function catResults() {
  var q = CATQ.q.toLowerCase().split(/\s+/).filter(Boolean);
  function ok(b) {
    if (CATQ.prod && b.producer !== CATQ.prod) return false;
    if (CATQ.cat && b.cat !== CATQ.cat) return false;
    var hay = hayOf(b);
    return q.every(function (w) { return hay.indexOf(w) >= 0; });
  }
  var inReg = function (b) { return b.src === 'cola' && COLA.byId && COLA.byId.has(b.id); };
  var list = Array.from(BM.values()).filter(function (b) { return !inReg(b) && ok(b); });
  GUIDE.bot.forEach(function (g) { if (!BM.has(g.id) && ok(g)) list.push(g); });
  list.sort(function (a, b) { return a.name.localeCompare(b.name); });
  if (CATQ.cola && COLA.list && !CATQ.prod) {
    COLA.list.forEach(function (c) { var b = BM.get(c.id) || c; if (ok(b)) list.push(b); });   /* registry list is pre-sorted; adopted ones keep their place */
  }
  return list;
}
/* The catalog list is windowed: only the rows near the screen are in the page, the rest is padding of the same height. */
var ROWH = 72, BUF = 10, CATLIST = [], WIN = { a: -1, b: -1 };
/* RX: optional badge per row (the Bottles tab adds the collectability score) */
var RX = null;
function catRow(b) {
  var cnt = INC.get(b.id) ? INC.get(b.id).size : 0;
  return '<div class="res"><a class="rl" href="#/bottles/' + esc(encodeURIComponent(b.id)) + '"><div class="l1" title="' + esc(b.name) + '"><span class="nm">' + esc(b.name) + '</span>' + (cnt ? '<span class="tag">' + cnt + ' collection' + (cnt > 1 ? 's' : '') + '</span>' : '') + (b.src === 'cola' ? '<span class="tag">label registry</span>' : '') + '</div><div class="meta">' + esc(bmeta(b)) + '</div></a>' +
    '<div class="row" style="flex-wrap:nowrap">' + (RX ? RX(b) : '') + togglesHtml(b.id, ds(b.id)) + '</div></div>';
}
/* draw the rows that are on screen (force: even when the same rows are already drawn, e.g. after a toggle) */
function catPaint(force) {
  var box = $('#catrows'); if (!box) return;
  var len = CATLIST.length, top = box.getBoundingClientRect().top, vh = window.innerHeight || 800;
  var v0 = Math.max(0, Math.floor(-top / ROWH)), v1 = Math.min(len, Math.ceil((vh - top) / ROWH));   /* rows on screen */
  if (!force && v0 >= WIN.a && v1 <= WIN.b && WIN.b <= len) return;   /* still inside what is drawn: leave the page alone while scrolling */
  var first = Math.max(0, Math.min(len, v0 - BUF)), last = Math.min(len, v1 + BUF);
  WIN.a = first; WIN.b = last;
  var h = '';
  for (var i = first; i < last; i++) h += catRow(CATLIST[i]);
  box.style.paddingTop = (first * ROWH) + 'px'; box.style.paddingBottom = ((len - last) * ROWH) + 'px';
  box.innerHTML = h;
}
function catRefresh() { var c = $('#catlist'); if (!c) return; var y = window.scrollY; c.innerHTML = catList(); WIN.a = -1; catPaint(true); window.scrollTo(0, y); catPaint(true); }
var catTick = 0;
function catScroll() { if (catTick) return; catTick = requestAnimationFrame(function () { catTick = 0; catPaint(false); }); }
window.addEventListener('scroll', catScroll, { passive: true });
window.addEventListener('resize', catScroll);
function catList() {
  var list = catResults(); CATLIST = list;
  var h = '<p class="muted small">' + list.length.toLocaleString() + ' bottle' + (list.length === 1 ? '' : 's') + '</p>';
  if (CATQ.cola && !COLA.list && !COLA.err) h += '<p class="muted small">Loading the label registry...</p>';
  if (list.length) h += '<div id="catrows" class="vrows"></div>';
  if (!list.length) h = '<div class="empty">No bottles match. <button data-act="new-bottle">Create a new bottle</button></div>' + (CATQ.cola && !COLA.list && !COLA.err ? '<p class="muted small">Loading the label registry...</p>' : '');
  return h;
}
/* the browse list shown under the Bottles search box (formerly the Catalog tab) */
function browseHtml() {
  var prods = Array.from(new Set(Array.from(BM.values()).concat(Array.from(GUIDE.bot.values())).map(function (b) { return b.producer; }).filter(Boolean))).sort();
  var cats = Array.from(new Set(Array.from(BM.values()).map(function (b) { return b.cat; }).concat(CATQ.cola ? COLA.cats : []))).sort();
  if (CATQ.cola && !colaReady()) loadCola(function () { if ($('#catlist')) catReady(); });   /* only while loading: catReady() re-renders this view */
  var gx = 0; GUIDE.bot.forEach(function (g) { if (!BM.has(g.id)) gx++; });
  return '<p class="muted small">' + (BM.size + gx) + ' bottles from the Handbook, the built-in guide and your own additions' + (CATQ.cola && COLA.list ? ', plus ' + COLA.list.length.toLocaleString() + ' from the federal label registry' : '') + '. Tap a name to open it.</p>' +
    '<div class="row"><select id="cprod" style="flex:1;min-width:150px"><option value="">All producers</option>' + prods.map(function (p) { return '<option' + (p === CATQ.prod ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>' +
    '<select id="ccat" style="flex:1;min-width:130px"><option value="">All types</option>' + cats.map(function (p) { return '<option value="' + esc(p) + '"' + (p === CATQ.cat ? ' selected' : '') + '>' + esc(CATS[p] || p) + '</option>'; }).join('') + '</select>' +
    '<button data-act="new-bottle">+ New bottle</button></div>' +
    '<label class="small" style="display:flex;gap:.5rem;align-items:center;margin:.3rem 0"><input type="checkbox" id="ccola" style="width:auto"' + (CATQ.cola ? ' checked' : '') + '> Include the TTB label registry (every federally approved domestic whiskey label since the 1990s; it shows what exists, not what is for sale)</label>' +
    '<div id="catlist">' + catList() + '</div>';
}
/* the registry finished loading while the browse list is open: redraw once, keeping what was typed */
function catReady() {
  var ae = document.activeElement, id = ae && ae.id, pos = ae && ae.selectionStart;
  render();
  if (id) { var e = document.getElementById(id); if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch (x) {} } }
}
function hiddenCard() {
  var ids = Object.keys(U.cedits).filter(function (id) { return U.cedits[id].hidden; });
  if (!ids.length) return '';
  return '<div class="card"><h3>Hidden collections</h3>' + ids.map(function (id) {
    var c0 = CAT.colls.filter(function (x) { return x.id === id; })[0];
    return '<div class="row spread" style="margin:.3rem 0"><span>' + esc(c0 ? (U.cedits[id].name || c0.name) : id) + '</span><button data-act="unhide-coll" data-c="' + esc(id) + '">Restore</button></div>';
  }).join('') + '</div>';
}
function viewSettings() {
  setNav('settings');
  var b = U.budget || 0;
  return '<h1>Settings</h1>' + SETCARDS.map(function (f) { try { return f(); } catch (e) { return ''; } }).join('') +
    '<div class="card"><h3>Annual discretionary budget</h3><p class="muted small">Set a limit only after household obligations and savings are covered. The handbook\'s illustrative split: 40% core sets and missing labels, 30% premium limited releases, 20% trophy reserve, 10% storage/travel/fees.</p>' +
    '<div class="row"><input id="bud" type="number" min="0" step="50" value="' + (b || '') + '" placeholder="e.g. 2500" style="max-width:160px"><button data-act="save-bud">Save</button></div></div>' +
    hiddenCard() +
    '<div class="card"><h3>Back up / move your data</h3><p class="muted small">Your wishlist, ownership and custom collections live in this browser only. Export a backup now and then, or to move to another phone or computer.</p>' +
    '<div class="row"><button class="primary" data-act="export">Export backup (JSON)</button><button data-act="csv">Export wishlist (CSV)</button><label class="btn" style="margin:0;cursor:pointer;color:var(--text)">Import backup<input id="imp" type="file" accept="application/json,.json" hidden></label></div></div>' +
    '<div class="card"><h3>Reset</h3><p class="muted small">Removes everything you entered in this browser (ownership, wishlist, custom collections).</p><button class="danger" data-act="reset">Erase my data</button></div>' +
    '<div class="card small muted">Catalog: ' + BM.size + ' bottles in ' + allColls().length + ' collections. Source for starter collections: ' + esc(CAT.edition) + '.' + (COLA.list ? ' Label registry: ' + COLA.list.length.toLocaleString() + ' products (TTB data as of ' + esc(COLA.built) + ').' : '') + '</div>';
}

/* ---------- routing ---------- */
/* other scripts (shop.js, profile.js) add views and Settings cards here */
var VIEWS = {}, AFTER = [], SETCARDS = [];
function render() {
  PO = null;
  var y = window.scrollY, h = location.hash.slice(1) || '/', p = h.split('/'), html;
  if (p[1] === 'buy' || p[1] === 'shop' || p[1] === 'catalog') { location.replace('#/bottles' + (p[2] ? '/' + p[2] : '')); return; }
  if (VIEWS[p[1]]) html = VIEWS[p[1]](p);
  else if (p[1] === 'c') html = viewColl(decodeURIComponent(p[2] || ''));
  else if (p[1] === 'wishlist') html = viewWish();
  else if (p[1] === 'settings') html = viewSettings();
  else html = viewDash();
  $('#app').innerHTML = html;
  WIN.a = -1; catPaint(true);
  window.scrollTo(0, y); catPaint(true);
  AFTER.forEach(function (f) { try { f(p); } catch (e) { console.error(e); } });
}
window.addEventListener('hashchange', function () { window.scrollTo(0, 0); render(); });
window.addEventListener('collection:synced', function () {
  var d = $('#dlg'), ae = document.activeElement;
  if ((d && d.open) || (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) { PO = null; return; }
  if (/^#\/(bottles|settings)/.test(location.hash)) { PO = null; try { window.dispatchEvent(new Event('collection:peers')); } catch (e) {} return; }
  render();
});

/* ---------- actions ---------- */
function toggle(id, s) {
  var o = U.bottles[id] || (U.bottles[id] = {});
  o.s = o.s === s ? '' : s;
  if (o.s === 'own' && !o.date) o.date = today();
  if (o.s === 'want' && !o.pri) o.pri = 2;
  save();
}
function fval(f, n) { var e = f.elements[n]; return e ? e.value.trim() : ''; }
function bottleDlg(id) {
  var b = BM.get(id), d = U.bottles[id] || {};
  openDlg('<form data-form="bottle" data-b="' + esc(id) + '"><h3>' + esc(b.name) + '</h3><div class="meta">' + esc(bmeta(b)) + '</div>' +
    (b.custom ? '<h3 style="margin-top:1rem">Bottle facts</h3><p class="muted small">Shared with your household. The label registry only records that a label exists, so fill these in as you learn them.</p>' +
      '<div class="f2"><div><label>Proof</label><input name="proof" type="number" step="0.1" min="0" value="' + esc(b.proof || '') + '"></div><div><label>Age statement</label><input name="age" placeholder="e.g. 12 Year" value="' + esc(b.age || '') + '"></div>' +
      '<div><label>Year / vintage</label><input name="year" type="number" value="' + esc(b.year || '') + '"></div><div><label>Producer / distillery</label><input name="producer" value="' + esc(b.producer || '') + '"></div></div><h3 style="margin-top:1rem">Your status</h3>' : '') +
    '<label>Status</label><select name="s"><option value="">Not tracked</option><option value="want"' + (d.s === 'want' ? ' selected' : '') + '>Want</option>' + (shelfOn() ? '' : '<option value="own"' + (d.s === 'own' ? ' selected' : '') + '>Have</option>') + '</select>' +
    '<div class="f2"><div><label>Priority</label><select name="pri">' + [[1, 'High'], [2, 'Medium'], [3, 'Low']].map(function (x) { return '<option value="' + x[0] + '"' + ((d.pri || 2) === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Max all-in price (bottle + tax + shipping + fees)</label><input name="max" type="number" min="0" step="1" value="' + esc(d.max || '') + '"></div></div>' +
    '<label>Notes (store pick, batch code, proof, label details)</label><textarea name="notes">' + esc(d.notes || '') + '</textarea>' +
    (shelfOn() ? shelfBlock(id) : '<h3 style="margin-top:1rem">If you own it</h3><div class="f2"><div><label>Date acquired</label><input name="date" type="date" value="' + esc(d.date || '') + '"></div><div><label>All-in cost</label><input name="cost" type="number" min="0" step="0.01" value="' + esc(d.cost || '') + '"></div>' +
    '<div><label>Source / receipt</label><input name="src" value="' + esc(d.src || '') + '"></div><div><label>Location (shelf code)</label><input name="loc" value="' + esc(d.loc || '') + '"></div></div>' +
    '<label>Condition / packaging</label><input name="cond" value="' + esc(d.cond || '') + '" placeholder="Sealed, fill level, box, tube, certificate">') +
    '<div class="dlgbtns"><button type="button" data-act="close">Cancel</button><button class="primary" type="submit">Save</button></div></form>');
}
function shelfBlock(id) {
  var x = shelfOf(id);
  return '<h3 style="margin-top:1rem">On your shelf</h3><p class="small">' + (x.n ? x.n + ' bottle' + (x.n > 1 ? 's' : '') + (x.open ? ' (' + x.open + ' open)' : '') + '. <a href="#/shelf/e/' + esc(encodeURIComponent(id)) + '" data-act="close">Open the shelf</a>' : 'None yet.') + '</p>' +
    '<button type="button" data-act="sh-add" data-b="' + esc(id) + '">+ Add a bottle to the shelf</button>';
}
function addToCollDlg(id) {
  var b = BM.get(id); if (!b) return;
  var act = function (c) { return cstatus(c) === 'Active' ? 0 : 1; };
  var list = allColls().sort(function (a, c) { return act(a) - act(c) || a.name.localeCompare(c.name); });
  openDlg('<h3>Add to a collection</h3><div class="nm">' + esc(b.name) + '</div>' +
    '<p class="muted small">Tap a collection to add this bottle. One bottle can sit in many collections; ownership is tracked once.</p>' +
    '<div class="results" id="acl">' + list.map(function (c) { return collPickRow(c, id); }).join('') + '</div>' +
    '<div class="row spread" style="margin-top:.8rem"><button data-act="new-coll">New collection</button><button class="primary" data-act="close">Done</button></div>');
}
function collPickRow(c, id) {
  var inn = INC.get(id) && INC.get(id).has(c.id);
  return '<div class="res" data-crow="' + esc(c.id) + '"><div><span class="nm">' + esc(c.name) + '</span>' + (cstatus(c) === 'Active' ? '<span class="tag good">Active</span>' : '') + '</div>' +
    (inn ? '<span class="muted small">\u2713 In this collection</span>' : '<button data-act="pick-coll" data-c="' + esc(c.id) + '" data-b="' + esc(id) + '">Add</button>') + '</div>';
}
function addItemDlg(cid) {
  var c = CM.get(cid);
  openDlg('<h3>Add a bottle to ' + esc(c.name) + '</h3><input id="aq" type="search" placeholder="Search: name, nickname, brand" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-c="' + esc(cid) + '"><div class="results" id="ares"></div>' +
    '<div class="row spread" style="margin-top:.8rem"><button data-act="new-bottle" data-c="' + esc(cid) + '">Bottle not listed? Create it</button><button class="primary" data-act="close">Done</button></div>');
  fillAdd(cid, '');
  loadCola(function () { var e = $('#aq'); if (e && $('#dlg').open) fillAdd(cid, e.value); });
  setTimeout(function () { var e = $('#aq'); if (e) e.focus(); }, 50);
}
function addRow(cid, b, inC) {
  return '<div class="res"><div><span class="nm">' + esc(b.name) + '</span>' + (b.src === 'cola' ? '<span class="tag">label registry</span>' : '') + '<div class="meta">' + esc(bmeta(b)) + '</div></div>' +
    (inC ? '<span class="muted small">\u2713 In collection</span>' : '<button data-act="quick-add" data-c="' + esc(cid) + '" data-b="' + esc(b.id) + '">Add</button>') + '</div>';
}
function fillAdd(cid, q) {
  var box = $('#ares'); if (!box) return;
  var inC = new Set(items(CM.get(cid)).map(function (i) { return i.bid; })), Sh = window.CollectionShop, h = '';
  q = String(q || '').trim();
  if (!q) {
    var mine = Array.from(inC).map(function (id) { return BM.get(id); }).filter(Boolean);
    h = '<p class="muted small">Type a few letters. Nicknames and misspellings work (owa, ecbp, blantons).</p>' +
      (mine.length ? '<p class="muted small" style="margin-top:.6rem">Already in this collection: ' + mine.length + '</p>' : '');
    box.innerHTML = h; return;
  }
  var r = Sh && Sh.find ? Sh.find(q, 30) : { ids: [], total: 0 };
  h = r.ids.map(function (id) { var b = BM.get(id) || guideBottle(id) || (COLA.byId && COLA.byId.get(id)); return b ? addRow(cid, b, inC.has(id)) : ''; }).join('');
  if (r.total > r.ids.length) h += '<p class="muted small">' + r.total.toLocaleString() + ' match. Add a word to narrow it down.</p>';
  if (r.loading) h += '<p class="muted small">Searching the label registry\u2026</p>';
  box.innerHTML = h || '<div class="empty">No match for \u201c' + esc(q) + '\u201d. Try fewer words, or create the bottle below.</div>';
}
function primaryAdd(cid, bid) {
  var c = CM.get(cid); if (!c || !c.goalsEdited) return;
  var gl = c.custom ? c.goals : (U.cedits[cid] && U.cedits[cid].goals);
  if (gl && gl[0] && gl[0].ids.indexOf(bid) < 0) gl[0].ids.push(bid);
}
function goalsDrop(cid, bid) {
  var c = CM.get(cid), gl = c && (c.custom ? c.goals : (U.cedits[cid] && U.cedits[cid].goals));
  if (gl) gl.forEach(function (g) { g.ids = g.ids.filter(function (x) { return x !== bid; }); });
}
function addExtra(cid, bid, scope, role) {
  var e0 = U.cedits[cid];
  if (e0 && e0.removed && e0.removed.indexOf(bid) >= 0) { e0.removed = e0.removed.filter(function (x) { return x !== bid; }); save(); rebuild(); return true; }
  var arr = U.extra[cid] || (U.extra[cid] = []);
  if (arr.some(function (x) { return x.bid === bid; }) || (CM.get(cid).items || []).some(function (x) { return x.bid === bid; })) return false;
  arr.push({ bid: bid, role: role || 'Added', scope: scope || 'ext', note: '' });
  rebuild(); if (scope === 'core') primaryAdd(cid, bid);
  save(); return true;
}
function newBottleDlg(cid) {
  openDlg('<form data-form="newbottle" data-c="' + esc(cid || '') + '"><h3>New bottle</h3><div class="f2"><div><label>Brand</label><input name="brand" required></div><div><label>Full name</label><input name="name" required></div>' +
    '<div><label>Producer / distillery</label><input name="producer"></div><div><label>Type</label><select name="cat">' + Object.keys(CATS).map(function (k) { return '<option value="' + k + '">' + CATS[k] + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Proof</label><input name="proof" type="number" step="0.1"></div><div><label>Age statement</label><input name="age" placeholder="e.g. 12 Year"></div><div><label>Year / vintage</label><input name="year" type="number"></div></div>' +
    '<label>Notes</label><textarea name="note"></textarea>' +
    (cid ? '<label>Add to this collection as</label><select name="scope"><option value="ext">Extension</option><option value="core">Core</option><option value="opt">Optional</option></select>' : '') +
    '<div class="dlgbtns"><button type="button" data-act="close">Cancel</button><button class="primary" type="submit">Create</button></div></form>');
}
function collDlg(cid) {
  var c = cid ? CM.get(cid) : {};
  var h = '<form data-form="coll" data-c="' + esc(cid || '') + '"><h3>' + (cid ? 'Edit collection' : 'New collection') + '</h3>' +
    '<label>Name</label><input name="name" required value="' + esc(c.name || '') + '">' +
    '<div class="f2"><div><label>' + TEXTL.producer + '</label><input name="producer" value="' + esc(c.producer || '') + '"></div><div><label>' + TEXTL.kind + '</label><input name="kind" value="' + esc(c.kind || '') + '"></div></div>';
  ['summary', 'completion', 'priority', 'watch', 'guidance'].forEach(function (k) {
    h += '<label>' + TEXTL[k] + '</label><textarea name="' + k + '">' + esc(c[k] || '') + '</textarea>';
  });
  if (cid) {
    h += '<h3 style="margin-top:1rem">Goals</h3><p class="muted small">The first goal is the primary one: BUY verdicts and the dashboard bar follow it. Choose which bottles belong to a goal with Edit on each bottle.</p>';
    goalsOf(c).forEach(function (g, ix) {
      h += '<div class="row" style="margin:.3rem 0;flex-wrap:nowrap"><input name="gl' + ix + '" value="' + esc(g.label) + '"><label style="margin:0;white-space:nowrap"><input type="checkbox" name="gd' + ix + '" style="width:auto"> delete</label></div>';
    });
    h += '<label>Add a goal</label><input name="gnew" placeholder="e.g. Complete vertical (10)">';
  }
  h += '<div class="dlgbtns"><button type="button" data-act="close">Cancel</button>' +
    (cid && c.edited ? '<button type="button" class="danger" data-act="reset-coll" data-c="' + esc(cid) + '">Reset to Handbook</button>' : '') +
    '<button class="primary" type="submit">Save</button></div></form>';
  openDlg(h);
}
function itemDlg(cid, bid) {
  var c = CM.get(cid), b = BM.get(bid), i = c && items(c).filter(function (x) { return x.bid === bid; })[0];
  if (!i || !b) return;
  var h = '<form data-form="item" data-c="' + esc(cid) + '" data-b="' + esc(bid) + '"><h3>' + esc(b.name) + '</h3><div class="meta">in ' + esc(c.name) + '</div>' +
    '<div class="f2"><div><label>Counts as</label><select name="scope">' + [['core', 'In the set (core)'], ['ext', 'Extension / archive / trophy'], ['opt', 'Optional'], ['open', 'Open-ended']].map(function (x) { return '<option value="' + x[0] + '"' + (i.scope === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
    '<div><label>Role label</label><input name="role" value="' + esc(i.role || '') + '"></div></div>';
  var gs = goalsOf(c);
  if (gs.length) {
    h += '<label>Counts toward these goals</label>';
    gs.forEach(function (g, ix) { h += '<label style="display:flex;gap:.5rem;align-items:center;margin:.2rem 0"><input type="checkbox" name="g' + ix + '" style="width:auto"' + (g.ids.indexOf(bid) >= 0 ? ' checked' : '') + '> ' + esc(g.label) + (ix === 0 ? ' <span class="muted small">(primary)</span>' : '') + '</label>'; });
  }
  h += '<div class="dlgbtns"><button type="button" data-act="close">Cancel</button><button type="button" class="danger" data-act="rm-bitem" data-c="' + esc(cid) + '" data-b="' + esc(bid) + '">Remove from collection</button><button class="primary" type="submit">Save</button></div></form>';
  openDlg(h);
}
function csv() {
  var rows = [['Bottle', 'Brand', 'Producer', 'Proof', 'Age', 'Year', 'Priority', 'Max all-in', 'Collections', 'Notes']];
  wishRows().forEach(function (r) {
    var b = BM.get(r.id), d = U.bottles[r.id];
    var cs = INC.get(r.id) ? Array.from(INC.get(r.id)).map(function (x) { return CM.get(x) ? CM.get(x).name : ''; }).join('; ') : '';
    rows.push([b.name, b.brand, b.producer, b.proof || '', b.age || '', b.year || '', ['', 'High', 'Medium', 'Low'][d.pri || 2], d.max || '', cs, d.notes || '']);
  });
  download('wishlist.csv', 'text/csv', rows.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'));
}
function download(name, type, text) {
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-act]'); if (!t) return;
  var a = t.dataset.act, b = t.dataset.b, c = t.dataset.c;
  if (b && !BM.has(b)) adopt(b);
  if (a === 'own' && shelfOn()) { if (window.CollectionShelf) window.CollectionShelf.have(b); return; }
  if (a === 'own' && bs(b) !== 'own' && ownersOf(b).length) { toast(ownersOf(b).join(' and ') + ' already has this bottle. It counts for you both.'); return; }
  if (a === 'own' || a === 'want') { toggle(b, a); render(); return; }
  if (a === 'flt') { F[t.dataset.k] = t.dataset.v; var y = window.scrollY; render(); window.scrollTo(0, y); return; }
  if (a === 'edit-b') return bottleDlg(b);
  if (a === 'add-to-coll') return addToCollDlg(b);
  if (a === 'add-item') return addItemDlg(c);
  if (a === 'quick-add') {
    var okq = addExtra(c, b, 'ext', 'Added'); later();
    t.outerHTML = '<span class="muted small">\u2713 ' + (okq ? 'Added' : 'In collection') + '</span>';
    toast(okq ? 'Added to ' + CM.get(c).name : 'Already in that collection'); return;
  }
  if (a === 'pick-coll') {
    var okp = addExtra(c, b, 'ext', 'Added'); later();
    var row = t.closest('[data-crow]'); if (row) row.outerHTML = collPickRow(CM.get(c), b);
    toast(okp ? 'Added to ' + CM.get(c).name : 'Already in that collection'); return;
  }
  if (a === 'new-bottle') return newBottleDlg(c);
  if (a === 'new-coll') return collDlg();
  if (a === 'edit-coll') return collDlg(c);
  if (a === 'edit-item') return itemDlg(c, b);
  if (a === 'rm-bitem') {
    var cc = CM.get(c), it = cc && items(cc).filter(function (x) { return x.bid === b; })[0]; if (!it) return;
    if (it.user) U.extra[c] = (U.extra[c] || []).filter(function (x) { return x.bid !== b; });
    else if (cc.custom) cc.items = (cc.items || []).filter(function (x) { return x.bid !== b; });
    else { var e1 = ced(c); e1.removed = (e1.removed || []).concat([b]); }
    if (it.user || cc.custom) goalsDrop(c, b);
    save(); rebuild(); closeDlg(); render(); toast('Removed from collection'); return;
  }
  if (a === 'hide-coll') { if (confirm('Hide this collection? Nothing is deleted. You can restore it in Settings.')) { ced(c).hidden = true; save(); rebuild(); location.hash = '#/'; } return; }
  if (a === 'unhide-coll') { if (U.cedits[c]) { delete U.cedits[c].hidden; if (!Object.keys(U.cedits[c]).length) delete U.cedits[c]; } save(); rebuild(); render(); return; }
  if (a === 'reset-coll') { if (confirm('Reset this collection to the Handbook version? Your edits to its text, goals and bottles are lost.')) { delete U.cedits[c]; save(); rebuild(); closeDlg(); render(); toast('Reset'); } return; }
  if (a === 'close') return closeDlg();
  if (a === 'rm-item') { U.extra[c] = (U.extra[c] || []).filter(function (x) { return x.bid !== b; }); save(); rebuild(); render(); return; }
  if (a === 'del-coll') { if (confirm('Delete this collection? Bottles stay in the catalog and your wishlist.')) { U.customColls = U.customColls.filter(function (x) { return x.id !== c; }); delete U.extra[c]; delete U.colls[c]; save(); rebuild(); location.hash = '#/'; } return; }
  if (a === 'save-bud') { U.budget = Number($('#bud').value) || 0; save(); toast('Saved'); return; }
  if (a === 'export') return download('collection-backup-' + today() + '.json', 'application/json', JSON.stringify(U, null, 1));
  if (a === 'csv') return csv();
  if (a === 'reset') { if (confirm('Erase all your data in this browser? This cannot be undone.')) { U = blankU(); save(); rebuild(); toast('Erased'); render(); } return; }
});
document.addEventListener('submit', function (e) {
  var f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault();
  var k = f.dataset.form;
  if (k === 'bottle') {
    var id = f.dataset.b, o = U.bottles[id] || (U.bottles[id] = {});
    var cb = BM.get(id), cu = cb && cb.custom ? U.customBottles.filter(function (x) { return x.id === id; })[0] : null;
    if (cu) {
      var pf = fval(f, 'proof'), yr = fval(f, 'year'), ag = fval(f, 'age'), pr = fval(f, 'producer');
      if (pf) cu.proof = Number(pf); else delete cu.proof;
      if (yr) cu.year = Number(yr); else delete cu.year;
      if (ag) cu.age = ag; else delete cu.age;
      cu.producer = pr || cu.brand || cu.producer;
      rebuild();
    }
    o.s = fval(f, 's'); o.pri = Number(fval(f, 'pri')) || 2; o.max = fval(f, 'max'); o.notes = fval(f, 'notes');
    ['date', 'cost', 'src', 'loc', 'cond'].forEach(function (n) { if (f.elements[n]) o[n] = fval(f, n); });
    save(); closeDlg(); render(); toast('Saved');
  } else if (k === 'newbottle') {
    var nb = { id: 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), brand: fval(f, 'brand'), name: fval(f, 'name'), producer: fval(f, 'producer') || fval(f, 'brand'), cat: fval(f, 'cat') || 'bourbon', custom: true };
    if (fval(f, 'proof')) nb.proof = Number(fval(f, 'proof')); if (fval(f, 'age')) nb.age = fval(f, 'age'); if (fval(f, 'year')) nb.year = Number(fval(f, 'year')); if (fval(f, 'note')) nb.note = fval(f, 'note');
    U.customBottles.push(nb); save(); rebuild();
    if (f.dataset.c) addExtra(f.dataset.c, nb.id, fval(f, 'scope') || 'ext', 'Added');
    closeDlg(); render(); toast('Bottle created');
  } else if (k === 'coll') {
    var cid = f.dataset.c, vals = {};
    TEXTF.forEach(function (k2) { vals[k2] = fval(f, k2); });
    if (!cid) {
      var nid = 'u-' + Date.now().toString(36);
      U.customColls.push(Object.assign({ id: nid, custom: true, group: 'Yours', items: [], goals: [], status: 'Watch', related: [] }, vals, { kind: vals.kind || 'Custom' }));
      cid = nid;
    } else {
      var c = CM.get(cid), e = null;
      if (c.custom) TEXTF.forEach(function (k2) { c[k2] = vals[k2]; });
      else {
        var c0 = CAT.colls.filter(function (x) { return x.id === cid; })[0]; e = ced(cid);
        TEXTF.forEach(function (k2) { if (vals[k2] !== (c0[k2] || '')) e[k2] = vals[k2]; else delete e[k2]; });
      }
      var cur = goalsOf(c), next = [], changed = false;
      cur.forEach(function (g, ix) {
        var del = f.elements['gd' + ix] && f.elements['gd' + ix].checked, lab = fval(f, 'gl' + ix);
        if (del) { changed = true; return; }
        if (lab && lab !== g.label) changed = true;
        next.push({ label: lab || g.label, ids: g.ids.slice() });
      });
      if (fval(f, 'gnew')) { next.push({ label: fval(f, 'gnew'), ids: [] }); changed = true; }
      if (changed) { if (c.custom) { c.goals = next; c.goalsEdited = true; } else ced(cid).goals = next; }
      if (!c.custom && U.cedits[cid] && !Object.keys(U.cedits[cid]).length) delete U.cedits[cid];
    }
    save(); rebuild(); closeDlg(); location.hash = '#/c/' + cid; render();
  } else if (k === 'item') {
    var ic = f.dataset.c, ib = f.dataset.b, cc2 = CM.get(ic), it2 = items(cc2).filter(function (x) { return x.bid === ib; })[0];
    var sc = fval(f, 'scope'), ro = fval(f, 'role');
    if (it2.user) { var x = (U.extra[ic] || []).filter(function (y) { return y.bid === ib; })[0]; if (x) { x.scope = sc; x.role = ro; } }
    else if (cc2.custom) { var ci = (cc2.items || []).filter(function (y) { return y.bid === ib; })[0]; if (ci) { ci.scope = sc; ci.role = ro; } }
    else { var e2 = ced(ic); (e2.iedits = e2.iedits || {})[ib] = { scope: sc, role: ro }; }
    var gs2 = goalsOf(cc2), chg = gs2.some(function (g, ix) { return (g.ids.indexOf(ib) >= 0) !== !!f.elements['g' + ix].checked; });
    if (chg) {
      var nx = gs2.map(function (g, ix) { return { label: g.label, ids: g.ids.filter(function (id) { return id !== ib; }).concat(f.elements['g' + ix].checked ? [ib] : []) }; });
      if (cc2.custom) { cc2.goals = nx; cc2.goalsEdited = true; } else ced(ic).goals = nx;
    }
    save(); rebuild(); closeDlg(); render(); toast('Saved');
  }
});
document.addEventListener('input', function (e) {
  var t = e.target;
  if (t.id === 'dq') { F.q = t.value; $('#dashlist').innerHTML = dashList(); }
  else if (t.id === 'cq') { CATQ.q = t.value; catRefresh(); }
  else if (t.id === 'aq') fillAdd(t.dataset.c, t.value);
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.id === 'cst') { var o = U.colls[t.dataset.c] || (U.colls[t.dataset.c] = {}); o.status = t.value; save(); toast('Status: ' + t.value); }
  else if (t.id === 'cprod') { CATQ.prod = t.value; catRefresh(); }
  else if (t.id === 'ccola') { CATQ.cola = t.checked; render(); }
  else if (t.id === 'ccat') { CATQ.cat = t.value; catRefresh(); }
  else if (t.id === 'wact') { WF.active = t.checked; render(); }
  else if (t.id === 'cnote') { var o2 = U.colls[t.dataset.c] || (U.colls[t.dataset.c] = {}); o2.note = t.value; save(); toast('Note saved'); }
  else if (t.id === 'imp' && t.files[0]) {
    var r = new FileReader();
    r.onload = function () {
      try { var o3 = JSON.parse(r.result); if (!o3 || o3.v !== 1) throw 0; if (confirm('Replace your current data with this backup?')) { U = Object.assign(blankU(), o3); save(); rebuild(); render(); toast('Imported'); } }
      catch (er) { toast('That file is not a valid backup.'); }
    };
    r.readAsText(t.files[0]);
  }
});

/* ---------- hooks for sync.js (optional; the app works without it) ---------- */
window.CollectionApp = {
  getU: function () { return U; },
  ready: function () { return CAT.bottles.length > 0 && !!BM; },
  colls: function () { return allColls(); },
  items: function (c) { return items(c); },
  goalsOf: function (c) { return goalsOf(c); },
  status: function (c) { return cstatus(c); },
  bottles: function () { return Array.from(BM.values()); },
  allBottles: function () { var l = Array.from(BM.values()); GUIDE.bot.forEach(function (g) { if (!BM.has(g.id)) l.push(g); }); if (COLA.list) COLA.list.forEach(function (c) { if (!BM.has(c.id)) l.push(c); }); return l; },
  bottle: function (id) { return BM.get(id) || guideBottle(id) || (COLA.byId && COLA.byId.get(id)) || null; },
  known: function () { var l = Array.from(BM.values()); GUIDE.bot.forEach(function (g) { if (!BM.has(g.id)) l.push(g); }); return l; },
  cola: function () { return COLA.list || []; },
  guide: function (id) { return GUIDE.byId.get(id) || null; },
  guideAll: function () { return GUIDE.list; },
  guideInfo: function () { return { av: GUIDE.av, rel: GUIDE.rel, n: GUIDE.list.length, built: GUIDE.built }; },
  state: function (id) { return ds(id); },
  mine: function (id) { return bs(id); },
  ownersOf: function (id) { return ownersOf(id); },
  detail: function (id) { return U.bottles[id] || {}; },
  addBottle: function (nb) { U.customBottles.push(nb); rebuild(); save(); return nb.id; },
  shelfOn: function () { return shelfOn(); },
  shelfOf: function (id) { return shelfOf(id); },
  setMine: function (id, s) { var o = U.bottles[id] || (U.bottles[id] = {}); o.s = s; },
  adopt: function (id) { return BM.has(id) || adopt(id); },
  hayOf: function (b) { return hayOf(b); },
  setNav: function (n) { setNav(n); },
  dialog: function (html) { openDlg(html); },
  closeDialog: function () { closeDlg(); },
  today: today,
  inColls: function (id) { var s = INC.get(id); return s ? Array.from(s).map(function (x) { return CM.get(x); }).filter(Boolean) : []; },
  view: function (name, fn) { VIEWS[name] = fn; },
  after: function (fn) { AFTER.push(fn); },
  settingsCard: function (fn, first) { if (first) SETCARDS.unshift(fn); else SETCARDS.push(fn); },
  render: function () { render(); },
  fromStorage: fromStorage,
  later: later,
  browse: function () { return browseHtml(); },
  catPaint: function () { WIN.a = -1; catPaint(true); },
  rowBadge: function (fn) { RX = fn; },
  save: function () { save(); },
  toast: function (m) { toast(m); },
  esc: esc, money: money, CATS: CATS,
  loadCola: loadCola,
  colaReady: colaReady,
  meta: bmeta,
  replace: function (o) {
    SHV++;
    U = stableIds(Object.assign(blankU(), o));
    try { LASTRAW = JSON.stringify(U); localStorage.setItem(KEY, LASTRAW); } catch (e) {}
    rebuild();
    var ae = document.activeElement;
    if (!$('#dlg').open && !(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) render(); else DIRTY = true;
  }
};

/* ---------- start ---------- */
var guideP = fetch('data/guide.json?v=20261218a').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });   /* optional: without it the Shop tab still searches */
Promise.all([fetch('data/bottles.json'), fetch('data/collections.json')]).then(function (rs) { return Promise.all(rs.map(function (r) { if (!r.ok) throw new Error(r.url); return r.json(); })); })
  .then(function (d) { CAT.bottles = d[0]; CAT.colls = d[1].collections; CAT.edition = d[1].edition; return guideP.then(function (g) { setGuide(g); rebuild(); render(); }); })
  .catch(function (er) { $('#app').innerHTML = '<p>Could not load the catalog data (' + esc(er.message) + '). If you opened index.html from a folder, serve it with a web server instead (see README).</p>'; });
})();
