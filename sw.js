const prefix='daily-tasks:'+self.registration.scope+':';
const cacheName=prefix+'v2';
const shell=['./','./index.html','./style.css','./app.js','./model.js','./store.js','./manifest.webmanifest','./checklist-16.png','./checklist-32.png','./checklist-180.png','./checklist-192.png','./checklist-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith(prefix)&&name!==cacheName) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const cached=await cache.match(event.request.mode==='navigate'?'./':event.request);
    return cached || fetch(event.request);
  })());
});
