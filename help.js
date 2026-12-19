/* Welcome splash (first visit) and Help (button or F1). Standalone: needs only the page. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  var KEY = 'collection.welcomed.v1';

  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return true; } }
  function mark() { try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  function show(d) { if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute('open', ''); }
  function hide(d) { if (d.close) { if (d.open) d.close(); } else d.removeAttribute('open'); }
  function mk(tag, id, html) { var e = document.createElement(tag); if (id) e.id = id; if (html) e.innerHTML = html; document.body.appendChild(e); return e; }

  /* ---------- the picture: three bottles, filling to different levels ---------- */
  function bottle(i, cx, bw, bh, nh, fill, label, d) {
    var l = cx - bw / 2, r = cx + bw / 2, y0 = 190 - bh, nw = 22, a = cx - nw / 2, b = cx + nw / 2, ny = y0 - 22;
    var path = 'M' + l + ',190V' + (y0 + 10) + 'Q' + l + ',' + y0 + ' ' + (a - 6) + ',' + (y0 - 8) +
      'Q' + a + ',' + (y0 - 14) + ' ' + a + ',' + ny + 'V' + (ny - nh) + 'H' + b + 'V' + ny +
      'Q' + b + ',' + (y0 - 14) + ' ' + (b + 6) + ',' + (y0 - 8) + 'Q' + r + ',' + y0 + ' ' + r + ',' + (y0 + 10) + 'V190Z';
    var top = 190 - bh * fill, ly = 190 - bh * .62, lh = bh * .3;
    return '<clipPath id="spc' + i + '"><path d="' + path + '"/></clipPath>' +
      '<g style="--d:' + d + 's">' +
      '<rect class="liq" x="' + l + '" y="' + top + '" width="' + bw + '" height="' + (190 - top) + '" clip-path="url(#spc' + i + ')"/>' +
      '<rect class="shine" x="' + (l + 7) + '" y="' + (y0 + 16) + '" width="5" height="' + (bh - 40) + '" rx="2.5"/>' +
      '<rect class="lab" style="--c:' + label + '" x="' + (l + 8) + '" y="' + ly + '" width="' + (bw - 16) + '" height="' + lh + '" rx="2"/>' +
      '<path class="out" d="' + path + '"/>' +
      '<rect class="cap" x="' + (a - 1) + '" y="' + (ny - nh - 11) + '" width="' + (nw + 2) + '" height="13" rx="2.5"/></g>';
  }
  var PICTURE =
    '<svg class="sp-shelf" viewBox="0 8 480 207" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="spLiq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8a83a"/><stop offset="1" stop-color="#8a4a14"/></linearGradient>' +
    '<radialGradient id="spGlow"><stop offset="0" stop-color="#e0a030" stop-opacity=".55"/><stop offset="1" stop-color="#e0a030" stop-opacity="0"/></radialGradient></defs>' +
    '<ellipse class="glow" cx="240" cy="196" rx="230" ry="26"/>' +
    bottle(0, 118, 60, 112, 30, .86, '#e9dcc0', 0) +
    bottle(1, 240, 66, 134, 36, .62, '#c9553d', .3) +
    bottle(2, 362, 58, 100, 26, .34, '#d8c9a8', .6) +
    '<rect class="wood" x="24" y="190" width="432" height="14" rx="2"/><rect class="wood-hi" x="24" y="190" width="432" height="2"/></svg>';

  /* ---------- splash ---------- */
  var spl;
  function closeSplash(thenHelp) {
    mark(); if (spl) hide(spl);
    if (thenHelp) openHelp(); else { var m = document.getElementById('app'); if (m && m.focus) { m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: true }); } }
  }
  function openSplash() {
    if (!spl) {
      spl = mk('dialog', 'splash',
        '<div class="sp-wrap">' + PICTURE +
        '<div class="sp-text">' +
        '<h1 class="sp-title" id="spt">Collection</h1>' +
        '<p class="sp-tag">Know what is on your shelf, what you are chasing, and what to buy next.</p>' +
        '<ul class="sp-points">' +
        '<li><b>Collections with goals</b><span>Pick a collection, set its goals, and watch the progress fill in as you add bottles.</span></li>' +
        '<li><b>Have and Want</b><span>A bottle either of you owns counts for both. Your Want list stays your own.</span></li>' +
        '<li><b>Shelf</b><span>Every physical bottle you own: sealed or open, fill level, where it is, store pick, barrel, batch and laser code, what you paid, its replacement value, and photos of the label and receipt. Tap Have on a bottle to put one on the shelf. Going through bottles you already own? Shelf &gt; <b>Scan my collection</b> adds them one scan at a time, with no analysis.</span></li>' +
        '<li><b>Bottles</b><span>Search or browse every bottle. In the store? Type a few letters, tap the bottle, and get the bottom line: collectability, fit for you, price and your collections.</span></li>' +
        '<li><b>Yours to change</b><span>The Handbook collections are a starting point. Rename, add, remove or hide anything.</span></li>' +
        '</ul>' +
        '<div class="sp-actions"><button class="sp-go" data-sp="go" autofocus>Get started</button><button class="sp-link" data-sp="help">How it works</button></div>' +
        '<p class="sp-foot">Press F1 at any time for help.</p></div></div>');
      spl.setAttribute('aria-labelledby', 'spt');
      spl.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('[data-sp]'); if (a) closeSplash(a.getAttribute('data-sp') === 'help'); });
      spl.addEventListener('cancel', function () { mark(); });
      spl.addEventListener('close', function () { mark(); });
    }
    show(spl);
    var go = spl.querySelector('.sp-go'); if (go) go.focus();
  }

  /* ---------- help ---------- */
  var hlp;
  var SECTIONS = [
    ['Get started', true,
      '<p>Open <b>Dashboard</b> and pick a collection. Each one lists its goals and the bottles that count toward them.</p>' +
      '<ul><li>Tap <b>Have</b> on a bottle you own.</li><li>Tap <b>Want</b> on one you are after. It lands on your <b>Wishlist</b>.</li><li>Use <b>Bottles</b> to find any bottle: the Handbook\'s, the built-in guide\'s, plus about 22,000 domestic whiskeys from the federal label registry.</li></ul>'],
    ['Browsing and the label registry', false,
      '<p>With the search box empty, <b>Bottles</b> lists every bottle (filter by producer or type): the Handbook bottles, the built-in guide, your own, plus <b>the TTB label registry</b>: every domestic whiskey label approved by the federal government (bourbon, rye, corn, malt and other American whiskey; no imports or flavored). Untick the box above the list to hide the registry.</p>' +
      '<ul><li>The registry shows what <b>exists</b>, not what is for sale. It has no price, proof or age.</li>' +
      '<li>Tap <b>Have</b> or <b>Want</b> on a registry bottle (or <b>+ Collection</b> on its card) and it is copied into your household\'s own bottles. After that it works like any other bottle, and you both see it.</li>' +
      '<li>Open <b>Details</b> on it to add proof, age, year and distillery as you learn them.</li>' +
      '<li>You can also search the registry from <b>Add bottle</b> inside a collection.</li>' +
      '<li>Can\'t find a bottle? Use <b>New bottle</b> to create it.</li></ul>'],
    ['Collections and goals', false,
      '<p>A collection has one or more goals, such as a set to complete. The first goal is the main one. Progress bars show how much of each goal you have.</p>' +
      '<p>A collection is <b>Active</b> when you are working on it. Active collections are what the <b>Bottles</b> verdict measures against. You and your household share each collection\'s status.</p>'],
    ['Bottles: search and the bottle card', false,
      '<p>Built for standing in a store. Type a few letters of what is on the shelf; suggestions appear as you type. Spelling does not have to be right (<i>weler</i>, <i>blantons</i>) and nicknames work (<i>owa</i>, <i>ecbp</i>, <i>pappy 15</i>, <i>btac</i>, <i>4r obsv</i>). Known bottles come first; matches from the federal label registry follow.</p>' +
      '<p><b>Scan a barcode</b>: tap the barcode button in the search box and point the camera at the barcode on the bottle (you can also type the number). A barcode someone already linked opens the bottle straight away. For a new one, tap <b>Photograph the front label</b>: Claude finds the bottle, then tap <b>Yes, remember it</b> on its card and the barcode opens it next time, for everyone (nothing is linked without that tap). A barcode identifies the expression, not the batch or year. Tips: hold the phone about a hand\'s width away (it zooms in a little), sideways barcodes are fine, tap <b>Light</b> in a dim store, or use <b>Take a photo of the barcode</b> if it won\'t read live.</p>' +
      '<p><b>Photo of label</b>: in the scanner, switch to <b>Front label</b>, fill the tall box with the label and tap <b>Take photo</b> (only the box is sent, so you needn\'t stand back). Hold still a moment: the sharpest of three shots is sent. Claude reads the brand, expression, proof, age, batch, year and any store-pick sticker and opens the matching bottle (one photo is usually enough; <b>Not right?</b> shows the other choices). What was read shows on its card and Claude\'s analysis judges that exact batch or pick. Each label photo uses one of the day\'s Claude lookups.</p>' +
      '<p>Tap a bottle for one card with:</p><ul>' +
      '<li><span class="vtag b">GRAB IT</span> <span class="vtag m">WORTH A LOOK</span> <span class="vtag p">PASS</span>: the bottom line. A bottle that fills the main goal of an Active collection is always worth grabbing; one your household owns is a pass.</li>' +
      '<li><b>Collectability</b> (0-100) for a typical collector: everyday pour, worth a look, collectible, highly collectible, trophy.</li>' +
      '<li><b>For you</b>: how it fits your collector profile (Settings): proof, flavours, styles, producers, budget.</li>' +
      '<li><b>Price check</b>: type the shelf price to compare it with typical retail and your max.</li></ul>' +
      '<p><b>Claude\'s live analysis</b> (signed in): when you open a bottle, Claude checks it against your profile and collections, and searches for current releases, availability and prices. It runs only for the bottle you open, takes 10-30 seconds, and the answer is saved for 7 days, so opening it again is instant. Turn off automatic analysis in your profile if you prefer to tap <b>Ask Claude</b>.</p>'],
    ['Edit anything', false,
      '<p>Open a collection and choose <b>Edit collection</b> to change its name, notes, completion rule and goals. Each bottle has an <b>Edit</b> button to change its role or move it between goals, or remove it.</p>' +
      '<p>You can hide a Handbook collection. Restore it from <b>Settings</b>. <b>Reset to Handbook</b> undoes your changes to one collection.</p>'],
    ['Share with your household', false,
      '<p>Use the sync button in the top bar to sign in. One person creates the household and makes an invite code. The other person signs in, picks <b>Join</b>, and enters the code.</p>' +
      '<p>After that, a bottle either of you has counts as owned for both, and each bottle shows who has it. Your Want list stays your own. Edits to collections are shared. The app still works offline and syncs when it can.</p>' +
      '<p><b>Passwords.</b> Signed in, open the sync panel and choose <b>Change password</b>. If you forgot it, choose <b>Forgot your password?</b> on the sign-in panel, then open the emailed link in the same browser.</p>'],
    ['Back up your data', false,
      '<p>Without signing in, your data lives in this browser only. Open <b>Settings</b> and choose <b>Export backup</b> to save a copy. You can import it on another device.</p>'],
    ['Keyboard', false,
      '<ul><li><kbd>F1</kbd> opens this help.</li><li><kbd>Esc</kbd> closes a dialog.</li><li><kbd>Tab</kbd> moves between controls.</li></ul>']
  ];
  function buildHelp() {
    var body = SECTIONS.map(function (s) {
      return '<details class="hp"' + (s[1] ? ' open' : '') + '><summary>' + s[0] + '</summary><div class="hp-in">' + s[2] + '</div></details>';
    }).join('');
    hlp = mk('dialog', 'helpdlg',
      '<div class="hp-head"><h2 id="hpt">Help</h2><button class="hp-x" data-hp="x" aria-label="Close help">×</button></div>' +
      '<div class="hp-body">' + body + '</div>' +
      '<div class="hp-guide"><a href="help/">Open the full training guide</a><span>Step-by-step lessons for beginners, with pictures.</span></div>' +
      '<div class="hp-foot"><span>Press <kbd>F1</kbd> any time.</span><button data-hp="welcome">Show the welcome screen</button></div>');
    hlp.setAttribute('aria-labelledby', 'hpt');
    hlp.addEventListener('click', function (e) {
      if (e.target === hlp) { hide(hlp); return; }
      var a = e.target.closest && e.target.closest('[data-hp]'); if (!a) return;
      if (a.getAttribute('data-hp') === 'x') hide(hlp);
      else { hide(hlp); openSplash(); }
    });
  }
  function openHelp() { if (!hlp) buildHelp(); show(hlp); var x = hlp.querySelector('.hp-x'); if (x) x.focus(); }
  function toggleHelp() { if (hlp && hlp.open) hide(hlp); else openHelp(); }

  /* ---------- the ? menu: quick help, training guide, welcome screen ---------- */
  var menu, menuBtn;
  function buildMenu() {
    menu = mk('div', 'helpmenu',
      '<button type="button" role="menuitem" data-hm="help"><b>Quick help</b><span>Short answers, right here <kbd>F1</kbd></span></button>' +
      '<a role="menuitem" href="help/" data-hm="guide"><b>Training guide</b><span>Learn the app step by step, from the beginning</span></a>' +
      '<button type="button" role="menuitem" data-hm="welcome"><b>Welcome screen</b><span>The tour you saw on your first visit</span></button>');
    menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Help'); menu.hidden = true;
    menu.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-hm]'); if (!a) return;
      var k = a.getAttribute('data-hm');
      if (k === 'guide') { closeMenu(); return; }
      e.preventDefault(); closeMenu();
      if (k === 'help') openHelp(); else openSplash();
    });
    menu.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      var it = Array.prototype.slice.call(menu.querySelectorAll('[role=menuitem]')), i = it.indexOf(document.activeElement);
      it[(i + (e.key === 'ArrowDown' ? 1 : it.length - 1)) % it.length].focus();
    });
  }
  function placeMenu() {
    var r = menuBtn.getBoundingClientRect();
    menu.style.top = Math.round(r.bottom + 8) + 'px';
    menu.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
  }
  function openMenu(btn) {
    if (!menu) buildMenu();
    menuBtn = btn; placeMenu(); menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    var f = menu.querySelector('[role=menuitem]'); if (f) f.focus();
    window.addEventListener('resize', placeMenu);
  }
  function closeMenu(refocus) {
    if (!menu || menu.hidden) return;
    menu.hidden = true; window.removeEventListener('resize', placeMenu);
    if (menuBtn) { menuBtn.setAttribute('aria-expanded', 'false'); if (refocus) menuBtn.focus(); }
  }
  function toggleMenu(btn) { if (menu && !menu.hidden) closeMenu(); else openMenu(btn); }

  /* a card at the top of Settings (app.js renders SETCARDS there) */
  function addSettingsCard() {
    var A = window.CollectionApp;
    if (!A || !A.settingsCard || A.__helpCard) return;
    A.__helpCard = true;
    A.settingsCard(function () {
      return '<div class="card guidecard"><div><h3>New to Collection?</h3><p class="muted small">The training guide walks you through everything, one lesson at a time.</p></div>' +
        '<a class="btn primary" href="help/">Open the training guide</a></div>';
    }, true);
    if (/^#\/settings/.test(location.hash) && A.render) A.render();
  }

  /* ---------- wiring ---------- */
  function init() {
    var top = document.querySelector('header.top');
    if (top && !top.querySelector('.helpbtn')) {
      var b = document.createElement('button');
      b.className = 'helpbtn'; b.type = 'button'; b.title = 'Help (F1)'; b.setAttribute('aria-label', 'Help');
      b.textContent = '?';
      b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', function (e) { e.stopPropagation(); toggleMenu(b); });
      top.appendChild(b);
    }
    document.addEventListener('click', function (e) { if (menu && !menu.hidden && !menu.contains(e.target)) closeMenu(); });
    addSettingsCard();
    document.addEventListener('keydown', function (e) {
      if (e.key === 'F1' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); closeMenu(); toggleHelp(); }
      else if (e.key === 'Escape' && menu && !menu.hidden) { closeMenu(true); }
    });
    var force = /[?&]welcome\b/.test(location.search);
    if ((force || !seen()) && !window.__recovering) openSplash();
  }
  window.CollectionHelp = { openHelp: openHelp, openSplash: openSplash, guide: 'help/' };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
