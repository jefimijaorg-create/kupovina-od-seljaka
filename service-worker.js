const CACHE_NAME="naruci-domace-shell-v1";
const SHELL=["./","./index.html","./zajednicki.css","./spa-aplikacija.js","./modul-ture.js","./modul-proizvodi.js","./podaci-ture.js","./podaci-proizvodi.js","./manifest.json"];
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET"||new URL(request.url).origin!==self.location.origin)return;
 const url=new URL(request.url);
 if(url.pathname.includes("/rest/v1/"))return; // база: uvek mrežni zahtev, bez zastarelog cache-a
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).catch(()=>caches.match("./index.html")));
  return;
 }
 event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
  if(response.ok&&response.type==="basic"){
   const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));
  }
  return response;
 })));
});
