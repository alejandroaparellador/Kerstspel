// Utilidades compartidas: lectura de Firebase por REST y envío de Web Push con VAPID (sin librerías).
const crypto=require('crypto');
const DB=(process.env.FIREBASE_DB_URL||'').replace(/\/+$/,''),ROOM=process.env.KERST_ROOM||'kerst';
const b64u=b=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromB64u=s=>Buffer.from(s.replace(/-/g,'+').replace(/_/g,'/'),'base64');
function key(){const pub=fromB64u(process.env.VAPID_PUBLIC||'');
  return crypto.createPrivateKey({key:{kty:'EC',crv:'P-256',x:b64u(pub.subarray(1,33)),y:b64u(pub.subarray(33,65)),d:process.env.VAPID_PRIVATE||''},format:'jwk'})}
function jwt(aud){const h=b64u(JSON.stringify({typ:'JWT',alg:'ES256'})),p=b64u(JSON.stringify({aud,exp:Math.floor(Date.now()/1e3)+12*3600,sub:process.env.PUSH_SUBJECT||'mailto:kerstspel@example.org'}));
  return h+'.'+p+'.'+b64u(crypto.sign('sha256',Buffer.from(h+'.'+p),{key:key(),dsaEncoding:'ieee-p1363'}))}
const fb=(p,o)=>fetch(DB+'/'+ROOM+'/'+p+'.json',o);
module.exports={DB,ROOM,jwt,fb};
