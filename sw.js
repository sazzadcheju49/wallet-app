const CACHE_NAME = 'wallet-v1';
const MAX_CACHE_ENTRIES = 60;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  'https://sazzadcheju49.github.io/portal-app/portalBridge.js?v=1',
  'https://sazzadcheju49.github.io/portal-app/dataSync.js?v=1'
];

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_CACHE_ENTRIES) {
    const excess = keys.length - MAX_CACHE_ENTRIES;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(
      PRECACHE_URLS.map((url) =>
        cache.add(url).catch(() => {})
      )
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith('wallet-') && k !== CACHE_NAME)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept cross-origin requests (e.g. api.github.com, googleapis.com)
  if (url.origin !== self.location.origin) return;

  // Navigation requests (ignoreSearch: true so ?syncToken=...&autosync=1 loads offline)
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached =
        (await cache.match(req, { ignoreSearch: true })) ||
        (await cache.match('./index.html')) ||
        (await cache.match('./'));
      if (cached) return cached;

      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put('./index.html', fresh.clone()).then(() => trimCache(cache));
        }
        return fresh;
      } catch (err) {
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })());
    return;
  }

  // Same-origin non-navigation GET requests: cache-first, exact URL match (no ignoreSearch)
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req);
    if (cached) return cached;

    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok && url.pathname.startsWith('/wallet-app/')) {
        cache.put(req, fresh.clone()).then(() => trimCache(cache));
      }
      return fresh;
    } catch (err) {
      return Response.error();
    }
  })());
});
