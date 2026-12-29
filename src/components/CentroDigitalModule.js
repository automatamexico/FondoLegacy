import ComprobantesIngresoPrestamo, { referenciaPrivada, listarComprobantesIngreso } from './ComprobantesIngresoPrestamo';
import { ProtectedImage, ProtectedLink, ProtectedFrame } from './ProtectedAsset';
import { supabase, authenticatedFetch as fetch } from '../supabaseClient';
// src/components/CentroDigitalModule.js
import React, { useMemo, useState, useEffect, useRef } from 'react';
import CameraCaptureModal from './CameraCaptureModal';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

// ====== utilidades ======
const headersJSON = () => ({
  'Content-Type': 'application/json',
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
});

const headersSB = {
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
};

const BUCKET_FONDO = 'fondo-documentos';

// Se normalizan tanto las referencias relativas como las URL históricas de
// Storage. No se guardan URLs firmadas, no se hacen públicos los archivos.
const BUCKETS_EXPEDIENTE = new Set(['fotos-socios', 'documentos-socios', 'avales-y-varios',
  'documentos-identidad-socios', 'beneficiarios_fondo', 'documentos-prestamos',
  'Fotos-Afiliados', 'Beneficiarios-Afore', 'fondo-documentos']);
const referenciaExpediente = (valor, bucketOriginal = null) => {
  if (typeof valor !== 'string' || !valor.trim()) return null;
  let bucket = bucketOriginal, path = valor.trim();
  try {
    if (/^https?:\/\//i.test(path) || path.startsWith('/storage/v1/')) {
      const u = new URL(path, SUPABASE_URL);
      if (u.origin !== new URL(SUPABASE_URL).origin) return null;
      const m = u.pathname.match(/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/);
      if (!m) return null;
      bucket = decodeURIComponent(m[1]); path = decodeURIComponent(m[2]);
    } else if (!bucketOriginal || /^[a-z]+:/i.test(path) || path.startsWith('/')) return null;
    if (!BUCKETS_EXPEDIENTE.has(bucket) || !path || path.split('/').some(p => !p || p === '.' || p === '..') ||
      path.includes('\\') || /[\x00-\x1f]/.test(path)) return null;
    return { bucket, path, url: referenciaPrivada(bucket, path), key: bucket + ':' + path };
  } catch (_) { return null; }
};
// Usar la misma fuente de comprobantes que la ficha de Socios, sin depender
// únicamente de la consulta general. Un archivo adjunto prevalece como tarjeta
// propia, y las referencias repetidas se agrupan por bucket y ruta.
const comprobantesComoDocumentos = (registros, idSocio) => registros
  .filter(r => r && r.adjunto === true && String(r.id_socio) === String(idSocio) &&
    /^\d+$/.test(String(r.id_prestamo)) && Number(r.id_prestamo) > 0 &&
    typeof r.ruta === 'string' && r.ruta.startsWith('prestamo_' + r.id_prestamo + '/comprobante_ingresos/'))
  .map(r => ({
    clave: 'ingreso:' + r.id_prestamo,
    tipo_documento: 'Comprobante de ingresos' + (r.tipo ? ' · ' + r.tipo : ''),
    nombre_documento: r.nombre_archivo || 'Comprobante de ingresos',
    referencia: r.ruta, bucket: 'documentos-prestamos',
    fecha_subida: r.registrado_en, origen: 'Préstamos',
    id_prestamo: r.id_prestamo, numero_prestamo_socio: r.numero_prestamo_socio
  }));

const normalizarExpediente = (datos, comprobantes = [], idSocio = null) => {
  const filas = new Map();
  const foto = referenciaExpediente(datos.foto_url, 'fotos-socios');
  const ingresos = comprobantesComoDocumentos(comprobantes, idSocio);
  [...ingresos, ...datos.documentos].forEach((doc, i) => {
    const ref = referenciaExpediente(doc.referencia, doc.bucket);
    // Foto principal ya tiene su propia tarjeta.
    if (foto && ref?.key === foto.key) return;
    const key = ref?.key || 'no-localizable:' + i;
    const esIngreso = String(doc.clave || '').startsWith('ingreso:');
    const prestamo = doc.id_prestamo != null
      ? 'Préstamo #' + (doc.numero_prestamo_socio ?? doc.id_prestamo) + ' (ID ' + doc.id_prestamo + ')' : null;
    const origen = [doc.origen, prestamo].filter(Boolean).join(' · ');
    if (filas.has(key)) {
      const previo = filas.get(key);
      if (!previo.origenes.includes(origen)) previo.origenes.push(origen);
      if (!previo.tipos.includes(doc.tipo_documento)) previo.tipos.push(doc.tipo_documento);
      previo.es_comprobante_ingreso = previo.es_comprobante_ingreso || esIngreso;
      return;
    }
    const nombre = doc.nombre_documento || ref?.path.split('/').pop() || 'Documento';
    filas.set(key, {
      id_documento: key, nombre_documento: nombre, tipos: [doc.tipo_documento],
      origenes: [origen], url_documento: ref?.url || '',
      archivo_nombre: ref?.path.split('/').pop() || nombre,
      fecha_subida: doc.fecha_subida, es_comprobante_ingreso: esIngreso,
      es_imagen: /\.(png|jpe?g|webp|gif)$/i.test(ref?.path || nombre)
    });
  });
  return { foto: foto?.url || datos.foto_url || '', documentos: [...filas.values()] };
};

// Storage devuelve carpetas virtuales con id=null. Recorremos todos los
// prefijos y sus páginas, conservando la ruta exacta de cada documento.
// El SDK usa la sesión de Auth y las políticas RLS vigentes.
async function listarArchivosFondo(storage) {
  const limit = 100;
  const folders = [''];
  const visited = new Set();
  const files = new Map();

  while (folders.length) {
    const prefix = folders.pop();
    if (visited.has(prefix)) continue;
    visited.add(prefix);

    let offset = 0;
    while (true) {
      const { data, error } = await storage.list(prefix, {
        limit,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error) throw error;
      const rows = data || [];
      for (const item of rows) {
        if (!item?.name || item.name === '.emptyFolderPlaceholder') continue;
        const objectKey = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id == null) {
          if (!visited.has(objectKey)) folders.push(objectKey);
          continue;
        }
        files.set(objectKey, {
          ...item,
          objectKey,
          folder: prefix,
          displayName: item.name.replace(/^\d{13}_/, ''),
        });
      }
      if (rows.length < limit) break;
      offset += rows.length;
    }
  }
  const timeOf = (file) => Date.parse(file.updated_at || file.created_at || '') || 0;
  return [...files.values()].sort(
    (a,b) => timeOf(b)-timeOf(a) || a.objectKey.localeCompare(b.objectKey,'es')
  );
}


// Quita acentos, espacios dobles y caracteres problemáticos en keys del Storage.
function slugifyFilename(name) {
  const map = {
    á:'a', é:'e', í:'i', ó:'o', ú:'u', ü:'u', ñ:'n',
    Á:'A', É:'E', Í:'I', Ó:'O', Ú:'U', Ü:'U', Ñ:'N'
  };
  const cleaned = name
    .replace(/[áéíóúüñÁÉÍÓÚÜÑ]/g, m => map[m] || m)
    .replace(/[^\w.\- ()[\]]/g, '-') // permite letras, números, _, -, ., espacios y ()[]
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

// Dado un file, construye una ruta ordenada por fecha para el bucket
function buildObjectKey(file) {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const ts = Date.now();
  const safeName = slugifyFilename(file.name);
  // Carpeta por año/mes/día
  return `${yyyy}/${mm}/${dd}/${ts}_${safeName}`;
}

// SOLO previsualizables en navegador
function isPreviewable(name = '') {
  const n = name.toLowerCase();
  return (
    n.endsWith('.pdf') ||
    n.endsWith('.png') ||
    n.endsWith('.jpg') ||
    n.endsWith('.jpeg') ||
    n.endsWith('.gif') ||
    n.endsWith('.webp')
  );
}

function formatBytes(b) {
  if (!b && b !== 0) return '-';
  const units = ['B','KB','MB','GB','TB'];
  let i = 0; let v = b;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(1)} ${units[i]}`;
}

function formatFechaCorta(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleString('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

const CentroDigitalModule = () => {
  // --- búsqueda y selección de socio ---
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedSocio, setSelectedSocio] = useState(null);
  const selectedSocioRef = useRef(null);
  const docsRequest = useRef(0);
  const [docsConsultado, setDocsConsultado] = useState(false);

  // --- listado de documentos consultados de un socio (SECCIÓN EXISTENTE) ---
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState('');
  const [docsIngresosError, setDocsIngresosError] = useState('');
  const [documentosSocio, setDocumentosSocio] = useState([]);
  const [fotoUrlSocio, setFotoUrlSocio] = useState('');

// --- visor interno de imágenes y documentos ---
const [showPreviewModal, setShowPreviewModal] =
  useState(false);

const [previewUrl, setPreviewUrl] =
  useState('');

const [previewNombre, setPreviewNombre] =
  useState('');

const [previewTipo, setPreviewTipo] =
  useState('');
const [previewFondoFile, setPreviewFondoFile] = useState(null);
  
  // --- modal subida (SECCIÓN EXISTENTE) ---
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [showCameraModal, setShowCameraModal] =
  useState(false);

const [subiendoFotoCamara, setSubiendoFotoCamara] =
  useState(false);

  const authHeaders = useMemo(() => headersJSON(), []);

  // ====== NUEVA SECCIÓN: "Documentos y contratos del Fondo" ======
  const [fondoFiles, setFondoFiles] = useState([]);
  const [fondoSearch, setFondoSearch] = useState('');
  const [fondoBusy, setFondoBusy] = useState(false);
  const [fondoUploading, setFondoUploading] = useState(false);
  const fondoRequest = useRef(0);
  const [fondoLoading, setFondoLoading] = useState(false);
  const [fondoError, setFondoError] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const dropZoneRef = useRef(null);

  useEffect(() => {
  if (showPreviewModal) {
    document.body.style.overflow = 'hidden';
  } else {
    document.body.style.overflow = '';
  }

  return () => {
    document.body.style.overflow = '';
  };
}, [showPreviewModal]);

  // ====================== Funciones EXISTENTES (no tocar lógica previa) ======================
  const handleSearch = async (e) => {
    const term = e.target.value;
    setSearchTerm(term);
    selectedSocioRef.current = null;
    docsRequest.current++;
    setDocsLoading(false);
    setDocsConsultado(false);
    setSelectedSocio(null);
    setDocumentosSocio([]);
    setFotoUrlSocio('');
    setDocsError('');
    setDocsIngresosError('');

    if (!term || term.trim().length < 1) {
      setSearchResults([]);
      return;
    }

    try {
      const resp = await fetch(
        `${SUPABASE_URL}/rest/v1/socios?select=id_socio,nombre,apellido_paterno,apellido_materno`,
        { headers: authHeaders }
      );
      if (!resp.ok) throw new Error('No se pudieron buscar socios');
      const all = await resp.json();

      const lower = term.toLowerCase();
      const filtered = all.filter(
        (s) =>
          s.id_socio.toString().includes(lower) ||
          `${s.nombre} ${s.apellido_paterno} ${s.apellido_materno}`
            .toLowerCase()
            .includes(lower)
      );
      setSearchResults(filtered.slice(0, 10));
    } catch {
      setSearchResults([]);
    }
  };

  const handleSelectSocio = (socio) => {
    selectedSocioRef.current = socio.id_socio;
    docsRequest.current++;
    setDocsLoading(false);
    setDocsConsultado(false);
    setSelectedSocio(socio);
    setSearchTerm(`ID: ${socio.id_socio} — ${socio.nombre} ${socio.apellido_paterno} ${socio.apellido_materno}`);
    setSearchResults([]);
    setDocumentosSocio([]);
    setFotoUrlSocio('');
    setDocsError('');
    setDocsIngresosError('');
  };

const abrirPreview = ({
  url,
  nombre = 'Documento',
  tipo = '',
  fondoFile = null,
}) => {
  if (!url) return;

  const nombreLower = String(nombre || '')
    .toLowerCase();

  const esImagen =
    tipo === 'imagen' ||
    nombreLower.endsWith('.png') ||
    nombreLower.endsWith('.jpg') ||
    nombreLower.endsWith('.jpeg') ||
    nombreLower.endsWith('.gif') ||
    nombreLower.endsWith('.webp');

  setPreviewFondoFile(fondoFile);
  setPreviewUrl(url);
  setPreviewNombre(nombre);
  setPreviewTipo(
    esImagen ? 'imagen' : 'pdf'
  );

  setShowPreviewModal(true);
};

const cerrarPreview = () => {
  setShowPreviewModal(false);
  setPreviewFondoFile(null);
  setPreviewUrl('');
  setPreviewNombre('');
  setPreviewTipo('');
};
  
  const consultarDocumentacion = async (idSocioSolicitado) => {
    // Eventos onClick no son identificadores de socio.
    const id = typeof idSocioSolicitado === 'number' || typeof idSocioSolicitado === 'string'
      ? idSocioSolicitado : selectedSocioRef.current;
    if (id == null || String(id) !== String(selectedSocioRef.current)) return;
    const actual = ++docsRequest.current;
    setDocsLoading(true);
    setDocsError('');
    setDocsIngresosError('');
    setDocsConsultado(false);
    setDocumentosSocio([]);
    setFotoUrlSocio('');
    try {
      const [{ data, error }, ingresos] = await Promise.all([
        supabase.rpc('legacy_expediente_documental_socio', { p_id_socio: id }),
        listarComprobantesIngreso({ idSocio: id, soloPendientes: false })
          .then(registros => ({ registros, error: false }))
          .catch(() => ({ registros: [], error: true }))
      ]);
      if (error || !data || !Array.isArray(data.documentos)) throw new Error('No se pudo consultar el expediente documental completo. Intenta nuevamente.');
      const resultado = normalizarExpediente(data, ingresos.registros, id);
      if (actual !== docsRequest.current) return;
      if (ingresos.error) setDocsIngresosError('No se pudo verificar el listado adicional de comprobantes de ingresos. Los documentos del expediente general siguen disponibles.');
      setFotoUrlSocio(resultado.foto);
      setDocumentosSocio(resultado.documentos);
      setDocsConsultado(true);
    } catch (err) {
      if (actual === docsRequest.current) setDocsError(err.message || 'Ocurrió un error al consultar la documentación.');
    } finally {
      if (actual === docsRequest.current) setDocsLoading(false);
    }
  };

  const subirArchivoSocio = async (file, tipo) => {
    setUploadError('');
    if (!selectedSocio) {
      setUploadError('Selecciona primero un socio.');
     return false;
    }
    try {
      const isImage = file.type === 'image/png' || file.type === 'image/jpeg';
      const isPdf = file.type === 'application/pdf';

      if (tipo === 'foto' && !isImage) throw new Error('La foto debe ser JPG o PNG');
      if (tipo !== 'foto' && !isPdf) throw new Error('Los documentos deben ser PDF');

      let bucket = '';
      let path = '';
      if (tipo === 'foto') {
        bucket = 'fotos-socios';
        path = `socio_${selectedSocio.id_socio}/${Date.now()}_${slugifyFilename(file.name)}`;
      } else if (tipo === 'ine' || tipo === 'comprobante') {
        bucket = 'documentos-socios';
        path = `socio_${selectedSocio.id_socio}/${tipo}_${Date.now()}_${slugifyFilename(file.name)}`;
      } else {
        bucket = 'avales-y-varios';
        path = `socio_${selectedSocio.id_socio}/${Date.now()}_${slugifyFilename(file.name)}`;
      }

      const uploadResp = await fetch(
        `${SUPABASE_URL}/storage/v1/object/${bucket}/${encodeURIComponent(path)}`,
        {
          method: 'POST',
          headers: { ...headersSB, 'x-upsert': 'true' },
          body: file,
        }
      );
      if (!uploadResp.ok) {
        const e = await uploadResp.json().catch(() => ({}));
        throw new Error(`Error subiendo a Storage: ${uploadResp.status} ${e.message || ''}`);
      }

      const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${encodeURIComponent(path)}`;

      if (tipo === 'foto') {
        const patch = await fetch(
          `${SUPABASE_URL}/rest/v1/socios?id_socio=eq.${selectedSocio.id_socio}`,
          {
            method: 'PATCH',
            headers: { ...authHeaders, Prefer: 'return=representation' },
            body: JSON.stringify({ foto_url: publicUrl }),
          }
        );
        if (!patch.ok) {
          const e = await patch.json().catch(() => ({}));
          throw new Error(`No se pudo actualizar la foto del socio: ${e.message || patch.statusText}`);
        }
      if (String(selectedSocioRef.current) === String(selectedSocio.id_socio)) setFotoUrlSocio(publicUrl);
      } else {
        const ins = await fetch(`${SUPABASE_URL}/rest/v1/documentos_socios`, {
          method: 'POST',
          headers: { ...authHeaders, Prefer: 'return=representation' },
          body: JSON.stringify({
            id_socio: selectedSocio.id_socio,
            tipo_documento: tipo,
            nombre_documento: file.name,
            url_documento: publicUrl,
            fecha_subida: new Date().toISOString(),
          }),
        });
        if (!ins.ok) {
          const e = await ins.json().catch(() => ({}));
          throw new Error(`No se pudo registrar el documento: ${ins.status} ${e.message || ''}`);
        }
        await consultarDocumentacion(selectedSocio.id_socio);
      }
            return true;
  } catch (err) {
  console.error(
    'ERROR SUBIENDO ARCHIVO DEL SOCIO:',
    err
  );

  setUploadError(
    err.message ||
      'Error desconocido al subir.'
  );

  return false;
}
  };

const manejarFotoCapturada = async (archivoFoto) => {
  if (!archivoFoto) return;

  if (!selectedSocio) {
    setUploadError(
      'Debe seleccionar primero un socio.'
    );

    setShowCameraModal(false);
    return;
  }

  setShowCameraModal(false);
  setSubiendoFotoCamara(true);
  setUploadError('');

 try {
  const subidaCorrecta =
    await subirArchivoSocio(
      archivoFoto,
      'foto'
    );

  if (!subidaCorrecta) {
    return;
  }

  setShowUploadModal(false);

  await consultarDocumentacion();
  } catch (errorFoto) {
    console.error(
      'ERROR SUBIENDO FOTO CAPTURADA:',
      errorFoto
    );

    setUploadError(
      errorFoto.message ||
        'No se pudo subir la fotografía.'
    );
  } finally {
    setSubiendoFotoCamara(false);
  }
};
  
  // ====================== NUEVA SECCIÓN: Fondo (bucket global) ======================

  // Listar documentos reales, tanto en la raíz como en las carpetas por fecha.
  const listarFondoDocumentos = async () => {
    const request = ++fondoRequest.current;
    setFondoLoading(true);
    setFondoError('');
    setSelectedFile(null);
    try {
      const files = await listarArchivosFondo(supabase.storage.from(BUCKET_FONDO));
      if (request === fondoRequest.current) setFondoFiles(files);
    } catch (e) {
      if (request === fondoRequest.current) {
        setFondoError(e.message || 'No se pudieron listar los archivos del fondo.');
        setFondoFiles([]);
      }
    } finally {
      if (request === fondoRequest.current) setFondoLoading(false);
    }
  };

  useEffect(() => {
    listarFondoDocumentos();
    return () => { fondoRequest.current += 1; };
  }, []);

  const fondoFilesFiltrados = useMemo(() => {
    const q = fondoSearch.trim().toLocaleLowerCase('es-MX');
    if (!q) return fondoFiles;
    return fondoFiles.filter(f =>
      `${f.displayName} ${f.folder}`.toLocaleLowerCase('es-MX').includes(q)
    );
  }, [fondoFiles, fondoSearch]);

  // Sólo se solicita una URL firmada tras elegir un archivo; no se guarda
  // esa URL en la base de datos y nunca se usa un enlace público del bucket.
  const abrirFondoArchivo = async (file) => {
    if (!file?.objectKey || fondoBusy) return;
    setFondoBusy(true);
    setFondoError('');
    try {
      const {data,error} = await supabase.storage.from(BUCKET_FONDO)
        .createSignedUrl(file.objectKey, 300);
      if (error || !data?.signedUrl) throw error || new Error('No se recibió un enlace válido.');
      abrirPreview({url:data.signedUrl, nombre:file.displayName, fondoFile:file});
    } catch (e) {
      setFondoError(e.message || 'No se pudo abrir el archivo.');
    } finally {
      setFondoBusy(false);
    }
  };

  const descargarFondoArchivo = async (file) => {
    if (!file?.objectKey || fondoBusy) return;
    setFondoBusy(true);
    setFondoError('');
    try {
      const {data,error} = await supabase.storage.from(BUCKET_FONDO)
        .createSignedUrl(file.objectKey, 300, {download:file.displayName});
      if (error || !data?.signedUrl) throw error || new Error('No se recibió un enlace válido.');
      const anchor = document.createElement('a');
      anchor.href = data.signedUrl;
      anchor.download = file.displayName;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (e) {
      setFondoError(e.message || 'No se pudo descargar el archivo.');
      if (showPreviewModal) alert(e.message || 'No se pudo descargar el archivo.');
    } finally {
      setFondoBusy(false);
    }
  };

  // Mantener organización por fecha, sin sobrescribir archivos previos.
  const subirFondoArchivos = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length || fondoUploading) return;
    setFondoUploading(true);
    setFondoError('');
    const errors = [];
    try {
      for (const file of files) {
        try {
          const key = buildObjectKey(file);
          const {error} = await supabase.storage.from(BUCKET_FONDO)
            .upload(key, file, {upsert:false, contentType:file.type || 'application/octet-stream'});
          if (error) throw error;
        } catch (e) {
          errors.push(`${file.name}: ${e.message || 'Error al subir'}`);
        }
      }
      await listarFondoDocumentos();
      if (errors.length) setFondoError(errors.join(' | '));
    } finally {
      setFondoUploading(false);
    }
  };

  // Drag & drop handlers
  const onDropOver = (e) => {
    e.preventDefault();
    dropZoneRef.current?.classList.add('ring-2', 'ring-blue-500');
  };
  const onDropLeave = () => {
    dropZoneRef.current?.classList.remove('ring-2', 'ring-blue-500');
  };
  const onDrop = async (e) => {
    e.preventDefault();
    dropZoneRef.current?.classList.remove('ring-2', 'ring-blue-500');
    await subirFondoArchivos(e.dataTransfer.files);
  };

  // Sólo elimina el documento exacto seleccionado, nunca una carpeta.
  const confirmarBorrado = async () => {
    if (!selectedFile?.objectKey || fondoBusy) return;
    setFondoBusy(true);
    setFondoError('');
    try {
      const {error} = await supabase.storage.from(BUCKET_FONDO).remove([selectedFile.objectKey]);
      if (error) throw error;
      setShowConfirmDelete(false);
      setSelectedFile(null);
      await listarFondoDocumentos();
    } catch (e) {
      setFondoError(e.message || 'No se pudo borrar el archivo.');
      alert(e.message || 'No se pudo borrar el archivo.');
    } finally {
      setFondoBusy(false);
    }
  };

  // ====================== UI ======================
  return (
    <div className="p-6 space-y-6">
      {/* ======= SECCIÓN EXISTENTE: Centro Digital (Socios) ======= */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Centro Digital</h2>
        <p className="text-slate-600">Cargar información del socio y consultar documentación</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        {/* Búsqueda + acciones */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Buscar ID de socio o Nombre completo
          </label>
          <input
            value={searchTerm}
            onChange={handleSearch}
            placeholder="Ej. 12 o 'Juan Pérez'"
            className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {/* Sugerencias */}
          {searchResults.length > 0 && (
            <div className="mt-2 max-h-56 overflow-auto rounded-xl border border-slate-200 bg-white">
              {searchResults.map((s) => (
                <button
                  key={s.id_socio}
                  onClick={() => handleSelectSocio(s)}
                  className="w-full text-left px-4 py-2 hover:bg-slate-50"
                >
                  ID: {s.id_socio} — {s.nombre} {s.apellido_paterno} {s.apellido_materno}
                </button>
              ))}
            </div>
          )}

  <div className="mt-3 space-y-3">
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <button
      type="button"
      className="
        w-full
        px-4
        py-2.5
        bg-green-600
        text-white
        rounded-xl
        hover:bg-green-700
        transition-colors
        font-medium
        disabled:opacity-50
      "
      disabled={!selectedSocio}
      onClick={() =>
        setShowUploadModal(true)
      }
    >
      Subir
    </button>

    <button
      type="button"
      className="
        w-full
        px-4
        py-2.5
        bg-blue-600
        text-white
        rounded-xl
        hover:bg-blue-700
        transition-colors
        font-medium
        disabled:opacity-50
      "
      disabled={!selectedSocio}
      onClick={consultarDocumentacion}
    >
      Consultar documentación del socio
    </button>
  </div>

  {selectedSocio && (
    <div className="w-full min-w-0 bg-white border border-slate-200 rounded-xl px-3 py-2">
      <p className="text-xs text-slate-500">
        Seleccionado:
      </p>

      <p className="text-sm font-semibold text-slate-700 break-words">
        ID {selectedSocio.id_socio} —{' '}
        {selectedSocio.nombre}{' '}
        {selectedSocio.apellido_paterno}{' '}
        {selectedSocio.apellido_materno}
      </p>
    </div>
  )}
</div>
        </div>

        {/* Resultado de consulta */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 mt-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Documentación del socio</h3>

          {docsLoading && <p className="text-slate-600">Cargando documentos...</p>}
          {docsError && <p className="text-red-600">{docsError}</p>}
          {!docsLoading && !docsError && docsIngresosError && (
            <p className="text-sm text-amber-700" role="alert">{docsIngresosError}{' '}
              <button type="button" onClick={consultarDocumentacion} className="underline">Reintentar</button>
            </p>
          )}

          {!docsLoading && !docsError && (!selectedSocio || !docsConsultado) && (
            <p className="text-slate-500">Selecciona un socio y pulsa “Consultar documentación del socio”.</p>
          )}

          {!docsLoading && !docsError && selectedSocio && docsConsultado && documentosSocio.length === 0 && !fotoUrlSocio && (
            <p className="text-slate-500">Este socio aún no tiene documentos registrados.</p>
          )}

          {!docsLoading && !docsError && docsConsultado && (fotoUrlSocio || documentosSocio.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Foto del socio */}
             {fotoUrlSocio && (
  <div className="min-w-0 border border-slate-200 rounded-xl p-4">
                  <div className="flex items-center mb-3">
                    <div className="w-10 h-10 bg-slate-100 rounded-lg overflow-hidden mr-3">
                      <ProtectedImage src={fotoUrlSocio} alt="Foto del socio" className="w-full h-full object-cover" />
                    </div>
                 <div className="min-w-0">
  <h4 className="font-medium text-slate-900 break-words">
    Foto del socio
  </h4>

  <p className="text-xs text-slate-500">
    Vista rápida
  </p>
</div>
                  </div>
                 <button
  type="button"
  onClick={() =>
    abrirPreview({
      url: fotoUrlSocio,
      nombre: 'Foto del socio',
      tipo: 'imagen',
    })
  }
  className="
    w-full
    sm:w-auto
    inline-flex
    items-center
    justify-center
    px-3
    py-2
    text-sm
    rounded-lg
    bg-slate-100
    hover:bg-slate-200
  "
>
  Abrir imagen
</button>
                </div>
              )}

              {/* Documentos */}
{documentosSocio.map((doc) => (
  <div
    key={doc.id_documento}
    className="min-w-0 border border-slate-200 rounded-xl p-4 hover:shadow-sm"
  >
    <div className="flex items-start gap-3 mb-3 min-w-0">
      <div className="w-10 h-10 shrink-0 bg-blue-100 rounded-lg flex items-center justify-center">
        <svg
          className="w-5 h-5 text-blue-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
      </div>

      <div className="flex-1 min-w-0">
        <h4 className="font-medium text-slate-900 break-words">
          {doc.nombre_documento ||
            'Documento'}
        </h4>

        <p className="text-xs text-slate-500 break-words mt-1">
          <span className="uppercase">{doc.tipos.join(' · ')}</span>
          {doc.fecha_subida && <> {' • '} {formatFechaCorta(doc.fecha_subida)}</>}
        </p>
        <p className="text-xs text-slate-600 break-words mt-1">{doc.origenes.join(' / ')}</p>
        {doc.es_comprobante_ingreso && doc.url_documento && (
          <span className="inline-block mt-2 text-xs font-medium rounded-full bg-emerald-100 text-emerald-800 px-2 py-1">Comprobante adjunto</span>
        )}
        {!doc.url_documento && <p className="text-xs text-amber-700 mt-1">Referencia de archivo no válida o no localizable.</p>}
      </div>
    </div>

    {doc.url_documento && <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() =>
          abrirPreview({
            url: doc.url_documento,
            nombre:
              doc.nombre_documento ||
              'Documento',
            tipo: doc.es_imagen ? 'imagen' : 'pdf',
          })
        }
        className="
          w-full
          px-3
          py-2
          text-sm
          rounded-lg
          bg-blue-600
          text-white
          hover:bg-blue-700
        "
      >
        Abrir
      </button>

      <ProtectedLink
        href={doc.url_documento}
        download
        className="
          w-full
          px-3
          py-2
          text-sm
          text-center
          rounded-lg
          bg-slate-100
          hover:bg-slate-200
        "
      >
        Descargar
      </ProtectedLink>
    </div>}
  </div>
))}
            </div>
          )}
          {!docsLoading && !docsError && docsConsultado && selectedSocio && (
            <div className="mt-4">
              <ComprobantesIngresoPrestamo key={selectedSocio.id_socio} idSocio={selectedSocio.id_socio}
                soloPendientes ocultarVacio onActualizado={() => consultarDocumentacion(selectedSocio.id_socio)} />
            </div>
          )}
        </div>
      </div>

      {/* Modal subir archivos (SECCIÓN EXISTENTE de socios) */}
      {showUploadModal && selectedSocio && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">
                Subir archivos — ID {selectedSocio.id_socio} — {selectedSocio.nombre} {selectedSocio.apellido_paterno}
              </h3>
              <button
                onClick={() => {
                  setShowUploadModal(false);
                  setUploadError('');
                }}
                className="text-slate-600 hover:text-slate-900"
              >
                Cerrar
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Foto */}
              <div className="border-2 border-dashed rounded-xl p-4 text-center">
                <h4 className="font-medium mb-2">Foto del socio</h4>
                <p className="text-xs text-slate-500 mb-3">JPG o PNG</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
  <button
    type="button"
    onClick={() =>
      setShowCameraModal(true)
    }
    disabled={subiendoFotoCamara}
    className="
      w-full
      px-4
      py-2
      bg-blue-600
      text-white
      rounded-lg
      hover:bg-blue-700
      disabled:opacity-50
      font-medium
    "
  >
    {subiendoFotoCamara
      ? 'Subiendo...'
      : '📷 Tomar foto'}
  </button>

  <label
    className="
      w-full
      px-4
      py-2
      bg-slate-100
      rounded-lg
      cursor-pointer
      hover:bg-slate-200
      font-medium
    "
  >
    📁 Elegir archivo

    <input
      type="file"
      accept="image/png,image/jpeg"
      className="hidden"
      onChange={(e) => {
        const file =
          e.target.files?.[0];

        if (file) {
          subirArchivoSocio(
            file,
            'foto'
          );
        }
      }}
    />
  </label>
</div>
              </div>

              {/* INE */}
              <div className="border-2 border-dashed rounded-xl p-4 text-center">
                <h4 className="font-medium mb-2">INE (PDF)</h4>
                <p className="text-xs text-slate-500 mb-3">Solo PDF</p>
                <label className="inline-block px-4 py-2 bg-slate-100 rounded-lg cursor-pointer hover:bg-slate-200">
                  Elegir archivo
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) subirArchivoSocio(file, 'ine');
                    }}
                  />
                </label>
              </div>

              {/* Comprobante */}
              <div className="border-2 border-dashed rounded-xl p-4 text-center">
                <h4 className="font-medium mb-2">Comprobante de domicilio (PDF)</h4>
                <p className="text-xs text-slate-500 mb-3">Solo PDF</p>
                <label className="inline-block px-4 py-2 bg-slate-100 rounded-lg cursor-pointer hover:bg-slate-200">
                  Elegir archivo
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) subirArchivoSocio(file, 'comprobante');
                    }}
                  />
                </label>
              </div>

              {/* Varios */}
              <div className="border-2 border-dashed rounded-xl p-4 text-center">
                <h4 className="font-medium mb-2">Avales y varios (PDF)</h4>
                <p className="text-xs text-slate-500 mb-3">Puedes subir varios PDFs</p>
                <label className="inline-block px-4 py-2 bg-slate-100 rounded-lg cursor-pointer hover:bg-slate-200">
                  Elegir archivos
                  <input
                    type="file"
                    accept="application/pdf"
                    multiple
                    className="hidden"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      for (const f of files) {
                        await subirArchivoSocio(f, 'varios');
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {uploadError && <p className="text-red-600 mt-4">Error: {uploadError}</p>}
          </div>
        </div>
      )}

      {/* ======= NUEVA SECCIÓN: Documentos y contratos del Fondo ======= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <h3 className="text-xl font-semibold text-slate-900 mb-1">Documentos y contratos del Fondo</h3>
        <p className="text-slate-600 mb-4">
          Sube imágenes, PDFs, Word, Excel, PowerPoint, TXT, CSV, ZIP. A la derecha verás el explorador de archivos.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Subida (drag & drop + botón) */}
          <div
            ref={dropZoneRef}
            onDragOver={onDropOver}
            onDragLeave={onDropLeave}
            onDrop={onDrop}
            className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center bg-slate-50"
          >
            <div className="text-5xl mb-3">⬆️</div>
            <p className="text-slate-700 font-medium">Arrastra y suelta tus archivos aquí</p>
            <p className="text-sm text-slate-500 mb-4">o</p>
            <label className="inline-block px-4 py-2 bg-slate-800 text-white rounded-lg cursor-pointer hover:bg-slate-900">
              {fondoUploading ? 'Subiendo archivos…' : 'Seleccionar archivos'}
              <input
                type="file"
                multiple
                className="hidden"
                disabled={fondoUploading}
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = '';
                  void subirFondoArchivos(files);
                }}
                accept="
                  image/*,
                  application/pdf,
                  application/msword,
                  application/vnd.openxmlformats-officedocument.wordprocessingml.document,
                  application/vnd.ms-excel,
                  application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,
                  application/vnd.ms-powerpoint,
                  application/vnd.openxmlformats-officedocument.presentationml.presentation,
                  text/plain,
                  text/csv,
                  application/zip,
                  application/x-zip-compressed
                "
              />
            </label>

            {fondoUploading && <p className="text-blue-700 mt-4" role="status">Subiendo y actualizando el explorador…</p>}
            {fondoError && <p className="text-red-600 mt-4 break-words" role="alert">{fondoError}</p>}
          </div>

          {/* Explorador: documentos de todas las carpetas, no carpetas virtuales */}
          <div className="min-w-0 border border-slate-200 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="font-semibold text-slate-900">Archivos del fondo</h4>
                {!fondoLoading && <p className="text-xs text-slate-500">{fondoFiles.length} archivos</p>}
              </div>
              <button
                type="button"
                onClick={listarFondoDocumentos}
                disabled={fondoLoading || fondoUploading || fondoBusy}
                className="px-3 py-1.5 text-sm rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50"
              >
                Actualizar
              </button>
            </div>
            <input
              type="search"
              value={fondoSearch}
              onChange={(e) => setFondoSearch(e.target.value)}
              placeholder="Buscar archivo o fecha…"
              aria-label="Buscar documentos del fondo"
              className="w-full mb-3 px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            {fondoLoading && <p className="text-slate-600" role="status">Cargando archivos…</p>}
            {!fondoLoading && !fondoError && fondoFiles.length === 0 && (
              <p className="text-slate-500">Aún no hay archivos.</p>
            )}
            {!fondoLoading && fondoFiles.length > 0 && fondoFilesFiltrados.length === 0 && (
              <p className="text-slate-500">No se encontraron archivos con esa búsqueda.</p>
            )}
            {!fondoLoading && fondoFilesFiltrados.length > 0 && (
              <div className="space-y-2 max-h-[460px] overflow-y-auto">
                {fondoFilesFiltrados.map((f) => {
                  const size = f?.metadata?.size;
                  const previewable = isPreviewable(f.displayName);
                  const busy = fondoBusy || fondoUploading;
                  return (
                    <div key={f.objectKey} className="p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 min-w-0">
                      <div className="min-w-0 mb-3">
                        <div className="font-medium text-slate-900 whitespace-normal break-all" title={f.displayName}>{f.displayName}</div>
                        <div className="text-xs text-slate-500 mt-1 break-words">
                          {formatFechaCorta(f.updated_at || f.created_at)} · {size != null ? formatBytes(size) : 'Tamaño no disponible'}
                        </div>
                        {f.folder && <div className="text-xs text-slate-500 mt-1 break-all">Carpeta: {f.folder}</div>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {previewable && (
                          <button type="button" disabled={busy}
                            onClick={() => abrirFondoArchivo(f)}
                            className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
                            Abrir
                          </button>
                        )}
                        <button type="button" disabled={busy}
                          onClick={() => descargarFondoArchivo(f)}
                          className="px-3 py-1.5 text-sm rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50">
                          Descargar
                        </button>
                        <button type="button" disabled={busy}
                          onClick={() => { setSelectedFile(f); setShowConfirmDelete(true); }}
                          className="px-3 py-1.5 text-sm rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50">
                          Eliminar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {fondoBusy && <p className="text-sm text-slate-500 mt-3" role="status">Procesando archivo…</p>}
          </div>
        </div>
      </div>

{/* MODAL REUTILIZABLE DE CÁMARA */}
<CameraCaptureModal
  open={showCameraModal}
  title="Tomar foto del socio"
  onClose={() =>
    setShowCameraModal(false)
  }
  onCapture={manejarFotoCapturada}
/>

{/* MODAL: VISTA PREVIA DE IMAGEN O PDF */}
{showPreviewModal && previewUrl && (
  <div className="fixed inset-0 bg-black/70 z-[80] flex items-center justify-center p-2 md:p-4">
    <div className="bg-white rounded-2xl shadow-xl w-full max-w-6xl h-[94vh] md:h-[90vh] overflow-hidden flex flex-col">
      {/* Encabezado */}
      <div className="flex items-center justify-between gap-3 p-3 md:p-4 border-b border-slate-200">
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900 break-words">
            {previewNombre}
          </h3>

          <p className="text-xs text-slate-500">
            Vista previa
          </p>
        </div>

        <button
          type="button"
          onClick={cerrarPreview}
          className="shrink-0 px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
        >
          Cerrar
        </button>
      </div>

      {/* Contenido */}
      <div className="flex-1 min-h-0 bg-slate-900 overflow-auto">
        {previewTipo === 'imagen' ? (
          <div className="w-full h-full flex items-center justify-center p-3">
            <ProtectedImage
              src={previewUrl}
              alt={previewNombre}
              className="max-w-full max-h-full object-contain"
            />
          </div>
        ) : (
          <ProtectedFrame
            src={previewUrl}
            title={previewNombre}
            className="w-full h-full bg-white border-0"
          />
        )}
      </div>

      {/* Pie */}
      <div className="flex flex-col sm:flex-row justify-end gap-2 p-3 border-t border-slate-200">
        {previewFondoFile ? (
          <button type="button" disabled={fondoBusy}
            onClick={() => descargarFondoArchivo(previewFondoFile)}
            className="w-full sm:w-auto text-center px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 disabled:opacity-50">
            {fondoBusy ? 'Preparando…' : 'Descargar'}
          </button>
        ) : (
          <ProtectedLink
            href={previewUrl}
            download
            className="w-full sm:w-auto text-center px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
          >
            Descargar
          </ProtectedLink>
        )}

        <button
          type="button"
          onClick={cerrarPreview}
          className="w-full sm:w-auto px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Volver al sistema
        </button>
      </div>
    </div>
  </div>
)}

      {/* Confirmación de borrado */}
      {showConfirmDelete && selectedFile && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-semibold mb-2">Confirmar eliminación</h3>
            <p className="text-slate-700">
              ¿Está seguro que desea borrar el archivo<br />
              <span className="font-medium break-all">{selectedFile.displayName}</span>?
              {selectedFile.folder && <span className="block text-xs text-slate-500 mt-1 break-all">Carpeta: {selectedFile.folder}</span>}
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setShowConfirmDelete(false)}
                className="px-4 py-2 rounded-lg bg-slate-100"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarBorrado}
                disabled={fondoBusy}
                className="px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700"
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CentroDigitalModule;
