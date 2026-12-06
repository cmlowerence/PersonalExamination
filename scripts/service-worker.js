// CACHE and ASSETS are supplied by the frontend manifest.
const scope = new URL('./',self.location).pathname;
const shellPaths = new Set(ASSETS.map(path => new URL(path,self.location).pathname));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('personal-exam-shell-') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const route = url.pathname.slice(scope.length);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(scope) ||
    route.startsWith('api/') || route === 'admin' || route.startsWith('admin/')) return;
  const navigation = event.request.mode === 'navigate';
  if (!navigation && !shellPaths.has(url.pathname)) return;
  event.respondWith((async () => {
    try {
      return await fetch(event.request);
    } catch {
      const cache = await caches.open(CACHE);
      return (await cache.match(navigation ? './index.html' : event.request)) || Response.error();
    }
  })());
});
