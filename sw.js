const key='daily180-check-v1'
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./','./manifest.webmanifest']))))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 if(e.request.mode==='navigate') e.respondWith(fetch(e.request).catch(async()=> (await caches.open(key)).match('./')))
 else if(e.request.url===new URL('./manifest.webmanifest',self.location).href)e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))
})
