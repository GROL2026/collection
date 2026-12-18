/* Shelf insights (#/shelf/insights): different ways to look at the whole shelf. Everything is worked out in the browser
   from the shelf records plus the built-in guide (data/guide.json: rarity av, collectability sc, style m, flavors fl,
   proof pf, age, typical retail msrp) and the Handbook collections (set completion). No AI call, no cost. */
(function () {
'use strict';

/* ---------- pure part (also exported for tests) ---------- */
var TIERS = [
  { av: 4, key: 'unicorn', label: 'Unicorn', note: 'very hard to find' },
  { av: 3, key: 'alloc', label: 'Allocated', note: 'lottery and back-room bottles' },
  { av: 2, key: 'limited', label: 'Limited', note: 'shows up now and then' },
  { av: 1, key: 'shelf', label: 'Store shelf', note: 'easy to find' },
  { av: 0, key: 'unrated', label: 'Not rated', note: 'not in the built-in guide' }
];
var STYLE = { traditional: 'Traditional', 'high-rye': 'High-rye', wheated: 'Wheated', rye: 'Rye whiskey', blend: 'Blend', wheat: 'Wheat whiskey',
  'four-grain': 'Four-grain', corn: 'Corn whiskey', malt: 'Malt whiskey' };
var PROOF = [['Up to 95', 0, 95.5], ['96 to 105', 95.5, 105.5], ['106 to 115', 105.5, 115.5], ['116 to 125', 115.5, 125.5], ['Over 125', 125.5, 999]];
var AGES = [['No age stated', -1, 0], ['Up to 9 years', 0, 10], ['10 to 14 years', 10, 15], ['15 to 20 years', 15, 21], ['21 years and up', 21, 999]];
var CORE_STYLES = ['wheated', 'high-rye', 'traditional', 'rye'];
var PARENT = { 'Brown-Forman': 1 };   /* parent companies: their distilleries are listed on their own */

function num(v) { return v !== '' && v != null && isFinite(Number(v)) ? Number(v) : null; }
function ageYears(s) { var m = /(\d+)/.exec(s || ''); return m ? Number(m[1]) : null; }
function flavorName(f) { return String(f).replace(/-/g, ' '); }
function byCount(a, b) { return b.items.length - a.items.length || a.name.localeCompare(b.name); }
function group(list, keyFn) {
  var m = {}, out = [];
  list.forEach(function (x) { var k = keyFn(x); if (k == null || k === '') return; (m[k] || (m[k] = { name: k, items: [] })).items.push(x); });
  Object.keys(m).forEach(function (k) { out.push(m[k]); });
  return out.sort(byCount);
}

/* recs: shelf records (gone ones too). look(id) -> { b: bottle or null, g: guide entry or null }.
   sets: [{ name, label, ids }] (first goal of each collection). guideAll: every guide entry (for the gaps). */
function compute(recs, look, sets, guideAll) {
  var on = [], acc = [], kills = 0, s = {};
  recs.forEach(function (r) {
    if (r.st === 'gone') { if (!r.gone || r.gone.why === 'Finished' || !r.gone.why) kills++; return; }
    var L = look(r.e) || {}, b = L.b || {}, g = L.g || null;
    var x = { r: r, id: r.e, name: (b.name || r.name || r.e), b: b, g: g };
    if (b.cat === 'accessory') acc.push(x); else on.push(x);
  });
  s.n = on.length; s.acc = acc.length; s.kills = kills;
  s.open = on.filter(function (x) { return x.r.st === 'open'; }).length; s.sealed = s.n - s.open;
  s.exprs = Object.keys(on.reduce(function (o, x) { o[x.id] = 1; return o; }, {})).length;

  /* rarity */
  s.tiers = TIERS.map(function (t) { return { key: t.key, label: t.label, note: t.note, items: on.filter(function (x) { return (x.g ? x.g.av || 0 : 0) === t.av; }) }; })
    .filter(function (t) { return t.items.length; });
  s.unicorns = on.filter(function (x) { return x.g && x.g.av === 4; });
  var rated = on.filter(function (x) { return x.g && x.g.sc != null; });
  s.rated = rated.length;
  s.score = rated.length ? Math.round(rated.reduce(function (t, x) { return t + x.g.sc; }, 0) / rated.length) : null;
  var seenT = {};
  s.trophies = rated.slice().sort(function (a, b) { return b.g.sc - a.g.sc || a.name.localeCompare(b.name); })
    .filter(function (x) { if (seenT[x.id]) return false; seenT[x.id] = 1; return true; }).slice(0, 5);

  /* who made it, what style */
  s.makers = group(on, function (x) { return (x.g && x.g.p) || x.b.producer || 'Unknown'; });
  s.styles = group(on, function (x) { var m = x.g && x.g.m; return m ? (STYLE[m] || m) : (x.b.cat === 'rye' ? 'Rye whiskey' : 'Not rated'); });

  /* proof and age */
  function proofOf(x) { return num(x.r.proof) || (x.g && num(x.g.pf)) || num(x.b.proof); }
  s.proof = PROOF.map(function (p) { return { name: p[0], items: on.filter(function (x) { var v = proofOf(x); return v != null && v >= p[1] && v < p[2]; }) }; });
  var vary = on.filter(function (x) { return proofOf(x) == null; });
  if (vary.length) s.proof.push({ name: 'Varies', items: vary });
  var withP = on.filter(function (x) { return proofOf(x) != null; }).sort(function (a, b) { return proofOf(b) - proofOf(a); });
  s.hiProof = withP[0] ? { x: withP[0], v: proofOf(withP[0]) } : null;
  s.loProof = withP.length > 1 ? { x: withP[withP.length - 1], v: proofOf(withP[withP.length - 1]) } : null;
  s.avgProof = withP.length ? Math.round(withP.reduce(function (t, x) { return t + proofOf(x); }, 0) / withP.length) : null;
  function ageOf(x) { return ageYears((x.g && x.g.age) || x.b.age); }
  s.ages = AGES.map(function (a) { return { name: a[0], items: on.filter(function (x) { var y = ageOf(x); return a[1] < 0 ? y == null : y != null && y >= a[1] && y < a[2]; }) }; });
  var aged = on.filter(function (x) { return ageOf(x) != null; }).sort(function (a, b) { return ageOf(b) - ageOf(a); });
  s.oldest = aged[0] ? { x: aged[0], v: ageOf(aged[0]) } : null;

  /* flavors: each bottle votes for its guide flavors */
  var fl = {};
  on.forEach(function (x) { ((x.g && x.g.fl) || []).forEach(function (f) { fl[f] = (fl[f] || 0) + 1; }); });
  s.flavors = Object.keys(fl).map(function (f) { return { name: flavorName(f), n: fl[f] }; }).sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name); });

  /* money: a value the household typed wins; otherwise the guide's typical retail */
  var retail = 0, priced = 0, paid = 0, paidN = 0, dear = null;
  on.forEach(function (x) {
    var v = num(x.r.val) != null ? num(x.r.val) : (x.g ? num(x.g.msrp) : null);
    if (v != null) { retail += v; priced++; if (!dear || v > dear.v) dear = { x: x, v: v }; }
    if (num(x.r.cost) != null) { paid += num(x.r.cost); paidN++; }
  });
  s.retail = retail; s.priced = priced; s.paid = paid; s.paidN = paidN; s.dear = dear;

  /* doubles (the bunker) */
  s.doubles = group(on, function (x) { return x.id; }).filter(function (d) { return d.items.length > 1; })
    .map(function (d) { return { id: d.name, name: d.items[0].name, n: d.items.length }; });

  /* sets */
  var have = {}; on.concat(acc).forEach(function (x) { have[x.id] = 1; });
  s.sets = (sets || []).map(function (c) {
    var ids = (c.ids || []).filter(function (v, i, a) { return a.indexOf(v) === i; });
    var got = ids.filter(function (id) { return have[id]; });
    return { name: c.name, label: c.label, have: got.length, total: ids.length, missing: ids.filter(function (id) { return !have[id]; }) };
  }).filter(function (c) { return c.have && c.total; })
    .sort(function (a, b) { return b.have / b.total - a.have / a.total || b.total - a.total || a.name.localeCompare(b.name); });
  s.complete = s.sets.filter(function (c) { return c.have === c.total; });
  /* one bottle away */
  s.close = s.sets.filter(function (c) { return c.have < c.total && c.total - c.have <= 2 && c.have / c.total >= 0.5; });

  /* gaps: core styles and big distilleries not on the shelf */
  var stylesHave = {}, makersHave = {};
  on.forEach(function (x) { if (x.g && x.g.m) stylesHave[x.g.m] = 1; if (x.b.cat === 'rye') stylesHave.rye = 1; makersHave[(x.g && x.g.p) || x.b.producer] = 1; });
  s.gapStyles = CORE_STYLES.filter(function (m) { return !stylesHave[m]; }).map(function (m) { return STYLE[m]; });
  var bigMakers = group(guideAll || [], function (g) { return PARENT[g.p] ? null : g.p; }).slice(0, 10).map(function (m) { return m.name; });
  s.gapMakers = bigMakers.filter(function (m) { return !makersHave[m]; }).slice(0, 6);

  /* who put bottles on the shelf */
  s.by = group(on, function (x) { return x.r.by || ''; }).map(function (d) { return { name: d.name, n: d.items.length }; });

  s.items = on;
  s.persona = persona(s);
  return s;
}

/* a one-line character for the shelf, from the numbers alone */
function share(list, n) { return n ? list.items.length / n : 0; }
function persona(s) {
  if (!s.n) return { title: 'An empty shelf', line: 'Add a few bottles and this page fills in.' };
  var top = s.makers[0], style = s.styles[0], hi = s.proof.slice(3, 5).reduce(function (t, p) { return t + p.items.length; }, 0);
  var title;
  if (s.unicorns.length >= 3 || (s.score != null && s.score >= 65 && s.n >= 5)) title = 'The trophy room';
  else if (top && top.name !== 'Unknown' && share(top, s.n) >= 0.5 && s.n >= 5) title = top.name + ' loyalist';
  else if (style && style.name === 'Wheated' && share(style, s.n) >= 0.4) title = 'The wheat field';
  else if (s.n >= 5 && hi / s.n >= 0.4) title = 'The barrel-proof bar';
  else if (s.complete.length) title = 'The completist';
  else title = 'The well-rounded shelf';
  var bits = [];
  if (style && style.name !== 'Not rated') bits.push(share(style, s.n) >= 0.4 ? 'leans ' + style.name.toLowerCase() : 'spreads across styles');
  if (s.flavors.length >= 2) bits.push('tastes of ' + s.flavors[0].name + ' and ' + s.flavors[1].name);
  var line = bits.length ? 'Your shelf ' + bits.join(' and ') + '.' : '';
  if (s.unicorns.length) line += ' ' + s.unicorns.length + ' unicorn' + (s.unicorns.length > 1 ? 's' : '') + ' in the mix.';
  if (s.complete.length) line += ' ' + s.complete.length + ' set' + (s.complete.length > 1 ? 's' : '') + ' complete.';
  return { title: title, line: line.trim() };
}

if (typeof module === 'object' && module.exports) { module.exports = { compute: compute, persona: persona, TIERS: TIERS }; return; }

/* ---------- browser part ---------- */
var A = window.CollectionApp, esc = A.esc, money = A.money;
function records() { var sh = A.getU().shelf || {}; return Object.keys(sh).filter(function (k) { return k.charAt(0) !== '_' && sh[k] && sh[k].e; }).map(function (k) { return sh[k]; }); }
function look(id) { return { b: A.bottle(id), g: A.guide(id) }; }
function sets() {
  return A.colls().map(function (c) { var g = A.goalsOf(c)[0]; return g ? { name: c.name, label: g.label, ids: g.ids } : null; }).filter(Boolean);
}
function stats() { return compute(records(), look, sets(), A.guideAll()); }
function link(x) { return '<a href="#/shelf/e/' + esc(encodeURIComponent(x.id)) + '">' + esc(x.name) + '</a>'; }
function names(items) {
  var seen = {}, out = [];
  items.forEach(function (x) { if (seen[x.id]) { seen[x.id].n++; return; } seen[x.id] = { x: x, n: 1 }; out.push(seen[x.id]); });
  return out.map(function (o) { return link(o.x) + (o.n > 1 ? ' <span class="muted">\u00d7' + o.n + '</span>' : ''); }).join('<span class="sep"> \u00b7 </span>');
}
/* a bar row that opens to show its bottles */
function bar(label, items, max, cls, sub) {
  var n = items.length, w = max ? Math.max(n ? 4 : 0, Math.round(n / max * 100)) : 0;
  return '<details class="ib"' + (n ? '' : ' data-empty') + '><summary><span class="ibl">' + esc(label) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' +
    '<span class="ibt"><i class="' + (cls || '') + '" style="width:' + w + '%"></i></span><span class="ibn">' + n + '</span></summary>' +
    (n ? '<div class="ibx">' + names(items) + '</div>' : '') + '</details>';
}
function maxOf(rows) { return rows.reduce(function (m, r) { return Math.max(m, r.items.length); }, 0); }
function card(title, body, cls) { return '<section class="card ic' + (cls ? ' ' + cls : '') + '"><h3>' + title + '</h3>' + body + '</section>'; }

function view() {
  A.setNav('shelf');
  var s = stats(), h = '<div class="crumb"><a href="#/shelf">\u2190 Shelf</a></div><h1>Shelf insights</h1>';
  if (!s.n) return h + '<div class="empty">Nothing on the shelf yet. Add bottles and this page shows how rare they are, who made them, what they taste like and how close you are to finishing each set.</div>';

  /* hero */
  h += '<section class="card ihero"><div class="ip">' + esc(s.persona.title) + '</div><p>' + esc(s.persona.line) + '</p>' +
    '<div class="itiles">' +
      tile(s.n, 'bottles' + (s.acc ? ' + ' + s.acc + ' stopper' + (s.acc > 1 ? 's' : '') : ''), s.exprs + ' different') +
      tile(s.unicorns.length, s.unicorns.length === 1 ? 'unicorn' : 'unicorns', 'very hard to find', 'uni') +
      tile(s.score != null ? s.score : '\u2014', 'shelf score', 'average collectability, 0 to 100') +
      tile(s.priced ? money(Math.round(s.retail)) : '\u2014', 'at store prices', s.priced < s.n ? s.priced + ' of ' + s.n + ' priced' : 'typical retail') +
    '</div></section>';

  h += '<div id="ishrev"></div>';   /* Claude's shelf review (reviews.js) */
  /* unicorns + trophy case */
  var left = '';
  if (s.unicorns.length) left = '<div class="iuni">' + dedupe(s.unicorns).map(function (o) {
    return '<a class="iu" href="#/shelf/e/' + esc(encodeURIComponent(o.x.id)) + '"><span class="ius">\u2605</span><b>' + esc(o.x.name) + (o.n > 1 ? ' \u00d7' + o.n : '') + '</b><small>' +
      esc([o.x.g.sc != null ? 'collectability ' + o.x.g.sc : '', o.x.g.msrp ? 'retail ' + money(o.x.g.msrp) : ''].filter(Boolean).join(' \u00b7 ')) + '</small></a>';
  }).join('') + '</div>';
  else left = '<p class="muted small">No unicorns yet. The closest: ' + (s.trophies[0] ? link(s.trophies[0]) : 'none rated') + '.</p>';
  h += '<div class="igrid">' + card('Your unicorns', left, 'iuc') +
    card('Trophy case', '<ol class="itro">' + s.trophies.map(function (x, i) {
      return '<li><span class="irk r' + (i + 1) + '">' + (i + 1) + '</span>' + link(x) + '<span class="isc">' + x.g.sc + '</span></li>';
    }).join('') + '</ol><p class="muted small">Collectability from the built-in guide.</p>') + '</div>';

  /* rarity + makers */
  var tm = maxOf(s.tiers);
  h += '<div class="igrid">' + card('How rare', s.tiers.map(function (t) { return bar(t.label, t.items, tm, 't-' + t.key, t.note); }).join('') + '<p class="muted small">Tap a row to see the bottles.</p>') +
    card('Who made it', s.makers.slice(0, 7).map(function (m) { return bar(m.name, m.items, maxOf(s.makers), 't-mk'); }).join('') +
      (s.makers[0] && s.makers[0].items.length / s.n >= 0.4 ? '<p class="muted small">' + Math.round(s.makers[0].items.length / s.n * 100) + '% of your shelf is ' + esc(s.makers[0].name) + '.</p>' : '')) + '</div>';

  /* proof ladder + age */
  var pm = maxOf(s.proof);
  h += '<div class="igrid">' + card('Proof ladder', '<div class="ilad">' + s.proof.map(function (p) {
      var ht = pm ? Math.round(p.items.length / pm * 100) : 0;
      return '<details class="ilc"><summary><span class="iln">' + p.items.length + '</span><span class="ilb"><i style="height:' + (p.items.length ? Math.max(6, ht) : 0) + '%"></i></span><span class="ill">' + esc(p.name) + '</span></summary>' +
        (p.items.length ? '<div class="ibx">' + names(p.items) + '</div>' : '') + '</details>';
    }).join('') + '</div>' +
    '<p class="muted small">' + [s.avgProof ? 'Average ' + s.avgProof + ' proof' : '', s.hiProof ? 'hottest: ' + esc(s.hiProof.x.name) + ' (' + s.hiProof.v + ')' : '', s.loProof ? 'easiest: ' + esc(s.loProof.x.name) + ' (' + s.loProof.v + ')' : ''].filter(Boolean).join(' \u00b7 ') + '</p>') +
    card('Age', s.ages.map(function (a) { return bar(a.name, a.items, maxOf(s.ages), 't-age'); }).join('') +
      (s.oldest ? '<p class="muted small">Oldest: ' + link(s.oldest.x) + ', ' + s.oldest.v + ' years.</p>' : '')) + '</div>';

  /* style + flavor */
  var fm = s.flavors[0] ? s.flavors[0].n : 1;
  h += '<div class="igrid">' + card('Style', s.styles.map(function (m) { return bar(m.name, m.items, maxOf(s.styles), 't-st'); }).join('')) +
    card('What your shelf tastes like', '<div class="ifl">' + s.flavors.map(function (f) {
      var k = f.n / fm; return '<span style="font-size:' + (0.8 + k * 0.75).toFixed(2) + 'rem;opacity:' + (0.55 + k * 0.45).toFixed(2) + '">' + esc(f.name) + '<small>' + f.n + '</small></span>';
    }).join('') + '</div><p class="muted small">Each bottle counts toward its main flavors in the guide.</p>') + '</div>';

  /* sets */
  if (s.sets.length) h += card('Sets in progress', s.sets.slice(0, 8).map(function (c) {
    var pct = Math.round(c.have / c.total * 100), done = c.have === c.total;
    return '<div class="iset' + (done ? ' done' : '') + '"><div class="row spread"><span><b>' + esc(c.name) + '</b> <span class="muted small">' + esc(c.label) + '</span></span><span class="ibn">' + c.have + '/' + c.total + (done ? ' \u2713' : '') + '</span></div>' +
      '<span class="ibt"><i class="t-set" style="width:' + pct + '%"></i></span>' +
      (done ? '' : '<div class="small muted">Missing: ' + c.missing.slice(0, 4).map(function (id) { return '<a href="#/bottles/' + esc(encodeURIComponent(id)) + '">' + esc((A.bottle(id) || {}).name || id) + '</a>'; }).join(', ') + (c.missing.length > 4 ? ' and ' + (c.missing.length - 4) + ' more' : '') + '</div>') + '</div>';
  }).join('') + (s.close.length ? '<p class="small"><b>One or two bottles away:</b> ' + s.close.map(function (c) { return esc(c.name); }).join(', ') + '.</p>' : ''));

  /* doubles, gaps, the household */
  var bits = [];
  bits.push('<div><h4>Doubles</h4>' + (s.doubles.length ? s.doubles.map(function (d) { return link(d) + ' <span class="muted">\u00d7' + d.n + '</span>'; }).join('<br>') : '<span class="muted">No doubles yet.</span>') + '</div>');
  bits.push('<div><h4>Not on your shelf yet</h4>' + ((s.gapStyles.length || s.gapMakers.length) ?
    (s.gapStyles.length ? '<div class="small">Styles: ' + esc(s.gapStyles.join(', ')) + '</div>' : '') + (s.gapMakers.length ? '<div class="small">Distilleries: ' + esc(s.gapMakers.join(', ')) + '</div>' : '') : '<span class="muted">Every major style and distillery is here.</span>') + '</div>');
  bits.push('<div><h4>Open and finished</h4><div class="small">' + s.sealed + ' sealed \u00b7 ' + s.open + ' open \u00b7 ' + s.kills + ' finished</div>' +
    (s.by.length > 1 || (s.by[0] && s.by[0].name) ? '<div class="small muted">Added by ' + s.by.filter(function (b) { return b.name; }).map(function (b) { return esc(b.name) + ' ' + b.n; }).join(' \u00b7 ') + '</div>' : '') + '</div>');
  if (s.dear) bits.push('<div><h4>Priciest at retail</h4>' + link(s.dear.x) + ' <span class="muted">' + money(s.dear.v) + '</span>' + (s.paidN ? '<div class="small muted">Paid ' + money(Math.round(s.paid)) + ' for the ' + s.paidN + ' with a cost recorded.</div>' : '<div class="small muted">Add what you paid on each bottle to compare.</div>') + '</div>');
  h += '<section class="card ic"><div class="imore">' + bits.join('') + '</div></section>';
  h += '<p class="muted small">Store prices are typical retail from the built-in guide, or the value you typed on a bottle. Collector (secondary) prices come in a later step.</p>';
  return h;
}
function tile(v, label, sub, cls) { return '<div class="it' + (cls ? ' ' + cls : '') + '"><b>' + esc(String(v)) + '</b><span>' + esc(label) + '</span><small>' + esc(sub || '') + '</small></div>'; }
function dedupe(items) { var m = {}, out = []; items.forEach(function (x) { if (m[x.id]) { m[x.id].n++; return; } m[x.id] = { x: x, n: 1 }; out.push(m[x.id]); }); return out; }

/* the teaser card on the Shelf page */
function teaser() {
  var s = stats(); if (!s.n) return '';
  var bits = [s.unicorns.length + ' unicorn' + (s.unicorns.length === 1 ? '' : 's')];
  if (s.score != null) bits.push('shelf score ' + s.score);
  if (s.complete[0]) bits.push(s.complete[0].name + ' ' + s.complete[0].have + ' of ' + s.complete[0].total);
  else if (s.sets[0]) bits.push(s.sets[0].name + ' ' + s.sets[0].have + ' of ' + s.sets[0].total);
  return '<a class="card iteaser" href="#/shelf/insights"><span><b>' + esc(s.persona.title) + '</b><small>' + esc(bits.join(' \u00b7 ')) + '</small></span><span class="go">Insights \u2192</span></a>';
}
window.CollectionInsights = { view: view, teaser: teaser, stats: stats };
})();
