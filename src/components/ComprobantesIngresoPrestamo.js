import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabaseClient';
import { ProtectedLink, ProtectedFrame, ProtectedImage } from './ProtectedAsset';

const BUCKET = 'documentos-prestamos';
const URL_STORAGE = 'https://ubfkhtkmlvutwdivmoff.supabase.co/storage/v1/object/public/';
const EXTENSIONES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
export const referenciaPrivada = (bucket, path) =>
  URL_STORAGE + encodeURIComponent(bucket) + '/' + String(path).split('/').map(encodeURIComponent).join('/');

export const validarComprobanteIngreso = file => {
  if (!file) return '';
  if (!EXTENSIONES[file.type]) return 'Solo se permiten archivos PDF, JPG o PNG.';
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 10 * 1024 * 1024) return 'El archivo debe pesar entre 1 byte y 10 MB.';
  if (!String(file.name || '').trim() || file.name.length > 255) return 'El nombre del archivo no es válido.';
  return '';
};

export async function listarComprobantesIngreso({ idSocio = null, idPrestamo = null, soloPendientes = false } = {}) {
  const { data, error } = await supabase.rpc('legacy_comprobantes_ingreso_listado', {
    p_id_socio: idSocio, p_id_prestamo: idPrestamo, p_solo_pendientes: soloPendientes
  });
  if (error || !Array.isArray(data)) throw new Error('No se pudieron consultar los comprobantes de ingresos.');
  return data;
}

export async function guardarComprobanteIngreso({ file, idPrestamo, idSocio }) {
  const invalido = validarComprobanteIngreso(file);
  if (!file || invalido) throw new Error(invalido || 'Selecciona un comprobante.');
  const ids = [idPrestamo, idSocio].map(Number);
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('Identificación de préstamo o socio inválida.');
  const ruta = 'prestamo_' + ids[0] + '/comprobante_ingresos/comprobante_' + crypto.randomUUID() + '.' + EXTENSIONES[file.type];
  const { error: errorSubida } = await supabase.storage.from(BUCKET).upload(ruta, file, { upsert: false, contentType: file.type });
  if (errorSubida) throw new Error('No se pudo subir el comprobante. Puedes adjuntarlo más tarde.');
  try {
    const { data, error } = await supabase.rpc('legacy_comprobante_ingreso_registrar', {
      p_id_prestamo: ids[0], p_id_socio: ids[1], p_ruta: ruta, p_nombre: file.name
    });
    if (!error && data?.adjunto === true && data.ruta === ruta) return data;
  } catch (_) { /* Consultar el estado real antes de afirmar que no se registró. */ }
  // Una respuesta perdida no implica necesariamente que falló el registro.
  let actual;
  try { actual = await listarComprobantesIngreso({ idSocio: ids[1], idPrestamo: ids[0] }); }
  catch (_) { throw new Error('No se pudo confirmar el registro del comprobante. Consulta el expediente antes de reintentar.'); }
  const fila = actual.find(x => Number(x.id_prestamo) === ids[0]);
  if (fila?.adjunto && fila.ruta === ruta) return { id_prestamo: ids[0], ruta, adjunto: true };
  // No borrar el archivo si la confirmación fue incierta: una operación
  // concurrente todavía podría vincularlo. Solo las referencias vinculadas se muestran.
  if (fila?.adjunto) throw new Error('El préstamo ya tiene otro comprobante adjunto. No se reemplazó.');
  throw new Error('El comprobante no quedó vinculado al préstamo. Puedes adjuntarlo desde su expediente.');
}

// Selector reutilizado en el alta y en la regularización de documentos pendientes.
export function SelectorComprobanteIngreso({ archivo, onChange, disabled = false }) {
  const [error, setError] = useState('');
  return (
    <div className="space-y-2">
      <input type="file" accept="application/pdf,image/jpeg,image/png" disabled={disabled}
        aria-label="Adjuntar comprobante de ingresos"
        className="block w-full text-sm text-slate-700 file:mr-2 file:py-2 file:px-3 file:border-0 file:rounded-lg file:bg-slate-100 file:text-slate-800 disabled:opacity-50"
        onChange={e => {
          const f = e.target.files?.[0] || null;
          const mensaje = validarComprobanteIngreso(f);
          setError(mensaje);
          onChange(mensaje ? null : f);
          e.target.value = '';
        }} />
      {archivo && <div className="flex gap-2 justify-between items-center text-xs bg-emerald-50 text-emerald-800 rounded-lg p-2">
        <span className="break-all">{archivo.name}</span>
        <button type="button" disabled={disabled} onClick={() => { onChange(null); setError(''); }} className="underline shrink-0">Quitar</button>
      </div>}
      {error && <p className="text-xs text-red-700" role="alert">{error} No se seleccionó ningún archivo.</p>}
      <p className="text-xs text-slate-500">PDF, JPG o PNG · Máximo 10 MB</p>
    </div>
  );
}

function FilaComprobante({ registro, onActualizado, onVer }) {
  const [archivo, setArchivo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const enCurso = useRef(false);
  const guardar = async () => {
    if (enCurso.current || !archivo) return;
    enCurso.current = true; setOcupado(true); setError('');
    try {
      await guardarComprobanteIngreso({ file: archivo, idPrestamo: registro.id_prestamo, idSocio: registro.id_socio });
      setArchivo(null);
      await onActualizado();
    } catch (err) { setError(err.message || 'No se pudo adjuntar.'); }
    finally { enCurso.current = false; setOcupado(false); }
  };
  return (
    <div className="rounded-xl p-3 border border-slate-200 bg-white space-y-2">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">{registro.tipo}</p>
          <p className="text-xs text-slate-500">Préstamo #{registro.numero_prestamo_socio ?? registro.id_prestamo} · ID {registro.id_prestamo}</p>
        </div>
        <span className={'text-xs px-2 py-1 rounded-full font-medium self-start ' + (registro.adjunto ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800')}>
          {registro.adjunto ? 'Adjunto' : 'Pendiente'}
        </span>
      </div>
      {registro.adjunto ? (
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs text-slate-600 break-all">{registro.nombre_archivo}</span>
          <button type="button" onClick={() => onVer(registro)}
            className="px-3 py-1.5 text-sm rounded-lg text-blue-700 bg-blue-50">Ver comprobante</button>
          <ProtectedLink href={referenciaPrivada(BUCKET, registro.ruta)} download
            className="px-3 py-1.5 text-sm rounded-lg text-slate-700 bg-slate-100">Descargar</ProtectedLink>
        </div>
      ) : (
        <>
          <SelectorComprobanteIngreso archivo={archivo} onChange={setArchivo} disabled={ocupado} />
          <button type="button" disabled={!archivo || ocupado} onClick={guardar}
            className="px-3 py-2 text-sm font-medium bg-emerald-600 text-white rounded-lg disabled:opacity-50">
            {ocupado ? 'Adjuntando...' : 'Adjuntar comprobante'}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

// La consulta no depende de un archivo local ni de un estado de formulario:
// Cualquier administrador puede regularizar el pendiente del préstamo existente.
export default function ComprobantesIngresoPrestamo({ idSocio, idPrestamo = null, soloPendientes = false,
  ocultarVacio = false, onActualizado, onVer }) {
  const [registros, setRegistros] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [vista, setVista] = useState(null);
  const [aviso, setAviso] = useState('');
  const secuencia = useRef(0);
  const recargar = useCallback(async () => {
    const actual = ++secuencia.current;
    setCargando(true); setError('');
    try {
      const filas = await listarComprobantesIngreso({ idSocio, idPrestamo, soloPendientes });
      if (actual === secuencia.current) setRegistros(filas);
    } catch (err) {
      if (actual === secuencia.current) { setRegistros([]); setError(err.message); }
    } finally { if (actual === secuencia.current) setCargando(false); }
  }, [idSocio, idPrestamo, soloPendientes]);
  useEffect(() => {
    void recargar();
    return () => { secuencia.current++; };
  }, [recargar]);
  const completar = async () => {
    await recargar();
    setAviso('Comprobante adjuntado correctamente.');
    if (onActualizado) await onActualizado();
  };
  if (ocultarVacio && !cargando && !error && !registros.length && !aviso) return null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-800">{soloPendientes ? 'Comprobantes de ingresos pendientes' : 'Comprobantes de ingresos'}</p>
      {cargando && <p className="text-xs text-slate-500">Consultando comprobantes...</p>}
      {error && <p className="text-xs text-red-700" role="alert">{error} <button type="button" onClick={recargar} className="underline">Reintentar</button></p>}
      {aviso && <p className="text-xs text-emerald-700" role="status">{aviso}</p>}
      {!cargando && !error && !registros.length && <p className="text-xs text-slate-500">{soloPendientes ? 'Sin comprobantes pendientes.' : 'No hay comprobantes aplicables.'}</p>}
      {!cargando && !error && registros.map(r => (
        <FilaComprobante key={r.id_prestamo} registro={r}
          onActualizado={completar} onVer={onVer ? item => onVer(item.ruta) : setVista} />
      ))}
      {vista && <div className="fixed inset-0 z-[10000] bg-black/70 flex justify-center items-center p-3">
        <div className="bg-white flex flex-col rounded-xl w-full max-w-5xl h-[90vh] overflow-hidden">
          <div className="p-3 flex items-center justify-between gap-3 border-b">
            <p className="font-semibold truncate">{vista.nombre_archivo}</p>
            <button type="button" className="px-3 py-2 rounded-lg bg-slate-100" onClick={() => setVista(null)}>Cerrar</button>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            {vista.ruta.endsWith('.pdf') ?
              <ProtectedFrame src={referenciaPrivada(BUCKET, vista.ruta)} title={vista.nombre_archivo} className="w-full h-full" /> :
              <ProtectedImage src={referenciaPrivada(BUCKET, vista.ruta)} alt={vista.nombre_archivo} className="mx-auto max-w-full max-h-full object-contain" />}
          </div>
          <ProtectedLink href={referenciaPrivada(BUCKET, vista.ruta)} download className="p-3 text-center text-blue-700">Descargar comprobante</ProtectedLink>
        </div>
      </div>}
    </div>
  );
}
