// Texto de la notificación (el service worker lo pide al recibir la alarma).
const {fb}=require('./_push');
const GN={nl:{q:'Kersttrivia',p:'Wie zou het eerst…?',f:'Van wie is dit feitje?',e:'Schatten!',r:'Reflexen!',d:'Teken en raad',t:'Rendierenrace',m:'Muziekquiz'},es:{q:'Trivia navideña',p:'¿Quién es más probable?',f:'¿De quién es el dato?',e:'¡Estima!',r:'¡Reflejos!',d:'Dibuja y adivina',t:'Carrera de renos',m:'Música'}};
module.exports=async(req,res)=>{const l=req.query.lang==='es'?'es':'nl';let ty=null;try{ty=await (await fb('meta/ty')).json()}catch(e){}
  res.setHeader('Cache-Control','no-store');
  if(ty==='test')return res.status(200).json(l==='es'?{title:'🔔 Prueba de alarma',body:'Si ves esto, las alarmas te llegan ✔'}:{title:'🔔 Alarmtest',body:'Zie je dit? Dan werken de alarmen ✔'});
  res.status(200).json(l==='es'?{title:'🎮 ¡TOCA JUEGO!',body:(GN.es[ty]?GN.es[ty]+' — ':'')+'¡abre el juego ya!'}:{title:'🎮 SPEELTIJD!',body:(GN.nl[ty]?GN.nl[ty]+' — ':'')+'open het spel nu!'})};
