import ImportePrivado from './ImportePrivado';
import { useResponsablesMovimientos } from '../utils/responsablesMovimientos';
import { authenticatedFetch as fetch, supabase } from '../supabaseClient';
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { convertirFechaHoraLocal, obtenerFechaLocal, obtenerFechaHoraLocalISO } from '../utils/dateFormatter';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

// Selector paginado de socios para el registro de ahorros.
const TAMANO_PAGINA_SOCIOS = 20;
const nombreSocioAhorro = (socio) => [socio.nombre, socio.apellido_paterno, socio.apellido_materno].filter(Boolean).join(' ');
const etiquetaSocioAhorro = (socio) => '#' + socio.id_socio + ' — ' + nombreSocioAhorro(socio);

const parametrosSociosAhorro = (busqueda, pagina = 0, idExacto = '') => {
  const params = new URLSearchParams({
    select: 'id_socio,nombre,apellido_paterno,apellido_materno',
    order: 'id_socio.asc',
    limit: String(idExacto ? 1 : TAMANO_PAGINA_SOCIOS + 1),
    offset: String(idExacto ? 0 : pagina * TAMANO_PAGINA_SOCIOS),
  });
  const texto = String(idExacto || busqueda || '').trim();
  if (/^#?\s*\d+$/.test(texto)) {
    params.set('id_socio', 'eq.' + texto.replace(/[^\d]/g, ''));
  } else if (texto) {
    const palabras = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().match(/[a-z0-9]+/g)?.slice(0, 8) || [];
    const equivalencias = { a: '[aáàäâ]', e: '[eéèëê]', i: '[iíìïî]',
      o: '[oóòöô]', u: '[uúùüû]', n: '[nñ]' };
    if (palabras.length) {
      const condiciones = palabras.map((palabra) => {
        const patron = Array.from(palabra.slice(0, 40)).map((c) => equivalencias[c] || c).join('');
        return 'or(' + ['nombre', 'apellido_paterno', 'apellido_materno']
          .map((columna) => columna + '.imatch.' + patron).join(',') + ')';
      });
      params.set('and', '(' + condiciones.join(',') + ')');
    } else {
      params.set('id_socio', 'eq.0');
    }
  }
  return params.toString();
};

const consultarSociosAhorro = async (busqueda, pagina, idExacto, signal) => {
  const response = await fetch(SUPABASE_URL + '/rest/v1/socios?' + parametrosSociosAhorro(busqueda, pagina, idExacto), {
    headers: { apikey: SUPABASE_ANON_KEY }, signal,
  });
  if (!response.ok) throw new Error('No se pudieron consultar los socios.');
  const filas = await response.json();
  if (!Array.isArray(filas)) throw new Error('Respuesta inválida al consultar los socios.');
  return filas;
};

const SelectorSocioAhorro = ({ valor, onChange, disabled }) => {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(0);
  const [filas, setFilas] = useState([]);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [seleccionado, setSeleccionado] = useState(null);

  useEffect(() => {
    if (!abierto) return;
    const controller = new AbortController();
    let vigente = true;
    setCargando(true);
    setError('');
    setFilas([]);
    setHayMas(false);
    const timer = setTimeout(async () => {
      try {
        const datos = await consultarSociosAhorro(busqueda, pagina, '', controller.signal);
        if (!vigente) return;
        setFilas(datos.slice(0, TAMANO_PAGINA_SOCIOS));
        setHayMas(datos.length > TAMANO_PAGINA_SOCIOS);
      } catch (_) {
        if (vigente) setError('No se pudieron cargar los socios. Cierra y abre el listado para reintentar.');
      } finally {
        if (vigente) setCargando(false);
      }
    }, busqueda.trim() ? 250 : 0);
    return () => { vigente = false; clearTimeout(timer); controller.abort(); };
  }, [abierto, busqueda, pagina]);

  useEffect(() => {
    if (!valor || String(seleccionado?.id_socio) === String(valor)) return;
    const controller = new AbortController();
    let vigente = true;
    consultarSociosAhorro('', 0, String(valor), controller.signal)
      .then((datos) => { if (vigente && datos[0]) setSeleccionado(datos[0]); })
      .catch(() => {});
    return () => { vigente = false; controller.abort(); };
  }, [valor, seleccionado]);

  const etiqueta = valor
    ? String(seleccionado?.id_socio) === String(valor) ? etiquetaSocioAhorro(seleccionado) : '#' + valor
    : 'Seleccione un socio';
  return (
    <div className="w-full">
      <button type="button" aria-label="Seleccionar socio" aria-expanded={abierto} disabled={disabled}
        onClick={() => {
          setAbierto(!abierto); setBusqueda(''); setPagina(0); setFilas([]);
          setHayMas(false); setError(''); setCargando(!abierto);
        }}
        className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-2 text-left disabled:bg-slate-100">
        <span className="min-w-0 break-words">{etiqueta}</span><span aria-hidden="true">{abierto ? '▴' : '▾'}</span>
      </button>
      {abierto && !disabled && (
        <div className="mt-2 rounded-lg border bg-white p-3 shadow-sm">
          <input type="search" autoFocus aria-label="Buscar socio por nombre o número"
            placeholder="Buscar por nombre, apellidos o ID" maxLength={100} value={busqueda}
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
            onChange={(e) => {
              setBusqueda(e.target.value); setPagina(0); setFilas([]);
              setHayMas(false); setCargando(true); setError('');
            }} className="w-full rounded-lg border px-3 py-2 text-sm" />
          <div className="mt-2 max-h-64 overflow-y-auto" aria-live="polite">
            {cargando && <p className="p-3 text-sm text-slate-500">Buscando socios...</p>}
            {error && <p className="p-3 text-sm text-red-700">{error}</p>}
            {!cargando && !error && !filas.length && <p className="p-3 text-sm text-slate-500">No se encontraron socios.</p>}
            {!cargando && filas.map((socio) => (
              <button key={socio.id_socio} type="button"
                onClick={() => { setSeleccionado(socio); setAbierto(false); onChange(String(socio.id_socio)); }}
                className={'block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-green-50 ' +
                  (String(valor) === String(socio.id_socio) ? 'bg-green-50 font-semibold text-green-800' : 'text-slate-800')}>
                {etiquetaSocioAhorro(socio)}
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
            <button type="button" disabled={pagina === 0 || cargando}
              onClick={() => { setCargando(true); setFilas([]); setPagina((p) => p - 1); }}
              className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40">Anterior</button>
            <span className="text-xs text-slate-500">{filas.length ? (pagina * TAMANO_PAGINA_SOCIOS + 1) + '–' +
              (pagina * TAMANO_PAGINA_SOCIOS + filas.length) : '20 por página'}</span>
            <button type="button" disabled={!hayMas || cargando}
              onClick={() => { setCargando(true); setFilas([]); setPagina((p) => p + 1); }}
              className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40">Siguiente</button>
          </div>
        </div>
      )}
    </div>
  );
};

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

const CampoMontoAhorro = ({ name, valor, onChange, required, disabled }) => {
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
    <input ref={inputRef} type="text" inputMode="decimal" name={name} value={display}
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

// Renovación anual: la fecha de alta cubre el primer año y cada periodo pagado
// desplaza el vencimiento un año. Trabajar con fechas de calendario evita el
// desfase de un día por zona horaria.
const fechaDiaAfiliacion = (valor) => {
  const m = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T| )/);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === m[1] + '-' + m[2] + '-' + m[3] ? d : null;
};
const diaISOAfiliacion = (d) => d.toISOString().slice(0, 10);
const moverMesesAfiliacion = (d, meses) => {
  const destino = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + meses, 1));
  const ultimoDia = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)).getUTCDate();
  destino.setUTCDate(Math.min(d.getUTCDate(), ultimoDia));
  return destino;
};
const diferenciaDiasAfiliacion = (a, b) => Math.round((a - b) / 86400000);
const calcularVigenciaAfiliacion = (socio, pagos, hoyISO) => {
  const alta = fechaDiaAfiliacion(socio.miembro_desde);
  const hoy = fechaDiaAfiliacion(hoyISO);
  if (!alta || !hoy || alta > hoy) throw new Error('El socio no tiene una fecha de afiliación válida.');
  const primerAnio = alta.getUTCFullYear() + 1;
  const aniversario = (anio) => moverMesesAfiliacion(alta, (anio - alta.getUTCFullYear()) * 12);
  const pagados = new Set();
  for (const pago of pagos) {
    if (String(pago.id_socio) !== String(socio.id_socio)) continue;
    const estatus = String(pago.estatus || '').trim().toUpperCase();
    const confirmado = estatus === 'AFILIACION PAGADA';
    const historico = !pago.periodo_renovacion && !estatus && pago.afiliacion_papeleria === true && Number(pago.monto_afiliacion_papeleria) > 0;
    if (!confirmado && !historico) continue;
    const periodo = fechaDiaAfiliacion(pago.periodo_renovacion);
    if (periodo) {
      // El módulo histórico podía convertir una fecha SQL a la víspera por zona horaria.
      const anioCercano = [periodo.getUTCFullYear() - 1, periodo.getUTCFullYear(), periodo.getUTCFullYear() + 1]
        .find((anio) => anio >= primerAnio && Math.abs(diferenciaDiasAfiliacion(periodo, aniversario(anio))) <= 1);
      if (anioCercano !== undefined) pagados.add(anioCercano);
    } else if (!pago.periodo_renovacion) {
      // En registros antiguos sin periodo sólo asociar el pago a un aniversario
      // si su fecha cae en la ventana de renovación, no a la afiliación inicial.
      const fechaPago = fechaDiaAfiliacion(pago.fecha_hora);
      if (!fechaPago) continue;
      const anio = [fechaPago.getUTCFullYear() - 1, fechaPago.getUTCFullYear(), fechaPago.getUTCFullYear() + 1]
        .find((a) => {
          if (a < primerAnio) return false;
          const vencimiento = aniversario(a);
          return fechaPago >= moverMesesAfiliacion(vencimiento, -2) && diferenciaDiasAfiliacion(fechaPago, vencimiento) <= 15;
        });
      if (anio !== undefined) pagados.add(anio);
    }
  }
  const ultimoPagado = Math.max(primerAnio - 1, ...pagados);
  const vencimiento = aniversario(ultimoPagado + 1);
  const apertura = moverMesesAfiliacion(vencimiento, -2);
  const dias = diferenciaDiasAfiliacion(vencimiento, hoy);
  return { socioId: String(socio.id_socio), periodo: diaISOAfiliacion(vencimiento),
    apertura: diaISOAfiliacion(apertura), dias, disponible: hoy >= apertura };
};
const consultarVigenciaAfiliacion = async (socioId, signal) => {
  const filtroSocio = { id_socio: 'eq.' + socioId };
  const socios = new URLSearchParams({ ...filtroSocio, select: 'id_socio,miembro_desde', limit: '1' });
  const pagos = new URLSearchParams({ ...filtroSocio,
    select: 'id_socio,periodo_renovacion,estatus,fecha_hora,afiliacion_papeleria,monto_afiliacion_papeleria' });
  const opciones = { headers: { apikey: SUPABASE_ANON_KEY }, signal, cache: 'no-store' };
  const [rSocio, rPagos] = await Promise.all([
    fetch(SUPABASE_URL + '/rest/v1/socios?' + socios, opciones),
    fetch(SUPABASE_URL + '/rest/v1/pago_afiliaciones?' + pagos, opciones),
  ]);
  if (!rSocio.ok || !rPagos.ok) throw new Error('No fue posible consultar la vigencia de afiliación.');
  const [filas, historial] = await Promise.all([rSocio.json(), rPagos.json()]);
  if (!Array.isArray(filas) || !filas.length || !Array.isArray(historial)) throw new Error('No fue posible consultar la vigencia de afiliación.');
  return calcularVigenciaAfiliacion(filas[0], historial, obtenerFechaLocal());
};

const textoVigenciaAfiliacion = (vigencia) => {
  if (vigencia.dias > 0) return 'Faltan ' + vigencia.dias + (vigencia.dias === 1 ? ' día' : ' días') + ' para renovar la afiliación.';
  if (vigencia.dias === 0) return 'La afiliación vence hoy.';
  return 'La afiliación está vencida desde hace ' + Math.abs(vigencia.dias) + (vigencia.dias === -1 ? ' día.' : ' días.');
};
const formatoFechaAfiliacion = (iso) => iso.split('-').reverse().join('/');

// La forma de pago describe únicamente aportaciones de ahorro.
const formasPagoAhorro = ['Efectivo', 'Transferencia'];
const formaPagoAhorroValida = (valor) => formasPagoAhorro.includes(valor);
const textoFormaPagoAhorro = (ahorro) =>
  ahorro.compensacion_id || ahorro.es_retiro || Number(ahorro.ahorro_aportado) < 0
    ? 'No aplica'
    : formaPagoAhorroValida(ahorro.forma_pago) ? ahorro.forma_pago : 'Sin registrar';

const puedeEditarAportacion = ahorro => !ahorro.compensacion_id && !ahorro.es_retiro &&
  Number.isFinite(Number(ahorro.ahorro_aportado)) && Number(ahorro.ahorro_aportado) > 0;
const fechaAhorroTexto = (fecha, alternativa = '—') => {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return alternativa;
  const [a, m, d] = fecha.split('-');
  const mes = new Intl.DateTimeFormat('es-MX', { month: 'long', timeZone: 'UTC' })
    .format(new Date(fecha + 'T12:00:00Z'));
  return d + '/' + mes + '/' + a;
};

const AhorrosModule = ({ idSocio: propIdSocio }) => {
  const [ahorrosList, setAhorrosList] = useState([]);
  const [sociosList, setSociosList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddAhorroModal, setShowAddAhorroModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedSocioAhorros, setSelectedSocioAhorros] = useState(null);
  const [editingAhorro, setEditingAhorro] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [edicionError, setEdicionError] = useState('');
  const [edicionIncierta, setEdicionIncierta] = useState(false);
  const [advertenciaCobertura, setAdvertenciaCobertura] = useState(null);
  const guardandoEdicionRef = useRef(false);
  const solicitudEdicionRef = useRef(null);
  const [historialAhorros, setHistorialAhorros] = useState(null);
  const [historialDatos, setHistorialDatos] = useState(null);
  const [historialCargando, setHistorialCargando] = useState(false);
  const [historialError, setHistorialError] = useState('');
 const [newAhorro, setNewAhorro] = useState({
  id_socio: '',
  ahorro_aportado: '',
  forma_pago: '',
  multa_hoja_monto: '',
  afiliacion_papeleria_monto: '',
  fecha: obtenerFechaLocal()
});
  const [vigenciaAfiliacion, setVigenciaAfiliacion] = useState(null);
  const [cargandoVigencia, setCargandoVigencia] = useState(false);
  const [errorVigencia, setErrorVigencia] = useState('');
  const [pagarAfiliacion, setPagarAfiliacion] = useState(false);
  const guardandoRegistroRef = useRef(false);
  const [toastMessage, setToastMessage] = useState('');
  const [totalSociosConAhorro, setTotalSociosConAhorro] = useState(0);
  const [totalAhorroAcumulado, setTotalAhorroAcumulado] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredAhorrosBySocio, setFilteredAhorrosBySocio] = useState([]);
  const [showRetiroModal, setShowRetiroModal] = useState(false); // se mantiene (sin botón para abrir)
  const [retiroMonto, setRetiroMonto] = useState('');
  const [socioParaRetiro, setSocioParaRetiro] = useState(null);

  const currentUserRole = localStorage.getItem('currentUser') ? JSON.parse(localStorage.getItem('currentUser')).role : '';
  const responsableAhorro = useResponsablesMovimientos('ahorro', currentUserRole === 'admin' && showDetailsModal ? (selectedSocioAhorros?.ahorros_detalles || []).map(a => a.id_ahorro) : []);

  useEffect(() => {
    fetchGlobalAhorroStats();
    fetchSocios();

    if (currentUserRole === 'usuario' && propIdSocio) {
      fetchAhorrosForUser(propIdSocio);
    } else if (currentUserRole === 'admin') {
      fetchAhorrosForAllSocios();
    } else {
      setLoading(false);
      setError("No se pudo obtener el ID de socio o rol. Por favor, inicie sesión nuevamente.");
    }
  }, [propIdSocio, currentUserRole]);

  useEffect(() => {
    const lowerCaseSearchTerm = searchTerm.toLowerCase();
    const filtered = sociosList
      .filter(socio => {
        const fullName = `${socio.nombre} ${socio.apellido_paterno} ${socio.apellido_materno}`.toLowerCase();
        return (
          fullName.includes(lowerCaseSearchTerm) ||
          socio.id_socio.toString().includes(lowerCaseSearchTerm)
        );
      })
      .map(socio => {
        const socioAhorros = ahorrosList.filter(ahorro => ahorro.id_socio === socio.id_socio);
        const ahorroAcumuladoSocio = socioAhorros.reduce((sum, item) => sum + (parseFloat(item.ahorro_aportado) || 0), 0);
        return {
          id_socio: socio.id_socio,
          nombre_completo: `${socio.nombre} ${socio.apellido_paterno} ${socio.apellido_materno}`,
          ahorro_acumulado: ahorroAcumuladoSocio,
          ahorros_detalles: socioAhorros
        };
      });
    setFilteredAhorrosBySocio(filtered);
  }, [searchTerm, sociosList, ahorrosList]);

  useEffect(() => {
    if (!historialAhorros || currentUserRole !== 'admin') return;
    let vigente = true;
    setHistorialDatos(null);
    setHistorialError('');
    setHistorialCargando(true);
    (async () => {
      try {
        const { data, error } = await supabase.rpc('legacy_ahorros_historial', {
          p_id_socio: historialAhorros.idSocio, p_offset: historialAhorros.pagina * 20, p_limite: 20
        });
        if (error || !data || !Array.isArray(data.movimientos)) throw new Error('No se pudo consultar el historial de modificaciones.');
        if (vigente) setHistorialDatos(data);
      } catch (err) {
        if (vigente) setHistorialError(err.message || 'No se pudo consultar el historial.');
      } finally {
        if (vigente) setHistorialCargando(false);
      }
    })();
    return () => { vigente = false; };
  }, [historialAhorros, currentUserRole]);

  const abrirHistorialAhorros = (idSocio = null, nombre = '') => {
    if (currentUserRole !== 'admin') return;
    setHistorialDatos(null);
    setHistorialError('');
    setHistorialCargando(true);
    setHistorialAhorros({ idSocio, nombre, pagina: 0 });
  };

  // Consultar la afiliación sólo del socio elegido. Cancelar la consulta al cambiarlo.
  useEffect(() => {
    if (!showAddAhorroModal || !newAhorro.id_socio) {
      setVigenciaAfiliacion(null);
      setCargandoVigencia(false);
      setErrorVigencia('');
      return;
    }
    let vigente = true;
    const controller = new AbortController();
    setVigenciaAfiliacion(null);
    setCargandoVigencia(true);
    setErrorVigencia('');
    consultarVigenciaAfiliacion(newAhorro.id_socio, controller.signal)
      .then((datos) => { if (vigente) setVigenciaAfiliacion(datos); })
      .catch((err) => { if (vigente) setErrorVigencia(err.message || 'No se pudo consultar la afiliación.'); })
      .finally(() => { if (vigente) setCargandoVigencia(false); });
    return () => { vigente = false; controller.abort(); };
  }, [showAddAhorroModal, newAhorro.id_socio]);

  const vigenciaActual = vigenciaAfiliacion?.socioId === String(newAhorro.id_socio) ? vigenciaAfiliacion : null;

  const seleccionarSocioAhorro = (id_socio) => {
    if (id_socio === String(newAhorro.id_socio)) return;
    setVigenciaAfiliacion(null);
    setCargandoVigencia(true);
    setErrorVigencia('');
    setPagarAfiliacion(false);
    setNewAhorro(prev => ({ ...prev, id_socio, afiliacion_papeleria_monto: '' }));
  };

  const cambiarPagoAfiliacion = (pagar) => {
    setPagarAfiliacion(pagar);
    if (!pagar) setNewAhorro(prev => ({ ...prev, afiliacion_papeleria_monto: '' }));
  };

  const abrirRegistroAhorro = () => {
    setPagarAfiliacion(false);
    setNewAhorro(prev => ({ ...prev, afiliacion_papeleria_monto: '', forma_pago: '' }));
    setShowAddAhorroModal(true);
  };

  const fetchGlobalAhorroStats = async () => {
    try {
      const sociosConAhorroResponse = await fetch(`${SUPABASE_URL}/rest/v1/ahorros?select=id_socio`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`
        }
      });
      if (!sociosConAhorroResponse.ok) {
        const errorData = await sociosConAhorroResponse.json();
        throw new Error(`Error al cargar socios con ahorro: ${sociosConAhorroResponse.statusText} - ${errorData.message || 'Error desconocido'}`);
      }
      const sociosConAhorroData = await sociosConAhorroResponse.json();
      const uniqueSociosIds = new Set(sociosConAhorroData.map(item => item.id_socio));
      setTotalSociosConAhorro(uniqueSociosIds.size);

      const sumResponse = await fetch(`${SUPABASE_URL}/rest/v1/ahorros?select=ahorro_aportado`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`
        }
      });
      if (!sumResponse.ok) {
        const errorData = await sumResponse.json();
        throw new Error(`Error al sumar ahorro aportado: ${sumResponse.statusText} - ${errorData.message || 'Error desconocido'}`);
      }
      const sumData = await sumResponse.json();
      const accumulatedSum = sumData.reduce((sum, item) => sum + (parseFloat(item.ahorro_aportado) || 0), 0);
      setTotalAhorroAcumulado(accumulatedSum);

    } catch (err) {
      console.error("Error al cargar estadísticas globales de ahorro:", err);
    }
  };

  const fetchAhorrosForUser = async (socioId) => {
    setLoading(true);
    setError(null);
    try {
      const url = `${SUPABASE_URL}/rest/v1/ahorros?id_socio=eq.${socioId}&select=*`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`
        }
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Error al cargar ahorros: ${response.statusText} - ${errorData.message || 'Error desconocido'}`);
      }
      const data = await response.json();
      setAhorrosList(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchAhorrosForAllSocios = async () => {
    setLoading(true);
    setError(null);
    try {
      const url = `${SUPABASE_URL}/rest/v1/ahorros?select=*`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`
        }
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Error al cargar ahorros: ${response.statusText} - ${errorData.message || 'Error desconocido'}`);
      }
      const data = await response.json();
      setAhorrosList(data);
      setSelectedSocioAhorros(prev => {
        if (!prev) return prev;
        const detalle = data.filter(a => String(a.id_socio) === String(prev.id_socio));
        return { ...prev, ahorros_detalles: detalle,
          ahorro_acumulado: detalle.reduce((total, a) => total + (Number(a.ahorro_aportado) || 0), 0) };
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchSocios = async () => {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/socios?select=id_socio,nombre,apellido_paterno,apellido_materno`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`
        }
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Error al cargar socios: ${response.statusText} - ${errorData.message || 'Error desconocido'}`);
      }
      const data = await response.json();
      setSociosList(data);
    } catch (err) {
      console.error("Error al cargar socios para el modal:", err);
    }
  };

  const handleAddInputChange = (e) => {
    const { name, value } = e.target;
    setNewAhorro(prev => ({ ...prev, [name]: value }));
  };

  const handleRegisterAhorro = async (e) => {
    e.preventDefault();
    if (guardandoRegistroRef.current) return;
    setLoading(true);
    setError(null);
    setToastMessage('');

    const { id_socio, ahorro_aportado, forma_pago, multa_hoja_monto, afiliacion_papeleria_monto } = newAhorro;

    if (!id_socio) {
      setError('Debe seleccionar un socio.');
      setLoading(false);
      return;
    }
    if (parseFloat(ahorro_aportado) <= 0 || isNaN(parseFloat(ahorro_aportado))) {
      setError('El "Ahorro aportado" debe ser un número mayor a cero.');
      setLoading(false);
      return;
    }

    if (!formaPagoAhorroValida(forma_pago)) {
      setError('Selecciona si el ahorro se recibió en efectivo o por transferencia.');
      setLoading(false);
      return;
    }

    const parsedAfiliacionMonto = Number(afiliacion_papeleria_monto);
    if (pagarAfiliacion && (!vigenciaActual?.disponible || !Number.isFinite(parsedAfiliacionMonto) || parsedAfiliacionMonto <= 0)) {
      setError('Verifica la vigencia e ingresa un monto válido para la renovación de afiliación.');
      setLoading(false);
      return;
    }
    guardandoRegistroRef.current = true;
    const fecha = newAhorro.fecha || obtenerFechaLocal();

const ahora = new Date();
const horaLocal =
  String(ahora.getHours()).padStart(2, '0') +
  ':' +
  String(ahora.getMinutes()).padStart(2, '0') +
  ':' +
  String(ahora.getSeconds()).padStart(2, '0');

const fecha_hora = `${fecha}T${horaLocal}-06:00`;

    try {
      let periodoAfiliacion = null;
      if (pagarAfiliacion) {
        // Reconsultar antes de guardar: otro administrador pudo renovar desde
        // el módulo de Multas y Renovaciones mientras este formulario estaba abierto.
        const vigente = await consultarVigenciaAfiliacion(id_socio);
        setVigenciaAfiliacion(vigente);
        if (!vigente.disponible || vigente.periodo !== vigenciaActual.periodo) {
          cambiarPagoAfiliacion(false);
          throw new Error('La vigencia de afiliación cambió. Revísala y vuelve a guardar el ahorro.');
        }
        periodoAfiliacion = vigente.periodo;
      }
      const ahorroData = {
        id_socio: id_socio,
        ahorro_aportado: parseFloat(ahorro_aportado),
        forma_pago: forma_pago,
        fecha: fecha,
        fecha_hora: fecha_hora
      };

      const ahorroResponse = await fetch(`${SUPABASE_URL}/rest/v1/ahorros`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          Prefer: 'return=representation'
        },
        body: JSON.stringify(ahorroData)
      });

      if (!ahorroResponse.ok) {
        const errorData = await ahorroResponse.json();
        throw new Error(`Error al registrar ahorro: ${ahorroResponse.statusText} - ${errorData.message || 'Error desconocido'}`);
      }
      const addedAhorro = await ahorroResponse.json();
      const newAhorroId = addedAhorro[0].id_ahorro;

      const parsedMultaMonto = parseFloat(multa_hoja_monto);
      if (!isNaN(parsedMultaMonto) && parsedMultaMonto > 0) {
        const multaData = {
          id_socio: id_socio,
          monto_multa_hoja: parsedMultaMonto,
          multa_hoja: true,
          fecha_hora: fecha_hora
        };
        const multaResponse = await fetch(`${SUPABASE_URL}/rest/v1/pago_multas`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Prefer: 'return=representation'
          },
          body: JSON.stringify(multaData)
        });
        if (!multaResponse.ok) {
          const errorData = await multaResponse.json();
          console.error("Error al registrar multa:", errorData);
        } else {
          console.log("Multa registrada exitosamente:", multaData);
        }
      }

      if (pagarAfiliacion && periodoAfiliacion) {
        const afiliacionData = {
          id_socio: id_socio,
          monto_afiliacion_papeleria: parsedAfiliacionMonto,
          afiliacion_papeleria: true,
          fecha_hora: fecha_hora,
          periodo_renovacion: periodoAfiliacion,
          estatus: 'AFILIACION PAGADA'
        };
        try {
          const afiliacionResponse = await fetch(`${SUPABASE_URL}/rest/v1/pago_afiliaciones`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
              Prefer: 'return=representation'
            },
            body: JSON.stringify(afiliacionData)
          });
          if (!afiliacionResponse.ok) {
            const detalle = await afiliacionResponse.text();
            console.error("Error al registrar afiliación:", detalle);
            alert(afiliacionResponse.status === 409
              ? 'El ahorro se guardó, pero la afiliación no se registró porque el periodo ya está pagado.'
              : 'El ahorro se guardó, pero no se pudo registrar la afiliación. Verifica el historial antes de intentar pagarla de nuevo.');
          } else {
            alert('Afiliación registrada exitosamente.');
          }
        } catch (_) {
          alert('El ahorro se guardó, pero no se pudo confirmar la afiliación. Verifica el historial antes de intentar pagarla de nuevo.');
        }
      }

      setToastMessage('Ahorro registrado exitosamente');
      setPagarAfiliacion(false);
      setShowAddAhorroModal(false);
     setNewAhorro({
  id_socio: '',
  ahorro_aportado: '',
  forma_pago: '',
  multa_hoja_monto: '',
  afiliacion_papeleria_monto: '',
  fecha: obtenerFechaLocal()
});
      fetchGlobalAhorroStats();
      if (currentUserRole === 'usuario' && propIdSocio) {
        fetchAhorrosForUser(propIdSocio);
      } else if (currentUserRole === 'admin') {
        fetchAhorrosForAllSocios();
      }

    } catch (err) {
      setError(err.message);
    } finally {
      guardandoRegistroRef.current = false;
      setLoading(false);
      setTimeout(() => setToastMessage(''), 3000);
    }
  };

  const cerrarEdicionAhorro = () => {
    if (guardandoEdicionRef.current) return;
    if (edicionIncierta && !window.confirm('La respuesta del servidor no se confirmó. ¿Cerrar y consultar el saldo y el historial antes de hacer otra corrección?')) return;
    setShowEditModal(false);
    setEditingAhorro(null);
    setEdicionError('');
    setEdicionIncierta(false);
    setAdvertenciaCobertura(null);
    solicitudEdicionRef.current = null;
    if (edicionIncierta) {
      fetchAhorrosForAllSocios();
      fetchGlobalAhorroStats();
    }
  };

  const volverACorregirAhorro = () => {
    if (guardandoEdicionRef.current || edicionIncierta) return;
    solicitudEdicionRef.current = null;
    setAdvertenciaCobertura(null);
    setEdicionError('');
    setEditingAhorro(prev => prev ? { ...prev, pin: '' } : prev);
  };

  const handleUpdateAhorro = async (e) => {
    e.preventDefault();
    if (guardandoEdicionRef.current || currentUserRole !== 'admin' || !editingAhorro) return;
    setEdicionError('');
    const a = editingAhorro;
    const monto = String(a.ahorro_aportado);
    const forma = a.forma_pago || null;
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(monto) || Number(monto) <= 0 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(a.fecha) ||
        (forma !== null && !formaPagoAhorroValida(forma)) ||
        (a.forma_anterior !== null && forma === null) || !a.motivo.trim() || a.motivo.trim().length > 1000) {
      setEdicionError('Revisa el monto, la fecha, la forma de pago y el motivo obligatorio.');
      return;
    }
    if (!/^\d{6}$/.test(a.pin)) {
      setEdicionError('Captura tu PIN administrativo de seis dígitos.');
      return;
    }
    if (Number(monto) === Number(a.monto_anterior) && a.fecha === a.fecha_anterior && forma === a.forma_anterior) {
      setEdicionError('No hay cambios que registrar.');
      return;
    }
    guardandoEdicionRef.current = true;
    setGuardandoEdicion(true);
    let enviada = false;
    const antesIncierta = edicionIncierta;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data?.session?.access_token) throw new Error('Inicia sesión nuevamente.');
      if (!solicitudEdicionRef.current) {
        solicitudEdicionRef.current = {
          solicitud: crypto.randomUUID(), id_ahorro: String(a.id_ahorro), id_socio: String(a.id_socio),
          monto, fecha: a.fecha, forma_pago: forma, monto_anterior: a.monto_anterior,
          fecha_anterior: a.fecha_anterior, forma_anterior: a.forma_anterior, motivo: a.motivo.trim(),
          confirmacion_cobertura: null
        };
      }
      const solicitud = solicitudEdicionRef.current;
      enviada = true;
      const resp = await globalThis.fetch('/.netlify/functions/legacy-ahorros-edicion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token },
        body: JSON.stringify({ ...solicitud, pin: a.pin })
      });
      const resultado = await resp.json();
      if (!resp.ok) {
        if (resp.status < 500 && !antesIncierta) {
          enviada = false;
          if (!advertenciaCobertura) solicitudEdicionRef.current = null;
        }
        throw new Error(resultado?.message || 'No se pudo confirmar la modificación.');
      }
      if (resultado?.solicitud_id !== solicitud.solicitud) throw new Error('Respuesta de confirmación no válida.');
      if (resultado.requiere_confirmacion === true) {
        const advertencia = resultado.confirmacion_cobertura;
        if (!advertencia || !['saldo_antes', 'saldo_despues', 'deuda', 'sin_respaldo_antes', 'sin_respaldo_despues']
          .every(k => typeof advertencia[k] === 'string' && /^\d{1,30}(\.\d{1,12})?$/.test(advertencia[k]))) {
          throw new Error('No se pudo verificar la advertencia de cobertura.');
        }
        // El servidor no registró ni modificó nada. Mantener exactamente la
        // solicitud revisada y exigir una segunda autorización expresa con PIN.
        enviada = false;
        solicitudEdicionRef.current = { ...solicitud, confirmacion_cobertura: advertencia };
        setAdvertenciaCobertura(advertencia);
        setEdicionIncierta(false);
        return;
      }
      enviada = false;
      solicitudEdicionRef.current = null;
      setAdvertenciaCobertura(null);
      setShowEditModal(false);
      setEditingAhorro(null);
      setEdicionIncierta(false);
      setToastMessage('Modificación autorizada y registrada en el historial.');
      fetchGlobalAhorroStats();
      await fetchAhorrosForAllSocios();
      setTimeout(() => setToastMessage(''), 3000);
    } catch (err) {
      const incierta = enviada || antesIncierta;
      setEdicionIncierta(incierta);
      setEdicionError(incierta ? 'No se confirmó el resultado. Puedes reintentar con el mismo registro y un PIN válido, sin duplicar la modificación. ' + (err.message || '') : (err.message || 'No se pudo modificar el ahorro.'));
    } finally {
      setEditingAhorro(prev => prev ? { ...prev, pin: '' } : prev);
      guardandoEdicionRef.current = false;
      setGuardandoEdicion(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
  };

  const handleVerDetalles = (socioAhorro) => {
    setSelectedSocioAhorros(socioAhorro);
    setShowDetailsModal(true);
  };

  const handleEditarAhorro = (ahorro) => {
    if (currentUserRole !== 'admin' || !puedeEditarAportacion(ahorro)) return;
    const monto = Number(ahorro.ahorro_aportado).toFixed(2);
    setEditingAhorro({
      id_ahorro: ahorro.id_ahorro, id_socio: ahorro.id_socio,
      nombre: selectedSocioAhorros?.nombre_completo,
      ahorro_aportado: monto, monto_anterior: monto,
      fecha: ahorro.fecha, fecha_anterior: ahorro.fecha,
      forma_pago: ahorro.forma_pago || '', forma_anterior: ahorro.forma_pago ?? null,
      motivo: '', pin: ''
    });
    solicitudEdicionRef.current = null;
    setEdicionError('');
    setEdicionIncierta(false);
    setAdvertenciaCobertura(null);
    setShowEditModal(true);
  };

  // --- Flujos de retiro se mantienen (sin botón que los dispare) ---
  const handleRetirarAhorroClick = (socioAhorro) => {
    setSocioParaRetiro(socioAhorro);
    setRetiroMonto('');
    setShowRetiroModal(true);
  };
  const handleRetiroMontoChange = (e) => setRetiroMonto(e.target.value);

  const handleAplicarRetiro = async () => {
    const monto = parseFloat(retiroMonto);
    if (isNaN(monto) || monto <= 0) {
      alert('Por favor, ingrese un monto válido para retirar.');
      return;
    }
    if (monto > socioParaRetiro.ahorro_acumulado) {
      alert('El monto a retirar no puede ser mayor al ahorro acumulado.');
      return;
    }
    if (window.confirm(`¿Estás seguro que deseas retirar ${formatCurrency(monto)} del ahorro de ${socioParaRetiro.nombre_completo}?`)) {
      setLoading(true);
      setError(null);
      setToastMessage('');
      try {
        const currentDate = new Date();
       const fechaRetiro = obtenerFechaHoraLocalISO();

        const retiroData = {
          id_socio: socioParaRetiro.id_socio,
          monto_retirado: monto,
          fecha_retiro: fechaRetiro
        };
        const retiroResponse = await fetch(`${SUPABASE_URL}/rest/v1/retiros`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Prefer: 'return=representation'
          },
          body: JSON.stringify(retiroData)
        });
        if (!retiroResponse.ok) {
          const errorData = await retiroResponse.json();
          throw new Error(`Error al registrar retiro: ${retiroResponse.statusText} - ${errorData.message || 'Error desconocido'}`);
        }

        const nuevoAhorroRegistro = {
          id_socio: socioParaRetiro.id_socio,
          ahorro_aportado: -monto,
         fecha: obtenerFechaLocal(),
fecha_hora: `${obtenerFechaLocal()}T${new Date().toTimeString().slice(0, 8)}-06:00`,
          es_retiro: true
        };

        const nuevoAhorroResponse = await fetch(`${SUPABASE_URL}/rest/v1/ahorros`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Prefer: 'return=representation'
          },
          body: JSON.stringify(nuevoAhorroRegistro)
        });
        if (!nuevoAhorroResponse.ok) {
          const errorData = await nuevoAhorroResponse.json();
          throw new Error(`Error al registrar el retiro como ahorro negativo: ${nuevoAhorroResponse.statusText} - ${errorData.message || 'Error desconocido'}`);
        }

        setToastMessage('Retiro aplicado exitosamente.');
        setShowRetiroModal(false);
        fetchGlobalAhorroStats();
        if (currentUserRole === 'usuario' && propIdSocio) {
          fetchAhorrosForUser(propIdSocio);
        } else if (currentUserRole === 'admin') {
          fetchAhorrosForAllSocios();
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
        setTimeout(() => setToastMessage(''), 3000);
      }
    }
  };

  return (
   <div className="p-3 md:p-6 space-y-6">
     <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Ahorros</h2>
          <p className="text-slate-600">Consulta el detalle de las cuentas de los socios</p>
        </div>
        {currentUserRole === 'admin' && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => abrirHistorialAhorros()}
              className="w-full md:w-auto px-4 py-2 border border-slate-200 bg-white text-slate-700 rounded-xl hover:bg-slate-50 font-medium">
              Historial de modificaciones
            </button>
            <button
              onClick={abrirRegistroAhorro}
            className="w-full md:w-auto px-4 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors font-medium"
            >
              Registrar nuevo ahorro
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Tarjeta: Total de Socios con Ahorro */}
   <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Total de Socios con Ahorro</h3>
              <p className="text-2xl font-bold text-green-600">{totalSociosConAhorro.toLocaleString()}</p>
            </div>
          </div>
        </div>

        {/* Tarjeta: Ahorro Acumulado */}
     <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2m0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Ahorro Acumulado</h3>
              <ImportePrivado valor={formatCurrency(totalAhorroAcumulado)} className="text-2xl font-bold text-blue-600" />
            </div>
          </div>
        </div>
      </div>

   <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
        <div className="mb-6">
          <input
            type="text"
            placeholder="Buscar por ID de Socio o Nombre Completo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
        </div>

        {loading && <p className="text-center text-slate-600">Cargando ahorros...</p>}
        {error && !loading && <p className="text-center text-red-500">Error: {error}</p>}

        {!loading && !error && filteredAhorrosBySocio.length === 0 && (
          <p className="text-center text-slate-600">No hay ahorros registrados para los criterios de búsqueda.</p>
        )}
{!loading && !error && filteredAhorrosBySocio.length > 0 && (
  <>
    {/* Vista móvil */}
    <div className="md:hidden space-y-3">
      {filteredAhorrosBySocio.map((socioAhorro) => (
        <div
          key={socioAhorro.id_socio}
          className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
        >
          <div>
            <p className="text-xs text-slate-500">ID Socio</p>
            <p className="font-semibold text-slate-900">
              {socioAhorro.id_socio}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Nombre Completo</p>
            <p className="font-semibold text-slate-900">
              {socioAhorro.nombre_completo}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Ahorro Acumulado</p>
            <p className="text-lg font-bold text-green-600">
              {formatCurrency(socioAhorro.ahorro_acumulado)}
            </p>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <button
              onClick={() => handleVerDetalles(socioAhorro)}
              className="w-full px-3 py-2 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600 transition-colors"
            >
              Ver Detalles
            </button>

          </div>
        </div>
      ))}
    </div>

    {/* Vista escritorio */}
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              ID Socio
            </th>
            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Nombre Completo
            </th>
            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Ahorro Acumulado
            </th>
            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Acciones
            </th>
          </tr>
        </thead>

        <tbody>
          {filteredAhorrosBySocio.map((socioAhorro) => (
            <tr
              key={socioAhorro.id_socio}
              className="border-b border-slate-100 hover:bg-slate-50"
            >
              <td className="py-4 px-4 text-slate-700">
                {socioAhorro.id_socio}
              </td>

              <td className="py-4 px-4 font-medium text-slate-900">
                {socioAhorro.nombre_completo}
              </td>

              <td className="py-4 px-4 font-bold text-slate-900">
                {formatCurrency(socioAhorro.ahorro_acumulado)}
              </td>

              <td className="py-4 px-4">
                <div className="flex space-x-2">
                  <button
                    onClick={() => handleVerDetalles(socioAhorro)}
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors flex items-center"
                  >
                    <svg
                      className="w-4 h-4 mr-1"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                    Ver Detalles
                  </button>

                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </>
)}
</div>
    {/* Modal para Registrar Nuevo Ahorro */}
{showAddAhorroModal && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
    <div className="bg-white rounded-2xl shadow-xl p-4 md:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
      <h3 className="text-xl font-bold text-slate-900 mb-4">Registrar Nuevo Ahorro</h3>

      <form onSubmit={handleRegisterAhorro} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Seleccionar Socio</label>
          <SelectorSocioAhorro valor={newAhorro.id_socio} onChange={seleccionarSocioAhorro}
            disabled={loading} />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Ahorro Aportado</label>
          <CampoMontoAhorro
            name="ahorro_aportado" valor={newAhorro.ahorro_aportado}
            onChange={(valor) => setNewAhorro(prev => ({ ...prev, ahorro_aportado: valor }))}
            required disabled={loading}
          />
        </div>

        <div>
          <label htmlFor="forma-pago-nuevo-ahorro" className="block text-sm font-medium text-slate-700 mb-1">Forma de pago *</label>
          <select id="forma-pago-nuevo-ahorro" name="forma_pago" value={newAhorro.forma_pago}
            onChange={handleAddInputChange} required disabled={loading}
            className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">Seleccione la forma de pago</option>
            {formasPagoAhorro.map(forma => <option key={forma} value={forma}>{forma}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Fecha</label>

          <div className="flex gap-2">
            <input
              type="date"
              name="fecha"
              value={newAhorro.fecha}
              onChange={handleAddInputChange}
              className="flex-1 px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />

            <button
              type="button"
              onClick={() =>
                setNewAhorro((prev) => ({
                  ...prev,
                  fecha: obtenerFechaLocal(),
                }))
              }
              className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-medium hover:bg-slate-200"
            >
              Hoy
            </button>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Multa por Hoja (monto)</label>
          <CampoMontoAhorro
            name="multa_hoja_monto" valor={newAhorro.multa_hoja_monto}
            onChange={(valor) => setNewAhorro(prev => ({ ...prev, multa_hoja_monto: valor }))}
            disabled={loading}
          />
        </div>

        {newAhorro.id_socio && cargandoVigencia && (
          <p role="status" className="text-sm text-slate-500">Consultando vigencia de afiliación...</p>
        )}
        {newAhorro.id_socio && errorVigencia && (
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            {errorVigencia} Puedes registrar el ahorro sin cobrar afiliación.
          </p>
        )}
        {vigenciaActual && (
          <div className={'rounded-lg border p-3 text-sm space-y-2 ' +
            (vigenciaActual.disponible ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-green-200 bg-green-50 text-green-800')}>
            <p className="font-semibold">{textoVigenciaAfiliacion(vigenciaActual)}</p>
            <p>Vencimiento: {formatoFechaAfiliacion(vigenciaActual.periodo)}</p>
            {!vigenciaActual.disponible && <p>El pago se habilita el {formatoFechaAfiliacion(vigenciaActual.apertura)}.</p>}
            {vigenciaActual.disponible && (
              <>
                <label className="flex items-center gap-2 font-medium">
                  <input type="checkbox" checked={pagarAfiliacion} disabled={loading}
                    onChange={(e) => cambiarPagoAfiliacion(e.target.checked)} />
                  Pagar renovación con este ahorro (opcional)
                </label>
                {pagarAfiliacion && (
                  <div>
                    <label htmlFor="monto-afiliacion-ahorro" className="block text-sm font-medium text-slate-700 mb-1">Afiliación Papelería (monto)</label>
                    <input type="number" id="monto-afiliacion-ahorro" name="afiliacion_papeleria_monto"
                      value={newAhorro.afiliacion_papeleria_monto} onChange={handleAddInputChange}
                      placeholder="Ej: 15.00" step="0.01" min="0.01" required disabled={loading}
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {error && <p className="text-red-500 text-sm mt-2">{error}</p>}

        <div className="flex justify-end space-x-4 mt-6">
          <button
            type="button"
            onClick={() => { cambiarPagoAfiliacion(false); setShowAddAhorroModal(false); }}
            disabled={loading}
            className="px-5 py-2 bg-slate-200 text-slate-800 rounded-xl hover:bg-slate-300 transition-colors font-medium"
          >
            Cancelar
          </button>

          <button
            type="submit"
            className="px-5 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors font-medium"
            disabled={loading}
          >
            {loading ? 'Guardando...' : 'Guardar Ahorro'}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

      {/* Modal para Ver Detalles de Ahorros */}
      {showDetailsModal && selectedSocioAhorros && !showEditModal && !historialAhorros && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl p-4 md:p-6 max-w-5xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-slate-900 mb-4">Detalles de Ahorros para {selectedSocioAhorros.nombre_completo}</h3>
            <div className="overflow-x-auto mb-4">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-2 px-3 font-semibold text-slate-700">ID Ahorro</th>
                    <th className="text-left py-2 px-3 font-semibold text-slate-700">Monto</th>
                    <th className="text-left py-2 px-3 font-semibold text-slate-700">Forma de pago</th>
                    <th className="text-left py-2 px-3 font-semibold text-slate-700">Fecha</th>
                    <th className="text-left py-2 px-3 font-semibold text-slate-700">Hora de registro</th>
                    {currentUserRole === 'admin' && <th className="text-left py-2 px-3 font-semibold text-slate-700">Registrado por</th>}
                    {currentUserRole === 'admin' && <th className="text-left py-2 px-3 font-semibold text-slate-700">Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {selectedSocioAhorros.ahorros_detalles.map(ahorro => {
                    const { fecha, hora } = convertirFechaHoraLocal(ahorro.fecha_hora);
                    const montoDisplay = ahorro.es_retiro ? `-${formatCurrency(Math.abs(ahorro.ahorro_aportado))}` : formatCurrency(ahorro.ahorro_aportado);
                    const montoColorClass = ahorro.es_retiro || ahorro.compensacion_id ? 'text-red-600' : 'text-slate-900';
                    return (
                      <tr key={ahorro.id_ahorro} className="border-b border-slate-100">
                        <td className="py-2 px-3 text-slate-700">{ahorro.id_ahorro}</td>
                        <td className={`py-2 px-3 font-bold ${montoColorClass}`}>{montoDisplay}{ahorro.compensacion_id&&<p className="text-xs font-normal text-slate-600">Compensación de ahorro a deuda</p>}</td>
                        <td className="py-2 px-3 text-slate-700">{textoFormaPagoAhorro(ahorro)}</td>
                        <td className="py-2 px-3 text-slate-700 whitespace-nowrap">{fechaAhorroTexto(ahorro.fecha, fecha)}</td>
                        <td className="py-2 px-3 text-slate-700">{hora}</td>
                        {currentUserRole === 'admin' && <td className="py-2 px-3 text-slate-700 min-w-[150px]">{responsableAhorro(ahorro.id_ahorro)}</td>}
                        {currentUserRole === 'admin' && <td className="py-2 px-3">
                          {puedeEditarAportacion(ahorro) ?
                            <button type="button" onClick={() => handleEditarAhorro(ahorro)} disabled={loading}
                              className="px-3 py-1.5 rounded-lg text-green-700 hover:bg-green-50 font-medium">Editar</button> :
                            <span className="text-xs text-slate-500">Protegido</span>}
                        </td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {currentUserRole === 'admin' && <button type="button"
                onClick={() => abrirHistorialAhorros(selectedSocioAhorros.id_socio, selectedSocioAhorros.nombre_completo)}
                className="px-4 py-2 border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 font-medium">Historial de modificaciones</button>}
              <button
                onClick={() => setShowDetailsModal(false)}
                className="px-5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-medium"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modificación de una aportación, con PIN y auditoría */}
      {showEditModal && editingAhorro && currentUserRole === 'admin' && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl p-4 md:p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-slate-900">Editar ahorro #{editingAhorro.id_ahorro}</h3>
            <p className="text-sm text-slate-600 mb-4">{editingAhorro.nombre} · Socio #{editingAhorro.id_socio}</p>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 mb-4 text-sm">
              <p className="font-semibold text-slate-700">Registro original</p>
              <p className="text-lg font-bold text-slate-900">{formatCurrency(editingAhorro.monto_anterior)}</p>
              <p className="text-slate-600">{fechaAhorroTexto(editingAhorro.fecha_anterior)} · {editingAhorro.forma_anterior || 'Sin registrar'}</p>
            </div>
            <form onSubmit={handleUpdateAhorro} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Ahorro aportado corregido</label>
                <CampoMontoAhorro name="ahorro_aportado" valor={editingAhorro.ahorro_aportado}
                  onChange={valor => setEditingAhorro(prev => ({ ...prev, ahorro_aportado: valor }))}
                  required disabled={guardandoEdicion || edicionIncierta || !!advertenciaCobertura} />
                <p className="text-xs mt-1 text-slate-600">Diferencia en el saldo: {formatCurrency(Number(editingAhorro.ahorro_aportado || 0) - Number(editingAhorro.monto_anterior))}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Fecha de la aportación</label>
                <div className="flex gap-2">
                  <input type="date" name="fecha" required value={editingAhorro.fecha}
                    onChange={e => setEditingAhorro(prev => ({ ...prev, fecha: e.target.value }))}
                    disabled={guardandoEdicion || edicionIncierta || !!advertenciaCobertura}
                    className="min-w-0 flex-1 px-4 py-2 border border-slate-200 rounded-lg" />
                  <button type="button" disabled={guardandoEdicion || edicionIncierta || !!advertenciaCobertura}
                    onClick={() => setEditingAhorro(prev => ({ ...prev, fecha: obtenerFechaLocal() }))}
                    className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg">Hoy</button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Forma de pago</label>
                <select value={editingAhorro.forma_pago} disabled={guardandoEdicion || edicionIncierta || !!advertenciaCobertura}
                  onChange={e => setEditingAhorro(prev => ({ ...prev, forma_pago: e.target.value }))}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg">
                  {editingAhorro.forma_anterior === null && <option value="">Sin registrar (registro histórico)</option>}
                  {formasPagoAhorro.map(forma => <option key={forma} value={forma}>{forma}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Motivo de la modificación *</label>
                <textarea required rows={3} maxLength={1000} value={editingAhorro.motivo}
                  disabled={guardandoEdicion || edicionIncierta || !!advertenciaCobertura}
                  onChange={e => setEditingAhorro(prev => ({ ...prev, motivo: e.target.value }))}
                  placeholder="Explica por qué se corrige este registro"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg" />
              </div>
              {advertenciaCobertura && (
                <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 text-amber-950 p-3 space-y-3 text-sm">
                  <p className="font-bold">¿Autorizar modificación con menor cobertura?</p>
                  <p>La corrección aumentará la deuda sin respaldo de ahorro. La deuda pendiente no se modificará. Revisa las cifras y captura nuevamente tu PIN para autorizar esta excepción.</p>
                  <dl className="space-y-1.5">
                    {[
                      ['Aportación original', editingAhorro.monto_anterior],
                      ['Aportación corregida', editingAhorro.ahorro_aportado],
                      ['Ahorro actual del socio', advertenciaCobertura.saldo_antes],
                      ['Ahorro después de corregir', advertenciaCobertura.saldo_despues],
                      ['Deuda pendiente', advertenciaCobertura.deuda],
                      ['Deuda sin respaldo actual', advertenciaCobertura.sin_respaldo_antes],
                      ['Deuda sin respaldo después', advertenciaCobertura.sin_respaldo_despues]
                    ].map(([etiqueta, valor], i) => (
                      <div key={etiqueta} className="flex justify-between gap-3"><dt>{etiqueta}</dt>
                        <dd className={'font-semibold whitespace-nowrap ' + (i===6 ? 'text-amber-800' : '')}>{formatCurrency(valor)}</dd></div>
                    ))}
                  </dl>
                  <p className="text-xs">La autorización quedará registrada en el historial. Esta corrección no es un retiro de efectivo ni un pago al préstamo.</p>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tu PIN administrativo (6 dígitos) *</label>
                <input type="password" inputMode="numeric" autoComplete="off" required pattern="[0-9]{6}" maxLength={6}
                  disabled={guardandoEdicion} value={editingAhorro.pin}
                  onChange={e => setEditingAhorro(prev => ({ ...prev, pin: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                  placeholder="••••••" className="w-full px-4 py-2 border border-slate-200 rounded-lg" />
                <p className="text-xs text-slate-500 mt-2">El historial conservará los valores originales, la corrección, el motivo, la fecha y tu identidad administrativa. No se guardará tu PIN.</p>
              </div>
              {edicionError && <p role="alert" className="text-red-700 bg-red-50 rounded-lg p-3 text-sm">{edicionError}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                {advertenciaCobertura && !edicionIncierta && (
                  <button type="button" disabled={guardandoEdicion} onClick={volverACorregirAhorro}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl font-medium">Volver a editar</button>
                )}
                <button type="button" onClick={cerrarEdicionAhorro} disabled={guardandoEdicion}
                  className="px-4 py-2 bg-slate-200 text-slate-800 rounded-xl font-medium">Cancelar</button>
                <button type="submit" disabled={guardandoEdicion || !editingAhorro.motivo.trim() || editingAhorro.pin.length !== 6}
                  className="px-4 py-2 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 disabled:opacity-50">
                  {guardandoEdicion ? 'Autorizando...' : edicionIncierta ? 'Reintentar confirmación' : advertenciaCobertura ? 'Autorizar con advertencia' : 'Autorizar modificación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Historial de modificaciones, consulta administrativa */}
      {historialAhorros && currentUserRole === 'admin' && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl p-4 md:p-6 max-w-5xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Historial de modificaciones de ahorros</h3>
                <p className="text-sm text-slate-600">{historialAhorros.nombre || 'Todos los socios'}</p>
              </div>
              <button type="button" onClick={() => setHistorialAhorros(null)}
                className="px-4 py-2 border border-slate-200 rounded-xl font-medium">{historialAhorros.idSocio !== null ? 'Volver a detalles' : 'Cerrar'}</button>
            </div>
            {historialCargando && <p className="text-sm text-slate-600 py-4">Cargando historial...</p>}
            {historialError && <div className="bg-red-50 text-red-700 rounded-lg p-3 text-sm" role="alert">{historialError}
              <button type="button" onClick={() => setHistorialAhorros(prev => ({ ...prev }))}
                className="ml-2 font-semibold underline">Reintentar</button></div>}
            {historialDatos && !historialCargando && !historialError && (
              <>
                {historialDatos.movimientos.length === 0 && <p className="text-slate-600 py-4">No hay modificaciones registradas.</p>}
                <div className="space-y-3">
                  {historialDatos.movimientos.map(m => (
                    <article key={m.solicitud_id} className="border border-slate-200 rounded-xl p-4">
                      <div className="flex flex-wrap justify-between gap-2 mb-3">
                        <div><p className="font-semibold text-slate-900">{m.socio_nombre} · Socio #{m.id_socio}</p>
                          <p className="text-sm text-slate-600">Ahorro #{m.id_ahorro}</p></div>
                        <div className="text-sm text-slate-600">
                          <p className="font-semibold">{m.actor_nombre} · Admin #{m.actor_usuario}</p>
                          <p>{new Date(m.registrado_en).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {[['Antes', m.antes, m.saldo_antes], ['Después', m.despues, m.saldo_despues]].map(([titulo, v, saldo]) => (
                          <div key={titulo} className={'rounded-lg p-3 text-sm ' + (titulo === 'Antes' ? 'bg-slate-50' : 'bg-green-50')}>
                            <p className="font-medium text-slate-600">{titulo}</p>
                            <p className="font-bold text-lg text-slate-900">{formatCurrency(v.monto)}</p>
                            <p>{fechaAhorroTexto(v.fecha)} · {v.forma_pago || 'Sin registrar'}</p>
                            <p className="text-xs text-slate-600 mt-2">Saldo del socio: {formatCurrency(saldo)}</p>
                          </div>
                        ))}
                      </div>
                      <p className="text-sm text-slate-600 mt-3">Deuda al autorizar: {formatCurrency(m.deuda)}</p>
                      {m.confirmacion_cobertura && (
                        <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 p-2 text-sm text-amber-900">
                          <p className="font-semibold">Excepción de cobertura autorizada con PIN</p>
                          <p>Deuda sin respaldo: {formatCurrency(m.confirmacion_cobertura.sin_respaldo_antes)} → {formatCurrency(m.confirmacion_cobertura.sin_respaldo_despues)}</p>
                        </div>
                      )}
                      <p className="text-sm text-slate-700 mt-2 break-words"><span className="font-semibold">Motivo:</span> {m.motivo}</p>
                    </article>
                  ))}
                </div>
                <div className="flex flex-wrap justify-between items-center gap-2 pt-4 mt-4 border-t border-slate-100">
                  <p className="text-sm text-slate-600">{historialDatos.total} modificaciones · Página {historialAhorros.pagina + 1} de {Math.max(1, Math.ceil(historialDatos.total / 20))}</p>
                  <div className="flex gap-2">
                    <button type="button" disabled={historialAhorros.pagina === 0}
                      onClick={() => setHistorialAhorros(prev => ({ ...prev, pagina: prev.pagina - 1 }))}
                      className="px-3 py-2 border rounded-lg text-sm disabled:opacity-40">Anterior</button>
                    <button type="button" disabled={(historialAhorros.pagina + 1) * 20 >= historialDatos.total}
                      onClick={() => setHistorialAhorros(prev => ({ ...prev, pagina: prev.pagina + 1 }))}
                      className="px-3 py-2 border rounded-lg text-sm disabled:opacity-40">Siguiente</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal para Retirar Ahorro (sigue presente pero sin botón para abrirlo) */}
      {showRetiroModal && socioParaRetiro && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl p-4 md:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-slate-900 mb-4">Retirar Ahorro</h3>
            <form onSubmit={(e) => { e.preventDefault(); handleAplicarRetiro(); }} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">ID del Socio</label>
                <input
                  type="text"
                  value={socioParaRetiro.id_socio}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg bg-slate-100"
                  disabled
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nombre del Socio</label>
                <input
                  type="text"
                  value={socioParaRetiro.nombre_completo}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg bg-slate-100"
                  disabled
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Monto a retirar</label>
                <input
                  type="number"
                  name="retiro_monto"
                  value={retiroMonto}
                  onChange={(e) => setRetiroMonto(e.target.value)}
                  placeholder="Ej: 50.00"
                  step="0.01"
                  min="0.01"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>
              {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
              <div className="flex justify-end space-x-4 mt-6">
                <button
                  type="button"
                  onClick={() => setShowRetiroModal(false)}
                  className="px-5 py-2 bg-slate-200 text-slate-800 rounded-xl hover:bg-slate-300 transition-colors font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors font-medium"
                  disabled={loading}
                >
                  {loading ? 'Aplicando...' : 'Aplicar Retiro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-4 right-4 bg-green-500 text-white px-6 py-3 rounded-xl shadow-lg transition-opacity duration-300 z-50">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default AhorrosModule;
