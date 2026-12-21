const key='daily180-work-v4'
const files=['./','./icon.png','./sync.js?v=4','./auth.js','./manifest.webmanifest']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(key)
 await cache.addAll(files.map(path=>new Request(path,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await caches.delete('daily180-work-v2');await caches.delete('daily180-work-v3')
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 if(e.request.mode==='navigate')e.respondWith((async()=>{
  const c=await caches.open(key)
  try{
   const r=await fetch(e.request,{cache:'no-cache',signal:AbortSignal.timeout(5500)})
   if(r.ok)return r
  }catch{}
  return await c.match('./')||Response.error()
 })())
 else e.respondWith(caches.open(key).then(async c=>await c.match(e.request)||fetch(e.request)))
})
