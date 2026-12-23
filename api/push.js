// La tablet del organizador llama aquí al lanzar un juego: avisa a todos los móviles suscritos.
const {DB,jwt,fb}=require('./_push');
module.exports=async(req,res)=>{
  try{
    let b=req.body;if(typeof b==='string')try{b=JSON.parse(b)}catch(e){b={}}
    if(req.method!=='POST'||!b||String(b.k||'')!==String(process.env.KERST_PIN||'1234'))return res.status(403).json({ok:false});
    if(!DB||!process.env.VAPID_PRIVATE)return res.status(500).json({ok:false,err:'faltan variables en Vercel'});
    const subs=await (await fb('subs')).json()||{};
    const out=await Promise.all(Object.entries(subs).map(async([k,v])=>{
      let o;try{o=JSON.parse(v)}catch(e){return 'bad'}const ep=o&&o.sub&&o.sub.endpoint;if(!/^https:\/\//.test(ep||''))return 'bad';
      try{const r=await fetch(ep,{method:'POST',headers:{Authorization:'vapid t='+jwt(new URL(ep).origin)+', k='+process.env.VAPID_PUBLIC,TTL:'180',Urgency:'high','Content-Length':'0'}});
        if(r.status===404||r.status===410)await fb('subs/'+k,{method:'DELETE'});return r.status}catch(e){return 'err'}}));
    res.status(200).json({ok:true,sent:out.length,st:out});
  }catch(e){res.status(500).json({ok:false,err:String(e&&e.message||e)})}};
