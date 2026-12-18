/* Predictive bottle search for the Shop tab. Pure functions (no page access) so tests can run them in Node.
   - forgiving spelling: "blantons", "Blanton's" and "blanton" all match; one or two typos are tolerated ("weler", "stag")
   - nicknames and shorthand: aliases per bottle (OWA, ECBP, BTAC, Pappy...) plus common words (bib, bp, cs, sib, yr)
   - the last word is treated as "still typing" (prefix match) so suggestions appear after a couple of letters
   - known bottles (guide, Handbook, your own) are ranked above the 22k-entry label registry, which gets a cheaper match */
(function (root) {
'use strict';

var SYN = { bib: 'bottled in bond', bnb: 'bottled in bond', bp: 'barrel proof', cs: 'cask strength', sib: 'single barrel', smb: 'small batch',
  ltd: 'limited', le: 'limited edition', fp: 'full proof', bt: 'buffalo trace', yr: 'year', yrs: 'year', st: 'saint', mt: 'mount' };

function norm(s) {
  s = String(s == null ? '' : s).toLowerCase();
  if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return s.replace(/['\u2019\u2018`*.]/g, '').replace(/&/g, ' and ')
    .replace(/(\d+)\s*(?:yrs?|years?|yo|y)\b/g, '$1 year')
    .replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function words(s) { var n = norm(s); return n ? n.split(' ') : []; }
/* query words; shorthand (bib, bp, cs...) is tried both as typed and expanded */
function qwords(q) {
  var ws = words(q);
  return ws.map(function (w, i) { return { w: w, last: i === ws.length - 1, alt: SYN[w] ? SYN[w].split(' ') : null }; });
}

/* Damerau-Levenshtein with an early exit when the distance must exceed max */
function dist(a, b, max) {
  var la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  var d = [], i, j;
  for (i = 0; i <= la; i++) { d[i] = [i]; }
  for (j = 0; j <= lb; j++) d[0][j] = j;
  for (i = 1; i <= la; i++) {
    var best = max + 1;
    for (j = 1; j <= lb; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      var v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
      d[i][j] = v; if (v < best) best = v;
    }
    if (best > max) return max + 1;
  }
  return d[la][lb];
}
function allow(n) { return n >= 7 ? 2 : n >= 4 ? 1 : 0; }

/* index entry: { ref, toks: [..unique words..], squash: 'allwordsjoined', name: normalised name, nameToks, boost } */
function entry(ref, fields, aliases, boost) {
  var toks = {}, nameToks = words(fields[0]);
  fields.forEach(function (f) { words(f).forEach(function (w) { toks[w] = 1; }); });
  (aliases || []).forEach(function (a) { var ws = words(a); ws.forEach(function (w) { toks[w] = 1; }); if (ws.length > 1) toks[ws.join('')] = 1; });
  nameToks.forEach(function (w, i) { if (i < nameToks.length - 1) toks[w + nameToks[i + 1]] = 1; });   /* "eh taylor" also as "ehtaylor" */
  return { ref: ref, toks: Object.keys(toks), name: nameToks.join(' '), nameToks: nameToks, squash: nameToks.join(''), boost: boost || 0 };
}

/* score one query word against an entry; 0 = no match */
function wordScore(q, e, fuzzy) {
  var s = wordScore1(q, e, fuzzy);
  if (s || !q.alt) return s;
  var tot = 0;
  for (var i = 0; i < q.alt.length; i++) { var a = wordScore1({ w: q.alt[i] }, e, false); if (!a) return 0; tot += a; }
  return Math.min(10, tot / q.alt.length);
}
function wordScore1(q, e, fuzzy) {
  var w = q.w, best = 0, i, t, n = w.length, isNum = /^\d+$/.test(w);
  for (i = 0; i < e.toks.length; i++) {
    t = e.toks[i];
    if (t === w) return 10;
    if (q.last && n >= 1 && t.indexOf(w) === 0) { best = Math.max(best, n >= 2 ? 8 : 5); continue; }
    if (!isNum && n >= 3 && t.indexOf(w) === 0) { best = Math.max(best, 6); continue; }
    if (!isNum && n >= 4 && t.indexOf(w) > 0) best = Math.max(best, 3);
    if (fuzzy && !isNum && best < 5) {
      var m = allow(n);
      if (m && Math.abs(t.length - n) <= m && dist(w, t, m) <= m) best = Math.max(best, 5);
      else if (m && q.last && t.length > n && dist(w, t.slice(0, n), m) <= m) best = Math.max(best, 4);
    }
  }
  if (!best && n >= 4 && e.squash.indexOf(w) >= 0) best = 3;
  return best;
}

/* rank entries for a query; opts: {fuzzy: true, limit: 8} */
function rank(list, q, opts) {
  opts = opts || {};
  var qs = qwords(q); if (!qs.length) return [];
  var fuzzy = opts.fuzzy !== false, lim = opts.limit || 8, out = [];
  var qn = norm(q);
  for (var k = 0; k < list.length; k++) {
    var e = list[k], tot = 0, ok = true, ws = [];
    for (var i = 0; i < qs.length; i++) { var s = wordScore(qs[i], e, fuzzy); if (!s) { ok = false; break; } tot += s; ws.push(s); }
    if (!ok) continue;
    if (e.name.indexOf(qn) === 0) tot += 6; else if (e.name.indexOf(qn) > 0) tot += 3;
    tot -= Math.max(0, e.nameToks.length - qs.length) * 0.35;   /* prefer the shortest name that matches ("weller" -> Special Reserve before Weller Full Proof 2026) */
    tot += e.boost;
    out.push({ ref: e.ref, score: tot, ws: ws });
  }
  /* a word that some bottle matches exactly or as a prefix should not also pull in bottles that only match it by a typo */
  qs.forEach(function (q, i) { if (out.some(function (r) { return r.ws[i] >= 8; })) out = out.filter(function (r) { return r.ws[i] > 5; }); });
  out.forEach(function (r) { delete r.ws; });
  out.sort(function (a, b) { return b.score - a.score; });
  /* drop weak tail matches (usually a typo match on a common word, e.g. "barrell" ~ "barrel") when a strong match exists */
  if (out.length && opts.cut !== false) { var top = out[0].score; out = out.filter(function (r) { return r.score >= top * 0.6; }); }
  return out.slice(0, lim);
}

/* Match a product title from a barcode database ("Weller Antique 107 Kentucky Straight Wheated Bourbon 750ml") against bottle
   names: the opposite direction to rank(), since a title carries many extra words. An entry matches when most of its
   meaningful name words appear in the title. Returns [{ref, score, cover}] best first. */
var GEN = { bourbon: 1, whiskey: 1, whisky: 1, kentucky: 1, straight: 1, the: 1, of: 1, and: 1, ml: 1, l: 1, liter: 1, litre: 1, bottle: 1,
  abv: 1, usa: 1, american: 1, spirits: 1, spirit: 1, distillery: 1, co: 1, company: 1, tennessee: 1, pf: 1, pk: 1, pack: 1 };
function titleWords(t) {
  var ws = words(t), out = {};
  ws.forEach(function (w, i) {
    if (/^\d+$/.test(w) && /^(ml|l|liter|litre|oz|cl)$/.test(ws[i + 1] || '')) return;   /* bottle size */
    if (!GEN[w]) out[w] = 1;
  });
  return out;
}
function matchTitle(list, title, opts) {
  opts = opts || {};
  var tw = titleWords(title), tk = Object.keys(tw), out = [];
  if (!tk.length) return [];
  for (var k = 0; k < list.length; k++) {
    var e = list[k], mw = e.nameToks.filter(function (w) { return !GEN[w] && (w.length >= 3 || /^\d+$/.test(w)); });
    if (!mw.length) continue;
    var hits = 0;
    for (var i = 0; i < mw.length; i++) {
      var w = mw[i];
      if (tw[w]) { hits++; continue; }
      if (opts.fuzzy !== false && w.length >= 5 && !/^\d+$/.test(w)) { for (var j = 0; j < tk.length; j++) if (Math.abs(tk[j].length - w.length) <= 1 && dist(w, tk[j], 1) <= 1) { hits++; break; } }
    }
    var cover = hits / mw.length;
    if (cover < 0.6 || (hits < 2 && (opts.strict || !(mw.length === 1 && mw[0].length >= 5)))) continue;
    var unexplained = tk.filter(function (w) { return e.toks.indexOf(w) < 0; }).length;   /* title words this bottle doesn't account for */
    out.push({ ref: e.ref, cover: cover, score: cover * 10 + hits - (mw.length - hits) * 0.5 - unexplained * 0.25 + e.boost * 0.3 });
  }
  out.sort(function (a, b) { return b.score - a.score; });
  return out.slice(0, opts.limit || 6);
}

var api = { norm: norm, words: words, qwords: qwords, dist: dist, entry: entry, rank: rank, matchTitle: matchTitle };
if (typeof module === 'object' && module.exports) module.exports = api;
if (root) root.CollectionSearch = api;
})(typeof window !== 'undefined' ? window : null);
