import { supabase } from '../supabaseClient';

const rpc=async(nombre,args={},signal)=>{
  let req=supabase.rpc(nombre,args);
  if(signal)req=req.abortSignal(signal);
  const {data,error}=await req;
  if(error)throw new Error(error.message || 'No se pudo consultar o registrar la mora.');
  return data;
};
export async function consultarMora(id,signal){
  const d=await rpc('legacy_moras_consultar',{p_id_pago:id},signal);
  if(!d || d.revision==null || !Array.isArray(d.dias) || !Array.isArray(d.historial))throw new Error('No se pudo verificar la mora.');
  return d;
}
export async function consultarMoras(signal){
  const d=await rpc('legacy_moras_listado',{},signal);
  if(!Array.isArray(d))throw new Error('Respuesta de moras inválida.');
  return d;
}
export async function gestionarMora(detalle,decision){
  const r=await rpc('legacy_moras_gestionar',{
    p_solicitud:decision.solicitud,p_id_pago:detalle.id_pago,p_revision:decision.revision,
    p_accion:decision.accion,p_dias:decision.dias,p_motivo:decision.motivo,p_pin:decision.pin,
    p_cobrar:decision.cobrar,p_forma_pago:decision.forma||null,p_referencia:decision.referencia||null,
  });
  if(!r || r.id_pago==null)throw new Error('No se pudo confirmar la decisión. Consulta el historial antes de repetirla.');
  window.dispatchEvent(new Event('legacy:moras-actualizada'));
  window.dispatchEvent(new Event('legacy:tesoreria-actualizada'));
  return r;
}
export const formatoMora=n=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(n||0));
export const centavosMora=n=>Math.round(Number(n||0)*100);
export const sumaMora=(filas,campo)=>filas.reduce((s,r)=>s+centavosMora(r[campo]),0)/100;
export const tieneMora=d=>Boolean(d && (Number(d.dias_sin_decidir)>0 || Number(d.por_cobrar)>0));
export const borradorMora=()=>({accion:'',dias:'1',motivo:'',pin:'',cobrar:false,forma:'',referencia:null});
export function calcularDecision(d,b){
  const pendientes=(d?.dias||[]).filter(x=>x.estado==='pendiente').sort((a,c)=>String(a.dia).localeCompare(String(c.dia)));
  const aplicar=b.accion==='completa'||b.accion==='parcial';
  const n=b.accion==='completa'?pendientes.length:b.accion==='parcial'?Number(b.dias):0;
  const diasValidos=!aplicar||(Number.isInteger(n)&&n>=1&&n<=pendientes.length);
  const aplicado=aplicar&&diasValidos?sumaMora(pendientes.slice(0,n),'importe'):0;
  const condonado=b.accion==='condonar'?Number(d.sin_decidir):aplicar&&diasValidos?(centavosMora(d.sin_decidir)-centavosMora(aplicado))/100:0;
  const cobro=b.accion==='cobrar'?Number(d.por_cobrar):aplicar&&b.cobrar?(centavosMora(d.por_cobrar)+centavosMora(aplicado))/100:0;
  const reversa=b.accion==='anular_cobro'?(d.historial||[]).find(x=>x.id===b.referencia&&Number(x.cobrado)>0):null;
  const revertido=reversa && (d.historial||[]).some(x=>x.referencia===reversa.id);
  const accionValida=(aplicar && diasValidos && pendientes.length>0)||
    (b.accion==='condonar'&&pendientes.length>0)||(b.accion==='pendiente'&&tieneMora(d))||
    (b.accion==='cobrar'&&cobro>0)||(b.accion==='anular_cobro'&&!!reversa&&!revertido);
  return {n,aplicado,condonado,cobro,reversa,accionValida,aplicar};
}
export function prepararDecision(d,b,solicitud,enPago=false){
  const x=calcularDecision(d,b);
  if(!x.accionValida || !/^\d{6}$/.test(b.pin) || !b.motivo.trim() || b.motivo.trim().length>1000)throw new Error('Selecciona una decisión, captura el motivo y tu PIN administrativo.');
  if(x.aplicar&&b.cobrar&&x.cobro<=0)throw new Error('No hay mora monetaria que cobrar.');
  if(enPago&&b.accion==='anular_cobro')throw new Error('Anula el cobro en el módulo de moras.');
  const recibe=b.accion==='cobrar'||(x.aplicar&&b.cobrar);
  if(recibe&&!enPago&&!['Efectivo','Transferencia'].includes(b.forma))throw new Error('Selecciona la forma de pago.');
  return {solicitud,revision:d.revision,accion:x.aplicar?'aplicar':b.accion,dias:x.aplicar?x.n:0,
    motivo:b.motivo.trim(),pin:b.pin,cobrar:x.aplicar&&b.cobrar,forma:recibe&&!enPago?b.forma:null,referencia:b.accion==='anular_cobro'?b.referencia:null};
}
