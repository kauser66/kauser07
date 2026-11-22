/* live.js — (ক) CMS এ কিছু বদলালে সাইট/অ্যাপ খোলা থাকার অবস্থাতেই নিজে থেকে বদলে যায় (প্রতি ২৫ সেকেন্ড)
   (খ) Google অনুবাদ চালু থাকলেও পপআপের × বাটন যেন কাজ করে ও অনুবাদে নষ্ট না হয়
   (গ) অফলাইনের জন্য সব ছবি আগে থেকেই ডিভাইসে জমা রাখা (সার্ভিস ওয়ার্কারের মাধ্যমে) */
(function () {
  /* ===== (খ) অনুবাদের সময় বাটন নষ্ট না হওয়ার ব্যবস্থা ===== */
  var KEEP = '.vr-x,.vp-x,.vp-no,.vp-go,#vp-fab,#vp-ib,#wl-ov,#vp-inst';
  function mark(root) {
    if (!root || !root.querySelectorAll) return;
    var list = root.querySelectorAll(KEEP);
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute('translate') !== 'no') list[i].setAttribute('translate', 'no');
    }
    if (root.matches && root.matches(KEEP) && root.getAttribute('translate') !== 'no') root.setAttribute('translate', 'no');
  }
  mark(document);
  if ('MutationObserver' in window) {
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var a = muts[i].addedNodes;
        for (var j = 0; j < a.length; j++) if (a[j].nodeType === 1) mark(a[j]);
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('.vr-x,.vp-x,.vp-no,.vp-go');
    if (b && b !== t) {
      e.stopPropagation();
      e.preventDefault();
      b.click();
    }
  }, true);

  /* ===== (গ) অফলাইনের জন্য ছবি আগে থেকে জমা রাখা ===== */
  var warmed = {};
  function abs(u) { try { return new URL(u, location.href).href; } catch (e) { return ''; } }
  function collectUrls() {
    var urls = {};
    var imgs = document.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var s = imgs[i].getAttribute('data-s') || imgs[i].getAttribute('src');
      if (s) urls[abs(s)] = 1;
    }
    var seen = 0;
    (function walk(o, d) {
      if (!o || d > 5 || seen > 4000) return;
      seen++;
      if (Array.isArray(o)) { o.forEach(function (x) { walk(x, d + 1); }); return; }
      if (typeof o === 'object') {
        ['photo', 'photo2', 'logo'].forEach(function (k) {
          if (typeof o[k] === 'string' && o[k] && typeof imgSrc === 'function') urls[abs(imgSrc(o[k]))] = 1;
        });
        Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') walk(o[k], d + 1); });
      }
    })(typeof DATA !== 'undefined' ? DATA : null, 0);
    return Object.keys(urls);
  }
  function warm() {
    if (!navigator.onLine || (navigator.connection && navigator.connection.saveData)) return;
    var list = collectUrls().filter(function (u) { return u && u.indexOf('data:') !== 0 && !warmed[u]; });
    var i = 0, run = 0;
    function next() {
      while (run < 3 && i < list.length) {
        var u = list[i++];
        warmed[u] = 1;
        run++;
        var same = u.indexOf(location.origin) === 0;
        fetch(u, same ? {} : { mode: 'no-cors' }).catch(function () {}).then(function () { run--; next(); });
      }
    }
    next();
  }
  setTimeout(warm, 9000);

  /* ===== (ক) লাইভ আপডেট ===== */
  var FILES = ['village', 'member', 'dev', 'news', 'people', 'mosque', 'school', 'madrasa', 'graveyard', 'bazar', 'mor', 'volunteers', 'community', 'gallery', 'events', 'settings'];
  var last = null, busy = false;

  function overlayOpen() {
    var ids = ['modal', 'vr-ov', 'vp-ov'];
    for (var i = 0; i < ids.length; i++) {
      var e = document.getElementById(ids[i]);
      if (e && e.classList.contains('on')) return true;
    }
    return !!document.getElementById('wl-ov');
  }

  function signature() {
    return Promise.all(FILES.map(function (k) {
      return fetchJ('data/' + k + '.json').then(function (j) { return j ? JSON.stringify(j) : ''; }).catch(function () { return ''; });
    })).then(function (a) { return a.join('|'); });
  }

  function check() {
    if (busy || document.hidden || !navigator.onLine) return;
    if (typeof fetchJ !== 'function' || typeof load !== 'function' || typeof render !== 'function') return;
    busy = true;
    signature().then(function (s) {
      if (s.replace(/\|/g, '') === '') return;
      if (last === null) { last = s; return; }
      if (s === last || overlayOpen()) return;
      last = s;
      var y = window.scrollY;
      return load().then(function () {
        render();
        window.scrollTo({ top: y, left: 0, behavior: 'instant' });
        setTimeout(warm, 3000);
      });
    }).catch(function () {}).then(function () { busy = false; });
  }

  setTimeout(check, 8000);
  setInterval(check, 25000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  window.addEventListener('online', function () { check(); setTimeout(warm, 2000); });
  window.addEventListener('focus', check);
})();
