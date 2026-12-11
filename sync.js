/* Login + household sync (Supabase). Optional: the app works offline without it.
   Per person (own rows only): Have/Want and bottle details.  Shared by the household: collection status/notes,
   custom collections/bottles/extra items, budget.  Offline-first: localStorage stays the working copy. */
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
   Cloud-only -> pull. Local-only -> push. Differ: changed locally since shadow -> local wins (push), else pull. */
function plan(local, shadow, cloud) {
  var push = [], pull = [], next = {}, ids = {};
  Object.keys(local).concat(Object.keys(cloud)).forEach(function (k) { ids[k] = 1; });
  Object.keys(ids).forEach(function (k) {
    var l = local[k], c = cloud[k], sh = shadow[k];
    if (c === undefined) { push.push(k); next[k] = l; }
    else if (l === undefined) { pull.push(k); next[k] = c; }
    else if (l === c) { next[k] = c; }
    else if (l !== sh) { push.push(k); next[k] = l; }
    else { pull.push(k); next[k] = c; }
  });
  return { push: push, pull: pull, next: next };
}
var STATUSES = ['Active', 'Watch', 'Paused', 'Complete', 'Archive'];
function numOrNull(v) { return v !== '' && v != null && isFinite(Number(v)) ? Number(v) : null; }
function bottleRow(o) {
  return { state: o.s === 'own' || o.s === 'want' ? o.s : '', priority: numOrNull(o.pri), max_price: numOrNull(o.max),
    acquired: /^\d{4}-\d{2}-\d{2}$/.test(o.date || '') ? o.date : null, note: String(o.notes || ''), data: o };
}
function collObj(o) { return { status: STATUSES.indexOf(o && o.status) >= 0 ? o.status : null, note: String((o && o.note) || '') }; }
function settingsObj(U) {
  return { custom_colls: U.customColls || [], custom_bottles: U.customBottles || [], extra: U.extra || {}, edits: U.cedits || {}, budget: Number(U.budget) || 0 };
}
if (typeof module === 'object' && module.exports) module.exports = { canon: canon, plan: plan, bottleRow: bottleRow, collObj: collObj, settingsObj: settingsObj };

var SB_URL = 'https://mgzdloqhlprwyqocctah.supabase.co';
var SB_KEY = 'sb_publishable_lSxkloXxgo1PFvvCVdTtYA_aViPpUn3';
var META_KEY = 'collection.fairclouds.sync.v1';
if (typeof window === 'undefined') return; /* loaded by the unit tests */
var A = window.CollectionApp;
if (!window.supabase || !A) return;

var sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
var S = { session: null, hid: null, myName: '', role: '', members: [], peerRows: [], state: 'out', err: '', last: null, invite: '', note: '' };
var busy = false, again = false, chan = null, tSave = null, tKick = null;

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
  signedIn: function () { return !!S.hid; }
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

async function reconcile() {
  if (!S.hid || !uid()) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    var h = S.hid, me = uid();
    var q = await Promise.all([
      sb.from('user_bottles').select('user_id,bottle_id,data').eq('household_id', h),
      sb.from('household_colls').select('coll_id,status,note').eq('household_id', h),
      sb.from('household_settings').select('custom_colls,custom_bottles,extra,edits,budget').eq('household_id', h).maybeSingle(),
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
    var pb = plan(lb, sh.b, cb);
    /* shared: collection status/notes + settings */
    var ls = {}, cs = {}, csRows = {};
    Object.keys(U.colls || {}).forEach(function (id) { ls['c:' + id] = canon(collObj(U.colls[id])); });
    var lsS = canon(settingsObj(U));
    if (!(lsS === canon(settingsObj({})) && sh.s.s === undefined)) ls.s = lsS; /* untouched defaults never overwrite the household's settings */
    q[1].data.forEach(function (r) { cs['c:' + r.coll_id] = canon({ status: r.status, note: r.note }); csRows['c:' + r.coll_id] = r; });
    if (q[2].data) cs.s = canon(settingsObj({ customColls: q[2].data.custom_colls, customBottles: q[2].data.custom_bottles, extra: q[2].data.extra, cedits: q[2].data.edits, budget: q[2].data.budget }));
    var ps = plan(ls, sh.s, cs);

    /* apply pulls to a copy of the local data */
    if (pb.pull.length || ps.pull.length) {
      var nu = JSON.parse(JSON.stringify(U));
      pb.pull.forEach(function (id) { nu.bottles = nu.bottles || {}; nu.bottles[id] = cbRows[id]; });
      ps.pull.forEach(function (k) {
        if (k === 's') { var s = q[2].data; nu.customColls = s.custom_colls; nu.customBottles = s.custom_bottles; nu.extra = s.extra; nu.cedits = s.edits || {}; nu.budget = Number(s.budget) || 0; }
        else { var r = csRows[k], id = k.slice(2); nu.colls = nu.colls || {}; nu.colls[id] = r.status ? { status: r.status, note: r.note } : { note: r.note }; }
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
    var cp = ps.push.filter(function (k) { return k !== 's'; });
    if (cp.length) {
      rows = cp.map(function (k) { var o = collObj(U.colls[k.slice(2)]); return { household_id: h, coll_id: k.slice(2), status: o.status, note: o.note, updated_at: now }; });
      var e2 = (await sb.from('household_colls').upsert(rows, { onConflict: 'household_id,coll_id' })).error; if (e2) throw e2;
    }
    if (ps.push.indexOf('s') >= 0) {
      var so = settingsObj(U); so.household_id = h; so.updated_at = now;
      var e3 = (await sb.from('household_settings').upsert(so, { onConflict: 'household_id' })).error; if (e3) throw e3;
    }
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
    ['user_bottles', 'household_colls', 'household_settings', 'members'].forEach(function (t) {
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
  if (S.state === 'out' || !S.session) {
    h += '<form data-syform="auth"><h3>Sign in to sync</h3><p class="muted small">Keeps your Have/Want in the cloud and shared with your household. The site still works without signing in.</p>' +
      '<label>Email</label><input name="email" type="email" required autocomplete="email">' +
      '<label>Password (10+ characters to create an account)</label><input name="password" type="password" required autocomplete="current-password">' +
      '<div class="dlgbtns"><button type="button" data-sy="close">Close</button><button type="submit" value="up">Create account</button><button class="primary" type="submit" value="in">Sign in</button></div></form>';
  } else if (!S.hid) {
    if (S.state === 'error') h += '<p class="small" style="color:var(--red)">Problem: ' + esc(S.err) + '</p>';
    h += '<h3>Set up sharing</h3><p class="muted small">Signed in as ' + who + '. Start a household, or join one with an invite code.</p>' +
      '<form data-syform="create"><label>Household name</label><input name="name" value="Our household"><label>Your name (shown to housemates)</label><input name="who" required>' +
      '<div class="dlgbtns"><button class="primary" type="submit">Create household</button></div></form>' +
      '<form data-syform="join" style="margin-top:1rem"><label>Invite code</label><input name="code" required autocomplete="off"><label>Your name (shown to housemates)</label><input name="who" required>' +
      '<div class="dlgbtns"><button class="primary" type="submit">Join</button></div></form>' +
      '<div class="dlgbtns"><button type="button" data-sy="out">Sign out</button><button type="button" data-sy="close">Close</button></div>';
  } else {
    var ppl = S.members.map(function (m) { return esc(m.display_name || 'Member') + (m.user_id === uid() ? ' (you)' : '') + ' <span class="muted small">' + esc(m.role) + '</span>'; }).join('<br>');
    h += '<h3>Sync</h3><p class="small">Signed in as ' + who + '.<br>' + (S.state === 'error' ? '<span style="color:var(--red)">Problem: ' + esc(S.err) + '</span>' : (S.last ? 'Last synced ' + esc(S.last.toLocaleTimeString()) + '.' : 'Syncing…')) + '</p>' +
      '<div class="card small"><b>Household members</b><br>' + ppl + '</div>' +
      '<form data-syform="name"><label>Your name</label><div class="row"><input name="who" value="' + esc(S.myName) + '" required><button type="submit">Save</button></div></form>';
    if (S.role === 'owner') {
      h += '<form data-syform="invite" style="margin-top:1rem"><label>Invite someone</label><div class="row"><select name="role"><option value="member">Household member (shares collections)</option><option value="friend">Friend</option></select><button type="submit">Make invite code</button></div>' +
        (S.invite ? '<p class="small">Code: <b style="user-select:all">' + esc(S.invite) + '</b><br><span class="muted">Single use, valid 7 days. Send it privately.</span></p>' : '') + '</form>';
    }
    h += '<div class="dlgbtns"><button type="button" data-sy="out">Sign out</button><button type="button" data-sy="now">Sync now</button><button class="primary" type="button" data-sy="close">Close</button></div>';
  }
  h += '</div>';
  d.dataset.sy = '1'; d.innerHTML = h;
  if (!d.open) d.showModal();
  if (!keep) S.note = '';
}

function say(m) { S.note = m; openPanel(true); }
function fv(f, n) { var e = f.elements[n]; return e ? e.value.trim() : ''; }
function nice(e) { var m = (e && e.message) || String(e); if (/invalid login/i.test(m)) return 'Wrong email or password.'; if (/invalid or expired invite/i.test(m)) return 'That invite code is invalid, expired or already used.'; return m; }

document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-sy]'); if (!t || t.tagName === 'DIALOG') return;
  var a = t.dataset.sy;
  if (a === 'close') { var d = $('#dlg'); if (d.open) d.close(); }
  else if (a === 'out') { sb.auth.signOut().then(function () { var d = $('#dlg'); if (d.open) d.close(); }); }
  else if (a === 'now') { S.note = ''; reconcile(); }
});
$('#dlg') && $('#dlg').addEventListener('close', function () { delete this.dataset.sy; });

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
    } else if (k === 'create') {
      var c = await sb.rpc('create_household', { p_name: fv(f, 'name'), p_display_name: fv(f, 'who') });
      if (c.error) return say(nice(c.error));
      await loadHousehold(); subscribe(); paint(); await reconcile();
    } else if (k === 'join') {
      var j = await sb.rpc('join_household', { p_code: fv(f, 'code'), p_display_name: fv(f, 'who') });
      if (j.error) return say(nice(j.error));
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
paint();
})();
