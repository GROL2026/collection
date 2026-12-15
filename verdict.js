(function () {
'use strict';
/* "Should I buy this?" view. Reads the same localStorage data as app.js and the catalog JSON. Route: #/buy */
var KEY = 'collection.fairclouds.v1';
var Q = '', P = '', PF = '';
var PKEY = 'collection.fairclouds.proofpref'; /* this person's preferred proof range, kept on this device only */
function getPref() { try { var o = JSON.parse(localStorage.getItem(PKEY) || '{}'); return { lo: Number(o.lo) || 0, hi: Number(o.hi) || 0 }; } catch (e) { return { lo: 0, hi: 0 }; } }
function setPref(lo, hi) { try { localStorage.setItem(PKEY, JSON.stringify({ lo: lo, hi: hi })); } catch (e) { /* storage blocked: the note just stays off */ } }
/* A note only: it never touches the Buy / Maybe / Pass verdict. Returns '' when there is nothing to say. */
function proofNote(b) {
  var pf = Number(b.proof) || Number(PF) || 0, pr = getPref(), lo = pr.lo, hi = pr.hi || pr.lo;
  if (!pf || !lo) return '';
  if (hi < lo) { var t = lo; lo = hi; hi = t; }
  var rng = lo === hi ? String(lo) : lo + '\u2013' + hi, src = Number(b.proof) ? '' : ' (the proof you typed)';
  if (pf > hi) return pf + ' proof' + src + ' is above your preferred ' + rng + '.';
  if (pf < lo) return pf + ' proof' + src + ' is below your preferred ' + rng + '.';
  return pf + ' proof' + src + ' is within your preferred ' + rng + '.';
}
var $ = function (s) { return document.querySelector(s); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n) { return n ? '$' + Number(n).toLocaleString() : ''; }
var A = window.CollectionApp;
function loadU() { return A.getU(); }
function peers() { var S = window.CollectionSync; return S && S.peers ? S.peers() : []; }
function peersWith(id, state) { return peers().filter(function (p) { return p.bottles[id] && p.bottles[id].s === state; }).map(function (p) { return p.name; }); }
function hown(U, id) { return st(U, id) === 'own' || peersWith(id, 'own').length > 0; }
function st(U, id) { return (U.bottles[id] && U.bottles[id].s) || ''; }
function evaluate(b, U) {
  var colls = A.colls(), rows = [];
  colls.forEach(function (c) {
    var it = A.items(c).filter(function (i) { return i.bid === b.id; })[0];
    if (!it) return;
    var status = A.status(c);
    var gs = A.goalsOf(c), g = gs[0]; /* primary goal only, as app.js: later goals are extensions */
    var inPrimary = !!g && g.ids.indexOf(b.id) >= 0;
    var own = 0, tot = 0;
    if (g) { tot = g.ids.length; g.ids.forEach(function (id) { if (hown(U, id)) own++; }); }
    rows.push({ c: c, status: status, inGoal: inPrimary, goal: g, own: own, tot: tot, role: it.role });
  });
  var s = st(U, b.id), v, why;
  var buy = rows.filter(function (r) { return r.status === 'Active' && r.inGoal; });
  var maybe = rows.filter(function (r) { return (r.status === 'Active' && !r.inGoal) || ((r.status === 'Watch' || r.status === 'Paused') && r.inGoal); });
  var owners = peersWith(b.id, 'own');
  if (s === 'own') { v = 'pass'; why = 'You already own this bottle.'; }
  else if (owners.length) { v = 'pass'; why = owners.join(' and ') + ' already own' + (owners.length > 1 ? '' : 's') + ' this bottle.'; }
  else if (buy.length) { v = 'buy'; why = 'It fills a missing slot in ' + buy.length + ' active collection' + (buy.length > 1 ? 's' : '') + '.'; }
  else if (maybe.length) { v = 'maybe'; why = 'It only helps an optional/extension part of an active collection, or a collection that is not Active.'; }
  else if (!rows.length) { v = 'pass'; why = b.src === 'cola' ? 'It is not in any of your collections. (Found in the TTB label registry: it exists, but it is not part of a collection goal.)' : 'It is not in any of your collections.'; }
  else { v = 'pass'; why = 'Its collections are Complete or Archived.'; }
  return { v: v, why: why, rows: rows, s: s };
}
function search(U) {
  var words = Q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return (A.allBottles ? A.allBottles() : A.bottles()).filter(function (b) {
    var hay = b.h || (b.name + ' ' + b.brand + ' ' + b.producer + ' ' + (b.year || '')).toLowerCase();
    return words.every(function (w) { return hay.indexOf(w) >= 0; });
  }).slice(0, 8);
}
function card(b, U) {
  var r = evaluate(b, U), d = U.bottles[b.id] || {};
  var label = { buy: 'BUY', maybe: 'MAYBE', pass: 'PASS' }[r.v];
  var meta = b.src === 'cola' && A.meta ? A.meta(b) : [b.proof ? b.proof + ' proof' : '', b.age || '', b.year || '', b.producer].filter(Boolean).join(' · ');
  var h = '<div class="card vcard v-' + r.v + '"><div class="row spread"><div><div class="nm">' + esc(b.name) + '</div><div class="meta">' + esc(meta) + '</div></div><span class="vbadge">' + label + '</span></div>' +
    '<p>' + esc(r.why) + '</p>';
  peers().forEach(function (p) { var ps = p.bottles[b.id] && p.bottles[b.id].s; if (ps) h += '<p class="small muted">' + esc(p.name) + (ps === 'own' ? ' owns it.' : ' has it on their wishlist.') + '</p>'; });
  var pn = proofNote(b);
  if (pn) h += '<p class="small"><b>Proof note:</b> ' + esc(pn) + ' <span class="muted">This is only a note; it does not change the verdict.</span></p>';
  var pr = Number(P);
  if (pr > 0) {
    var mx = Number(d.max) || 0;
    h += '<p class="small"><b>Price check:</b> ' + (mx ? (pr <= mx ? 'You would pay ' + money(pr) + ', within your max all-in of ' + money(mx) + '.' : money(pr) + ' is ' + money(pr - mx) + ' over your max all-in of ' + money(mx) + '.') : money(pr) + '. You have not set a max price for this bottle (set one in Details on the Wishlist).') + ' The verdict above is about fit, not price.</p>';
  }
  if (r.s === 'want') h += '<p class="small muted">On your wishlist' + (d.max ? ' · max all-in ' + money(d.max) : '') + '.</p>';
  r.rows.sort(function (a, b2) { return (a.status === 'Active' ? 0 : 1) - (b2.status === 'Active' ? 0 : 1); });
  r.rows.forEach(function (x) {
    h += '<div class="small" style="margin:.35rem 0"><a href="#/c/' + esc(x.c.id) + '">' + esc(x.c.name) + '</a> <span class="pill ' + x.status + '">' + x.status + '</span> ' +
      (x.inGoal ? esc(x.goal.label) + ': ' + x.own + ' of ' + x.tot + ' owned' : '<span class="muted">extension / optional</span>') + '</div>';
  });
  return h + '</div>';
}
function results() {
  var U = loadU(), list = search(U), wait = '';
  if (!Q.trim()) return '<p class="muted">Type a bottle name to check it against your collections.</p>';
  if (A.colaReady && !A.colaReady()) { A.loadCola(function () { var r = $('#vres'); if (r) r.innerHTML = results(); }); wait = '<p class="muted small">Loading the label registry...</p>'; }
  if (!list.length) return wait + '<div class="empty">No match. Add it from the <a href="#/catalog">Catalog</a> first.</div>';
  return list.map(function (b) { return card(b, U); }).join('') + wait;
}
function view() {
  return '<div data-verdict><h1>Should I buy this?</h1><p class="muted">Checks a bottle against your Active collections and what you already own.</p>' +
    '<input id="vq" placeholder="Search bottle name, brand, producer" value="' + esc(Q) + '" autocomplete="off">' +
    '<label style="margin-top:.6rem">Shelf price, all-in (optional)</label><input id="vp" type="number" min="0" step="1" placeholder="e.g. 85" value="' + esc(P) + '" style="max-width:160px">' +
    '<label style="margin-top:.6rem">Proof (optional; used when the bottle has none on file)</label><input id="vpf" type="number" min="0" step="0.1" placeholder="e.g. 107" value="' + esc(PF) + '" style="max-width:160px">' +
    '<label style="margin-top:.6rem">My preferred proof (kept on this device, each person sets their own)</label><div class="row" style="gap:.5rem;align-items:center"><input id="vlo" type="number" min="0" step="0.1" placeholder="from" value="' + esc(getPref().lo || '') + '" style="max-width:100px"> to <input id="vhi" type="number" min="0" step="0.1" placeholder="to" value="' + esc(getPref().hi || '') + '" style="max-width:100px"></div><div id="vres" style="margin-top:.8rem">' + results() + '</div></div>';
}
function show() {
  if (location.hash !== '#/buy' || !A.ready()) return;
  var app = $('#app');
  if (app.querySelector('[data-verdict]')) return;
  app.innerHTML = view();
  Array.prototype.forEach.call(document.querySelectorAll('#nav a'), function (a) { a.classList.toggle('on', a.dataset.nav === 'buy'); });
  var i = $('#vq'); if (i) i.focus();
}
var css = document.createElement('style');
css.textContent = '.vbadge{font-weight:700;padding:.3rem .7rem;border-radius:6px;border:1px solid currentColor}.v-buy .vbadge{color:#4caf7a}.v-maybe .vbadge{color:#d9942b}.v-pass .vbadge{color:#c0675b}';
document.head.appendChild(css);
var nav = $('#nav');
if (nav) { var a = document.createElement('a'); a.href = '#/buy'; a.dataset.nav = 'buy'; a.textContent = 'Should I buy?'; nav.insertBefore(a, nav.children[1]); }
document.addEventListener('input', function (e) { if (e.target.id === 'vq') { Q = e.target.value; $('#vres').innerHTML = results(); } else if (e.target.id === 'vp') { P = e.target.value; $('#vres').innerHTML = results(); } else if (e.target.id === 'vpf') { PF = e.target.value; $('#vres').innerHTML = results(); } else if (e.target.id === 'vlo' || e.target.id === 'vhi') { setPref($('#vlo').value, $('#vhi').value); $('#vres').innerHTML = results(); } });
window.addEventListener('hashchange', show);
window.addEventListener('collection:synced', function () { var r = $('#vres'); if (r) r.innerHTML = results(); });
new MutationObserver(show).observe($('#app'), { childList: true });
show();
})();
