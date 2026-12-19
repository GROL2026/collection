/* Barcode and label scanner for the Bottles tab (phones and laptops with a camera). Opens the rear camera full screen, reads a
   UPC/EAN barcode and hands the number to CollectionShop.lookup(); or, on "Photo of label", grabs the frame and hands the picture
   to CollectionShop.label() for Claude to read. Uses the browser's built-in BarcodeDetector where there is one
   (Chrome on Android); elsewhere (iPhone Safari, Firefox) it loads the ZXing decoder from vendor/ the first time it is needed.
   The camera needs https (or localhost). */
(function () {
'use strict';
if (typeof document === 'undefined') return;
var ZX_SRC = 'vendor/zxing-browser-0.2.1.min.js', FORMATS = ['upc_a', 'ean_13', 'upc_e', 'ean_8'];
var dlg, video, stream, track, caps = {}, torchOn = false, timer, zxControls, zxReader, done = false, SIDE = false, INV = false, UPC = '', LAST = { code: '', n: 0, t: 0 };   /* UPC: a barcode already scanned, waiting for its label photo; LAST: live reads must agree twice */   /* SIDE: adding a side/back photo to the label just read; INV: Shelf inventory mode (results go to the Shelf, no analysis) */
var MKEY = 'collection.scan.mode', MODE = 'barcode';   /* 'barcode' (wide guide, reads by itself) or 'label' (tall guide, take a photo) */
try { if (localStorage.getItem(MKEY) === 'label') MODE = 'label'; } catch (e) {}
function $(s, e) { return (e || document).querySelector(s); }

/* GTIN check digit, so a misread never triggers a lookup */
function valid(code) {
  var d = String(code || '').replace(/\D/g, '');
  if ([8, 12, 13, 14].indexOf(d.length) < 0) return false;
  var sum = 0, w = 3;
  for (var i = d.length - 2; i >= 0; i--, w = w === 3 ? 1 : 3) sum += Number(d[i]) * w;
  return (10 - (sum % 10)) % 10 === Number(d[d.length - 1]);
}
/* UPC-E (6 digits between number system and check digit) to UPC-A, so both spellings of a code match */
function upcE2A(e) {
  if (!/^[01]\d{7}$/.test(e)) return e;
  var n = e[0], d = e.slice(1, 7), c = e[7], x = d[5], m;
  if (x <= '2') m = d.slice(0, 2) + x + '0000' + d.slice(2, 5);
  else if (x === '3') m = d.slice(0, 3) + '00000' + d.slice(3, 5);
  else if (x === '4') m = d.slice(0, 4) + '00000' + d[4];
  else m = d.slice(0, 5) + '0000' + x;
  return n + m + c;
}
function ui() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog'); dlg.id = 'scanner'; dlg.setAttribute('aria-label', 'Scan a barcode');
  dlg.innerHTML = '<div class="scwrap"><video playsinline muted autoplay></video><div class="scframe"><i></i></div>' +
    '<div class="sctop"><div class="scmodes" role="tablist"><button type="button" role="tab" data-scmode="barcode">Barcode</button><button type="button" role="tab" data-scmode="label">Front label</button></div>' +
    '<button type="button" class="scclose" data-scx="1" aria-label="Close">\u00d7</button></div><div class="scmsg" id="scmsg"></div>' +
    '<div class="scbot"><button type="button" class="sctorch" data-sctorch="1" hidden>Light</button><button type="button" class="scshot" data-scshot="1">Take photo</button><input type="file" id="scfile" accept="image/*" capture="environment" hidden>' +
    '<button type="button" class="scsnap" data-scsnap="1">Trouble reading? Take a photo of the barcode</button><input type="file" id="scbfile" accept="image/*" capture="environment" hidden>' +
    '<form class="scform" id="scform"><input id="sccode" inputmode="numeric" pattern="[0-9 ]*" placeholder="Or type the barcode number" autocomplete="off" aria-label="Barcode number"><button class="primary">Look up</button></form></div></div>';
  document.body.appendChild(dlg);
  video = $('video', dlg);
  dlg.addEventListener('click', function (e) {
    if (e.target.closest('[data-scx]')) close();
    else if (e.target.closest('[data-scmode]')) setMode(e.target.closest('[data-scmode]').dataset.scmode);
    else if (e.target.closest('[data-sctorch]')) torch(!torchOn);
    else if (e.target.closest('[data-scsnap]')) $('#scbfile', dlg).click();
    else if (e.target.closest('[data-scshot]')) { if (stream && video && video.videoWidth) shootVideo(); else $('#scfile', dlg).click(); }
  });
  $('#scfile', dlg).addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var img = new Image(), u = URL.createObjectURL(f);
    img.onload = function () { URL.revokeObjectURL(u); shoot(img, img.naturalWidth, img.naturalHeight); };
    img.onerror = function () { URL.revokeObjectURL(u); msg('That photo couldn\'t be opened. Try again.'); };
    img.src = u; e.target.value = '';
  });
  $('#scbfile', dlg).addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var img = new Image(), u = URL.createObjectURL(f);
    msg('Reading the photo\u2026');
    img.onload = function () { URL.revokeObjectURL(u); stillDecode(img); };
    img.onerror = function () { URL.revokeObjectURL(u); msg('That photo couldn\'t be opened. Try again.'); };
    img.src = u; e.target.value = '';
  });
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  $('#scform', dlg).addEventListener('submit', function (e) {
    e.preventDefault();
    var v = $('#sccode', dlg).value.replace(/\D/g, '');
    if (v.length === 8) v = upcE2A(v);
    if (!valid(v)) { msg('That number doesn\'t check out. Look at all the digits under the bars.'); return; }
    found(v);
  });
  return dlg;
}
function setMode(m) {
  MODE = m === 'label' ? 'label' : 'barcode';
  try { localStorage.setItem(MKEY, MODE); } catch (e) {}
  if (!dlg) return;
  zoom();
  dlg.classList.toggle('lab', MODE === 'label');
  Array.prototype.forEach.call(dlg.querySelectorAll('[data-scmode]'), function (b) { b.setAttribute('aria-selected', String(b.dataset.scmode === MODE)); });
  msg(MODE === 'label' ? (SIDE ? (stream ? 'Turn the bottle: fill the box with the side or back of the label, then tap Take photo' : 'Tap Take photo to photograph the side or back of the label') : stream ? 'Fill the tall box with the front label, then tap Take photo' : 'Tap Take photo to photograph the front label') : 'Fill the box with the barcode (sideways is fine); it reads by itself');
}
/* camera tuning where the browser allows it (mostly Android Chrome): continuous focus, a little zoom for barcodes so the
   phone can stay far enough back to focus, and a torch button for dim stores */
async function tune() {
  track = stream && stream.getVideoTracks()[0]; caps = {};
  try { caps = (track && track.getCapabilities) ? track.getCapabilities() : {}; } catch (e) {}
  if (caps.focusMode && caps.focusMode.indexOf('continuous') >= 0) { try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {} }
  var tb = $('[data-sctorch]', dlg); if (tb) { tb.hidden = !caps.torch; tb.setAttribute('aria-pressed', 'false'); }
  torchOn = false; zoom();
}
function zoom() {
  if (!track || !caps.zoom) return;
  var z = MODE === 'barcode' ? Math.min(caps.zoom.max, Math.max(caps.zoom.min, 2)) : caps.zoom.min;
  track.applyConstraints({ advanced: [{ zoom: z }] }).catch(function () {});
}
function torch(on) {
  if (!track || !caps.torch) return;
  track.applyConstraints({ advanced: [{ torch: !!on }] }).then(function () { torchOn = !!on; var tb = $('[data-sctorch]', dlg); if (tb) tb.setAttribute('aria-pressed', String(torchOn)); }).catch(function () {});
}
/* the part of the camera frame inside the guide box (plus margin), in video pixels */
function boxRect(margin) {
  var iw = video.videoWidth, ih = video.videoHeight, vr = video.getBoundingClientRect(), fr = $('.scframe', dlg).getBoundingClientRect();
  var k = Math.max(vr.width / iw, vr.height / ih), ox = (vr.width - iw * k) / 2, oy = (vr.height - ih * k) / 2;   /* object-fit: cover */
  var mx = fr.width * margin, my = fr.height * margin;
  var sx = Math.max(0, (fr.left - vr.left - mx - ox) / k), sy = Math.max(0, (fr.top - vr.top - my - oy) / k);
  var sw = Math.min(iw - sx, (fr.width + 2 * mx) / k), sh = Math.min(ih - sy, (fr.height + 2 * my) / k);
  return sw > 50 && sh > 50 ? { x: sx, y: sy, w: sw, h: sh } : { x: 0, y: 0, w: iw, h: ih };
}
/* draw src (or part of it) into a canvas no longer than max px, optionally turned 90 degrees (barcodes printed sideways) */
var CV = [document.createElement('canvas'), document.createElement('canvas')];
function toCanvas(src, r, max, turn, slot) {
  var k = Math.min(1, max / Math.max(r.w, r.h)), w = Math.round(r.w * k), h = Math.round(r.h * k), c = CV[slot || 0], g;
  c.width = turn ? h : w; c.height = turn ? w : h; g = c.getContext('2d', { willReadFrequently: true });
  if (turn) { g.translate(h, 0); g.rotate(Math.PI / 2); }
  g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, w, h);
  return c;
}
function zxTry(c) {
  try { var res = zxReader.decodeFromCanvas(c), t = res.getText ? res.getText() : res.text; if (valid(t) || /^[01]\d{7}$/.test(t)) return t; } catch (e) {}
  return '';
}
/* a still photo of the barcode: try it straight and turned, at two sizes */
async function stillDecode(img) {
  var r = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  if ('BarcodeDetector' in window) {
    try { var det = new window.BarcodeDetector({ formats: FORMATS }), rs = await det.detect(img); for (var i = 0; i < rs.length; i++) if (valid(rs[i].rawValue)) return found(rs[i].rawValue); } catch (e) {}
  }
  try { await loadZX(); if (!zxReader) zxReader = new window.ZXingBrowser.BrowserMultiFormatOneDReader(new Map([[3, true]])); } catch (e) { return msg('The reader couldn\'t load. Type the number below.'); }
  var tries = [[2000, false], [2000, true], [1000, false], [1000, true]];
  for (var j = 0; j < tries.length; j++) { var t = zxTry(toCanvas(img, r, tries[j][0], tries[j][1])); if (t) return found(t); }
  msg('Couldn\'t read that photo. Get closer, keep it sharp and straight, or type the number below.');
}
/* label photo from the live camera: keep only what is inside the tall guide box (plus a little margin), so the label
   fills the picture even with the bottle at a comfortable distance */
/* Taking three frames over ~0.3 s and keeping the sharpest avoids the shake from tapping the button, the main cause of
   "too blurry to read" on the small print (proof, batch). */
var shooting = false;
function sharpness(src, r) {
  var c = toCanvas(src, r, 320, false, 1), g = c.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height).data, w = c.width, s = 0;
  for (var y = 1; y < c.height - 1; y += 2) for (var x = 1; x < w - 1; x += 2) {
    var i = (y * w + x) * 4, v = d[i + 1], dx = d[i + 5] - v, dy = d[i + w * 4 + 1] - v; s += dx * dx + dy * dy;
  }
  return s;
}
function shootVideo() {
  if (shooting || done) return;
  shooting = true; msg('Hold still\u2026');
  var r = boxRect(0.07), best = null, bestS = -1, k = 0;
  (function grab() {
    var c = document.createElement('canvas'); c.width = Math.round(r.w); c.height = Math.round(r.h);
    c.getContext('2d').drawImage(video, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    var sc = sharpness(c, { x: 0, y: 0, w: c.width, h: c.height }); if (sc > bestS) { bestS = sc; best = c; }
    if (++k < 3 && stream) return setTimeout(grab, 150);
    shooting = false; shoot(best, best.width, best.height);
  })();
}
/* scale to at most 2000 px on the long side (enough to read small print) and hand it over as JPEG */
function shoot(src, w, h, sx, sy) {
  if (done || !w || !h) return;
  var k = Math.min(1, 2000 / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, sx || 0, sy || 0, w, h, 0, 0, c.width, c.height);
  var data = c.toDataURL('image/jpeg', 0.88), o = { add: SIDE, upc: UPC, upcP: UPC ? null : decodeStill(c) };
  done = true;
  try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) {}
  close();
  if (INV && window.CollectionShelf && window.CollectionShelf.invLabel) window.CollectionShelf.invLabel(data, o);
  else if (window.CollectionShop) window.CollectionShop.label(data, o);
}
function msg(t) { var m = $('#scmsg', dlg); if (m) m.textContent = t; }
function stop() {
  clearInterval(timer); timer = null;
  if (torchOn) torch(false);
  track = null; caps = {};
  try { if (zxControls) zxControls.stop(); } catch (e) {} zxControls = null;
  if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
  stream = null; if (video) video.srcObject = null;
}
function close() { stop(); if (dlg && dlg.open) dlg.close(); }
function found(code) {
  if (done) return; done = true;
  if (code.length === 8 && /^[01]/.test(code)) code = upcE2A(code);
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
  close();
  if (INV && window.CollectionShelf && window.CollectionShelf.invBarcode) window.CollectionShelf.invBarcode(code);
  else if (window.CollectionShop) window.CollectionShop.lookup(code);
}
/* A live read counts only when the same number comes twice within 2 s: curved, shiny bottle labels make the decoder misread a
   digit or two now and then, and some misreads still pass the check digit (Weller 12 was saved under two numbers that way). */
function hit(code) {
  var now = Date.now();
  if (code === LAST.code && now - LAST.t < 2000) LAST.n++; else LAST = { code: code, n: 1, t: now };
  LAST.t = now;
  if (LAST.n >= 2) { found(code); return true; }
  return false;
}
/* any barcode in a still picture (a label photo often shows the back-label barcode), or '' */
async function decodeStill(c) {
  try {
    if ('BarcodeDetector' in window) {
      var rs = await new window.BarcodeDetector({ formats: FORMATS }).detect(c);
      for (var i = 0; i < rs.length; i++) if (valid(rs[i].rawValue)) return rs[i].rawValue;
    }
    if (!window.ZXingBrowser) return '';   /* don't download the decoder just for this */
    if (!zxReader) zxReader = new window.ZXingBrowser.BrowserMultiFormatOneDReader(new Map([[3, true]]));
    for (var t = 0; t < 2; t++) { var x = zxTry(toCanvas(c, { x: 0, y: 0, w: c.width, h: c.height }, 1600, t === 1, 1)); if (x && valid(x)) return x; }
  } catch (e) {}
  return '';
}
function loadZX() {
  return new Promise(function (ok, no) {
    if (window.ZXingBrowser) return ok();
    var s = document.createElement('script'); s.src = ZX_SRC; s.onload = function () { ok(); }; s.onerror = function () { no(new Error('decoder')); };
    document.head.appendChild(s);
  });
}
/* Built-in detector (Chrome on Android): alternate the whole frame with an enlarged crop of the guide box; after a few
   seconds without a read, bring in ZXing on the box as a second opinion, and show a tip. */
async function native() {
  if (!('BarcodeDetector' in window)) return false;
  try {
    var have = await window.BarcodeDetector.getSupportedFormats(), fm = FORMATS.filter(function (f) { return have.indexOf(f) >= 0; });
    if (!fm.length) return false;
    var det = new window.BarcodeDetector({ formats: fm }), busy = false, n = 0, t0 = Date.now(), tipped = false;
    loadZX().then(function () { if (!zxReader) zxReader = new window.ZXingBrowser.BrowserMultiFormatOneDReader(new Map([[3, true]])); }).catch(function () {});
    timer = setInterval(function () {
      if (busy || done || MODE !== 'barcode' || !video || video.readyState < 2 || !video.videoWidth) return;
      busy = true; n++;
      var slow = Date.now() - t0 > 3500;
      var src = n % 2 === 0 ? toCanvas(video, boxRect(0.12), 1600, false, 1) : toCanvas(video, { x: 0, y: 0, w: video.videoWidth, h: video.videoHeight }, 1600, false, 1);   /* the camera now runs at up to 4K: hand the detector a smaller picture */
      if (slow && !tipped) { tipped = true; msg('Hold steady about a hand\u2019s width away' + (caps.torch ? '; tap Light if it\u2019s dim' : '') + '. Sideways is fine.'); }
      det.detect(src).then(function (rs) {
        for (var i = 0; i < rs.length; i++) if (valid(rs[i].rawValue) || /^[01]\d{7}$/.test(rs[i].rawValue)) { busy = false; if (hit(rs[i].rawValue)) return; break; }
        if (slow && zxReader && n % 3 === 0) { var t = zxTry(toCanvas(video, boxRect(0.12), 1280, (n % 6) === 0, 0)); if (t) { busy = false; if (hit(t)) return; } }
        busy = false;
      }).catch(function () { busy = false; });
    }, 130);
    return true;
  } catch (e) { return false; }
}
/* ZXing (iPhone Safari, Firefox): decode the guide-box area of each frame ourselves, alternating straight and turned 90
   degrees, with "try harder" on. Cropping to the box gives the decoder more pixels per bar than the whole frame would. */
async function zxing() {
  msg('Loading the scanner\u2026');
  await loadZX();
  if (!zxReader) zxReader = new window.ZXingBrowser.BrowserMultiFormatOneDReader(new Map([[3, true]]));   /* 3 = TRY_HARDER */
  setMode(MODE);
  var n = 0, busy = false;
  timer = setInterval(function () {
    if (busy || done || MODE !== 'barcode' || !video || video.readyState < 2 || !video.videoWidth) return;
    busy = true;
    try {
      var r = boxRect(0.12), t = zxTry(toCanvas(video, r, 1280, (n++ % 2) === 1, 0));
      if (!t && n % 4 === 0) t = zxTry(toCanvas(video, { x: 0, y: 0, w: video.videoWidth, h: video.videoHeight }, 1280, (n % 8) === 0, 1));   /* now and then, the whole frame, straight or turned */
      if (t) hit(t);
    } finally { busy = false; }
  }, 120);
}
async function open(opts) {
  SIDE = !!(opts && opts.side); INV = !!(opts && opts.inventory); UPC = (opts && opts.upc) || '';
  if (!SIDE && opts && opts.mode) MODE = opts.mode;
  ui(); done = false; shooting = false; LAST = { code: '', n: 0, t: 0 };
  if (SIDE) MODE = 'label';
  $('#sccode', dlg).value = '';
  setMode(MODE);
  if (!dlg.open) dlg.showModal();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
  } catch (e) {
    dlg.classList.add('nocam');
    msg(e && e.name === 'NotAllowedError' ? 'Camera blocked: allow camera access for this site in your browser settings. Meanwhile, Front label takes a photo, or type the barcode number.' : 'No live camera here. Front label takes a photo, or type the barcode number.');
    return;
  }
  dlg.classList.remove('nocam');
  setMode(MODE);
  tune();
  if (!dlg.open) return stop();   /* closed while asking for permission */
  video.srcObject = stream;
  try { await video.play(); } catch (e) {}
  try { if (!(await native())) await zxing(); }
  catch (e) { msg('The scanner couldn\'t start. Type the number below.'); }
}
document.addEventListener('click', function (e) { if (e.target.closest('[data-sscan]')) open(); });
window.CollectionScan = { open: open, valid: valid, upcE2A: upcE2A };
})();
