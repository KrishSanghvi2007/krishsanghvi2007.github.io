// Keeps the game on the phone, so that it opens with no signal. What's kept is shown at once, and a
// newer edition is fetched behind it for next time.
// The creatures' pictures are a file each. They come one at a time, after the game's open, and whichever
// are still missing are asked for again the next time. The build writes the list.
const BEASTS=["beasts/0.js","beasts/1.js","beasts/2.js","beasts/3.js","beasts/4.js","beasts/5.js","beasts/6.js","beasts/7.js","beasts/8.js","beasts/9.js","beasts/10.js","beasts/11.js","beasts/12.js","beasts/13.js","beasts/14.js","beasts/15.js","beasts/16.js","beasts/17.js","beasts/18.js","beasts/19.js","beasts/20.js","beasts/21.js","beasts/22.js","beasts/23.js","beasts/24.js","beasts/25.js","beasts/26.js","beasts/27.js","beasts/28.js","beasts/29.js","beasts/30.js","beasts/31.js","beasts/32.js","beasts/33.js","beasts/34.js","beasts/35.js","beasts/36.js","beasts/37.js","beasts/38.js","beasts/39.js","beasts/40.js","beasts/41.js","beasts/42.js","beasts/43.js","beasts/44.js","beasts/45.js","beasts/46.js","beasts/47.js","beasts/48.js","beasts/49.js","beasts/50.js","beasts/51.js","beasts/52.js","beasts/53.js","beasts/54.js","beasts/55.js","beasts/56.js","beasts/57.js","beasts/58.js","beasts/59.js","beasts/66.js","beasts/67.js","beasts/68.js","beasts/69.js","beasts/70.js","beasts/71.js","beasts/72.js","beasts/73.js","beasts/74.js","beasts/75.js","beasts/76.js","beasts/77.js","beasts/78.js","beasts/79.js","beasts/80.js","beasts/81.js","beasts/82.js","beasts/83.js","beasts/84.js","beasts/85.js","beasts/86.js","beasts/87.js","beasts/88.js","beasts/89.js","beasts/90.js","beasts/91.js","beasts/92.js","beasts/93.js","beasts/94.js","beasts/95.js","beasts/96.js","beasts/97.js","beasts/98.js","beasts/99.js","beasts/100.js","beasts/101.js","beasts/102.js","beasts/103.js","beasts/104.js","beasts/105.js","beasts/106.js","beasts/107.js","beasts/108.js","beasts/109.js","beasts/110.js","beasts/111.js","beasts/112.js","beasts/113.js","beasts/114.js","beasts/115.js","beasts/116.js","beasts/117.js","beasts/118.js","beasts/119.js","beasts/120.js","beasts/121.js","beasts/122.js","beasts/123.js","beasts/124.js","beasts/125.js","beasts/126.js","beasts/127.js","beasts/128.js","beasts/129.js","beasts/130.js","beasts/131.js","beasts/132.js","beasts/133.js","beasts/134.js","beasts/135.js","beasts/136.js","beasts/137.js","beasts/138.js","beasts/139.js","beasts/140.js","beasts/141.js","beasts/142.js","beasts/143.js","beasts/144.js","beasts/145.js","beasts/146.js","beasts/147.js","beasts/148.js","beasts/149.js","beasts/all.js"]
const KEEP='oxford-game',FILES=['index.html','app.webmanifest','icon-180.png','icon-192.png','icon-512.png']
// One host answers index.html with a redirect, and a page may not be opened with an answer that was
// redirected, so what's kept is always a plain copy.
const keep=async(c,key)=>{
 const r=await fetch(key,{cache:'no-cache'});if(!r.ok)throw Error(key+' '+r.status)
 const plain=new Response(await r.blob(),{headers:{'content-type':r.headers.get('content-type')||''}})
 await c.put(key,plain.clone());return plain
}
let filling=null
const fill=()=>filling||=caches.open(KEEP).then(async c=>{for(const f of BEASTS)if(!await c.match(f))await keep(c,f)}).catch(()=>{}).finally(()=>filling=null)
self.addEventListener('install',e=>e.waitUntil(caches.open(KEEP).then(c=>Promise.all(FILES.map(f=>keep(c,f)))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith(new URL(registration.scope).pathname))return
 const last=u.pathname.slice(new URL(registration.scope).pathname.length),key=!last||last==='index'?'index.html':last;if(!FILES.includes(key)&&!BEASTS.includes(key))return
 if(key==='index.html')e.waitUntil(fill())
 e.respondWith(caches.open(KEEP).then(async c=>{
  const had=await c.match(key),fresh=keep(c,key)
  if(had){e.waitUntil(fresh.catch(()=>{}));return had}
  return fresh}))
})
