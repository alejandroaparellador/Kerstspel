// Service worker de Kerstspel: abre la app sin conexión y muestra las alarmas aunque el navegador esté cerrado.
const LANG=new URL(location).searchParams.get('lang')==='es'?'es':'nl',CACHE='kerst-fb2';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/','/config.js','/manifest.json','/icon-192.png','/badge.png'])).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  // solo la página del juego se guarda como '/'; otras páginas (p. ej. /p/ del premio) van aparte y no la pisan
  const key=r.mode==='navigate'?((u.pathname==='/'||u.pathname==='/index.html')?'/':u.pathname):r;
  e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(key,cp))}return res}).catch(()=>caches.match(key)))});
self.addEventListener('push',e=>e.waitUntil((async()=>{
  let d=LANG==='es'?{title:'🎮 ¡TOCA JUEGO!',body:'¡Abre el juego ya!'}:{title:'🎮 SPEELTIJD!',body:'Open het spel nu!'};
  try{const r=await fetch('/api/note?lang='+LANG,{cache:'no-store'});if(r.ok)d=await r.json()}catch(x){}
  return self.registration.showNotification(d.title,{body:d.body,tag:'kerst-alarm',renotify:true,requireInteraction:true,vibrate:[500,150,500,150,800],icon:'/icon-192.png',badge:'/badge.png',data:{url:'/'}})})()));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
  const cs=await clients.matchAll({type:'window',includeUncontrolled:true});
  for(const c of cs){if('focus' in c)return c.focus()}
  return clients.openWindow('/')})())});
