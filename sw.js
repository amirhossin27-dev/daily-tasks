const prefix = 'daily-tasks:' + self.registration.scope + ':';
const cacheName = prefix + 'v15';
const shell = [
  './', './index.html', './style.css?v=14', './app.js?v=14', './model.js?v=13', './store.js?v=6', './swipe.js?v=11',
  './reorder.js?v=1', './speech.js?v=1',
  './manifest.webmanifest?v=b3', './favicon.ico', './checklist-16.png',
  './checklist-32.png', './checklist-180.png', './checklist-192.png', './checklist-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Refresh all files together, including those with an unchanged URL.
    const requests = shell.map(path => new Request(new URL(path, self.registration.scope), {cache: 'reload'}));
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request.mode === 'navigate' ? './' : request);
    return cached || fetch(request);
  })());
});
