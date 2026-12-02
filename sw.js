const CACHE = 'evensquare-v4';
const SHELL = ['./', './index.html', './styles.css', './config.js', './import.js', './sync.js', './app.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './privacy.html', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (/googleapis\.com$|(^|\.)google\.com$/.test(u.hostname)) return; // never cache Google API / sign-in / Picker
  // network-first for own files (fresh updates), cache fallback offline; stale-while-revalidate for CDN libs
  if (u.origin === location.origin) {
    // URLs with a query (e.g. ?code=… coming back from Google sign-in) are never stored; offline they fall back to the plain page
    const key = u.search ? u.origin + u.pathname : e.request;
    e.respondWith(fetch(e.request).then(r => { if (!u.search && r.ok) { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); } return r; }).catch(() => caches.match(key)));
  } else {
    e.respondWith(caches.match(e.request).then(hit => {
      const net = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); } return r; }).catch(() => hit);
      return hit || net;
    }));
  }
});
