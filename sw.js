/* সার্ভিস ওয়ার্কার — অফলাইনেও অ্যাপ/সাইট চলবে (ছবি, ডাটা, ফন্ট, আইকন সহ)
   • পেজ/স্ক্রিপ্ট/ডাটা: আগে নেট, না পেলে জমা থাকা কপি (তাই CMS এর নতুন তথ্য অনলাইনে তাৎক্ষণিক দেখা যাবে)
   • ছবি/ফন্ট/আইকন: জমা থাকাটাই আগে দেখায়, পেছনে নতুনটা আনে */
const V = 'ov-v2';
const STATIC = V + '-static';
const RT = V + '-rt';
const MAX_RT = 500;
const SCOPE = new URL('./', self.location).href;
const SHELL = ['./', 'rating.js', 'visitor.js', 'live.js', 'manifest.webmanifest', 'images/logo.svg', 'app-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(STATIC);
    await Promise.allSettled(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.indexOf('ov-') === 0 && k !== STATIC && k !== RT).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function keyFor(href) {
  const u = new URL(href);
  u.searchParams.delete('t');
  u.searchParams.delete('r');
  return u.href;
}

function timeout(p, ms) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(t); res(v); }, (er) => { clearTimeout(t); rej(er); });
  });
}

let trimming = false;
async function trim(cache) {
  if (trimming) return;
  trimming = true;
  try {
    const keys = await cache.keys();
    const extra = keys.length - MAX_RT;
    for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
  } finally {
    trimming = false;
  }
}

function good(res) {
  return res && (res.ok || res.type === 'opaque');
}

function offlinePage() {
  return new Response(
    "<!DOCTYPE html><html lang='bn'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>অফলাইন</title></head><body style='font-family:sans-serif;text-align:center;padding:60px 20px;background:#121e31;color:#fff'><h2>ইন্টারনেট নেই</h2><p>একবার ইন্টারনেটে সাইটটি খুললে পরে অফলাইনেও চলবে।</p></body></html>",
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

async function networkFirst(req, ms, isNav) {
  const cache = await caches.open(RT);
  const key = keyFor(req.url);
  try {
    const res = await timeout(fetch(req), ms);
    if (good(res)) { cache.put(key, res.clone()); trim(cache); }
    return res;
  } catch (err) {
    const hit = (await cache.match(key)) || (await caches.match(key));
    if (hit) return hit;
    if (isNav) {
      const idx = (await cache.match(SCOPE)) || (await caches.match(SCOPE));
      return idx || offlinePage();
    }
    throw err;
  }
}

async function swr(req, e) {
  const cache = await caches.open(RT);
  const key = keyFor(req.url);
  const hit = (await cache.match(key)) || (await caches.match(key));
  const net = fetch(req).then((res) => {
    if (good(res)) { cache.put(key, res.clone()); trim(cache); }
    return res;
  }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  const res = await net;
  return res || new Response('', { status: 504 });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  if (url.href.indexOf('translate') !== -1) return;
  const same = url.origin === self.location.origin;
  const p = url.pathname;
  if (same && (p.indexOf('/api/admin') === 0 || p.indexOf('/admin') === 0 || p === '/moderate.html')) return;

  if (req.mode === 'navigate') {
    e.respondWith(networkFirst(req, 5000, true));
    return;
  }
  const isData = /\.json$/.test(p) || p === '/api/content' || p === '/api/ratings';
  const isCode = same && /\.(js|css|html|webmanifest)$/.test(p);
  if (isData || isCode) {
    e.respondWith(networkFirst(req, 6000, false));
    return;
  }
  e.respondWith(swr(req, e));
});
