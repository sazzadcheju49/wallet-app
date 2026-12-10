const CACHE_NAME = 'wallet-v1';
const CACHE_PREFIX = 'wallet-';
const MAX_CACHE_ITEMS = 40;
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './bridge.js',
  './icon.svg'
];

function putCapped(cache, request, response) {
  return cache.put(request, response).then(() => cache.keys()).then((keys) => {
    if (keys.length <= MAX_CACHE_ITEMS) return;
    const excess = keys.slice(0, keys.length - MAX_CACHE_ITEMS);
    return Promise.all(excess.map((k) => cache.delete(k)));
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html', { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((resp) => {
          if (resp && resp.ok && resp.type === 'basic') {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => putCapped(c, './index.html', copy));
          }
          return resp;
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => putCapped(c, req, copy));
        }
        return resp;
      });
    })
  );
});
