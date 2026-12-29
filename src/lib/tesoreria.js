import { supabase } from '../supabaseClient';

export const BOLSAS = [
  {id:'sobres',nombre:'Sobres',icono:'✉',fondo:'bg-teal-50',texto:'text-teal-800',borde:'border-teal-200'},
  {id:'gastos_generales',nombre:'Gastos generales',icono:'▤',fondo:'bg-rose-50',texto:'text-rose-800',borde:'border-rose-200'},
  {id:'inversiones',nombre:'Inversiones',icono:'↗',fondo:'bg-indigo-50',texto:'text-indigo-800',borde:'border-indigo-200'},
  {id:'sueldos',nombre:'Sueldos',icono:'▣',fondo:'bg-emerald-50',texto:'text-emerald-800',borde:'border-emerald-200'},
  {id:'afiliaciones',nombre:'Afiliaciones',icono:'▰',fondo:'bg-sky-50',texto:'text-sky-800',borde:'border-sky-200',cobro:true},
  {id:'multas_hoja',nombre:'Multas por hoja',icono:'▧',fondo:'bg-amber-50',texto:'text-amber-800',borde:'border-amber-200',cobro:true},
  {id:'moras',nombre:'Moras',icono:'⏰',fondo:'bg-violet-50',texto:'text-violet-800',borde:'border-violet-200',cobro:true},
];
export const TIPOS = {distribucion:'Distribución de intereses',cobro_afiliacion:'Pago de afiliación',cobro_multa:'Pago de multa por hoja',cobro_mora:'Cobro de mora',reversion_mora:'Anulación de cobro de mora',retiro:'Retiro',traspaso:'Traspaso',
  inversion:'Capital invertido',recuperacion:'Recuperación / rendimiento',anulacion:'Anulación'};
export const nombreBolsa = id => BOLSAS.find(b=>b.id===id)?.nombre || '—';
const fmt = new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
export const moneda = v => v==null?'—':fmt.format(Number(v));
export const fechaCorta = v => v ? String(v).slice(0,10).split('-').reverse().join('/') : '—';
export const horaLocal = v => v ? new Date(v).toLocaleString('es-MX',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}) : '—';
const rpc = async (nombre,args={},signal) => {
  let peticion=supabase.rpc(nombre,args);
  if(signal) peticion=peticion.abortSignal(signal);
  const {data,error}=await peticion;
  if(error) throw new Error(error.message || 'No fue posible consultar Tesorería.');
  return data;
};
export async function consultarSaldos(signal) {
  const data=await rpc('legacy_tesoreria_resumen',{},signal);
  if(!Array.isArray(data) || BOLSAS.some(b=>!data.some(v=>v.categoria===b.id && v.saldo!=null && Number.isFinite(Number(v.saldo)))))
    throw new Error('No se pudo verificar el saldo de las bolsas.');
  return data;
}
export async function consultarHistorial(filtros,offset=0,limite=20,signal) {
  const data=await rpc('legacy_tesoreria_historial',{
    p_categoria:filtros.categoria||null,p_tipo:filtros.tipo||null,
    p_desde:filtros.desde||null,p_hasta:filtros.hasta||null,p_busqueda:filtros.busqueda?.trim()||null,
    p_offset:offset,p_limite:limite
  },signal);
  if(!Array.isArray(data?.movimientos)||!Number.isFinite(Number(data.total)))throw new Error('Respuesta inválida del historial.');
  return data;
}
export async function consultarInversiones(signal) {
  const data=await rpc('legacy_tesoreria_inversiones',{},signal);
  if(!Array.isArray(data))throw new Error('Respuesta inválida de inversiones.');
  return data;
}
export function valorMonto(v,permitirCero=false) {
  const s=String(v??'').trim();
  if(!/^\d{1,13}(\.\d{1,2})?$/.test(s))throw new Error('Captura un importe válido, con máximo dos decimales.');
  const n=Math.round(Number(s)*100);
  if(!Number.isSafeInteger(n)||n<0||(!permitirCero&&n===0))throw new Error('Captura un importe válido mayor a cero.');
  return (n/100).toFixed(2);
}
export async function subirComprobante(file,id) {
  if(!file)return null;
  const ext={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
  if(!ext || file.size>10485760 || file.size===0)throw new Error('El comprobante debe ser PDF, JPG, PNG o WebP y pesar máximo 10 MB.');
  const {data,error}=await supabase.auth.getUser();
  if(error||!data?.user?.id)throw new Error('La sesión expiró.');
  const path=data.user.id+'/'+id+'.'+ext;
  const resultado=await supabase.storage.from('tesoreria-comprobantes').upload(path,file,{contentType:file.type,upsert:false});
  if(resultado.error)throw new Error('No se pudo cargar el comprobante. '+resultado.error.message);
  return path;
}
export async function abrirComprobante(path) {
  const {data,error}=await supabase.storage.from('tesoreria-comprobantes').createSignedUrl(path,60);
  if(error||!data?.signedUrl)throw new Error('No se pudo abrir el comprobante.');
  return data.signedUrl;
}
export async function registrarOperacion(id,pin,datos) {
  const {data,error}=await supabase.auth.getSession();
  const token=data?.session?.access_token;
  if(error||!token)throw new Error('Vuelve a iniciar sesión.');
  let response;
  try{
    response=await fetch('/.netlify/functions/legacy-tesoreria',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({id,pin,datos})
    });
  }catch(e){const err=new Error('No se recibió confirmación. Reintenta con el mismo formulario para evitar duplicados.');err.incierto=true;throw err;}
  const body=await response.json().catch(()=>null);
  if(!response.ok || !body?.folio) {
    const err=new Error(body?.message || 'No se pudo confirmar la operación; revisa el historial antes de repetirla.');
    err.incierto=response.status>=500 || response.ok;
    throw err;
  }
  return body;
}
