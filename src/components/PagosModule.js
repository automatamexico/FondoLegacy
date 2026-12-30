import { useResponsablesMovimientos } from '../utils/responsablesMovimientos';
import { numeroPrestamoVisible } from '../utils/numeroPrestamoVisible';
import SaldoPrestamo, { CAMPOS_PRESTAMO_SALDO, calcularSaldoActual, agruparSaldosPrestamos, leerFilasSaldoPrestamos, leerPrestamosSaldoSocio } from './SaldoPrestamo';
import EstadoOrigenPago from './EstadoOrigenPago';
import { cargarFoliosPagos, leerPagosCompletos, esCompensacionPago, origenPago, nombreCuota, ordenarRealizados, pagoRealizado } from '../utils/foliosPagos';
import CompensacionAhorroModal, {etiquetaPago} from './CompensacionAhorroModal';
import { authenticatedFetch as fetch } from '../supabaseClient';
// src/components/PagosModule.js
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import DistribuirPagoIntereses, { calcularBasePago, registrarPagoDistribuido } from './DistribuirPagoIntereses';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

const textoMayusculas = (valor = '') =>
  String(valor || '').trim().toUpperCase();

function fmtMoney(n) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(n || 0));
}
function toDateInput(d) {
  if (!d) return '';
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
// Genera 'YYYY-MM-DDTHH:MM:SS' en HORA LOCAL (sin 'Z' ni zona)
function localPlainDateTime() {
  const d = new Date();
  const y = d.getFullYear();
  const M = String(d.getMonth() + 1).padStart(2, '0');
  const D = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${M}-${D}T${h}:${m}:${s}`;
}
const MONTHS = [
  'Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'
];

function fmtLongDate(s) {
  if (!s) return '';

  let d;

  if (typeof s === 'string' && s.length <= 10) {
    d = new Date(`${s}T00:00:00`);
  } else {
    d = new Date(s);
  }

  return d.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

function fmtFechaHoraLarga(valor) {
  if (!valor) return '';

  const d = new Date(valor);

  const fecha = d.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const hora = d.toLocaleTimeString('es-MX', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });

  return (
    fecha.charAt(0).toUpperCase() +
    fecha.slice(1) +
    ', ' +
    hora
  );
}

function fmt12h(valor) {
  if (!valor) return '';

  return fmtFechaHoraLarga(valor);
}

// Los mismos datos determinan la cifra de cada tarjeta y su listado de detalle.
const TARJETAS_PAGOS = {
  pendientes: { titulo: 'Pendientes del día', pagado: false },
  proximos: { titulo: 'Próximos pagos (siguientes 3 días)', pagado: false },
  recibidos: { titulo: 'Total recibido hoy', pagado: true },
  vencidos: { titulo: 'Pagos vencidos', pagado: false },
};
const tarjetasVacias = () => ({ pendientes: [], proximos: [], recibidos: [], vencidos: [] });
function filtrosTarjetasPagos(now = new Date()) {
  const hoy = toDateInput(now);
  const manana = toDateInput(new Date(now.getFullYear(), now.getMonth(), now.getDate()+1));
  const hasta = toDateInput(new Date(now.getFullYear(), now.getMonth(), now.getDate()+3));
  return {
    pendientes: [['fecha_programada','eq.'+hoy],['estatus','eq.pendiente']],
    proximos: [['fecha_programada','gte.'+manana],['fecha_programada','lte.'+hasta],['estatus','eq.pendiente']],
    recibidos: [['fecha_pago','eq.'+hoy],['estatus','eq.pagado'],['or','(forma_pago.is.null,forma_pago.neq.Saldo de ahorro)']],
    vencidos: [['fecha_programada','lt.'+hoy],['estatus','eq.pendiente']],
  };
}
async function leerJSONPagos(url, signal) {
  const r = await fetch(url, { headers: { apikey: SUPABASE_ANON_KEY }, signal, cache:'no-store' });
  if (!r.ok) throw new Error('No se pudo consultar el listado de pagos.');
  const data = await r.json();
  if (!Array.isArray(data)) throw new Error('Respuesta inválida al consultar pagos.');
  return data;
}
async function cargarFilasTarjeta(filtros, signal) {
  const filas = [];
  let ultimo = null;
  // Recorrer por ID, sin confiar en el límite de resultados del API ni sumar sólo la primera página.
  // Se conserva el mismo filtro de fecha/estatus en cada consulta.
  for (;;) {
    const params = new URLSearchParams([
      ...filtros,
      ['select','id_pago,id_prestamo,id_socio,numero_pago,clase_pago,interes_programado,compensacion_id,fecha_programada,fecha_pago,fecha_hora_pago,monto_pago,monto_pagado,interes_pagado,capital_pagado,forma_pago,estatus'],
      ['order','id_pago.asc'], ['limit','500'],
    ]);
    if (ultimo !== null) params.append('id_pago','gt.'+ultimo);
    const pagina = await leerJSONPagos(SUPABASE_URL+'/rest/v1/pagos_prestamos?'+params, signal);
    if (!pagina.length) break;
    filas.push(...pagina);
    const siguiente = pagina[pagina.length-1].id_pago;
    if (siguiente == null || String(siguiente) === String(ultimo)) throw new Error('No se pudo completar la consulta paginada.');
    ultimo = siguiente;
  }
  return filas.sort((a,b) => String(a.fecha_programada || '').localeCompare(String(b.fecha_programada || '')) || Number(a.id_pago)-Number(b.id_pago));
}
async function cargarTarjetasPagos(signal) {
  const filtros = filtrosTarjetasPagos();
  const resultados = await Promise.all(Object.entries(filtros).map(async ([clave, f]) => [clave, await cargarFilasTarjeta(f, signal)]));
  return Object.fromEntries(resultados);
}
async function consultarIdsPagos(tabla, campo, ids, select, signal) {
  const valores = [...new Set(ids.filter(x => x != null).map(String))];
  if (valores.some(x => !/^\d+$/.test(x))) throw new Error('Identificador inválido al consultar pagos.');
  const filas = [];
  for (let i=0; i<valores.length; i+=100) {
    const params = new URLSearchParams({ [campo]:'in.('+valores.slice(i,i+100).join(',')+')',select });
    filas.push(...await leerJSONPagos(SUPABASE_URL+'/rest/v1/'+tabla+'?'+params, signal));
  }
  return filas;
}
async function enriquecerTarjetaPagos(pagos, signal) {
  const prestamos = await consultarIdsPagos('prestamos','id_prestamo',pagos.map(p=>p.id_prestamo),
    'id_prestamo,id_socio,numero_prestamo_socio,monto_solicitado,numero_plazos,interes,tipo_plazo,estatus',signal);
  const prestamosMap = new Map(prestamos.map(p=>[String(p.id_prestamo),p]));
  const socios = await consultarIdsPagos('socios','id_socio',
    pagos.map(p=>p.id_socio ?? prestamosMap.get(String(p.id_prestamo))?.id_socio),
    'id_socio,nombre,apellido_paterno,apellido_materno,telefono,email',signal);
  const sociosMap = new Map(socios.map(s=>[String(s.id_socio),s]));
  return pagos.map(pago => {
    const prestamo = prestamosMap.get(String(pago.id_prestamo)) || null;
    const id_socio = pago.id_socio ?? prestamo?.id_socio ?? null;
    return { ...pago, id_socio, prestamo, socio:sociosMap.get(String(id_socio)) || null };
  });
}
const nombreSocioTarjeta = (pago) => pago.socio
  ? [pago.socio.nombre,pago.socio.apellido_paterno,pago.socio.apellido_materno].filter(Boolean).join(' ')
  : 'Socio no localizado';
const sumaTarjeta = (filas, pagado) => filas.reduce((s,p)=>s+Math.round(Number((pagado?p.monto_pagado:p.monto_pago)||0)*100),0)/100;

const DetalleTarjetaPagos = ({ tipo, filas, cargando, error, cerrar, esAdmin }) => {
  const tarjeta = TARJETAS_PAGOS[tipo];
  const responsableTarjeta = useResponsablesMovimientos('pago', esAdmin && tarjeta.pagado ? filas.map(p => p.id_pago) : []);
  return (
    <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label={tarjeta.titulo}>
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="sticky top-0 z-10 bg-white border-b p-4 flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="text-lg font-bold text-slate-900">{tarjeta.titulo}</h3>
            {!cargando && !error && <p className="text-sm text-slate-600">{filas.length} pagos · {fmtMoney(sumaTarjeta(filas,tarjeta.pagado))}</p>}
          </div>
          <button type="button" onClick={cerrar} className="bg-slate-100 rounded-lg px-4 py-2">Cerrar</button>
        </div>
        <div className="p-4">
          {cargando && <p className="text-slate-500">Cargando listado...</p>}
          {error && <p role="alert" className="text-red-600">{error}</p>}
          {!cargando && !error && !filas.length && <p className="text-slate-500">No hay pagos para esta tarjeta.</p>}
          {!cargando && !error && filas.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="text-slate-700 border-b"><tr>
                  <th className="py-3 px-3">Socio</th><th className="py-3 px-3">Préstamo / pago</th>
                  <th className="py-3 px-3">{tarjeta.pagado?'Fecha de pago':'Fecha programada'}</th>
                  <th className="py-3 px-3 text-right">{tarjeta.pagado?'Monto pagado':'Monto pendiente'}</th>
                  {esAdmin && tarjeta.pagado && <th className="py-3 px-3">Registrado por</th>}
                </tr></thead>
                <tbody>{filas.map(pago=>(
                  <tr key={pago.id_pago} className="border-b border-slate-100">
                    <td className="px-3 py-3"><p className="font-medium text-slate-900">{nombreSocioTarjeta(pago)}</p><p className="text-xs text-slate-500">Socio #{pago.id_socio ?? '—'}</p></td>
                    <td className="px-3 py-3">#{numeroPrestamoVisible(pago.prestamo)} / #{etiquetaPago(pago)}</td>
                    <td className="px-3 py-3">{tarjeta.pagado
                      ? (pago.fecha_hora_pago ? fmtFechaHoraLarga(pago.fecha_hora_pago) : fmtLongDate(pago.fecha_pago))
                      : fmtLongDate(pago.fecha_programada)}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{fmtMoney(tarjeta.pagado?pago.monto_pagado:pago.monto_pago)}</td>
                    {esAdmin && tarjeta.pagado && <td className="px-3 py-3">{responsableTarjeta(pago.id_pago)}</td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const PagosModule = ({ idSocio }) => {
  // ---------- TARJETAS ----------
  const [loading, setLoading] = useState(true);
  const [dashError, setDashError] = useState(null);
  const [tarjetas, setTarjetas] = useState(tarjetasVacias);
  const cargaTarjetasRef = useRef(null);
  const [detalleTarjeta, setDetalleTarjeta] = useState(null);
  const [filasDetalleTarjeta, setFilasDetalleTarjeta] = useState([]);
  const [cargandoDetalleTarjeta, setCargandoDetalleTarjeta] = useState(false);
  const [errorDetalleTarjeta, setErrorDetalleTarjeta] = useState('');
  const detalleTarjetaRef = useRef(null);
  const pendientesHoy = tarjetas.pendientes.length;
  const proximos = tarjetas.proximos.length;
  const recibidosHoyCount = tarjetas.recibidos.length;
  const recibidosHoyMonto = sumaTarjeta(tarjetas.recibidos, true);
  const vencidos = tarjetas.vencidos.length;
  const [showVencidosModal, setShowVencidosModal] =
  useState(false);

const [pagosVencidosList, setPagosVencidosList] =
  useState([]);

const [loadingVencidos, setLoadingVencidos] =
  useState(false);

const [errorVencidos, setErrorVencidos] =
  useState('');

const [prestamoVencidoAbierto, setPrestamoVencidoAbierto] =
  useState(null);

const [detalleVencidoAbierto, setDetalleVencidoAbierto] =
  useState(null);

  const refrescarTarjetas = useCallback(async () => {
    cargaTarjetasRef.current?.abort();
    const controller = new AbortController();
    cargaTarjetasRef.current = controller;
    try {
      const datos = await cargarTarjetasPagos(controller.signal);
      if (cargaTarjetasRef.current !== controller || controller.signal.aborted) return;
      setTarjetas(datos);
      setDashError(null);
    } catch (_) {
      if (cargaTarjetasRef.current === controller && !controller.signal.aborted) {
        setDashError('No se pudieron actualizar las métricas. Vuelve a intentar.');
      }
    } finally {
      if (cargaTarjetasRef.current === controller && !controller.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    refrescarTarjetas();
    const alVolver = () => { if (!document.hidden) refrescarTarjetas(); };
    window.addEventListener('focus', alVolver);
    window.addEventListener('legacy:pago-registrado', refrescarTarjetas);
    document.addEventListener('visibilitychange', alVolver);
    const intervalo = setInterval(alVolver, 60000);
    return () => {
      cargaTarjetasRef.current?.abort();
      detalleTarjetaRef.current?.abort();
      window.removeEventListener('focus', alVolver);
      window.removeEventListener('legacy:pago-registrado', refrescarTarjetas);
      document.removeEventListener('visibilitychange', alVolver);
      clearInterval(intervalo);
    };
  }, [refrescarTarjetas]);

  const abrirDetalleTarjeta = async (tipo) => {
    detalleTarjetaRef.current?.abort();
    const controller = new AbortController();
    detalleTarjetaRef.current = controller;
    setDetalleTarjeta(tipo);
    setFilasDetalleTarjeta([]);
    setErrorDetalleTarjeta('');
    setCargandoDetalleTarjeta(true);
    try {
      const filas = await enriquecerTarjetaPagos(tarjetas[tipo], controller.signal);
      if (!controller.signal.aborted) setFilasDetalleTarjeta(filas);
    } catch (error) {
      if (!controller.signal.aborted) setErrorDetalleTarjeta(error.message || 'No se pudo consultar el listado.');
    } finally {
      if (!controller.signal.aborted) setCargandoDetalleTarjeta(false);
    }
  };
  const cerrarDetalleTarjeta = () => {
    detalleTarjetaRef.current?.abort();
    setDetalleTarjeta(null);
  };

  // ---------- BUSCAR SOCIO (solo input) + flujo ver préstamos / pago ----------
  const [buscarSocioTerm, setBuscarSocioTerm] = useState('');
  const [sugSocios, setSugSocios] = useState([]);
  const [socioSel, setSocioSel] = useState(null);
  const [comp,setComp]=useState(null);
  const buscarSocioRef = useRef(null);

  const [prestamosSocio, setPrestamosSocio] = useState([]);
  const [prestamoSel, setPrestamoSel] = useState(null);

  // Modal de pagos programados del préstamo
  const [showPagoModal, setShowPagoModal] = useState(false);
  const [pagosProgramados, setPagosProgramados] = useState([]);
  const [prestamoMeta, setPrestamoMeta] = useState(null); // {monto_solicitado, numero_plazos, interes}

  // Sub-modal: ingresar monto / forma de pago / nota  (+ multa por hoja)
  const [showMontoModal, setShowMontoModal] = useState(false);
  const [pagoTarget, setPagoTarget] = useState(null);
  const [montoIngresado, setMontoIngresado] = useState('');
  const [formaPago, setFormaPago] = useState(''); // 'Efectivo' | 'Transferencia'
  const [formaPagoError, setFormaPagoError] = useState('');

  // NUEVO: Multa por hoja
  const [multaHoja, setMultaHoja] = useState('no'); // 'si' | 'no'
  const [montoMultaHoja, setMontoMultaHoja] = useState('');

  // Nota
  const [nota, setNota] = useState('');

  // Confirmación final
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const guardandoPagoRef = useRef(false);

  // Modal ver nota
  const [showNotaModal, setShowNotaModal] = useState(false);
  const [notaTexto, setNotaTexto] = useState('');
  // Historial de pagos del socio
const [showHistorialPagosModal, setShowHistorialPagosModal] =
  useState(false);

const [historialPagosSocio, setHistorialPagosSocio] =
  useState([]);
const [saldosHistorialSocio, setSaldosHistorialSocio] = useState([]);

const [loadingHistorialPagos, setLoadingHistorialPagos] =
  useState(false);

const [errorHistorialPagos, setErrorHistorialPagos] =
  useState('');
  
const [ordenHistorial, setOrdenHistorial] = useState({
  campo: 'fecha',
  direccion: 'desc',
});
  // Identidad del operador: solo se muestra en detalles administrativos.
  const esAdminResponsables = (() => {
    try { return JSON.parse(localStorage.getItem('currentUser') || '{}')?.role === 'admin'; }
    catch { return false; }
  })();
  const responsablePago = useResponsablesMovimientos('pago', esAdminResponsables ? [
    ...(showPagoModal ? pagosProgramados.filter(p => String(p.estatus || '').toLowerCase() === 'pagado').map(p => p.id_pago) : []),
    ...(showHistorialPagosModal ? historialPagosSocio.map(p => p.id_pago) : [])
  ] : []);
  // Sugerencias de socios
  useEffect(() => {
    const run = async () => {
      const t = buscarSocioTerm.trim().toLowerCase();
      if (!t) { setSugSocios([]); return; }
      const r = await fetch(`${SUPABASE_URL}/rest/v1/socios?select=id_socio,nombre,apellido_paterno,apellido_materno`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } });
      const data = await r.json();
      const fil = data.filter(s =>
        String(s.id_socio).includes(t) ||
        `${s.nombre} ${s.apellido_paterno} ${s.apellido_materno}`.toLowerCase().includes(t)
      ).slice(0, 20);
      setSugSocios(fil);
    };
    run();
  }, [buscarSocioTerm]);

const abrirPagosVencidos = async () => {
  detalleTarjetaRef.current?.abort();
  const controller = new AbortController();
  detalleTarjetaRef.current = controller;
  setShowVencidosModal(true);
  setLoadingVencidos(true);
  setErrorVencidos('');
  setPagosVencidosList([]);
  setPrestamoVencidoAbierto(null);
  setDetalleVencidoAbierto(null);
  try {
    const filas = await enriquecerTarjetaPagos(tarjetas.vencidos, controller.signal);
    if (!controller.signal.aborted) setPagosVencidosList(filas);
  } catch (error) {
    if (!controller.signal.aborted) setErrorVencidos(error.message || 'No se pudieron cargar los pagos vencidos.');
  } finally {
    if (!controller.signal.aborted) setLoadingVencidos(false);
  }
};

 const verPrestamos = async () => {
  if (!socioSel) return;

  try {
    setPrestamosSocio([]);
    setPrestamoSel(null);

    const headers = {apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`};
    const data = await leerPrestamosSaldoSocio(fetch, SUPABASE_URL, headers, socioSel.id_socio);
    if (!data.length) {
      alert('Este socio no cuenta con préstamos actualmente.');
      return;
    }
    const filas = await leerFilasSaldoPrestamos(fetch, SUPABASE_URL, headers, data);
    const enriched = agruparSaldosPrestamos(data, filas).map(p => ({
      ...p, isLiquidado: p.cuotasSaldadas || String(p.estatus || '').toUpperCase() === 'LIQUIDADO'
    }));
    setPrestamosSocio(enriched);
  } catch (error) {
    console.error(
      'Error consultando préstamos:',
      error
    );

    alert(
      error.message ||
        'No se pudieron consultar los préstamos.'
    );
  }
};
const abrirHistorialPagosSocio = async () => {
  if (!socioSel?.id_socio) {
    alert('Primero debe seleccionar un socio.');
    return;
  }

  setShowHistorialPagosModal(true);
  setLoadingHistorialPagos(true);
  setErrorHistorialPagos('');
  setHistorialPagosSocio([]);
  setSaldosHistorialSocio([]);

  try {
    // Leer todas las cuotas para calcular deuda real por préstamo. La tabla
    // del historial sigue mostrando exclusivamente movimientos pagados.
    const headers = {apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`};
    const prestamosData = (await leerPrestamosSaldoSocio(fetch, SUPABASE_URL, headers, socioSel.id_socio))
      .sort((a,b) => String(b.fecha_solicitud || '').localeCompare(String(a.fecha_solicitud || '')) || Number(b.id_prestamo)-Number(a.id_prestamo));
    const filas = await leerFilasSaldoPrestamos(fetch, SUPABASE_URL, headers, prestamosData);
    const pagosData = (await cargarFoliosPagos(filas.filter(pagoRealizado))).sort(ordenarRealizados);
    const prestamosConSaldo = agruparSaldosPrestamos(prestamosData, filas);
    setSaldosHistorialSocio(prestamosConSaldo);
    // Refrescar los saldos de la lista visible con las mismas cifras consultadas.
    setPrestamosSocio(prev => prev.map(p => prestamosConSaldo.find(q => String(q.id_prestamo) === String(p.id_prestamo)) || p)
      .map(p => ({...p, isLiquidado: p.cuotasSaldadas || String(p.estatus || '').toUpperCase() === 'LIQUIDADO'})));

    const prestamosMap = new Map();

    prestamosData.forEach((prestamo) => {
      prestamosMap.set(
        String(prestamo.id_prestamo),
        prestamo
      );
    });

    const historialCompleto = pagosData.map((pago) => ({
      ...pago,
      prestamo:
        prestamosMap.get(String(pago.id_prestamo)) ||
        null,
    }));

    setHistorialPagosSocio(historialCompleto);
  } catch (error) {
    console.error(
      'ERROR CARGANDO HISTORIAL DE PAGOS:',
      error
    );

    setErrorHistorialPagos(
      error.message ||
        'No se pudo consultar el historial de pagos.'
    );
  } finally {
    setLoadingHistorialPagos(false);
  }
};

  const cambiarOrdenHistorial = (campo) => {
  setOrdenHistorial((ordenActual) => {
    if (ordenActual.campo === campo) {
      return {
        campo,
        direccion:
          ordenActual.direccion === 'asc'
            ? 'desc'
            : 'asc',
      };
    }

    return {
      campo,
      direccion:
        campo === 'fecha'
          ? 'desc'
          : 'asc',
    };
  });
};
  
  const abrirRealizarPago = async () => {
    if (!prestamoSel) return;
    const [filas, rmeta] = await Promise.all([
      leerPagosCompletos(fetch,
        `${SUPABASE_URL}/rest/v1/pagos_prestamos?id_prestamo=eq.${prestamoSel.id_prestamo}&select=id_pago,id_prestamo,numero_pago,clase_pago,interes_programado,compensacion_id,fecha_programada,monto_pago,fecha_pago,fecha_hora_pago,monto_pagado,interes_pagado,capital_pagado,estatus,forma_pago,nota`,
        {apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}),
      fetch(
        `${SUPABASE_URL}/rest/v1/prestamos?id_prestamo=eq.${prestamoSel.id_prestamo}&select=${CAMPOS_PRESTAMO_SALDO}`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      )
    ]);
    if (!rmeta.ok) throw new Error('No fue posible consultar los pagos de este préstamo.');
    const pagos = await cargarFoliosPagos(filas.sort((a,b)=>Number(a.numero_pago)-Number(b.numero_pago)||Number(a.id_pago)-Number(b.id_pago)));
    const metaArr = await rmeta.json();
    const meta = metaArr?.[0] || null;
    if (!meta || String(meta.id_prestamo) !== String(prestamoSel.id_prestamo)) throw new Error('No se pudo verificar el préstamo.');
    const saldoActual = calcularSaldoActual(meta, pagos);
    setPrestamoSel(prev => String(prev?.id_prestamo) === String(meta.id_prestamo) ? {...prev, ...meta, saldoActual} : prev);
    setPrestamosSocio(prev => prev.map(p => String(p.id_prestamo) === String(meta.id_prestamo)
      ? {...p, ...meta, saldoActual, isLiquidado: saldoActual.estado === 'ok' && saldoActual.total === 0} : p));

    setPrestamoMeta({...meta, saldoActual});
    setPagosProgramados(pagos);
    setShowPagoModal(true);
  };

  const onClickRealizarPagoFila = (p) => {
    setPagoTarget(p);
    setMontoIngresado(p.monto_pago || '');
    setFormaPago('');
    setFormaPagoError('');
    setNota('');
    // Inicializar NUEVO estado de multa
    setMultaHoja('no');
    setMontoMultaHoja('');
    setShowMontoModal(true);
  };

const pagarDesdeVencidos = (pago) => {
  if (!pago?.prestamo) {
    alert(
      'No se encontró la información del préstamo correspondiente.'
    );
    return;
  }

  if (!pago?.socio) {
    alert(
      'No se encontró la información del socio correspondiente.'
    );
    return;
  }

  // Preparar al socio seleccionado
  setSocioSel(pago.socio);

  // Preparar el préstamo seleccionado
  setPrestamoSel({
    ...pago.prestamo,
    id_prestamo: pago.id_prestamo,
  });

  // Preparar la información requerida
  // para calcular interés y capital
  setPrestamoMeta({
    monto_solicitado:
      pago.prestamo.monto_solicitado,
    numero_plazos:
      pago.prestamo.numero_plazos,
    interes:
      pago.prestamo.interes,
  });

  // Cerrar el modal de pagos vencidos
  setShowVencidosModal(false);
  setPrestamoVencidoAbierto(null);
  setDetalleVencidoAbierto(null);

  // Abrir el formulario normal de pago
  onClickRealizarPagoFila(pago);
};
  
  const aplicarPago = () => {
    if (!montoIngresado || Number(montoIngresado) <= 0) {
      alert('Indique un monto válido.');
      return;
    }
    if (!formaPago) {
      setFormaPagoError('debe seleccionar su forma de pago');
      return;
    }
    // Validación NUEVA: si multaHoja = 'si', se requiere monto de multa > 0
    if (multaHoja === 'si' && !(Number(montoMultaHoja) > 0)) {
      alert('Indique el monto de la multa por hoja.');
      return;
    }
    try { calcularBasePago(montoIngresado, prestamoMeta, pagoTarget); }
    catch (error) { alert(error.message); return; }
    setShowConfirm(true);
  };

  // Guardar pago (sin parciales: siempre estatus = "pagado")
  const confirmarAplicacionPago = async (distribucion) => {
    if (!pagoTarget || !prestamoMeta || !prestamoSel || guardandoPagoRef.current) return;
    guardandoPagoRef.current = true;
    setSaving(true);
    try {
      const nowLocalPlain = localPlainDateTime();
      await registrarPagoDistribuido({
        idPago: pagoTarget.id_pago,
        idPrestamo: prestamoSel.id_prestamo,
        distribucion,
        formaPago,
        nota: textoMayusculas(nota) || null,
        fechaHora: nowLocalPlain,
      });

      // NUEVO: si seleccionó "Multa por hoja = Sí", registrar en pago_multas
      if (multaHoja === 'si' && Number(montoMultaHoja) > 0 && socioSel?.id_socio) {
        try {
          const multaBody = {
            id_socio: socioSel.id_socio,
            multa_hoja: true,
            monto_multa_hoja: Number(montoMultaHoja),
            fecha_hora: nowLocalPlain
          };
          const rMulta = await fetch(`${SUPABASE_URL}/rest/v1/pago_multas`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
              Prefer: 'return=representation'
            },
            body: JSON.stringify(multaBody)
          });
          // Si falla, no bloquea el flujo de pago de préstamo
          if (!rMulta.ok) {
            console.warn('No se pudo registrar la multa por hoja.');
          }
        } catch (e) {
          console.warn('Error registrando multa por hoja:', e?.message || e);
        }
      }

      // Cerrar sub-modales y limpiar después del guardado confirmado.
      // El evento emitido por el guardado también refresca las tarjetas.
      setShowConfirm(false);
      setShowMontoModal(false);
      setPagoTarget(null);
      setMontoIngresado('');
      setFormaPago('');
      setNota('');
      setMultaHoja('no');
      setMontoMultaHoja('');
      // No conservar cifras anteriores si falla la consulta posterior al pago.
      setPrestamosSocio(prev => prev.map(p => String(p.id_prestamo) === String(prestamoSel.id_prestamo) ? {...p,saldoActual:null} : p));
      setPrestamoMeta(null);
      try { await abrirRealizarPago(); }
      catch (_) {
        setShowPagoModal(false);
        alert('Pago registrado. No fue posible refrescar el saldo; vuelve a abrir el historial.');
      }
    } catch (e) {
  console.error(
    'ERROR COMPLETO AL APLICAR PAGO:',
    e
  );

  alert(
    e.message ||
      'No se pudo registrar el pago.'
  );
} finally {
      guardandoPagoRef.current = false;
      setSaving(false);
    }
  };

  // ---------- RENDER ----------
  const pagPend = useMemo(() => pagosProgramados, [pagosProgramados]); // (se renderiza completo aquí)
  const historialPagosOrdenado = useMemo(() => {
  const lista = [...historialPagosSocio];

  lista.sort((a, b) => {
    let valorA;
    let valorB;

    if (ordenHistorial.campo === 'prestamo') {
      valorA = Number(a.prestamo?.numero_prestamo_socio || 0);
      valorB = Number(b.prestamo?.numero_prestamo_socio || 0);
    } else {
      valorA = new Date(
        a.fecha_hora_pago ||
        a.fecha_pago ||
        a.fecha_programada ||
        0
      ).getTime();

      valorB = new Date(
        b.fecha_hora_pago ||
        b.fecha_pago ||
        b.fecha_programada ||
        0
      ).getTime();
    }

    if (valorA === valorB) {
      return Number(a.numero_pago || 0) -
        Number(b.numero_pago || 0);
    }

    if (ordenHistorial.direccion === 'asc') {
      return valorA > valorB ? 1 : -1;
    }

    return valorA < valorB ? 1 : -1;
  });

  return lista;
}, [historialPagosSocio, ordenHistorial]);
const pagosVencidosAgrupados = useMemo(() => {
  const sociosMap = new Map();

  pagosVencidosList.forEach((pago) => {
    const socio = pago.socio;
    const prestamo = pago.prestamo;

    const idSocio =
      pago.id_socio ||
      prestamo?.id_socio ||
      'sin-socio';

    const socioKey = String(idSocio);

    if (!sociosMap.has(socioKey)) {
      sociosMap.set(socioKey, {
        id_socio: idSocio,
        socio,
        prestamos: new Map(),
      });
    }

    const grupoSocio = sociosMap.get(socioKey);

    const prestamoKey = String(
      pago.id_prestamo || 'sin-prestamo'
    );

    if (!grupoSocio.prestamos.has(prestamoKey)) {
      grupoSocio.prestamos.set(prestamoKey, {
        id_prestamo: pago.id_prestamo,
        prestamo,
        pagos: [],
        total_vencido: 0,
      });
    }

    const grupoPrestamo =
      grupoSocio.prestamos.get(prestamoKey);

    grupoPrestamo.pagos.push(pago);

    grupoPrestamo.total_vencido += Number(
      pago.monto_pago || 0
    );
  });

  return Array.from(sociosMap.values()).map(
    (grupoSocio) => ({
      ...grupoSocio,
      prestamos: Array.from(
        grupoSocio.prestamos.values()
      ),
    })
  );
}, [pagosVencidosList]);
  return (
    <div className="p-6 space-y-6">
      {comp&&socioSel&&<CompensacionAhorroModal socio={socioSel} prestamoInicial={comp.loan} montoInicial={comp.monto}
        alCerrar={()=>setComp(null)} alAplicar={()=>{refrescarTarjetas();setShowMontoModal(false);setShowPagoModal(false);verPrestamos();}}/>}
      {/* Encabezado y tarjetas de pagos */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Pagos</h2>
          <p className="text-slate-600">Consulta el detalle de pago de los socios</p>
        </div>
  </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <button type="button" onClick={() => abrirDetalleTarjeta('pendientes')} disabled={loading || !!dashError} className="text-left bg-white rounded-2xl border border-slate-200 p-6 hover:border-red-400 hover:shadow-md transition-all disabled:opacity-70">
          <div className="flex items-center space-x-3 mb-2">
            <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center"><span className="text-red-600">⏲️</span></div>
            <div>
              <h3 className="font-semibold text-slate-900">Pendientes del día</h3>
              <p className="text-2xl font-bold text-red-600">{loading || dashError ? '—' : pendientesHoy}</p>
              {dashError && <p className="text-xs text-red-500">{dashError}</p>}
            </div>
          </div>
          <p className="text-xs text-slate-600 mt-1">Clic para consultar</p>
        </button>

        <button type="button" onClick={() => abrirDetalleTarjeta('proximos')} disabled={loading || !!dashError} className="text-left bg-white rounded-2xl border border-slate-200 p-6 hover:border-yellow-400 hover:shadow-md transition-all disabled:opacity-70">
          <div className="flex items-center space-x-3 mb-2">
            <div className="w-10 h-10 bg-yellow-100 rounded-xl flex items-center justify-center"><span className="text-yellow-600">📅</span></div>
            <div>
              <h3 className="font-semibold text-slate-900">Próximos pagos</h3>
              <p className="text-xs text-slate-500">Siguientes 3 días</p>
              <p className="text-2xl font-bold text-yellow-600">{loading || dashError ? '—' : proximos}</p>
            </div>
          </div>
          <p className="text-xs text-slate-600 mt-1">Clic para consultar</p>
        </button>

        <button type="button" onClick={() => abrirDetalleTarjeta('recibidos')} disabled={loading || !!dashError} className="text-left bg-white rounded-2xl border border-slate-200 p-6 hover:border-green-400 hover:shadow-md transition-all disabled:opacity-70">
          <div className="flex items-center space-x-3 mb-2">
            <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center"><span className="text-green-600">💵</span></div>
            <div>
              <h3 className="font-semibold text-slate-900">Total recibido hoy</h3>
              <p className="text-xs text-slate-500">Sin compensaciones de ahorro</p>
              <p className="text-2xl font-bold text-green-600">{loading || dashError ? '—' : fmtMoney(recibidosHoyMonto)}</p>
              <p className="text-sm text-slate-600">{loading || dashError ? '—' : recibidosHoyCount} pagos</p>
            </div>
          </div>
          <p className="text-xs text-slate-600 mt-1">Clic para consultar</p>
        </button>

      <button
  type="button"
  onClick={abrirPagosVencidos}
  disabled={loading || !!dashError}
  className="
    w-full
    text-left
    bg-white
    rounded-2xl
    border
    border-slate-200
    p-6
    hover:border-purple-400
    hover:shadow-md
    transition-all
    cursor-pointer
  "
>
  <div className="flex items-center space-x-3 mb-2">
    <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
      <span className="text-purple-600">
        ⏰
      </span>
    </div>

    <div>
      <h3 className="font-semibold text-slate-900">
        Pagos vencidos
      </h3>

      <p className="text-2xl font-bold text-purple-600">
        {loading || dashError ? '—' : vencidos}
      </p>

      <p className="text-xs text-purple-600 mt-1">
        Clic para consultar
      </p>
    </div>
  </div>
</button>
      </div>

      {dashError && <button type="button" onClick={refrescarTarjetas} className="text-sm text-blue-700 underline">Reintentar métricas</button>}
      {detalleTarjeta && <DetalleTarjetaPagos tipo={detalleTarjeta} filas={filasDetalleTarjeta} esAdmin={esAdminResponsables}
        cargando={cargandoDetalleTarjeta} error={errorDetalleTarjeta} cerrar={cerrarDetalleTarjeta} />}
      {/* === BUSCAR SOCIO (solo input + flujo Prestamos/Pago) === */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <h3 className="text-lg font-semibold text-slate-900 mb-3">Buscar Socio</h3>

        <div className="grid grid-cols-1 md:grid-cols-1 gap-3 items-center">
          <input
               ref={buscarSocioRef}
            type="text"
            className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            placeholder="ID o Nombre completo…"
            value={buscarSocioTerm}
            onChange={(e) => { setBuscarSocioTerm(e.target.value); setSocioSel(null); setPrestamosSocio([]); setPrestamoSel(null); }}
          />
        </div>

        {sugSocios.length > 0 && (
          <div className="mt-3 space-y-2">
            {sugSocios.map(s => (
              <div key={s.id_socio} className="p-2 bg-slate-50 rounded-lg flex justify-between">
                <span>ID: {s.id_socio} — {s.nombre} {s.apellido_paterno} {s.apellido_materno}</span>
                <button
                  className="px-3 py-1 bg-emerald-600 text-white rounded-lg"
                  onClick={() => {
                    setSocioSel(s);
                    setBuscarSocioTerm(`ID: ${s.id_socio} — ${s.nombre} ${s.apellido_paterno} ${s.apellido_materno}`);
                    setSugSocios([]);
                    setPrestamosSocio([]);
                    setPrestamoSel(null);
                  }}
                >
                  Seleccionar
                </button>
              </div>
            ))}
          </div>
        )}

       <div className="mt-4 flex flex-col sm:flex-row gap-3">
  <button
    type="button"
    className={`w-full sm:w-auto px-4 py-2 rounded-xl text-white ${
      socioSel
        ? 'bg-blue-600 hover:bg-blue-700'
        : 'bg-slate-400 cursor-not-allowed'
    }`}
    disabled={!socioSel}
    onClick={verPrestamos}
  >
    Ver Préstamos
  </button>
  <button type="button" disabled={!socioSel} onClick={()=>setComp({loan:prestamoSel?.id_prestamo})} className="px-4 py-2 rounded-xl bg-teal-700 text-white disabled:opacity-40">Aplicar ahorro a deuda</button>

  <button
    type="button"
    className={`w-full sm:w-auto px-4 py-2 rounded-xl text-white ${
      socioSel
        ? 'bg-purple-600 hover:bg-purple-700'
        : 'bg-slate-400 cursor-not-allowed'
    }`}
    disabled={!socioSel}
    onClick={abrirHistorialPagosSocio}
  >
    Ver Historial de Pagos
  </button>
</div>

        {prestamosSocio.length > 0 && (
          <div className="mt-4">
            <h4 className="font-semibold text-slate-900 mb-2">Préstamos de {socioSel?.nombre} {socioSel?.apellido_paterno}</h4>
            <div className="space-y-2">
              {prestamosSocio.map(p => (
                <label key={p.id_prestamo} className="block p-3 bg-slate-50 rounded-lg border cursor-pointer">
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="radio"
                      name="prestamoSel"
                      checked={prestamoSel?.id_prestamo === p.id_prestamo}
                      onChange={() => setPrestamoSel(p)}
                    />
                    <span className="font-medium">
                      Préstamo #{numeroPrestamoVisible(p)} — {fmtMoney(p.monto_solicitado)} — {p.tipo_plazo} — {p.numero_plazos} plazos — Tasa {p.interes}%
                    </span>
                    {/* === NUEVO: Leyenda si está liquidado === */}
                    {p.isLiquidado && (
                      <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-700">
                        Préstamo Liquidado
                      </span>
                    )}
                  </div>
                  <div className="pl-7"><SaldoPrestamo saldo={p.saldoActual} compacto /></div>
                </label>
              ))}
            </div>

           <div className="mt-4 flex flex-col sm:flex-row gap-3">
  <button
    type="button"
    className={`w-full sm:w-auto px-4 py-2 rounded-xl text-white ${
      prestamoSel
        ? 'bg-emerald-600 hover:bg-emerald-700'
        : 'bg-slate-400 cursor-not-allowed'
    }`}
    disabled={!prestamoSel}
    onClick={()=>abrirRealizarPago().catch(e=>alert(e.message))}
  >
    Realizar pago
  </button>

  <button
    type="button"
    className="w-full sm:w-auto px-4 py-2 rounded-xl text-white bg-purple-600 hover:bg-purple-700"
    onClick={abrirHistorialPagosSocio}
  >
    Ver Historial de Pagos
  </button>
</div>
          </div>
        )}
      </div>

{/* MODAL: PAGOS VENCIDOS AGRUPADOS */}
{showVencidosModal && (
  <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-3 md:p-4">
    <div className="bg-white rounded-2xl shadow-xl w-full max-w-6xl max-h-[94vh] md:max-h-[90vh] overflow-hidden">
      {/* Encabezado */}
      <div className="flex items-center justify-between gap-3 p-4 md:p-5 border-b border-slate-200">
        <div>
          <h3 className="text-lg md:text-xl font-bold text-slate-900">
            Pagos vencidos
          </h3>

          <p className="text-sm text-slate-600">
            {pagosVencidosList.length}{' '}
            pago(s) vencido(s) de{' '}
            {pagosVencidosAgrupados.length}{' '}
            socio(s)
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowVencidosModal(false);
            setPrestamoVencidoAbierto(null);
            setDetalleVencidoAbierto(null);
          }}
          className="shrink-0 px-3 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
        >
          Cerrar
        </button>
      </div>

      {/* Contenido */}
      <div className="p-3 md:p-5 max-h-[82vh] md:max-h-[78vh] overflow-y-auto">
        {loadingVencidos && (
          <p className="text-center text-slate-600 py-8">
            Cargando pagos vencidos...
          </p>
        )}

        {!loadingVencidos && errorVencidos && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4">
            {errorVencidos}
          </div>
        )}

        {!loadingVencidos &&
          !errorVencidos &&
          pagosVencidosAgrupados.length === 0 && (
            <p className="text-center text-slate-600 py-8">
              No existen pagos vencidos.
            </p>
          )}

        {!loadingVencidos &&
          !errorVencidos &&
          pagosVencidosAgrupados.length > 0 && (
            <div className="space-y-4">
              {pagosVencidosAgrupados.map(
                (grupoSocio) => {
                  const socio = grupoSocio.socio;

                  const nombreCompleto = socio
                    ? `${socio.nombre || ''} ${
                        socio.apellido_paterno || ''
                      } ${
                        socio.apellido_materno || ''
                      }`.trim()
                    : 'SOCIO NO IDENTIFICADO';

                  const totalSocio =
                    grupoSocio.prestamos.reduce(
                      (suma, prestamo) =>
                        suma +
                        Number(
                          prestamo.total_vencido || 0
                        ),
                      0
                    );

                  return (
                    <div
                      key={String(
                        grupoSocio.id_socio
                      )}
                      className="border border-slate-200 rounded-2xl overflow-hidden bg-white"
                    >
                      {/* Cabecera del socio */}
                      <div className="p-4 bg-slate-50 border-b border-slate-200">
                        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                          <div>
                            <p className="text-xs font-medium text-slate-500">
                              SOCIO
                            </p>

                            <h4 className="text-base md:text-lg font-bold text-slate-900">
                              {nombreCompleto}
                            </h4>

                            <p className="text-sm text-slate-500">
                              ID:{' '}
                              {grupoSocio.id_socio ||
                                '—'}
                            </p>
                          </div>

                          <div className="md:text-right">
                            <p className="text-xs text-slate-500">
                              Total vencido
                            </p>

                            <p className="text-xl font-bold text-red-600">
                              {fmtMoney(totalSocio)}
                            </p>

                            <p className="text-xs text-slate-500">
                              {
                                grupoSocio.prestamos
                                  .length
                              }{' '}
                              préstamo(s)
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Préstamos del socio */}
                      <div className="p-3 md:p-4 space-y-3">
                        {grupoSocio.prestamos.map(
                          (grupoPrestamo) => {
                            const clavePrestamo =
                              `${grupoSocio.id_socio}-${grupoPrestamo.id_prestamo}`;

                            const abierto =
                              prestamoVencidoAbierto ===
                              clavePrestamo;

                            return (
                              <div
                                key={clavePrestamo}
                                className="border border-slate-200 rounded-xl overflow-hidden"
                              >
                                {/* Resumen del préstamo */}
                                <div className="p-3 md:p-4">
                                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                                    <div>
                                      <p className="text-xs text-slate-500">
                                        Préstamo
                                      </p>

                                      <p className="font-bold text-slate-900">
                                        #
                                        {
                                          numeroPrestamoVisible(grupoPrestamo.prestamo)
                                        }
                                      </p>

                                      <p className="text-sm text-slate-600">
                                        {
                                          grupoPrestamo
                                            .pagos.length
                                        }{' '}
                                        pago(s) vencido(s)
                                      </p>
                                    </div>

                                    <div className="flex flex-col md:flex-row md:items-center gap-3">
                                      <div className="md:text-right">
                                        <p className="text-xs text-slate-500">
                                          Total pendiente
                                        </p>

                                        <p className="font-bold text-purple-600">
                                          {fmtMoney(
                                            grupoPrestamo.total_vencido
                                          )}
                                        </p>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPrestamoVencidoAbierto(
                                            abierto
                                              ? null
                                              : clavePrestamo
                                          );

                                          setDetalleVencidoAbierto(
                                            null
                                          );
                                        }}
                                        className="w-full md:w-auto px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700"
                                      >
                                        {abierto
                                          ? 'Ocultar pagos'
                                          : 'Ver pagos'}
                                      </button>
                                    </div>
                                  </div>
                                </div>

                                {/* Pagos vencidos del préstamo */}
                                {abierto && (
                                  <div className="border-t border-slate-200 bg-purple-50/40 p-3 md:p-4">
                                    {/* Aplicación móvil */}
                                    <div className="md:hidden space-y-3">
                                      {grupoPrestamo.pagos.map(
                                        (pago) => {
                                          const detalleAbierto =
                                            detalleVencidoAbierto ===
                                            pago.id_pago;

                                          return (
                                            <div
                                              key={
                                                pago.id_pago
                                              }
                                              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                                            >
                                              <div className="flex items-center justify-between gap-3">
                                                <div>
                                                  <p className="text-xs text-slate-500">
                                                    Número de pago
                                                  </p>

                                                  <p className="font-bold text-slate-900">
                                                    #
                                                    {
                                                      pago.numero_pago
                                                    }
                                                  </p>
                                                </div>

                                                <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                                                  Vencido
                                                </span>
                                              </div>

                                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                  <p className="text-xs text-slate-500">
                                                    Fecha
                                                  </p>

                                                  <p className="font-medium text-red-600">
                                                    {fmtLongDate(
                                                      pago.fecha_programada
                                                    )}
                                                  </p>
                                                </div>

                                                <div>
                                                  <p className="text-xs text-slate-500">
                                                    Monto
                                                  </p>

                                                  <p className="font-bold text-purple-600">
                                                    {fmtMoney(
                                                      pago.monto_pago
                                                    )}
                                                  </p>
                                                </div>
                                              </div>

                                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setDetalleVencidoAbierto(
                                                      detalleAbierto
                                                        ? null
                                                        : pago.id_pago
                                                    )
                                                  }
                                                  className="w-full px-4 py-2 bg-slate-200 text-slate-800 rounded-lg font-medium hover:bg-slate-300"
                                                >
                                                  {detalleAbierto
                                                    ? 'Ocultar detalles'
                                                    : 'Ver detalles'}
                                                </button>

                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    pagarDesdeVencidos(
                                                      pago
                                                    )
                                                  }
                                                  className="w-full px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700"
                                                >
                                                  Pagar
                                                </button>
                                              </div>

                                              {detalleAbierto && (
                                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 text-sm">
                                                  <p>
                                                    <strong>
                                                      Socio:
                                                    </strong>{' '}
                                                    {
                                                      nombreCompleto
                                                    }
                                                  </p>

                                                  <p>
                                                    <strong>
                                                      Préstamo:
                                                    </strong>{' '}
                                                    #
                                                    {
                                                      numeroPrestamoVisible(pago.prestamo)
                                                    }
                                                  </p>

                                                  <p>
                                                    <strong>
                                                      Pago:
                                                    </strong>{' '}
                                                    #
                                                    {
                                                      pago.numero_pago
                                                    }
                                                  </p>

                                                  <p>
                                                    <strong>
                                                      Teléfono:
                                                    </strong>{' '}
                                                    {socio?.telefono ||
                                                      '—'}
                                                  </p>

                                                  <p>
                                                    <strong>
                                                      Correo:
                                                    </strong>{' '}
                                                    {socio?.email ||
                                                      '—'}
                                                  </p>
                                                </div>
                                              )}
                                            </div>
                                          );
                                        }
                                      )}
                                    </div>

                                    {/* Escritorio */}
                                    <div className="hidden md:block overflow-x-auto">
                                      <table className="w-full">
                                        <thead>
                                          <tr className="border-b border-slate-200">
                                            <th className="text-left py-3 px-3">
                                              Pago
                                            </th>

                                            <th className="text-left py-3 px-3">
                                              Fecha vencida
                                            </th>

                                            <th className="text-left py-3 px-3">
                                              Monto
                                            </th>

                                            <th className="text-left py-3 px-3">
                                              Estatus
                                            </th>

                                            <th className="text-left py-3 px-3">
                                              Acciones
                                            </th>
                                          </tr>
                                        </thead>

                                        <tbody>
                                          {grupoPrestamo.pagos.map(
                                            (pago) => {
                                              const detalleAbierto =
                                                detalleVencidoAbierto ===
                                                pago.id_pago;

                                              return (
                                                <React.Fragment
                                                  key={
                                                    pago.id_pago
                                                  }
                                                >
                                                  <tr className="border-b border-slate-100 bg-white">
                                                    <td className="py-3 px-3 font-medium">
                                                      #
                                                      {
                                                        pago.numero_pago
                                                      }
                                                    </td>

                                                    <td className="py-3 px-3 text-red-600 font-medium">
                                                      {fmtLongDate(
                                                        pago.fecha_programada
                                                      )}
                                                    </td>

                                                    <td className="py-3 px-3 font-bold text-purple-600">
                                                      {fmtMoney(
                                                        pago.monto_pago
                                                      )}
                                                    </td>

                                                    <td className="py-3 px-3">
                                                      <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                                                        VENCIDO
                                                      </span>
                                                    </td>

                                                    <td className="py-3 px-3">
                                                      <div className="flex gap-2">
                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            setDetalleVencidoAbierto(
                                                              detalleAbierto
                                                                ? null
                                                                : pago.id_pago
                                                            )
                                                          }
                                                          className="px-3 py-2 bg-slate-200 text-slate-800 rounded-lg text-sm hover:bg-slate-300"
                                                        >
                                                          {detalleAbierto
                                                            ? 'Ocultar'
                                                            : 'Ver detalles'}
                                                        </button>

                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            pagarDesdeVencidos(
                                                              pago
                                                            )
                                                          }
                                                          className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm hover:bg-emerald-700"
                                                        >
                                                          Pagar
                                                        </button>
                                                      </div>
                                                    </td>
                                                  </tr>

                                                  {detalleAbierto && (
                                                    <tr className="bg-slate-50">
                                                      <td
                                                        colSpan="5"
                                                        className="px-4 py-4"
                                                      >
                                                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
                                                          <div>
                                                            <p className="text-slate-500">
                                                              Socio
                                                            </p>

                                                            <p className="font-medium text-slate-900">
                                                              {
                                                                nombreCompleto
                                                              }
                                                            </p>
                                                          </div>

                                                          <div>
                                                            <p className="text-slate-500">
                                                              Teléfono
                                                            </p>

                                                            <p className="font-medium text-slate-900">
                                                              {socio?.telefono ||
                                                                '—'}
                                                            </p>
                                                          </div>

                                                          <div>
                                                            <p className="text-slate-500">
                                                              Correo
                                                            </p>

                                                            <p className="font-medium text-slate-900">
                                                              {socio?.email ||
                                                                '—'}
                                                            </p>
                                                          </div>

                                                          <div>
                                                            <p className="text-slate-500">
                                                              Préstamo
                                                            </p>

                                                            <p className="font-medium text-slate-900">
                                                              #
                                                              {
                                                                numeroPrestamoVisible(pago.prestamo)
                                                              }
                                                            </p>
                                                          </div>
                                                        </div>
                                                      </td>
                                                    </tr>
                                                  )}
                                                </React.Fragment>
                                              );
                                            }
                                          )}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}
      </div>
    </div>
  </div>
)}

      {/* MODAL: pagos programados del préstamo */}
      {showPagoModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl shadow-xl">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">
                Pagos programados — Préstamo #{numeroPrestamoVisible(prestamoSel)}
              </h3>
              <button className="px-3 py-1 rounded-lg bg-slate-100" onClick={() => setShowPagoModal(false)}>Cerrar</button>
            </div>

          <div className="p-4 max-h-[78vh] overflow-y-auto">
              <SaldoPrestamo saldo={prestamoMeta?.saldoActual} />
              {(!pagosProgramados || pagosProgramados.length === 0) ? (
                <p className="text-slate-600">Sin pagos programados.</p>
              ) : (
    <>
  {/* Vista móvil */}
  <div className="md:hidden space-y-3">
    {pagosProgramados.map((row) => {
      const fechaTxt = row.fecha_hora_pago
        ? fmt12h(row.fecha_hora_pago)
        : row.fecha_pago || '—';

      const isPagado =
        (row.estatus || '').toLowerCase() === 'pagado';

      return (
        <div
          key={row.id_pago}
          className={`border rounded-xl p-4 space-y-3 ${esCompensacionPago(row)?'bg-red-50 border-red-200':'bg-slate-50 border-slate-200'}`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500">Pago</p>
              <p className="font-bold text-slate-900">
                #{row.clase_pago==='abono_parcial'?nombreCuota(row):etiquetaPago(row)}
              </p>
            </div>

            <EstadoOrigenPago pago={row} mostrarOrigen={false}/>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Fecha programada
            </p>
            <p className="font-medium text-slate-900">
              {fmtLongDate(row.fecha_programada)}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Monto a pagar
            </p>
            <p className="text-lg font-bold text-blue-600">
              {fmtMoney(row.monto_pago)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-slate-500">Interés</p>
              <p className="font-medium text-slate-900">
                {row.interes_pagado != null
                  ? fmtMoney(row.interes_pagado)
                  : '—'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Capital</p>
              <p className="font-medium text-slate-900">
                {row.capital_pagado != null
                  ? fmtMoney(row.capital_pagado)
                  : '—'}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Fecha/Hora de pago
            </p>
            <p className="font-medium text-slate-900">
              {fechaTxt}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              Forma de pago
            </p>
            <p className="font-medium text-slate-900">
              {origenPago(row)}
            </p>
          </div>

          {esAdminResponsables && isPagado && <div>
            <p className="text-xs text-slate-500">Registrado por</p>
            <p className="font-medium text-slate-900">{responsablePago(row.id_pago)}</p>
          </div>}

          {row.nota && (
            <button
              type="button"
              className="w-full px-3 py-2 bg-slate-200 rounded-lg text-sm font-medium hover:bg-slate-300"
              onClick={() => {
                setNotaTexto(row.nota);
                setShowNotaModal(true);
              }}
            >
              Ver nota
            </button>
          )}

          {!isPagado && (
            <button
              type="button"
              className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
              onClick={() => onClickRealizarPagoFila(row)}
            >
              Realizar pago
            </button>
          )}
        </div>
      );
    })}
  </div>

  {/* Vista escritorio */}
  <div className="hidden md:block overflow-x-auto">
    <table className="w-full">
      <thead>
        <tr className="border-b border-slate-200">
          <th className="text-left py-2 px-3">No</th>
          <th className="text-left py-2 px-3">
            Fecha programada
          </th>
          <th className="text-left py-2 px-3">
            Monto a pagar
          </th>
          <th className="text-left py-2 px-3">Interés</th>
          <th className="text-left py-2 px-3">Capital</th>
          <th className="text-left py-2 px-3">
            Fecha/Hora pago
          </th>
          <th className="text-left py-2 px-3">
            Forma de pago
          </th>
          {esAdminResponsables && <th className="text-left py-2 px-3">Registrado por</th>}
          <th className="text-left py-2 px-3">Nota</th>
          <th className="text-left py-2 px-3">Estatus</th>
          <th className="text-left py-2 px-3">Acción</th>
        </tr>
      </thead>

      <tbody>
        {pagosProgramados.map((row) => {
          const fechaTxt = row.fecha_hora_pago
            ? fmt12h(row.fecha_hora_pago)
            : row.fecha_pago || '—';

          const isPagado =
            (row.estatus || '').toLowerCase() === 'pagado';

          return (
            <tr
              key={row.id_pago}
              className={`border-b border-slate-100 ${esCompensacionPago(row)?'bg-red-50':''}`}
            >
              <td className="py-2 px-3">
                {row.clase_pago==='abono_parcial'?nombreCuota(row):etiquetaPago(row)}
              </td>

              <td className="py-2 px-3">
                {fmtLongDate(row.fecha_programada)}
              </td>

              <td className="py-2 px-3">
                {fmtMoney(row.monto_pago)}
              </td>

              <td className="py-2 px-3">
                {row.interes_pagado != null
                  ? fmtMoney(row.interes_pagado)
                  : '—'}
              </td>

              <td className="py-2 px-3">
                {row.capital_pagado != null
                  ? fmtMoney(row.capital_pagado)
                  : '—'}
              </td>

              <td className="py-2 px-3">
                {fechaTxt}
              </td>

              <td className="py-2 px-3">
                {origenPago(row)}
              </td>

              {esAdminResponsables && <td className="py-2 px-3 min-w-[150px]">{isPagado ? responsablePago(row.id_pago) : '—'}</td>}
              <td className="py-2 px-3">
                {row.nota ? (
                  <button
                    className="px-3 py-1 bg-slate-200 rounded-lg hover:bg-slate-300"
                    onClick={() => {
                      setNotaTexto(row.nota);
                      setShowNotaModal(true);
                    }}
                  >
                    Ver nota
                  </button>
                ) : (
                  '—'
                )}
              </td>

              <td className="py-2 px-3">
                <EstadoOrigenPago pago={row} mostrarOrigen={false}/>
              </td>

              <td className="py-2 px-3">
                {!isPagado && (
                  <button
                    className="px-3 py-1 bg-blue-600 text-white rounded-lg"
                    onClick={() =>
                      onClickRealizarPagoFila(row)
                    }
                  >
                    Realizar pago
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
</>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODAL: ingresar monto + forma de pago + nota + (NUEVO) Multa por hoja */}
      {showMontoModal && !showConfirm && pagoTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl p-5">
            <h3 className="text-lg font-semibold mb-3">Realizar pago — # {pagoTarget.numero_pago}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-slate-700 mb-1">Monto a pagar</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="w-full px-3 py-2 border rounded-lg"
                  value={montoIngresado}
                  onChange={(e) => setMontoIngresado(e.target.value)}
                />
              </div>

              <div>
                <p className="block text-sm text-slate-700 mb-2">Seleccione la forma de pago</p>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="forma_pago"
                      value="Efectivo"
                      checked={formaPago === 'Efectivo'}
                      onChange={(e) => { setFormaPago(e.target.value); setFormaPagoError(''); }}
                    />
                    Efectivo
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="forma_pago"
                      value="Transferencia"
                      checked={formaPago === 'Transferencia'}
                      onChange={(e) => { setFormaPago(e.target.value); setFormaPagoError(''); }}
                    />
                    Transferencia
                  </label>
                </div>
                <button type="button" className="mt-2 text-sm font-semibold text-teal-700 underline" onClick={()=>setComp({loan:prestamoSel?.id_prestamo,monto:montoIngresado})}>Pagar con saldo de ahorro</button>
                {formaPagoError && <p className="text-red-600 text-sm mt-1">{formaPagoError}</p>}
              </div>

              {/* NUEVO: Multa por hoja */}
              <div>
                <p className="block text-sm text-slate-700 mb-2">Multa por hoja</p>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="multa_hoja"
                      value="no"
                      checked={multaHoja === 'no'}
                      onChange={(e) => { setMultaHoja(e.target.value); setMontoMultaHoja(''); }}
                    />
                    No
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="multa_hoja"
                      value="si"
                      checked={multaHoja === 'si'}
                      onChange={(e) => setMultaHoja(e.target.value)}
                    />
                    Sí
                  </label>
                </div>

                {multaHoja === 'si' && (
                  <div className="mt-3">
                    <label className="block text-sm text-slate-700 mb-1">Monto de la multa</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="w-full px-3 py-2 border rounded-lg"
                      value={montoMultaHoja}
                      onChange={(e) => setMontoMultaHoja(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                )}
              </div>
              {/* FIN NUEVO */}

              <div>
                <label className="block text-sm text-slate-700 mb-1">Nota (opcional)</label>
                <textarea
                  className="w-full px-3 py-2 border rounded-lg"
                  rows="3"
                  placeholder="Ej: transferencia realizada el 10/Octubre/2025 con referencia 123456789"
                  value={nota}
                  onChange={(e) => setNota(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button className="px-4 py-2 rounded-lg bg-slate-100" onClick={() => { setShowMontoModal(false); setPagoTarget(null); }}>Cancelar</button>
                <button className="px-4 py-2 rounded-lg bg-emerald-600 text-white" onClick={aplicarPago}>Aplicar pago</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DISTRIBUCIÓN Y CONFIRMACIÓN FINAL */}
      {showConfirm && (
        <DistribuirPagoIntereses monto={montoIngresado} prestamo={prestamoMeta} cuota={pagoTarget}
          onCancelar={() => setShowConfirm(false)} onConfirmar={confirmarAplicacionPago}
          guardando={saving} />
      )}

{/* MODAL: HISTORIAL DE PAGOS DEL SOCIO */}
{showHistorialPagosModal && (
  <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-3 md:p-4">
    <div className="bg-white rounded-2xl shadow-xl w-full max-w-6xl max-h-[94vh] overflow-hidden">
      {/* Encabezado */}
      <div className="flex items-center justify-between gap-3 p-4 md:p-5 border-b border-slate-200">
        <div>
          <h3 className="text-lg md:text-xl font-bold text-slate-900">
            Historial de pagos
          </h3>

          <p className="text-sm text-slate-600">
            {socioSel?.nombre}{' '}
            {socioSel?.apellido_paterno}{' '}
            {socioSel?.apellido_materno}
          </p>

          <p className="text-xs text-slate-500">
            ID Socio: {socioSel?.id_socio}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowHistorialPagosModal(false);
            setHistorialPagosSocio([]);
            setSaldosHistorialSocio([]);
            setErrorHistorialPagos('');
          }}
          className="shrink-0 px-3 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
        >
          Cerrar
        </button>
      </div>

      <div className="p-3 md:p-5 max-h-[82vh] overflow-y-auto">
        {loadingHistorialPagos && (
          <p className="text-center text-slate-600 py-8">
            Cargando historial de pagos...
          </p>
        )}

        {!loadingHistorialPagos &&
          errorHistorialPagos && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4">
              {errorHistorialPagos}
            </div>
          )}

        {!loadingHistorialPagos && !errorHistorialPagos && saldosHistorialSocio.length > 0 && (
          <section className="mb-5">
            <h4 className="font-semibold text-slate-900 mb-3">Saldo pendiente por préstamo</h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {saldosHistorialSocio.map(p => (
                <div key={p.id_prestamo} className="border border-slate-200 rounded-xl p-3">
                  <p className="font-semibold text-slate-900">Préstamo #{numeroPrestamoVisible(p)} <span className="font-normal text-slate-500 text-sm">· Original {fmtMoney(p.monto_solicitado)}</span></p>
                  <SaldoPrestamo saldo={p.saldoActual} compacto />
                </div>
              ))}
            </div>
          </section>
        )}

        {!loadingHistorialPagos &&
          !errorHistorialPagos &&
          historialPagosSocio.length === 0 && (
            <div className="text-center py-10">
              <p className="font-semibold text-slate-800">
                Este socio aún no tiene pagos registrados.
              </p>

              <p className="text-sm text-slate-500 mt-1">
                Los pagos realizados aparecerán aquí.
              </p>
            </div>
          )}

        {!loadingHistorialPagos &&
          !errorHistorialPagos &&
          historialPagosSocio.length > 0 && (
            <>
              {/* Resumen */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                  <p className="text-sm text-slate-600">
                    Pagos realizados
                  </p>

                  <p className="text-2xl font-bold text-purple-700">
                    {historialPagosSocio.length}
                  </p>
                </div>

                <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                  <p className="text-sm text-slate-600">
                    Total pagado
                  </p>

                  <p className="text-2xl font-bold text-green-700">
                    {fmtMoney(
                      historialPagosSocio.reduce(
                        (total, pago) =>
                          total +
                          Number(
                            pago.monto_pagado || 0
                          ),
                        0
                      )
                    )}
                  </p>
                </div>
              </div>

              {/* Vista móvil */}
             <div className="md:hidden">

  <div className="grid grid-cols-2 gap-2 mb-3">

    <button
      type="button"
      onClick={() => cambiarOrdenHistorial('prestamo')}
      className="px-3 py-2 rounded-lg border bg-white text-sm"
    >
      Préstamo {ordenHistorial.campo === 'prestamo'
        ? ordenHistorial.direccion === 'asc'
          ? '▲'
          : '▼'
        : '↕'}
    </button>

    <button
      type="button"
      onClick={() => cambiarOrdenHistorial('fecha')}
      className="px-3 py-2 rounded-lg border bg-white text-sm"
    >
      Fecha {ordenHistorial.campo === 'fecha'
        ? ordenHistorial.direccion === 'asc'
          ? '▲'
          : '▼'
        : '↕'}
    </button>

  </div>

  <div className="space-y-3">
               {historialPagosOrdenado.map((pago) => {
                  const fechaPago =
  pago.fecha_hora_pago
    ? fmtFechaHoraLarga(
        pago.fecha_hora_pago
      )
    : pago.fecha_pago
      ? fmtLongDate(
          pago.fecha_pago
        )
      : '—';

                  return (
                    <div
                      key={pago.id_pago}
                      className={`border rounded-xl p-4 space-y-3 ${esCompensacionPago(pago)?'bg-red-50 border-red-200':'bg-slate-50 border-slate-200'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-slate-500">
                            Préstamo
                          </p>

                          <p className="font-bold text-slate-900">
                            #{numeroPrestamoVisible(pago.prestamo)}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-xs text-slate-500">
                            Pago
                          </p>

                          <p className="font-bold text-slate-900">
                            #{pago.clase_pago==='abono_parcial'?nombreCuota(pago):etiquetaPago(pago)}
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Fecha y hora
                        </p>

                        <p className="font-medium text-slate-900">
                          {fechaPago}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Monto pagado
                        </p>

                        <p className="text-xl font-bold text-green-700">
                          {fmtMoney(pago.monto_pagado)}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-xs text-slate-500">
                            Interés
                          </p>

                          <p className="font-medium">
                            {fmtMoney(
                              pago.interes_pagado
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            Capital
                          </p>

                          <p className="font-medium">
                            {fmtMoney(
                              pago.capital_pagado
                            )}
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Forma de pago
                        </p>

                        <p className="font-medium">
                          <EstadoOrigenPago pago={pago}/>
                        </p>
                      </div>

                      {esAdminResponsables && <div>
                        <p className="text-xs text-slate-500">Registrado por</p>
                        <p className="font-medium text-slate-900">{responsablePago(pago.id_pago)}</p>
                      </div>}

                      {pago.nota && (
                        <button
                          type="button"
                          onClick={() => {
                            setNotaTexto(pago.nota);
                            setShowNotaModal(true);
                          }}
                          className="w-full px-4 py-2 bg-slate-200 text-slate-800 rounded-lg font-medium hover:bg-slate-300"
                        >
                          Ver nota
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
 </div>

              {/* Vista web */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                     <th className="text-left py-3 px-3">
  <button
    type="button"
    onClick={() =>
      cambiarOrdenHistorial('prestamo')
    }
    className="inline-flex items-center gap-2 font-semibold hover:text-purple-700"
  >
    Préstamo

    <span className="text-xs">
      {ordenHistorial.campo === 'prestamo'
        ? ordenHistorial.direccion === 'asc'
          ? '▲'
          : '▼'
        : '↕'}
    </span>
  </button>
</th>

                      <th className="text-left py-3 px-3">
                        Pago
                      </th>

                      <th className="text-left py-3 px-3">
  <button
    type="button"
    onClick={() =>
      cambiarOrdenHistorial('fecha')
    }
    className="inline-flex items-center gap-2 font-semibold hover:text-purple-700"
  >
    Fecha y hora

    <span className="text-xs">
      {ordenHistorial.campo === 'fecha'
        ? ordenHistorial.direccion === 'asc'
          ? '▲'
          : '▼'
        : '↕'}
    </span>
  </button>
</th>

                      <th className="text-left py-3 px-3">
                        Monto
                      </th>

                      <th className="text-left py-3 px-3">
                        Interés
                      </th>

                      <th className="text-left py-3 px-3">
                        Capital
                      </th>

                      <th className="text-left py-3 px-3">
                        Forma de pago
                      </th>

                      {esAdminResponsables && <th className="text-left py-3 px-3">Registrado por</th>}
                      <th className="text-left py-3 px-3">
                        Nota
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {historialPagosOrdenado.map((pago) => {
                      const fechaPago =
                        pago.fecha_hora_pago
                          ? fmt12h(
                              pago.fecha_hora_pago
                            )
                          : pago.fecha_pago
                            ? fmtLongDate(
                                pago.fecha_pago
                              )
                            : '—';

                      return (
                        <tr
                          key={pago.id_pago}
                          className={`border-b border-slate-100 ${esCompensacionPago(pago)?'bg-red-50':'hover:bg-slate-50'}`}
                        >
                          <td className="py-3 px-3 font-medium">
                            #{numeroPrestamoVisible(pago.prestamo)}
                          </td>

                          <td className="py-3 px-3">
                            #{pago.clase_pago==='abono_parcial'?nombreCuota(pago):etiquetaPago(pago)}
                          </td>

                          <td className="py-3 px-3">
                            {fechaPago}
                          </td>

                          <td className="py-3 px-3 font-bold text-green-700">
                            {fmtMoney(
                              pago.monto_pagado
                            )}
                          </td>

                          <td className="py-3 px-3">
                            {fmtMoney(
                              pago.interes_pagado
                            )}
                          </td>

                          <td className="py-3 px-3">
                            {fmtMoney(
                              pago.capital_pagado
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <EstadoOrigenPago pago={pago}/>
                          </td>

                          {esAdminResponsables && <td className="py-3 px-3 min-w-[150px]">{responsablePago(pago.id_pago)}</td>}
                          <td className="py-3 px-3">
                            {pago.nota ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setNotaTexto(
                                    pago.nota
                                  );

                                  setShowNotaModal(
                                    true
                                  );
                                }}
                                className="px-3 py-1 bg-slate-200 rounded-lg hover:bg-slate-300"
                              >
                                Ver nota
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
      </div>
    </div>
  </div>
)}

      {/* MODAL: Ver nota */}
      {showNotaModal && (
        <div className="fixed inset-0 bg-black/50 z-[80] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl p-5">
            <h3 className="text-lg font-semibold mb-3">Nota</h3>
            <div className="whitespace-pre-wrap text-slate-800 border rounded-lg p-3 bg-slate-50">
              {notaTexto}
            </div>
            <div className="flex justify-end mt-4">
              <button className="px-4 py-2 rounded-lg bg-slate-100" onClick={() => setShowNotaModal(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PagosModule;
