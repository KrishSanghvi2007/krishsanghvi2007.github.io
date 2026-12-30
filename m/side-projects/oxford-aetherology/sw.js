// Keeps the game on the phone, so that it opens with no signal. What's kept is shown at once, and a
// newer edition is fetched behind it for next time.
const KEEP='oxford-game',FILES=['index.html','app.webmanifest','icon-180.png','icon-192.png','icon-512.png']
// One host answers index.html with a redirect, and a page may not be opened with an answer that was
// redirected, so what's kept is always a plain copy.
const keep=async(c,key)=>{
 const r=await fetch(key,{cache:'no-cache'});if(!r.ok)throw Error(key+' '+r.status)
 const plain=new Response(await r.blob(),{headers:{'content-type':r.headers.get('content-type')||''}})
 await c.put(key,plain.clone());return plain
}
self.addEventListener('install',e=>e.waitUntil(caches.open(KEEP).then(c=>Promise.all(FILES.map(f=>keep(c,f)))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith(new URL(registration.scope).pathname))return
 const last=u.pathname.split('/').pop(),key=!last||last==='index'?'index.html':last;if(!FILES.includes(key))return
 e.respondWith(caches.open(KEEP).then(async c=>{
  const had=await c.match(key),fresh=keep(c,key)
  if(had){e.waitUntil(fresh.catch(()=>{}));return had}
  return fresh}))
})
