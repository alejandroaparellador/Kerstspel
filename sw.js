// Service worker de Kerstspel: abre la app sin conexión y muestra las alarmas aunque el navegador esté cerrado.
const LANG=new URL(location).searchParams.get('lang')==='es'?'es':'nl',CACHE='kerst-v2';
const DEF=LANG==='es'?{title:'🎮 ¡TOCA JUEGO!',body:'¡Abre el juego ya!'}:{title:'🎮 SPEELTIJD!',body:'Open het spel nu!'};
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/','/manifest.json','/icon-192.png'])).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin||['/s','/note','/vapid','/r','/p','/test','/subs'].includes(u.pathname))return;
  const key=r.mode==='navigate'?'/':r;
  e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(key,cp))}return res}).catch(()=>caches.match(key)))});
// Con la pantalla apagada el móvil puede tardar en tener red: pedimos el texto al servidor máximo 1,2 s y, si no llega, mostramos el de por defecto (la alarma nunca espera a la red).
self.addEventListener('push',e=>e.waitUntil((async()=>{
  let d=DEF;
  try{const ac=new AbortController(),to=setTimeout(()=>ac.abort(),1200);
    const r=await fetch('/note?lang='+LANG,{cache:'no-store',signal:ac.signal});clearTimeout(to);if(r.ok)d=await r.json()}catch(x){}
  return self.registration.showNotification(d.title||DEF.title,{body:d.body||DEF.body,tag:'kerst-alarm',renotify:true,requireInteraction:true,silent:false,vibrate:[500,150,500,150,800,150,800],timestamp:Date.now(),icon:'/icon-192.png',badge:'/icon-192.png',data:{url:'/'}})})()));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{
  const cs=await clients.matchAll({type:'window',includeUncontrolled:true});
  for(const c of cs){if('focus' in c)return c.focus()}
  return clients.openWindow('/')})())});
