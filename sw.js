// Service Worker: App-Shell Cache-First, GitHub-API Network-Only.
// Bei jedem Release CACHE_VERSION erhöhen, damit Updates ankommen.
const CACHE_VERSION = 'lebensapp-v37';

const SHELL = [
  './',
  './index.html',
  './app.js',
  './books.js',
  './mobility.js',
  './finanzen.js',
  './kompass.js',
  './style.css',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    // cache: 'reload' umgeht den HTTP-Cache (GitHub Pages: 10 min), sonst könnte eine neue Version alte Dateien einlagern
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Nur eigene GET-Anfragen aus dem Cache bedienen; GitHub-API und alles andere geht direkt ans Netz.
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(event.request).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
