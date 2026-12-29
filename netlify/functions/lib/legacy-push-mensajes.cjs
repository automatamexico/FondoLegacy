const {credentials}=require('./legacy-fcm.cjs');
function mensaje(tipo,dias){
  const tit='Fondo Legacy';
  const cuerpos={ahorro:'Se registró una aportación a tu ahorro. Consulta tu cuenta.',pago:'Se registró un pago de tu préstamo. Consulta tu cuenta.',renovacion_pagada:'Tu renovación fue registrada. Consulta tu cuenta.',afore:'Se registró una aportación a tu AFORE. Consulta tu cuenta.'};
  if(cuerpos[tipo])return {title:tit,body:cuerpos[tipo]};
  if(!Number.isInteger(dias)||dias<0||dias>3)throw new Error('Recordatorio inválido');
  const asunto=tipo==='recordatorio_pago'?'Tu próximo pago':tipo==='recordatorio_renovacion'?'Tu renovación':null;
  if(!asunto)throw new Error('Tipo inválido');
  return {title:tit,body:asunto+(dias===0?' vence hoy.':dias===1?' vence mañana.':` vence en ${dias} días.`)+' Consulta tu cuenta.'};
}
async function enviar(token,tipo,dias,cred){
  try{
    const c=cred||await credentials();
    const r=await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(c.projectId)}/messages:send`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(6500),headers:{'Content-Type':'application/json',Authorization:`Bearer ${c.token}`},body:JSON.stringify({message:{token,notification:mensaje(tipo,dias),data:{open_url:'https://www.fondolegacy.com/'},android:{priority:'HIGH',ttl:tipo.startsWith('recordatorio_')?'300s':'3600s'}}})});
    const body=await r.json().catch(()=>null);
    if(r.ok)return body?.name?'ACEPTADA':'INDETERMINADA';
    if(Array.isArray(body?.error?.details)&&body.error.details.some(d=>d?.errorCode==='UNREGISTERED'))return 'UNREGISTERED';
    // Sólo se reintenta un rechazo explícito y transitorio; error de conexión = incierto.
    if(body?.error && [429,500,503].includes(r.status))return 'REINTENTAR';
    return body?.error?'RECHAZADA':'INDETERMINADA';
  }catch(_){return 'INDETERMINADA';}
}
module.exports={mensaje,enviar};
