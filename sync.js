/* Login + household sync (Supabase). Optional: the app works offline without it.
   Per person (own rows only): Have/Want and bottle details.  Shared by the household: collection status/notes,
   and one row per custom bottle / custom collection / collection's extra items / collection's edits (household_items), budget.  Offline-first: localStorage stays the working copy. */
(function () {
'use strict';

/* ---------- pure helpers (also exported for tests) ---------- */
function canon(x) {
  if (x === undefined) return 'null';
  if (x === null || typeof x !== 'object') return JSON.stringify(x);
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
  return '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
}
/* three-way merge by key: local/cloud are {key: canonical-json}, shadow = what both sides agreed on last time.
   Cloud-only -> pull. Local-only -> push. Differ: changed locally since shadow -> local wins (push), else pull.
   Deletes use the shadow: a key the shadow had that is now missing on one side was deleted there.
     missing in cloud, local unchanged since shadow -> pullDel (delete locally)
     missing locally, cloud unchanged since shadow  -> pushDel (delete in the cloud)
     deleted on one side but edited on the other    -> the edit wins (the key is kept)
     no shadow entry -> absence just means "created on the other side" (old behaviour).
   opts.maxDelete: if more deletes than that would travel in one direction, they are undone instead (a cleared
   browser or a wiped cloud must not wipe the other side). */
function plan(local, shadow, cloud, opts) {
  var push = [], pull = [], pushDel = [], pullDel = [], next = {}, ids = {};
  Object.keys(local).concat(Object.keys(cloud)).forEach(function (k) { ids[k] = 1; });
  Object.keys(ids).forEach(function (k) {
    var l = local[k], c = cloud[k], sh = shadow[k];
    if (l === undefined && c === undefined) return;
    if (c === undefined) {
      if (sh !== undefined && l === sh) pullDel.push(k);
      else { push.push(k); next[k] = l; }
    } else if (l === undefined) {
      if (sh !== undefined && c === sh) pushDel.push(k);
      else { pull.push(k); next[k] = c; }
    }
    else if (l === c) { next[k] = c; }
    else if (l !== sh) { push.push(k); next[k] = l; }
    else { pull.push(k); next[k] = c; }
  });
  var max = opts && opts.maxDelete;
  if (max != null && pushDel.length > max) { pushDel.forEach(function (k) { pull.push(k); next[k] = cloud[k]; }); pushDel = []; }
  if (max != null && pullDel.length > max) { pullDel.forEach(function (k) { push.push(k); next[k] = local[k]; }); pullDel = []; }
  return { push: push, pull: pull, pushDel: pushDel, pullDel: pullDel, next: next };
}
/* friends are read-only on shared data: the cloud always wins and nothing is pushed. keep(key) marks local-only keys that
   stay on this device instead of being dropped (a friend's own adopted bottles). */
function planReadOnly(local, cloud, keep) {
  var pull = [], pullDel = [], next = {};
  Object.keys(cloud).forEach(function (k) { next[k] = cloud[k]; if (local[k] !== cloud[k]) pull.push(k); });
  Object.keys(local).forEach(function (k) { if (cloud[k] === undefined && !(keep && keep(k))) pullDel.push(k); });
  return { push: [], pull: pull, pushDel: [], pullDel: pullDel, next: next };
}
/* ---- shared items: one cloud row each (household_items: kind, item_id, data). Keys here are 'b:<id>' (custom bottle),
   'cc:<id>' (custom collection), 'x:<collId>' (a collection's extra bottles), 'e:<collId>' (a Handbook collection's edits),
   'budget', 's:<id>' (one physical bottle on the shelf; 's:_on' marks that the household switched to the shelf).
   Collection status/notes keep their own table and the key 'c:<id>'. ---- */
var KIND = { b: 'bottle', cc: 'coll', x: 'extra', e: 'edit', s: 'shelf' };
var PREFIX = { bottle: 'b', coll: 'cc', extra: 'x', edit: 'e', shelf: 's' };
function keyParts(k) {
  if (k === 'budget') return { kind: 'budget', id: 'budget' };
  var i = k.indexOf(':'); return { kind: KIND[k.slice(0, i)], id: k.slice(i + 1) };
}
function rowKey(kind, id) { return kind === 'budget' ? 'budget' : PREFIX[kind] ? PREFIX[kind] + ':' + id : null; }
function isItemKey(k) { return k !== undefined && k.slice(0, 2) !== 'c:'; }
function nonEmpty(o) { return o && typeof o === 'object' && Object.keys(o).length > 0; }
/* what this device holds, as {key: data}. hadBudget: the budget key is only sent once it has ever had a value. */
function sharedItems(U, hadBudget) {
  var o = {};
  (U.customBottles || []).forEach(function (b) { if (b && b.id) o['b:' + b.id] = b; });
  (U.customColls || []).forEach(function (c) { if (c && c.id) o['cc:' + c.id] = c; });
  Object.keys(U.extra || {}).forEach(function (c) { if ((U.extra[c] || []).length) o['x:' + c] = { v: U.extra[c] }; });
  Object.keys(U.cedits || {}).forEach(function (c) { if (nonEmpty(U.cedits[c])) o['e:' + c] = { v: U.cedits[c] }; });
  Object.keys(U.shelf || {}).forEach(function (id) { if (U.shelf[id] && typeof U.shelf[id] === 'object') o['s:' + id] = U.shelf[id]; });
  if (Number(U.budget) || hadBudget) o.budget = { v: Number(U.budget) || 0 };
  return o;
}
function putById(arr, item) {
  arr = (arr || []).slice(); for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === item.id) { arr[i] = item; return arr; }
  arr.push(item); return arr;
}
/* apply / remove one shared item on a (copied) U */
function applyItem(U, key, data) {
  var p = keyParts(key);
  if (p.kind === 'bottle') U.customBottles = putById(U.customBottles, data);
  else if (p.kind === 'coll') U.customColls = putById(U.customColls, data);
  else if (p.kind === 'extra') { U.extra = U.extra || {}; U.extra[p.id] = data.v; }
  else if (p.kind === 'edit') { U.cedits = U.cedits || {}; U.cedits[p.id] = data.v; }
  else if (p.kind === 'shelf') { U.shelf = Object.assign({}, U.shelf); U.shelf[p.id] = data; }
  else if (p.kind === 'budget') U.budget = Number(data.v) || 0;
}
function removeItem(U, key) {
  var p = keyParts(key);
  if (p.kind === 'bottle') U.customBottles = (U.customBottles || []).filter(function (b) { return b.id !== p.id; });
  else if (p.kind === 'coll') U.customColls = (U.customColls || []).filter(function (c) { return c.id !== p.id; });
  else if (p.kind === 'extra') { if (U.extra) delete U.extra[p.id]; }
  else if (p.kind === 'edit') { if (U.cedits) delete U.cedits[p.id]; }
  else if (p.kind === 'shelf') { if (U.shelf) delete U.shelf[p.id]; }
  else if (p.kind === 'budget') U.budget = 0;
}
var STATUSES = ['Active', 'Watch', 'Paused', 'Complete', 'Archive'];
function numOrNull(v) { return v !== '' && v != null && isFinite(Number(v)) ? Number(v) : null; }
function bottleRow(o) {
  return { state: o.s === 'own' || o.s === 'want' ? o.s : '', priority: numOrNull(o.pri), max_price: numOrNull(o.max),
    acquired: /^\d{4}-\d{2}-\d{2}$/.test(o.date || '') ? o.date : null, note: String(o.notes || ''), data: o };
}
function collObj(o) { return { status: STATUSES.indexOf(o && o.status) >= 0 ? o.status : null, note: String((o && o.note) || '') }; }
if (typeof module === 'object' && module.exports) module.exports = { canon: canon, plan: plan, planReadOnly: planReadOnly, bottleRow: bottleRow, collObj: collObj, keyParts: keyParts, rowKey: rowKey, sharedItems: sharedItems, applyItem: applyItem, removeItem: removeItem };

var SB_URL = 'https://mgzdloqhlprwyqocctah.supabase.co';
var SB_KEY = 'sb_publishable_lSxkloXxgo1PFvvCVdTtYA_aViPpUn3';
var META_KEY = 'collection.fairclouds.sync.v1';
if (typeof window === 'undefined') return; /* loaded by the unit tests */
var A = window.CollectionApp;
if (!window.supabase || !A) return;

var sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' } });
var S = { session: null, hid: null, myName: '', role: '', members: [], peerRows: [], state: 'out', err: '', last: null, invite: '', note: '', view: '', email: '', recover: false };
var MAXDEL = 25; /* most deletes one sync may send or accept in either direction */
var busy = false, again = false, chan = null, tSave = null, tKick = null, PH = {};

function $(s) { return document.querySelector(s); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function loadMeta() { try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch (e) { return {}; } }
function saveMeta(m) { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {} }
function uid() { return S.session && S.session.user.id; }

/* ---------- public bits other scripts use (verdict.js) ---------- */
window.CollectionSync = {
  peers: function () {
    var by = {};
    S.peerRows.forEach(function (r) { (by[r.user_id] = by[r.user_id] || {})[r.bottle_id] = r.data || {}; });
    return S.members.filter(function (m) { return m.user_id !== uid(); }).map(function (m) {
      return { uid: m.user_id, name: m.display_name || 'Member', role: m.role, bottles: by[m.user_id] || {} };
    });
  },
  signedIn: function () { return !!S.hid; },
  myName: function () { return S.myName || ''; },
  /* shelf photos: private bucket shelf-photos, path <household>/<bottle>/<kind>-<stamp>.jpg (owner/member only) */
  photos: {
    can: function () { return !!S.hid && S.role !== 'friend'; },
    signedIn: function () { return !!S.hid; },
    upload: async function (bottleId, kind, blob) {
      if (!S.hid) throw new Error('Sign in to add photos.');
      var path = S.hid + '/' + String(bottleId).replace(/[^\w-]/g, '_') + '/' + kind + '-' + Date.now().toString(36) + '.jpg';
      var r = await sb.storage.from('shelf-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (r.error) throw r.error;
      return path;
    },
    url: async function (path) {
      var c = PH[path]; if (c && c.t > Date.now()) return c.u;
      var r = await sb.storage.from('shelf-photos').createSignedUrl(path, 3600);
      if (r.error) throw r.error;
      PH[path] = { u: r.data.signedUrl, t: Date.now() + 3300 * 1000 };
      return r.data.signedUrl;
    },
    remove: async function (paths) {
      paths = (paths || []).filter(Boolean); if (!paths.length || !S.hid) return;
      var r = await sb.storage.from('shelf-photos').remove(paths); if (r.error) throw r.error;
    }
  },
  /* saved Claude reviews (bottle and shelf) for this household, newest first. Resolves {rows} or {error}. */
  reviews: async function () {
    if (!S.hid) return { error: 'signin' };
    try {
      var r = await sb.from('ai_analyses').select('id,kind,bottle_id,bottle_name,by_name,result,sources,context,created_at').eq('household_id', S.hid).in('kind', ['bottle', 'shelf']).order('created_at', { ascending: false }).limit(300);
      return r.error ? { error: r.error.message } : { rows: r.data || [] };
    } catch (e) { return { error: 'offline' }; }
  },
  /* barcode lookup / save (Edge Function "identify"). Same contract as analyze. */
  identify: function (body) { return window.CollectionSync.analyze(body, 'identify'); },
  /* live Claude analysis (Edge Function "analyze"). Resolves {status, data}; never rejects. */
  analyze: async function (body, fn) {
    if (!S.hid) return { status: 401, data: { error: 'signin' } };
    try {
      var r = await sb.functions.invoke(fn || 'analyze', { body: body });
      if (!r.error) return { status: 200, data: r.data };
      var ctx = r.error.context, st = ctx && ctx.status ? ctx.status : 0, d = {};
      try { d = ctx && ctx.json ? await ctx.json() : {}; } catch (e) {}
      return { status: st || 0, data: d && d.error ? d : { error: st ? 'failed' : 'offline' } };
    } catch (e) { return { status: 0, data: { error: 'offline' } }; }
  }
};

/* ---------- sync ---------- */
function fail(e) { S.err = (e && e.message) || String(e); S.state = 'error'; paint(); }

async function loadHousehold() {
  var r = await sb.from('members').select('household_id,role,display_name').eq('user_id', uid()).limit(1);
  if (r.error) throw r.error;
  if (!r.data.length) { S.hid = null; S.state = 'nohh'; return; }
  S.hid = r.data[0].household_id; S.role = r.data[0].role; S.myName = r.data[0].display_name || '';
  S.state = 'ok';
}

/* one tab of this browser syncs at a time; tabs share the saved data and the sync record */
function reconcile() {
  if (navigator.locks && navigator.locks.request) return navigator.locks.request('collection-sync', function () { return reconcile0(); }).catch(function () {});
  return reconcile0();
}
async function reconcile0() {
  if (!S.hid || !uid()) return;
  if (busy) { again = true; return; }
  busy = true;
  try { if (A.fromStorage) A.fromStorage(); } catch (e) {}
  try {
    var h = S.hid, me = uid();
    var q = await Promise.all([
      sb.from('user_bottles').select('user_id,bottle_id,data').eq('household_id', h),
      sb.from('household_colls').select('coll_id,status,note').eq('household_id', h),
      sb.from('household_items').select('kind,item_id,data').eq('household_id', h),
      sb.from('members').select('user_id,role,display_name').eq('household_id', h)
    ]);
    q.forEach(function (x) { if (x.error) throw x.error; });
    S.members = q[3].data;
    var mine = S.members.filter(function (m) { return m.user_id === me; })[0];
    if (!mine) { S.hid = null; S.state = 'nohh'; paint(); return; }
    S.myName = mine.display_name || ''; S.role = mine.role;
    S.peerRows = q[0].data.filter(function (r) { return r.user_id !== me; });

    var U = A.getU(), meta = loadMeta(), sh = meta[me] && meta[me].hid === h ? meta[me] : { hid: h, b: {}, s: {} };
    /* own bottles */
    var lb = {}, cb = {}, cbRows = {};
    Object.keys(U.bottles || {}).forEach(function (id) { lb[id] = canon(U.bottles[id]); });
    q[0].data.forEach(function (r) { if (r.user_id === me) { cb[r.bottle_id] = canon(r.data); cbRows[r.bottle_id] = r.data; } });
    var ro = S.role === 'friend';
    var pb = plan(lb, sh.b, cb, { maxDelete: MAXDEL });
    /* shared: collection status/notes (key 'c:<id>') + one key per shared item (see sharedItems) */
    var ls = {}, cs = {}, csRows = {}, li = sharedItems(U, sh.s.budget !== undefined), irows = {};
    Object.keys(U.colls || {}).forEach(function (id) { ls['c:' + id] = canon(collObj(U.colls[id])); });
    Object.keys(li).forEach(function (k) { ls[k] = canon(li[k]); });
    q[1].data.forEach(function (r) { cs['c:' + r.coll_id] = canon({ status: r.status, note: r.note }); csRows['c:' + r.coll_id] = r; });
    q[2].data.forEach(function (r) { var k = rowKey(r.kind, r.item_id); if (!k) return; cs[k] = canon(r.data); irows[k] = r.data; });
    var ps = ro ? planReadOnly(ls, cs, function (k) { return k.slice(0, 2) === 'b:'; }) : plan(ls, sh.s, cs, { maxDelete: MAXDEL });

    /* apply pulls to a copy of the local data */
    if (pb.pull.length || ps.pull.length || pb.pullDel.length || ps.pullDel.length) {
      var nu = JSON.parse(JSON.stringify(U));
      pb.pull.forEach(function (id) { nu.bottles = nu.bottles || {}; nu.bottles[id] = cbRows[id]; });
      pb.pullDel.forEach(function (id) { if (nu.bottles) delete nu.bottles[id]; });
      ps.pullDel.forEach(function (k) { if (k.slice(0, 2) === 'c:') { if (nu.colls) delete nu.colls[k.slice(2)]; } else removeItem(nu, k); });
      ps.pull.forEach(function (k) {
        if (k.slice(0, 2) === 'c:') { var r = csRows[k], id = k.slice(2); nu.colls = nu.colls || {}; nu.colls[id] = r.status ? { status: r.status, note: r.note } : { note: r.note }; }
        else applyItem(nu, k, irows[k]);
      });
      A.replace(nu);
    }
    /* push local changes */
    var now = new Date().toISOString(), rows;
    if (pb.push.length) {
      rows = pb.push.map(function (id) { var r = bottleRow(U.bottles[id]); r.household_id = h; r.user_id = me; r.bottle_id = id; r.updated_at = now; return r; });
      for (var i = 0; i < rows.length; i += 200) {
        var e1 = (await sb.from('user_bottles').upsert(rows.slice(i, i + 200), { onConflict: 'household_id,user_id,bottle_id' })).error; if (e1) throw e1;
      }
    }
    for (var di = 0; di < pb.pushDel.length; di += 200) {
      var e0 = (await sb.from('user_bottles').delete().eq('household_id', h).eq('user_id', me).in('bottle_id', pb.pushDel.slice(di, di + 200))).error; if (e0) throw e0;
    }
    var cd = ps.pushDel.filter(function (k) { return k.slice(0, 2) === 'c:'; }).map(function (k) { return k.slice(2); });
    if (cd.length) { var e4 = (await sb.from('household_colls').delete().eq('household_id', h).in('coll_id', cd)).error; if (e4) throw e4; }
    var cp = ps.push.filter(function (k) { return k.slice(0, 2) === 'c:'; });
    if (cp.length) {
      rows = cp.map(function (k) { var o = collObj(U.colls[k.slice(2)]); return { household_id: h, coll_id: k.slice(2), status: o.status, note: o.note, updated_at: now }; });
      var e2 = (await sb.from('household_colls').upsert(rows, { onConflict: 'household_id,coll_id' })).error; if (e2) throw e2;
    }
    var ip = ps.push.filter(isItemKey);
    for (var pi = 0; pi < ip.length; pi += 100) {
      rows = ip.slice(pi, pi + 100).map(function (k) { var p = keyParts(k); return { household_id: h, kind: p.kind, item_id: p.id, data: li[k], updated_at: now }; });
      var e3 = (await sb.from('household_items').upsert(rows, { onConflict: 'household_id,kind,item_id' })).error; if (e3) throw e3;
    }
    var idel = {};
    ps.pushDel.filter(isItemKey).forEach(function (k) { var p = keyParts(k); (idel[p.kind] = idel[p.kind] || []).push(p.id); });
    for (var dk in idel) { var e5 = (await sb.from('household_items').delete().eq('household_id', h).eq('kind', dk).in('item_id', idel[dk])).error; if (e5) throw e5; }
    meta[me] = { hid: h, b: pb.next, s: ps.next }; saveMeta(meta);
    S.state = 'ok'; S.err = ''; S.last = new Date();
    window.dispatchEvent(new Event('collection:synced'));
  } catch (e) { S.err = (e && e.message) || String(e); S.state = 'error'; }
  busy = false; paint();
  if (again) { again = false; setTimeout(reconcile, 300); }
}

function kick(ms) { clearTimeout(tKick); tKick = setTimeout(reconcile, ms || 800); }

function subscribe() {
  try {
    if (chan) { sb.removeChannel(chan); chan = null; }
    if (!S.hid) return;
    var f = 'household_id=eq.' + S.hid;
    chan = sb.channel('hh-' + S.hid);
    ['user_bottles', 'household_colls', 'household_items', 'members'].forEach(function (t) {
      chan.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: f }, function () { kick(600); });
    });
    chan.subscribe();
  } catch (e) {}
}

async function onSession(ses) {
  S.session = ses; S.invite = '';
  if (!ses) { S.hid = null; S.members = []; S.peerRows = []; S.state = 'out'; if (chan) { try { sb.removeChannel(chan); } catch (e) {} chan = null; } paint(); return; }
  try { await loadHousehold(); subscribe(); paint(); if (S.hid) await reconcile(); } catch (e) { fail(e); }
}

window.addEventListener('collection:saved', function () { if (!S.hid) return; clearTimeout(tSave); tSave = setTimeout(reconcile, 1500); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(300); });
window.addEventListener('online', function () { kick(500); });
setInterval(function () { if (!document.hidden) kick(0); }, 120000);

sb.auth.onAuthStateChange(function (ev, ses) { setTimeout(function () { if (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') onSession(ses); }, 0); });

/* ---------- UI ---------- */
var chip = document.createElement('button');
chip.id = 'syncchip'; chip.className = 'chip'; chip.type = 'button'; chip.style.marginLeft = 'auto';
var hd = $('header.top'); if (hd) hd.appendChild(chip);
chip.addEventListener('click', function () { openPanel(); });

function paint() {
  var t = { out: 'Sign in to sync', nohh: 'Set up sharing', ok: 'Synced', error: 'Sync problem' }[S.state] || 'Sync';
  if (S.state === 'ok' && busy) t = 'Syncing…';
  chip.textContent = t; chip.title = S.err || '';
  var d = $('#dlg'), ae = document.activeElement;
  if (d && d.open && d.dataset.sy && !(ae && d.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) openPanel(true);
}

function openPanel(keep) {
  var d = $('#dlg'); if (!d) return;
  var h = '<div data-sypanel>', who = S.session ? esc(S.session.user.email) : '';
  if (S.note) { h += '<p class="small">' + esc(S.note) + '</p>'; }
  if (S.recover && S.session) {
    h += pwForm('Choose a new password', 'Set the new password for ' + who + '. You stay signed in.');
  } else if ((S.state === 'out' || !S.session) && S.view === 'forgot') {
    h += '<form data-syform="forgot"><h3>Forgot your password?</h3><p class="muted small">Enter your email and we will send a link to choose a new one. Open the link in this same browser.</p>' +
      '<label>Email</label><input name="email" type="email" required autocomplete="email" value="' + esc(S.email) + '">' +
      '<div class="dlgbtns"><button type="button" data-sy="back">Back to sign in</button><button class="primary" type="submit">Send reset link</button></div></form>';
  } else if (S.state === 'out' || !S.session) {
    h += '<form data-syform="auth"><h3>Sign in to sync</h3><p class="muted small">Keeps your Have/Want in the cloud and shared with your household. The site still works without signing in.</p>' +
      '<label>Email</label><input name="email" type="email" required autocomplete="email">' +
      '<label>Password (10+ characters to create an account)</label><input name="password" type="password" required autocomplete="current-password">' +
      '<p class="small" style="margin:.6rem 0 0"><button type="button" class="linkbtn" data-sy="forgot">Forgot your password?</button></p>' +
      '<div class="dlgbtns"><button type="button" data-sy="close">Close</button><button type="submit" value="up">Create account</button><button class="primary" type="submit" value="in">Sign in</button></div></form>';
  } else if (!S.hid) {
    if (S.state === 'error') h += '<p class="small" style="color:var(--red)">Problem: ' + esc(S.err) + '</p>';
    h += '<h3>Set up sharing</h3><p class="muted small">Signed in as ' + who + '. Start a household, or join one with an invite code.</p>' +
      '<form data-syform="create"><label>Household name</label><input name="name" value="Our household"><label>Your name (shown to housemates)</label><input name="who" required>' +
      '<div class="dlgbtns"><button class="primary" type="submit">Create household</button></div></form>' +
      '<form data-syform="join" style="margin-top:1rem"><label>Invite code</label><input name="code" required autocomplete="off"><label>Your name (shown to housemates)</label><input name="who" required>' +
      '<div class="dlgbtns"><button class="primary" type="submit">Join</button></div></form>' +
      pwDetails() +
      '<div class="dlgbtns"><button type="button" data-sy="out">Sign out</button><button type="button" data-sy="close">Close</button></div>';
  } else {
    var ppl = S.members.map(function (m) { return esc(m.display_name || 'Member') + (m.user_id === uid() ? ' (you)' : '') + ' <span class="muted small">' + esc(m.role) + '</span>'; }).join('<br>');
    h += '<h3>Sync</h3><p class="small">Signed in as ' + who + '.<br>' + (S.state === 'error' ? '<span style="color:var(--red)">Problem: ' + esc(S.err) + '</span>' : (S.last ? 'Last synced ' + esc(S.last.toLocaleTimeString()) + '.' : 'Syncing…')) + '</p>' +
      '<div class="card small"><b>Household members</b><br>' + ppl + '</div>' +
      (S.role === 'friend' ? '<p class="small muted">You are a friend of this household: your own Have/Want is saved and shared, but collection edits stay on this device only.</p>' : '') +
      '<form data-syform="name"><label>Your name</label><div class="row"><input name="who" value="' + esc(S.myName) + '" required><button type="submit">Save</button></div></form>';
    if (S.role === 'owner') {
      h += '<form data-syform="invite" style="margin-top:1rem"><label>Invite someone</label><div class="row"><select name="role"><option value="member">Household member (shares collections)</option><option value="friend">Friend (read-only)</option></select><button type="submit">Make invite code</button></div>' +
        (S.invite ? '<p class="small">Code: <b style="user-select:all">' + esc(S.invite) + '</b><br><span class="muted">Single use, valid 7 days. Send it privately.</span></p>' : '') + '</form>';
    }
    h += pwDetails();
    h += '<div class="dlgbtns"><button type="button" data-sy="out">Sign out</button><button type="button" data-sy="now">Sync now</button><button class="primary" type="button" data-sy="close">Close</button></div>';
  }
  h += '</div>';
  d.dataset.sy = '1'; d.innerHTML = h;
  if (!d.open) d.showModal();
  if (!keep) S.note = '';
}

function pwForm(title, lead) {
  return '<form data-syform="pw">' + (title ? '<h3>' + title + '</h3>' : '') + (lead ? '<p class="muted small">' + lead + '</p>' : '') +
    '<label>New password (10+ characters)</label><input name="pw1" type="password" required minlength="10" autocomplete="new-password">' +
    '<label>Type it again</label><input name="pw2" type="password" required minlength="10" autocomplete="new-password">' +
    '<div class="dlgbtns"><button class="primary" type="submit">Change password</button></div></form>';
}
function pwDetails() {
  return '<details class="pwbox" style="margin-top:1rem"' + (S.pwOpen ? ' open' : '') + '><summary>Change password</summary>' + pwForm('', '') + '</details>';
}
function say(m) { S.note = m; openPanel(true); }
function fv(f, n) { var e = f.elements[n]; return e ? e.value.trim() : ''; }
function nice(e) { var m = (e && e.message) || String(e); if (/invalid login/i.test(m)) return 'Wrong email or password.'; if (/same as the old|different from the old/i.test(m)) return 'Choose a password you have not used before.'; if (/rate limit|too many/i.test(m)) return 'Too many requests. Wait a few minutes and try again.'; if (/invalid or expired invite/i.test(m)) return 'That invite code is invalid, expired or already used.'; return m; }

document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-sy]'); if (!t || t.tagName === 'DIALOG') return;
  var a = t.dataset.sy;
  if (a === 'close') { S.view = ''; var d = $('#dlg'); if (d.open) d.close(); }
  else if (a === 'forgot') { var ei = document.querySelector('[data-sypanel] input[name=email]'); S.email = ei ? ei.value.trim() : S.email; S.view = 'forgot'; openPanel(true); }
  else if (a === 'back') { S.view = ''; openPanel(true); }
  else if (a === 'out') { sb.auth.signOut().then(function () { var d = $('#dlg'); if (d.open) d.close(); }); }
  else if (a === 'now') { S.note = ''; reconcile(); }
});
$('#dlg') && $('#dlg').addEventListener('close', function () { delete this.dataset.sy; S.view = ''; });

document.addEventListener('toggle', function (e) { if (e.target.classList && e.target.classList.contains('pwbox')) S.pwOpen = e.target.open; }, true);

document.addEventListener('submit', async function (e) {
  var f = e.target.closest('form[data-syform]'); if (!f) return;
  e.preventDefault();
  var k = f.dataset.syform;
  try {
    if (k === 'auth') {
      var email = fv(f, 'email'), pw = f.elements.password.value;
      if (e.submitter && e.submitter.value === 'up') {
        if (pw.length < 10) return say('Use at least 10 characters for the password.');
        var r = await sb.auth.signUp({ email: email, password: pw });
        if (r.error) return say(nice(r.error));
        if (!r.data.session) return say('Account created. Check your email to confirm it, then sign in.');
      } else {
        var r2 = await sb.auth.signInWithPassword({ email: email, password: pw });
        if (r2.error) return say(nice(r2.error));
      }
    } else if (k === 'forgot') {
      S.email = fv(f, 'email');
      var fr = await sb.auth.resetPasswordForEmail(S.email);
      if (fr.error) return say(nice(fr.error));
      S.view = ''; say('If that email has an account, a reset link is on its way. Open it in this browser. It may take a few minutes.');
    } else if (k === 'pw') {
      var p1 = f.elements.pw1.value, p2 = f.elements.pw2.value;
      if (p1.length < 10) return say('Use at least 10 characters for the password.');
      if (p1 !== p2) return say('The two passwords do not match.');
      var pr = await sb.auth.updateUser({ password: p1 });
      if (pr.error) return say(nice(pr.error));
      S.recover = false; S.pwOpen = false; say('Password changed.');
    } else if (k === 'create') {
      var c = await sb.rpc('create_household', { p_name: fv(f, 'name'), p_display_name: fv(f, 'who') });
      if (c.error) return say(nice(c.error));
      await loadHousehold(); subscribe(); paint(); await reconcile();
    } else if (k === 'join') {
      var j = await sb.rpc('join_household', { p_code: fv(f, 'code'), p_display_name: fv(f, 'who') });
      if (j.error) return say(nice(j.error));
      if (!j.data) return say('That invite code is not valid, or it has expired or been used. Ask for a new one.');
      await loadHousehold(); subscribe(); paint(); await reconcile();
    } else if (k === 'name') {
      var u = await sb.from('members').update({ display_name: fv(f, 'who') }).eq('household_id', S.hid).eq('user_id', uid());
      if (u.error) return say(nice(u.error));
      await reconcile(); say('Name saved.');
    } else if (k === 'invite') {
      var iv = await sb.rpc('create_invite', { p_household: S.hid, p_role: fv(f, 'role') });
      if (iv.error) return say(nice(iv.error));
      S.invite = iv.data; openPanel(true);
    }
  } catch (er) { say(nice(er)); }
});
/* returning from a password-reset email: the link lands here with ?code=... (PKCE) */
(function () {
  var code = new URLSearchParams(location.search).get('code');
  if (!code) return;
  window.__recovering = true;
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  sb.auth.exchangeCodeForSession(code).then(function (r) {
    if (r.error) { S.view = 'forgot'; S.note = 'That reset link is invalid, expired, or was opened in a different browser than the one that asked for it. Request a new link here.'; }
    else S.recover = true;
    openPanel(true);
  }).catch(function () { S.note = 'The reset link could not be used. Request a new one.'; S.view = 'forgot'; openPanel(true); });
})();
paint();
})();
