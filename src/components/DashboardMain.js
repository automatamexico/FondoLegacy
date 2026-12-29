import { numeroPrestamoVisible } from '../utils/numeroPrestamoVisible';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { authenticatedFetch as fetch } from '../supabaseClient';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../lib/supabaseConfig';
import { consultarSaldos } from '../lib/tesoreria';

// Las cifras y los detalles se calculan desde las mismas filas, sin truncarlas por el límite del API.
const PAGE_SIZE = 20;
const MONEY = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const formatCurrency = (v) => MONEY.format(v ?? 0);
const cents = (v) => {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) throw new Error('Se encontró un importe inválido.');
  return Math.round(n * 100);
};
const normalizar = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const nombreSocio = (s) => [s?.nombre,s?.apellido_paterno,s?.apellido_materno].filter(Boolean).join(' ').trim() || 'Socio no localizado';
const fechaDiaAfiliacion = (valor) => {
  const m = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T| )/);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === m[1] + '-' + m[2] + '-' + m[3] ? d : null;
};
const diaISOAfiliacion = (d) => d.toISOString().slice(0, 10);
const hoyMexico = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City', year:'numeric', month:'2-digit', day:'2-digit'
  }).formatToParts(now);
  const value = (t) => parts.find(p => p.type === t)?.value;
  return value('year')+'-'+value('month')+'-'+value('day');
};
const fechaMasDias = (iso, dias) => {
  const d = fechaDiaAfiliacion(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return diaISOAfiliacion(d);
};
const mostrarFecha = (valor) => {
  const d = fechaDiaAfiliacion(valor);
  return d ? diaISOAfiliacion(d).split('-').reverse().join('/') : '—';
};
const moverMesesAfiliacion = (d, meses) => {
  const destino = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + meses, 1));
  const ultimoDia = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)).getUTCDate();
  destino.setUTCDate(Math.min(d.getUTCDate(), ultimoDia));
  return destino;
};
const diferenciaDiasAfiliacion = (a,b) => Math.round((a-b)/86400000);
const afiliacionPagada = (pago) => {
  const estatus = normalizar(pago.estatus);
  return estatus === 'afiliacion pagada' ||
    (!pago.periodo_renovacion && !estatus && pago.afiliacion_papeleria === true && Number(pago.monto_afiliacion_papeleria) > 0);
};
// La vigencia sigue la regla de Ahorros: el alta cubre el primer año y
// cada renovación pagada cubre su periodo, no todas las renovaciones futuras.
function vigenciaRenovacion(socio, pagos, hoyISO) {
  const alta = fechaDiaAfiliacion(socio.miembro_desde);
  const hoy = fechaDiaAfiliacion(hoyISO);
  if (!alta || !hoy || alta > hoy) return null;
  const primerAnio = alta.getUTCFullYear() + 1;
  const aniversario = (anio) => moverMesesAfiliacion(alta,(anio-alta.getUTCFullYear())*12);
  let ultimoPagado = primerAnio - 1;
  let ultimoImporte = null, ultimaFecha = '';
  for (const pago of pagos) {
    if (!afiliacionPagada(pago)) continue;
    // Mostrar el último importe únicamente como referencia histórica.
    const fechaRegistro = String(pago.fecha_hora || pago.periodo_renovacion || '');
    const importe = Number(pago.monto_afiliacion_papeleria);
    if (Number.isFinite(importe) && importe > 0 &&
        (ultimoImporte === null || fechaRegistro > ultimaFecha ||
         (fechaRegistro === ultimaFecha && importe > ultimoImporte))) {
      ultimoImporte = importe;
      ultimaFecha = fechaRegistro;
    }
    const periodo = fechaDiaAfiliacion(pago.periodo_renovacion);
    if (periodo) {
      const anio = [periodo.getUTCFullYear()-1,periodo.getUTCFullYear(),periodo.getUTCFullYear()+1]
        .find(a => a >= primerAnio && Math.abs(diferenciaDiasAfiliacion(periodo,aniversario(a))) <= 1);
      if (anio !== undefined) ultimoPagado = Math.max(ultimoPagado,anio);
    } else if (!pago.periodo_renovacion) {
      const fechaPago = fechaDiaAfiliacion(pago.fecha_hora);
      if (!fechaPago) continue;
      const anio = [fechaPago.getUTCFullYear()-1,fechaPago.getUTCFullYear(),fechaPago.getUTCFullYear()+1]
        .find(a => a >= primerAnio && fechaPago >= moverMesesAfiliacion(aniversario(a),-2) &&
          diferenciaDiasAfiliacion(fechaPago,aniversario(a)) <= 15);
      if (anio !== undefined) ultimoPagado = Math.max(ultimoPagado,anio);
    }
  }
  const vencimiento = aniversario(ultimoPagado+1);
  return { fecha:diaISOAfiliacion(vencimiento), dias:diferenciaDiasAfiliacion(vencimiento,hoy), ultimoImporte };
}
function compararId(a,b) {
  return String(a ?? '').localeCompare(String(b ?? ''),'es',{numeric:true});
}
const agrupar = (filas, propiedad) => {
  const mapa = new Map();
  for (const fila of filas) {
    const k = String(fila[propiedad]);
    if (!mapa.has(k)) mapa.set(k,[]);
    mapa.get(k).push(fila);
  }
  return mapa;
};
const CATEGORIAS = ['sobres','inversiones','gastos_generales','sueldos'];
function leerDistribucion(pago) {
  // La relación es uno a uno (id_pago es PK y FK); admitir también
  // la forma de arreglo que devuelven algunas versiones de PostgREST.
  if (!Object.prototype.hasOwnProperty.call(pago,'distribucion_intereses_pagos'))
    throw new Error('No fue posible verificar la distribución de intereses.');
  const rel = pago.distribucion_intereses_pagos;
  if (Array.isArray(rel) && rel.length>1) throw new Error('Se encontró más de una distribución para un pago.');
  return Array.isArray(rel) ? (rel[0] || null) : rel;
}
function calcularDashboard({socios,ahorros,prestamos,pagos,afiliaciones},hoy) {
  const sociosMap = new Map(socios.map(s=>[String(s.id_socio),s]));
  const prestamosMap = new Map(prestamos.map(p=>[String(p.id_prestamo),p]));
  const afiliacionesMap = agrupar(afiliaciones || [],'id_socio');
  const listas = { activos:[], proximos:[], vencidos:[], renovaciones:[] };
  const totales = { sobres:0, inversiones:0, gastos_generales:0, sueldos:0, neto:0 };
  const capitalPorPrestamo = new Map();
  let totalCapital = 0;
  for (const pago of pagos) {
    if (pago.estatus !== 'pagado') continue;
    const capital = cents(pago.capital_pagado);
    totalCapital += capital;
    const k = String(pago.id_prestamo);
    capitalPorPrestamo.set(k,(capitalPorPrestamo.get(k)||0)+capital);
    const d = leerDistribucion(pago);
    // Los cobros anteriores a la migración no tienen distribución:
    // se conservan como interés histórico, sin inventar asignaciones.
    if (!d) {
      totales.neto += cents(pago.interes_pagado);
      continue;
    }
    const neto = cents(d.intereses_neto);
    const repartido = CATEGORIAS.reduce((s,c)=>s+cents(d[c]),0);
    if (d.intereses_neto == null || CATEGORIAS.some(c=>d[c]==null) ||
        neto+repartido !== cents(d.interes_bruto)) {
      throw new Error('La distribución de un pago no coincide con su interés bruto.');
    }
    totales.neto += neto;
    CATEGORIAS.forEach(c=>{totales[c] += cents(d[c]);});
  }
  let totalSolicitado = 0;
  for (const p of prestamos) {
    const monto = cents(p.monto_solicitado);
    totalSolicitado += monto;
    if (p.estatus !== 'activo' || p.eliminado === true) continue;
    listas.activos.push({
      key:String(p.id_prestamo), idSocio:p.id_socio, nombre:nombreSocio(sociosMap.get(String(p.id_socio))),
      prestamo:p.id_prestamo, numeroPrestamo:p.numero_prestamo_socio,
      fecha:fechaDiaAfiliacion(p.fecha_solicitud) ? String(p.fecha_solicitud).slice(0,10) : '',
      monto:monto/100, saldo:Math.max(0,monto-(capitalPorPrestamo.get(String(p.id_prestamo))||0))/100
    });
  }
  const hasta = fechaMasDias(hoy,3);
  for (const p of pagos) {
    if (p.estatus !== 'pendiente') continue;
    const fecha = fechaDiaAfiliacion(p.fecha_programada);
    if (!fecha) continue;
    const iso = diaISOAfiliacion(fecha);
    const tipo = iso < hoy ? 'vencidos' : (iso > hoy && iso <= hasta ? 'proximos' : null);
    if (!tipo) continue;
    const prestamo = prestamosMap.get(String(p.id_prestamo));
    if (prestamo?.eliminado === true) continue;
    const idSocio = p.id_socio ?? prestamo?.id_socio;
    listas[tipo].push({
      key:String(p.id_pago), idSocio, nombre:nombreSocio(sociosMap.get(String(idSocio))),
      prestamo:p.id_prestamo, numeroPrestamo:prestamo?.numero_prestamo_socio,
      numeroPago:p.numero_pago, fecha:iso, monto:cents(p.monto_pago)/100,
      montoPrestamo:prestamo ? cents(prestamo.monto_solicitado)/100 : null,
      dias:diferenciaDiasAfiliacion(fecha,fechaDiaAfiliacion(hoy))
    });
  }
  let errorRenovaciones = afiliaciones === null ? 'No se pudo verificar el historial de afiliaciones.' : '';
  if (!errorRenovaciones) {
    try {
      for (const s of socios) {
        if (s.estatus === false || normalizar(s.estatus)==='inactivo') continue;
        const v = vigenciaRenovacion(s,afiliacionesMap.get(String(s.id_socio)) || [],hoy);
        // Mantener el horizonte de 30 días de la tarjeta existente.
        if (!v || v.dias<0 || v.dias>30) continue;
        listas.renovaciones.push({
          key:String(s.id_socio),idSocio:s.id_socio,nombre:nombreSocio(s),
          fecha:v.fecha,dias:v.dias, monto:v.ultimoImporte, miembroDesde:s.miembro_desde
        });
      }
    } catch (e) {
      listas.renovaciones = [];
      errorRenovaciones = 'No se pudieron calcular las próximas renovaciones.';
    }
  }
  return {
    stats:{
      totalSocios:socios.length,
      ahorrosAcumulados:ahorros.reduce((a,r)=>a+cents(r.ahorro_aportado),0)/100,
      prestamosActivos:listas.activos.length,
      montoTotalPrestado:Math.max(0,totalSolicitado-totalCapital)/100,
      interesesAcumulados:totales.neto/100,
      proximosPagos:listas.proximos.length,
      pagosVencidos:listas.vencidos.length,
      proximasRenovaciones:errorRenovaciones ? null : listas.renovaciones.length,
      sobres:totales.sobres/100,
      inversiones:totales.inversiones/100,
      gastosGenerales:totales.gastos_generales/100,
      sueldos:totales.sueldos/100,
    },
    listas, errorRenovaciones
  };
}
async function leerTodo(tabla,clave,select,signal) {
  const filas = [];
  let ultimo = null;
  for (;;) {
    const params = new URLSearchParams({select,order:clave+'.asc',limit:'500'});
    if (ultimo !== null) params.set(clave,'gt.'+ultimo);
    const r = await fetch(SUPABASE_URL+'/rest/v1/'+tabla+'?'+params,{
      headers:{'Content-Type':'application/json',apikey:SUPABASE_ANON_KEY},
      cache:'no-store',signal
    });
    if (!r.ok) throw new Error('No se pudo consultar '+tabla+' ('+r.status+').');
    const bloque = await r.json();
    if (!Array.isArray(bloque)) throw new Error('Respuesta inválida de '+tabla+'.');
    if (!bloque.length) return filas;
    filas.push(...bloque);
    const siguiente = bloque[bloque.length-1][clave];
    if (siguiente == null || String(siguiente) === String(ultimo)) throw new Error('No se pudo completar la consulta de '+tabla+'.');
    ultimo = siguiente;
  }
}
// La tabla de afiliaciones no necesita un campo de ID supuesto.
// Se usan los mismos campos que Ahorros y el orden de todos los campos
// consultados para paginar incluso cuando un socio tiene varios pagos.
async function leerAfiliaciones(signal) {
  const base = ['id_socio','fecha_hora','estatus','monto_afiliacion_papeleria'];
  let opcionales = ['periodo_renovacion','afiliacion_papeleria'];
  let offset = 0;
  const filas = [];
  for (;;) {
    const campos = [...base,...opcionales];
    const params = new URLSearchParams({
      select:campos.join(','),
      order:campos.map(c=>c+'.asc').join(','),
      limit:'500',
      offset:String(offset)
    });
    const r = await fetch(SUPABASE_URL+'/rest/v1/pago_afiliaciones?'+params,{
      headers:{'Content-Type':'application/json',apikey:SUPABASE_ANON_KEY},
      cache:'no-store',signal
    });
    if (!r.ok) {
      let detalle = null;
      try { detalle = await r.json(); } catch (_) { /* respuesta sin JSON */ }
      // Sólo aceptar una variante antigua del esquema si el API identifica
      // explícitamente una de las columnas opcionales como inexistente.
      const mensaje = String(detalle?.message || '');
      const ausente = (detalle?.code === '42703' || detalle?.code === 'PGRST204')
        ? opcionales.find(c=>new RegExp('(^|[^a-zA-Z0-9_])'+c+'([^a-zA-Z0-9_]|$)').test(mensaje))
        : null;
      if (offset === 0 && r.status === 400 && ausente) {
        opcionales = opcionales.filter(c=>c!==ausente);
        continue;
      }
      const codigo = typeof detalle?.code === 'string' && /^[A-Z0-9]+$/.test(detalle.code)
        ? ', '+detalle.code : '';
      throw new Error('No se pudo consultar pago_afiliaciones ('+r.status+codigo+').');
    }
    const bloque = await r.json();
    if (!Array.isArray(bloque)) throw new Error('Respuesta inválida de pago_afiliaciones.');
    if (!bloque.length) return filas;
    filas.push(...bloque);
    offset += bloque.length;
  }
}
async function cargarDashboard(signal) {
  const hoy = hoyMexico();
  const [socios,ahorros,prestamos,pagos,resultadoAfiliaciones,resultadoTesoreria] = await Promise.all([
    leerTodo('socios','id_socio','id_socio,nombre,apellido_paterno,apellido_materno,miembro_desde,estatus',signal),
    leerTodo('ahorros','id_ahorro','id_ahorro,ahorro_aportado',signal),
    leerTodo('prestamos','id_prestamo','id_prestamo,id_socio,numero_prestamo_socio,estatus,eliminado,monto_solicitado,fecha_solicitud',signal),
    // Leer cada pago junto a su reparto en la MISMA consulta, sin riesgo
    // de tratar un pago recién distribuido como interés histórico.
    leerTodo('pagos_prestamos','id_pago','id_pago,id_prestamo,id_socio,numero_pago,fecha_programada,fecha_pago,estatus,monto_pago,capital_pagado,interes_pagado,distribucion_intereses_pagos(interes_bruto,intereses_neto,sobres,inversiones,gastos_generales,sueldos)',signal),
    leerAfiliaciones(signal).then(filas=>({filas,error:''})).catch(e=>{
      if (e.name === 'AbortError') throw e;
      return {filas:null,error:e.message || 'No se pudo consultar el historial de afiliaciones.'};
    }),
    consultarSaldos(signal).then(filas=>({filas,error:''})).catch(e=>{
      if(e.name==='AbortError')throw e;
      return {filas:null,error:'No se pudieron verificar los saldos de Tesorería Interna.'};
    })
  ]);
  const resultado = calcularDashboard({
    socios,ahorros,prestamos,pagos,afiliaciones:resultadoAfiliaciones.filas
  },hoy);
  if (resultadoAfiliaciones.error) resultado.errorRenovaciones = resultadoAfiliaciones.error;
  resultado.saldosTesoreria=resultadoTesoreria.filas;
  resultado.errorTesoreria=resultadoTesoreria.error;
  return resultado;
}
const DETALLES = {
  activos:{titulo:'Préstamos activos',modulo:'prestamos',destino:'Préstamos',fecha:'Fecha de solicitud',monto:'Monto solicitado',inicial:'monto-desc'},
  proximos:{titulo:'Próximos pagos',modulo:'pagos',destino:'Pagos',fecha:'Fecha programada',monto:'Pago programado',inicial:'fecha-asc',nota:'Pagos pendientes de los siguientes 3 días, sin incluir hoy.'},
  vencidos:{titulo:'Pagos vencidos',modulo:'pagos',destino:'Pagos',fecha:'Fecha programada',monto:'Pago pendiente',inicial:'fecha-asc',nota:'Pagos pendientes con fecha anterior a hoy.'},
  renovaciones:{titulo:'Próximas renovaciones',modulo:'multas-renovaciones',destino:'Multas y Renovaciones',fecha:'Vencimiento',monto:'Última afiliación pagada',inicial:'fecha-asc',nota:'Vencimientos de hoy a los siguientes 30 días. El último importe es de referencia; el monto de renovación se captura en el módulo correspondiente.'}
};
function filtrarOrdenar(filas,busqueda,orden) {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
  const filtradas = filas.filter(f=>{
    const texto = normalizar(f.nombre+' '+(f.idSocio??'')+' '+(f.prestamo??'')+' '+(f.numeroPrestamo??''));
    return palabras.every(p=>texto.includes(p));
  });
  const [campo,sentido] = orden.split('-');
  const dir = sentido==='desc' ? -1 : 1;
  return filtradas.sort((a,b)=>{
    let ordenado = 0;
    if (campo === 'monto' || campo === 'fecha') {
      const av = a[campo], bv = b[campo];
      if (av==null || av==='') ordenado = bv==null || bv==='' ? 0 : 1;
      else if (bv==null || bv==='') ordenado = -1;
      else ordenado = dir*(campo==='monto' ? av-bv : String(av).localeCompare(String(bv)));
    } else if (campo === 'socio') {
      ordenado = dir*compararId(a.idSocio,b.idSocio);
    } else if (campo === 'nombre') {
      ordenado = dir*normalizar(a.nombre).localeCompare(normalizar(b.nombre),'es');
    }
    return ordenado || compararId(a.idSocio,b.idSocio) || compararId(a.key,b.key);
  });
}

function DetalleDashboard({tipo,filas,cerrar,irAlModulo,puedeIr}) {
  const detalle = DETALLES[tipo];
  const [busqueda,setBusqueda] = useState('');
  const [orden,setOrden] = useState(detalle.inicial);
  const [pagina,setPagina] = useState(1);
  const filtradas = useMemo(()=>filtrarOrdenar(filas,busqueda,orden),[filas,busqueda,orden]);
  const paginas = Math.max(1,Math.ceil(filtradas.length/PAGE_SIZE));
  const actual = Math.min(pagina,paginas);
  const visibles = filtradas.slice((actual-1)*PAGE_SIZE,actual*PAGE_SIZE);
  const esRenovacion = tipo==='renovaciones';
  const esActivo = tipo==='activos';
  const suma = filtradas.reduce((s,f)=>s+cents(f.monto),0)/100;
  const sumaSaldo = esActivo ? filtradas.reduce((s,f)=>s+cents(f.saldo),0)/100 : 0;
  useEffect(()=>{
    const tecla = (e)=>{ if(e.key==='Escape') cerrar(); };
    window.addEventListener('keydown',tecla);
    return ()=>window.removeEventListener('keydown',tecla);
  },[cerrar]);
  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-3 md:p-6" role="dialog" aria-modal="true" aria-labelledby="detalle-dashboard-titulo">
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-xl overflow-hidden">
        <header className="p-4 md:p-6 border-b flex flex-wrap justify-between items-start gap-3">
          <div>
            <h2 id="detalle-dashboard-titulo" className="text-xl font-bold text-slate-900">{detalle.titulo}</h2>
            <p className="text-sm text-slate-600 mt-1">{filas.length.toLocaleString('es-MX')} {esRenovacion?'socios':esActivo?'préstamos':'pagos'}</p>
            {detalle.nota && <p className="text-xs text-slate-500 mt-1 max-w-2xl">{detalle.nota}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {puedeIr && <button type="button" onClick={()=>irAlModulo(detalle.modulo)} title={'Abrir '+detalle.destino}
              className="bg-blue-600 text-white rounded-xl px-4 py-2 font-semibold hover:bg-blue-700">Ir al módulo →</button>}
            <button autoFocus type="button" onClick={cerrar} className="bg-slate-100 rounded-xl px-4 py-2 hover:bg-slate-200 text-slate-700">Cerrar</button>
          </div>
        </header>
        <div className="px-4 md:px-6 pt-4 pb-3 grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block min-w-0">
            <span className="text-sm text-slate-700 font-medium">Buscar socio</span>
            <input type="search" value={busqueda} onChange={e=>{setBusqueda(e.target.value);setPagina(1);}}
              placeholder="Nombre, apellidos o número de socio"
              className="mt-1 block w-full border border-slate-200 bg-slate-50 rounded-xl px-3 py-2 text-sm"/>
          </label>
          <label className="block min-w-0">
            <span className="text-sm text-slate-700 font-medium">Ordenar por</span>
            <select value={orden} onChange={e=>{setOrden(e.target.value);setPagina(1);}}
              className="mt-1 block w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm">
              <option value="monto-desc">{esRenovacion?'Último importe: mayor a menor':'Monto: mayor a menor'}</option>
              <option value="monto-asc">{esRenovacion?'Último importe: menor a mayor':'Monto: menor a mayor'}</option>
              <option value="fecha-asc">Fecha: más antigua a más reciente</option>
              <option value="fecha-desc">Fecha: más reciente a más antigua</option>
              <option value="socio-asc">Número de socio: menor a mayor</option>
              <option value="socio-desc">Número de socio: mayor a menor</option>
              <option value="nombre-asc">Nombre: A a Z</option>
              <option value="nombre-desc">Nombre: Z a A</option>
            </select>
          </label>
        </div>
        <div className="px-4 md:px-6 pb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
          <span><strong>{filtradas.length.toLocaleString('es-MX')}</strong> resultados</span>
          {!esRenovacion && <span>{detalle.monto} total: <strong className="text-slate-900">{formatCurrency(suma)}</strong></span>}
          {esActivo && <span>Capital pendiente total: <strong className="text-slate-900">{formatCurrency(sumaSaldo)}</strong></span>}
        </div>
        <div className="overflow-auto min-h-0 flex-1 px-4 md:px-6">
          {!filtradas.length ? (
            <p className="py-10 text-center text-slate-500">{filas.length?'No se encontraron coincidencias.':'No hay registros para esta tarjeta.'}</p>
          ) : (
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="sticky top-0 bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="p-3">No. socio</th>
                  <th scope="col" className="p-3">Nombre completo</th>
                  {!esRenovacion && <th scope="col" className="p-3">Préstamo</th>}
                  {!esActivo && !esRenovacion && <th scope="col" className="p-3">No. pago</th>}
                  <th scope="col" className="p-3">{detalle.fecha}</th>
                  {!esActivo && <th scope="col" className="p-3">Días</th>}
                  {!esActivo && !esRenovacion && <th scope="col" className="p-3 text-right">Monto del préstamo</th>}
                  <th scope="col" className="p-3 text-right">{detalle.monto}</th>
                  {esActivo && <th scope="col" className="p-3 text-right">Capital pendiente</th>}
                </tr>
              </thead>
              <tbody>
                {visibles.map(f=>(
                  <tr key={f.key} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="p-3 text-slate-700 tabular-nums">{f.idSocio??'—'}</td>
                    <td className="p-3 font-medium text-slate-900 whitespace-normal min-w-[180px]">{f.nombre}</td>
                    {!esRenovacion && <td className="p-3">
                      <span className="font-medium">#{numeroPrestamoVisible({numero_prestamo_socio:f.numeroPrestamo})}</span>
                      <span className="block text-xs text-slate-500">ID interno {f.prestamo??'—'}</span>
                    </td>}
                    {!esActivo && !esRenovacion && <td className="p-3">{f.numeroPago??'—'}</td>}
                    <td className="p-3">{mostrarFecha(f.fecha)}</td>
                    {!esActivo && <td className="p-3"><span className={tipo==='vencidos'?'text-red-700 font-medium':'text-slate-600'}>
                      {tipo==='vencidos'?Math.abs(f.dias)+' de atraso':f.dias===0?'Hoy':f.dias+' restantes'}
                    </span></td>}
                    {!esActivo && !esRenovacion && <td className="p-3 text-right tabular-nums">{f.montoPrestamo==null?'—':formatCurrency(f.montoPrestamo)}</td>}
                    <td className="p-3 text-right font-semibold tabular-nums">{f.monto==null?'—':formatCurrency(f.monto)}</td>
                    {esActivo && <td className="p-3 text-right font-semibold text-slate-700 tabular-nums">{formatCurrency(f.saldo)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 md:px-6 py-4">
          <p className="text-sm text-slate-600">{filtradas.length?((actual-1)*PAGE_SIZE+1)+'–'+Math.min(actual*PAGE_SIZE,filtradas.length):'0'} de {filtradas.length} registros</p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={actual===1} onClick={()=>setPagina(actual-1)} className="px-3 py-2 rounded-lg border border-slate-200 disabled:opacity-40">Anterior</button>
            <span className="text-sm tabular-nums">Página {actual} de {paginas}</span>
            <button type="button" disabled={actual>=paginas} onClick={()=>setPagina(actual+1)} className="px-3 py-2 rounded-lg border border-slate-200 disabled:opacity-40">Siguiente</button>
          </div>
        </footer>
      </div>
    </div>
  );
}


const DashboardMain = ({onNavigate,canNavigate}) => {
  const [datos,setDatos] = useState(null);
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  const [error,setError] = useState('');
  const [revision,setRevision] = useState(0);
  const [detalle,setDetalle] = useState(null);
  const cerrarDetalle = useCallback(()=>setDetalle(null),[]);

  useEffect(()=>{
    let activo=true, ocupado=false;
    const controller=new AbortController();
    setLoading(true);
    const actualizar = async ()=>{
      if (ocupado || !activo) return;
      ocupado=true;
      setRefreshing(true);
      try {
        const resultado=await cargarDashboard(controller.signal);
        if (activo) { setDatos(resultado); setError(''); }
      } catch(e) {
        if (activo && e.name!=='AbortError') setError(e.message || 'No fue posible consultar el tablero.');
      } finally {
        ocupado=false;
        if (activo) { setLoading(false); setRefreshing(false); }
      }
    };
    const visible=()=>{ if(document.visibilityState==='visible') actualizar(); };
    actualizar();
    const timer=setInterval(visible,60000);
    window.addEventListener('focus',visible);
    window.addEventListener('legacy:pago-registrado',actualizar);
    window.addEventListener('legacy:tesoreria-actualizada',actualizar);
    document.addEventListener('visibilitychange',visible);
    return ()=>{
      activo=false;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener('focus',visible);
      window.removeEventListener('legacy:pago-registrado',actualizar);
      window.removeEventListener('legacy:tesoreria-actualizada',actualizar);
      document.removeEventListener('visibilitychange',visible);
    };
  },[revision]);

  const stats = datos?.stats || {
    totalSocios:0,ahorrosAcumulados:0,prestamosActivos:0,montoTotalPrestado:0,
    interesesAcumulados:0,proximosPagos:0,pagosVencidos:0,proximasRenovaciones:0,
    sobres:0,inversiones:0,gastosGenerales:0,sueldos:0
  };
  const irAlModulo = (modulo)=>{
    if (typeof onNavigate==='function' && (!canNavigate || canNavigate(modulo))) {
      cerrarDetalle();
      onNavigate(modulo);
    }
  };
  const saldoTesoreria = categoria => datos?.saldosTesoreria?.find(x=>x.categoria===categoria)?.saldo;
  const verSaldoTesoreria = categoria => saldoTesoreria(categoria)==null?'—':formatCurrency(saldoTesoreria(categoria));
  // Cobros: distinguir el acumulado recaudado del saldo disponible después de movimientos.
  // Las bolsas ya se consultan por el mismo RPC que Tesorería Interna.
  const recaudadoTesoreria = categoria => {
    const importe = datos?.saldosTesoreria?.find(x=>x.categoria===categoria)?.recaudado;
    return importe != null && String(importe).trim()!=='' && Number.isFinite(Number(importe)) ? importe : null;
  };
  const verRecaudadoTesoreria = categoria => recaudadoTesoreria(categoria)==null?'—':formatCurrency(recaudadoTesoreria(categoria));
  const notaCobroTesoreria = categoria => (recaudadoTesoreria(categoria)==null?'Recaudado no disponible · ':'')+'Saldo disponible: '+verSaldoTesoreria(categoria);
  const abrirTesoreria=categoria=>{
    if(typeof onNavigate==='function' && (!canNavigate||canNavigate('tesoreria'))) onNavigate('tesoreria',categoria);
  };
  const dashboardCards = [
    {
      title: 'Socios registrados',
      value: stats.totalSocios.toLocaleString(),
      icon: (
        <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
      bgColor: 'bg-blue-100',
      textColor: 'text-blue-800',
    },
    {
      title: 'Ahorro acumulado',
      value: formatCurrency(stats.ahorrosAcumulados),
      icon: (
        <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
      bgColor: 'bg-green-100',
      textColor: 'text-green-800',
    },
    {
      title: 'Préstamos activos',
      detalle: 'activos',
      value: stats.prestamosActivos.toLocaleString(),
      icon: (
        <svg className="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
        </svg>
      ),
      bgColor: 'bg-orange-100',
      textColor: 'text-orange-800',
    },
    {
      title: 'Total Prestado \\ Capital por Recuperar',
      value: formatCurrency(stats.montoTotalPrestado),
      icon: (
        <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
      ),
      bgColor: 'bg-purple-100',
      textColor: 'text-purple-800',
    },
    {
      title: 'Intereses netos acumulados al día de hoy',
      nota: 'Incluye intereses históricos sin distribución',
      value: formatCurrency(stats.interesesAcumulados),
      icon: (
        <svg className="w-6 h-6 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-2.21 0-4 1.343-4 3s1.79 3 4 3 4 1.343 4 3-1.79 3-4 3m0-12c1.11 0 2.08.402 2.6 1M12 8V7m0 1v8" />
        </svg>
      ),
      bgColor: 'bg-sky-100',
      textColor: 'text-sky-800',
    },
    {
      title: 'Próximos pagos',
      detalle: 'proximos',
      value: stats.proximosPagos.toLocaleString(),
      icon: (
        <svg className="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      bgColor: 'bg-yellow-100',
      textColor: 'text-yellow-800',
    },
    {
      title: 'Pagos vencidos',
      detalle: 'vencidos',
      value: stats.pagosVencidos.toLocaleString(),
      icon: (
        <svg className="w-6 h-6 text-fuchsia-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      bgColor: 'bg-fuchsia-100',
      textColor: 'text-fuchsia-800',
    },
    {
      title: 'Próximas Renovaciones',
      detalle: datos?.errorRenovaciones ? null : 'renovaciones',
      value: stats.proximasRenovaciones == null ? '—' : stats.proximasRenovaciones.toLocaleString(),
      nota: datos?.errorRenovaciones ? 'No disponible. Actualiza para reintentar.' : '',
      icon: (
        <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      bgColor: 'bg-blue-100',
      textColor: 'text-blue-800',
    },
    {
      title: 'Sobres',
      tesoreria: 'sobres',
      value: verSaldoTesoreria('sobres'),
      nota: saldoTesoreria('sobres')==null?'Saldo no disponible':'Saldo disponible en Tesorería Interna',
      icon: (
        <svg className="w-6 h-6 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7h18v14H3V7zm0 0l9 7 9-7M5 7V3h14v4" />
        </svg>
      ),
      bgColor: 'bg-teal-100',
      textColor: 'text-teal-800',
    },
    {
      title: 'Inversiones',
      tesoreria: 'inversiones',
      value: verSaldoTesoreria('inversiones'),
      nota: saldoTesoreria('inversiones')==null?'Saldo no disponible':'Saldo disponible en Tesorería Interna',
      icon: (
        <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 19h18M4 15l5-5 4 4 7-9m-5 0h5v5" />
        </svg>
      ),
      bgColor: 'bg-indigo-100',
      textColor: 'text-indigo-800',
    },
    {
      title: 'Gastos generales',
      tesoreria: 'gastos_generales',
      value: verSaldoTesoreria('gastos_generales'),
      nota: saldoTesoreria('gastos_generales')==null?'Saldo no disponible':'Saldo disponible en Tesorería Interna',
      icon: (
        <svg className="w-6 h-6 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zm3 5h6m-6 4h6m-6 4h4" />
        </svg>
      ),
      bgColor: 'bg-rose-100',
      textColor: 'text-rose-800',
    },
    {
      title: 'Sueldos',
      tesoreria: 'sueldos',
      value: verSaldoTesoreria('sueldos'),
      nota: saldoTesoreria('sueldos')==null?'Saldo no disponible':'Saldo disponible en Tesorería Interna',
      icon: (
        <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7h18v14H3V7zm5 0V4h8v3M3 13h18M10 13v2h4v-2" />
        </svg>
      ),
      bgColor: 'bg-emerald-100',
      textColor: 'text-emerald-800',
    },
    {
      title: 'Afiliaciones cobradas',
      tesoreria: 'afiliaciones',
      value: verRecaudadoTesoreria('afiliaciones'),
      nota: notaCobroTesoreria('afiliaciones'),
      icon: (
        <svg className="w-6 h-6 text-cyan-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <rect x="3" y="5" width="18" height="14" rx="2" strokeWidth="2"/>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h4"/>
        </svg>
      ),
      bgColor: 'bg-cyan-100',
      textColor: 'text-cyan-800',
    },
    {
      title: 'Multas por hoja cobradas',
      tesoreria: 'multas_hoja',
      value: verRecaudadoTesoreria('multas_hoja'),
      nota: notaCobroTesoreria('multas_hoja'),
      icon: (
        <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 3h8l4 4v14H6V3zm8 0v4h4M9 11h6m-6 4h6m-6 3h4"/>
        </svg>
      ),
      bgColor: 'bg-amber-100',
      textColor: 'text-amber-800',
    },
    {
      title: 'Moras cobradas',
      tesoreria: 'moras',
      value: verRecaudadoTesoreria('moras'),
      nota: notaCobroTesoreria('moras'),
      icon: (
        <svg className="w-6 h-6 text-violet-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" strokeWidth="2"/>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 7v5l3 2"/>
        </svg>
      ),
      bgColor: 'bg-violet-100',
      textColor: 'text-violet-800',
    },
  ];


  return (
    <div className="p-3 md:p-4 space-y-4 bg-slate-50 min-h-full">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl md:text-3xl font-bold leading-tight text-slate-900">Panel de Control Financiero</h1>
          <p className="mt-1 text-sm text-slate-600">Resumen ejecutivo de tus operaciones</p>
        </div>
        {!loading && !error && datos && (
          <div className="flex items-center gap-2 shrink-0">
            {refreshing && <span role="status" className="text-xs text-slate-500">Actualizando...</span>}
            <button type="button" disabled={refreshing} onClick={()=>setRevision(r=>r+1)}
              className="px-3 py-2 text-sm rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-50">Actualizar</button>
          </div>
        )}
      </header>
      {loading && (
        <div className="flex justify-center items-center h-64" role="status">
          <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-500"/>
          <p className="ml-4 text-slate-700 text-lg">Cargando datos...</p>
        </div>
      )}
      {error && !loading && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-xl flex flex-wrap justify-between items-center gap-3" role="alert">
          <span><strong>No se pudo actualizar el tablero.</strong> {error}</span>
          <button type="button" onClick={()=>setRevision(r=>r+1)} className="bg-white rounded-lg px-3 py-2">Reintentar</button>
        </div>
      )}
      {!loading && !error && datos && (
        <>
          {datos.errorRenovaciones && (
            <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3" role="alert">
              <span><strong>Próximas renovaciones no disponibles.</strong> {datos.errorRenovaciones} Los demás indicadores sí se actualizaron.</span>
              <button type="button" disabled={refreshing} onClick={()=>setRevision(r=>r+1)}
                className="bg-white border border-amber-200 rounded-lg px-3 py-2 disabled:opacity-50">Reintentar</button>
            </div>
          )}
          {datos.errorTesoreria && <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-sm" role="alert">
            {datos.errorTesoreria} Los demás indicadores se mantienen disponibles.
          </div>}
          <div className="grid gap-3 md:gap-4" style={{gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 230px), 1fr))'}}>
            {dashboardCards.map(card=>{
              const contenido = (
                <>
                  <div className="w-full flex items-center justify-between gap-2 min-h-[2.5rem] mb-1">
                    <h3 className={'text-sm sm:text-base font-semibold leading-snug min-w-0 '+card.textColor}>{card.title}</h3>
                    <div className="p-1.5 rounded-lg bg-white/40 shrink-0">{card.icon}</div>
                  </div>
                  <p className={'w-full text-2xl xl:text-3xl leading-tight font-bold tabular-nums break-words '+card.textColor}>{card.value}</p>
                  {card.nota && <p className={'mt-1 text-xs leading-snug '+card.textColor}>{card.nota}</p>}
                  {card.detalle && <p className={'mt-1.5 text-xs font-semibold '+card.textColor}>Ver listado →</p>}
                  {card.tesoreria && typeof onNavigate==='function' && (!canNavigate||canNavigate('tesoreria')) && <p className={'mt-1.5 text-xs font-semibold '+card.textColor}>Ver movimientos →</p>}
                </>
              );
              const clases='relative '+card.bgColor+' rounded-xl shadow-sm p-3 sm:p-4 min-w-0 flex flex-col items-start';
              const tesoreriaNavegable=card.tesoreria && typeof onNavigate==='function' && (!canNavigate||canNavigate('tesoreria'));
              return card.detalle || tesoreriaNavegable ? (
                <button type="button" key={card.title} onClick={()=>tesoreriaNavegable?abrirTesoreria(card.tesoreria):setDetalle(card.detalle)}
                  className={clases+' text-left hover:shadow-md transition-shadow focus:outline-none focus:ring-2 focus:ring-blue-500'}>
                  {contenido}
                </button>
              ) : <div key={card.title} className={clases}>{contenido}</div>;
            })}
          </div>
          {detalle && !(detalle==='renovaciones' && datos.errorRenovaciones) && <DetalleDashboard key={detalle} tipo={detalle} filas={datos.listas[detalle]}
            cerrar={cerrarDetalle} irAlModulo={irAlModulo}
            puedeIr={typeof onNavigate==='function' && (!canNavigate || canNavigate(DETALLES[detalle].modulo))}/>}
        </>
      )}
    </div>
  );
};

export default DashboardMain;


