/* My collector profile (Settings) and the "For you" score the Bottles tab shows.
   Stored per person as a reserved entry in the person's own bottle data (U.bottles._profile), so it syncs to their account
   through the existing per-person sync (user_bottles) with no schema change, and each household member has their own.
   fit() is pure (also exported for tests). */
(function (root) {
'use strict';

var TYPES = [
  ['drink', 'I buy to drink', 'Flavour and value come first', 0.1],
  ['mostly', 'Drink most, keep a few', 'A few special bottles stay sealed', 0.3],
  ['display', 'Collect and display', 'Rarity and a great-looking shelf', 0.55],
  ['series', 'Complete series', 'Verticals, annual runs, every recipe', 0.45],
  ['trophy', 'Hunt trophies', 'Allocated and lottery bottles', 0.65]
];
var FLAVORS = [['caramel', 'Caramel'], ['vanilla', 'Vanilla'], ['butterscotch', 'Butterscotch'], ['honey', 'Honey'], ['chocolate', 'Chocolate'], ['nutty', 'Nutty'],
  ['oak', 'Oak'], ['cherry', 'Cherry'], ['fruit', 'Fruity'], ['baking-spice', 'Baking spice'], ['rye-spice', 'Rye spice / pepper'], ['tobacco', 'Tobacco'],
  ['leather', 'Leather'], ['herbal', 'Herbal / mint'], ['floral', 'Floral']];
var STYLES = [['wheated', 'Wheated bourbon'], ['traditional', 'Traditional bourbon'], ['high-rye', 'High-rye bourbon'], ['rye', 'Rye whiskey'],
  ['wheat', 'Wheat whiskey'], ['malt', 'American malt'], ['four-grain', 'Four-grain'], ['corn', 'Corn whiskey'], ['blend', 'Blends & finishes']];
var INTERESTS = [['annual', 'Annual limited releases'], ['sb', 'Single barrels & store picks'], ['age', 'Age statements (10+ years)'], ['bp', 'Barrel proof'],
  ['bib', 'Bottled-in-bond'], ['disc', 'Discontinued & dusty'], ['export', 'Overseas editions'], ['craft', 'Craft & independent']];
var BIG = ['Buffalo Trace', 'Heaven Hill', 'Wild Turkey', 'James B. Beam', 'Four Roses', 'Maker\'s Mark', 'Michter\'s', 'Old Forester', 'Brown-Forman', 'Barton 1792', 'Jack Daniel\'s', 'Diageo', 'Lux Row', 'Angel\'s Envy'];
var PRODUCERS = ['Buffalo Trace', 'Heaven Hill', 'Wild Turkey', 'James B. Beam', 'Four Roses', 'Maker\'s Mark', 'Michter\'s', 'Old Forester', 'Brown-Forman', 'Barton 1792', 'Willett', 'Jack Daniel\'s', 'Bardstown Bourbon Company', 'Angel\'s Envy'];
var BAND = [[75, 'Strong match'], [60, 'Good match'], [45, 'Partial match'], [0, 'Not your style']];
var KEY = '_profile', OLDKEY = 'collection.fairclouds.proofpref';

function lab(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return list[i][1]; return k; }
function blank() { return { type: '', lo: 0, hi: 0, likes: [], avoids: [], styles: [], producers: [], interests: [], ceiling: 0, state: '', notes: '', auto: true }; }
function isSet(p) { return !!(p && (p.type || p.lo || p.hi || p.likes.length || p.avoids.length || p.styles.length || p.producers.length || p.interests.length || p.ceiling)); }
function weightOf(p) { for (var i = 0; i < TYPES.length; i++) if (TYPES[i][0] === p.type) return TYPES[i][3]; return 0.3; }

/* ---------- scoring (pure) ---------- */
function bpLike(b, g) { return /barrel proof|cask strength|full proof|barrel strength|uncut|straight from the barrel|stagg|bookers|booker's/i.test(b.name || '') || (g && !g.pf && /annual|limited|sb/.test(g.rel) && /proof|strength/i.test(g.n)); }
/* b: bottle {name, proof, cat, producer}; g: guide entry or null; price: shelf price (optional). Returns null when the profile is empty. */
function fit(p, b, g, price) {
  if (!isSet(p)) return null;
  var s = 50, pros = [], cons = [], pf = Number(b.proof || (g && g.pf)) || 0, lo = Number(p.lo) || 0, hi = Number(p.hi) || lo;
  if (hi && lo > hi) { var t = lo; lo = hi; hi = t; }
  if (lo || hi) {
    var rng = lo === hi ? String(lo) : lo + '\u2013' + hi;
    if (pf) {
      if (pf >= lo && pf <= hi) { s += 12; pros.push(pf + ' proof, in your ' + rng + ' range'); }
      else if (pf > hi && pf - hi <= 5) { s -= 4; cons.push(pf + ' proof, a little above your ' + rng); }
      else if (pf < lo && lo - pf <= 5) { s -= 3; cons.push(pf + ' proof, a little below your ' + rng); }
      else { s -= 14; cons.push(pf + ' proof, ' + (pf > hi ? 'well above' : 'well below') + ' your ' + rng); }
    } else if (bpLike(b, g) && hi && hi < 108) { s -= 10; cons.push('Barrel proof: likely hotter than your ' + rng); }
  }
  var fl = (g && g.fl) || [], liked = fl.filter(function (x) { return p.likes.indexOf(x) >= 0; }), bad = fl.filter(function (x) { return p.avoids.indexOf(x) >= 0; });
  if (liked.length) { s += Math.min(21, liked.length * 7); pros.push('Usually shows ' + liked.map(function (x) { return lab(FLAVORS, x).toLowerCase(); }).join(', ')); }
  if (bad.length) { s -= Math.min(30, bad.length * 10); cons.push('Can show ' + bad.map(function (x) { return lab(FLAVORS, x).toLowerCase(); }).join(', ') + ', which you avoid'); }
  var mash = g ? g.m : (b.cat === 'rye' ? 'rye' : b.cat === 'malt' ? 'malt' : b.cat === 'wheat-whiskey' ? 'wheat' : b.cat === 'corn-whiskey' ? 'corn' : '');
  if (p.styles.length && mash) {
    if (p.styles.indexOf(mash) >= 0) { s += 10; pros.push(lab(STYLES, mash) + ', a style you like'); }
    else { s -= 6; cons.push(lab(STYLES, mash) + ' is not one of your styles'); }
  }
  var prod = (g && g.p) || b.producer || '';
  if (prod && p.producers.indexOf(prod) >= 0) { s += 8; pros.push(prod + ' is one of your producers'); }
  if (g && p.interests.length) {
    var hits = [], ag = parseInt(g.age, 10) || 0, nm = g.n || '';
    if (p.interests.indexOf('annual') >= 0 && g.rel === 'annual') hits.push('an annual release');
    if (p.interests.indexOf('sb') >= 0 && g.rel === 'sb') hits.push('a single barrel');
    if (p.interests.indexOf('age') >= 0 && ag >= 10) hits.push('a ' + ag + ' year age statement');
    if (p.interests.indexOf('bp') >= 0 && (bpLike(b, g) || pf >= 110)) hits.push('barrel proof');
    if (p.interests.indexOf('bib') >= 0 && /bottled.in.bond|\bbib\b/i.test(nm)) hits.push('bottled-in-bond');
    if (p.interests.indexOf('disc') >= 0 && g.rel === 'disc') hits.push('discontinued');
    if (p.interests.indexOf('export') >= 0 && g.rel === 'export') hits.push('an overseas edition');
    if (p.interests.indexOf('craft') >= 0 && prod && BIG.indexOf(prod) < 0) hits.push('craft / independent');
    if (hits.length) { s += Math.min(12, hits.length * 6); pros.push('It is ' + hits.join(' and ') + ', which you like collecting'); }
  }
  var cost = Number(price) || (g && g.msrp) || 0, ceil = Number(p.ceiling) || 0;
  if (ceil && cost > ceil) { s -= 12; cons.push((price ? '$' + cost : 'Usually about $' + cost) + ', over your $' + ceil + ' per bottle'); }
  s = Math.max(0, Math.min(100, Math.round(s)));
  var w = weightOf(p), col = g ? g.sc : null;
  var score = col == null ? s : Math.round((1 - w) * s + w * col);
  var label = BAND.filter(function (x) { return score >= x[0]; })[0][1];
  return { score: score, taste: s, label: label, pros: pros.slice(0, 4), cons: cons.slice(0, 4), weight: w };
}
/* what the AI gets: labels rather than keys */
function forAI(p) {
  if (!p) return {};
  return { type: p.type ? lab(TYPES, p.type) : '', lo: p.lo || null, hi: p.hi || null, likes: p.likes.map(function (x) { return lab(FLAVORS, x); }),
    avoids: p.avoids.map(function (x) { return lab(FLAVORS, x); }), styles: p.styles.map(function (x) { return lab(STYLES, x); }), producers: p.producers.slice(),
    interests: p.interests.map(function (x) { return lab(INTERESTS, x); }), ceiling: p.ceiling || null, state: p.state || '', notes: p.notes || '' };
}

var api = { TYPES: TYPES, FLAVORS: FLAVORS, STYLES: STYLES, INTERESTS: INTERESTS, blank: blank, isSet: isSet, fit: fit, forAI: forAI, label: lab };
if (typeof module === 'object' && module.exports) { module.exports = api; return; }
if (!root || typeof document === 'undefined') return;

/* ---------- storage ---------- */
var A = root.CollectionApp;
function norm(o) { var p = Object.assign(blank(), o || {}); ['likes', 'avoids', 'styles', 'producers', 'interests'].forEach(function (k) { if (!Array.isArray(p[k])) p[k] = []; }); p.auto = p.auto !== false; return p; }
function get() {
  var U = A.getU(), e = U.bottles[KEY];
  if (e && e.p) return norm(e.p);
  var p = blank();
  try { var o = JSON.parse(localStorage.getItem(OLDKEY) || '{}'); if (Number(o.lo)) { p.lo = Number(o.lo); p.hi = Number(o.hi) || Number(o.lo); } } catch (x) {}   /* the old device-only proof preference */
  return p;
}
function set(p) { var U = A.getU(); U.bottles[KEY] = { s: '', p: norm(p) }; A.save(); }
api.get = get; api.set = set;
root.CollectionProfile = api;

/* ---------- Settings card ---------- */
var esc = A.esc;
function chipRow(name, list, sel, kind) {
  return '<div class="pchips">' + list.map(function (x) {
    var on = sel.indexOf(x[0]) >= 0;
    return '<button type="button" class="pchip' + (on ? ' on ' + kind : '') + '" aria-pressed="' + on + '" data-pk="' + name + '" data-pv="' + esc(x[0]) + '">' + esc(x[1]) + '</button>';
  }).join('') + '</div>';
}
function card() {
  var p = get();
  var h = '<div class="card profile" id="profile"><h3>My collector profile</h3><p class="muted small">Personalises the Bottles tab\'s "For you" score and Claude\'s live analysis. ' +
    (root.CollectionSync && root.CollectionSync.signedIn() ? 'Saved to your account; everyone in the household has their own.' : 'Saved in this browser; sign in to keep it on your account.') + ' Changes save as you tap.</p>';
  h += '<label>What kind of collector are you?</label><div class="ptypes">' + TYPES.map(function (t) {
    return '<button type="button" class="ptype' + (p.type === t[0] ? ' on' : '') + '" aria-pressed="' + (p.type === t[0]) + '" data-pk="type" data-pv="' + t[0] + '"><b>' + esc(t[1]) + '</b><span>' + esc(t[2]) + '</span></button>';
  }).join('') + '</div>';
  h += '<label>Proof I enjoy</label><div class="row" style="gap:.5rem;align-items:center"><input id="pf-lo" type="number" inputmode="decimal" min="0" step="1" placeholder="from" value="' + (p.lo || '') + '" style="max-width:100px"> to <input id="pf-hi" type="number" inputmode="decimal" min="0" step="1" placeholder="to" value="' + (p.hi || '') + '" style="max-width:100px"></div>';
  h += '<label>Flavours I like</label>' + chipRow('likes', FLAVORS, p.likes, 'like');
  h += '<label>Flavours I avoid</label>' + chipRow('avoids', FLAVORS, p.avoids, 'avoid');
  h += '<label>Styles I prefer <span class="muted small">(leave empty for any)</span></label>' + chipRow('styles', STYLES, p.styles, 'like');
  h += '<label>I like collecting</label>' + chipRow('interests', INTERESTS, p.interests, 'like');
  h += '<label>Producers I focus on</label>' + chipRow('producers', PRODUCERS.map(function (x) { return [x, x]; }), p.producers, 'like');
  h += '<div class="f2"><div><label>Most I usually spend on one bottle</label><input id="pf-ceil" type="number" inputmode="numeric" min="0" step="5" placeholder="e.g. 150" value="' + (p.ceiling || '') + '"></div>' +
    '<div><label>State I usually shop in</label><input id="pf-state" placeholder="e.g. Ohio" value="' + esc(p.state) + '" maxlength="40"></div></div>';
  h += '<label>Anything else Claude should know</label><textarea id="pf-notes" maxlength="400" placeholder="e.g. I want a premium bottle I can share with guests; no smoky finishes">' + esc(p.notes) + '</textarea>';
  h += '<label class="small" style="display:flex;gap:.5rem;align-items:center;margin-top:.8rem"><input type="checkbox" id="pf-auto" style="width:auto"' + (p.auto ? ' checked' : '') + '> Ask Claude automatically when I open a bottle (otherwise tap "Ask Claude")</label>';
  h += '<div class="row" style="margin-top:.6rem"><a class="btn" href="#/bottles">Go to Bottles</a><button type="button" class="ghost" data-pclear="1">Clear profile</button></div></div>';
  return h;
}
A.settingsCard(card);

var tt;
function saved() { clearTimeout(tt); tt = setTimeout(function () { A.toast('Profile saved'); }, 400); }
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-pk],[data-pclear]'); if (!t) return;
  var p = get();
  if (t.dataset.pclear) { if (!confirm('Clear your collector profile?')) return; set(blank()); A.render(); return; }
  var k = t.dataset.pk, v = t.dataset.pv;
  if (k === 'type') p.type = p.type === v ? '' : v;
  else {
    var arr = p[k], i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1); else arr.push(v);
    if (k === 'likes' && i < 0) p.avoids = p.avoids.filter(function (x) { return x !== v; });   /* a flavour can't be both */
    if (k === 'avoids' && i < 0) p.likes = p.likes.filter(function (x) { return x !== v; });
  }
  set(p);
  var y = window.scrollY; A.render(); window.scrollTo(0, y);
  saved();
});
document.addEventListener('change', function (e) {
  var id = e.target.id; if (!/^pf-/.test(id)) return;
  var p = get(), v = e.target.value;
  if (id === 'pf-lo') p.lo = Number(v) || 0;
  else if (id === 'pf-hi') p.hi = Number(v) || 0;
  else if (id === 'pf-ceil') p.ceiling = Number(v) || 0;
  else if (id === 'pf-state') p.state = v.trim();
  else if (id === 'pf-notes') p.notes = v.trim().slice(0, 400);
  else if (id === 'pf-auto') p.auto = e.target.checked;
  set(p); saved();
});
})(typeof window !== 'undefined' ? window : null);
