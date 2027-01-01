/* Hossam Felefal platform - service worker.
   Rule: the document and the code are always fetched from the network first,
   so a new deploy shows up on the next load. Only images/fonts are served from cache. */
const V="hossam-v42";
const SHELL=["./","index.html","css/app.css","css/v4.css","js/config.js","js/app.js","js/v5.js","manifest.webmanifest","icons/icon.svg"];

self.addEventListener("install",e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).catch(()=>{}));
});

self.addEventListener("activate",e=>{
  e.waitUntil((async()=>{
    const ks=await caches.keys();
    await Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message",e=>{ if(e.data&&e.data.type==="SKIP_WAITING") self.skipWaiting(); });

const NET_TIMEOUT=4000;
function timed(p,ms){return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),ms))])}

async function networkFirst(req,fallback){
  const cache=await caches.open(V);
  try{
    const r=await timed(fetch(req,{cache:"no-store"}),NET_TIMEOUT);
    if(r&&r.ok&&r.type==="basic") cache.put(req,r.clone());
    return r;
  }catch(e){
    const hit=await cache.match(req);
    if(hit) return hit;
    if(fallback) return fallback;
    throw e;
  }
}

self.addEventListener("fetch",e=>{
  const req=e.request;
  if(req.method!=="GET") return;
  const u=new URL(req.url);
  if(u.origin!==self.location.origin) return;

  const isDoc=req.mode==="navigate";
  const isCode=/\.(js|css|json|webmanifest|html)$/i.test(u.pathname);

  if(isDoc){
    e.respondWith((async()=>{
      try{ return await networkFirst(req); }
      catch(e){ return (await caches.match("index.html")) || (await caches.match("./")) || Response.error(); }
    })());
    return;
  }
  if(isCode){ e.respondWith(networkFirst(req)); return; }

  e.respondWith((async()=>{
    const cache=await caches.open(V);
    const hit=await cache.match(req);
    if(hit) return hit;
    try{
      const r=await fetch(req);
      if(r&&r.ok&&r.type==="basic") cache.put(req,r.clone());
      return r;
    }catch(e){ return hit || Response.error(); }
  })());
});
