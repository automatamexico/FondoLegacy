import { authenticatedFetch as fetch, supabase } from '../supabaseClient';
import React, { useEffect, useMemo, useState, useRef } from 'react';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

function fmtMoney(n) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(n || 0));
}

const textoMayusculas = (valor = '') =>
  String(valor || '').trim().toUpperCase();
/**
 * Convierte lo que venga de la BD a Date local:
 * - Si trae 'Z' o ±HH:MM, se respeta.
 * - Si NO trae zona (ej. '2025-10-22T14:35:10'), lo tratamos como UTC (añadimos 'Z')
 *   para que al renderizar se vea correcto en local.
 */
function parseDBDateToLocal(s) {
  if (!s) return null;
  const hasTZ = /([zZ]|[+\-]\d{2}:\d{2})$/.test(s);
  const str = hasTZ ? s : `${s}Z`;
  return new Date(str);
}

function fmtFechaLarga(fecha) {
  if (!fecha) return '—';

  const d =
    fecha instanceof Date
      ? fecha
      : new Date(`${fecha}T00:00:00`);

  if (Number.isNaN(d.getTime())) {
    return '—';
  }

  return d.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function warn(msg) {
  window.alert(msg);
}

const RetirosModule = () => {
  // --------- tarjetas superiores ----------
  const [retirosHoyCount, setRetirosHoyCount] = useState(0);
  const [retirosHoyMonto, setRetirosHoyMonto] = useState(0);
  const [loadingTop, setLoadingTop] = useState(true);

  // --------- búsqueda de socio ----------
  const [term, setTerm] = useState('');
  const [sugs, setSugs] = useState([]);
  const [socioSel, setSocioSel] = useState(null);

    // --------- retiros del socio ----------
  const [retirosSocio, setRetirosSocio] = useState([]);
  const [cargandoRetiros, setCargandoRetiros] = useState(false);

  // --------- info financiera del socio ----------
const [ahorroTotal, setAhorroTotal] = useState(0);
const [deudaPendiente, setDeudaPendiente] = useState(0);
const [cargandoFinanzas, setCargandoFinanzas] = useState(false);
const [finanzasError, setFinanzasError] = useState('');
const [retiroAcumulado, setRetiroAcumulado] = useState(0);
const [disponible, setDisponible] = useState(0);
const [pagina, setPagina] = useState(1);
const [totalRetiros, setTotalRetiros] = useState(0);
const [errorTop, setErrorTop] = useState('');
const cargaRef = useRef(0);
const aplicandoRef = useRef(false);

// El ahorro nunca debe mostrarse como cantidad negativa
const ahorroDisponible = useMemo(
  () => Math.max(0, Number(ahorroTotal || 0)),
  [ahorroTotal]
);

  // --------- flujo de retiro ----------
  const [showResumenModal, setShowResumenModal] = useState(false);
  const [showMontoModal, setShowMontoModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const [montoRetiro, setMontoRetiro] = useState('');
  const [nota, setNota] = useState('');
  const [formaRetiro, setFormaRetiro] = useState(''); // 'Efectivo' | 'Transferencia'
  const [aplicando, setAplicando] = useState(false);
  const [solicitudRetiro, setSolicitudRetiro] = useState(null);
  const [pinAdmin, setPinAdmin] = useState('');
  const [errorConfirmacion, setErrorConfirmacion] = useState('');
  const [incierto, setIncierto] = useState(false);
  const CENTS = n => Math.round(Number(n)*100);
  const finanzasListas = !!socioSel && !cargandoFinanzas && !finanzasError;
  const paginas = Math.max(1,Math.ceil(totalRetiros/20));

  // =================== datos de Supabase ===================
  const cargarDia = async () => {
    setLoadingTop(true); setErrorTop('');
    try {
      const {data,error}=await supabase.rpc('legacy_retiros_dia');
      if(error || !data || !Number.isFinite(Number(data.monto))) throw new Error('No se pudo consultar el total del día.');
      setRetirosHoyCount(Number(data.cantidad));setRetirosHoyMonto(Number(data.monto));
    }catch(e){setErrorTop(e.message);}finally{setLoadingTop(false);}
  };
  useEffect(()=>{ cargarDia(); },[]);

  // Búsqueda existente, con descarte de respuestas anteriores.
  useEffect(() => {
    let activa=true;
    const run=async()=>{
      const t=term.trim().toLowerCase();
      if(!t || (socioSel && term===nombreSocio(socioSel))){setSugs([]);return;}
      try{
        const r=await fetch(
          `${SUPABASE_URL}/rest/v1/socios?select=id_socio,nombre,apellido_paterno,apellido_materno`,
          {headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}}
        );
        if(!r.ok)throw new Error('No se pudo buscar socios.');
        const data=await r.json();
        if(activa) setSugs(data.filter(x=>String(x.id_socio).includes(t)||[x.nombre,x.apellido_paterno,x.apellido_materno].filter(Boolean).join(' ').toLowerCase().includes(t)).slice(0,20));
      }catch(_){if(activa)setSugs([]);}
    };
    run();return()=>{activa=false;};
  },[term,socioSel]);
  function nombreSocio(s) { return `${s.id_socio} — ${[s.nombre,s.apellido_paterno,s.apellido_materno].filter(Boolean).join(' ')}`; }

  const cargarDetalle = async (id_socio,nuevaPagina=1) => {
    const secuencia=++cargaRef.current;
    setCargandoFinanzas(true);setCargandoRetiros(true);setFinanzasError('');
    try{
      const {data,error}=await supabase.rpc('legacy_retiros_detalle',{
        p_id_socio:id_socio,p_offset:(nuevaPagina-1)*20,p_limite:20
      });
      if(error)throw new Error(error.message||'No se pudieron verificar las finanzas.');
      const c=data?.cifras;
      if(!Array.isArray(data?.retiros)||!Number.isFinite(Number(data.total)))
        throw new Error('No se pudo verificar el historial del socio.');
      if(secuencia!==cargaRef.current)return false;
      setRetirosSocio(data.retiros);setTotalRetiros(Number(data.total));setPagina(nuevaPagina);
      if(data.finanzas_error){setFinanzasError(data.finanzas_error);return false;}
      if(!c || !['ahorro','deuda','limite','retirado'].every(k=>c[k]!=null&&Number.isFinite(Number(c[k]))))
        throw new Error('No se pudieron verificar las finanzas del socio.');
      setAhorroTotal(Number(c.ahorro));setDeudaPendiente(Number(c.deuda));setDisponible(Number(c.limite));
      setRetiroAcumulado(Number(c.retirado));
      return true;
    }catch(e){
      if(secuencia===cargaRef.current){setFinanzasError(e.message||'No se pudieron consultar los datos.');setRetirosSocio([]);}
      return false;
    }finally{
      if(secuencia===cargaRef.current){setCargandoFinanzas(false);setCargandoRetiros(false);}
    }
  };
  const onSelectSocio=async s=>{
    if(aplicandoRef.current)return;
    setSocioSel(s);setSugs([]);setTerm(nombreSocio(s));setRetirosSocio([]);setTotalRetiros(0);
    setAhorroTotal(0);setDeudaPendiente(0);setDisponible(0);setRetiroAcumulado(0);
    setShowResumenModal(false);setShowMontoModal(false);setShowConfirmModal(false);setSolicitudRetiro(null);setPinAdmin('');setIncierto(false);
    await cargarDetalle(s.id_socio);
  };

  // =================== flujo de retiro ===================
  const abrirResumen=()=>{
    if(!finanzasListas)return warn('Primero verifica las finanzas del socio.');
    setShowResumenModal(true);
  };
  const abrirMonto=()=>{
    if(!finanzasListas||ahorroDisponible<=0)return;
    setMontoRetiro('');setNota('');setFormaRetiro('');setShowMontoModal(true);
  };
  const confirmarRetiro=()=>{
    if(!finanzasListas)return warn('No se pudo verificar el saldo. Actualiza los datos.');
    const monto=montoRetiro.trim();
    if(!/^\d{1,13}(\.\d{1,2})?$/.test(monto)||Number(monto)<=0) return warn('Indique un monto válido con máximo dos decimales.');
    if(CENTS(monto)>CENTS(ahorroDisponible))return warn('El retiro supera el ahorro real del socio. Ni con PIN se puede retirar más de ese saldo.');
    if(!formaRetiro)return warn('Debe seleccionar su forma de retiro.');
    const excepcion=CENTS(monto)>CENTS(disponible);
    setSolicitudRetiro({
      solicitud:crypto.randomUUID(),id_socio:String(socioSel.id_socio),monto:Number(monto).toFixed(2),
      forma:textoMayusculas(formaRetiro),nota:textoMayusculas(nota)||null,excepcion,
      ahorro_esperado:ahorroDisponible.toFixed(2),deuda_esperada:deudaPendiente.toFixed(2)
    });
    setPinAdmin('');setErrorConfirmacion('');setIncierto(false);setShowConfirmModal(true);
  };
  const cerrarConfirmacion=async()=>{
    if(aplicandoRef.current)return;
    if(incierto&&!window.confirm('No se recibió confirmación del servidor. Antes de registrar otro retiro, revisa el historial para no duplicarlo. ¿Cerrar y consultar el historial?'))return;
    setShowConfirmModal(false);setPinAdmin('');setSolicitudRetiro(null);setErrorConfirmacion('');
    if(incierto){setShowMontoModal(false);setShowResumenModal(false);setIncierto(false);await cargarDetalle(socioSel.id_socio);}
  };
  const aplicarRetiro=async()=>{
    if(!solicitudRetiro||aplicandoRef.current)return;
    if(solicitudRetiro.excepcion&&!/^\d{6}$/.test(pinAdmin)){setErrorConfirmacion('Captura tu PIN administrativo de seis dígitos.');return;}
    aplicandoRef.current=true;setAplicando(true);setErrorConfirmacion('');
    const datos=solicitudRetiro;
    try{
      const {data,error}=await supabase.auth.getSession();
      if(error||!data?.session?.access_token)throw new Error('La sesión expiró. Vuelve a iniciar sesión.');
      let respuesta;
      try{
        respuesta=await globalThis.fetch('/.netlify/functions/legacy-retiros',{
          method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},
          body:JSON.stringify({...datos,pin:datos.excepcion?pinAdmin:null})
        });
      }catch(_){setIncierto(true);throw new Error('No se recibió confirmación. Reintenta con esta misma solicitud para evitar duplicados.');}
      const r=await respuesta.json().catch(()=>null);
      if(!respuesta.ok||!r){
        if(respuesta.status>=500||respuesta.ok)setIncierto(true);
        throw new Error(r?.message||'No se pudo confirmar el retiro. Reintenta con la misma solicitud.');
      }
      if(r.actualizar){
        setShowConfirmModal(false);setPinAdmin('');setSolicitudRetiro(null);setIncierto(false);setShowMontoModal(false);
        await cargarDetalle(datos.id_socio);warn(r.message);return;
      }
      if(r.id_retiro==null){setIncierto(true);throw new Error('No se pudo confirmar el retiro. Reintenta con la misma solicitud.');}
      setShowConfirmModal(false);setShowMontoModal(false);setShowResumenModal(false);
      setPinAdmin('');setSolicitudRetiro(null);setIncierto(false);
      await Promise.all([cargarDetalle(datos.id_socio),cargarDia()]);
      warn('Retiro aplicado correctamente. Folio #'+r.id_retiro);
    }catch(e){
      setPinAdmin('');setErrorConfirmacion(e.message||'No se pudo aplicar el retiro.');
    }finally{aplicandoRef.current=false;setAplicando(false);}
  };
  
  // =================== render ===================
  return (
    <div className="p-6 space-y-6">
      {/* Título y tarjeta superior */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Retiros</h2>
          <p className="text-slate-600">Gestiona retiros sobre los ahorros de los socios</p>
        </div>
      </div>

      {/* Tarjeta informativa: Retiros del día */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
              <span className="text-blue-600">🏧</span>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Retiros del día</h3>
              {errorTop ? <p className="text-red-700 text-sm">{errorTop}</p> : loadingTop ? (
                <p className="text-slate-500 text-sm">Cargando…</p>
              ) : (
                <>
                  <p className="text-2xl font-bold text-blue-700">{fmtMoney(retirosHoyMonto)}</p>
                  <p className="text-slate-600 text-sm">{retirosHoyCount} retiro(s)</p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Búsqueda de socio */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-3">Buscar socio</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
          <input
            type="text"
            className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            placeholder="ID o Nombre completo…"
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              if(socioSel){++cargaRef.current;setSocioSel(null);setSugs([]);setRetirosSocio([]);setFinanzasError('');}
            }}
          />
        </div>

        {sugs.length > 0 && (
          <div className="mt-3 space-y-2">
            {sugs.map(s => (
              <div key={s.id_socio} className="p-2 bg-slate-50 rounded-lg flex justify-between items-center">
                <span>ID: {s.id_socio} — {s.nombre} {s.apellido_paterno} {s.apellido_materno}</span>
                <button
                  className="px-3 py-1 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                  onClick={() => onSelectSocio(s)}
                >
                  Seleccionar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Info del socio seleccionado */}
      {socioSel && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">
              {socioSel.nombre} {socioSel.apellido_paterno} {socioSel.apellido_materno} — ID {socioSel.id_socio}
            </h3>
            <button
              className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed"
              onClick={abrirResumen}
              disabled={!finanzasListas || aplicando}
            >
              Realizar retiro
            </button>
          </div>

          {finanzasError && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-700 text-sm" role="alert">
            {finanzasError} <button type="button" className="underline font-semibold ml-2" onClick={()=>cargarDetalle(socioSel.id_socio)}>Reintentar</button>
          </div>}
          {/* Tarjetas financieras del socio */}
<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
  {/* Ahorro acumulado */}
  <div className="bg-slate-50 rounded-xl border border-slate-200 p-5">
    <div className="flex items-center space-x-3">
      <div className="w-10 h-10 bg-green-100 text-green-700 rounded-xl flex items-center justify-center">
        💰
      </div>

      <div>
        <p className="text-slate-600 text-sm">
          Ahorro acumulado
        </p>

        <p className="text-2xl font-bold text-slate-900">
          {(cargandoFinanzas || finanzasError)
            ? '—'
            : fmtMoney(ahorroDisponible)}
        </p>
      </div>
    </div>
  </div>

  {/* Retiro acumulado */}
  <div className="bg-slate-50 rounded-xl border border-slate-200 p-5">
    <div className="flex items-center space-x-3">
      <div className="w-10 h-10 bg-blue-100 text-blue-700 rounded-xl flex items-center justify-center">
        🏧
      </div>

      <div>
        <p className="text-slate-600 text-sm">
          Retiro acumulado
        </p>

        <p className="text-2xl font-bold text-blue-700">
          {(cargandoRetiros || finanzasError)
            ? '—'
            : fmtMoney(retiroAcumulado)}
        </p>
      </div>
    </div>
  </div>

  {/* Deuda pendiente */}
  <div className="bg-slate-50 rounded-xl border border-slate-200 p-5">
    <div className="flex items-center space-x-3">
      <div className="w-10 h-10 bg-red-100 text-red-700 rounded-xl flex items-center justify-center">
        📉
      </div>

      <div>
        <p className="text-slate-600 text-sm">
          Deuda pendiente
        </p>

        <p className="text-2xl font-bold text-slate-900">
          {(cargandoFinanzas || finanzasError)
            ? '—'
            : fmtMoney(deudaPendiente)}
        </p>
      </div>
    </div>
  </div>
  <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-5">
    <div className="flex items-center space-x-3">
      <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center">✓</div>
      <div><p className="text-emerald-800 text-sm">Disponible sin autorización</p>
        <p className="text-2xl font-bold text-emerald-700">{finanzasListas?fmtMoney(disponible):'—'}</p>
      </div>
    </div>
  </div>
</div>

          {/* Últimos retiros */}
          <div className="mt-2">
            <h4 className="font-semibold text-slate-900 mb-2">Últimos retiros</h4>
            {cargandoRetiros ? (
              <p className="text-slate-600">Cargando…</p>
            ) : retirosSocio.length === 0 && finanzasError ? (
              <p className="text-slate-600 text-sm">No hay historial disponible para mostrar.</p>
            ) : retirosSocio.length === 0 ? (
              <p className="text-slate-600">Este socio no tiene retiros registrados.</p>
            ) : (
          <>
  {/* ================= MÓVIL ================= */}
  <div className="md:hidden space-y-3">
    {retirosSocio.map((r) => {
      const dt =
        parseDBDateToLocal(r.fecha_hora) ||
        parseDBDateToLocal(
          `${r.fecha_retiro}T00:00:00`
        );

      const fecha = fmtFechaLarga(
        r.fecha_retiro || dt
      );

      const hora = dt
        ? dt.toLocaleTimeString('es-MX', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          })
        : '—';

      return (
        <div
          key={r.id_retiro}
          className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">
                Fecha
              </p>

              <p className="font-medium text-slate-900">
                {fecha}
              </p>
            </div>

            <div className="text-right shrink-0">
              <p className="text-xs text-slate-500">
                Hora
              </p>

              <p className="font-medium text-slate-900">
                {hora}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Monto retirado
            </p>

            <p className="text-xl font-bold text-blue-700">
              {fmtMoney(r.monto_retirado)}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Forma de retiro
            </p>

            <p className="font-medium text-slate-900">
              {r.forma_retiro || '—'}
            </p>
          </div>

          <div className="border-t border-slate-200 pt-2">
            <p className="text-xs text-slate-500">Responsable</p>
            <p className="text-sm font-semibold text-slate-900">{r.actor_usuario==null?'Sin registro previo':r.actor_nombre+' · Admin #'+r.actor_usuario}</p>
            {r.excepcion!=null&&<p className={r.excepcion?'text-xs font-medium text-amber-700':'text-xs text-emerald-700'}>{r.excepcion?'Excepción autorizada con PIN':'Retiro ordinario'}</p>}
            {r.excepcion&&<p className="text-xs text-slate-600">Deuda: {fmtMoney(r.deuda_antes)} · Límite ordinario: {fmtMoney(r.limite_antes)}</p>}
          </div>
          <div>
            <p className="text-xs text-slate-500">
              Nota
            </p>

            <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">
              {r.nota || 'Sin nota'}
            </p>
          </div>
        </div>
      );
    })}
  </div>

  {/* ================= WEB ================= */}
  <div className="hidden md:block overflow-x-auto">
    <table className="w-full">
      <thead>
        <tr className="border-b border-slate-200">
          <th className="text-left py-2 px-3">
            Fecha
          </th>

          <th className="text-left py-2 px-3">
            Monto
          </th>

          <th className="text-left py-2 px-3">
            Hora
          </th>

          <th className="text-left py-2 px-3">
            Forma de retiro
          </th>

          <th className="text-left py-2 px-3">Responsable / autorización</th>
          <th className="text-left py-2 px-3">
            Nota
          </th>
        </tr>
      </thead>

      <tbody>
        {retirosSocio.map((r) => {
          const dt =
            parseDBDateToLocal(r.fecha_hora) ||
            parseDBDateToLocal(
              `${r.fecha_retiro}T00:00:00`
            );

          const fecha = fmtFechaLarga(
            r.fecha_retiro || dt
          );

          const hora = dt
            ? dt.toLocaleTimeString('es-MX', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
              })
            : '—';

          return (
            <tr
              key={r.id_retiro}
              className="border-b border-slate-100"
            >
              <td className="py-2 px-3 whitespace-nowrap">
                {fecha}
              </td>

              <td className="py-2 px-3 font-semibold">
                {fmtMoney(r.monto_retirado)}
              </td>

              <td className="py-2 px-3 whitespace-nowrap">
                {hora}
              </td>

              <td className="py-2 px-3">
                {r.forma_retiro || '—'}
              </td>

              <td className="py-2 px-3">
                <p className="font-medium">{r.actor_usuario==null?'Sin registro previo':r.actor_nombre+' · Admin #'+r.actor_usuario}</p>
                {r.excepcion!=null&&<p className={r.excepcion?'text-xs font-medium text-amber-700':'text-xs text-emerald-700'}>{r.excepcion?'Excepción autorizada con PIN':'Retiro ordinario'}</p>}
                {r.excepcion&&<p className="text-xs text-slate-500">Deuda: {fmtMoney(r.deuda_antes)} · Límite: {fmtMoney(r.limite_antes)}</p>}
              </td>
              <td className="py-2 px-3">
                {r.nota || '—'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
  <div className="flex flex-wrap items-center justify-between gap-3 mt-4 text-sm text-slate-600">
    <span>{totalRetiros} retiros · Página {pagina} de {paginas}</span>
    <div className="flex gap-2">
      <button type="button" disabled={cargandoRetiros||pagina<=1} className="px-3 py-1.5 rounded-lg border disabled:opacity-40" onClick={()=>cargarDetalle(socioSel.id_socio,pagina-1)}>Anterior</button>
      <button type="button" disabled={cargandoRetiros||pagina>=paginas} className="px-3 py-1.5 rounded-lg border disabled:opacity-40" onClick={()=>cargarDetalle(socioSel.id_socio,pagina+1)}>Siguiente</button>
    </div>
  </div>
</>
            )}
          </div>
        </div>
      )}

      {/* MODAL 1: Resumen y disponible */}
      {showResumenModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xl shadow-xl">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">Resumen para retiro</h3>
              <button className="px-3 py-1 rounded-lg bg-slate-100" onClick={() => setShowResumenModal(false)}>Cerrar</button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex justify-between">
                <span className="text-slate-600">Ahorro acumulado:</span>
                <span className="font-semibold">{fmtMoney(ahorroDisponible)}</span>
              </div>
        <div className="flex justify-between">
  <span className="text-slate-600">
    Retiro acumulado:
  </span>

  <span className="font-semibold text-blue-700">
    {fmtMoney(retiroAcumulado)}
  </span>
</div>
              <div className="flex justify-between">
                <span className="text-slate-600">Deuda pendiente:</span>
                <span className="font-semibold">{fmtMoney(deudaPendiente)}</span>
              </div>
              <div className="flex justify-between border-t pt-3">
                <span className="text-slate-900 font-medium">Disponible sin autorización:</span>
                <span className="text-xl font-bold text-emerald-700">{fmtMoney(disponible)}</span>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                El máximo absoluto es el ahorro acumulado. Si el retiro rebasa el disponible ordinario, deberá autorizarse con tu PIN administrativo.
              </div>
              <div className="flex justify-end mt-4">
                <button
                  className={`px-4 py-2 rounded-xl text-white ${ahorroDisponible > 0 && finanzasListas ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-slate-400 cursor-not-allowed'}`}
                  disabled={ahorroDisponible <= 0 || !finanzasListas}
                  onClick={abrirMonto}
                >
                  Retirar ahora
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Monto + forma + nota */}
      {showMontoModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">Elija la cantidad que desea retirar</h3>
              <button className="px-3 py-1 rounded-lg bg-slate-100" onClick={() => setShowMontoModal(false)}>Cerrar</button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm text-slate-700 mb-1">Monto (sin autorización: {fmtMoney(disponible)})</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={ahorroDisponible}
                  value={montoRetiro}
                  onChange={(e) => setMontoRetiro(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg"
                  placeholder="0.00"
                />
                <p className="mt-1 text-xs text-slate-500">Ahorro máximo: {fmtMoney(ahorroDisponible)}</p>
                {Number(montoRetiro)>disponible&&Number(montoRetiro)<=ahorroDisponible&&<p className="mt-1 text-sm text-amber-700 font-medium">Este monto necesita autorización administrativa.</p>}
                {Number(montoRetiro)>ahorroDisponible&&<p className="mt-1 text-sm text-red-700">El monto supera el ahorro real.</p>}
              </div>

              <div>
                <p className="block text-sm text-slate-700 mb-2">Seleccione la forma de retiro</p>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="forma_retiro"
                      value="Efectivo"
                      checked={formaRetiro === 'Efectivo'}
                      onChange={(e) => setFormaRetiro(e.target.value)}
                    />
                    <span>Efectivo</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="forma_retiro"
                      value="Transferencia"
                      checked={formaRetiro === 'Transferencia'}
                      onChange={(e) => setFormaRetiro(e.target.value)}
                    />
                    <span>Transferencia</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-700 mb-1">
                  Nota (opcional)
                </label>
                <textarea
                  value={nota}
                  onChange={(e) => setNota(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg"
                  rows={3}
                  maxLength={1000}
                  placeholder="Ejemplo: Retiro por problema familiar"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button className="px-4 py-2 bg-slate-200 rounded-xl" onClick={() => setShowMontoModal(false)}>Cancelar</button>
                <button
                  className="px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700"
                  onClick={confirmarRetiro}
                >
                  Aplicar retiro
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Confirmación ordinaria o autorización excepcional */}
      {showConfirmModal && solicitudRetiro && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-label={solicitudRetiro.excepcion?'Autorizar retiro excepcional':'Confirmar retiro'} className="bg-white rounded-2xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="p-5 space-y-4">
              <h3 className="text-lg font-bold text-slate-900">{solicitudRetiro.excepcion?'¿Autoriza realizar el retiro?':'Confirmar retiro'}</h3>
              <p className="text-sm text-slate-600">{nombreSocio(socioSel)}</p>
              {solicitudRetiro.excepcion&&<div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 text-sm">
                El socio tiene una deuda pendiente de <strong>{fmtMoney(solicitudRetiro.deuda_esperada)}</strong>. El retiro solicitado supera el disponible ordinario y reduce la cobertura de su deuda.
              </div>}
              <div className="rounded-xl border p-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3"><span>Ahorro actual</span><strong>{fmtMoney(solicitudRetiro.ahorro_esperado)}</strong></div>
                <div className="flex justify-between gap-3"><span>Deuda pendiente</span><strong className="text-red-700">{fmtMoney(solicitudRetiro.deuda_esperada)}</strong></div>
                <div className="flex justify-between gap-3"><span>Disponible sin autorización</span><strong>{fmtMoney(Math.max(0,Number(solicitudRetiro.ahorro_esperado)-Number(solicitudRetiro.deuda_esperada)))}</strong></div>
                <div className="flex justify-between gap-3 border-t pt-2"><span>Monto del retiro</span><strong className="text-lg text-indigo-700">{fmtMoney(solicitudRetiro.monto)}</strong></div>
                <div className="flex justify-between gap-3"><span>Ahorro restante</span><strong>{fmtMoney(Number(solicitudRetiro.ahorro_esperado)-Number(solicitudRetiro.monto))}</strong></div>
                {solicitudRetiro.excepcion&&<div className="flex justify-between gap-3 text-amber-800"><span>Deuda que quedaría sin respaldo de ahorro</span><strong>{fmtMoney(Math.max(0,Number(solicitudRetiro.deuda_esperada)-Number(solicitudRetiro.ahorro_esperado)+Number(solicitudRetiro.monto)))}</strong></div>}
                <div className="flex justify-between gap-3"><span>Forma de retiro</span><strong>{solicitudRetiro.forma}</strong></div>
              </div>
              {solicitudRetiro.excepcion&&<div>
                <label htmlFor="pin-retiro" className="text-sm font-medium block mb-1">Tu PIN administrativo (6 dígitos)</label>
                <input id="pin-retiro" type="password" inputMode="numeric" autoComplete="off" maxLength={6}
                  value={pinAdmin} onChange={e=>setPinAdmin(e.target.value.replace(/\D/g,'').slice(0,6))} disabled={aplicando}
                  className="w-full border rounded-xl px-4 py-3 tracking-widest" placeholder="••••••"/>
                <p className="text-xs text-slate-500 mt-2">La autorización quedará registrada a tu nombre. La deuda no se cancela ni se reduce con este retiro.</p>
              </div>}
              {errorConfirmacion&&<p className="text-red-700 bg-red-50 p-3 rounded-xl text-sm" role="alert">{errorConfirmacion}</p>}
              {incierto&&<p className="text-amber-700 text-xs">Reintenta con la misma solicitud; el identificador impide duplicar el retiro.</p>}
              <div className="flex flex-wrap justify-end gap-3">
                <button className="px-4 py-2 bg-slate-200 rounded-xl" onClick={cerrarConfirmacion} disabled={aplicando}>{incierto?'Cerrar y revisar historial':'Cancelar'}</button>
                <button className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium"
                  onClick={aplicarRetiro} disabled={aplicando||(solicitudRetiro.excepcion&&pinAdmin.length!==6)}>
                  {aplicando?'Aplicando…':solicitudRetiro.excepcion?'Autorizar y aplicar retiro':'Confirmar retiro'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RetirosModule;
