// Kerstspel v7 – servidor sin dependencias (Node 18+).  Uso:  PIN=1234 node server.js
// - El motor del juego vive dentro de index.html (<script id="engine">) y se carga aquí: una sola fuente de verdad.
// - Guarda el estado en state.json: si el portátil se apaga o se reinicia el servidor, los puntos y datos siguen ahí.
// - Web Push (alarmas con la pantalla bloqueada / navegador cerrado) con claves VAPID generadas en vapid.json.
const http=require('http'),fs=require('fs'),vm=require('vm'),crypto=require('crypto'),path=require('path');
const PIN=process.env.PIN||'1234',PORT=+process.env.PORT||3000,KEY=process.env.ANTHROPIC_API_KEY,SUBJ=process.env.PUSH_SUBJECT||'mailto:kerstspel@example.org';
const F=p=>path.join(__dirname,p),log=(...a)=>console.log(new Date().toLocaleTimeString(),...a);
if(/example\.org/.test(SUBJ))console.log('AVISO: pon PUSH_SUBJECT=mailto:tu@correo.com en jugar.bat (recomendado para que Apple acepte los avisos)');
process.on('uncaughtException',e=>log('ERROR',e&&e.stack||e));process.on('unhandledRejection',e=>log('ERROR',e&&e.stack||e));

// ---------- motor ----------
function html(){return fs.readFileSync(F('index.html'),'utf8')}
const ctx={console,Date,Math,JSON};vm.createContext(ctx);
vm.runInContext(html().match(/<script id="engine">([\s\S]*?)<\/script>/)[1]+';this.KerstEngine=KerstEngine;',ctx);
const KE=ctx.KerstEngine,C=KE.C;
let saved=null;try{saved=JSON.parse(fs.readFileSync(F('state.json'),'utf8'));log('Estado recuperado de state.json')}catch(e){}
const E=KE({pin:PIN,saved,onAlarm:ty=>pushAll(ty),onFact:(n,x)=>tr(x).then(o=>{const S=E.S();if(S.facts[n]&&S.facts[n].o===x){S.facts[n]=Object.assign({o:x},o);push()}})});

// ---------- persistencia ----------
let lastSave='';
function save(){try{const s=JSON.stringify(E.S());if(s===lastSave)return;fs.writeFileSync(F('state.json.tmp'),s);fs.renameSync(F('state.json.tmp'),F('state.json'));lastSave=s}catch(e){log('save',e.message)}}
setInterval(save,3000);
['SIGINT','SIGTERM'].forEach(s=>process.on(s,()=>{save();process.exit(0)}));

// ---------- traducción de los datos (opcional, con ANTHROPIC_API_KEY) ----------
async function tr(x){
  if(!KEY)return{nl:x,es:x};
  try{const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':KEY,'anthropic-version':'2023-06-01','content-type':'application/json'},
    body:JSON.stringify({model:'claude-haiku-5-5',max_tokens:400,messages:[{role:'user',content:'Translate this short sentence from a family game into Dutch and Spanish, keeping meaning and tone. Reply ONLY with JSON {"nl":"...","es":"..."}. Sentence: '+JSON.stringify(x)}]})});
    const o=JSON.parse((await r.json()).content[0].text.replace(/```json|```/g,'').trim());return{nl:String(o.nl).slice(0,250),es:String(o.es).slice(0,250)}}
  catch(e){return{nl:x,es:x}}}

// ---------- Web Push (VAPID, sin librerías) ----------
const b64u=b=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
let V;try{V=JSON.parse(fs.readFileSync(F('vapid.json'),'utf8'))}catch(e){
  const {publicKey,privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}),j=publicKey.export({format:'jwk'});
  V={pub:b64u(Buffer.concat([Buffer.from([4]),Buffer.from(j.x,'base64url'),Buffer.from(j.y,'base64url')])),priv:privateKey.export({format:'pem',type:'pkcs8'})};
  fs.writeFileSync(F('vapid.json'),JSON.stringify(V));log('Claves VAPID nuevas creadas (vapid.json)')}
let SUBS={};try{SUBS=JSON.parse(fs.readFileSync(F('subs.json'),'utf8'))}catch(e){}
const saveSubs=()=>{try{fs.writeFileSync(F('subs.json'),JSON.stringify(SUBS))}catch(e){}};
function jwt(aud){const h=b64u(JSON.stringify({typ:'JWT',alg:'ES256'})),p=b64u(JSON.stringify({aud,exp:Math.floor(Date.now()/1e3)+12*3600,sub:SUBJ}));
  const sig=crypto.sign('sha256',Buffer.from(h+'.'+p),{key:V.priv,dsaEncoding:'ieee-p1363'});return h+'.'+p+'.'+b64u(sig)}
async function sendPush(ep){
  try{const r=await fetch(ep,{method:'POST',headers:{Authorization:'vapid t='+jwt(new URL(ep).origin)+', k='+V.pub,TTL:'120',Urgency:'high'},signal:AbortSignal.timeout(8000)});
    if(r.status===404||r.status===410){delete SUBS[ep];saveSubs()}return r.status}catch(e){return 'err'}}
// Envía a los dispositivos que cumplan el filtro y deja en el log quién ha recibido qué (201 = aceptado por Google/Apple; 404/410 = suscripción muerta, se borra)
async function sendTo(filter,why){
  const eps=Object.keys(SUBS).filter(ep=>filter(SUBS[ep].n||'')),nm=eps.map(ep=>SUBS[ep].n||'?');
  if(!eps.length){log('Push ('+why+'): ningún dispositivo suscrito');return []}
  const st=await Promise.all(eps.map(sendPush)),out=eps.map((ep,i)=>({n:nm[i],s:st[i]}));
  log('Push ('+why+') →',out.map(o=>o.n+':'+o.s).join('  '));return out}
// Alarma + recordatorios a quien aún no ha pulsado "listo" (mismo tag en el SW: vuelve a vibrar/sonar)
const REMIND=[20,45,75];
// no molestamos a quien está en pausa o ha abandonado la partida
const isAct=n=>{const p=E.S().players[n];return !(p&&(p.left||p.away))};
function pushAll(ty){
  const gid=(E.S().g||{}).gid;
  sendTo(isAct,'alarma');
  REMIND.forEach(sec=>setTimeout(()=>{const S=E.S(),g=S.g;
    if(!g||g.gid!==gid||!(S.m==='alarm'||S.m==='intro'))return;
    sendTo(n=>isAct(n)&&!(g.ready&&g.ready[n]),'recordatorio '+sec+'s')},sec*1e3))}
const GN={nl:{q:'Kersttrivia',p:'Wie zou het eerst…?',f:'Van wie is dit feitje?',e:'Schatten!',r:'Reflexen!',d:'Teken en raad',t:'Rendierenrace'},es:{q:'Trivia navideña',p:'¿Quién es más probable?',f:'¿De quién es el dato?',e:'¡Estima!',r:'¡Reflejos!',d:'Dibuja y adivina',t:'Carrera de renos'}};

// ---------- clientes (SSE) ----------
const cl=new Set();
const isP=n=>!!E.S().players[n];
const PO={};// jugadores conectados por 'polling'
const online=()=>{const t=Date.now();return [...new Set([...cl].map(c=>c.n).concat(Object.keys(PO).filter(n=>t-PO[n]<6000)).filter(isP))]};
let onKey='';
function push(){const on=online();E.setOnline(on);const ok=on.join();
  cl.forEach(c=>{const s=JSON.stringify(E.pub(c.n));if(s!==c.l||ok!==onKey){c.l=s;try{c.res.write('data: {"t":'+Date.now()+','+s.slice(1)+'\n\n')}catch(e){}}});onKey=ok}
let tk=0;
setInterval(()=>{try{E.tick()}catch(e){log('tick',e.message)}push();
  if(++tk%12===0){const m='event: p\ndata: '+Date.now()+'\n\n';cl.forEach(c=>{try{c.res.write(m)}catch(e){}})}},250);

// ---------- Túnel + página de inicio ----------
let TUN='',CF=null;
function openBrowser(u){const cp=require('child_process');try{process.platform==='win32'?cp.exec('start "" "'+u+'"'):cp.exec((process.platform==='darwin'?'open ':'xdg-open ')+u)}catch(e){}}
function tunnel(){if(process.env.TUNNEL==='0')return;const cp=require('child_process');
  try{CF=cp.spawn('cloudflared',['tunnel','--no-autoupdate','--url','http://localhost:'+PORT],{shell:process.platform==='win32'})}catch(e){log('No se pudo arrancar cloudflared');return}
  const rd=d=>{const m=String(d).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);if(m&&!TUN){TUN=m[0];
    console.log('\n🌍 ENLACE ÚNICO PARA TODOS:  '+TUN+'\n   (organizador: mismo enlace → "🎛️ Soy el organizador" → PIN)\n');openBrowser('http://localhost:'+PORT+'/inicio')}};
  CF.stdout.on('data',rd);CF.stderr.on('data',rd);CF.on('error',()=>log('cloudflared no encontrado: instálalo o usa TUNNEL=0'));CF.on('exit',c=>{if(!TUN)log('cloudflared terminó ('+c+')')})}
process.on('exit',()=>{try{CF&&CF.kill()}catch(e){}});
const INICIO=()=>`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kerstspel – inicio</title>
<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:radial-gradient(circle at 50% 0,#1f4a3a,#0b1a22 70%);color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:20px}
h1{margin:0;font-size:clamp(28px,5vw,54px)}#q{background:#fff;padding:18px;border-radius:22px;box-shadow:0 20px 60px #0008}#q img,#q canvas{display:block;width:min(62vh,80vw)!important;height:auto!important;image-rendering:pixelated}
.u{font-size:clamp(16px,2.4vw,26px);font-weight:700;color:#ffd76a;word-break:break-all}.s{opacity:.8;max-width:700px;line-height:1.5}.w{font-size:22px;opacity:.85}</style></head><body>
<h1>🎄 Kerstspel – ¡escanea y juega!</h1><div id="q"><div class="w">⏳ Esperando el enlace de Cloudflare…</div></div><div class="u" id="u"></div>
<div class="s">📱 Todos escanean este mismo código (jugadores y tablet).<br>🎛️ Organizador: en la pantalla de entrada pulsa <b>«Soy el organizador»</b> y escribe el PIN.</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
<script>(function f(){fetch('/url').then(r=>r.json()).then(j=>{if(!j.url){setTimeout(f,1500);return}
document.getElementById('u').textContent=j.url;const q=document.getElementById('q');q.innerHTML='';
if(window.QRCode)new QRCode(q,{text:j.url,width:600,height:600,correctLevel:QRCode.CorrectLevel.M});else q.innerHTML='<div class="w" style="color:#000">'+j.url+'</div>'}).catch(()=>setTimeout(f,1500))})()</script></body></html>`;
// ---------- HTTP ----------
const MIME={'.png':'image/png','.json':'application/json','.js':'application/javascript; charset=utf-8'};
const HEAD='<link rel="manifest" href="/manifest.json"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="icon" href="/icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Kerstspel"><script>window.SRV=1</script>';
function body(req,max){return new Promise((ok,ko)=>{let b='';req.on('data',d=>{b+=d;if(b.length>max){ko(new Error('big'));req.destroy()}});req.on('end',()=>ok(b));req.on('error',ko)})}
http.createServer(async(req,res)=>{
  try{
  const u=new URL(req.url,'http://x'),q=u.searchParams,p=u.pathname;
  if(p==='/s'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.write('retry: 2000\n\n');
    const n=q.get('n')||'',c={res,n:isP(n)?n:(n==='@host'&&q.get('k')===PIN)?'@host':'',l:''};
    cl.add(c);req.on('close',()=>{cl.delete(c);push()});
    c.l=JSON.stringify(E.pub(c.n));res.write('data: {"t":'+Date.now()+','+(n==='@host'&&c.n!=='@host'?'"host":false,':'')+c.l.slice(1)+'\n\n');push();return}
  if(p==='/auth'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:q.get('k')===PIN}))}
  if(p==='/inicio'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'});return res.end(INICIO())}
  if(p==='/url'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({url:TUN}))}
  if(p==='/p'){const n=q.get('n')||'',vw=isP(n)?n:(n==='@host'&&q.get('k')===PIN)?'@host':'';if(isP(vw)){const nw=!PO[vw]||Date.now()-PO[vw]>6000;PO[vw]=Date.now();if(nw)push()}
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end('{"t":'+Date.now()+','+(n==='@host'&&vw!=='@host'?'"host":false,':'')+JSON.stringify(E.pub(vw)).slice(1))}
  if(p==='/a'&&req.method==='POST'){const b=await body(req,3e5);let r=null;try{r=E.act(JSON.parse(b));push()}catch(e){}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(r&&typeof r==='object'?r:{ok:!!r}))}
  if(p==='/push'&&req.method==='POST'){const o=JSON.parse(await body(req,1e4));if(o&&o.sub&&/^https:\/\//.test(o.sub.endpoint||'')){SUBS[o.sub.endpoint]={n:o.n||'',t:Date.now()};saveSubs();log('Alarmas activadas:',o.n||'?')}res.writeHead(200);return res.end('ok')}
  if(p==='/test'||p==='/subs'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});if(q.get('k')!==PIN)return res.end('{"ok":false}');
    if(p==='/subs')return res.end(JSON.stringify(Object.keys(SUBS).map(ep=>({n:SUBS[ep].n,desde:new Date(SUBS[ep].t).toLocaleString(),servicio:new URL(ep).hostname}))));
    const only=q.get('n');return res.end(JSON.stringify(await sendTo(n=>!only||n===only,'prueba')))}
  if(p==='/vapid'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end(V.pub)}
  if(p==='/note'){const l=q.get('lang')==='es'?'es':'nl',S=E.S(),ty=S.g&&S.g.ty;res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    return res.end(JSON.stringify(l==='es'?{title:'🎮 ¡TOCA JUEGO!',body:(ty?GN.es[ty]+' — ':'')+'¡abre el juego ya!'}:{title:'🎮 SPEELTIJD!',body:(ty?GN.nl[ty]+' — ':'')+'open het spel nu!'}))}
  if(p==='/r'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(Object.keys(E.S().players)))}
  if(p==='/sw.js'||p==='/manifest.json'||/^\/(icon-\d+|apple-touch-icon)\.png$/.test(p)){
    const f=F(p.slice(1));if(!fs.existsSync(f)){res.writeHead(404);return res.end()}
    res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':p==='/sw.js'?'no-cache':'max-age=86400'});return fs.createReadStream(f).pipe(res)}
  if(p==='/'||p==='/index.html'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-cache'});return res.end(html().replace('<!--SRV-->',HEAD))}
  res.writeHead(404);res.end('404')
  }catch(e){log('http',e.message);try{res.writeHead(500);res.end()}catch(_){}}
}).listen(PORT,'0.0.0.0',()=>{
  const ips=Object.values(require('os').networkInterfaces()).flat().filter(i=>i&&i.family==='IPv4'&&!i.internal).map(i=>i.address);
  console.log('\n🎄 Kerstspel v7 en marcha\n   Jugadores:   http://localhost:'+PORT+ips.map(i=>'  |  http://'+i+':'+PORT).join('')+
    '\n   Organizador: mismo enlace → «Soy el organizador» → PIN '+PIN+'\n   Página con el QR: http://localhost:'+PORT+'/inicio\n   Probar alarmas:  http://localhost:'+PORT+'/test?k='+PIN+'   (lista de dispositivos: /subs?k='+PIN+')\n');tunnel()});
