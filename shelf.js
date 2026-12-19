/* Shelf (Phase 1 of the collection-manager plan): one record per physical bottle, shared by the household.
   Records live in U.shelf[id] and sync as household_items kind 'shelf' (sync.js). U.shelf._on marks that the
   household has switched from the old per-person Have flags to the shelf; from then on "Have" = at least one bottle
   of that expression on the shelf (app.js hasIt). Photos of the label and receipt go to the private Supabase bucket
   shelf-photos (sync.js CollectionSync.photos). */
(function () {
'use strict';

/* ---------- pure helpers (also exported for tests) ---------- */
var GONE = ['Finished', 'Gifted', 'Broken', 'Lost', 'Other'];
var STATES = { sealed: 'Sealed', open: 'Open', gone: 'Left the shelf' };
function newId() { return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function isRec(k, r) { return k.charAt(0) !== '_' && r && typeof r === 'object' && !!r.e; }
function records(shelf) { return Object.keys(shelf || {}).filter(function (k) { return isRec(k, shelf[k]); }).map(function (k) { return shelf[k]; }); }
function num(v) { return v !== '' && v != null && isFinite(Number(v)) ? Number(v) : null; }
/* a shelf record built from an old Have entry (U.bottles[id] or a household member's row) */
function fromLegacy(id, d, name, by, today) {
  var r = { id: 'm-' + id, e: id, name: name || id, st: 'sealed', by: by || '', at: today, migrated: true };
  if (/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) r.acq = d.date;
  if (num(d.cost) != null) r.cost = num(d.cost);
  if (d.src) r.src = String(d.src);
  if (d.loc) r.loc = String(d.loc);
  var n = [d.cond, d.notes].filter(Boolean).join(' \u00b7 ');
  if (n) r.notes = n;
  return r;
}
/* Switch a household to the shelf and convert old Have flags into bottles. Idempotent: ids are 'm-<expression>' and
   every converted expression is remembered in shelf._on.done, so a bottle later finished or deleted is never re-created.
   My own Have flags are cleared once converted; other members' flags are cleared by their own browsers. */
function migrate(U, peers, o) {
  o = o || {};
  var sh = U.shelf || (U.shelf = {}), first = !sh._on, changed = first;
  var on = sh._on ? JSON.parse(JSON.stringify(sh._on)) : { on: o.today || '', done: [] };
  var done = {}; (on.done || []).forEach(function (x) { done[x] = 1; });
  var hasE = {}; records(sh).forEach(function (r) { hasE[r.e] = 1; });
  function ensure(id, d, by) {
    if (done[id]) return;
    if (!hasE[id] && !sh['m-' + id]) { sh['m-' + id] = fromLegacy(id, d, o.nameOf ? o.nameOf(id) : id, by, o.today || ''); hasE[id] = 1; }
    done[id] = 1; changed = true;
  }
  Object.keys(U.bottles || {}).forEach(function (id) {
    var d = U.bottles[id]; if (!d || d.s !== 'own') return;
    ensure(id, d, o.me); d.s = ''; changed = true;
  });
  (peers || []).forEach(function (p) {
    Object.keys(p.bottles || {}).forEach(function (id) { var d = p.bottles[id]; if (d && d.s === 'own') ensure(id, d, p.name); });
  });
  if (changed) { on.done = Object.keys(done).sort(); sh._on = on; }
  return changed;
}
function summary(list) {
  var s = { n: 0, sealed: 0, open: 0, gone: 0, paid: 0, value: 0, valued: 0, locs: {} };
  list.forEach(function (r) {
    if (r.st === 'gone') { s.gone++; return; }
    s.n++; if (r.st === 'open') s.open++; else s.sealed++;
    if (num(r.cost) != null) s.paid += num(r.cost);
    if (num(r.val) != null) { s.value += num(r.val); s.valued++; }
    if (r.loc) s.locs[r.loc] = 1;
  });
  return s;
}
function matches(r, f) {
  if (f.e && r.e !== f.e) return false;
  if (f.st === 'on' && r.st === 'gone') return false;
  if ((f.st === 'sealed' || f.st === 'open' || f.st === 'gone') && r.st !== f.st) return false;
  if (f.loc && (r.loc || '') !== f.loc) return false;
  var hay = [r.name, r.loc, r.pick, r.batch, r.bno, r.barrel, r.laser, r.src, r.notes, r.gone && r.gone.note].filter(Boolean).join(' ').toLowerCase();
  return String(f.q || '').toLowerCase().split(/\s+/).filter(Boolean).every(function (w) { return hay.indexOf(w) >= 0; });
}
function csvRows(list) {
  var rows = [['Bottle', 'Status', 'Fill %', 'Location', 'Store pick', 'Barrel', 'Batch', 'Bottle no.', 'Laser code', 'Proof', 'Size ml', 'Acquired', 'Bought from', 'Paid all-in', 'Replacement value', 'Value as of', 'Opened', 'Left shelf', 'Left shelf on', 'Left shelf note', 'Notes', 'Label photo', 'Receipt photo', 'Added by']];
  list.forEach(function (r) {
    var g = r.gone || {}, ph = r.ph || {};
    rows.push([r.name, STATES[r.st] || r.st, r.st === 'open' && r.fill != null ? r.fill : '', r.loc || '', r.pick || '', r.barrel || '', r.batch || '', r.bno || '', r.laser || '', r.proof || '', r.size || '',
      r.acq || '', r.src || '', r.cost != null ? r.cost : '', r.val != null ? r.val : '', r.valOn || '', r.opened || '', r.st === 'gone' ? g.why || '' : '', r.st === 'gone' ? g.on || '' : '', r.st === 'gone' ? g.note || '' : '',
      r.notes || '', ph.label ? 'yes' : '', ph.receipt ? 'yes' : '', r.by || '']);
  });
  return rows.map(function (row) { return row.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
}
/* Group the (already sorted) list for display.
   mode 'coll': by collection; a bottle in several collections shows under each; Active collections first,
   then by how many shelf bottles each holds; bottles in no collection last.
   mode 'maker': by distillery / producer, biggest first, unknown last. Anything else: one group. */
var GROUP_RANK = { Active: 0 };
function groupList(list, mode, info) {
  info = info || {};
  if (mode === 'coll') {
    var colls = info.colls || [], inAny = {};
    var out = colls.map(function (c) {
      var items = list.filter(function (r) { return c.ids.indexOf(r.e) >= 0; });
      items.forEach(function (r) { inAny[r.id] = 1; });
      return { key: c.id, name: c.name, status: c.status || '', items: items };
    }).filter(function (g) { return g.items.length; });
    out.sort(function (a, b) {
      var ra = a.status in GROUP_RANK ? GROUP_RANK[a.status] : 1, rb = b.status in GROUP_RANK ? GROUP_RANK[b.status] : 1;
      return ra - rb || b.items.length - a.items.length || a.name.localeCompare(b.name);
    });
    var none = list.filter(function (r) { return !inAny[r.id]; });
    if (none.length) out.push({ key: '', name: 'Not in any collection', status: '', items: none });
    return out;
  }
  if (mode === 'maker') {
    var by = {}, keys = [];
    list.forEach(function (r) { var k = (info.makerOf && info.makerOf(r.e)) || ''; if (!by[k]) { by[k] = []; keys.push(k); } by[k].push(r); });
    return keys.map(function (k) { return { key: k, name: k || 'Producer not known', status: '', items: by[k] }; })
      .sort(function (a, b) { return (!a.key) - (!b.key) || b.items.length - a.items.length || a.name.localeCompare(b.name); });
  }
  return [{ key: '', name: '', status: '', items: list }];
}

if (typeof module === 'object' && module.exports) module.exports = { GONE: GONE, STATES: STATES, records: records, fromLegacy: fromLegacy, migrate: migrate, summary: summary, matches: matches, csvRows: csvRows, groupList: groupList };
if (typeof window === 'undefined') return;

/* ---------- app ---------- */
var A = window.CollectionApp;
if (!A) return;
var esc = A.esc, money = A.money;
var V = { q: '', st: 'on', loc: '', sort: 'name', group: (function () { try { return localStorage.getItem('collection.shelf.group') || ''; } catch (e) { return ''; } })() };
function SY() { return window.CollectionSync; }
function readOnly() { var s = SY(); return !!(s && s.signedIn() && !s.photos.can()); }
function myName() { var s = SY(); return (s && s.myName && s.myName()) || ''; }
function shelf() { var U = A.getU(); return U.shelf || (U.shelf = {}); }
function nameOf(id) { var b = A.bottle(id); return b ? b.name : id; }

/* ----- migration: after the first sync (so the household's other members are known), or at once when not signed in ----- */
var migrated = false;
function runMigrate(peers) {
  if (!A.ready() || readOnly()) return;
  var U = A.getU();
  if (migrate(U, peers || [], { today: A.today(), me: myName(), nameOf: nameOf })) {
    A.save();
    if (!migrated) A.toast('Your bottles are now on the Shelf. Add details there anytime.');
    var dl = document.getElementById('dlg'), ae = document.activeElement;
    if ((dl && dl.open) || (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) { if (A.later) A.later(); } else A.render();
  }
  migrated = true;
}
window.addEventListener('collection:synced', function () { var s = SY(); runMigrate(s && s.peers ? s.peers() : []); });
setTimeout(function wait() {
  if (!A.ready()) { setTimeout(wait, 500); return; }
  var s = SY();
  if (!s || !s.signedIn()) runMigrate([]);
}, 5000);

/* ----- Have / add ----- */
/* what a label photo read for this bottle (batch, bottle number, proof, barrel, store pick, size) goes onto the new record */
function fromLabel(L) {
  var o = {}; if (!L) return o;
  if (L.batch) o.batch = String(L.batch);
  if (L.bottle_no) o.bno = String(L.bottle_no);
  if (L.barrel) o.barrel = String(L.barrel);
  if (L.store_pick) o.pick = String(L.store_pick);
  if (num(parseFloat(L.proof)) != null) o.proof = parseFloat(L.proof);
  var sz = /([\d.]+)\s*(ml|l|liter|litre)\b/i.exec(L.size || '');
  if (sz) o.size = Math.round(parseFloat(sz[1]) * (/^m/i.test(sz[2]) ? 1 : 1000));
  return o;
}
function add(id, extra) {
  A.adopt(id);
  var sh = window.CollectionShop, lab = fromLabel(sh && sh.labelFor ? sh.labelFor(id) : null);
  var r = Object.assign({ id: newId(), e: id, name: nameOf(id), st: 'sealed', acq: A.today(), size: 750, by: myName(), at: A.today() }, lab, extra || {});
  if (Object.keys(lab).length) r.fromLabel = true;
  shelf()[r.id] = r;
  var wanted = A.mine(id) === 'want';
  if (wanted) A.setMine(id, '');
  A.save();
  return { r: r, wanted: wanted };
}
function have(id) {
  if (readOnly()) { A.toast('Your household role is read-only.'); return; }
  if (A.shelfOf(id).n) { location.hash = '#/shelf/e/' + encodeURIComponent(id); return; }
  var x = add(id);
  A.render();
  A.toast((x.wanted ? 'On your shelf, and off your wishlist' : 'Added to your shelf') + (x.r.fromLabel ? '. Label details filled in' : ''));
}

/* ----- the Shelf view ----- */
function statusLine(r) {
  if (r.st === 'gone') { var g = r.gone || {}; return '<span class="tag">' + esc(g.why || 'Left the shelf') + (g.on ? ' ' + esc(g.on) : '') + '</span>'; }
  if (r.st === 'open') return '<span class="tag want">Open' + (r.fill != null ? ' \u00b7 ' + esc(r.fill) + '% full' : '') + '</span>';
  return '<span class="tag good">Sealed</span>';
}
function rowHtml(r) {
  var bits = [r.loc, r.pick ? 'Pick: ' + r.pick : '', r.barrel ? 'Barrel ' + r.barrel : '', r.batch ? 'Batch ' + r.batch : '', r.bno ? 'Bottle #' + r.bno : '', r.proof ? r.proof + ' proof' : ''].filter(Boolean);
  var buy = [r.acq, r.src, r.cost != null ? 'paid ' + money(r.cost) : '', r.val != null ? 'value ' + money(r.val) : ''].filter(Boolean);
  var ph = r.ph || {}, nph = (ph.label ? 1 : 0) + (ph.receipt ? 1 : 0);
  return '<button type="button" class="shrow" data-act="sh-edit" data-sid="' + esc(r.id) + '"><div class="nm">' + esc(r.name) + ' ' + statusLine(r) + (nph ? '<span class="tag">' + nph + ' photo' + (nph > 1 ? 's' : '') + '</span>' : '') + '</div>' +
    (bits.length ? '<div class="meta">' + esc(bits.join(' \u00b7 ')) + '</div>' : '') + (buy.length ? '<div class="meta">' + esc(buy.join(' \u00b7 ')) + '</div>' : '') +
    (r.st === 'open' && r.fill != null ? '<div class="shfill"><i style="width:' + Math.max(0, Math.min(100, Number(r.fill))) + '%"></i></div>' : '') + '</button>';
}
function sortList(list) {
  var k = V.sort;
  return list.sort(function (a, b) {
    if (k === 'newest') return String(b.acq || b.at || '').localeCompare(String(a.acq || a.at || '')) || a.name.localeCompare(b.name);
    if (k === 'loc') return String(a.loc || '\uffff').localeCompare(String(b.loc || '\uffff')) || a.name.localeCompare(b.name);
    if (k === 'value') return (Number(b.val) || 0) - (Number(a.val) || 0) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name) || String(a.acq || '').localeCompare(String(b.acq || ''));
  });
}
function chips(list, cur) {
  return '<div class="chips">' + list.map(function (x) { return '<button class="chip' + (cur === x[0] ? ' on' : '') + '" data-act="sh-flt" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
}
function viewShelf(p) {
  A.setNav('shelf');
  if (p[2] === 'scan') return invView();
  if (p[2] === 'insights' && window.CollectionInsights) return window.CollectionInsights.view();
  if (p[2] === 'reviews' && window.CollectionReviews) return window.CollectionReviews.view();
  var e = p[2] === 'e' ? decodeURIComponent(p[3] || '') : '';
  var all = records(shelf()), s = summary(all), ro = readOnly();
  var acc = all.filter(function (r) { var b = r.st !== 'gone' && A.bottle(r.e); return b && b.cat === 'accessory'; }).length;
  var h = '<h1>Shelf</h1>';
  if (!shelf()._on) h += '<p class="muted small">Setting up your shelf from your Have list\u2026</p>';
  h += '<div class="stats">' +
    '<div class="card stat">' + (s.n - acc) + '<small>bottles on the shelf' + (acc ? ' + ' + acc + ' stopper' + (acc > 1 ? 's' : '') : '') + '</small></div>' +
    '<div class="card stat">' + s.open + '<small>open \u00b7 ' + Math.max(0, s.sealed - acc) + ' sealed</small></div>' +
    '<div class="card stat">' + (s.paid ? money(Math.round(s.paid)) : '\u2014') + '<small>paid, all-in</small></div>' +
    '<div class="card stat">' + (s.valued ? money(Math.round(s.value)) : '\u2014') + '<small>' + (s.valued ? 'replacement value (' + s.valued + ' of ' + s.n + ')' : 'replacement value') + '</small></div></div>';
  if (!e && window.CollectionInsights) h += window.CollectionInsights.teaser();
  if (e) {
    h += '<div class="card"><div class="row spread"><div><div class="crumb"><a href="#/shelf">\u2190 Whole shelf</a></div><b>' + esc(nameOf(e)) + '</b></div>' +
      '<div class="row">' + (ro ? '' : '<button class="primary" data-act="sh-another" data-b="' + esc(e) + '">+ Add another</button>') + '<a class="btn" href="#/bottles/' + esc(encodeURIComponent(e)) + '">Bottle card</a></div></div></div>';
  }
  h += '<div class="row" style="margin-top:.6rem"><input id="shq" placeholder="Search the shelf: name, location, pick, batch, laser code" value="' + esc(V.q) + '" style="max-width:360px">' +
    (ro ? '' : '<button class="primary" data-act="sh-new">+ Add bottle</button><a class="btn" href="#/shelf/scan">Scan my collection</a>') + '<a class="btn" href="#/shelf/reviews">Claude\'s reviews</a><button data-act="sh-csv">Export shelf (CSV)</button></div>';
  h += chips([['on', 'On the shelf'], ['sealed', 'Sealed'], ['open', 'Open'], ['gone', 'Left the shelf'], ['all', 'All']], V.st);
  var locs = Object.keys(all.reduce(function (o, r) { if (r.loc) o[r.loc] = 1; return o; }, {})).sort();
  h += '<div class="row small"><label style="margin:0">Location <select id="shloc"><option value="">Any</option>' + locs.map(function (l) { return '<option' + (l === V.loc ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select></label>' +
    '<label style="margin:0">Group <select id="shgroup">' + [['', 'None'], ['coll', 'Collection'], ['maker', 'Distillery']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === V.group ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
    '<label style="margin:0">Sort <select id="shsort">' + [['name', 'Name'], ['newest', 'Newest'], ['loc', 'Location'], ['value', 'Value']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === V.sort ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label></div>';
  h += '<div id="shlist">' + listHtml(e) + '</div>';
  return h;
}
function listHtml(e) {
  var all = records(shelf()), list = sortList(all.filter(function (r) { return matches(r, { e: e, st: V.st, loc: V.loc, q: V.q }); }));
  if (!all.length) return '<div class="empty" style="margin-top:1rem">No bottles yet. Tap <b>Have</b> on any bottle, or <b>+ Add bottle</b> above.</div>';
  if (!list.length) return '<div class="empty" style="margin-top:1rem">Nothing matches.' + (V.st !== 'all' ? ' Try <b>All</b>.' : '') + '</div>';
  if (!V.group) return '<p class="muted small">' + list.length + ' shown</p>' + list.map(rowHtml).join('');
  var ci = collInfo(), cmap = {}; ci.forEach(function (c) { cmap[c.id] = c; });
  var gs = groupList(list, V.group, { colls: ci, makerOf: makerOf });
  return '<p class="muted small">' + list.length + ' shown in ' + gs.length + ' group' + (gs.length === 1 ? '' : 's') + (V.group === 'coll' ? '. A bottle in more than one collection shows under each.' : '') + '</p>' +
    gs.map(function (g) {
      var head = esc(g.name), sub = g.items.length + ' on the shelf';
      if (V.group === 'coll' && g.key) {
        var goal = cmap[g.key] && cmap[g.key].goal;
        head = '<a href="#/c/' + esc(encodeURIComponent(g.key)) + '">' + esc(g.name) + '</a>' + (g.status ? ' <span class="tag' + (g.status === 'Active' ? ' good' : '') + '">' + esc(g.status) + '</span>' : '');
        if (goal && goal.ids && goal.ids.length) {
          var have = goal.ids.filter(function (id) { return A.shelfOf(id).n > 0; }).length;
          sub += ' \u00b7 ' + esc(goal.label || 'Goal') + ': ' + have + ' of ' + goal.ids.length + (have === goal.ids.length ? ' \u2713' : '');
        }
      }
      return '<details class="shgd" open><summary><span class="shgh">' + head + '</span><span class="muted small">' + sub + '</span></summary>' + g.items.map(rowHtml).join('') + '</details>';
    }).join('');
}
function collInfo() {
  return A.colls().map(function (c) { return { id: c.id, name: c.name, status: A.status(c), goal: A.goalsOf(c)[0] || null, ids: A.items(c).map(function (i) { return i.bid; }) }; });
}
function makerOf(id) { var g = A.guide(id), b = A.bottle(id) || {}; return (g && g.p) || b.producer || b.brand || ''; }
A.view('shelf', viewShelf);

/* ----- pick a bottle to add ----- */
function pickDlg() {
  A.dialog('<h3>Add a bottle to the shelf</h3><input id="shpq" placeholder="Search for the bottle" autocomplete="off"><div class="results" id="shpres"></div>' +
    '<div class="dlgbtns"><button data-act="close">Cancel</button></div>');
  fillPick('');
  A.loadCola(function () { var x = document.getElementById('shpq'); if (x) fillPick(x.value); });
  setTimeout(function () { var x = document.getElementById('shpq'); if (x) x.focus(); }, 50);
}
function fillPick(q) {
  var words = q.toLowerCase().split(/\s+/).filter(Boolean), out = document.getElementById('shpres'); if (!out) return;
  if (!words.length) { out.innerHTML = '<p class="muted small">Type a few letters of the name.</p>'; return; }
  var seen = {}, list = [];
  A.allBottles().forEach(function (b) { if (seen[b.id]) return; var hay = A.hayOf(b); if (words.every(function (w) { return hay.indexOf(w) >= 0; })) { seen[b.id] = 1; list.push(b); } });
  list.sort(function (a, b) { return (a.src === 'cola') - (b.src === 'cola') || a.name.localeCompare(b.name); });
  out.innerHTML = list.slice(0, 30).map(function (b) {
    var x = A.shelfOf(b.id);
    return '<div class="res"><div><span class="nm">' + esc(b.name) + '</span>' + (x.n ? '<span class="tag good">' + x.n + ' on shelf</span>' : '') + '<div class="meta">' + esc(A.meta(b)) + '</div></div><button data-act="sh-pick" data-b="' + esc(b.id) + '">Add</button></div>';
  }).join('') + (list.length > 30 ? '<p class="muted small">Showing 30 of ' + list.length.toLocaleString() + '. Type more to narrow.</p>' : '') || '<div class="empty">No matches. Create it from a collection with <b>New bottle</b> first.</div>';
}

/* ----- edit one bottle ----- */
function opt(v, cur, label) { return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(label || v) + '</option>'; }
function inp(name, label, val, attrs) { return '<div><label>' + label + '</label><input name="' + name + '" value="' + esc(val == null ? '' : val) + '"' + (attrs || '') + '></div>'; }
function photoSlot(r, k, label) {
  var ph = (r.ph || {})[k], s = SY(), can = s && s.photos && s.photos.can() && !readOnly();
  var h = '<div class="shph" id="shph-' + k + '"><div class="small"><b>' + label + '</b></div>';
  if (ph) h += '<a target="_blank" rel="noopener" data-phlink="' + esc(ph) + '"><img data-ph="' + esc(ph) + '" alt="' + label + '"></a>' + (can ? '<button type="button" class="ghost danger small" data-act="sh-phrm" data-sid="' + esc(r.id) + '" data-k="' + k + '">Remove</button>' : '');
  else if (can) h += '<label class="btn small" style="margin:0;cursor:pointer">Add photo<input type="file" accept="image/*" hidden data-shph="' + k + '" data-sid="' + esc(r.id) + '"></label>';
  else h += '<p class="muted small">' + (s && s.signedIn() ? 'Read-only.' : 'Sign in to add photos. They are kept privately for your household.') + '</p>';
  return h + '</div>';
}
function editDlg(sid) {
  var r = shelf()[sid]; if (!r) return;
  var g = r.gone || {}, ro = readOnly(), locs = {};
  records(shelf()).forEach(function (x) { if (x.loc) locs[x.loc] = 1; });
  var h = '<form data-form="shelf" data-sid="' + esc(sid) + '"><h3>' + esc(r.name) + '</h3><div class="meta">' + esc([r.by ? 'Added by ' + r.by + (r.at ? ', ' + r.at : '') : '', r.migrated ? 'moved from your Have list' : ''].filter(Boolean).join(' \u00b7 ')) + '</div>' +
    '<div class="f2"><div><label>Status</label><select name="st" id="shst">' + opt('sealed', r.st, 'Sealed') + opt('open', r.st, 'Open') + opt('gone', r.st, 'Left the shelf') + '</select></div>' +
    '<div><label>Location (shelf, cabinet, room)</label><input name="loc" list="shlocs" value="' + esc(r.loc || '') + '"><datalist id="shlocs">' + Object.keys(locs).sort().map(function (l) { return '<option value="' + esc(l) + '">'; }).join('') + '</datalist></div></div>' +
    '<div class="f2 shopen"' + (r.st === 'open' ? '' : ' hidden') + '>' + inp('fill', 'Fill level (% left)', r.fill, ' type="number" min="0" max="100" step="5"') + inp('opened', 'Opened on', r.opened, ' type="date"') + '</div>' +
    '<div class="shgone"' + (r.st === 'gone' ? '' : ' hidden') + '><div class="f2"><div><label>Why it left</label><select name="why">' + GONE.map(function (x) { return opt(x, g.why || 'Finished'); }).join('') + '</select></div>' + inp('goneon', 'When', g.on || A.today(), ' type="date"') + '</div>' +
    '<label>Note (who it went to, what happened)</label><input name="gonenote" value="' + esc(g.note || '') + '"></div>' +
    '<h3 style="margin-top:1rem">This bottle</h3><div class="f2">' + inp('pick', 'Store pick / private barrel (name or store)', r.pick) + inp('barrel', 'Barrel number', r.barrel) +
    inp('batch', 'Batch or lot', r.batch) + inp('bno', 'Bottle number', r.bno) + inp('laser', 'Laser / bottling code', r.laser) + '<div></div>' + inp('proof', 'Proof (this bottle)', r.proof, ' type="number" step="0.1" min="0"') + inp('size', 'Size (ml)', r.size, ' type="number" min="0" step="5"') + '</div>' +
    '<h3 style="margin-top:1rem">Purchase</h3><div class="f2">' + inp('acq', 'Date acquired', r.acq, ' type="date"') + inp('src', 'Bought from (store, lottery, gift)', r.src) +
    inp('cost', 'Paid, all-in ($)', r.cost, ' type="number" min="0" step="0.01" inputmode="decimal"') + '<div></div>' +
    inp('val', 'Replacement value ($)', r.val, ' type="number" min="0" step="1" inputmode="decimal"') + inp('valOn', 'Value as of', r.valOn, ' type="date"') + '</div>' +
    '<p class="muted small">Replacement value is what it would cost to replace (for insurance). Ohio does not allow private resale.</p>' +
    '<h3 style="margin-top:1rem">Photos</h3><div class="shphs">' + photoSlot(r, 'label', 'Front label') + photoSlot(r, 'receipt', 'Receipt') + '</div>' +
    '<label>Notes</label><textarea name="notes">' + esc(r.notes || '') + '</textarea>' +
    '<div class="dlgbtns">' + (ro ? '<button type="button" data-act="close">Close</button>' : '<button type="button" class="danger" data-act="sh-del" data-sid="' + esc(sid) + '">Delete record</button><button type="button" data-act="close">Cancel</button><button class="primary" type="submit">Save</button>') + '</div></form>';
  A.dialog(h);
  if (ro) Array.prototype.forEach.call(document.querySelectorAll('#dlg input,#dlg select,#dlg textarea'), function (x) { if (!x.hidden) x.disabled = true; });
  loadThumbs();
}
function loadThumbs() {
  var s = SY(); if (!s || !s.photos || !s.photos.signedIn()) return;
  Array.prototype.forEach.call(document.querySelectorAll('#dlg img[data-ph]'), function (img) {
    s.photos.url(img.dataset.ph).then(function (u) { img.src = u; var a = img.closest('a'); if (a) a.href = u; }).catch(function () { img.alt = 'Photo unavailable'; });
  });
}
function refreshSlot(r, k) {
  var el = document.getElementById('shph-' + k); if (!el) return;
  el.outerHTML = photoSlot(r, k, k === 'label' ? 'Front label' : 'Receipt'); loadThumbs();
}
function shrink(file) {
  return new Promise(function (res, rej) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      URL.revokeObjectURL(url);
      var w = img.naturalWidth, h = img.naturalHeight;
      function go(k, q) {
        var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) {
          if (!b) { rej(new Error('Could not read that photo.')); return; }
          if (b.size > 230000 && q > 0.5) { go(k, q - 0.1); return; }
          if (b.size > 230000 && k > 0.3) { go(k * 0.8, 0.72); return; }
          res(b);
        }, 'image/jpeg', q);
      }
      go(Math.min(1, 1400 / Math.max(w, h)), 0.78);
    };
    img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Could not read that photo. Try a JPEG or a screenshot.')); };
    img.src = url;
  });
}
async function setPhoto(sid, k, file) {
  var r = shelf()[sid], s = SY(); if (!r || !s) return;
  var el = document.getElementById('shph-' + k); if (el) el.insertAdjacentHTML('beforeend', '<p class="muted small">Uploading\u2026</p>');
  try {
    var blob = await shrink(file), path = await s.photos.upload(sid, k, blob), old = (r.ph || {})[k];
    r = shelf()[sid]; if (!r) { s.photos.remove([path]).catch(function () {}); return; }
    r.ph = Object.assign({}, r.ph); r.ph[k] = path; A.save();
    if (old) s.photos.remove([old]).catch(function () {});
    refreshSlot(r, k); A.toast('Photo saved');
  } catch (e) { A.toast((e && e.message) || 'Upload failed'); refreshSlot(r, k); }
}

/* ----- events ----- */
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act]'); if (!t) return;
  var a = t.dataset.act;
  if (a === 'sh-add' || a === 'sh-another' || a === 'sh-pick') {
    ev.preventDefault();
    if (readOnly()) return;
    var x = add(t.dataset.b);
    A.render(); editDlg(x.r.id);
    if (x.wanted) A.toast('Off your wishlist: you have it now');
  } else if (a === 'sh-new') pickDlg();
  else if (a === 'sh-edit') editDlg(t.dataset.sid);
  else if (a === 'sh-flt') { V.st = t.dataset.v; A.render(); }
  else if (a === 'sh-csv') {
    var blob = new Blob([csvRows(sortList(records(shelf())))], { type: 'text/csv' }), u = URL.createObjectURL(blob), l = document.createElement('a');
    l.href = u; l.download = 'shelf-' + A.today() + '.csv'; document.body.appendChild(l); l.click(); setTimeout(function () { URL.revokeObjectURL(u); l.remove(); }, 500);
  } else if (a === 'sh-del') {
    var r = shelf()[t.dataset.sid]; if (!r) return;
    if (!confirm('Delete this record for good? To keep its history, set Status to "Left the shelf" instead.')) return;
    var ph = r.ph || {}, s = SY();
    delete shelf()[t.dataset.sid]; A.save(); A.closeDialog(); A.render(); A.toast('Deleted');
    if (s && s.photos && (ph.label || ph.receipt)) s.photos.remove([ph.label, ph.receipt]).catch(function () {});
  } else if (a === 'sh-phrm') {
    var r2 = shelf()[t.dataset.sid], k = t.dataset.k, s2 = SY(); if (!r2 || !r2.ph || !confirm('Remove this photo?')) return;
    var old = r2.ph[k]; r2.ph = Object.assign({}, r2.ph); delete r2.ph[k]; A.save(); refreshSlot(r2, k);
    if (s2 && old) s2.photos.remove([old]).catch(function () {});
  }
});
document.addEventListener('submit', function (ev) {
  var f = ev.target.closest('form[data-form="shelf"]'); if (!f) return;
  var r = shelf()[f.dataset.sid]; if (!r || readOnly()) return;
  function v(n) { var e = f.elements[n]; return e ? e.value.trim() : ''; }
  function setS(k, val) { if (val === '' || val == null) delete r[k]; else r[k] = val; }
  function setN(k, val) { var n = num(val); if (n == null) delete r[k]; else r[k] = n; }
  r.st = STATES[v('st')] ? v('st') : 'sealed';
  ['loc', 'pick', 'barrel', 'batch', 'bno', 'laser', 'acq', 'src', 'valOn', 'notes'].forEach(function (k) { setS(k, v(k)); });
  ['proof', 'size', 'cost', 'val'].forEach(function (k) { setN(k, v(k)); });
  if (r.st === 'open') { setN('fill', v('fill')); if (r.fill != null) r.fill = Math.max(0, Math.min(100, r.fill)); setS('opened', v('opened') || A.today()); }
  else if (r.st === 'sealed') { delete r.fill; delete r.opened; }
  if (r.st === 'gone') { var g = { why: GONE.indexOf(v('why')) >= 0 ? v('why') : 'Finished', on: v('goneon') || A.today() }; if (v('gonenote')) g.note = v('gonenote'); r.gone = g; }
  else delete r.gone;
  if (r.val != null && !r.valOn) r.valOn = A.today();
  A.save(); A.closeDialog(); A.render(); A.toast('Saved');
});
document.addEventListener('change', function (ev) {
  var t = ev.target;
  if (t.id === 'shst') {
    var o = document.querySelector('#dlg .shopen'), g = document.querySelector('#dlg .shgone');
    if (o) o.hidden = t.value !== 'open'; if (g) g.hidden = t.value !== 'gone';
  } else if (t.id === 'shloc') { V.loc = t.value; paintList(); }
  else if (t.id === 'shsort') { V.sort = t.value; paintList(); }
  else if (t.id === 'shgroup') { V.group = t.value; try { localStorage.setItem('collection.shelf.group', V.group); } catch (e) {} paintList(); }
  else if (t.dataset && t.dataset.shph && t.files && t.files[0]) setPhoto(t.dataset.sid, t.dataset.shph, t.files[0]);
});
document.addEventListener('input', function (ev) {
  var t = ev.target;
  if (t.id === 'shq') { V.q = t.value; paintList(); }
  else if (t.id === 'shpq') fillPick(t.value);
});
function paintList() {
  var el = document.getElementById('shlist'); if (!el) return;
  var p = (location.hash.slice(1) || '/').split('/');
  el.innerHTML = listHtml(p[2] === 'e' ? decodeURIComponent(p[3] || '') : '');
}


/* ---------- Scan my collection (inventory mode): scan bottle after bottle straight onto the Shelf, no analysis ----------
   Barcode first (free, and instant once a barcode has been linked); a label photo when the barcode is unknown.
   A bottle whose expression is already on the Shelf (for example moved from the old Have list) is asked about once:
   "that one" updates the existing record (location, label details), "another" adds a second bottle. */
var LKEY = 'collection.inv.loc';
var IV = { loc: '', list: [], seen: {}, cur: null };
try { IV.loc = localStorage.getItem(LKEY) || ''; } catch (e) {}
function CS() { return window.CollectionShop; }
function colaP() { return new Promise(function (r) { if (A.colaReady()) r(); else A.loadCola(r); }); }
function paint() { if (/^#\/shelf\/scan/.test(location.hash)) A.render(); else location.hash = '#/shelf/scan'; }
function scanNext(mode, side) { if (window.CollectionScan) window.CollectionScan.open({ inventory: true, mode: mode || 'barcode', side: !!side }); }
function invView() {
  var ro = readOnly(), c = IV.cur, h = '<div class="crumb"><a href="#/shelf">\u2190 Shelf</a></div><h1>Scan my collection</h1>';
  if (ro) return h + '<p class="muted">Your household role is read-only.</p>';
  var locs = {}; records(shelf()).forEach(function (x) { if (x.loc) locs[x.loc] = 1; });
  h += '<p class="muted small">Scan each bottle\'s barcode; it goes straight onto the Shelf. No verdicts or analysis here. If a barcode isn\'t known yet, take a photo of the front label instead.</p>' +
    '<div class="card"><label style="margin-top:0">Where are these bottles? (optional)</label><input id="ivloc" list="ivlocs" value="' + esc(IV.loc) + '" placeholder="e.g. Basement cabinet"><datalist id="ivlocs">' +
    Object.keys(locs).sort().map(function (l) { return '<option value="' + esc(l) + '">'; }).join('') + '</datalist>' +
    '<div class="row" style="margin-top:.7rem"><button class="primary big" data-act="iv-scan">Scan a bottle</button><button data-act="iv-label">Label photo</button></div></div>';
  if (c) h += '<div class="card ivcur">' + curHtml(c) + '</div>';
  if (IV.list.length) {
    h += '<h2>This session: ' + IV.list.length + '</h2>' + IV.list.slice().reverse().map(function (x) {
      var r = shelf()[x.rid];
      return '<div class="res"><div><span class="nm">' + esc(x.name) + '</span>' + (x.updated ? '<span class="tag">checked off</span>' : '<span class="tag good">added</span>') +
        (r ? '<div class="meta">' + esc([r.loc, r.batch ? 'Batch ' + r.batch : '', r.bno ? 'Bottle #' + r.bno : '', r.proof ? r.proof + ' proof' : ''].filter(Boolean).join(' \u00b7 ')) + '</div>' : '<div class="meta">undone</div>') + '</div>' +
        (r && !x.undone ? '<button class="ghost small" data-act="iv-undo" data-sid="' + esc(x.rid) + '">Undo</button>' : '') + '</div>';
    }).join('');
    h += '<p style="margin-top:1rem"><a class="btn" href="#/shelf">Done: view the Shelf</a></p>';
  }
  return h;
}
function curHtml(c) {
  if (c.state === 'looking') return '<div class="aiload"><span class="dots"><i></i><i></i><i></i></span> ' + (c.kind === 'label' ? 'Reading the label' + (c.photos && c.photos.length > 1 ? ' from ' + c.photos.length + ' photos' : '') : 'Looking up barcode ' + esc(c.upc)) + '\u2026</div>';
  if (c.state === 'err') return '<p>' + esc(c.msg) + '</p><div class="row"><button data-act="iv-label">Try a label photo</button><button class="ghost" data-act="iv-clear">Skip</button></div>';
  if (c.state === 'added') return '<p><b>\u2713 ' + (c.updated ? 'Checked off' : 'Added') + ':</b> ' + esc(c.name) + '</p><div class="row"><button class="primary" data-act="iv-scan">Scan next bottle</button></div>';
  if (c.state === 'dupe') {
    var n = c.existing.length;
    return '<p><b>' + esc(nameOf(c.id)) + '</b> is already on your Shelf' + (n > 1 ? ' (' + n + ' bottles)' : '') + '. Is this that bottle, or another one?</p>' +
      '<div class="row"><button class="primary" data-act="iv-same" data-sid="' + esc(c.existing[0]) + '">That bottle</button><button data-act="iv-another">Another bottle</button></div>';
  }
  /* pick */
  var h = '', L = c.label, ln = L && CS() ? CS().labelLine(L) : '';
  if (c.kind === 'label') h += '<p style="margin:0">Read: <b>' + esc(c.title) + '</b></p>' + (ln ? '<div class="lchips">' + ln.split(' \u00b7 ').map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>' : '');
  else h += '<p style="margin:0">Barcode ' + esc(c.upc) + (c.title ? ': looks like <b>' + esc(c.title) + '</b>' : ' isn\'t known yet.') + '</p>';
  if (c.kind === 'label' && L.more && c.photos.length < 3) h += '<div class="card tip"><b>Part of the label is out of view.</b> Batch and bottle numbers are often on the side.<div class="row" style="margin-top:.5rem"><button class="primary" data-act="iv-side">Add side photo</button></div></div>';
  if (c.exact && c.exact.length === 1) h += '<p class="small" style="margin-top:.6rem"><b>Found:</b></p>' + pickRow(c.exact[0], 'Add to shelf');
  else if (c.kind === 'label') h += '<div class="row" style="margin-top:.6rem"><button class="primary" data-act="iv-new">Add \u201c' + esc(c.title) + '\u201d</button></div>';
  var rest = (c.cands || []).filter(function (id) { return !(c.exact && c.exact.length === 1 && c.exact[0] === id); });
  if (rest.length) h += '<p class="small" style="margin-top:.6rem">' + (c.exact && c.exact.length === 1 ? 'Or one of these:' : 'Tap the right bottle:') + '</p>' + rest.map(function (id) { return pickRow(id, 'This one'); }).join('');
  h += '<p class="small" style="margin-top:.6rem">Not listed? Search:</p><input id="ivq" placeholder="Type the bottle name" autocomplete="off"><div id="ivres"></div>';
  if (c.kind !== 'label') h += '<div class="row" style="margin-top:.6rem"><button data-act="iv-label">Take a label photo instead</button></div>';
  return h + '<p style="margin-top:.6rem"><button class="ghost small" data-act="iv-clear">Skip this bottle</button></p>';
}
function pickRow(id, btn) {
  var b = A.bottle(id); if (!b) return '';
  var x = A.shelfOf(id);
  return '<div class="res"><div><span class="nm">' + esc(b.name) + '</span>' + (x.n ? '<span class="tag good">' + x.n + ' on shelf</span>' : '') + '<div class="meta">' + esc(A.meta(b)) + '</div></div><button data-act="iv-pick" data-b="' + esc(id) + '">' + btn + '</button></div>';
}
function fillIvq(q) {
  var out = document.getElementById('ivres'), words = q.toLowerCase().split(/\s+/).filter(Boolean); if (!out) return;
  if (!words.length) { out.innerHTML = ''; return; }
  var seen = {}, list = [];
  A.allBottles().forEach(function (b) { if (seen[b.id]) return; var hay = A.hayOf(b); if (words.every(function (w) { return hay.indexOf(w) >= 0; })) { seen[b.id] = 1; list.push(b); } });
  list.sort(function (a, b) { return (a.src === 'cola') - (b.src === 'cola') || a.name.localeCompare(b.name); });
  out.innerHTML = list.slice(0, 12).map(function (b) { return pickRow(b.id, 'This one'); }).join('') || '<p class="muted small">No matches.</p>';
}
/* a bottle was identified: check it off against the Shelf, or add it */
function identified(id, L) {
  var c = IV.cur; A.adopt(id);
  var existing = records(shelf()).filter(function (r) { return r.e === id && r.st !== 'gone' && !IV.seen[r.id] && r.checked !== A.today(); }).map(function (r) { return r.id; });
  c.id = id; c.L = L || null;
  if (existing.length) { c.state = 'dupe'; c.existing = existing; return paint(); }
  commit(null);
}
function commit(rid) {
  var c = IV.cur, L = c.L, lab = fromLabel(L), r, updated = false;
  if (rid && shelf()[rid]) {
    r = shelf()[rid]; updated = true;
    if (IV.loc) r.loc = IV.loc;
    Object.keys(lab).forEach(function (k) { if (r[k] == null || r[k] === '') r[k] = lab[k]; });
    r.checked = A.today(); A.save();
  } else {
    var extra = Object.assign({}, lab); if (IV.loc) extra.loc = IV.loc;
    r = add(c.id, extra).r; r.checked = A.today(); if (Object.keys(lab).length) r.fromLabel = true; A.save();
  }
  IV.seen[r.id] = 1;
  IV.list.push({ rid: r.id, name: r.name, updated: updated });
  /* remember a barcode the household picked by hand, for everyone's next scan */
  var sy = SY();
  if (c.upc && c.picked && sy && sy.signedIn()) { var b = A.bottle(c.id); if (b) sy.identify({ action: 'save', upc: c.upc, bottle_id: c.id, name: b.name, brand: b.brand || '', title: c.title || '' }); }
  IV.cur = { state: 'added', name: r.name, updated: updated };
  paint();
}
async function invBarcode(code) {
  var c = IV.cur = { kind: 'upc', upc: String(code).replace(/\D/g, ''), state: 'looking' }; paint();
  var sy = SY();
  if (!sy || !sy.signedIn()) { c.state = 'err'; c.msg = 'Sign in (top right) to look up barcodes.'; return paint(); }
  var r = await sy.identify({ action: 'lookup', upc: c.upc });
  if (IV.cur !== c) return;
  if (r.status !== 200) { c.state = 'err'; c.msg = 'That barcode lookup failed.'; return paint(); }
  var d = r.data || {}; if (d.upc) c.upc = d.upc;
  await colaP(); if (IV.cur !== c) return;
  if (d.known && A.bottle(d.known.bottle_id)) return identified(d.known.bottle_id, null);
  c.title = (d.titles || [])[0] || (d.known && d.known.name) || '';
  c.cands = c.title && CS() ? CS().scanCands(c.title) : [];
  c.state = 'pick'; paint();
}
async function invLabel(data, opts) {
  var prev = opts && opts.add && IV.cur && IV.cur.kind === 'label' ? IV.cur : null;
  var photos = (prev ? prev.photos.concat([data]) : [data]).slice(0, 3);
  var c = IV.cur = { kind: 'label', state: 'looking', photos: photos, upc: prev ? prev.upc : (IV.cur && IV.cur.kind === 'upc' ? IV.cur.upc : '') }; paint();
  var sy = SY();
  if (!sy || !sy.signedIn()) { c.state = 'err'; c.msg = 'Sign in (top right) to read labels.'; return paint(); }
  var r = await sy.identify({ action: 'label', images: photos });
  if (IV.cur !== c) return;
  var L = r.status === 200 && r.data ? r.data.label : null;
  if (!L) { c.state = 'err'; c.msg = r.data && r.data.error === 'limit' ? 'Today\'s limit for label reads is used up. Scan barcodes or search by name.' : 'Couldn\'t read that label. Try again closer, straight on.'; return paint(); }
  if (!L.found) { c.state = 'err'; c.msg = 'Couldn\'t read that label. ' + (L.other || ''); return paint(); }
  c.label = L; c.title = L.full_name || ((L.brand ? L.brand + ' ' : '') + L.name);
  await colaP(); if (IV.cur !== c) return;
  if (opts && opts.upcP && !c.upc) { try { var u = await opts.upcP; if (u) c.upc = u; } catch (e) {} }   /* barcode seen in the photo */
  /* one photo is enough: Claude picks from the catalog when the name alone isn't decisive; a side photo is only for batch/bottle no. */
  var res = await CS().resolveLabel(L); if (IV.cur !== c) return;
  c.cands = res.cands; c.exact = res.id ? [res.id] : [];
  if (res.id) { c.picked = !!c.upc && res.how === 'exact'; return identified(res.id, L); }   /* a clear match also teaches the barcode; a Claude pick doesn't */
  c.state = 'pick'; paint();
}
document.addEventListener('click', function (ev) {
  var t = ev.target.closest('[data-act]'); if (!t) return;
  var a = t.dataset.act; if (a.slice(0, 3) !== 'iv-') return;
  if (a === 'iv-scan') scanNext('barcode');
  else if (a === 'iv-label') scanNext('label');
  else if (a === 'iv-side') scanNext('label', true);
  else if (a === 'iv-clear') { IV.cur = null; paint(); }
  else if (a === 'iv-pick') { if (IV.cur) { IV.cur.picked = true; identified(t.dataset.b, IV.cur.label || null); } }
  else if (a === 'iv-new') { var c = IV.cur; if (c && c.label) { var id = CS().newFromLabel(c.label, c.title); identified(id, c.label); } }
  else if (a === 'iv-same') commit(t.dataset.sid);
  else if (a === 'iv-another') commit(null);
  else if (a === 'iv-undo') {
    var x = IV.list.filter(function (y) { return y.rid === t.dataset.sid; })[0], r = shelf()[t.dataset.sid]; if (!x || !r) return;
    if (x.updated) { delete r.checked; A.toast('Un-checked (the bottle stays on the Shelf)'); }
    else { delete shelf()[t.dataset.sid]; A.toast('Removed'); }
    delete IV.seen[t.dataset.sid]; x.undone = true; A.save(); paint();
  }
});
document.addEventListener('input', function (ev) {
  if (ev.target.id === 'ivq') fillIvq(ev.target.value);
  else if (ev.target.id === 'ivloc') { IV.loc = ev.target.value.trim(); try { localStorage.setItem(LKEY, IV.loc); } catch (e) {} }
});

window.CollectionShelf = { have: have, add: add, edit: editDlg, invBarcode: invBarcode, invLabel: invLabel };
})();
