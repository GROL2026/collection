/* Saved Claude reviews.
   Every review Claude writes is kept on the server (public.ai_analyses) and readable by the whole household:
   - bottle reviews (Bottles tab, before or after buying): listed on that bottle's card under "Claude's past reviews"
   - shelf reviews ("Review my shelf" on Shelf insights): the latest one is shown on Insights
   - all of them: #/shelf/reviews
   Label photo reads and barcode lookups stay private and are not listed. */
(function () {
'use strict';

/* ---------- pure part (exported for tests) ---------- */
var RARITY = { 4: 'Unicorn', 3: 'Allocated', 2: 'Limited', 1: 'Store shelf' };

/* the request body for a shelf review, from CollectionInsights.stats() */
function shelfBody(s, o) {
  o = o || {};
  var by = {}, order = [];
  (s.items || []).forEach(function (x) {
    var g = x.g || {}, b = x.b || {}, e = by[x.id];
    if (!e) {
      e = by[x.id] = { name: x.name, n: 0, open: 0, producer: g.p || b.producer || '', style: g.m || (b.cat === 'rye' ? 'rye' : ''),
        proof: Number(x.r.proof) || g.pf || b.proof || null, age: g.age || b.age || '', rarity: RARITY[g.av] || '',
        sc: g.sc != null ? g.sc : null, msrp: g.msrp || null, by: x.r.by || '' };
      order.push(x.id);
    }
    e.n++; if (x.r.st === 'open') e.open++;
  });
  var nameOf = o.nameOf || function (id) { return id; };
  return {
    mode: 'shelf', fresh: !!o.fresh, profile: o.profile || {},
    shelf: {
      bottles: order.map(function (k) { return by[k]; }),
      stoppers: s.acc || 0, finished: s.kills || 0,
      sets: (s.sets || []).slice(0, 12).map(function (c) { return { name: c.name, label: c.label, have: c.have, total: c.total, missing: (c.missing || []).slice(0, 6).map(nameOf) }; }),
      score: s.score, unicorns: (s.unicorns || []).length, avgProof: s.avgProof, household: o.household || []
    }
  };
}
/* the saved bottle reviews for one bottle (older rows carry only the name) */
function forBottle(rows, id, name) {
  return (rows || []).filter(function (r) { return r.kind === 'bottle' && (r.bottle_id ? r.bottle_id === id : !!name && r.bottle_name === name); });
}

if (typeof module === 'object' && module.exports) { module.exports = { shelfBody: shelfBody, forBottle: forBottle }; return; }

/* ---------- browser part ---------- */
var A = window.CollectionApp, esc = A.esc;
var R = { rows: null, st: 'idle', err: '', at: 0, shelf: { s: 'idle' }, q: '' };
var CALLS = { grab: ['Grab it', 'c-grab'], consider: ['Worth a look', 'c-consider'], pass: ['Pass', 'c-pass'] };
var HUNT = { easy: 'Easy to find', hunt: 'Takes some hunting', unicorn: 'Unicorn' };
var ERR = {
  signin: 'Sign in (top right) to see and save Claude\'s reviews.',
  household: 'Join or create a household (sign-in panel) to use Claude\'s reviews.',
  friend: 'Claude\'s reviews are for household members.',
  not_configured: 'Claude isn\'t switched on yet: the site needs its Anthropic API key.',
  bad_key: 'The site\'s Anthropic API key was rejected.',
  limit: 'Daily limit for Claude reviews reached. It resets over the next 24 hours.',
  busy: 'Claude is busy right now. Try again in a minute.',
  offline: 'No connection.',
  shelf: 'Add bottles to the shelf first.',
  failed: 'Claude couldn\'t finish this one. Try again.'
};

function sync() { return window.CollectionSync; }
function load(force) {
  var S = sync();
  if (!S || !S.signedIn()) { R.st = 'out'; return; }
  if (R.st === 'loading') return;
  if (!force && R.st === 'ok' && Date.now() - R.at < 120000) return;
  R.st = 'loading';
  S.reviews().then(function (r) {
    if (r.rows) { R.rows = r.rows; R.st = 'ok'; R.at = Date.now(); } else { R.st = 'err'; R.err = r.error || 'failed'; }
    paint();
  });
}
function changed() { R.at = 0; R.st = R.st === 'loading' ? 'loading' : 'idle'; load(true); }

function day(t) { var d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); }
function list(a, cls) { return a && a.length ? '<ul class="' + (cls || 'rvl') + '">' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
function sources(src) {
  var s = (src || []).filter(function (x) { return x && /^https?:\/\//.test(x.url || ''); });
  return s.length ? '<div class="small muted rvsrc">Sources: ' + s.map(function (x) { return '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.title || x.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) + '</a>'; }).join(' \u00b7 ') + '</div>' : '';
}
function who(r) { return [day(r.created_at), r.by_name].filter(Boolean).join(' \u00b7 '); }

/* one bottle review, folded; the newest one opens */
function bottleReview(r, open, withName) {
  var d = r.result || {}, c = CALLS[d.call] || CALLS.consider, cx = r.context || {}, co = d.collectability || {}, fy = d.for_you || {}, pr = d.price || {};
  var asked = [cx.price ? 'at $' + Math.round(cx.price) : '', cx.have ? 'already on the shelf' : '', cx.label ? 'from a label photo' : ''].filter(Boolean).join(', ');
  var h = '<details class="rv"' + (open ? ' open' : '') + '><summary><span class="rvcall ' + c[1] + '">' + c[0] + '</span><span class="rvh">' +
    (withName ? '<b>' + esc(r.bottle_name) + '</b> ' : '') + esc(d.headline || '') + '</span><span class="rvm">' + esc(who(r)) + (asked ? ' \u00b7 ' + esc(asked) : '') + '</span></summary><div class="rvb">';
  if (withName && r.bottle_id) h += '<p class="small"><a href="#/bottles/' + esc(encodeURIComponent(r.bottle_id)) + '">Open the bottle card \u2192</a></p>';
  if (d.why) h += '<p>' + esc(d.why) + '</p>';
  if (fy.summary) h += '<h4>For you' + (fy.score ? ' \u00b7 ' + fy.score + '/100' : '') + '</h4><p>' + esc(fy.summary) + '</p>' +
    (fy.pros && fy.pros.length ? '<div class="rvpc"><span class="ok">+</span> ' + fy.pros.map(esc).join('; ') + '</div>' : '') +
    (fy.cons && fy.cons.length ? '<div class="rvpc"><span class="no">\u2212</span> ' + fy.cons.map(esc).join('; ') + '</div>' : '');
  if (co.summary) h += '<h4>Collectability' + (co.score ? ' \u00b7 ' + co.score + (co.label ? ' ' + esc(co.label) : '') : '') + '</h4><p>' + esc(co.summary) + '</p>' +
    (co.factors && co.factors.length ? '<div class="lchips">' + co.factors.map(function (f) { return '<span class="tag">' + esc(f) + '</span>'; }).join('') + '</div>' : '') +
    (co.keep_or_open ? '<p class="small"><b>Keep or open:</b> ' + esc(co.keep_or_open) + '</p>' : '') +
    (co.look_for ? '<p class="small"><b>Look for:</b> ' + esc(co.look_for) + '</p>' : '');
  var pl = [pr.typical_retail ? 'Retail ' + pr.typical_retail : '', pr.secondary ? 'secondary ' + pr.secondary : ''].filter(Boolean).join(', ');
  if (pl || pr.shelf_verdict) h += '<h4>Price</h4><p class="small">' + esc(pl) + (pl && pr.shelf_verdict ? '. ' : '') + esc(pr.shelf_verdict || '') + '</p>';
  if (d.recent) h += '<p class="small"><b>Recent:</b> ' + esc(d.recent) + '</p>';
  h += sources(r.sources) + '</div></details>';
  return h;
}

/* the full shelf review */
function shelfReview(r, latest) {
  var d = r.result || {}, cx = r.context || {}, s = window.CollectionInsights ? window.CollectionInsights.stats() : null;
  var h = '<section class="card shrev"><div class="row spread"><span class="kick">Claude\'s shelf review</span>' + (d.grade ? '<span class="grade">' + esc(d.grade) + '</span>' : '') + '</div>' +
    '<h2>' + esc(d.title || 'Your shelf') + '</h2><p class="lede">' + esc(d.summary || '') + '</p>' + (d.grade_note ? '<p class="small muted">' + esc(d.grade_note) + '</p>' : '');
  if ((d.highlights || []).length || (d.weak_spots || []).length)
    h += '<div class="igrid"><div><h4>What\'s strong</h4>' + list(d.highlights, 'rvl plus') + '</div><div><h4>Where it\'s thin</h4>' + list(d.weak_spots, 'rvl minus') + '</div></div>';
  if ((d.next_bottles || []).length) h += '<h4>Bottles to look for next</h4><div class="rvnext">' + d.next_bottles.map(function (n) {
    return '<button type="button" class="rvn" data-rvq="' + esc(n.name) + '"><b>' + esc(n.name) + '</b><span>' + esc(n.why) + '</span><small>' +
      esc([n.typical_price, HUNT[n.hunt]].filter(Boolean).join(' \u00b7 ')) + '</small></button>';
  }).join('') + '</div>';
  if ((d.open_now || []).length || (d.keep_sealed || []).length)
    h += '<div class="igrid"><div><h4>Open and enjoy</h4>' + (list(d.open_now) || '<p class="muted small">Nothing in particular.</p>') + '</div><div><h4>Keep sealed</h4>' + (list(d.keep_sealed) || '<p class="muted small">Nothing in particular.</p>') + '</div></div>';
  if (d.household) h += '<h4>For the household</h4><p>' + esc(d.household) + '</p>';
  if (d.value_note) h += '<h4>Value</h4><p>' + esc(d.value_note) + '</p>';
  if (d.fun_fact) h += '<div class="rvfun">' + esc(d.fun_fact) + '</div>';
  h += sources(r.sources);
  var moved = s && cx.bottles && s.n !== cx.bottles ? ' Your shelf has changed since (' + cx.bottles + ' \u2192 ' + s.n + ' bottles).' : '';
  h += '<div class="rvfoot small muted">' + esc(who(r)) + (cx.bottles ? ' \u00b7 ' + cx.bottles + ' bottles' : '') + esc(moved) +
    (latest ? ' <button type="button" class="linkbtn" data-rv="shelf" data-fresh="1">Review again</button>' : '') + '</div></section>';
  return h;
}

function shelfCard() {
  var S = sync(), sh = R.shelf, rows = (R.rows || []).filter(function (r) { return r.kind === 'shelf'; });
  if (sh.s === 'loading') return '<section class="card shrev"><span class="kick">Claude\'s shelf review</span><div class="aiload"><span class="dots"><i></i><i></i><i></i></span> Claude is reading every bottle on your shelf\u2026 this takes about a minute.</div></section>';
  var err = sh.s === 'err' ? '<p class="small muted">' + esc(ERR[sh.e] || ERR.failed) + '</p>' : '';
  if (rows.length) return (err ? '<section class="card">' + err + '</section>' : '') + shelfReview(rows[0], true) +
    (rows.length > 1 ? '<p class="small"><a href="#/shelf/reviews">Earlier shelf reviews (' + (rows.length - 1) + ') \u2192</a></p>' : '');
  if (!S || !S.signedIn()) return '<section class="card shrev cta"><span class="kick">Claude\'s shelf review</span><p>Sign in to have Claude review your whole shelf.</p></section>';
  if (R.st === 'loading' || R.st === 'idle') return '';
  return '<section class="card shrev cta"><span class="kick">Claude\'s shelf review</span><h2>What would an expert say about your shelf?</h2>' +
    '<p>Claude reads every bottle and writes a review: a grade, what\'s strong, where it\'s thin, bottles to look for next, and what to open or keep sealed.</p>' +
    '<button type="button" class="primary" data-rv="shelf">Review my shelf</button>' + err +
    '<p class="small muted">Uses 1 of your daily Claude reviews. Saved so the household can read it again any time.</p></section>';
}

function bottleCard(id) {
  var b = A.bottle(id), rows = forBottle(R.rows, id, b && b.name);
  if (!rows.length) return '';
  return '<section class="card"><h3>Claude\'s past reviews <span class="muted small">(' + rows.length + ')</span></h3>' +
    rows.map(function (r, i) { return bottleReview(r, i === 0, false); }).join('') + '</section>';
}

function view() {
  A.setNav('shelf'); load();
  return '<div class="crumb"><a href="#/shelf">\u2190 Shelf</a></div><h1>Claude\'s reviews</h1>' +
    '<p class="muted">Every review Claude has written for your household, newest first: whole-shelf reviews and bottle reviews, before or after buying.</p><div id="revlist"></div>';
}
function listHtml() {
  var S = sync();
  if (!S || !S.signedIn()) return '<div class="empty">Sign in (top right) to see your saved reviews.</div>';
  if (!R.rows) return R.st === 'err' ? '<div class="empty">' + esc(ERR[R.err] || 'Couldn\'t load the reviews. Try again.') + '</div>' : '<p class="muted">Loading\u2026</p>';
  var sh = R.rows.filter(function (r) { return r.kind === 'shelf'; }), bt = R.rows.filter(function (r) { return r.kind === 'bottle'; });
  var h = '<h2 class="rvsec">Shelf reviews</h2>' + (sh.length ? sh.map(function (r, i) {
    var d = r.result || {};
    return '<details class="rv"' + (i === 0 ? ' open' : '') + '><summary><span class="rvcall grade">' + esc(d.grade || '\u2014') + '</span><span class="rvh"><b>' + esc(d.title || 'Shelf review') + '</b></span><span class="rvm">' + esc(who(r)) + '</span></summary>' + shelfReview(r, i === 0) + '</details>';
  }).join('') : '<p class="muted">None yet. <a href="#/shelf/insights">Shelf insights</a> has the "Review my shelf" button.</p>');
  var q = R.q.trim().toLowerCase(), shown = q ? bt.filter(function (r) { return (r.bottle_name || '').toLowerCase().indexOf(q) >= 0; }) : bt;
  h += '<h2 class="rvsec">Bottle reviews <span class="muted small">(' + bt.length + ')</span></h2>';
  if (bt.length > 6) h += '<input id="rvq" type="search" placeholder="Find a bottle" value="' + esc(R.q) + '">';
  h += '<div id="rvbt">' + (shown.length ? shown.map(function (r) { return bottleReview(r, false, true); }).join('') : '<p class="muted">' + (bt.length ? 'No match.' : 'None yet. Open any bottle and tap "Ask Claude about this bottle".') + '</p>') + '</div>';
  return h;
}

function paint() {
  var el = document.getElementById('srevs'); if (el) el.innerHTML = bottleCard(el.getAttribute('data-bid'));
  el = document.getElementById('ishrev'); if (el) el.innerHTML = shelfCard();
  el = document.getElementById('revlist'); if (el && !(document.activeElement && document.activeElement.id === 'rvq')) el.innerHTML = listHtml();
}

function runShelf(fresh) {
  var S = sync(), I = window.CollectionInsights, Sh = window.CollectionShop;
  if (!S || !S.signedIn()) { R.shelf = { s: 'err', e: 'signin' }; paint(); return; }
  if (!navigator.onLine) { R.shelf = { s: 'err', e: 'offline' }; paint(); return; }
  var s = I.stats(); if (!s.n) { R.shelf = { s: 'err', e: 'shelf' }; paint(); return; }
  var household = [S.myName()].concat(S.peers().map(function (p) { return p.name; })).filter(Boolean);
  R.shelf = { s: 'loading' }; paint();
  S.analyze(shelfBody(s, { fresh: fresh, profile: Sh && Sh.profile ? Sh.profile() : {}, household: household, nameOf: function (id) { return (A.bottle(id) || {}).name || id; } })).then(function (r) {
    if (r.status === 200 && r.data && r.data.result) { R.shelf = { s: 'idle' }; changed(); }
    else R.shelf = { s: 'err', e: (r.data && r.data.error) || 'failed' };
    paint();
  });
}

document.addEventListener('click', function (e) {
  var t = e.target.closest && e.target.closest('[data-rv],[data-rvq]'); if (!t) return;
  if (t.hasAttribute('data-rvq')) { e.preventDefault(); if (window.CollectionShop && window.CollectionShop.search) window.CollectionShop.search(t.getAttribute('data-rvq')); return; }
  if (t.getAttribute('data-rv') === 'shelf') { e.preventDefault(); runShelf(t.getAttribute('data-fresh') === '1'); }
});
document.addEventListener('input', function (e) {
  if (e.target && e.target.id === 'rvq') { R.q = e.target.value; var el = document.getElementById('rvbt'); if (!el) return;
    var tmp = document.createElement('div'); tmp.innerHTML = listHtml(); var nb = tmp.querySelector('#rvbt'); if (nb) el.innerHTML = nb.innerHTML; }
});
A.after(function () { if (document.getElementById('srevs') || document.getElementById('ishrev') || document.getElementById('revlist')) { load(); paint(); } });
window.addEventListener('collection:synced', function () { if (R.st === 'out' || R.st === 'idle') { R.st = 'idle'; load(); } });

window.CollectionReviews = { view: view, changed: changed, paint: function () { load(); paint(); }, rows: function () { return R.rows; } };
})();
