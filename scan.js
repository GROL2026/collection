/* Barcode and label scanner for the Bottles tab (phones and laptops with a camera). Opens the rear camera full screen, reads a
   UPC/EAN barcode and hands the number to CollectionShop.lookup(); or, on "Photo of label", grabs the frame and hands the picture
   to CollectionShop.label() for Claude to read. Uses the browser's built-in BarcodeDetector where there is one
   (Chrome on Android); elsewhere (iPhone Safari, Firefox) it loads the ZXing decoder from vendor/ the first time it is needed.
   The camera needs https (or localhost). */
(function () {
'use strict';
if (typeof document === 'undefined') return;
var ZX_SRC = 'vendor/zxing-browser-0.2.1.min.js', FORMATS = ['upc_a', 'ean_13', 'upc_e', 'ean_8'];
var dlg, video, stream, timer, zxControls, done = false;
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
    '<div class="scbot"><button type="button" class="scshot" data-scshot="1">Take photo</button><input type="file" id="scfile" accept="image/*" capture="environment" hidden>' +
    '<form class="scform" id="scform"><input id="sccode" inputmode="numeric" pattern="[0-9 ]*" placeholder="Or type the barcode number" autocomplete="off" aria-label="Barcode number"><button class="primary">Look up</button></form></div></div>';
  document.body.appendChild(dlg);
  video = $('video', dlg);
  dlg.addEventListener('click', function (e) {
    if (e.target.closest('[data-scx]')) close();
    else if (e.target.closest('[data-scmode]')) setMode(e.target.closest('[data-scmode]').dataset.scmode);
    else if (e.target.closest('[data-scshot]')) { if (stream && video && video.videoWidth) shootVideo(); else $('#scfile', dlg).click(); }
  });
  $('#scfile', dlg).addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var img = new Image(), u = URL.createObjectURL(f);
    img.onload = function () { URL.revokeObjectURL(u); shoot(img, img.naturalWidth, img.naturalHeight); };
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
  dlg.classList.toggle('lab', MODE === 'label');
  Array.prototype.forEach.call(dlg.querySelectorAll('[data-scmode]'), function (b) { b.setAttribute('aria-selected', String(b.dataset.scmode === MODE)); });
  msg(MODE === 'label' ? (stream ? 'Fill the tall box with the front label, then tap Take photo' : 'Tap Take photo to photograph the front label') : 'Point at the barcode; it reads by itself');
}
/* label photo from the live camera: keep only what is inside the tall guide box (plus a little margin), so the label
   fills the picture even with the bottle at a comfortable distance */
function shootVideo() {
  var iw = video.videoWidth, ih = video.videoHeight, vr = video.getBoundingClientRect(), fr = $('.scframe', dlg).getBoundingClientRect();
  var k = Math.max(vr.width / iw, vr.height / ih), ox = (vr.width - iw * k) / 2, oy = (vr.height - ih * k) / 2;   /* object-fit: cover */
  var mx = fr.width * 0.08, my = fr.height * 0.06;
  var sx = Math.max(0, (fr.left - vr.left - mx - ox) / k), sy = Math.max(0, (fr.top - vr.top - my - oy) / k);
  var sw = Math.min(iw - sx, (fr.width + 2 * mx) / k), sh = Math.min(ih - sy, (fr.height + 2 * my) / k);
  if (!(sw > 50 && sh > 50)) { sx = 0; sy = 0; sw = iw; sh = ih; }
  shoot(video, sw, sh, sx, sy);
}
/* scale to at most 2000 px on the long side (enough to read small print) and hand it over as JPEG */
function shoot(src, w, h, sx, sy) {
  if (done || !w || !h) return;
  var k = Math.min(1, 2000 / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, sx || 0, sy || 0, w, h, 0, 0, c.width, c.height);
  var data = c.toDataURL('image/jpeg', 0.85);
  done = true;
  try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) {}
  close();
  if (window.CollectionShop) window.CollectionShop.label(data);
}
function msg(t) { var m = $('#scmsg', dlg); if (m) m.textContent = t; }
function stop() {
  clearInterval(timer); timer = null;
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
  if (window.CollectionShop) window.CollectionShop.lookup(code);
}
function loadZX() {
  return new Promise(function (ok, no) {
    if (window.ZXingBrowser) return ok();
    var s = document.createElement('script'); s.src = ZX_SRC; s.onload = function () { ok(); }; s.onerror = function () { no(new Error('decoder')); };
    document.head.appendChild(s);
  });
}
async function native() {
  if (!('BarcodeDetector' in window)) return false;
  try {
    var have = await window.BarcodeDetector.getSupportedFormats(), fm = FORMATS.filter(function (f) { return have.indexOf(f) >= 0; });
    if (!fm.length) return false;
    var det = new window.BarcodeDetector({ formats: fm }), busy = false;
    timer = setInterval(function () {
      if (busy || MODE !== 'barcode' || !video || video.readyState < 2) return;
      busy = true;
      det.detect(video).then(function (rs) { busy = false; for (var i = 0; i < rs.length; i++) if (valid(rs[i].rawValue) || /^[01]\d{7}$/.test(rs[i].rawValue)) return found(rs[i].rawValue); })
        .catch(function () { busy = false; });
    }, 150);
    return true;
  } catch (e) { return false; }
}
async function zxing() {
  msg('Loading the scanner\u2026');
  await loadZX();
  setMode(MODE);
  var reader = new window.ZXingBrowser.BrowserMultiFormatOneDReader();
  zxControls = await reader.decodeFromStream(stream, video, function (res) {
    if (!res || MODE !== 'barcode') return;
    var t = res.getText ? res.getText() : res.text;
    if (valid(t) || /^[01]\d{7}$/.test(t)) found(t);
  });
}
async function open() {
  ui(); done = false;
  $('#sccode', dlg).value = '';
  setMode(MODE);
  if (!dlg.open) dlg.showModal();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch (e) {
    dlg.classList.add('nocam');
    msg(e && e.name === 'NotAllowedError' ? 'Camera blocked: allow camera access for this site in your browser settings. Meanwhile, Front label takes a photo, or type the barcode number.' : 'No live camera here. Front label takes a photo, or type the barcode number.');
    return;
  }
  dlg.classList.remove('nocam');
  setMode(MODE);
  if (!dlg.open) return stop();   /* closed while asking for permission */
  video.srcObject = stream;
  try { await video.play(); } catch (e) {}
  try { if (!(await native())) await zxing(); }
  catch (e) { msg('The scanner couldn\'t start. Type the number below.'); }
}
document.addEventListener('click', function (e) { if (e.target.closest('[data-sscan]')) open(); });
window.CollectionScan = { open: open, valid: valid, upcE2A: upcE2A };
})();
