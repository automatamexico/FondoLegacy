import { authenticatedFetch as fetch } from '../supabaseClient';
// src/components/MultasRenovacionesModule.js
import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import TarjetaMoras from './MorasLegacy';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

// Fechas de calendario de CDMX: no reinterpretar una fecha SQL como la víspera.
const fmtMoney = n => new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n);
const normalizar = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const nombreSocio = s => [s?.nombre,s?.apellido_paterno,s?.apellido_materno].filter(Boolean).join(' ').trim() || 'Socio no localizado';
const fechaDia = valor => {
  const m=String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T| )/);
  if (!m) return null;
  const d=new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3])));
  return d.toISOString().slice(0,10)===m[1]+'-'+m[2]+'-'+m[3] ? d : null;
};
const iso = d => d.toISOString().slice(0,10);
const hoyMexico = (now=new Date()) => {
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const t=k=>p.find(x=>x.type===k).value;
  return t('year')+'-'+t('month')+'-'+t('day');
};
const moverMeses = (d,meses) => {
  const r=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+meses,1));
  r.setUTCDate(Math.min(d.getUTCDate(),new Date(Date.UTC(r.getUTCFullYear(),r.getUTCMonth()+1,0)).getUTCDate()));
  return r;
};
const diasEntre = (a,b) => Math.round((a-b)/86400000);
const fmtLongDate = v => {
  const d=v instanceof Date?v:fechaDia(v);
  return d?d.toLocaleDateString('es-MX',{year:'numeric',month:'long',day:'2-digit',timeZone:'UTC'}):'—';
};
const fmtFechaHora = v => {
  if (!v) return '—';
  const s=String(v);
  if (/(Z|[+-]\d{2}(?::?\d{2})?)$/i.test(s) && /[T ]\d{2}:\d{2}/.test(s)) {
    const d=new Date(s);
    if (!isNaN(d)) return d.toLocaleString('es-MX',{timeZone:'America/Mexico_City'});
  }
  // Los timestamps sin zona ya corresponden a CDMX.
  const d=fechaDia(s),h=s.match(/[T ](\d{2}:\d{2})(:\d{2})?/);
  return d?iso(d).split('-').reverse().join('/')+(h?' '+h[1]+(h[2]||''):''):'—';
};
const cents = valor => {
  const n=Number(valor ?? 0);
  if (!Number.isFinite(n)) throw new Error('Se encontró un importe inválido.');
  return Math.round(n*100);
};

const CAMPOS_SOCIOS='id_socio,nombre,apellido_paterno,apellido_materno,miembro_desde,estatus';
// Las instalaciones de Legacy tienen variantes en los campos históricos.
// Consultar las columnas existentes (como los módulos de cobros por socio)
// sin exigir campos opcionales que pueden no existir en PostgREST.
const CAMPOS_AF='*';
const CAMPOS_MULTAS='*';
const CAMPOS_COBRO_REQUERIDOS={
  pago_afiliaciones:['id_afiliacion','id_socio','fecha_hora','monto_afiliacion_papeleria'],
  pago_multas:['id_multa','id_socio','fecha_hora','monto_multa_hoja'],
};
const headers={apikey:SUPABASE_ANON_KEY};

// Paginar por PK hasta el final, sin depender del máximo de filas de PostgREST.
async function leerTodo(tabla,pk,campos,signal,filtros={}) {
  const filas=[];
  let ultimo=null;
  for (;;) {
    const params=new URLSearchParams({...filtros,select:campos,order:pk+'.asc',limit:'500'});
    if (ultimo!==null) params.set(pk,'gt.'+ultimo);
    const r=await fetch(SUPABASE_URL+'/rest/v1/'+tabla+'?'+params,{headers,cache:'no-store',signal});
    if (!r.ok) {
      let codigo='',columna='';
      try {
        const e=await r.json();
        if (/^[A-Z0-9]+$/.test(e?.code || '')) codigo=' · '+e.code;
        if (e?.code==='42703') {
          const m=String(e.message || '').match(/column\s+((?:["']?[a-zA-Z_][a-zA-Z0-9_]*["']?\.)*["']?[a-zA-Z_][a-zA-Z0-9_]*["']?)\s+does not exist/i);
          if (m) columna=' · Columna: '+m[1].replace(/["']/g,'');
        }
      } catch (_) {}
      throw new Error('No se pudo consultar '+tabla+' (HTTP '+r.status+codigo+columna+').');
    }
    const bloque=await r.json();
    if (!Array.isArray(bloque)) throw new Error('Respuesta inválida de '+tabla+'.');
    if (!bloque.length) return filas;
    // No permitir que un campo de importe ausente se interprete como cero.
    const requeridos=CAMPOS_COBRO_REQUERIDOS[tabla] || [];
    if (bloque.some(f=>requeridos.some(c=>!Object.prototype.hasOwnProperty.call(f,c))))
      throw new Error('La estructura de '+tabla+' no contiene los campos de cobro requeridos. Revisa el esquema en Supabase.');
    const siguiente=bloque[bloque.length-1]?.[pk];
    if (siguiente==null || String(siguiente)===String(ultimo)) throw new Error('No se pudo completar la consulta de '+tabla+'.');
    filas.push(...bloque);
    ultimo=siguiente;
  }
}

// Igual que Tesorería Interna: todas las entradas registradas no nulas/no cero.
// La vigencia de afiliación se verifica aparte para no confundir un monto con una renovación.
function prepararCobros(filas,socios,campoMonto) {
  const mapa=new Map((socios || []).map(s=>[String(s.id_socio),s]));
  return filas.filter(p=>cents(p[campoMonto])!==0)
    .map(p=>({...p,nombreCompleto:nombreSocio(mapa.get(String(p.id_socio))),importe:cents(p[campoMonto])/100}))
    .sort((a,b)=>String(b.fecha_hora || '').localeCompare(String(a.fecha_hora || '')) ||
      Number(b.id_afiliacion ?? b.id_multa)-Number(a.id_afiliacion ?? a.id_multa));
}
const totalCobros=filas=>filas.reduce((a,p)=>a+cents(p.importe),0)/100;
function afiliacionPagada(p) {
  const e=normalizar(p.estatus);
  return cents(p.monto_afiliacion_papeleria)>0 && (e==='afiliacion pagada' ||
    (!p.periodo_renovacion && !e && p.afiliacion_papeleria===true));
}
// Misma regla de vigencia que Ahorros y Dashboard: el alta cubre el primer año;
// cada periodo pagado avanza el aniversario sin bloquear renovaciones futuras.
function vigencia(socio,pagos,hoyISO) {
  const alta=fechaDia(socio.miembro_desde),hoy=fechaDia(hoyISO);
  if (!alta || !hoy || alta>hoy) return null;
  const primerAnio=alta.getUTCFullYear()+1;
  const aniversario=anio=>moverMeses(alta,(anio-alta.getUTCFullYear())*12);
  let ultimoPagado=primerAnio-1;
  for (const p of pagos) {
    if (String(p.id_socio)!==String(socio.id_socio) || !afiliacionPagada(p)) continue;
    const periodo=fechaDia(p.periodo_renovacion);
    if (periodo) {
      const anio=[periodo.getUTCFullYear()-1,periodo.getUTCFullYear(),periodo.getUTCFullYear()+1]
        .find(a=>a>=primerAnio && Math.abs(diasEntre(periodo,aniversario(a)))<=1);
      if (anio!==undefined) ultimoPagado=Math.max(ultimoPagado,anio);
    } else if (!p.periodo_renovacion) {
      const fecha=fechaDia(p.fecha_hora);
      if (!fecha) continue;
      const anio=[fecha.getUTCFullYear()-1,fecha.getUTCFullYear(),fecha.getUTCFullYear()+1]
        .find(a=>a>=primerAnio && fecha>=moverMeses(aniversario(a),-2) && diasEntre(fecha,aniversario(a))<=15);
      if (anio!==undefined) ultimoPagado=Math.max(ultimoPagado,anio);
    }
  }
  const nextAnniv=aniversario(ultimoPagado+1);
  return {...socio,nextAnniv,dias:diasEntre(nextAnniv,hoy)};
}
function listarRenovaciones(socios,pagos,hoy) {
  const mapa=new Map();
  for (const p of pagos) {
    const id=String(p.id_socio);
    if (!mapa.has(id)) mapa.set(id,[]);
    mapa.get(id).push(p);
  }
  return socios.filter(s=>s.estatus!==false && normalizar(s.estatus)!=='inactivo')
    .map(s=>vigencia(s,mapa.get(String(s.id_socio)) || [],hoy))
    .filter(s=>s && s.dias<=30)
    .sort((a,b)=>a.nextAnniv-b.nextAnniv);
}

const ESTADO_INICIAL={socios:null,afiliaciones:null,multas:null,errores:{}};
const errorTexto=(r)=>r.reason?.message || 'No se pudo consultar la información.';
async function consultarDatos(signal) {
  const r=await Promise.allSettled([
    leerTodo('socios','id_socio',CAMPOS_SOCIOS,signal),
    leerTodo('pago_afiliaciones','id_afiliacion',CAMPOS_AF,signal),
    leerTodo('pago_multas','id_multa',CAMPOS_MULTAS,signal)
  ]);
  const resultado={errores:{}};
  ['socios','afiliaciones','multas'].forEach((k,i)=>{
    resultado[k]=r[i].status==='fulfilled'?r[i].value:null;
    if (r[i].status==='rejected') resultado.errores[k]=errorTexto(r[i]);
  });
  return resultado;
}

function HistorialCobros({tipo,filas,error,warning,loading,cerrar}) {
  const [busqueda,setBusqueda]=useState('');
  const [pagina,setPagina]=useState(1);
  const esAf=tipo==='afiliaciones';
  const titulo=esAf?'Afiliaciones pagadas':'Multas por hoja pagadas';
  const campoId=esAf?'id_afiliacion':'id_multa';
  const filtradas=useMemo(()=>{
    const q=normalizar(busqueda);
    return (filas || []).filter(p=>!q || [p.id_socio,p[campoId],p.nombreCompleto,p.estatus,p.fecha_hora,p.periodo_renovacion].some(v=>normalizar(v).includes(q)));
  },[filas,busqueda,campoId]);
  const paginas=Math.max(1,Math.ceil(filtradas.length/20));
  const actual=Math.min(pagina,paginas);
  const visibles=filtradas.slice((actual-1)*20,actual*20);
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-5xl shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 p-4 border-b border-slate-200">
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-semibold text-slate-900">{titulo}</h3>
            {filas && <p className="text-sm text-slate-500 mt-1">Total: {filtradas.length} registros · {fmtMoney(totalCobros(filtradas))}</p>}
            <input type="search" value={busqueda} onChange={e=>{setBusqueda(e.target.value);setPagina(1);}} placeholder="Buscar por ID, nombre o fecha..." className="w-full mt-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"/>
          </div>
          <button type="button" onClick={cerrar} className="shrink-0 px-3 py-2 rounded-lg bg-slate-100 text-slate-700">Cerrar</button>
        </div>
        <div className="p-4 space-y-3">
          {loading && <p className="text-center text-slate-500 py-6">Consultando registros...</p>}
          {error && <p className="bg-rose-50 text-rose-700 p-3 rounded-xl">{error}</p>}
          {warning && <p className="bg-amber-50 text-amber-800 p-3 rounded-xl">{warning}</p>}
          {!loading && !error && !filtradas.length && <p className="text-center text-slate-500 py-8">{busqueda?'No hay coincidencias.':'No hay cobros registrados.'}</p>}
          {!loading && !error && visibles.length>0 && <>
            <div className="md:hidden space-y-3">
              {visibles.map(p=><div key={p[campoId]} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div className="text-xs text-slate-500">#{p[campoId]} · Socio #{p.id_socio ?? '—'}</div>
                <div className="font-semibold text-slate-900">{p.nombreCompleto}</div>
                <div className={'text-xl font-bold '+(p.importe<0?'text-rose-600':'text-emerald-700')}>{fmtMoney(p.importe)}</div>
                <div className="text-sm text-slate-600">{fmtFechaHora(p.fecha_hora)}</div>
                {esAf && <div className="text-sm text-slate-600">Periodo: {fmtLongDate(p.periodo_renovacion)}</div>}
                <span className="inline-block rounded-full px-2 py-1 text-xs bg-white text-slate-700 border border-slate-200">{esAf?(p.estatus || (p.afiliacion_papeleria===true?'Pago registrado (histórico)':'Registro histórico')):(p.multa_hoja===true?'Pagada':'Registro histórico')}</span>
              </div>)}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-700"><tr>
                  <th className="p-3">ID {esAf?'afiliación':'multa'}</th>
                  <th className="p-3">Socio</th>
                  <th className="p-3">Importe</th>
                  <th className="p-3">Fecha y hora</th>
                  {esAf && <th className="p-3">Periodo</th>}
                  <th className="p-3">Estatus</th>
                </tr></thead>
                <tbody>{visibles.map(p=><tr key={p[campoId]} className="border-b border-slate-100">
                  <td className="p-3">#{p[campoId]}</td>
                  <td className="p-3"><div className="font-medium">{p.nombreCompleto}</div><div className="text-xs text-slate-500">Socio #{p.id_socio ?? '—'}</div></td>
                  <td className={'p-3 font-semibold whitespace-nowrap '+(p.importe<0?'text-rose-600':'text-emerald-700')}>{fmtMoney(p.importe)}</td>
                  <td className="p-3 whitespace-nowrap">{fmtFechaHora(p.fecha_hora)}</td>
                  {esAf && <td className="p-3 whitespace-nowrap">{fmtLongDate(p.periodo_renovacion)}</td>}
                  <td className="p-3"><span className="inline-block rounded-full px-2 py-1 text-xs bg-slate-100 text-slate-700">{esAf?(p.estatus || (p.afiliacion_papeleria===true?'Pago registrado (histórico)':'Registro histórico')):(p.multa_hoja===true?'Pagada':'Registro histórico')}</span></td>
                </tr>)}</tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
              <span>{filtradas.length} registros · Página {actual} de {paginas}</span>
              <div className="flex gap-2">
                <button type="button" disabled={actual<=1} onClick={()=>setPagina(actual-1)} className="px-3 py-2 border rounded-lg disabled:opacity-40">Anterior</button>
                <button type="button" disabled={actual>=paginas} onClick={()=>setPagina(actual+1)} className="px-3 py-2 border rounded-lg disabled:opacity-40">Siguiente</button>
              </div>
            </div>
          </>}
        </div>
      </div>
    </div>
  );
}

const MultasRenovacionesModule=()=>{
  const [datos,setDatos]=useState(ESTADO_INICIAL);
  const [actualizacionMoras,setActualizacionMoras]=useState(0);
  const [loading,setLoading]=useState(true);
  const solicitud=useRef(null);
  const [historial,setHistorial]=useState(null);
  const [showRenovacionesModal,setShowRenovacionesModal]=useState(false);
  const [renovSel,setRenovSel]=useState(null);
  const [montoAfiliacion,setMontoAfiliacion]=useState('');
  const [errorRenovacion,setErrorRenovacion]=useState('');
  const [guardando,setGuardando]=useState(false);
  const guardandoRef=useRef(false);
  const [aviso,setAviso]=useState('');
  const cargar=useCallback(async()=>{
    solicitud.current?.abort();
    const ctrl=new AbortController();
    solicitud.current=ctrl;
    setLoading(true);
    try {
      const r=await consultarDatos(ctrl.signal);
      if (!ctrl.signal.aborted) setDatos(r);
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  },[]);
  useEffect(()=>{cargar();return ()=>solicitud.current?.abort();},[cargar]);

  const afiliaciones=useMemo(()=>datos.afiliaciones===null?null:prepararCobros(datos.afiliaciones,datos.socios,'monto_afiliacion_papeleria'),[datos]);
  const multas=useMemo(()=>datos.multas===null?null:prepararCobros(datos.multas,datos.socios,'monto_multa_hoja'),[datos]);
  const renovaciones=useMemo(()=>datos.socios===null || datos.afiliaciones===null?null:listarRenovaciones(datos.socios,datos.afiliaciones,hoyMexico()),[datos]);
  const proximas=renovaciones?.filter(s=>s.dias>=0).length;
  const vencidas=renovaciones?.filter(s=>s.dias<0).length;
  const abrirRenovar=s=>{setRenovSel(s);setMontoAfiliacion('');setErrorRenovacion('');};
  const cerrarRenovar=()=>{if (!guardandoRef.current){setRenovSel(null);setErrorRenovacion('');setMontoAfiliacion('');}};

  const aplicarRenovacion=async()=>{
    if (guardandoRef.current || !renovSel?.id_socio) return;
    setErrorRenovacion('');
    const importe=Number(montoAfiliacion);
    if (!Number.isFinite(importe) || importe<=0 || Math.abs(importe*100-Math.round(importe*100))>0.000001) {
      setErrorRenovacion('Ingresa un monto válido de hasta dos decimales.');return;
    }
    guardandoRef.current=true;setGuardando(true);
    try {
      // Verificar de nuevo el periodo con los datos reales antes de guardar.
      const id=String(renovSel.id_socio);
      const [socios,pagos]=await Promise.all([
        leerTodo('socios','id_socio',CAMPOS_SOCIOS,undefined,{id_socio:'eq.'+id}),
        leerTodo('pago_afiliaciones','id_afiliacion',CAMPOS_AF,undefined,{id_socio:'eq.'+id}),
      ]);
      if (!socios[0] || socios[0].estatus===false || normalizar(socios[0].estatus)==='inactivo') throw new Error('El socio no está activo.');
      const v=vigencia(socios[0],pagos,hoyMexico());
      if (!v || iso(v.nextAnniv)!==iso(renovSel.nextAnniv)) throw new Error('El periodo de renovación cambió o ya se pagó. Actualiza el listado.');
      if (v.dias>30) throw new Error('La afiliación aún está vigente; puede renovarse 30 días antes.');
      if (v.dias< -15) throw new Error('El periodo permitido para renovar esta afiliación ya venció (máximo 15 días después del aniversario).');
      const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
      const t=k=>partes.find(x=>x.type===k).value;
      const fecha_hora=t('year')+'-'+t('month')+'-'+t('day')+'T'+t('hour')+':'+t('minute')+':'+t('second');
      const r=await fetch(SUPABASE_URL+'/rest/v1/pago_afiliaciones',{
        method:'POST',headers:{...headers,'Content-Type':'application/json',Prefer:'return=minimal'},
        body:JSON.stringify({id_socio:renovSel.id_socio,monto_afiliacion_papeleria:Math.round(importe*100)/100,afiliacion_papeleria:true,fecha_hora,periodo_renovacion:iso(v.nextAnniv),estatus:'AFILIACION PAGADA'})
      });
      if (!r.ok) {
        const detalle=await r.text();
        throw new Error(r.status===409 || detalle.includes('uq_pago_afiliacion_socio_periodo')?'La afiliación ya fue pagada para este periodo.':'No se pudo confirmar la afiliación; verifica el historial antes de reintentar.');
      }
      setRenovSel(null);setMontoAfiliacion('');setAviso('Afiliación registrada correctamente.');await cargar();
    } catch(e) {setErrorRenovacion(e?.message || 'No se pudo renovar la afiliación.');}
    finally {guardandoRef.current=false;setGuardando(false);}
  };
  const mostrar=(filas)=>loading?'…':filas===null?'—':fmtMoney(totalCobros(filas));
  const error=Object.values(datos.errores).join(' ');
  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div><h2 className="text-2xl font-bold text-slate-900 mb-2">Multas y Renovaciones</h2><p className="text-slate-600">Control de afiliaciones, multas y renovaciones</p></div>
        <button type="button" onClick={()=>{cargar();setActualizacionMoras(n=>n+1);}} disabled={loading || guardando} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm disabled:opacity-50">{loading?'Actualizando...':'Actualizar'}</button>
      </div>
      {error && <div role="alert" className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">{error} Pulsa Actualizar para volver a consultar. Los importes no disponibles se muestran con un guion.</div>}
      {aviso && <div role="status" className="bg-emerald-50 text-emerald-800 rounded-xl px-4 py-3">{aviso}</div>}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center space-x-3 mb-2">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center shrink-0"><span className="text-blue-600">📆</span></div>
            <div><h3 className="font-semibold text-slate-900">Próximas Renovaciones</h3><p className="text-2xl font-bold text-blue-600">{loading?'…':proximas ?? '—'}</p>{!loading && vencidas>0 && <p className="text-xs text-amber-700">{vencidas} vencidas</p>}</div>
          </div>
          <button type="button" onClick={()=>setShowRenovacionesModal(true)} className="mt-2 text-sm font-semibold text-blue-600 hover:underline">Ver próximas afiliaciones →</button>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center space-x-3 mb-2">
            <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center shrink-0"><span className="text-emerald-600">💳</span></div>
            <div className="min-w-0"><h3 className="font-semibold text-slate-900">Acumulado de Afiliaciones</h3><p className="text-2xl font-bold text-emerald-600">{mostrar(afiliaciones)}</p></div>
          </div>
          <div className="flex justify-end mt-3"><button type="button" onClick={()=>setHistorial('afiliaciones')} className="text-sm font-medium text-emerald-700 hover:underline">Ver afiliaciones pagadas →</button></div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center space-x-3 mb-2">
            <div className="w-10 h-10 bg-rose-100 rounded-xl flex items-center justify-center shrink-0"><span className="text-rose-600">📄</span></div>
            <div className="min-w-0"><h3 className="font-semibold text-slate-900">Acumulado de multas por hoja</h3><p className="text-2xl font-bold text-rose-600">{mostrar(multas)}</p></div>
          </div>
          <div className="flex justify-end mt-3"><button type="button" onClick={()=>setHistorial('multas')} className="text-sm font-medium text-rose-700 hover:underline">Ver multas pagadas →</button></div>
        </div>
        <TarjetaMoras actualizacion={actualizacionMoras}/>
      </div>
      {historial && <HistorialCobros key={historial} tipo={historial} filas={historial==='afiliaciones'?afiliaciones:multas} error={datos.errores[historial]} warning={datos.errores.socios?'No se pudieron consultar los nombres; los identificadores e importes se conservan.':''} loading={loading} cerrar={()=>setHistorial(null)}/>}
      {showRenovacionesModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b gap-3">
              <div><h3 className="text-lg font-semibold">Socios pendientes de renovación</h3><p className="text-xs text-slate-500">Próximos 30 días y afiliaciones vencidas. Ventana de pago: hasta 15 días después del aniversario.</p></div>
              <button type="button" className="px-3 py-1 rounded-lg bg-slate-100" onClick={()=>setShowRenovacionesModal(false)}>Cerrar</button>
            </div>
            <div className="p-4 space-y-2">
              {loading?<p>Consultando renovaciones...</p>:renovaciones===null?<p className="text-rose-700">No se pudo verificar la vigencia de las afiliaciones.</p>:renovaciones.length===0?<p className="text-slate-600">No hay socios pendientes.</p>:renovaciones.map(s=><div key={s.id_socio} className="p-3 bg-slate-50 rounded-lg border flex flex-wrap gap-3 items-center justify-between">
                <div><div className="font-medium text-slate-900">#{s.id_socio} — {nombreSocio(s)}</div><div className="text-sm text-slate-600">Miembro desde: {fmtLongDate(s.miembro_desde)} · Aniversario pendiente: {fmtLongDate(s.nextAnniv)}</div><div className={'text-xs mt-1 '+(s.dias<0?'text-amber-700':'text-blue-700')}>{s.dias<0?'Vencida hace '+(-s.dias)+' días':s.dias===0?'Vence hoy':'Faltan '+s.dias+' días'}{s.dias< -15?' · Fuera del plazo permitido':''}</div></div>
                <button type="button" disabled={s.dias< -15} className="px-3 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-40" onClick={()=>abrirRenovar(s)}>Renovar Afiliación</button>
              </div>)}
            </div>
          </div>
        </div>
      )}
      {renovSel && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl p-5">
            <h3 className="text-lg font-semibold mb-3">Renovar afiliación — Socio #{renovSel.id_socio}</h3>
            <div className="space-y-4">
              {errorRenovacion && <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm">{errorRenovacion}</div>}
              <div><label className="block text-sm text-slate-700 mb-1">Monto de afiliación</label><input type="number" min="0" step="0.01" className="w-full px-3 py-2 border rounded-lg" value={montoAfiliacion} onChange={e=>setMontoAfiliacion(e.target.value)} disabled={guardando} placeholder="0.00"/></div>
              <div className="flex justify-end gap-2 pt-2"><button type="button" className="px-4 py-2 rounded-lg bg-slate-100 disabled:opacity-50" onClick={cerrarRenovar} disabled={guardando}>Cancelar</button><button type="button" className="px-4 py-2 rounded-lg bg-emerald-600 text-white disabled:opacity-60" onClick={aplicarRenovacion} disabled={guardando || !(Number(montoAfiliacion)>0)}>{guardando?'Registrando...':'Aceptar'}</button></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default MultasRenovacionesModule;
