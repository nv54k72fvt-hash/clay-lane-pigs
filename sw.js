'use strict';
const cacheName='clay-lane-pigs-7c8d3193d683dcc6';
const local=name=>new URL(name,self.registration.scope).href;
const files=['./','index.html','react.min.js','react-dom.min.js','farm.js','style.css','icon.png','icon-192.png','icon-512.png','paddock.svg','tape.png','manifest.webmanifest'].map(local);
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  for(const url of files){
   const result=await fetch(url,{cache:'reload',credentials:'omit',redirect:'error'});
   if(!result.ok)throw Error('Incomplete app download.');
   await cache.put(url,result);
  }
 })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('clay-lane-pigs-')&&key!==cacheName)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!files.includes(req.url))return;
 event.respondWith(caches.open(cacheName).then(async c=>(await c.match(req.url))||fetch(req)));
});
