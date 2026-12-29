import {createClient} from '@supabase/supabase-js';
import fcm from './lib/legacy-fcm.cjs';
import mensajes from './lib/legacy-push-mensajes.cjs';
// Netlify Scheduled Function, no HTTP público de envío. Cada 5 min en producción.
export const config={schedule:'*/5 * * * *'};
const url='https://ubfkhtkmlvutwdivmoff.supabase.co';
const reply=(status,payload)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export default async function handler(){
  const key=process.env.FONDO_LEGACY_SERVICE_ROLE_KEY;
  if(!key)return reply(503,{ok:false,codigo:'CONFIG_SUPABASE'});
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(resource,opts={})=>fetch(resource,{...opts,signal:AbortSignal.timeout(3000)})}});
  try{
    const prepared=await db.rpc('legacy_push_preparar');
    if(prepared.error)throw new Error('PREPARAR');
    if(!prepared.data?.habilitado)return reply(200,{ok:true,habilitado:false});
    if(prepared.data.entregas_listas===0)return reply(200,{ok:true,procesadas:0});
    // Comprueba credenciales antes de reclamar: si Firebase no está disponible, no se pierden entregas.
    let cred;
    try{cred=await fcm.credentials();}catch(_){return reply(503,{ok:false,codigo:'CONFIG_OAUTH_FCM'});}
    const claim=await db.rpc('legacy_push_reclamar',{p_limite:5});
    if(claim.error)throw new Error('RECLAMAR');
    const results=await Promise.allSettled((claim.data||[]).map(async d=>{
      const args={p_id:d.id,p_reclamo:d.reclamo};
      const valid=await db.rpc('legacy_push_validar_entrega',args);
      if(valid.error)throw new Error('VALIDAR');
      if(valid.data!==true)return 'OMITIDA';
      const result=await mensajes.enviar(d.token,d.tipo,d.dias,cred);
      const final=await db.rpc('legacy_push_finalizar',{...args,p_resultado:result});
      if(final.error||final.data!==true)throw new Error('FINALIZAR');
      return result;
    }));
    const counts={};for(const r of results){const k=r.status==='fulfilled'?r.value:'PENDIENTE_DE_VERIFICAR';counts[k]=(counts[k]||0)+1;}
    console.info('Legacy push automático',JSON.stringify(counts)); // sólo totales, nunca tokens, claves ni datos personales
    return reply(200,{ok:true,procesadas:results.length,resultados:counts});
  }catch(_){console.warn('Legacy push: error de procesamiento sin datos sensibles');return reply(500,{ok:false,codigo:'PROCESAMIENTO'});}
}
