// Service Worker for Loob PWA
//
// Only cache content-hashed build assets and small static files. HTML, RSC
// payloads and API responses always go straight to the network: the old
// cache-first worker could pin a phone to an outdated app shell forever.
const CACHE_NAME = 'loob-cache-v2';
const PRECACHE_URLS = [
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function') {
  self.addEventListener('install', (event) => {
    event.waitUntil(
      caches
        .open(CACHE_NAME)
        .then((cache) => cache.addAll(PRECACHE_URLS))
        .then(() => self.skipWaiting())
    );
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))
        );
        await self.clients.claim();
      })()
    );
  });

  self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Navigations, API calls and React Server Component payloads must never
    // be served from cache, so a deploy reaches phones on the next load.
    if (request.mode === 'navigate') return;
    if (url.pathname.startsWith('/api/')) return;
    if (request.headers.get('RSC') === '1') return;

    // Immutable, content-hashed build files can safely be cache-first.
    const cacheable =
      url.pathname.startsWith('/_next/static/') ||
      url.pathname.startsWith('/icons/') ||
      url.pathname === '/manifest.json';
    if (!cacheable) return;

    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        });
      })
    );
  });
} else {
  console.warn('Service worker file was loaded outside of a service worker context');
}
