/* SFR Dive Team – offline support.
   Keeps a copy of the app so it opens with no signal (lakes, boats, rural sites).
   Network first, so updates still arrive as soon as there is a signal; the saved copy is used when there isn't.
   Data calls to Google (the Sheet) are never cached here – the page keeps its own last-loaded copy. */
const CACHE = 'sfrdive-app-v1';
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './icon-192.png', './apple-touch-icon.png',
  './sandbox/', './sandbox/index.html', './sandbox/manifest.webmanifest'];
const WAIT_MS = 5000;   // weak signal: give up on the network after 5 s and use the saved copy

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null)))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const keyOf = u => u.origin + u.pathname.replace(/index\.html$/, '');   // ?c=80-1, ?b=…, ?v=… all share one saved page
function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), ms)); }

self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url), same = u.origin === self.location.origin, font = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (font) {   // fonts never change: saved copy first
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); return res; })));
    return;
  }
  if (!same) return;
  e.respondWith(Promise.race([fetch(r), timeout(WAIT_MS)])
    .then(res => { if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(keyOf(u), c)); } return res; })
    .catch(() => caches.match(keyOf(u)).then(hit => hit || caches.match(r, { ignoreSearch: true }))
      .then(hit => hit || (r.mode === 'navigate' ? caches.match(keyOf(new URL(u.pathname.includes('/sandbox/') ? 'sandbox/' : './', self.registration.scope))) : null))
      .then(hit => hit || Response.error())));
});
