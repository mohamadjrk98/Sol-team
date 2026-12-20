// v3: bump this whenever visibility/consent rules change so old cached pages are purged on activate.
const CACHE_NAME = 'sol-team-public-v3';
const CORE_ASSETS = ['/', '/volunteers', '/impact', '/transparency', '/manifest.json', '/logo.png', '/team-banner.jpg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function canCache(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/api/')) return false;
  if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return false;
  // Individual member pages and cards contain personal data; never keep copies offline.
  if (url.pathname.startsWith('/volunteers/')) return false;
  if (url.pathname === '/join') return false;
  if (url.pathname === '/team-entry' || url.pathname.startsWith('/team-entry/')) return false;
  return true;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!canCache(request)) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') return (await caches.match('/')) || Response.error();
        return Response.error();
      })
  );
});
