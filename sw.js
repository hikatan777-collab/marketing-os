/* Marketing OS — service worker: makes the app open offline after the first visit.
   Strategy: network first (always the latest version when online), cache as fallback (offline).
   Only the app's own files are cached. User data lives in IndexedDB and is never touched here. */
'use strict';
const CACHE = 'marketing-os-v20'; // bump when files are added/removed
const APP_FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './css/calendar.css', './css/strategy-map.css',
  './js/core.js', './js/content.js', './js/calc.js', './js/schema.js', './js/components.js', './js/money.js', './js/charts.js',
  './js/views-home.js', './js/views-entity.js', './js/views-analysis.js', './js/views-strategy.js',
  './js/views-design.js', './js/views-operation.js', './js/views-improve.js', './js/views-system.js', './js/google.js', './js/auth.js','./js/sync.js', './js/cloud.js', './js/gapps.js', './js/views-mail.js', './js/views-org.js', './js/views-finance.js', './js/views-bench.js', './js/instagram.js', './js/views-strategy-map.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(APP_FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('marketing-os-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // fonts etc.: browser default
  if (url.pathname.endsWith('/tests.html') || url.pathname.includes('/js/tests.js') || url.pathname.includes('/api/')) return;
  // always ask the server whether the file changed (skip the browser's 10-minute cache), so an update shows on the next open
  const fresh = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req, { cache: 'no-cache' });
  e.respondWith(
    fresh.then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
