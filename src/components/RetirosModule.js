import CompensacionAhorroModal, {CompensacionesHistorial} from './CompensacionAhorroModal';
import { authenticatedFetch as fetch, supabase } from '../supabaseClient';
import React, { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react';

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

// El valor interno es un decimal sin símbolos. La parte entera se escribe en
// pesos (5 -> $5.00, 50 -> $50.00); los centavos se editan después del punto.
const formatearMontoCaptura = (valor) => {
  if (valor === '' || valor == null) return '';
  const texto = String(valor);
  if (!/^-?\d+(?:\.\d{0,2})?$/.test(texto)) return '';
  const [entero, decimal = ''] = texto.split('.');
  return (entero.startsWith('-') ? '-$' : '$') +
    entero.replace(/^-/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + decimal.padEnd(2, '0');
};

const interpretarMontoCaptura = (entrada, cursor) => {
  const texto = entrada.replace(/[$,\s]/g, '');
  if (!texto) return { valor: '', cursor: 0 };
  if (!/^\d*\.?\d*$/.test(texto)) return null;
  const [entero, decimales = ''] = texto.split('.');
  if (!entero && !/[1-9]/.test(decimales)) {
    return { valor: '', cursor: 0 };
  }
  const pesos = (entero || '0').replace(/^0+(?=\d)/, '');
  // Límite de seguridad de representación numérica exacta en centavos.
  if (pesos.length > 13) return null;
  const valor = pesos + '.' + decimales.slice(0, 2).padEnd(2, '0');
  const formato = formatearMontoCaptura(valor);
  const puntoEntrada = entrada.indexOf('.');
  const puntoFormato = formato.indexOf('.');
  if (puntoEntrada !== -1 && cursor > puntoEntrada) {
    const nCentavos = entrada.slice(puntoEntrada + 1, cursor).replace(/\D/g, '').length;
    return { valor, cursor: puntoFormato + 1 + Math.min(2, nCentavos) };
  }
  const digitosDerecha = entrada.slice(cursor, puntoEntrada === -1 ? undefined : puntoEntrada).replace(/\D/g, '').length;
  let posicion = puntoFormato;
  let pendientes = digitosDerecha;
  while (pendientes > 0 && posicion > 1) {
    posicion--;
    if (/\d/.test(formato[posicion])) pendientes--;
  }
  return { valor, cursor: posicion };
};

const CampoMontoRetiro = ({ name, valor, onChange, required, disabled }) => {
  const inputRef = useRef(null);
  const caretRef = useRef(null);
  const display = formatearMontoCaptura(valor);
  useLayoutEffect(() => {
    if (caretRef.current != null && inputRef.current === document.activeElement) {
      inputRef.current.setSelectionRange(caretRef.current, caretRef.current);
    }
    caretRef.current = null;
  });
  const actualizar = (resultado) => {
    if (!resultado) {
      if (inputRef.current) inputRef.current.value = display;
      return;
    }
    caretRef.current = resultado.cursor;
    onChange(resultado.valor);
    // También reposicionar cuando el valor no cambió (por ejemplo, borrar una coma).
    if (resultado.valor === String(valor ?? '') && inputRef.current) {
      inputRef.current.value = display;
      inputRef.current.setSelectionRange(resultado.cursor, resultado.cursor);
    }
  };
  return (
    <input ref={inputRef} type="text" inputMode="decimal" id={name} name={name} value={display}
      autoComplete="off" required={required} disabled={disabled}
      placeholder="$0.00"
      onFocus={(e) => {
        const el = e.currentTarget;
        const punto = display.indexOf('.');
        if (punto >= 0 && el.selectionStart === display.length && el.selectionEnd === display.length) {
          el.setSelectionRange(punto, punto);
        }
      }}
      onKeyDown={(e) => {
        const el = e.currentTarget;
        if (e.key === '.' && display && el.selectionStart === el.selectionEnd) {
          e.preventDefault();
          const punto = display.indexOf('.') + 1;
          el.setSelectionRange(punto, punto + 2);
        } else if (e.key === 'Backspace' && el.selectionStart === el.selectionEnd &&
          display[el.selectionStart - 1] === '.') {
          e.preventDefault(); el.setSelectionRange(el.selectionStart - 1, el.selectionStart - 1);
        } else if (e.key === 'Delete' && el.selectionStart === el.selectionEnd &&
          display[el.selectionStart] === '.') {
          e.preventDefault(); el.setSelectionRange(el.selectionStart + 1, el.selectionStart + 1);
        }
      }}
      onChange={(e) => {
        const entrada = e.target.value;
        const cursor = e.target.selectionStart ?? entrada.length;
        // Teclados móviles pueden insertar el punto antes del que ya muestra la máscara.
        if (entrada.split('.').length === 3 && display.includes('.')) {
          const nuevoPunto = display.indexOf('.') + 1;
          e.target.value = display;
          e.target.setSelectionRange(nuevoPunto, nuevoPunto + 2);
          return;
        }
        actualizar(interpretarMontoCaptura(entrada, cursor));
      }}
      onPaste={(e) => {
        const texto = e.clipboardData.getData('text').trim();
        const a = e.currentTarget.selectionStart ?? 0;
        const b = e.currentTarget.selectionEnd ?? a;
        if (!/^(?:\$\s*)?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?$/.test(texto)) {
          e.preventDefault();
          return;
        }
        // Un importe completo pegado sustituye los ceros/formato previos.
        if (texto.includes('$') || texto.includes('.') || texto.includes(',') || a === 0 && b === display.length || !display) {
          e.preventDefault();
          const resultado = interpretarMontoCaptura(texto, texto.length);
          if (resultado) {
            const formatted = formatearMontoCaptura(resultado.valor);
            actualizar({ ...resultado, cursor: formatted.indexOf('.') < 0 ? 0 : formatted.indexOf('.') });
          }
        }
      }}
      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
    />
  );
};

function ResponsableRetiro({retiro:r}) {
  return <div>
    <p className="font-semibold text-slate-900">{r.actor_usuario==null?'Sin registro previo':(r.actor_nombre||'Nombre no registrado')+' · Admin #'+r.actor_usuario}</p>
    {r.excepcion!=null&&<p className={r.excepcion?'text-xs font-medium text-amber-700':'text-xs text-emerald-700'}>{r.excepcion?'Excepción autorizada con PIN':'Retiro ordinario'}</p>}
    {r.excepcion&&<p className="text-xs text-slate-500">Deuda: {fmtMoney(r.deuda_antes)} · Límite: {fmtMoney(r.limite_antes)}</p>}
  </div>;
}
function horaHistorial(v) {
  const d=parseDBDateToLocal(v);
  return d&&!Number.isNaN(d.getTime())?d.toLocaleTimeString('es-MX',{timeZone:'America/Mexico_City',hour:'numeric',minute:'2-digit',hour12:true}):'—';
}
function HistorialGeneral({inicial,periodos,alCerrar}) {
  const [borrador,setBorrador]=useState(inicial);
  const [filtros,setFiltros]=useState(inicial);
  const [pagina,setPagina]=useState(1);
  const [respuesta,setRespuesta]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [errorFechas,setErrorFechas]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let vigente=true;
    const ctrl=new AbortController();
    setLoading(true);setError('');setRespuesta(null);
    (async()=>{
      try{
        const {data,error}=await supabase.rpc('legacy_retiros_historial',{
          p_desde:filtros.desde||null,p_hasta:filtros.hasta||null,p_offset:(pagina-1)*20,p_limite:20
        }).abortSignal(ctrl.signal);
        if(error)throw new Error(error.message||'No se pudo consultar el historial.');
        if(!Array.isArray(data?.retiros)||data.monto==null||!Number.isFinite(Number(data.monto))||!Number.isFinite(Number(data.total)))throw new Error('Respuesta inválida del historial.');
        if(vigente){setRespuesta(data);const max=Math.max(1,Math.ceil(Number(data.total)/20));if(pagina>max)setPagina(max);}
      }catch(e){if(vigente)setError(e.message||'No se pudo consultar el historial.');}
      finally{if(vigente)setLoading(false);}
    })();
    return()=>{vigente=false;ctrl.abort();};
  },[filtros,pagina,revision]);
  const aplicar=(f)=>{
    if(f.desde&&f.hasta&&f.desde>f.hasta){setErrorFechas('La fecha inicial no puede ser posterior a la final.');return;}
    setErrorFechas('');setBorrador({...f});setFiltros({...f});setPagina(1);
  };
  const paginas=Math.max(1,Math.ceil(Number(respuesta?.total||0)/20));
  return <div className="fixed inset-0 bg-slate-900/60 z-[70] flex items-center justify-center p-2 md:p-5" role="presentation">
    <section role="dialog" aria-modal="true" aria-label="Historial de retiros" className="bg-white w-full max-w-6xl max-h-[94vh] overflow-y-auto rounded-2xl shadow-2xl">
      <header className="flex items-start justify-between gap-3 p-4 md:p-5 border-b">
        <div><h2 className="text-lg md:text-xl font-bold text-slate-900">Historial de retiros</h2><p className="text-sm text-slate-500">Todos los socios · consulta por fecha o rango.</p></div>
        <button type="button" onClick={alCerrar} className="px-3 py-2 border rounded-xl text-sm">Cerrar</button>
      </header>
      <div className="p-4 md:p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {['dia','semana','mes'].map((k,i)=>{
            const p=periodos?.[k];return <button key={k} disabled={!p} type="button"
              className="px-3 py-2 border rounded-lg text-sm hover:bg-slate-50 disabled:opacity-40"
              onClick={()=>aplicar({desde:p.desde,hasta:p.hasta})}>{['Hoy','Esta semana','Este mes'][i]}</button>;
          })}
          <button type="button" className="px-3 py-2 border rounded-lg text-sm hover:bg-slate-50" onClick={()=>aplicar({desde:'',hasta:''})}>Todas las fechas</button>
        </div>
        <form onSubmit={e=>{e.preventDefault();aplicar(borrador);}} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="space-y-1 text-sm font-medium text-slate-700">Desde
            <input type="date" value={borrador.desde} onChange={e=>setBorrador(f=>({...f,desde:e.target.value}))} className="block w-full px-3 py-2 border rounded-xl bg-white"/>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">Hasta
            <input type="date" value={borrador.hasta} onChange={e=>setBorrador(f=>({...f,hasta:e.target.value}))} className="block w-full px-3 py-2 border rounded-xl bg-white"/>
          </label>
          <button type="submit" className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700">Buscar retiros</button>
        </form>
        {errorFechas&&<p className="text-sm text-red-700" role="alert">{errorFechas}</p>}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs text-emerald-800">Total del periodo consultado</p>
            <p className="text-xl font-bold text-emerald-800 tabular-nums">{loading?'…':respuesta?fmtMoney(respuesta.monto):'—'}</p></div>
          <div className="text-sm text-emerald-900">{respuesta?Number(respuesta.total)+' retiro(s)':'—'}<p className="text-xs">{filtros.desde||'Inicio'} — {filtros.hasta||'Sin fecha final'}</p></div>
        </div>
        {loading?<p className="p-4 text-center text-slate-500">Cargando historial…</p>:error?<p className="text-sm text-red-700 p-3 bg-red-50 rounded-lg" role="alert">{error} <button type="button" className="underline ml-2" onClick={()=>setRevision(v=>v+1)}>Reintentar</button></p>:respuesta?.retiros.length===0?<p className="p-4 text-center text-slate-500">No se encontraron retiros en este periodo.</p>:respuesta&&<>
          <div className="overflow-x-auto hidden md:block">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50"><tr>{['Fecha / folio','Socio','Monto retirado','Forma de retiro','Registrado por / autorización','Nota'].map(h=><th key={h} className="px-3 py-3 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>{respuesta.retiros.map(r=><tr key={r.id_retiro} className="border-b border-slate-100">
                <td className="px-3 py-3 whitespace-nowrap">{fmtFechaLarga(r.fecha_retiro)}<p className="text-xs text-slate-500">#{r.id_retiro} · {horaHistorial(r.fecha_hora)}</p></td>
                <td className="px-3 py-3 min-w-[150px]"><p className="font-medium">{r.socio_nombre}</p><p className="text-xs text-slate-500">Socio #{r.id_socio}</p></td>
                <td className="px-3 py-3 font-semibold text-blue-700 tabular-nums">{fmtMoney(r.monto_retirado)}</td>
                <td className="px-3 py-3">{r.forma_retiro||'—'}</td>
                <td className="px-3 py-3 min-w-[170px]"><ResponsableRetiro retiro={r}/></td>
                <td className="px-3 py-3 min-w-[120px] break-words">{r.nota||'—'}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="md:hidden space-y-3">{respuesta.retiros.map(r=><article key={r.id_retiro} className="rounded-xl border border-slate-200 p-3 text-sm space-y-2">
            <div className="flex justify-between gap-2"><div><p className="font-semibold">{r.socio_nombre}</p><p className="text-xs text-slate-500">Socio #{r.id_socio} · Retiro #{r.id_retiro}</p></div><strong className="text-blue-700 text-base">{fmtMoney(r.monto_retirado)}</strong></div>
            <p>{fmtFechaLarga(r.fecha_retiro)} · {horaHistorial(r.fecha_hora)} · {r.forma_retiro||'—'}</p>
            <div className="border-t pt-2"><p className="text-xs text-slate-500">Registrado por</p><ResponsableRetiro retiro={r}/></div>
            {r.nota&&<p className="text-xs text-slate-600 break-words">{r.nota}</p>}
          </article>)}</div>
          <div className="flex flex-wrap gap-3 justify-between items-center text-sm text-slate-600">
            <span>{Number(respuesta.total)} registros · Página {pagina} de {paginas}</span>
            <div className="flex gap-2">
              <button type="button" disabled={pagina<=1||loading} className="px-3 py-2 border rounded-lg disabled:opacity-40" onClick={()=>setPagina(v=>v-1)}>Anterior</button>
              <button type="button" disabled={pagina>=paginas||loading} className="px-3 py-2 border rounded-lg disabled:opacity-40" onClick={()=>setPagina(v=>v+1)}>Siguiente</button>
            </div>
          </div>
        </>}
      </div>
    </section>
  </div>;
}

const RetirosModule = () => {
  // --------- tarjetas superiores ----------
  const [periodos, setPeriodos] = useState(null);
  const [historialGlobal, setHistorialGlobal] = useState(null);
  const [loadingTop, setLoadingTop] = useState(true);

  // --------- búsqueda de socio ----------
  const [term, setTerm] = useState('');
  const [sugs, setSugs] = useState([]);
  const [socioSel, setSocioSel] = useState(null);
  const [showComp,setShowComp]=useState(false);
  const [showHistComp,setShowHistComp]=useState(false);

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
  const cargarPeriodos = async () => {
    setLoadingTop(true);setErrorTop('');
    try {
      const {data,error}=await supabase.rpc('legacy_retiros_periodos');
      if(error)throw new Error(error.message||'No se pudieron consultar los acumulados.');
      if(!data||!['dia','semana','mes'].every(k=>data[k]&&data[k].monto!=null&&Number.isFinite(Number(data[k].monto))&&Number.isFinite(Number(data[k].cantidad))&&data[k].desde&&data[k].hasta))
        throw new Error('No se pudieron verificar los acumulados.');
      setPeriodos(data);
    }catch(e){setPeriodos(null);setErrorTop(e.message);}finally{setLoadingTop(false);}
  };
  useEffect(()=>{cargarPeriodos();},[]);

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
      await Promise.all([cargarDetalle(datos.id_socio),cargarPeriodos()]);
      warn('Retiro aplicado correctamente. Folio #'+r.id_retiro);
    }catch(e){
      setPinAdmin('');setErrorConfirmacion(e.message||'No se pudo aplicar el retiro.');
    }finally{aplicandoRef.current=false;setAplicando(false);}
  };
  
  // =================== render ===================
  return (
    <div className="p-6 space-y-6">
      {/* Título y tarjeta superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Retiros</h2>
          <p className="text-slate-600">Gestiona retiros sobre los ahorros de los socios</p>
        </div>
        <button type="button" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
          onClick={()=>setHistorialGlobal({desde:periodos?.mes?.desde||'',hasta:periodos?.mes?.hasta||''})}>📅 Historial de retiros</button>
      </div>

      {showComp&&socioSel&&<CompensacionAhorroModal socio={socioSel} alCerrar={()=>setShowComp(false)} alAplicar={()=>cargarDetalle(socioSel.id_socio)}/>}
      {showHistComp&&<CompensacionesHistorial socioId={socioSel?.id_socio??null} alCerrar={()=>setShowHistComp(false)}/>}
      {/* Acumulados generales de todos los socios */}
      {errorTop&&<div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 flex flex-wrap justify-between gap-2">
        <span>{errorTop}</span><button type="button" className="font-semibold underline" onClick={cargarPeriodos}>Reintentar</button>
      </div>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {id:'dia',titulo:'Retiros del día',icono:'🏧',color:'text-blue-700',fondo:'bg-blue-100'},
          {id:'semana',titulo:'Retiros de la semana',icono:'📅',color:'text-emerald-700',fondo:'bg-emerald-100'},
          {id:'mes',titulo:'Retiros del mes',icono:'🗓️',color:'text-indigo-700',fondo:'bg-indigo-100'}
        ].map(item=>{
          const p=periodos?.[item.id];
          return <button type="button" key={item.id} disabled={loadingTop||!p}
            className="bg-white text-left rounded-2xl border border-slate-200 p-5 hover:shadow-md hover:border-slate-300 transition disabled:opacity-70"
            onClick={()=>setHistorialGlobal({desde:p.desde,hasta:p.hasta})}>
            <div className="flex items-center gap-3">
              <div className={'w-10 h-10 shrink-0 rounded-xl flex items-center justify-center '+item.fondo}>{item.icono}</div>
              <div className="min-w-0">
                <h3 className="font-semibold text-slate-900">{item.titulo}</h3>
                <p className={'text-2xl font-bold tabular-nums '+item.color}>{loadingTop?'…':p?fmtMoney(p.monto):'—'}</p>
                <p className="text-sm text-slate-600">{p&&!loadingTop?Number(p.cantidad)+' retiro(s)':' '}</p>
              </div>
            </div>
            {p&&!loadingTop&&<div className="flex flex-wrap items-center justify-between gap-2 mt-3 border-t border-slate-100 pt-2 text-xs">
              <span className="text-slate-500">{p.desde===p.hasta?fmtFechaLarga(p.desde):p.desde.split('-').reverse().join('/')+' – '+p.hasta.split('-').reverse().join('/')}</span>
              <span className={'font-semibold '+item.color}>Ver retiros →</span>
            </div>}
          </button>;
        })}
      </div>
      {historialGlobal&&<HistorialGeneral inicial={historialGlobal} periodos={periodos}
        alCerrar={()=>setHistorialGlobal(null)}/>}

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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-slate-900">
              {socioSel.nombre} {socioSel.apellido_paterno} {socioSel.apellido_materno} — ID {socioSel.id_socio}
            </h3>
            <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!finanzasListas || aplicando || ahorroTotal<=0 || deudaPendiente<=0} className="px-4 py-2 bg-emerald-600 text-white rounded-xl disabled:opacity-40" onClick={()=>setShowComp(true)}>Aplicar ahorro a deuda</button>
            <button type="button" onClick={()=>setShowHistComp(true)} className="px-3 py-2 border rounded-xl">Ver compensaciones</button>
            <button
              className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed"
              onClick={abrirResumen}
              disabled={!finanzasListas || aplicando}
            >
              Realizar retiro
            </button>
            </div>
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
            <p className="text-xs text-slate-500">Registrado por</p>
            <p className="text-sm font-semibold text-slate-900">{r.actor_usuario==null?'Sin registro previo':(r.actor_nombre||'Nombre no registrado')+' · Admin #'+r.actor_usuario}</p>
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

          <th className="text-left py-2 px-3">Registrado por / autorización</th>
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
                <p className="font-medium">{r.actor_usuario==null?'Sin registro previo':(r.actor_nombre||'Nombre no registrado')+' · Admin #'+r.actor_usuario}</p>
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
                <label htmlFor="monto-retiro" className="block text-sm text-slate-700 mb-1">Monto (sin autorización: {fmtMoney(disponible)})</label>
                <CampoMontoRetiro name="monto-retiro" valor={montoRetiro} onChange={setMontoRetiro} />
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
