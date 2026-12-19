/* Bottles tab (#/bottles; old #/shop, #/buy and #/catalog links redirect here): search and browse in one place, built for
   standing in a store. One search box with suggestions as you type, then one card per bottle:
   the bottom line, collectability, "For you" (collector profile), price check and how it fits your collections.
   Claude's live analysis is fetched only for the bottle you open (never for search results or the registry as a whole),
   through the "analyze" Edge Function; answers are remembered on this device for 7 days, and the server keeps its own cache. */
(function () {
'use strict';
var A = window.CollectionApp, S = window.CollectionSearch, P = window.CollectionProfile;
if (!A || !S || !P) return;
var esc = A.esc, money = A.money;
var $ = function (s) { return document.querySelector(s); };
var RKEY = 'collection.shop.recent', AKEY = 'collection.shop.ai', TTL = 7 * 864e5;
var ST = { q: '', hi: 0, price: {}, ai: {}, regOpen: false, regN: 12, knOpen: false, scan: null, lastScan: null, labelFor: {} };
var KN = { n: -1, list: [] }, REG = { list: null, building: false };

function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

/* ---------- bands ---------- */
var BANDS = [[85, 'Trophy', 'b-trophy'], [70, 'Highly collectible', 'b-high'], [50, 'Collectible', 'b-coll'], [30, 'Worth a look', 'b-look'], [0, 'Everyday pour', 'b-pour']];
function band(sc) { for (var i = 0; i < BANDS.length; i++) if (sc >= BANDS[i][0]) return BANDS[i]; return BANDS[BANDS.length - 1]; }
var CALL = { grab: ['Grab it', 'c-grab'], consider: ['Worth a look', 'c-consider'], pass: ['Pass', 'c-pass'] };

/* ---------- built-in rating for a bottle; registry entries borrow the rating of the guide bottle they name
   ("Weller C.Y.P.B." -> "W.L. Weller C.Y.P.B.") when every meaningful word of the label name is in it ---------- */
var STOP = { bourbon: 1, whiskey: 1, whisky: 1, kentucky: 1, straight: 1, the: 1, of: 1, and: 1, a: 1, brand: 1, tennessee: 1 }, GM = {};
function guideOf(b) {
  if (!b) return null;
  var g = A.guide(b.id); if (g) return g;
  if (b.src !== 'cola') return null;
  if (GM[b.id] !== undefined) return GM[b.id];
  var ws = S.words(b.name).filter(function (w) { return !STOP[w]; }), best = null, extra = 99;
  if (ws.length >= 2) A.guideAll().forEach(function (e) {
    var t = {}; S.words(e.n + ' ' + e.br).forEach(function (w) { t[w] = 1; });
    (e.al || []).forEach(function (a) { S.words(a).forEach(function (w) { t[w] = 1; }); });
    if (!ws.every(function (w) { return t[w]; })) return;
    var x = S.words(e.n).filter(function (w) { return !STOP[w] && ws.indexOf(w) < 0; }).length;
    if (x < extra) { extra = x; best = e; }
  });
  GM[b.id] = best && extra <= 2 ? Object.assign({ via: true }, best) : null;
  return GM[b.id];
}

/* ---------- search index ---------- */
function known() {
  var l = A.known();
  if (l.length === KN.n) return KN.list;
  KN.n = l.length;
  KN.list = l.map(function (b) {
    var g = A.guide(b.id), boost = (b.src === 'cola' ? 1 : 2) + (g && (g.rel === 'core' || g.rel === 'sb') ? 1.5 : 0) + (g ? 0.5 : 0);
    return S.entry(b.id, [b.name, b.brand, b.producer, b.year || '', S.catWords(b.cat || (g && g.c))], g ? g.al : null, boost);
  });
  return KN.list;
}
function registry() {
  if (REG.list) return REG.list;
  if (!A.colaReady()) { A.loadCola(function () { if (location.hash === '#/bottles' && ST.q) paintResults(); }); return null; }
  if (REG.building) return null;
  REG.building = true;
  REG.list = A.cola().map(function (c) { return S.entry(c.id, [c.name, c.brand, c.place, S.catWords(c.cat), c.y1 ? String(c.y1) : '', c.y2 && c.y2 !== c.y1 ? String(c.y2) : ''], null, 0); });
  return REG.list;
}
function meta(b, g) {
  var m = [];
  var pf = b.proof || (g && g.pf); if (pf) m.push(pf + ' proof');
  var ag = b.age || (g && g.age); if (ag) m.push(ag);
  if (b.year) m.push(String(b.year));
  if (b.cat && b.cat !== 'bourbon') m.push(A.CATS[b.cat] || b.cat);
  var pr = b.producer || (g && g.p); if (pr && pr !== b.name) m.push(pr);
  if (b.src === 'cola' && !g) { if (b.place) m.push(b.place); if (b.y1) m.push('label ' + b.y1 + (b.y2 && b.y2 !== b.y1 ? '\u2013' + b.y2 : '')); }
  return m.join(' \u00b7 ');
}
function stateTag(id) {
  var s = A.state(id);
  return s === 'own' ? '<span class="tag good">Have</span>' : s === 'want' ? '<span class="tag want">Want</span>' : '';
}
function scorePill(g) { if (!g) return '<span class="spill b-none" title="Not rated yet">\u2014</span>'; var bd = band(g.sc); return '<span class="spill ' + bd[2] + '" title="Collectability: ' + bd[1] + '">' + g.sc + '</span>'; }
function sugRow(id, i) {
  var b = A.bottle(id); if (!b) return '';
  var g = guideOf(b);
  return '<button type="button" class="sug' + (i === ST.hi ? ' hi' : '') + '" data-sopen="' + esc(id) + '" data-i="' + i + '"><span class="st"><span class="nm">' + esc(b.name) + '</span> ' + stateTag(id) + (b.src === 'cola' && !g ? '<span class="tag" title="Known only from its federal label approval: no rating yet">label only</span>' : '') +
    '<span class="meta">' + esc(meta(b, g)) + '</span></span>' + scorePill(g) + '</button>';
}

/* ---------- one bottle list ----------
   Guide / Handbook / your bottles come first. A registry label that is just a filing of one of them (guideOf) is folded
   into that bottle, which joins the list if the query didn't already find it; a bare brand filing ("Wild Turkey") is
   dropped when that brand's bottles are listed. Only labels for bottles the guide doesn't cover are listed on their own. */
function merged(q, kLim, rLim) {
  var kn = S.rank(known(), q, { limit: 1000 }), ids = kn.map(function (r) { return r.ref; }), have = {}, names = {}, brands = {};
  ids.forEach(function (id) { var b = A.bottle(id); have[id] = 1; if (b) { names[S.norm(b.name)] = 1; brands[S.norm(b.brand)] = 1; } });
  var labels = [], extra = [], rl = q.length >= 3 ? registry() : null, rg = null, labTotal = 0;
  var nmList = Object.keys(names).map(function (k) { return ' ' + k + ' '; });
  var pre = Object.keys(names).filter(function (k) { return k.split(' ').length >= 2; }).map(function (k) { return k + ' '; });
  if (rl) {
    rg = S.rank(rl, q, { limit: 1500, fuzzy: false, nearLimit: 6 });
    rg.forEach(function (r) {
      var b = A.bottle(r.ref); if (!b || have[r.ref]) return;
      var g = guideOf(b), kid = g && A.bottle(g.id) ? g.id : null;
      if (kid) { if (!have[kid]) { have[kid] = 1; extra.push(kid); } return; }
      var nb = S.norm(b.name);
      if (names[nb] || (nb === S.norm(b.brand) && brands[nb]) || pre.some(function (k) { return nb.indexOf(k) === 0; }) || nmList.some(function (k) { return k.indexOf(' ' + nb + ' ') >= 0; })) return;   /* a bare "Weller" filing is less than any Weller bottle listed */   /* "Wild Turkey 101 750ML" is a filing of Wild Turkey 101 */
      names[nb] = 1; labTotal++; if (labels.length < rLim) labels.push(r.ref);
    });
  }
  var all = ids.concat(extra), near = [];
  if (all.length + labTotal < 3) {
    near = kn.near.concat(rg ? rg.near : []).map(function (r) { return r.ref; }).filter(function (id) { if (have[id] || !A.bottle(id)) return false; have[id] = 1; return true; }).slice(0, 8);
  }
  return { known: all.slice(0, kLim), knTotal: all.length, labels: labels, labTotal: labTotal, more: labTotal > labels.length, near: near, loading: q.length >= 3 && !rl && !A.colaReady() };
}

/* ---------- search view ---------- */
var LAST = [];
function results() { return scanHtml() + results0(); }
function results0() {
  var q = ST.q.trim();
  if (!q) return emptyState();
  var m = merged(q, ST.knOpen ? 1000 : 12, ST.regN);
  LAST = (ST.scan && ST.scan.cands ? ST.scan.cands : []).concat(m.known, m.labels, m.near);
  var n = m.knTotal + m.labTotal, h = '', i = 0;
  if (n) {
    h += '<p class="muted small skey">' + n.toLocaleString() + ' bottle' + (n === 1 ? '' : 's') + '. Number = collectability, 0\u2013100</p><div class="sugs">' +
      m.known.map(function (id) { return sugRow(id, i++); }).join('');
    if (m.knTotal > m.known.length) h += '</div><button type="button" class="ghost small" data-sknall="1">Show all ' + m.knTotal + ' rated bottles</button><div class="sugs">';
    h += m.labels.map(function (id) { return sugRow(id, i++); }).join('') + '</div>';
    if (m.more) h += '<button type="button" class="ghost small" data-smore="1">Show more</button>';
  } else if (m.loading) h += '<p class="muted small">Searching\u2026</p>';
  if (m.near.length) {
    h += '<h2 class="regh">Close matches</h2><p class="muted small" style="margin-top:-.3rem">Nothing matches every word. These match the brand and most of what you typed.</p><div class="sugs">' +
      m.near.map(function (id) { return sugRow(id, i++); }).join('') + '</div>';
  }
  if (!n && !m.near.length && !m.loading) h += '<div class="empty">No match for \u201c' + esc(q) + '\u201d. Check the spelling or try fewer words (brand + one word works best).' +
    '<div style="margin-top:.6rem"><button type="button" data-act="new-bottle">Add it as a new bottle</button></div></div>';
  else if (q.length >= 3 && A.colaReady()) h += '<p class="small muted" style="margin-top:1rem">Not the one? <button type="button" class="ghost small" data-act="new-bottle">Add it as a new bottle</button></p>';
  return h;
}
function emptyState() {
  var h = '', p = P.get();
  LAST = ST.scan && ST.scan.cands ? ST.scan.cands.slice() : [];
  if (!P.isSet(p)) h += '<a class="card nudge" href="#/settings" data-sprof="1"><b>Tell us what you collect</b><span>30 seconds in Settings. "For you" scores and Claude\'s advice get personal.</span></a>';
  var rec = lsGet(RKEY, []).filter(function (id) { return A.bottle(id); }).slice(0, 4);
  if (rec.length) { h += '<h2>Recently checked</h2><div class="sugs">' + rec.map(function (id, i) { LAST.push(id); return sugRow(id, i); }).join('') + '</div>'; }
  var U = A.getU(), wl = Object.keys(U.bottles).filter(function (id) { return U.bottles[id].s === 'want' && A.bottle(id) && rec.indexOf(id) < 0; }), wn = wl.length;
  wl = wl.slice(0, 4);
  if (wl.length) { h += '<h2>On your wishlist</h2><div class="sugs">' + wl.map(function (id, i) { LAST.push(id); return sugRow(id, rec.length + i); }).join('') + '</div>' + (wn > 4 ? '<p class="small"><a href="#/wishlist">All ' + wn + ' on your wishlist</a></p>' : ''); }
  if (!rec.length && !wl.length) h += '<p class="muted">Type a few letters, or browse below. Nicknames work: <i>owa</i>, <i>ecbp</i>, <i>pappy 15</i>, <i>btac</i>, <i>4r obsv</i>.</p>';
  h += '<h2>Browse all bottles</h2>' + A.browse();
  return h;
}
/* ---------- barcode scans (camera in scan.js) ---------- */
function fmtUpc(u) { return u.length === 12 ? u[0] + ' ' + u.slice(1, 6) + ' ' + u.slice(6, 11) + ' ' + u[11] : u; }
var SCANMSG = {
  signin: 'Sign in (top right) to look up barcodes.', household: 'Join or create a household (sign-in panel) to look up barcodes.',
  offline: 'No connection. Search by name instead.', bad_code: 'That doesn\'t read as a valid barcode. Try scanning again.', failed: 'The lookup failed. Try again, or search by name.',
  not_configured: 'Reading labels needs Claude, which isn\'t switched on yet.', limit: 'Today\'s limit for Claude lookups is used up. Scan the barcode or search by name.',
  busy: 'Claude is busy right now. Try the photo again in a minute.', bad_image: 'That photo couldn\'t be sent. Try again.', bad_key: 'The site\'s Anthropic API key was rejected.',
  unreadable: 'Claude couldn\'t read that label.'
};
/* what was read from a label photo, as one line (shown on the card and sent to Claude's analysis) */
function labelLine(L) {
  if (!L) return '';
  var x = [];
  if (L.proof) x.push(L.proof + ' proof'); if (L.age) x.push(L.age); if (L.batch) x.push('Batch ' + L.batch); if (L.bottle_no) x.push('Bottle ' + L.bottle_no); if (L.year) x.push(L.year);
  if (L.barrel) x.push('Barrel ' + L.barrel); else if (L.single_barrel) x.push('Single barrel');
  if (L.store_pick) x.push('Store pick: ' + L.store_pick); if (L.other) x.push(L.other);
  return x.join(' \u00b7 ');
}
function scanHtml() {
  var sc = ST.scan; if (!sc) return '';
  if (sc.kind === 'label') return labelHtml(sc);
  var h = '<div class="card scanbox"><div class="row spread"><b>Barcode ' + esc(fmtUpc(sc.upc)) + '</b><button type="button" class="ghost small" data-scancel="1">Cancel</button></div>';
  if (sc.state === 'looking') h += '<div class="aiload"><span class="dots"><i></i><i></i><i></i></span> Looking it up\u2026</div>';
  else if (sc.state === 'err') h += '<p class="small">' + esc(SCANMSG[sc.e] || SCANMSG.failed) + '</p>';
  else {
    if (sc.title) h += '<p>Looks like: <b>' + esc(sc.title) + '</b> <span class="muted small">(' + esc({ upcitemdb: 'UPCitemdb', openfoodfacts: 'Open Food Facts', claude: 'Claude, web search' }[sc.source] || sc.source) + ')</span></p>';
    else h += '<p>' + (sc.limit ? 'Nobody has linked this barcode yet, and today\'s limit for Claude lookups is used up.' : 'Nobody has linked this barcode yet and the product databases don\'t know it.') + '</p>';
    if (window.CollectionScan) h += '<div class="row" style="margin:.5rem 0"><button type="button" class="primary" data-slabel="1">Photograph the front label</button></div><p class="small muted">Claude reads the label, finds the bottle, and the barcode is remembered for next time.</p>';
    if (sc.cands && sc.cands.length) {
      h += '<p class="small" style="margin-top:.6rem">Or <b>tap the right bottle</b>:</p><div class="sugs">' + sc.cands.map(function (id, i) { return sugRow(id, i); }).join('') + '</div>';
      h += '<p class="small muted" style="margin-top:.5rem">Not listed? Search below and tap the right bottle.</p>';
    } else h += '<p class="small muted">Or search below and tap the right bottle.</p>';
  }
  return h + '</div>';
}
function labelHtml(sc) {
  var th = (sc.thumbs && sc.thumbs.length ? sc.thumbs : sc.thumb ? [sc.thumb] : []);
  var h = '<div class="card scanbox"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">' + (th.length ? '<div class="scthumbs">' + th.map(function (t) { return '<img class="scthumb" alt="" src="' + t + '">'; }).join('') + '</div>' : '') +
    '<div class="grow"><div class="row spread"><b>Label photo' + ((sc.photos || []).length > 1 ? 's (' + sc.photos.length + ')' : '') + '</b><button type="button" class="ghost small" data-scancel="1">Cancel</button></div>';
  var nph = (sc.photos || []).length, canAdd = nph > 0 && nph < 3;
  if (sc.state === 'looking') h += '<div class="aiload"><span class="dots"><i></i><i></i><i></i></span> Claude is reading the label' + (nph > 1 ? ' from ' + nph + ' photos' : '') + '\u2026</div>';
  else if (sc.state === 'matching') h += '<p style="margin:.2rem 0">Read: <b>' + esc(sc.title) + '</b></p><div class="aiload"><span class="dots"><i></i><i></i><i></i></span> Finding it in the catalog\u2026</div>';
  else if (sc.state === 'err') h += '<p class="small">' + esc(SCANMSG[sc.e] || SCANMSG.failed) + (sc.why ? ' ' + esc(sc.why) : '') + '</p>' + (canAdd && sc.e === 'unreadable' ? '<button type="button" data-sadd="1">+ Add another photo</button>' : '');
  else {
    var L = sc.label, ln = labelLine(L), who = [L.producer, L.place].filter(Boolean).join(', ');
    h += '<p style="margin:.2rem 0">Read: <b>' + esc(sc.title) + '</b>' + (L.confidence && L.confidence !== 'high' ? ' <span class="muted small">(' + esc(L.confidence) + ' confidence)</span>' : '') + '</p>' +
      (who ? '<div class="meta">' + esc(who) + '</div>' : '') +
      (ln ? '<div class="lchips">' + ln.split(' \u00b7 ').map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>' : '');
  }
  h += '</div></div>';
  if (sc.state === 'ready') {
    if (sc.exact && sc.exact.length === 1) {
      h += '<p class="small"><b>Found it.</b> Tap to open; what was read goes with it:</p><div class="sugs">' + sugRow(sc.exact[0], 0) + '</div>';
      var rest = sc.cands.filter(function (id) { return id !== sc.exact[0]; });
      if (rest.length) h += '<p class="small muted" style="margin-top:.5rem">Other ' + esc(sc.label.brand || 'same-brand') + ' bottles:</p><div class="sugs">' + rest.map(function (id, i) { return sugRow(id, i + 1); }).join('') + '</div>';
    } else {
      if (sc.title) h += '<p class="small">' + (sc.notit ? 'Pick the right bottle, or add it as a new one:' : sc.cands.length ? '<b>' + esc(sc.title) + '</b> isn\'t in the catalog under that name.' : 'No bottle like this in the catalog yet.') + '</p>' +
        '<div class="row"><button type="button" class="primary" data-snew="1">Add \u201c' + esc(sc.title) + '\u201d</button></div>';
      if (sc.cands.length) h += '<p class="small" style="margin-top:.6rem">Or tap the right one' + (sc.label.brand ? ' (same brand)' : '') + ':</p><div class="sugs">' + sc.cands.map(function (id, i) { return sugRow(id, i); }).join('') + '</div>';
    }
    if (canAdd) h += '<p style="margin-top:.6rem"><button type="button" class="ghost small" data-sadd="1">+ Add a side or back photo</button> <span class="small muted">' + (sc.cands.length ? 'if none of these is right' : 'if the name isn\u2019t fully visible') + '</span></p>';
    h += '<p class="small muted" style="margin-top:.5rem">Not right? Search below.</p>';
  }
  return h + '</div>';
}
/* shrink the photo for the on-screen thumbnail */
function thumbOf(data, cb) {
  var img = new Image();
  img.onload = function () { var k = 128 / Math.max(img.width, img.height), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.7)); };
  img.onerror = function () { cb(''); };
  img.src = data;
}
async function label(data, opts) {
  opts = opts || {};
  var prev = opts.add && ST.scan && ST.scan.kind === 'label' ? ST.scan : null;
  var photos = (prev ? (prev.photos || []).concat([data]) : [data]).slice(0, 3);
  var sc = ST.scan = { kind: 'label', state: 'looking', t: Date.now(), thumbs: prev ? (prev.thumbs || []).slice() : [], photos: photos, upc: opts.upc || (prev && prev.upc) || '' }; ST.q = ''; repaint();
  thumbOf(data, function (t) { if (t) sc.thumbs.push(t); if (ST.scan === sc) repaint(); });
  var sync = window.CollectionSync;
  if (!sync || !sync.signedIn()) { sc.state = 'err'; sc.e = 'signin'; return repaint(); }
  var r = await sync.identify({ action: 'label', images: photos });
  if (ST.scan !== sc) return;
  if (r.status !== 200 || !r.data || !r.data.label) { sc.state = 'err'; sc.e = (r.data && r.data.error) || 'failed'; return repaint(); }
  var L = r.data.label;
  if (!L.found) { sc.state = 'err'; sc.e = 'unreadable'; sc.why = L.other || 'Try again closer, straight on, without glare.'; return repaint(); }
  sc.label = L; sc.title = L.full_name || ((L.brand ? L.brand + ' ' : '') + L.name);
  sc.state = 'matching'; repaint();
  if (!A.colaReady()) await new Promise(function (ok) { A.loadCola(ok); });
  if (opts.upcP && !sc.upc) { try { var u = await opts.upcP; if (u) sc.upc = u; } catch (e) {} }   /* a barcode seen in the photo (decoded while Claude read) */
  if (ST.scan !== sc) return;
  var res = await resolveLabel(L);
  if (ST.scan !== sc) return;
  sc.cands = res.cands; sc.exact = res.id ? [res.id] : []; sc.how = res.how; sc.why = res.why; sc.state = 'ready';
  /* one bottle identified: go straight to it (the bottle page offers "Not right?") */
  if (res.id) { ST.viaLabel = { id: res.id, how: res.how, why: res.why, cands: res.cands, label: L, title: sc.title, upc: sc.upc, photos: sc.photos, thumbs: sc.thumbs }; open(res.id); return; }
  repaint();
}
/* ---- matching a label read to the catalog: only bottles from the brand or producer on the label; "exact" = also the expression ---- */
var LGEN = { whiskey: 1, whisky: 1, bourbon: 1, rye: 1, straight: 1, kentucky: 1, tennessee: 1, american: 1, distillery: 1, distilling: 1, distillers: 1, distilled: 1, company: 1,
  the: 1, and: 1, of: 1, inc: 1, llc: 1, spirits: 1, brands: 1, brand: 1, blended: 1, finished: 1, cask: 1, casks: 1, edition: 1 };
function stem(w) { return w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; }   /* years = year, blantons = blanton */
function sigw(s, min) { return S.words(s || '').filter(function (w) { return w.length >= (min || 3) && !LGEN[w]; }).map(stem); }
function nums(s) { return S.words(s || '').filter(function (w) { return /^\d+$/.test(w); }); }
/* same brand: every word of the brand read from the label is in the bottle's name or brand. The producer only counts when no
   brand was read (a Blanton's label also says Buffalo Trace, but plain Buffalo Trace bourbon is not a match) */
function brandOk(b, L, byProducer) {
  var bw = sigw(L.brand), pw = sigw(L.producer, 4);
  var hay = S.words([b.name, b.brand, b.producer].join(' ')).map(stem);
  if (bw.length && !byProducer) return bw.every(function (w) { return hay.indexOf(w) >= 0; });
  if (!pw.length) return !bw.length;
  return pw.some(function (w) { return hay.indexOf(w) >= 0; });
}
/* the same expression: an age or number on the label must be in the bottle's name, and either every word of the label's
   expression is in the bottle's name, or (for a curated bottle) every word of the bottle's name is somewhere on the label.
   The second rule catches taglines read as part of the name ("12 Year The Original Wheated Bourbon" = W.L. Weller 12 Year). */
function exactOk(b, L) {
  var bn = nums(b.name + ' ' + (b.age || '')), ln = nums((L.age || '') + ' ' + (L.name || ''));
  if (ln.some(function (n) { return bn.indexOf(n) < 0; })) return false;
  var nw = sigw(L.name), hay = S.words(b.name).map(stem);
  /* no expression on the label (the brand's flagship, e.g. "Old Bourbon County"): the bottle whose name is just the brand */
  if (!nw.length && !ln.length) { var brw = sigw(L.brand), own = sigw(b.name); return brw.length > 0 && own.length > 0 && own.every(function (w) { return brw.indexOf(w) >= 0; }); }
  if (nw.length && nw.every(function (w) { return hay.indexOf(w) >= 0; })) return true;
  if (b.src === 'cola') return false;
  var all = [L.brand, L.producer, L.name, L.full_name, L.age, L.other].join(' '), lw = sigw(all), lnum = nums(all), bw = sigw(b.name);
  return bw.length > 0 && bw.every(function (w) { return lw.indexOf(w) >= 0; }) && bn.every(function (n) { return lnum.indexOf(n) >= 0; });
}
var STATES2 = { AL: 'alabama', AZ: 'arizona', CA: 'california', CO: 'colorado', DC: 'district of columbia', FL: 'florida', GA: 'georgia', IL: 'illinois', IN: 'indiana', KY: 'kentucky', MD: 'maryland', MI: 'michigan', MN: 'minnesota', MO: 'missouri', NC: 'north carolina', NY: 'new york', OH: 'ohio', OR: 'oregon', PA: 'pennsylvania', SC: 'south carolina', TN: 'tennessee', TX: 'texas', UT: 'utah', VA: 'virginia', WA: 'washington', WI: 'wisconsin', WV: 'west virginia', WY: 'wyoming' };
function placeOk(b, L) {
  if (!L.place || !b.place) return false;
  var m = /\b([A-Z]{2})\b\s*$/.exec(L.place.trim()), st = m ? STATES2[m[1]] : '', p = String(b.place).toLowerCase();
  return (st && p.indexOf(st) >= 0) || L.place.toLowerCase().indexOf(p) >= 0;
}
function labelCands(q, L) {
  var kn = S.matchTitle(known(), q, { limit: 8 }).map(function (r) { return r.ref; });
  var rl = registry(), reg = rl ? S.matchTitle(rl, q, { limit: 8, fuzzy: false, strict: true }).map(function (r) { return r.ref; }) : [];
  /* a curated bottle and its built-in guide entry are the same bottle: keep one */
  var gids = kn.map(function (id) { var b = A.bottle(id), gg = b && guideOf(b); return gg && gg.id !== id ? gg.id : null; }).filter(Boolean);
  kn = kn.filter(function (id) { return gids.indexOf(id) < 0; });
  reg = reg.filter(function (id) { var b = A.bottle(id), gg = b && guideOf(b); return b && !(gg && (kn.indexOf(gg.id) >= 0 || gids.indexOf(gg.id) >= 0)); });
  var seen = {}, all = kn.concat(reg).filter(function (id, i, a) {
    var b = A.bottle(id); if (!b || a.indexOf(id) !== i) return false;
    var k = sigw(b.name).sort().join(' '); if (b.src === 'cola' && seen[k]) return false;   /* "Wild Turkey Rare Breed" filed twice: show it once */
    seen[k] = 1; return true;
  });
  var ids = all.filter(function (id) { return brandOk(A.bottle(id), L); });
  if (!ids.length) ids = all.filter(function (id) { return brandOk(A.bottle(id), L, true); });   /* brand misread: fall back to the producer */
  var ex = ids.filter(function (id) { return exactOk(A.bottle(id), L); });
  function cur(id) { return A.bottle(id).src !== 'cola'; }
  ids.sort(function (x, y) { return (ex.indexOf(y) >= 0) - (ex.indexOf(x) >= 0) || cur(y) - cur(x) || placeOk(A.bottle(y), L) - placeOk(A.bottle(x), L); });
  /* several exact: registry entries are usually label filings of a curated bottle, so one curated match wins; else the label's town */
  if (ex.length > 1) { var kx = ex.filter(cur); if (kx.length === 1) ex = kx; }
  if (ex.length > 1) { var px = ex.filter(function (id) { return placeOk(A.bottle(id), L); }); if (px.length === 1) ex = px; }
  return { ids: ids.slice(0, 6), exact: ex };
}
/* A wider shortlist for Claude to choose from: the title match, plus every same-brand bottle found by the brand alone (labels
   that show only the brand, or registry names full of filing notes). One entry per distinct name, curated bottles first. */
function shortlist(q, L) {
  var kn = S.matchTitle(known(), q, { limit: 10 }).map(function (r) { return r.ref; }), rl = registry() || [];
  var reg = S.matchTitle(rl, q, { limit: 30, fuzzy: false, strict: true }).map(function (r) { return r.ref; });
  if (L.brand) reg = reg.concat(S.matchTitle(rl, L.brand + (L.name ? ' ' + L.name : ''), { limit: 20, fuzzy: false }).map(function (r) { return r.ref; }));
  var seen = {}, all = kn.concat(reg).filter(function (id, i, a) {
    var b = A.bottle(id); if (!b || a.indexOf(id) !== i) return false;
    var k = sigw(b.name).sort().join(' '); if (seen[k]) return false; seen[k] = 1; return true;
  });
  var ids = all.filter(function (id) { return brandOk(A.bottle(id), L); });
  if (!ids.length) ids = all.filter(function (id) { return brandOk(A.bottle(id), L, true); });
  return ids.slice(0, 30);
}
function candInfo(id) {
  var b = A.bottle(id), g = guideOf(b);
  return { id: id, name: b.name, brand: b.brand || '', place: b.place || '', years: b.y1 ? String(b.y1) + (b.y2 && b.y2 !== b.y1 ? '-' + b.y2 : '') : '', rated: b.src !== 'cola' || !!g };
}
/* What bottle is this label? 1) one clear catalog match by the rules above; 2) otherwise Claude picks from the shortlist.
   Resolves to { id (or null), cands (ids to offer), how: 'exact'|'ai'|'' , why }. Needs the registry loaded. */
async function resolveLabel(L) {
  var title = L.full_name || ((L.brand ? L.brand + ' ' : '') + L.name);
  var q = title + (L.age && title.indexOf(L.age) < 0 ? ' ' + L.age : '') + (L.producer ? ' ' + L.producer : '');
  var m = labelCands(q, L);
  if (m.exact.length === 1 && L.confidence !== 'low') return { id: m.exact[0], cands: m.ids, how: 'exact', why: '' };
  var sl = shortlist(q, L), sync = window.CollectionSync;
  if (!sl.length || !sync || !sync.signedIn()) return { id: null, cands: m.ids, how: '', why: '' };
  var r = await sync.identify({ action: 'pick', label: L, cands: sl.map(candInfo) });
  var pk = r.status === 200 && r.data && r.data.pick ? r.data.pick : null;
  var cands = (pk && pk.id ? [pk.id] : []).concat(m.ids, sl).filter(function (id, i, a) { return a.indexOf(id) === i; }).slice(0, 6);
  if (pk && pk.id && pk.confidence !== 'low') return { id: pk.id, cands: cands, how: 'ai', why: pk.why || '' };
  return { id: null, cands: cands, how: '', why: pk && pk.why || '' };
}
/* a bottle the catalog doesn't have yet, made from what was read */
function newFromLabel(sc) {
  var L = sc.label, txt = [L.full_name, L.name, L.other].join(' ').toLowerCase();
  var cat = /\bbourbon\b/.test(txt) ? 'bourbon' : /\brye\b/.test(txt) ? 'rye' : /\bwheat\b/.test(txt) ? 'wheat-whiskey' : /\bcorn whiske?y\b/.test(txt) ? 'corn-whiskey' : /\bmalt\b/.test(txt) ? 'malt' : 'american-whiskey';
  var nb = { id: 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), brand: L.brand || sc.title, name: sc.title, producer: L.producer || L.brand || '', cat: cat, custom: true, fromLabel: true };
  if (parseFloat(L.proof)) nb.proof = parseFloat(L.proof);
  if (L.age) nb.age = L.age;
  if (L.place) nb.place = L.place;
  if (L.other) nb.note = L.other;
  return A.addBottle(nb);
}
function scanCands(title) {
  var kn = S.matchTitle(known(), title, { limit: 5 }).map(function (r) { return r.ref; });
  var rl = registry(), reg = rl ? S.matchTitle(rl, title, { limit: 3, fuzzy: false, strict: true }).map(function (r) { return r.ref; }) : [];
  reg = reg.filter(function (id) { var b = A.bottle(id), gg = b && guideOf(b); return b && !(gg && kn.indexOf(gg.id) >= 0); });
  return kn.concat(reg).slice(0, 6);
}
function repaint() { if (/^#\/bottles\/?$/.test(location.hash)) paintResults(); else location.hash = '#/bottles'; }
async function lookup(code) {
  ST.scan = { upc: String(code).replace(/\D/g, ''), state: 'looking', t: Date.now() }; ST.q = ''; repaint();
  var sync = window.CollectionSync, sc = ST.scan;
  if (!sync || !sync.signedIn()) { sc.state = 'err'; sc.e = 'signin'; return repaint(); }
  var r = await sync.identify({ action: 'lookup', upc: sc.upc });
  if (ST.scan !== sc) return;
  if (r.status !== 200) { sc.state = 'err'; sc.e = (r.data && r.data.error) || 'failed'; return repaint(); }
  var d = r.data;
  if (d.upc) sc.upc = d.upc;
  if (d.known) {
    if (A.bottle(d.known.bottle_id) || A.colaReady()) {
      if (A.bottle(d.known.bottle_id)) { ST.scan = null; ST.lastScan = { upc: sc.upc, id: d.known.bottle_id }; return open(d.known.bottle_id); }
      ST.scan = null; ST.q = d.known.name; return repaint();   /* a bottle another household made: search its name */
    }
    return A.loadCola(function () { if (A.bottle(d.known.bottle_id)) { ST.scan = null; ST.lastScan = { upc: sc.upc, id: d.known.bottle_id }; open(d.known.bottle_id); } else { ST.scan = null; ST.q = d.known.name; repaint(); } });
  }
  sc.state = 'ready'; sc.title = (d.titles || [])[0] || ''; sc.source = d.source || ''; sc.limit = !!d.limit;
  sc.cands = sc.title ? scanCands(sc.title) : [];
  repaint();
  if (sc.title && !A.colaReady()) A.loadCola(function () { if (ST.scan === sc) { sc.cands = scanCands(sc.title); repaint(); } });
}
/* the first bottle opened after a scan is the answer: remember the barcode for everyone */
/* A barcode is linked to a bottle only when someone says so on the bottle page ("Yes, remember it"): opening a bottle while a scan
   waits used to save the link by itself, and wrong links (misreads, browsing) were then shared with everyone. */
function linkScan(id) {
  var sc = ST.scan, vl = ST.viaLabel;
  if (vl && vl.id !== id) ST.viaLabel = null;
  if (!sc || sc.state === 'looking' || sc.state === 'matching') { if (vl && vl.id === id) { ST.labelFor[id] = vl.label; if (vl.upc) ST.pendLink = { upc: vl.upc, id: id, title: vl.title, t: Date.now() }; ST.scan = null; } return; }
  if (sc.kind === 'label') { if (sc.label) ST.labelFor[id] = sc.label; if (sc.upc) ST.pendLink = { upc: sc.upc, id: id, title: sc.title || '', t: Date.now() }; ST.scan = null; return; }
  if (!sc.upc || Date.now() - (sc.t || 0) > 5 * 60e3) { ST.scan = null; return; }   /* a scan left pending for 5 minutes is stale */
  ST.scan = null; ST.pendLink = { upc: sc.upc, id: id, title: sc.title || '', t: Date.now() };
}
function saveLink() {
  var pl = ST.pendLink; if (!pl) return;
  var b = A.bottle(pl.id), sync = window.CollectionSync;
  ST.pendLink = null; ST.lastScan = { upc: pl.upc, id: pl.id };
  if (!b || !sync || !sync.signedIn()) return A.render();
  A.render();
  sync.identify({ action: 'save', upc: pl.upc, bottle_id: pl.id, name: b.name, brand: b.brand || '', title: pl.title || '' }).then(function (r) {
    A.toast(r.status === 200 ? 'Barcode remembered: next scan opens ' + b.name : r.data && r.data.error === 'friend' ? 'Only household members can save barcodes.' : 'Couldn\'t save the barcode.');
  });
}
/* ranked ids for a query (guide + your bottles, then the label registry once loaded); used by the add-to-collection dialog */
function find(q, n) {
  q = String(q || '').trim(); n = n || 30;
  if (!q) return { ids: [], total: 0, loading: false };
  var m = merged(q, n, n);
  return { ids: m.known.concat(m.labels, m.near), total: m.knTotal + m.labTotal, loading: m.loading };
}
window.CollectionShop = { resolveLabel: resolveLabel, lookup: lookup, find: find, label: label, labelFor: function (id) { return ST.labelFor[id] || null; }, labelCands: labelCands, scanCands: scanCands, labelLine: labelLine,
  newFromLabel: function (L, title) { return newFromLabel({ label: L, title: title }); },
  profile: function () { return P.forAI(P.get()); },
  search: function (q) { ST.q = String(q || ''); ST.scan = null; if (location.hash === '#/bottles') A.render(); else location.hash = '#/bottles'; },
  CALL: CALL };

function viewSearch() {
  var cam = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  return '<div data-shop class="shop"><h1>Bottles</h1><div class="sbox' + (cam ? ' hascam' : '') + '"><input id="sq" type="search" value="' + esc(ST.q) + '" placeholder="' + (cam ? 'Find or scan a bottle' : 'Find a bottle') + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Search bottles">' +
    (cam ? '<button type="button" class="sscan" data-sscan="1" aria-label="Scan a barcode" title="Scan a barcode"></button>' : '') +
    (ST.q ? '<button type="button" class="sclear" data-sclear="1" aria-label="Clear">\u00d7</button>' : '') + '</div><div id="sres" aria-live="polite">' + results() + '</div></div>';
}
function paintResults() { var r = $('#sres'); if (r) { r.innerHTML = results(); A.catPaint(); } var c = $('.sclear'); if (!!c !== !!ST.q) { var bx = $('.sbox'); if (bx) { if (ST.q && !c) bx.insertAdjacentHTML('beforeend', '<button type="button" class="sclear" data-sclear="1" aria-label="Clear">\u00d7</button>'); else if (!ST.q && c) c.remove(); } } }

/* ---------- collections fit (same rules as before: Active collection + primary goal = BUY) ---------- */
function collFit(id) {
  var rows = [];
  A.colls().forEach(function (c) {
    var it = A.items(c).filter(function (i) { return i.bid === id; })[0]; if (!it) return;
    var g = A.goalsOf(c)[0], own = 0, tot = g ? g.ids.length : 0;
    if (g) g.ids.forEach(function (x) { if (A.state(x) === 'own') own++; });
    rows.push({ c: c, status: A.status(c), inGoal: !!g && g.ids.indexOf(id) >= 0, goal: g, own: own, tot: tot });
  });
  var st = A.state(id), owners = A.ownersOf(id), v, why;
  var buy = rows.filter(function (r) { return r.status === 'Active' && r.inGoal; });
  var maybe = rows.filter(function (r) { return (r.status === 'Active' && !r.inGoal) || ((r.status === 'Watch' || r.status === 'Paused') && r.inGoal); });
  if (A.mine(id) === 'own') { v = 'pass'; why = 'You already own this bottle.'; }
  else if (owners.length) { v = 'pass'; why = owners.join(' and ') + ' already own' + (owners.length > 1 ? '' : 's') + ' it.'; }
  else if (buy.length) { v = 'buy'; why = 'Missing from your Active ' + buy.map(function (r) { return r.c.name + ' (' + r.own + ' of ' + r.tot + ' owned)'; }).join(', ') + '.'; }
  else if (maybe.length) { v = 'maybe'; why = 'Only helps an extension, or a collection that is not Active.'; }
  else if (!rows.length) { v = 'none'; why = 'Not in any of your collections.'; }
  else { v = 'pass'; why = 'Its collections are Complete or Archived.'; }
  rows.sort(function (a, b) { return (a.status === 'Active' ? 0 : 1) - (b.status === 'Active' ? 0 : 1); });
  return { v: v, why: why, rows: rows, st: st, owners: owners };
}

/* ---------- instant bottom line ---------- */
function quick(b, g, cf, fy, price) {
  var call, head, why;
  if (cf.st === 'own') { var shn = A.shelfOn() ? A.shelfOf(b.id).n : 0; call = 'pass'; head = 'Already in your collection'; why = shn ? 'You have ' + shn + ' on the shelf.' : cf.why; }
  else if (cf.v === 'buy') { call = 'grab'; head = 'Fills a gap in your collection'; why = cf.why; }
  else if (fy && (fy.pros.length || fy.cons.length)) {
    /* the call follows the same bands as the "For you" label, so the two can't disagree */
    call = { 'Strong match': 'grab', 'Good match': 'consider', 'Partial match': 'consider', 'Not your style': 'pass' }[fy.label] || 'consider';
    head = fy.label === 'Not your style' ? 'Not your style' : fy.label + ' for you';
    why = (fy.pros[0] || fy.cons[0]) + (fy.pros[0] && fy.cons[0] ? '; ' + fy.cons[0].charAt(0).toLowerCase() + fy.cons[0].slice(1) : '') + '.';
  } else if (g) {
    call = g.sc >= 70 ? 'grab' : g.sc >= 45 ? 'consider' : 'pass';
    head = 'Rated ' + band(g.sc)[1].toLowerCase() + ' (' + g.sc + '/100)'; why = g.tk;
  } else { call = 'consider'; head = 'No built-in rating yet'; why = 'This label isn\'t in the built-in guide. Claude\'s analysis covers it.'; }
  var pr = Number(price) || 0, ms = g && g.msrp;
  if (pr && ms && pr > ms * 1.5 && call === 'grab') { call = 'consider'; why += ' But ' + money(pr) + ' is well over typical retail (about ' + money(ms) + ').'; }
  return { call: call, head: head, why: why };
}

/* ---------- Claude ---------- */
function aiKey(id, price) { var p = P.get(); return 'v2:' + id + (ST.labelFor[id] ? '#' + labelLine(ST.labelFor[id]) : '') + '|' + (Number(price) || '') + '|' + JSON.stringify(P.forAI(p)); }
function aiCacheGet(k) { var c = lsGet(AKEY, {}), e = c[k]; return e && Date.now() - e.t < TTL ? e.d : null; }
function aiCachePut(k, d) {
  var c = lsGet(AKEY, {}); c[k] = { t: Date.now(), d: d };
  var ks = Object.keys(c).sort(function (a, b) { return c[b].t - c[a].t; }); ks.slice(40).forEach(function (x) { delete c[x]; });
  lsSet(AKEY, c);
}
function aiBody(id, price, fresh) {
  var b = A.bottle(id), g = guideOf(b), cf = collFit(g && g.via ? g.id : id), d = A.detail(id), RL = A.guideInfo();
  return {
    fresh: !!fresh,
    bottle: { id: id, name: b.name, brand: b.brand, producer: b.producer || (g && g.p), cat: b.cat || (g && g.c), proof: b.proof || (g && g.pf), age: b.age || (g && g.age), year: b.year, place: b.place,
      labelYears: b.y1 ? b.y1 + (b.y2 && b.y2 !== b.y1 ? '-' + b.y2 : '') : '', src: b.src || (b.custom ? 'custom' : 'handbook'),
      guide: g ? { score: g.sc, take: g.tk, release: RL.rel[g.rel], availability: RL.av[g.av], msrp: g.msrp } : null },
    profile: P.forAI(P.get()),
    context: { label: labelLine(ST.labelFor[id]), have: cf.st === 'own', want: A.mine(id) === 'want', owner: cf.owners.join(' and '), price: Number(price) || null, max: Number(d.max) || null, verdict: cf.v,
      collections: cf.rows.map(function (r) { return { name: r.c.name, status: r.status, inGoal: r.inGoal, progress: r.goal ? r.own + ' of ' + r.tot + ' owned' : '' }; }) }
  };
}
function ask(id, fresh) {
  var price = ST.price[id] || '', k = aiKey(id, price);
  if (!fresh) { var c = aiCacheGet(k); if (c) { ST.ai[id] = { k: k, s: 'done', d: c }; paintAI(id); return; } }
  if (ST.ai[id] && ST.ai[id].s === 'loading' && ST.ai[id].k === k) return;
  var sync = window.CollectionSync;
  if (!sync || !sync.signedIn()) { ST.ai[id] = { k: k, s: 'err', e: 'signin' }; paintAI(id); return; }
  if (!navigator.onLine) { ST.ai[id] = { k: k, s: 'err', e: 'offline' }; paintAI(id); return; }
  ST.ai[id] = { k: k, s: 'loading', t0: Date.now() }; paintAI(id);
  sync.analyze(aiBody(id, price, fresh)).then(function (r) {
    if (!ST.ai[id] || ST.ai[id].k !== k) return;
    if (r.status === 200 && r.data && r.data.result && r.data.result.call) { aiCachePut(k, r.data); ST.ai[id] = { k: k, s: 'done', d: r.data }; if (window.CollectionReviews) window.CollectionReviews.changed(); }
    else ST.ai[id] = { k: k, s: 'err', e: (r.data && r.data.error) || 'failed', lim: r.data && r.data.limit };
    paintAI(id);
  });
}
var ERR = {
  signin: 'Sign in (top right) to get Claude\'s live analysis. The built-in rating below works without it.',
  household: 'Join or create a household (sign-in panel) to use Claude\'s live analysis.',
  friend: 'Claude\'s live analysis is for household members; friends see the built-in rating.',
  not_configured: 'Claude\'s live analysis isn\'t switched on yet: the site needs its Anthropic API key. The built-in rating is shown meanwhile.',
  bad_key: 'The site\'s Anthropic API key was rejected. The built-in rating is shown meanwhile.',
  limit: 'Daily limit for live analysis reached. It resets over the next 24 hours; the built-in rating still works.',
  busy: 'Claude is busy right now. Try again in a minute.',
  offline: 'No connection. The built-in rating works offline.',
  failed: 'Claude couldn\'t finish this one. Try again.'
};
function aiHtml(id) {
  var a = ST.ai[id], p = P.get();
  if (!a) return p.auto ? '' : '<button type="button" class="primary ask" data-sask="' + esc(id) + '">Ask Claude about this bottle</button><p class="muted small">Live: checks current releases, availability and prices for you.</p>';
  if (a.s === 'loading') return '<div class="aiload"><span class="dots"><i></i><i></i><i></i></span> Claude is checking this bottle against your profile, current releases and prices\u2026</div>';
  if (a.s === 'err') return '<p class="small muted">' + esc(ERR[a.e] || ERR.failed) + '</p>' + (/busy|failed|offline/.test(a.e) ? '<button type="button" data-sask="' + esc(id) + '">Try again</button>' : '');
  return '';
}
function aiFresh(id) {
  var a = ST.ai[id]; if (!a || a.s !== 'done') return '';
  var d = a.d, when = d.created_at ? new Date(d.created_at) : null, price = ST.price[id] || '';
  var stale = a.k !== aiKey(id, price), why = '';
  if (stale) why = a.k.split('|')[1] !== String(Number(price) || '') ? 'with ' + (price ? money(price) : 'no price') : 'with your updated profile';
  return '<div class="aimeta small muted">Claude' + (d.fromCache ? ' (saved answer' : ' (live') + (when ? ', ' + when.toLocaleDateString() : '') + ')' +
    ' \u00b7 <button type="button" class="linkbtn" data-sask="' + esc(id) + '" data-sfresh="1">' + (stale ? 'Ask again ' + why : 'Refresh') + '</button></div>';
}

/* ---------- bottle view ---------- */
function bar(sc, cls) { return '<div class="gauge ' + cls + '"><i style="width:' + Math.max(3, sc) + '%"></i></div>'; }
function viewBottle(id) {
  var b = A.bottle(id);
  if (!b && !A.colaReady()) {   /* a label-registry bottle opened directly (reload, link): wait for the registry */
    A.loadCola(function () { if (location.hash === '#/bottles/' + encodeURIComponent(id)) A.render(); });
    return '<div data-shop class="shop"><p><a href="#/bottles">\u2190 Search</a></p><p class="muted">Loading\u2026</p></div>';
  }
  if (!b) return '<div data-shop class="shop"><p><a href="#/bottles">\u2190 Search</a></p><div class="empty">That bottle isn\'t in the catalog.</div></div>';
  var g = guideOf(b), RL = A.guideInfo(), price = ST.price[id] || '', p = P.get(), cf = collFit(g && g.via ? g.id : id), d = A.detail(id);
  var LB = ST.labelFor[id], lpf = LB && parseFloat(LB.proof);
  var fy = P.fit(p, lpf && !b.proof ? Object.assign({}, b, { proof: lpf }) : b, g, price), a = ST.ai[id], ai = a && a.s === 'done' ? a.d.result : null, q = quick(b, g, cf, fy, price);
  var call = ai && CALL[ai.call] ? ai.call : q.call, head = ai ? ai.headline : q.head, why = ai ? ai.why : q.why, s = A.mine(id), hs = A.state(id);
  var h = '<div data-shop class="shop sb"><div class="crumb"><a href="#/bottles">\u2190 Search</a></div><h1 class="bname">' + esc(b.name) + '</h1><div class="meta">' + esc(meta(b, g)) + '</div>';
  if (LB) h += '<div class="lchips" style="margin-top:.4rem"><span class="small muted">From your label photo:</span>' + labelLine(LB).split(' \u00b7 ').map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>';
  var vl = ST.viaLabel;
  if (vl && vl.id === id) h += '<p class="small muted">Identified from your label photo' + (vl.how === 'ai' && vl.why ? ': ' + esc(vl.why) : '') + '. <button type="button" class="linkbtn" data-snotit="1">Not right? Pick another</button></p>';
  var pl = ST.pendLink;
  if (pl && pl.id === id) h += '<div class="card tip"><b>Is this the bottle with barcode ' + esc(fmtUpc(pl.upc)) + '?</b><p class="small muted" style="margin:.2rem 0 .5rem">Say yes and the next scan of that barcode opens this bottle, for everyone using the site.</p><div class="row"><button type="button" class="primary" data-slinkyes="1">Yes, remember it</button><button type="button" class="ghost" data-slinkno="1">No</button></div></div>';
  /* actions */
  var shx = A.shelfOn() ? A.shelfOf(id) : null;
  h += '<div class="sact"><button class="tg own big' + (hs === 'own' ? ' on' : '') + '" data-act="own" data-b="' + esc(id) + '">' + (shx ? (shx.n ? '\u2713 On shelf (' + shx.n + ')' : 'Add to shelf') : hs === 'own' ? '\u2713 Have it' : 'Have it') + '</button>' +
    '<button class="tg want big' + (s === 'want' ? ' on' : '') + '" data-act="want" data-b="' + esc(id) + '">' + (s === 'want' ? '\u2605 Wanted' : 'Want it') + '</button>' +
    '<button class="big" data-act="add-to-coll" data-b="' + esc(id) + '">+ Collection</button></div>';
  /* bottom line */
  h += '<div class="card verdict ' + CALL[call][1] + '" id="sv"><div class="vtop"><span class="vcall">' + CALL[call][0] + '</span><span class="vsrc">' + (ai ? 'Claude' : 'Quick take') + '</span></div>' +
    '<div class="vhead">' + esc(head) + '</div><p>' + esc(why) + '</p>' + (ai && ai.call !== q.call ? '<p class="small muted">Quick take said: ' + CALL[q.call][0].toLowerCase() + ' (' + esc(q.head.toLowerCase()) + ').</p>' : '') +
    '<div id="sai">' + aiHtml(id) + '</div>' + aiFresh(id) + '</div>';
  h += '<div id="srevs" data-bid="' + esc(id) + '"></div>';   /* saved Claude reviews of this bottle (reviews.js) */
  /* price */
  h += '<div class="card"><div class="row spread"><h3>Price check</h3></div><div class="row" style="flex-wrap:nowrap;gap:.5rem"><span class="dollar">$</span><input id="sp" data-sid="' + esc(id) + '" type="number" inputmode="decimal" min="0" step="1" placeholder="Shelf price, all-in" value="' + esc(price) + '"></div>';
  var lines = [], pr = Number(price) || 0;
  if (g && g.msrp) lines.push('Typical retail: about ' + money(g.msrp) + (pr ? (pr <= g.msrp * 1.1 ? ' \u2014 this is a fair price.' : pr <= g.msrp * 1.5 ? ' \u2014 this is ' + Math.round(100 * (pr / g.msrp - 1)) + '% over.' : ' \u2014 this is ' + (pr / g.msrp).toFixed(1) + '\u00d7 retail; a big markup.') : '.'));
  if (ai && ai.price) { if (ai.price.typical_retail) lines.push('Claude: retail ' + esc(ai.price.typical_retail) + (ai.price.secondary ? ', secondary ' + esc(ai.price.secondary) : '') + '.'); if (ai.price.shelf_verdict) lines.push('Claude: ' + esc(ai.price.shelf_verdict)); }
  if (Number(d.max)) lines.push('Your max all-in for this bottle: ' + money(d.max) + (pr ? (pr <= Number(d.max) ? ' \u2014 within it.' : ' \u2014 ' + money(pr - Number(d.max)) + ' over.') : '.'));
  if (p.ceiling && pr && !Number(d.max)) lines.push('Your usual ceiling: ' + money(p.ceiling) + (pr <= p.ceiling ? ' \u2014 within it.' : ' \u2014 over it.'));
  if (!lines.length) lines.push('<span class="muted">Enter the shelf price to check it' + (g ? '.' : ' (no typical retail on file for this one).') + '</span>');
  h += '<div class="small" style="margin-top:.5rem">' + lines.map(function (x) { return '<div>' + x + '</div>'; }).join('') + '</div></div>';
  /* collectability: about the expression itself, for any collector (never lowered because you own it or it isn't your style) */
  var ac = ai && ai.collectability, csc = ac ? ac.score : g ? g.sc : null;
  h += '<div class="card coll"><div class="row spread"><h3>Collectability</h3>' + (csc != null ? '<span class="spill big ' + band(csc)[2] + '">' + csc + '</span>' : '<span class="muted small">Not rated</span>') + '</div>';
  if (csc != null) h += bar(csc, band(csc)[2]) + '<div class="blabel">' + esc(ac ? (ac.label || band(csc)[1]) : band(csc)[1]) + ' <span class="muted small">for a typical collector, whatever your verdict above</span></div>';
  if (g && g.via) h += '<p class="small muted">Rated as <a href="#/bottles/' + esc(encodeURIComponent(g.id)) + '">' + esc(g.n) + '</a>, the same expression in the built-in guide.</p>';
  if (ac) {
    if (ac.summary) h += '<p>' + esc(ac.summary) + '</p>';
    var BD = [['scarcity', 'Scarcity'], ['demand', 'Collector demand'], ['value', 'Holds value'], ['series', 'Series / completion'], ['prestige', 'Prestige']];
    var rows = BD.filter(function (x) { return ac.breakdown && ac.breakdown[x[0]] && (ac.breakdown[x[0]].score || ac.breakdown[x[0]].note); });
    if (rows.length) h += '<div class="bdown">' + rows.map(function (x) {
      var v = ac.breakdown[x[0]], pips = '';
      for (var k = 1; k <= 5; k++) pips += '<i' + (k <= v.score ? ' class="on"' : '') + '></i>';
      return '<div class="bd"><div class="bdh"><span>' + x[1] + '</span><span class="pips" aria-label="' + v.score + ' of 5">' + pips + '</span></div>' + (v.note ? '<div class="small muted">' + esc(v.note) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
    if (ac.trend || ac.trend_note) h += '<p><b>Trend:</b> ' + (ac.trend ? '<span class="trend t-' + ac.trend + '">' + { rising: '\u2197 Rising', steady: '\u2192 Steady', falling: '\u2198 Falling' }[ac.trend] + '</span> ' : '') + esc(ac.trend_note) + '</p>';
    if (ac.look_for) h += '<p><b>What to look for:</b> ' + esc(ac.look_for) + '</p>';
    if (ac.keep_or_open) h += '<p><b>Keep or open:</b> ' + esc(ac.keep_or_open) + '</p>';
    if (ac.similar && ac.similar.length) h += '<p><b>Collectors compare it with:</b> ' + ac.similar.map(esc).join(', ') + '</p>';
    if (ac.factors.length) h += '<div class="chips">' + ac.factors.map(function (f) { return '<span class="tag">' + esc(f) + '</span>'; }).join('') + '</div>';
  } else if (a && a.s === 'loading') h += '<p class="small muted">Claude\'s detailed breakdown (scarcity, demand, value, series, trend) is on its way\u2026</p>';
  if (g) {
    var gl = [['Built-in take', esc(g.tk)], ['Availability', esc(RL.av[g.av])], ['Release', esc(RL.rel[g.rel])]];
    if (g.age) gl.push(['Age statement', esc(g.age)]);
    if (g.msrp) gl.push(['Typical retail', 'about ' + money(g.msrp)]);
    gl.push(['Style', esc(P.label(P.STYLES, g.m))]);
    var dl = '<dl class="facts">' + gl.map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + x[1] + '</dd>'; }).join('') + '</dl>';
    h += ac ? '<details class="small"><summary>Built-in rating: ' + g.sc + ' (' + band(g.sc)[1].toLowerCase() + ')</summary>' + dl + '</details>' : dl;
  } else if (!ac) h += '<p class="muted small">This bottle is not in the built-in guide' + (b.src === 'cola' ? ' (it comes from the federal label registry, which only records that a label was approved)' : '') + '. Claude\'s analysis covers it.</p>';
  h += '</div>';
  /* for you */
  h += '<div class="card"><div class="row spread"><h3>For you</h3>' + (ai ? '<span class="spill big ' + band(ai.for_you.score)[2] + '">' + ai.for_you.score + '</span>' : fy ? '<span class="spill big ' + band(fy.score)[2] + '">' + fy.score + '</span>' : '') + '</div>';
  if (!fy && !P.isSet(p)) h += '<p class="small"><a href="#/settings" data-sprof="1">Set up your collector profile</a> (30 seconds) to see how this fits you: proof, flavours, styles, budget.</p>';
  else {
    if (ai && ai.for_you.summary) h += '<p>' + esc(ai.for_you.summary) + '</p>';
    else if (fy) h += '<div class="blabel">' + esc(fy.label) + '</div>';
    var pros = ai ? ai.for_you.pros : fy ? fy.pros : [], cons = ai ? ai.for_you.cons : fy ? fy.cons : [];
    if (pros.length || cons.length) h += '<ul class="pc">' + pros.map(function (x) { return '<li class="pro">' + esc(x) + '</li>'; }).join('') + cons.map(function (x) { return '<li class="con">' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (ai && fy) h += '<p class="small muted">Built-in match: ' + fy.score + ' (' + fy.label.toLowerCase() + ').</p>';
    if (g && g.fl && g.fl.length) h += '<p class="small muted">Typical profile: ' + g.fl.map(function (x) { return P.label(P.FLAVORS, x).toLowerCase(); }).join(', ') + ' \u00b7 ' + esc(P.label(P.STYLES, g.m)) + '</p>';
  }
  h += '</div>';
  /* collections */
  h += '<div class="card"><h3>Your collections</h3><p>' + esc(cf.why) + '</p>';
  cf.rows.forEach(function (x) {
    h += '<div class="small" style="margin:.35rem 0"><a href="#/c/' + esc(x.c.id) + '">' + esc(x.c.name) + '</a> <span class="pill ' + x.status + '">' + x.status + '</span> ' +
      (x.inGoal ? esc(x.goal.label) + ': ' + x.own + ' of ' + x.tot + ' owned' : '<span class="muted">extension / optional</span>') + '</div>';
  });
  if (!cf.rows.length) h += '<p class="small muted">Tap <b>+ Collection</b> to add it to one.</p>';
  h += '</div>';
  /* facts & news from Claude */
  if (ai) {
    var f = ai.facts, fl = [['Proof', f.proof], ['Age', f.age], ['Mash bill', f.mashbill], ['Release', f.release], ['Availability', f.availability]].filter(function (x) { return x[1]; });
    if (fl.length || ai.recent) {
      h += '<div class="card"><h3>What Claude found</h3>' + (fl.length ? '<dl class="facts">' + fl.map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>' : '') +
        (ai.recent ? '<p><b>Recent:</b> ' + esc(ai.recent) + '</p>' : '') + '<p class="small muted">Confidence: ' + esc(ai.confidence) + '. Claude can be wrong; check the label.</p>';
      var src = a.d.sources || [];
      if (src.length) h += '<div class="small srcs">Sources: ' + src.map(function (x) { var host = ''; try { host = new URL(x.url).hostname.replace(/^www\./, ''); } catch (e) {} return '<a href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' + esc(host || x.title) + '</a>'; }).join(' \u00b7 ') + '</div>';
      h += '</div>';
    }
  }
  if (ST.lastScan && ST.lastScan.id === id) h += '<p class="small muted">Opened from barcode ' + esc(fmtUpc(ST.lastScan.upc)) + '. <button type="button" class="linkbtn" data-srescan="1">Wrong bottle? Pick the right one</button></p>';
  h += '<div class="row" style="margin:.4rem 0 1rem"><button class="ghost" data-act="edit-b" data-b="' + esc(id) + '">Details, max price, notes</button></div></div>';
  return h;
}
function paintAI(id) {
  if (location.hash !== '#/bottles/' + encodeURIComponent(id)) return;
  var y = window.scrollY, app = $('#app'), ae = document.activeElement, keep = ae && ae.id === 'sp' ? { v: ae.value, s: ae.selectionStart } : null;
  if (keep) ST.price[id] = keep.v;
  app.innerHTML = viewBottle(id); window.scrollTo(0, y);
  if (window.CollectionReviews) window.CollectionReviews.paint();
  if (keep) { var i = $('#sp'); if (i) { i.focus(); try { i.setSelectionRange(keep.s, keep.s); } catch (e) {} } }
}

A.rowBadge(function (b) { var g = guideOf(b); return g ? scorePill(g) : ''; });

/* ---------- routing ---------- */
A.view('bottles', function (p) {
  var nav = document.querySelectorAll('#nav a'); Array.prototype.forEach.call(nav, function (a) { a.classList.toggle('on', a.dataset.nav === 'bottles'); });
  if (p[2]) return viewBottle(decodeURIComponent(p[2]));
  return viewSearch();
});
A.after(function (p) {
  if (p[1] !== 'bottles') return;
  if (p[2]) {
    var id = decodeURIComponent(p[2]);
    if (!A.bottle(id)) return;
    if (ST.scan && ST.scan.state !== 'looking' && ST.scan.state !== 'matching') { linkScan(id); ST.scan = null; A.render(); return; }   /* opened from the browse list while a scan waits: ask on the bottle page */
    var rec = lsGet(RKEY, []).filter(function (x) { return x !== id; }); rec.unshift(id); lsSet(RKEY, rec.slice(0, 12));
    if (!ST.ai[id] || ST.ai[id].k !== aiKey(id, ST.price[id] || '')) {
      var c = aiCacheGet(aiKey(id, ST.price[id] || ''));
      if (c) { ST.ai[id] = { k: aiKey(id, ST.price[id] || ''), s: 'done', d: c }; paintAI(id); }
      else if (P.get().auto && !ST.ai[id]) ask(id);
    }
  } else {
    var i = $('#sq');
    if (i && !window.__shopNoFocus) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) {} }
  }
});
function open(id) { ST.hi = 0; linkScan(id); location.hash = '#/bottles/' + encodeURIComponent(id); }

/* ---------- events ---------- */
document.addEventListener('input', function (e) {
  if (e.target.id === 'sq') { ST.q = e.target.value; ST.hi = 0; ST.regOpen = false; ST.regN = 12; ST.knOpen = false; paintResults(); }
});
document.addEventListener('keydown', function (e) {
  if (e.target.id !== 'sq') return;
  if (e.key === 'Enter') { e.preventDefault(); if (LAST.length) open(LAST[Math.min(ST.hi, LAST.length - 1)]); else e.target.blur(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!LAST.length) return;
    ST.hi = Math.max(0, Math.min(LAST.length - 1, ST.hi + (e.key === 'ArrowDown' ? 1 : -1)));
    Array.prototype.forEach.call(document.querySelectorAll('.sug'), function (b) { b.classList.toggle('hi', Number(b.dataset.i) === ST.hi); if (Number(b.dataset.i) === ST.hi) b.scrollIntoView({ block: 'nearest' }); });
  } else if (e.key === 'Escape') { ST.q = ''; e.target.value = ''; paintResults(); }
});
document.addEventListener('change', function (e) {
  if (e.target.id !== 'sp') return;
  var id = e.target.dataset.sid; ST.price[id] = e.target.value;
  var y = window.scrollY; $('#app').innerHTML = viewBottle(id); window.scrollTo(0, y);
});
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-sopen],[data-sclear],[data-smore],[data-sknall],[data-sask],[data-sprof],[data-scancel],[data-srescan],[data-sadd],[data-snew],[data-slabel],[data-slinkyes],[data-slinkno],[data-snotit]'); if (!t) return;
  if (t.dataset.slabel) { var bs = ST.scan; if (bs && bs.upc && window.CollectionScan) window.CollectionScan.open({ mode: 'label', upc: bs.upc }); return; }
  if (t.dataset.slinkyes) { saveLink(); return; }
  if (t.dataset.slinkno) { var pn = ST.pendLink; ST.pendLink = null; if (pn) { ST.scan = { upc: pn.upc, state: 'ready', title: '', cands: [], t: Date.now() }; ST.q = ''; location.hash = '#/bottles'; } else A.render(); return; }
  if (t.dataset.snotit) { var v = ST.viaLabel; ST.viaLabel = null; ST.pendLink = null; if (v) { ST.scan = { kind: 'label', state: 'ready', notit: true, t: Date.now(), label: v.label, title: v.title, cands: v.cands.filter(function (x) { return x !== v.id; }), exact: [], upc: v.upc, photos: v.photos || [], thumbs: v.thumbs || [] }; ST.q = ''; location.hash = '#/bottles'; } return; }
  if (t.dataset.sadd) { if (ST.scan && ST.scan.kind === 'label' && window.CollectionScan) window.CollectionScan.open({ side: true }); return; }
  if (t.dataset.snew) { var sc0 = ST.scan; if (sc0 && sc0.kind === 'label' && sc0.label) { var nid = newFromLabel(sc0); A.toast('Added to the catalog: ' + sc0.title); open(nid); } return; }
  if (t.dataset.scancel) { ST.scan = null; paintResults(); return; }
  if (t.dataset.srescan) { var ls = ST.lastScan; if (ls) { ST.scan = { upc: ls.upc, state: 'ready', title: '', cands: [], t: Date.now() }; ST.q = ''; location.hash = '#/bottles'; } return; }
  if (t.dataset.sopen) { e.preventDefault(); open(t.dataset.sopen); }
  else if (t.dataset.sclear) { ST.q = ''; var i = $('#sq'); if (i) { i.value = ''; i.focus(); } paintResults(); }
  else if (t.dataset.smore) { ST.regN += 40; paintResults(); }
  else if (t.dataset.sknall) { ST.knOpen = true; paintResults(); }
  else if (t.dataset.sask) { var pi = $('#sp'); if (pi) ST.price[t.dataset.sask] = pi.value; ask(t.dataset.sask, !!t.dataset.sfresh); }
  else if (t.dataset.sprof) { setTimeout(function () { var c = $('#profile'); if (c) c.scrollIntoView({ block: 'start' }); }, 60); }
});
/* sign-in is restored a moment after the page loads: a bottle opened before that gets its analysis once sync is ready */
window.addEventListener('collection:synced', function () {
  var m = /^#\/bottles\/(.+)$/.exec(location.hash); if (!m) return;
  var id = decodeURIComponent(m[1]), a = ST.ai[id];
  if (a && a.s === 'err' && (a.e === 'signin' || a.e === 'offline')) { delete ST.ai[id]; if (P.get().auto) ask(id); else paintAI(id); }
});
window.addEventListener('collection:peers', function () {
  if (!/^#\/bottles/.test(location.hash)) return;
  var ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) return;
  window.__shopNoFocus = true; A.render(); window.__shopNoFocus = false;
});
})();
