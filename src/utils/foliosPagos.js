import { supabase } from '../supabaseClient';

export const pagoRealizado = p => String(p?.estatus || '').toLowerCase() === 'pagado';
export const cuotaPendiente = p => ['pendiente','vencido'].includes(String(p?.estatus || '').toLowerCase()) &&
  (!p.clase_pago || p.clase_pago === 'cuota');
export const sinMovimientoComp = p => Boolean(p?.compensacion_pago?.sin_movimiento) ||
  Boolean(p?.compensacion_id && pagoRealizado(p) && p.clase_pago === 'cuota' &&
    Number(p.monto_pago) === 0 && Number(p.monto_pagado || 0) === 0 && !p.fecha_pago);
export const esCompensacionPago = p => pagoRealizado(p) &&
  (p?.forma_pago === 'Saldo de ahorro' || sinMovimientoComp(p));
export const codigoCompensacion = p => p?.compensacion_pago?.modalidad === 'capital' || p?.clase_pago === 'abono_capital' || sinMovimientoComp(p)
  ? 'ADC' : 'PCA';
export const folioPago = p => p?.compensacion_pago?.folio || '';
export const etiquetaEstatusPago = p => esCompensacionPago(p)
  ? (sinMovimientoComp(p) ? 'Saldada por compensación' : 'Compensación '+codigoCompensacion(p))
  : pagoRealizado(p) ? 'Pagado' : cuotaPendiente(p) ? 'Pendiente' : (p?.estatus || 'Sin estatus');
export const colorEstatusPago = p => esCompensacionPago(p) ? 'bg-red-100 text-red-800' :
  pagoRealizado(p) ? 'bg-emerald-100 text-emerald-700' : cuotaPendiente(p) ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600';
export const origenPago = p => esCompensacionPago(p)
  ? (sinMovimientoComp(p) ? 'ADC · Saldada sin pago adicional' : 'Compensación '+codigoCompensacion(p))
  : pagoRealizado(p) ? (p.forma_pago || 'No registrado') : cuotaPendiente(p) ? 'Pendiente' : (p.estatus || '—');
export const origenConFolio = p => esCompensacionPago(p) ? origenPago(p)+'\n'+(folioPago(p)||'Folio no disponible') : origenPago(p);
export const nombreCuota = p => p.clase_pago === 'abono_capital' ? 'Abono a capital' :
  p.clase_pago === 'abono_parcial' ? 'Abono parcial'+(p.compensacion_pago?.cuota_origen_numero != null ? ' a cuota #'+p.compensacion_pago.cuota_origen_numero : '') : 'Cuota #'+p.numero_pago;
export const fechaMovimientoPago = p => p.fecha_hora_pago || p.fecha_pago || p.compensacion_pago?.fecha_compensacion || '';
export const ordenarRealizados = (a,b) => (Date.parse(fechaMovimientoPago(b)) || 0) - (Date.parse(fechaMovimientoPago(a)) || 0) || Number(b.id_pago)-Number(a.id_pago);
export const ordenarPendientes = (a,b) => String(a.fecha_programada || '9999').localeCompare(String(b.fecha_programada || '9999')) || Number(a.numero_pago)-Number(b.numero_pago);
export const sumaMoneda = (rows, field) => rows.reduce((s,p)=>s+Math.round(Number(p[field] || 0)*100),0)/100;
// Verificar el saldo con los movimientos y la corrida; nunca sustituir un saldo por otro.
const centavosValidos = v => v != null && /^\d+(?:\.\d{1,2})?$/.test(String(v)) && Number.isSafeInteger(Math.round(Number(v)*100));
const centavos = v => Math.round(Number(v)*100);
export function conciliarPrestamo(prestamo, realizados, pendientes) {
  if(!centavosValidos(prestamo.monto_solicitado) ||
    realizados.some(p=>!centavosValidos(p.capital_pagado)||!centavosValidos(p.interes_pagado)||!centavosValidos(p.monto_pagado)||
      centavos(p.capital_pagado)+centavos(p.interes_pagado)!==centavos(p.monto_pagado)) ||
    pendientes.some(p=>!centavosValidos(p.monto_pago))) {
    return {estado:'incompleta',capitalCuotas:null,diferencia:null,estimado:false};
  }
  if(prestamo.numero_plazos!=null){
    const cuotas=[...realizados,...pendientes].filter(p=>!p.clase_pago||p.clase_pago==='cuota');
    if(cuotas.length!==Number(prestamo.numero_plazos)||new Set(cuotas.map(p=>String(p.numero_pago))).size!==cuotas.length)
      return {estado:'incompleta',capitalCuotas:null,diferencia:null,estimado:false};
  }
  const principal=centavos(prestamo.monto_solicitado);
  const capitalHist=principal-realizados.reduce((total,p)=>total+centavos(p.capital_pagado),0);
  const totalCuotas=pendientes.reduce((total,p)=>total+centavos(p.monto_pago),0);
  // El capital no puede superar todas las cuotas con interés, incluso si falta desglosar interés.
  const estimado=pendientes.some(p=>p.interes_programado==null);
  if(estimado){
    return {estado:capitalHist>totalCuotas?'inconsistente':'incompleta',capitalCuotas:null,diferencia:null,estimado};
  }
  let capitalCuotas=0;
  for(const p of pendientes){
    const importe=centavos(p.monto_pago);
    if(p.interes_programado!=null&&(!centavosValidos(p.interes_programado)||centavos(p.interes_programado)>importe)){
      return {estado:'incompleta',capitalCuotas:null,diferencia:null,estimado};
    }
    const ip=centavos(p.interes_programado);
    capitalCuotas+=importe-ip;
  }
  const diferencia=capitalHist-capitalCuotas;
  return {estado:diferencia===0&&capitalHist>=0?'ok':'inconsistente',capitalCuotas:capitalCuotas/100,diferencia:diferencia/100,estimado};
}
export const resumenPrestamo = (prestamo, filas) => {
  const realizados = filas.filter(pagoRealizado).sort(ordenarRealizados);
  const pendientes = filas.filter(cuotaPendiente).sort(ordenarPendientes);
  const capitalPagado = sumaMoneda(realizados,'capital_pagado');
  return { realizados, pendientes, capitalPagado, capitalPendiente: Math.max(0,Math.round(Number(prestamo.monto_solicitado || 0)*100-capitalPagado*100)/100),
    totalPendiente:sumaMoneda(pendientes,'monto_pago'), totalPagado:sumaMoneda(realizados,'monto_pagado'), proximo:pendientes[0] || null,
    conciliacion:conciliarPrestamo(prestamo,realizados,pendientes) };
};

// A diferencia de compensacion_id, el origen de un pago no cambia por un recálculo.
// El RPC valida la identidad real de Supabase, no un id_socio recibido del navegador.
export async function cargarFoliosPagos(filas) {
  if (!Array.isArray(filas)) throw new Error('No se pudo consultar el historial de pagos.');
  const candidatos = filas.filter(esCompensacionPago);
  const ids = [...new Set(candidatos.map(p=>String(p.id_pago)))];
  if (ids.some(id=>!/^\d+$/.test(id))) throw new Error('Identificador de pago inválido.');
  const mapa = new Map();
  for(let i=0;i<ids.length;i+=200){
    const {data,error} = await supabase.rpc('legacy_folios_pagos_visibles',{p_ids:ids.slice(i,i+200)});
    if(error || !Array.isArray(data)) throw new Error('No fue posible consultar los folios de compensación. Reintenta.');
    for(const fila of data) mapa.set(String(fila.id_pago),fila);
  }
  if(ids.some(id=>!mapa.has(id))) throw new Error('No se pudo verificar el folio de una compensación.');
  return filas.map(p=>({...p,compensacion_pago:mapa.get(String(p.id_pago)) || null}));
}

// Recorrido por ID: no perder pagos cuando una consulta supera el límite REST.
export async function leerPagosCompletos(fetchAutenticado, url, headers) {
  const filas=[]; let ultimo='0';
  const base=new URL(url); base.searchParams.delete('order'); base.searchParams.delete('limit');
  for(;;){
    const pagina=new URL(base); pagina.searchParams.set('order','id_pago.asc');
    pagina.searchParams.set('limit','500'); pagina.searchParams.set('id_pago','gt.'+ultimo);
    const res=await fetchAutenticado(pagina.toString(),{headers,cache:'no-store'});
    if(!res.ok) throw new Error('No fue posible cargar todos los pagos.');
    const data=await res.json();
    if(!Array.isArray(data)) throw new Error('Respuesta de pagos inválida.');
    if(!data.length) return filas;
    const siguiente=String(data[data.length-1].id_pago);
    if(!/^\d+$/.test(siguiente)||siguiente===ultimo) throw new Error('No fue posible completar la consulta de pagos.');
    filas.push(...data); ultimo=siguiente;
  }
}

export function resumenCompensaciones(filas){
  const grupos=new Map();
  for(const p of filas.filter(esCompensacionPago)){
    const folio=folioPago(p);
    if(!folio) continue;
    const grupo=grupos.get(folio)||{folio,modo:codigoCompensacion(p),monto:0,capital:0,interes:0};
    grupo.monto+=Math.round(Number(p.monto_pagado || 0)*100);
    grupo.capital+=Math.round(Number(p.capital_pagado || 0)*100);
    grupo.interes+=Math.round(Number(p.interes_pagado || 0)*100);
    grupos.set(folio,grupo);
  }
  return [...grupos.values()].map(g=>({...g,monto:g.monto/100,capital:g.capital/100,interes:g.interes/100}));
}
