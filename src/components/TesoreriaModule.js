import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BOLSAS,TIPOS,nombreBolsa,moneda,fechaCorta,horaLocal,consultarSaldos,consultarHistorial,
  consultarInversiones,valorMonto,subirComprobante,abrirComprobante,registrarOperacion } from '../lib/tesoreria';

const PAGE=20;
const campo='w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:bg-slate-100';
const btn='rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed';
const prim=btn+' bg-emerald-700 text-white hover:bg-emerald-800';
const secund=btn+' bg-white border border-slate-200 text-slate-700 hover:bg-slate-50';
const filtrosVacios=(categoria='')=>({categoria,tipo:'',desde:'',hasta:'',busqueda:''});
const nombreOperacion={retiro:'Registrar retiro',traspaso:'Traspasar entre bolsas',inversion:'Registrar inversión',
  recuperacion:'Registrar recuperación',anulacion:'Anular movimiento'};
const sumar=(v,k)=>v.reduce((s,r)=>s+Math.round(Number(r[k]||0)*100),0)/100;
const label=(text,children)=><label className="block min-w-0"><span className="block text-sm font-medium text-slate-700 mb-1.5">{text}</span>{children}</label>;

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

const CampoMontoTesoreria = ({ name, valor, onChange, required, disabled }) => {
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
      className={campo + ' tabular-nums'}
    />
  );
};

function ModalOperacion({tipo,bolsa,operacion,saldos,inversiones,alCerrar,alGuardar}) {
  const [id]=useState(()=>crypto.randomUUID());
  const [form,setForm]=useState({
    origen:tipo==='inversion'?'inversiones':bolsa||'gastos_generales',
    destino:'',monto:'',capital:'0',rendimiento:'0',concepto:'',beneficiario:'',forma_pago:'Transferencia',
    referencia_pago:'',referencia_id:tipo==='anulacion'?operacion?.operacion_id||'':'',pin:''
  });
  const [file,setFile]=useState(null);
  const [comprobante,setComprobante]=useState(null);
  const [guardando,setGuardando]=useState(false);
  const [error,setError]=useState('');
  const [incierto,setIncierto]=useState(false);
  const [solicitud,setSolicitud]=useState(null);
  const bloqueo=useRef(false);
  const actualizar=(k,v)=>setForm(f=>({...f,[k]:v}));
  const esRetiro=tipo==='retiro',esTraspaso=tipo==='traspaso',esInversion=tipo==='inversion',esRecuperacion=tipo==='recuperacion',esAnulacion=tipo==='anulacion';
  const inversion=inversiones.find(i=>i.id===form.referencia_id);
  const origen=esInversion?'inversiones':form.origen;
  const saldo=Number(saldos.find(s=>s.categoria===origen)?.saldo??0);
  const total=esRecuperacion?Number(form.capital||0)+Number(form.rendimiento||0):esAnulacion?Math.abs(Number(operacion?.importe||0)):Number(form.monto||0);
  const puedeDebitar=esRetiro||esTraspaso||esInversion;
  const congelado=guardando||incierto;
  const cerrar=()=>{
    if(bloqueo.current)return;
    if(incierto&&!window.confirm('El resultado no fue confirmado. Antes de registrar otro movimiento, revisa el historial. ¿Cerrar de todas formas?'))return;
    alCerrar();
  };
  async function guardar(e){
    e.preventDefault();
    if(bloqueo.current)return;
    setError('');
    if(!/^\d{6}$/.test(form.pin)){setError('Ingresa tu PIN administrativo de seis dígitos.');return;}
    bloqueo.current=true;setGuardando(true);
    try{
      let datos=solicitud;
      if(!incierto||!datos){
        if(!form.concepto.trim())throw new Error('Captura el concepto o motivo.');
        if((esRetiro||esInversion)&&!form.beneficiario.trim())throw new Error('Captura el beneficiario o destino del dinero.');
        if(esTraspaso&&(!form.destino||form.destino===origen))throw new Error('Selecciona una bolsa de destino distinta.');
        const monto=esRecuperacion||esAnulacion?null:valorMonto(form.monto);
        const capital=esRecuperacion?valorMonto(form.capital,true):null;
        const rendimiento=esRecuperacion?valorMonto(form.rendimiento,true):null;
        if(esRecuperacion&&(!inversion||Number(capital)>Number(inversion.capital_pendiente)||Number(capital)+Number(rendimiento)<=0))
          throw new Error('Selecciona la inversión y verifica el capital pendiente y los rendimientos.');
        if(puedeDebitar&&Number(monto)>saldo)throw new Error('Saldo insuficiente. Actualiza y verifica la bolsa.');
        let path=comprobante;
        if(file&&!path){path=await subirComprobante(file,id);setComprobante(path);}
        datos={tipo,concepto:form.concepto.trim(),origen:puedeDebitar?origen:null,destino:esTraspaso?form.destino:esRecuperacion?'inversiones':null,
          monto,capital,rendimiento,referencia_id:esRecuperacion||esAnulacion?form.referencia_id:null,
          beneficiario:esRetiro||esInversion||esRecuperacion?form.beneficiario.trim()||null:null,
          forma_pago:esRetiro||esInversion||esRecuperacion?form.forma_pago:null,
          referencia_pago:form.referencia_pago.trim()||null,comprobante:path||null};
        setSolicitud(datos);
      }
      const confirmacion=await registrarOperacion(id,form.pin,datos);
      setForm(f=>({...f,pin:''}));
      alGuardar(confirmacion.folio);
    }catch(e){setError(e.message||'No se pudo guardar.');if(e.incierto)setIncierto(true);setForm(f=>({...f,pin:''}));}
    finally{bloqueo.current=false;setGuardando(false);}
  }
  return <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-labelledby="tesoreria-modal-titulo">
    <form onSubmit={guardar} className="bg-white max-w-2xl w-full max-h-[92vh] rounded-2xl shadow-xl overflow-y-auto">
      <header className="sticky top-0 bg-white border-b border-slate-200 p-4 md:p-5 flex justify-between items-center gap-3 z-10">
        <div><h2 id="tesoreria-modal-titulo" className="text-xl font-bold text-slate-900">{nombreOperacion[tipo]}</h2>
          <p className="text-xs text-slate-500 mt-1">Movimiento interno, sin transferencia bancaria automática.</p></div>
        <button type="button" onClick={cerrar} disabled={guardando} className={secund}>Cerrar</button>
      </header>
      <div className="p-4 md:p-5 space-y-4">
        {esAnulacion&&<div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Se registrará la reversión de <b>{operacion?.folio}</b> por {moneda(total)}. El movimiento original permanece en la bitácora.
        </div>}
        {(esRetiro||esTraspaso||esInversion)&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {label('Bolsa de origen',<select className={campo} disabled={congelado||esInversion} value={origen} onChange={e=>actualizar('origen',e.target.value)}>{BOLSAS.map(b=><option key={b.id} value={b.id}>{b.nombre}</option>)}</select>)}
          {esTraspaso?label('Bolsa de destino',<select className={campo} required value={form.destino} disabled={congelado} onChange={e=>actualizar('destino',e.target.value)}><option value="">Selecciona</option>{BOLSAS.filter(b=>b.id!==origen).map(b=><option key={b.id} value={b.id}>{b.nombre}</option>)}</select>):
            <div className="rounded-xl bg-emerald-50 px-3 py-2 border border-emerald-100"><p className="text-xs text-emerald-700">Disponible en la bolsa</p><p className="text-lg font-bold text-emerald-800">{moneda(saldo)}</p></div>}
        </div>}
        {esRecuperacion?<div className="space-y-3">
          {label('Inversión relacionada',<select className={campo} required disabled={congelado} value={form.referencia_id} onChange={e=>actualizar('referencia_id',e.target.value)}><option value="">Selecciona una inversión</option>{inversiones.map(i=><option key={i.id} value={i.id}>{'INT-'+String(i.folio).padStart(8,'0')} · {i.concepto} · pendiente {moneda(i.capital_pendiente)}</option>)}</select>)}
          {inversion&&<p className="text-sm text-indigo-700 bg-indigo-50 rounded-xl p-3">Capital por recuperar: <b>{moneda(inversion.capital_pendiente)}</b></p>}
          <div className="grid grid-cols-2 gap-3">
            {label('Capital recuperado',<CampoMontoTesoreria name="tesoreria-capital-recuperado" valor={form.capital} disabled={congelado} onChange={v=>actualizar('capital',v)}/>)}
            {label('Rendimiento recibido',<CampoMontoTesoreria name="tesoreria-rendimiento-recibido" valor={form.rendimiento} disabled={congelado} onChange={v=>actualizar('rendimiento',v)}/>)}
          </div>
        </div>:!esAnulacion&&label(esInversion?'Capital a invertir (MXN)':'Monto (MXN)',<CampoMontoTesoreria name="tesoreria-monto" required valor={form.monto} disabled={congelado} onChange={v=>actualizar('monto',v)}/>)}
        {label(esAnulacion?'Motivo de anulación *':'Concepto *',<input className={campo} required maxLength={250} value={form.concepto} disabled={congelado} onChange={e=>actualizar('concepto',e.target.value)}/>)}
        {(esRetiro||esInversion||esRecuperacion)&&<>
          {label(esInversion?'Destino / institución *':esRetiro?'Beneficiario o proveedor *':'Quién devuelve los recursos',<input className={campo} required={esRetiro||esInversion} maxLength={200} disabled={congelado} value={form.beneficiario} onChange={e=>actualizar('beneficiario',e.target.value)}/>)}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {label('Forma de pago',<select className={campo} disabled={congelado} value={form.forma_pago} onChange={e=>actualizar('forma_pago',e.target.value)}>{['Transferencia','Efectivo','Cheque'].map(x=><option key={x}>{x}</option>)}</select>)}
            {label('Referencia bancaria (opcional)',<input className={campo} maxLength={120} disabled={congelado} value={form.referencia_pago} onChange={e=>actualizar('referencia_pago',e.target.value)}/>)}
          </div>
        </>}
        {label('Comprobante (opcional, máximo 10 MB)',<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={congelado||!!comprobante} onChange={e=>setFile(e.target.files?.[0]||null)}
          className={campo+' file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-2 file:py-1.5 file:text-slate-700'}/>)}
        {comprobante&&<p className="text-xs text-emerald-700">Comprobante cargado de forma privada.</p>}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex justify-between items-center gap-3">
          <div><p className="text-sm text-slate-600">{puedeDebitar?'Saldo de origen después del movimiento':esAnulacion?'Monto que se revierte':'Entrada total a Inversiones'}</p>
          {puedeDebitar&&<p className="text-xs text-slate-500">Monto: {Number.isFinite(total)?moneda(total):'—'}</p>}</div>
          <strong className={'text-xl tabular-nums '+(puedeDebitar&&total>saldo?'text-red-600':'text-emerald-800')}>
            {Number.isFinite(total)?moneda(puedeDebitar?saldo-total:total):'—'}
          </strong>
        </div>
        {label('PIN administrativo de seis dígitos *',<input className={campo} required type="password" autoComplete="off" maxLength={6} inputMode="numeric" pattern="[0-9]{6}" disabled={guardando} value={form.pin} onChange={e=>actualizar('pin',e.target.value.replace(/\D/g,'').slice(0,6))}/>)}
        {error&&<p role="alert" className="text-red-700 bg-red-50 rounded-xl p-3 text-sm">{error}</p>}
        {incierto&&<p className="bg-amber-50 text-amber-900 text-sm p-3 rounded-xl">Los datos están bloqueados para reintentar la misma solicitud sin duplicar el movimiento.</p>}
      </div>
      <footer className="sticky bottom-0 bg-white border-t border-slate-200 p-4 flex justify-end gap-2">
        <button type="button" onClick={cerrar} disabled={guardando} className={secund}>Cancelar</button>
        <button type="submit" disabled={guardando||(!incierto&&puedeDebitar&&total>saldo)} className={prim}>{guardando?'Registrando…':incierto?'Reintentar mismo registro':esAnulacion?'Confirmar anulación':'Confirmar movimiento'}</button>
      </footer>
    </form>
  </div>;
}

// Visor de solo lectura. Las cifras vigentes se toman de la RPC de inversiones;
// los datos documentales y los movimientos se enlazan por UUID, nunca por concepto.
async function historialInversionesPorTipo(tipo,signal) {
  const filas=[];
  let offset=0,total=0;
  do {
    const r=await consultarHistorial({...filtrosVacios('inversiones'),tipo},offset,500,signal);
    total=Number(r.total);
    if(!r.movimientos.length){if(offset<total)throw new Error('El historial cambió durante la consulta. Actualiza el listado.');break;}
    filas.push(...r.movimientos);
    offset+=r.movimientos.length;
  }while(offset<total);
  if(new Set(filas.map(r=>r.id_asiento)).size!==filas.length)throw new Error('El historial cambió durante la consulta. Actualiza el listado.');
  return filas;
}

function armarCatalogoInversiones(vigentes,originales,recuperaciones,anulaciones) {
  const porId=new Map(vigentes.map(i=>[i.id,i]));
  const porOriginal=new Map(originales.map(r=>[r.operacion_id,r]));
  if(vigentes.some(i=>!porOriginal.has(i.id))||recuperaciones.some(r=>!porOriginal.has(r.referencia_id)))throw new Error('El historial de inversiones cambió. Actualiza el listado.');
  const recPorId=new Map();
  recuperaciones.forEach(r=>{
    if(!recPorId.has(r.referencia_id))recPorId.set(r.referencia_id,[]);
    recPorId.get(r.referencia_id).push(r);
  });
  const anulPorId=new Map();
  anulaciones.forEach(r=>{
    if(!anulPorId.has(r.referencia_id))anulPorId.set(r.referencia_id,[]);
    anulPorId.get(r.referencia_id).push(r);
  });
  return originales.map(original=>{
    const id=original.operacion_id;
    const actual=porId.get(id);
    const anulada=!!original.anulada;
    if(!id||(!anulada&&!actual)||(anulada&&actual))throw new Error('El estado de una inversión cambió. Actualiza el listado.');
    const rec=recPorId.get(id)||[];
    const recVigentes=rec.filter(r=>!r.anulada);
    const centavos=v=>Math.round(Number(v||0)*100);
    if(anulada!==anulPorId.has(id)||rec.some(r=>!!r.anulada!==anulPorId.has(r.operacion_id))||
      (anulada?recVigentes.length>0:centavos(sumar(recVigentes,'capital'))!==centavos(actual.capital_recuperado)||centavos(sumar(recVigentes,'rendimiento'))!==centavos(actual.rendimiento_recibido)))
      throw new Error('Los movimientos cambiaron durante la consulta. Actualiza el listado.');
    const rev=[...(anulPorId.get(id)||[]),...rec.flatMap(r=>anulPorId.get(r.operacion_id)||[])];
    const movimientos=[...rec,...rev].sort((a,b)=>String(b.registrado_en||'').localeCompare(String(a.registrado_en||''))||String(b.folio).localeCompare(String(a.folio)));
    const estado=anulada?'anulada':Number(actual.capital_pendiente)>0?'activa':'recuperada';
    return {...original,id,estado,capital_original:anulada?Math.abs(Number(original.importe)):actual.capital_original,
      capital_recuperado:anulada?0:actual.capital_recuperado,capital_pendiente:anulada?0:actual.capital_pendiente,
      rendimiento_recibido:anulada?0:actual.rendimiento_recibido,movimientos};
  });
}

const estadosInversion={activa:'Activa',recuperada:'Capital recuperado',anulada:'Anulada'};
const claseEstadoInversion={activa:'bg-emerald-100 text-emerald-800',recuperada:'bg-blue-100 text-blue-800',anulada:'bg-red-100 text-red-800'};
const normalizarBusquedaInversion=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const filtrarCatalogoInversiones=(catalogo,busqueda,estado)=>catalogo.filter(i=>
  (!estado||i.estado===estado)&&normalizarBusquedaInversion([i.folio,i.concepto,i.beneficiario,i.referencia_pago].filter(Boolean).join(' ')).includes(normalizarBusquedaInversion(busqueda.trim())));

function EstadoInversion({estado}) {
  return <span className={'inline-block rounded-full px-2.5 py-1 text-xs font-semibold '+claseEstadoInversion[estado]}>{estadosInversion[estado]}</span>;
}

function ModalInversiones({alCerrar}) {
  const [catalogo,setCatalogo]=useState([]);
  const [cargando,setCargando]=useState(true);
  const [error,setError]=useState('');
  const [errorDocumento,setErrorDocumento]=useState('');
  const [revision,setRevision]=useState(0);
  const [busqueda,setBusqueda]=useState('');
  const [estado,setEstado]=useState('');
  const [pagina,setPagina]=useState(1);
  const [detalleId,setDetalleId]=useState(null);
  const panelRef=useRef(null);
  useLayoutEffect(()=>{if(panelRef.current)panelRef.current.scrollTop=0;},[detalleId,pagina]);
  const detalle=catalogo.find(i=>i.id===detalleId);
  const filtradas=useMemo(()=>filtrarCatalogoInversiones(catalogo,busqueda,estado),[catalogo,busqueda,estado]);
  const porPagina=10;
  const maxPagina=Math.max(1,Math.ceil(filtradas.length/porPagina));
  const paginaActual=Math.min(pagina,maxPagina);
  useEffect(()=>{
    let activo=true;const ctl=new AbortController();
    setCargando(true);setError('');setCatalogo([]);setDetalleId(null);
    Promise.all([consultarInversiones(ctl.signal),historialInversionesPorTipo('inversion',ctl.signal),
      historialInversionesPorTipo('recuperacion',ctl.signal),historialInversionesPorTipo('anulacion',ctl.signal)])
      .then(datos=>{if(activo)setCatalogo(armarCatalogoInversiones(...datos));})
      .catch(e=>{if(activo)setError(e.message||'No se pudieron consultar las inversiones.');})
      .finally(()=>{if(activo)setCargando(false);});
    return()=>{activo=false;ctl.abort();};
  },[revision]);
  const cerrarDetalle=()=>{setDetalleId(null);setErrorDocumento('');};
  const abrirDocumento=async path=>{
    setErrorDocumento('');const ventana=window.open('about:blank','_blank');
    if(!ventana){setErrorDocumento('Permite ventanas emergentes para abrir el comprobante.');return;}
    ventana.opener=null;
    try{ventana.location.href=await abrirComprobante(path);}catch(e){ventana.close();setErrorDocumento(e.message||'No se pudo abrir el comprobante.');}
  };
  const dato=(titulo,valor)=><div className="min-w-0"><dt className="text-xs text-slate-500">{titulo}</dt><dd className="text-sm font-medium text-slate-900 break-words mt-1">{valor||'—'}</dd></div>;
  return <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-labelledby="inversiones-titulo">
    <section ref={panelRef} className="bg-white w-full max-w-6xl max-h-[92vh] rounded-2xl shadow-xl overflow-y-auto">
      <header className="sticky top-0 bg-white border-b border-slate-200 p-4 md:p-5 flex flex-wrap justify-between items-center gap-3 z-10">
        <div><h2 id="inversiones-titulo" className="text-xl font-bold text-slate-900">{detalle?'Detalle de inversión':'Inversiones registradas'}</h2>
          {detalle&&<p className="text-sm text-slate-500 mt-1">{detalle.folio}</p>}</div>
        <div className="flex flex-wrap gap-2">
          {detalle?<button type="button" className={secund} onClick={cerrarDetalle}>Volver al listado</button>:<button type="button" className={secund} disabled={cargando} onClick={()=>{setPagina(1);setRevision(r=>r+1);}}>Actualizar</button>}
          <button type="button" className={secund} onClick={alCerrar}>Cerrar</button>
        </div>
      </header>
      {errorDocumento&&<p role="alert" className="m-4 text-sm text-red-700 bg-red-50 rounded-xl p-3">{errorDocumento}</p>}
      {error?<div className="p-4 md:p-5"><p role="alert" className="text-sm text-red-700 bg-red-50 rounded-xl p-3">{error}</p></div>:cargando?<p className="p-8 text-center text-slate-500">Cargando inversiones…</p>:detalle?<div className="p-4 md:p-5 space-y-5">
        <div className="flex flex-wrap justify-between items-start gap-2">
          <div className="min-w-0"><h3 className="text-lg font-bold text-slate-900 break-words">{detalle.concepto}</h3><p className="text-sm text-slate-500 break-words">{detalle.beneficiario||'Sin destino registrado'}</p></div><EstadoInversion estado={detalle.estado}/>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[['Capital original',detalle.capital_original,'bg-slate-50 text-slate-900'],['Capital recuperado',detalle.capital_recuperado,'bg-blue-50 text-blue-800'],['Capital pendiente',detalle.capital_pendiente,'bg-indigo-50 text-indigo-800'],['Rendimiento recibido',detalle.rendimiento_recibido,'bg-emerald-50 text-emerald-800']].map(([t,v,c])=><div key={t} className={'border border-slate-200 rounded-xl p-3 '+c}><p className="text-xs">{t}</p><p className="font-bold text-xl tabular-nums break-words mt-1">{moneda(v)}</p></div>)}
        </div>
        {detalle.estado==='anulada'&&<p className="text-sm text-red-800 bg-red-50 rounded-xl p-3">La inversión fue anulada. El capital original se conserva como referencia y no representa capital pendiente.</p>}
        <div className="border border-slate-200 rounded-xl p-4">
          <h3 className="font-bold text-slate-900 mb-3">Datos del registro</h3>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {dato('Folio',detalle.folio)}{dato('Fecha',fechaCorta(detalle.fecha))}{dato('Destino / institución',detalle.beneficiario)}
            {dato('Forma de pago',detalle.forma_pago)}{dato('Referencia bancaria',detalle.referencia_pago)}{dato('Responsable',detalle.responsable)}
            {dato('Fecha y hora de registro',horaLocal(detalle.registrado_en))}{dato('Bolsa de origen','Inversiones')}
            <div><dt className="text-xs text-slate-500">Comprobante</dt><dd className="mt-1">{detalle.comprobante?<button type="button" className="text-sm font-medium text-blue-700 hover:underline" onClick={()=>abrirDocumento(detalle.comprobante)}>Ver comprobante</button>:<span className="text-sm text-slate-500">Sin comprobante</span>}</dd></div>
          </dl>
        </div>
        <div>
          <h3 className="font-bold text-slate-900 mb-3">Recuperaciones y anulaciones</h3>
          {!detalle.movimientos.length?<p className="text-sm text-slate-500 border rounded-xl p-4">No hay recuperaciones ni anulaciones registradas para esta inversión.</p>:<div className="border rounded-xl overflow-x-auto"><table className="w-full text-sm whitespace-nowrap text-left">
            <thead className="bg-slate-50 text-slate-600"><tr>{['Fecha / folio','Movimiento / concepto','Capital','Rendimiento','Importe','Responsable','Comprobante'].map(t=><th scope="col" key={t} className="px-3 py-2">{t}</th>)}</tr></thead>
            <tbody>{detalle.movimientos.map(r=><tr key={r.id_asiento} className="border-t border-slate-100">
              <td className="p-3"><p>{fechaCorta(r.fecha)}</p><p className="text-xs text-slate-500">{r.folio}</p></td>
              <td className="p-3 min-w-[180px] whitespace-normal"><p className="font-semibold">{r.tipo==='anulacion'?'Anulación':'Recuperación'}</p><p>{r.concepto}</p><p className="text-xs text-slate-500">{[r.beneficiario,r.forma_pago,r.referencia_pago].filter(Boolean).join(' · ')}</p>{r.anulada&&<span className="text-xs font-semibold text-red-700">Anulada</span>}</td>
              <td className="p-3 tabular-nums">{moneda(r.capital)}</td><td className="p-3 tabular-nums">{moneda(r.rendimiento)}</td><td className={'p-3 font-semibold tabular-nums '+(Number(r.importe)<0?'text-red-700':'text-emerald-700')}>{moneda(r.importe)}</td>
              <td className="p-3"><p>{r.responsable}</p><p className="text-xs text-slate-500">{horaLocal(r.registrado_en)}</p></td>
              <td className="p-3">{r.comprobante?<button type="button" className="text-blue-700 hover:underline" onClick={()=>abrirDocumento(r.comprobante)}>Ver</button>:'—'}</td>
            </tr>)}</tbody>
          </table></div>}
        </div>
      </div>:<div className="p-4 md:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="sm:col-span-2">{label('Buscar inversión',<input className={campo} value={busqueda} placeholder="Folio, concepto, destino o referencia…" onChange={e=>{setBusqueda(e.target.value);setPagina(1);}}/>)}</div>
          {label('Estado',<select className={campo} value={estado} onChange={e=>{setEstado(e.target.value);setPagina(1);}}><option value="">Todas</option>{Object.entries(estadosInversion).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>)}
        </div>
        {!filtradas.length?<p className="text-sm text-slate-500 py-5 text-center">{catalogo.length?'No hay coincidencias para estos filtros.':'Sin inversiones registradas.'}</p>:<div className="border border-slate-200 rounded-xl overflow-x-auto"><table className="w-full text-sm text-left whitespace-nowrap">
          <thead className="bg-slate-50 text-slate-600"><tr>{['Folio / fecha','Concepto / destino','Capital original','Capital pendiente','Rendimiento','Estado','Acciones'].map(t=><th scope="col" key={t} className="px-3 py-3">{t}</th>)}</tr></thead>
          <tbody>{filtradas.slice((paginaActual-1)*porPagina,paginaActual*porPagina).map(i=><tr key={i.id} className="border-t border-slate-100 hover:bg-slate-50">
            <td className="p-3"><p className="font-semibold">{i.folio}</p><p className="text-xs text-slate-500">{fechaCorta(i.fecha)}</p></td>
            <td className="p-3 whitespace-normal min-w-[160px]"><p className="font-medium break-words">{i.concepto}</p><p className="text-xs text-slate-500 break-words">{i.beneficiario||'Sin destino registrado'}</p></td>
            <td className="p-3 tabular-nums">{moneda(i.capital_original)}</td><td className="p-3 font-semibold tabular-nums">{moneda(i.capital_pendiente)}</td><td className="p-3 tabular-nums">{moneda(i.rendimiento_recibido)}</td><td className="p-3"><EstadoInversion estado={i.estado}/></td>
            <td className="p-3"><button type="button" className={secund} onClick={()=>{setDetalleId(i.id);setErrorDocumento('');}}>Ver detalles</button></td>
          </tr>)}</tbody>
        </table></div>}
        <footer className="flex flex-wrap justify-between items-center gap-2 text-sm text-slate-600">
          <span>{filtradas.length.toLocaleString('es-MX')} de {catalogo.length.toLocaleString('es-MX')} inversiones · {porPagina} por página</span>
          <div className="flex items-center gap-2"><button type="button" className={secund} disabled={paginaActual<=1} onClick={()=>setPagina(paginaActual-1)}>Anterior</button><span>{paginaActual} / {maxPagina}</span><button type="button" className={secund} disabled={paginaActual>=maxPagina} onClick={()=>setPagina(paginaActual+1)}>Siguiente</button></div>
        </footer>
      </div>}
    </section>
  </div>;
}

// Exportaciones de solo lectura: mismo conjunto de datos, filtros y métricas en PDF y Excel.
const LOGO_REPORTE_TESORERIA='data:image/png;base64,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lk0jSQAQVdk20wykyllZW5MbN6Kqoc4FusEoxX3hK1/yoeloL9hoBMceefTi0bFsfBxJCpHImOHW0GmnnTbWGtGQF27gCw/grvG1X/n2N0sDqVITZt6I2DAbduoL70uoZ7z3/e/PpTQga60TABhppMceefTo2JiKRtY20sYOLidmpV2KCQHEUVwUhRchJ+yES+FSTClcCjkPJ+pFvcALi5Jo2c1cXiRxAsDluYgfag0ddthhUWQBQGET6xWqeu53zg1MEjqxbNy3Fla8GWqd+53v5LXvg3l5xBFHRlEMwzBG+y3Wwq6rIoCoAHC5u/uela963WvFUMxUqEbGWMB5v+8D9v6Xf35ZM0kts3pfZHl4LgXqcNHz1c969XgImvm0brUzyETRdddd9+vf/27a9877o446qndvYTYi8rCTThYoEZGFFt7EplOUP/zBD7IsG9QgNk2/++1vb7/99izL+hXsxBgbHT344EOISVVl62ikm7YI5yct56JdKk6IYBoRPfkJT1gzOanWRJFlNkRGRUtXOqli3FrF+vxVv/rlTTffVIZ06rIg20iSxBjjof1G7977VWtX3XLzLarKzKpaoXRuyqSLo+i6664bb08sSpq2BjibJMnyJUvu6Ky3aYpOOdfPmc1E1rnil798z4fe/8pXvKpB1M3y4TSJlHcbHnn+c557wQ9/+MebbtjQHUeWmWZDvDh4M1uwbJNZFqqb0e5TvF+/fv0VV155+AEPHorT+nMdccQRF171Mw+AGN5Prh9ftmwZgQxBSm2328PxiI2iH/7oR3EcF/O4VyhuUYFXAnDJJZc8+MnPVBXVaj4jQwcf/OA/3XZTWbp8coLSdB5X3bFo52fCqgk7geAERIaseeu/v01na21b1Y/3skVydY8659GJTVXgCMnYWFm64449liPbiy6Gbdr8+c83Tk52IhuLqooYm3jM1rV1BrrE2nVrb7/t9kUPenD9y+VLly9duvSOW9e5PLezKyMMhYcURBnrBz72saOOPe7MU05LOYLAWAIw0hh6zzv/63kv/odyddnxVTqbF7+RdzrfhKcZQCkACKavo6Zpw3jcfOMtcZJWhb5aRVn333//yFo/vh6toazbBbD7HntUwABEw6MjIIj311xzTaPRKMtsqgxq2iwSqSg4tAAgFSioyMvrrvsTkSEyFNAAPEqD44899twfXGiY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i5fUmvV77rmn3mx2bjmKS+nISNjXd9SatbfecguynG1YDqKDls/fsmXrqtWrtmzZsmvnziAM+wf6wigaHR1du2btwLyB8fHxOI43bNgwMTExf2DeUUesqSfNxzZvevjRR0477TRqq5RRFG3ctAnAshXLwzAcGRndvn3byOhonmXlas+hhx569NFH37dhw/Dw8M5dO6etPOIF8weOO/a4MAzuueeekdHRjrvurFe/Znh4eNOmjUM7h0ulsjG8atWqm6+7ISqX0jQl4nVrjpwcG2+MT5566qlREBrmoZ3DmzZtGhkZOemUk421gQ2MNffde+/k5KRnFpGjjjpq8eIljUb9vrvvCY0ZbSTHrDt218iuHTt2dDjohONPuO6661Ydtsow33vXXQODg8uXLx8cHHzssUdHRkZHR0ecw+DgvKOPPhrAHXfcvnPnTjyVpNQtDKfVqVp442rPO+rw4w9fEDS3lcpxFAV151xRXyJ7C7e2cFMA4/oqlWpFAbW2aC3dYn3Vqc/Tb6nrkH0fe9CmZxxdT7V3SVikkhSYngctPOiE409Yt+6oc97wxp3Dw8x01x13/vvnPvet73yHAUN87rnnNl228bFHlTmywZGr1/yfj3xs40MPH7x0WRiG1/3yV+/7wP83vGPH9qGhSqlyyODiT338b7/5rW+detLJhy9ZfuEffmD70PbFixZveOCBf/jkJ2+68caJiQl1fv1x689+zWuu+uUvP/bRj83v668E0UnHHX/WS172s8t+FLH9g/dc8MqXvmxs18jLX/6Ks17zqit+/OMiEdlDfZ5xXFowb/7F//l1SdN777qrJ4rf8LqzTz7x5F9f++t//cxF3/jGN7KkaZhOOOH4M1/xil9fffXf/M1fz583YIjm9fc3G/UdQ9s/+9nPGOZyqfRHf3rhVb++etXqVatXHX7BO9/ZX6n2RPHwps1nn3nWKcefQM6feMwxv3f++V/98pezyfo73/2uN5/zptrk5Gmnnfbud73r8ksvazYaUM2TVFXWrlnziU98olmv9/b2vv8P/mDbtm1btmw5+aST//YTfzs0tH3VypV/8qE/2fzYxqFt2445et23Lv7mVVf+ctumLZJmPaXKFZde3qzVb7jm2ou/+JXxrTuWLVh4zmtft3Dhwhuvv+FTf/9Jzf2CgYGXvfglp510yuU/uDSywZ986EMnnXxybWLiZS992QvPeP7VP/8Fe/2Hv/nbl57xwm9945shsUvzP/+TPz3/bb/zo8sue/1rXn3S8cffeutt//O889YfeyxUL3jPu7Zs3rRzeMdpp57yl3/x57XJiUUHLbzwj//orjvvGN4xBBGzG5JaO4RJrc7+bTAE6jogLYRS1Q5UaZFy31rsXYseRe91EoVRkPfOpKPrD7LveeMLqm4sImcULs+gYhUGYFJpwUSrqBa5a4UdkuapQm0ppNBYZq7V6uVSSdO02yH2TCbNnQ3DLRs3Xfz1r684dMWhhxz6uX//XBAEjJZYKMyG9tmKLLPVXpdmmzdu+vY3LmFjHARhyG11nwEjqJTKY2Nj37z4G70cnvWSl33tS19p+jwsxSLivffOoY3LDVFx/sqf/fyWm252afaTH12xfNGS5zznOfN7+v6/974/V/nvH3zvfX/w/t89//yL/u0zNgyRZuCW8VYbnzjr5a+49bobHnnwobTWoMHWPQNQVdd27UZRlKbpFVdccdONN9UbdZe7JUuXTE5Ofvyv/ioqxV+++D9z7yYmJibGxo9dc+T3v/u9m6+5Tpx73imn/frBh374gx82s/TjH//40UesqfbPO+Lw1X/0gQ9meZY5d+arzvroRz/6/ve/H0BYint7ez/+8Y+/973v3bJlCxFddumli5YsYaIPf+TDr3/d6ycnJgBcddVVf/+Jv3vda14rzXTHpi3n/c7bLrzlNmb7oT/8wD2339Gs16MwHN+56+tf+Q9m+trXvvali//zoosuQu4v+873NjzwwPx5837+858P9vaf8+Y3hWw+9Ed/TMZ8/7vfu+Dd7/kfb3rzP/7Dp/JGcujBBx91+Or77r136bKlxx5xJHJHmaPMI3fNidrppz7nggsuGBkf/fHll1Z6e6Io+qMPfvB973/f5s2bmc1ll132mYsueukLX0hhaAo97/EtKtq3F6fA0mjZe5pTOn7wgPk/f3S+H94Qho5bLVLFFjdBBc/ugYiUDSEKRpPUVnoZgOa5qEa72QyzUrege3rIBNY5l7s8y3LxkiSJOp9lrYKmYk2bWZ5/zVFHnnjySStXrmwb+jACVsSV0kS9RoajUlyqlGuNRq3RyJ1zzmUuz7zL82kZiZY5z/MwCJYuXTp/4eDY5MTznn/GD374wyzL2XCz0bjkkktOOeWUnt5eNqbU1wfnrbHMNDEx8bGPfewv/vzPszyzxrBKq+wIooQCWV5IGmmj0ltZc9Sa019w+kte/pJ5gwOT9ck4jj75yb875th1jcZknidp2rSWADGWbGRL1VLTpQIfluLBgxauOmL18K5dxx237uYbrxd1qr5UKv385z9ff+IJbE0QRwosW75809Ytmx5+SLwnw4898vAtt9xy8imn3H7b7WmaRlFkmDds2PDA/fcvX7goJvvjH1x6yKKl83r6lixY+NyTT/3JZT8KwzAul5wImMZrk0uXL681GmEQRmQC4moYL+gbGBka9mn2sue/6NLvft9ay4brSfPSS3945NFHMfPExMTn//3z7/yfvwvRt7zxTd/99nckdT53Pst97lj8tb+++u8/8TcvfsELGrX6ts2bjl131H3337tt+1ZAsrT5wIb7tg8NHb1+vTGdCvencH0KQ8mAYJAtKTcvPO81YT5SiQ1Tq+0dMRk2bIgNGcsgIVZqAQNxcRARQ7zTYN7iH193hxWXUxA0m8358+Y1640nfpe/ARJVYmIyABrNhqrAcGgDmr7zsLbV3DB0Lg/CcPny5S99+cu86q6RXbfceUdhUBUaca1RryVNGG5mKWc+KMceUipXM5c7751z3nsKWs1wjbFBFH3kIx8hovnz5n/oz/5058iuII6Gd+0MosDYoNxTnpiY6Ovrs8bWGo3IGhC1vDvAXXfeeettt37owg9t2bYVs7jRicnl+aGHHOryXFXvvvvuTY888o53vP30U59zzuvf8Bcf/ch7/uB9Q0PbWVvFRB7iFUE5ft/5H3znBe8dHBz8u098Yuv2baVyecu2bSpqwzD3DkCapjYI8iwrAENV1VYqROy8Q5bnlMRxnKapz3NVjaIoyzLxMjg4yF5V9bOf/ewFF1zw8CMPf/WrX11w0MLUOQGWLF920ec/S0RkzCf/5Z9Sn8el+KKLLgqD0Fp74YUXNuqNLMvGR0Z7qz2NLC1XymmaWhvEcdzT03P9Dde/8sxXHn744evXr//ahX/81reeq1o4v5y15p8+9eljjjvuLW85948v/OP//Vf/m4hEvDVGRQGH3FcqZWuty11vX6XWqD/Fi0/AIKSxTLzslNVHLI60PkKa7VdAVoht1DPm+IGNI7c8PMJgU6i/u0ZGBgcHiWh6sFsAIZ06ntonnBuRMYaNEgRaKVdENWAj3jeHh8MgrMSl0No4CPv7+ryXoFQqVLvh7UP333/fp//1X/7hn//x81/6YuHx7ytXA1AyWZu/cHDX5LiJQq9S6esdq0/OP2ihWgYguY+D0BijIlmWKUCGxybGP/WPn37nu35/w0MP3nHP3fUs2fDAhpNOORnGNNKkWW+sX7/+zjvuTNPUWtOcnKz29zvvarU6gDiufOmLXz3xxJMPW7nKOSUyeZKXozKcCzjsLfcGJrBk6xON73zrO1/54le/+qX/2L5luzFR1syv+sVVf/zBC3/605+/+lWvFaE8F595KIuxDuRE/+M/v/aeC9538623bd42ZILo9jvvWr1mbe6l2UyDIFi6dOnozl0uzRiUTNbHR0dXHbZyXv+AZSZRhFGlWr3t5ltOOekkIgrYZElaKZVWHLxi6/btTcnraXLl1b9af8Lxzz399J/87Ke1pCGEXPzGbVs++rGP/f673/0757/j2uuvA1MjS//wAx/4nbe/bbw2uXVoe+LzLTuGnvP805uNhnrfrDeOOGLNzqEdWZZnWaaiX/7Sl//3X//VL665yoRB7lWU0txlzudObRjfeONNn/zUP376059+z3suePDBh49aezQpu9RBKCxXli1dcfdd98alysRErY1lUGAePzmR7WlBcvVw9T6THL9y/ptefpJNdgYmY6O0pyupCk2vQW37Q6O6qY5K5QfX3DlC5WlBv+Hh4f7+/iCKHkfSyW+YutN8K+UKMYdhyL29jz766GvPfu3hh696zmmnrTv66FtvvdWLpEkTWRbHsTFWCI60MMqv/tWvznv729euOuLoI49657ve9cPLLhVCWC3n6gfmzzdxmHvvvf/pT39y/vnnr169+vBVqy5433svvuSbTiWIo1qajNVr//crX/rTD/8FDP/Xf19y7lv/x4tf/KK1a9eeePLJ7/r93//Mv31GVV911qviciVNU/FSOGZF/M5dO//+7//+LW86N0/SPMt/+rOf/dmf/dnao9etWbv2vPPPu/SHlzYbTQAHLTpo+fLlhxx6yLqj1x119FFf+cqXT1h//MrDVh5++OG33nqr956ZC4lRrlYQWI6CVPyW4aF/+sxFf/6Rv4zLpSt/8YuVK1e++dw3H3r4ymOPPfYv/vIvP/3pT8dxrKphKX7kwQe/+73v/dVf/fXxxx+/du3aD3/0I29/xzsee+TRK6+88n/9r/+14tBDjjvuuI98+CPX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';
const paletaReporte={oscuro:'002B21',verde:'08734F',verdeClaro:'EAF5EF',dorado:'C3A05A',salida:'AC5148',rojoClaro:'FBEFEC',texto:'172B27',muted:'526762',linea:'DCE7E1',suave:'F4F8F6',blanco:'FFFFFF'};
const formatoReporte='"$"#,##0.00;-"$"#,##0.00;"$"0.00';
const notaReporte='Entradas y salidas brutas de los movimientos seleccionados: incluyen traspasos, compensaciones y reversión de anulaciones; no equivalen al flujo de efectivo externo.';
const notaSaldoReporte='Saldo histórico por bolsa: corresponde al último movimiento incluido al exportar. No es necesariamente el saldo disponible actual. Los saldos no se suman.';
const aCentavosReporte=v=>Math.round(Number(v)*100);
const colReporte=n=>{let s='';for(;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
const fechaLocalReporte=fecha=>{const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(fecha);const valor=tipo=>partes.find(p=>p.type===tipo)?.value;return valor('year')+'-'+valor('month')+'-'+valor('day');};
const fechaExcelReporte=v=>{const [y,m,d]=String(v||'').slice(0,10).split('-').map(Number);return y&&m&&d?new Date(Date.UTC(y,m-1,d)):null;};
const estadoReporte=r=>r.anulada?'Anulado':['anulacion','reversion_mora'].includes(r.tipo)?'Reversión':'Registrado';
const titulosReporte=['Fecha','Folio','Bolsa','Movimiento','Concepto','Beneficiario / destino','Forma de pago','Referencia bancaria','Entrada','Salida','Saldo histórico','Capital recuperado','Rendimiento recibido','Responsable','Fecha / hora de registro','Estado','Comprobante'];

function construirReporteTesoreria(rows,filtros,ahora=new Date()) {
  const fechaISO=fechaLocalReporte(ahora);
  const periodo=(filtros.desde?fechaCorta(filtros.desde):'Inicio')+' a '+(filtros.hasta?fechaCorta(filtros.hasta):fechaCorta(fechaISO));
  const alcance='Bolsa: '+(filtros.categoria?nombreBolsa(filtros.categoria):'Todas')+'  |  Movimiento: '+(filtros.tipo?TIPOS[filtros.tipo]||filtros.tipo:'Todos')+'  |  Periodo: '+periodo;
  const termino=String(filtros.busqueda||'').trim();
  const busqueda='Búsqueda: '+(termino.slice(0,200)||'Sin filtro')+(termino.length>200?' (primeros 200 caracteres)':'');
  const emitido='Generado: '+horaLocal(ahora.toISOString())+' (CDMX)  |  Moneda: MXN';
  const bolsas=BOLSAS.map(b=>({key:b.id,nombre:b.nombre,entrada:0,salida:0,ultimo:null}));
  const tipos=Object.entries(TIPOS).map(([key,nombre])=>({key,nombre,entrada:0,salida:0}));
  const porBolsa=new Map(bolsas.map(b=>[b.key,b]));const porTipo=new Map(tipos.map(t=>[t.key,t]));
  let totalEntrada=0,totalSalida=0;
  const movimientos=rows.map(r=>{
    const importe=aCentavosReporte(r.importe);
    const saldo=aCentavosReporte(r.saldo);
    if(r.importe==null||r.saldo==null||!Number.isSafeInteger(importe)||!Number.isSafeInteger(saldo))throw new Error('El historial contiene importes inválidos.');
    const b=porBolsa.get(r.categoria),t=porTipo.get(r.tipo);
    if(!b||!t)throw new Error('El historial contiene una bolsa o un tipo de movimiento no reconocido.');
    const e=Math.max(0,importe),s=Math.max(0,-importe);
    b.entrada+=e;b.salida+=s;t.entrada+=e;t.salida+=s;
    totalEntrada+=e;totalSalida+=s;
    // La RPC entrega orden descendente por registro; el primer asiento de cada bolsa es el último incluido.
    if(!b.ultimo)b.ultimo={saldo:saldo/100,folio:r.folio,fecha:fechaCorta(r.fecha)};
    const capital=r.capital==null?null:Number(r.capital),rendimiento=r.rendimiento==null?null:Number(r.rendimiento);
    if((capital!=null&&!Number.isFinite(capital))||(rendimiento!=null&&!Number.isFinite(rendimiento)))throw new Error('El historial contiene una recuperación inválida.');
    return {fecha:r.fecha,fechaTexto:fechaCorta(r.fecha),folio:String(r.folio||''),bolsa:b.nombre,movimiento:t.nombre,concepto:String(r.concepto||''),
      beneficiario:String(r.beneficiario||''),forma:String(r.forma_pago||''),referencia:String(r.referencia_pago||''),entrada:e/100,salida:s/100,saldo:saldo/100,
      capital,rendimiento,responsable:String(r.responsable||''),registro:r.registrado_en?horaLocal(r.registrado_en):'',estado:estadoReporte(r),comprobante:r.comprobante?'Adjunto':'Sin comprobante'};
  });
  if(!Number.isSafeInteger(totalEntrada)||!Number.isSafeInteger(totalSalida))throw new Error('El total del reporte excede el rango de precisión.');
  return {movimientos,bolsas:bolsas.map(b=>({...b,entrada:b.entrada/100,salida:b.salida/100})),tipos:tipos.map(t=>({...t,entrada:t.entrada/100,salida:t.salida/100})),
    cantidad:movimientos.length,entrada:totalEntrada/100,salida:totalSalida/100,neto:(totalEntrada-totalSalida)/100,alcance,busqueda,emitido,fechaISO};
}

function generarExcelTesoreria(ExcelJS,reporte) {
  const p=paletaReporte;
  const wb=new ExcelJS.Workbook();wb.creator='Fondo Legacy';wb.title='Estado de movimientos de Tesorería Interna';wb.calcProperties.fullCalcOnLoad=true;
  const pagina={paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.25,right:0.25,top:0.3,bottom:0.3,header:0.1,footer:0.1}};
  const resumen=wb.addWorksheet('Resumen',{properties:{tabColor:{argb:'FF'+p.verde}},pageSetup:{...pagina,fitToHeight:1}});
  const detalle=wb.addWorksheet('Movimientos',{properties:{tabColor:{argb:'FF'+p.dorado}},pageSetup:pagina});
  const logo=wb.addImage({base64:LOGO_REPORTE_TESORERIA,extension:'png'});
  const relleno=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}});
  const fuente=(c=p.texto,bold=false,size=10)=>({name:'Arial',size,bold,color:{argb:'FF'+c}});
  function celda(ws,f,c,v,o={}) {
    const x=ws.getCell(f,c);x.value=v;x.font=fuente(o.color||p.texto,!!o.bold,o.size||10);
    x.alignment={vertical:'middle',horizontal:o.align||'left',wrapText:!!o.wrap,indent:o.align==='center'?0:1};
    if(o.fill)x.fill=relleno(o.fill);if(o.numFmt)x.numFmt=o.numFmt;
    if(o.borde)x.border={bottom:{style:'thin',color:{argb:'FF'+p.linea}}};
    return x;
  }
  function banda(ws,f,c1,c2,v,o={}) {
    for(let c=c1;c<=c2;c++)celda(ws,f,c,null,o);
    if(c2>c1)ws.mergeCells(f,c1,f,c2);
    return celda(ws,f,c1,v,o);
  }
  function cabecera(ws,n,titulo) {
    ws.views=[{showGridLines:false}];
    for(let r=1;r<=4;r++){ws.getRow(r).height=19;for(let c=1;c<=n;c++)celda(ws,r,c,null,{fill:p.oscuro});}
    ws.addImage(logo,{tl:{col:0.15,row:0.12},ext:{width:100,height:89.67},editAs:'oneCell'});
    banda(ws,1,3,n,'FONDO LEGACY',{fill:p.oscuro,color:p.dorado,bold:true,size:12});
    banda(ws,2,3,n,titulo,{fill:p.oscuro,color:p.blanco,bold:true,size:19});
    banda(ws,3,3,n,'Tesorería Interna',{fill:p.oscuro,color:p.blanco,size:11});
    banda(ws,4,3,n,reporte.emitido,{fill:p.oscuro,color:p.blanco,size:10});
    ws.getRow(5).height=4;banda(ws,5,1,n,'',{fill:p.dorado});
    ws.getRow(6).height=30;banda(ws,6,1,n,reporte.alcance,{fill:p.suave,color:p.texto,wrap:true});
    ws.getRow(7).height=32;banda(ws,7,1,n,reporte.busqueda,{color:p.muted,wrap:true});
    ws.headerFooter.oddFooter='&L Fondo Legacy | Tesorería Interna&R Página &P de &N';
  }
  const widths=[14,24,22,27,54,27,23,28,18,18,18,18,18,25,27,18,22];
  widths.forEach((w,i)=>detalle.getColumn(i+1).width=w);
  cabecera(detalle,titulosReporte.length,'Estado de movimientos');
  detalle.getRow(8).height=20;banda(detalle,8,1,17,'DETALLE DE MOVIMIENTOS | Saldo histórico informado por bolsa',{fill:p.verde,color:p.blanco,bold:true});
  detalle.getRow(9).height=30;
  titulosReporte.forEach((t,i)=>celda(detalle,9,i+1,t,{fill:p.oscuro,color:p.blanco,bold:true,align:'center',wrap:true}));
  const primer=10;
  reporte.movimientos.forEach((m,i)=>{
    const r=primer+i;
    const vals=[fechaExcelReporte(m.fecha),m.folio,m.bolsa,m.movimiento,m.concepto,m.beneficiario,m.forma,m.referencia,m.entrada,m.salida,m.saldo,m.capital,m.rendimiento,m.responsable,m.registro,m.estado,m.comprobante];
    const bg=i%2===0?p.blanco:p.suave;
    vals.forEach((v,j)=>{
      const col=j+1,importe=col>=9&&col<=13;
      const color=col===9?p.verde:col===10?p.salida:col===16&&m.estado==='Anulado'?p.salida:p.texto;
      celda(detalle,r,col,v,{fill:bg,color,bold:col===2||col===9||col===10||col===11||col===16,align:importe?'right':col===1?'center':'left',wrap:!importe,borde:true,
        numFmt:col===1?'dd/mm/yyyy':importe?formatoReporte:undefined});
    });
    const lineas=Math.max(1,...vals.map((v,j)=>j===0||j>=8&&j<=12?1:String(v??'').split('\n').reduce((n,l)=>n+Math.max(1,Math.ceil(l.length/Math.max(8,widths[j]-4))),0)));
    detalle.getRow(r).height=Math.min(200,Math.max(20,lineas*14+4));
  });
  const ultimo=Math.max(primer,primer+reporte.cantidad-1),total=primer+reporte.cantidad+1;
  if(!reporte.cantidad){detalle.getRow(primer).height=24;banda(detalle,primer,1,17,'Sin movimientos para los filtros seleccionados.',{color:p.muted});}
  detalle.getRow(total).height=24;banda(detalle,total,1,8,'TOTALES DE LOS MOVIMIENTOS SELECCIONADOS',{fill:p.verdeClaro,bold:true,color:p.oscuro});
  celda(detalle,total,9,{formula:reporte.cantidad?'SUM(I'+primer+':I'+ultimo+')':'0',result:reporte.entrada},{fill:p.verdeClaro,color:p.verde,bold:true,align:'right',numFmt:formatoReporte});
  celda(detalle,total,10,{formula:reporte.cantidad?'SUM(J'+primer+':J'+ultimo+')':'0',result:reporte.salida},{fill:p.verdeClaro,color:p.salida,bold:true,align:'right',numFmt:formatoReporte});
  banda(detalle,total,11,17,'Neto: entradas menos salidas. No se suman los saldos históricos.',{fill:p.verdeClaro,color:p.muted,wrap:true});
  detalle.getRow(total+2).height=34;banda(detalle,total+2,1,17,notaReporte,{color:p.muted,wrap:true});
  detalle.views=[{state:'frozen',xSplit:2,ySplit:9,showGridLines:false}];
  if(reporte.cantidad)detalle.autoFilter={from:'A9',to:'Q'+ultimo};
  detalle.pageSetup.printTitlesRow='1:9';detalle.pageSetup.printArea='A1:Q'+(total+2);

  [13,20,17,19,17,19,13,20,17,19,17,19].forEach((w,i)=>resumen.getColumn(i+1).width=w);
  cabecera(resumen,12,'Estado de movimientos');
  resumen.getRow(8).height=19;banda(resumen,8,1,12,'RESUMEN DE MOVIMIENTOS',{fill:p.verde,color:p.blanco,bold:true});
  const kpis=[['Movimientos registrados',reporte.cantidad,reporte.cantidad?'COUNTA(Movimientos!B'+primer+':B'+ultimo+')':'0',p.texto,'#,##0'],
    ['Entradas',reporte.entrada,'Movimientos!I'+total,p.verde,formatoReporte],['Salidas',reporte.salida,'Movimientos!J'+total,p.salida,formatoReporte],['Neto de movimientos',reporte.neto,'D10-G10',p.oscuro,formatoReporte]];
  resumen.getRow(9).height=19;resumen.getRow(10).height=30;
  kpis.forEach(([label,value,formula,color,numFmt],i)=>{
    const c=1+3*i;banda(resumen,9,c,c+2,label,{fill:p.verdeClaro,color:p.muted,bold:true});
    banda(resumen,10,c,c+2,{formula,result:value},{fill:p.verdeClaro,color,bold:true,size:18,numFmt,align:'left'});
  });
  resumen.getRow(11).height=9;
  const encabezadoGrafica=(inicio,titulo)=>{
    banda(resumen,12,inicio,inicio+5,titulo,{fill:p.oscuro,color:p.blanco,bold:true});
    banda(resumen,13,inicio,inicio+1,'Categoría',{fill:p.suave,color:p.muted,bold:true});
    banda(resumen,13,inicio+2,inicio+3,'Entradas',{fill:p.suave,color:p.verde,bold:true,align:'center'});
    banda(resumen,13,inicio+4,inicio+5,'Salidas',{fill:p.suave,color:p.salida,bold:true,align:'center'});
  };
  resumen.getRow(12).height=21;resumen.getRow(13).height=20;
  encabezadoGrafica(1,'MOVIMIENTOS POR BOLSA');encabezadoGrafica(7,'MOVIMIENTOS POR TIPO');
  function barras(grupo,col,criterio) {
    const primero=14,fin=primero+grupo.length-1;
    const v1=colReporte(col+3),v2=colReporte(col+5),b1=colReporte(col+2),b2=colReporte(col+4),et=colReporte(col);
    const max=Math.max(0.01,...grupo.flatMap(g=>[g.entrada,g.salida]));
    const rango1='$'+v1+'$'+primero+':$'+v1+'$'+fin,rango2='$'+v2+'$'+primero+':$'+v2+'$'+fin;
    grupo.forEach((g,i)=>{
      const r=primero+i,bg=i%2===0?p.blanco:p.suave;
      resumen.getRow(r).height=22;
      banda(resumen,r,col,col+1,g.nombre,{fill:bg,wrap:true,borde:true});
      [[col+3,'I',g.entrada,p.verde],[col+5,'J',g.salida,p.salida]].forEach(([c,l,valor,color])=>{
        const f=reporte.cantidad?'SUMIF(Movimientos!$'+criterio+'$'+primer+':$'+criterio+'$'+ultimo+','+et+r+',Movimientos!$'+l+'$'+primer+':$'+l+'$'+ultimo+')':'0';
        celda(resumen,r,c,{formula:f,result:valor},{fill:bg,color,bold:true,align:'right',numFmt:formatoReporte,borde:true});
      });
      [[col+2,v1,g.entrada,p.verde],[col+4,v2,g.salida,p.salida]].forEach(([c,letra,valor,color])=>{
        const ref=letra+r,ratio=valor/max;
        // Barras nativas en celdas ligadas a los importes; la fórmula se recalcula al editar el detalle.
        const n=valor>0?Math.max(1,Math.round(ratio*12)):0;
        const f='IF('+ref+'>0,REPT("█",MAX(1,ROUND('+ref+'/MAX('+rango1+','+rango2+',0.01)*12,0))),"")';
        const x=celda(resumen,r,c,{formula:f,result:'█'.repeat(n)},{fill:bg,color,size:8,borde:true});
        x.font={...x.font,name:'Consolas'};
      });
    });
  }
  barras(reporte.bolsas,1,'C');barras(reporte.tipos,7,'D');
  const finGraf=13+Math.max(reporte.bolsas.length,reporte.tipos.length);
  const sec=finGraf+2;resumen.getRow(sec).height=22;banda(resumen,sec,1,12,'ÚLTIMO SALDO HISTÓRICO POR BOLSA',{fill:p.oscuro,color:p.blanco,bold:true});
  resumen.getRow(sec+1).height=20;
  [[1,3,'Bolsa'],[4,6,'Último saldo'],[7,9,'Fecha'],[10,12,'Folio del movimiento']].forEach(([a,b,t])=>banda(resumen,sec+1,a,b,t,{fill:p.suave,color:p.muted,bold:true}));
  reporte.bolsas.forEach((b,i)=>{
    const r=sec+2+i,bg=i%2===0?p.blanco:p.suave;resumen.getRow(r).height=19;
    banda(resumen,r,1,3,b.nombre,{fill:bg,borde:true});
    banda(resumen,r,4,6,b.ultimo?.saldo??'—',{fill:bg,bold:true,color:p.oscuro,align:'right',numFmt:formatoReporte,borde:true});
    banda(resumen,r,7,9,b.ultimo?.fecha||'—',{fill:bg,borde:true});
    banda(resumen,r,10,12,b.ultimo?.folio||'—',{fill:bg,borde:true});
  });
  const pie=sec+2+reporte.bolsas.length;
  resumen.getRow(pie).height=28;banda(resumen,pie,1,12,notaSaldoReporte,{color:p.muted,wrap:true});
  resumen.getRow(pie+1).height=28;banda(resumen,pie+1,1,12,notaReporte,{color:p.muted,wrap:true});
  resumen.pageSetup.printArea='A1:L'+(pie+1);
  wb.views=[{activeTab:0,visibility:'visible'}];
  return wb;
}

function generarPdfTesoreria(jsPDF,autoTable,reporte) {
  const p=paletaReporte,doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
  const w=doc.internal.pageSize.getWidth(),h=doc.internal.pageSize.getHeight(),m=10,ancho=w-2*m;
  doc.setProperties({title:'Fondo Legacy - Estado de movimientos de Tesorería Interna',author:'Fondo Legacy'});
  const color=(hex)=>'#'+hex;
  const texto=(t,x,y,size=9,c=p.texto,bold=false,opts={})=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(color(c));doc.text(String(t),x,y,opts);};
  const caja=(x,y,a,b,c)=>{doc.setFillColor(color(c));doc.rect(x,y,a,b,'F');};
  function cabecera(subtitulo) {
    caja(0,0,w,29,p.oscuro);caja(0,29,w,1.1,p.dorado);
    doc.addImage(LOGO_REPORTE_TESORERIA,'PNG',m,2,27,27*269/300,'legacy-tesoreria');
    texto('FONDO LEGACY',m+33,7.5,10,p.dorado,true);
    texto('Estado de movimientos',m+33,16.2,21,p.blanco,true);
    texto('Tesorería Interna | '+subtitulo,m+33,23.2,10,p.blanco,false);
    texto(reporte.emitido,w-m,9,8,p.blanco,false,{align:'right'});
  }
  const bloqueTexto=(t,y,size=8,c=p.muted)=>{
    doc.setFont('helvetica','normal');doc.setFontSize(size);doc.setTextColor(color(c));
    const lines=doc.splitTextToSize(t,ancho);doc.text(lines,m,y);return y+lines.length*size*0.3528*1.15;
  };
  function titulo(t,x,y,a){caja(x,y,a,6,p.oscuro);texto(t,x+2,y+4.2,9,p.blanco,true);}
  function importeAjustado(v,x,y,limite,tam=8,c=p.texto,bold=true) {
    const value=moneda(v);doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(tam);
    while(doc.getTextWidth(value)>limite&&tam>5.5){tam-=0.25;doc.setFontSize(tam);}
    texto(value,x,y,tam,c,bold,{align:'right'});
  }
  cabecera('Resumen');
  let y=bloqueTexto(reporte.alcance,35,8,p.texto);y=bloqueTexto(reporte.busqueda,y+1.8,8,p.muted)+2.5;
  const kpis=[['Movimientos registrados',reporte.cantidad,p.texto],['Entradas',reporte.entrada,p.verde],['Salidas',reporte.salida,p.salida],['Neto de movimientos',reporte.neto,p.oscuro]];
  const kw=(ancho-9)/4;
  kpis.forEach(([t,v,c],i)=>{const x=m+i*(kw+3);caja(x,y,kw,16,p.verdeClaro);texto(t,x+3,y+5.3,9,p.muted,true);
    if(i===0)texto(Number(v).toLocaleString('es-MX'),x+3,y+12.7,15,c,true);
    else{let fs=15;doc.setFont('helvetica','bold');doc.setFontSize(fs);while(doc.getTextWidth(moneda(v))>kw-6&&fs>8){fs-=0.5;doc.setFontSize(fs);}texto(moneda(v),x+3,y+12.7,fs,c,true);}
  });
  y+=20;
  const altoFilaGrafica=Math.max(reporte.bolsas.length,reporte.tipos.length)>8?4.9:6.1;
  function grafica(grupo,x,top,aw,heading) {
    titulo(heading,x,top,aw);
    const lab=44,series=(aw-lab)/2,barW=series*0.38,amountW=series-barW-2.5;
    texto('Categoría',x+1,top+10,7.5,p.muted,true);
    texto('Entradas',x+lab+series/2,top+10,7.5,p.verde,true,{align:'center'});
    texto('Salidas',x+lab+series*1.5,top+10,7.5,p.salida,true,{align:'center'});
    const max=Math.max(0.01,...grupo.flatMap(g=>[g.entrada,g.salida]));
    grupo.forEach((g,i)=>{
      const yy=top+12+i*altoFilaGrafica,bg=i%2===0?p.suave:p.blanco;
      caja(x,yy,aw,altoFilaGrafica,bg);
      let fs=8;doc.setFont('helvetica','normal');doc.setFontSize(fs);while(doc.getTextWidth(g.nombre)>lab-2&&fs>6.5){fs-=0.25;doc.setFontSize(fs);}
      texto(g.nombre,x+1,yy+4,fs,p.texto);
      [[g.entrada,p.verde],[g.salida,p.salida]].forEach(([v,c],j)=>{
        const sx=x+lab+series*j;
        caja(sx+0.5,yy+2,barW-1,2.1,p.linea);
        if(v>0)caja(sx+0.5,yy+2,Math.max(0.35,(barW-1)*v/max),2.1,c);
        importeAjustado(v,sx+series-1,yy+4,amountW,7.5,c);
      });
    });
  }
  const gw=(ancho-4)/2;
  grafica(reporte.bolsas,m,y,gw,'MOVIMIENTOS POR BOLSA');grafica(reporte.tipos,m+gw+4,y,gw,'MOVIMIENTOS POR TIPO');
  y+=12+Math.max(reporte.bolsas.length,reporte.tipos.length)*altoFilaGrafica+4;
  titulo('ÚLTIMO SALDO HISTÓRICO POR BOLSA',m,y,ancho);
  autoTable(doc,{startY:y+6,margin:{left:m,right:m,bottom:14},head:[['Bolsa','Último saldo','Fecha','Folio del movimiento']],
    body:reporte.bolsas.map(b=>[b.nombre,b.ultimo?moneda(b.ultimo.saldo):'—',b.ultimo?.fecha||'—',b.ultimo?.folio||'—']),
    theme:'plain',styles:{font:'helvetica',fontSize:8,cellPadding:1.45,textColor:color(p.texto),lineColor:color(p.linea),lineWidth:0.1,overflow:'linebreak'},
    headStyles:{fillColor:color(p.verdeClaro),textColor:color(p.oscuro),fontStyle:'bold'},alternateRowStyles:{fillColor:color(p.suave)},
    columnStyles:{0:{cellWidth:69},1:{cellWidth:69,halign:'right'},2:{cellWidth:69},3:{cellWidth:ancho-207}}});
  y=doc.lastAutoTable.finalY+4;
  y=bloqueTexto(notaSaldoReporte,y,7,p.muted)+1.5;
  bloqueTexto(notaReporte,y,7,p.muted);

  doc.addPage();
  const columnas=[{header:'Fecha / folio',dataKey:'fecha'},{header:'Bolsa / movimiento',dataKey:'bolsa'},{header:'Concepto / datos de operación',dataKey:'detalle'},
    {header:'Entrada',dataKey:'entrada'},{header:'Salida',dataKey:'salida'},{header:'Saldo histórico',dataKey:'saldo'},
    {header:'Responsable / registro',dataKey:'responsable'},{header:'Estado',dataKey:'estado'}];
  const body=reporte.movimientos.map(r=>({fecha:[r.fechaTexto,r.folio].join('\n'),bolsa:[r.bolsa,r.movimiento].join('\n'),
    detalle:[r.concepto,[r.beneficiario?'Destino: '+r.beneficiario:'',r.forma?'Forma: '+r.forma:''].filter(Boolean).join(' | '),
      [r.referencia?'Ref.: '+r.referencia:'',r.comprobante==='Adjunto'?'Comprobante adjunto':'Sin comprobante'].filter(Boolean).join(' | '),
      [r.capital!=null?'Capital recuperado: '+moneda(r.capital):'',r.rendimiento!=null?'Rendimiento recibido: '+moneda(r.rendimiento):''].filter(Boolean).join(' | ')].filter(Boolean).join('\n'),
    entrada:moneda(r.entrada),salida:moneda(r.salida),saldo:moneda(r.saldo),responsable:[r.responsable,r.registro].filter(Boolean).join('\n'),estado:r.estado}));
  const detailW=ancho-28-38-24-24-25-34-20;
  autoTable(doc,{columns:columnas,body:body.length?body:[{detalle:'Sin movimientos para los filtros seleccionados.'}],
    foot:[{fecha:'TOTALES',bolsa:'Movimientos: '+reporte.cantidad,detalle:'Neto de movimientos: '+moneda(reporte.neto),entrada:moneda(reporte.entrada),salida:moneda(reporte.salida),saldo:'—',responsable:'',estado:''}],
    startY:43,showHead:'everyPage',showFoot:'lastPage',rowPageBreak:'avoid',margin:{left:m,right:m,top:43,bottom:14},
    theme:'plain',styles:{font:'helvetica',fontSize:8,cellPadding:1.65,textColor:color(p.texto),lineColor:color(p.linea),lineWidth:0.12,overflow:'linebreak',valign:'middle'},
    headStyles:{fillColor:color(p.oscuro),textColor:color(p.blanco),fontStyle:'bold',fontSize:8},footStyles:{fillColor:color(p.verdeClaro),textColor:color(p.oscuro),fontStyle:'bold'},
    alternateRowStyles:{fillColor:color(p.suave)},columnStyles:{fecha:{cellWidth:28},bolsa:{cellWidth:38},detalle:{cellWidth:detailW},entrada:{cellWidth:24,halign:'right',textColor:color(p.verde)},salida:{cellWidth:24,halign:'right',textColor:color(p.salida)},saldo:{cellWidth:25,halign:'right'},responsable:{cellWidth:34},estado:{cellWidth:20}},
    didParseCell:d=>{if(d.section==='body'&&d.column.dataKey==='estado'&&d.cell.raw==='Anulado'){d.cell.styles.textColor=color(p.salida);d.cell.styles.fontStyle='bold';}},
    willDrawPage:()=>{cabecera('Detalle de movimientos');texto('Movimientos seleccionados: '+reporte.cantidad+' | '+(reporte.fechaISO?fechaCorta(reporte.fechaISO):'')+' | Consultar filtros completos en el resumen.',m,36,8,p.muted);},
  });
  const pages=doc.getNumberOfPages();
  for(let i=1;i<=pages;i++){doc.setPage(i);doc.setDrawColor(color(p.dorado));doc.setLineWidth(0.3);doc.line(m,h-10,w-m,h-10);texto('Fondo Legacy | Tesorería Interna | MXN',m,h-5.5,7.5,p.muted);texto('Página '+i+' de '+pages,w-m,h-5.5,7.5,p.muted,false,{align:'right'});}
  return doc;
}

async function exportar(filtros,tipo) {
  const rows=[];
  let offset=0,total=0;
  do {
    const r=await consultarHistorial(filtros,offset,500);
    total=Number(r.total);
    if(!r.movimientos.length){if(offset<total)throw new Error('El historial cambió durante la exportación. Actualiza y vuelve a intentar.');break;}
    rows.push(...r.movimientos);offset+=r.movimientos.length;
  }while(offset<total);
  if(rows.length!==total||new Set(rows.map(r=>r.id_asiento)).size!==rows.length)throw new Error('El historial cambió durante la exportación. Actualiza y vuelve a intentar.');
  const reporte=construirReporteTesoreria(rows,filtros);
  const nombre='Tesoreria_Legacy_'+reporte.fechaISO;
  if(tipo==='excel'){
    const mod=await import('exceljs');const ExcelJS=mod.default?.Workbook?mod.default:mod;
    const workbook=generarExcelTesoreria(ExcelJS,reporte);
    const blob=new Blob([await workbook.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const url=URL.createObjectURL(blob);
    try {const a=document.createElement('a');a.href=url;a.download=nombre+'.xlsx';document.body.appendChild(a);a.click();a.remove();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }else{
    const {jsPDF}=await import('jspdf');const autoTable=(await import('jspdf-autotable')).default;
    generarPdfTesoreria(jsPDF,autoTable,reporte).save(nombre+'.pdf');
  }
}



export default function TesoreriaModule({categoriaInicial=''}) {
  const [filtros,setFiltros]=useState(()=>filtrosVacios(BOLSAS.some(b=>b.id===categoriaInicial)?categoriaInicial:''));
  const [borrador,setBorrador]=useState(filtros);
  const [saldos,setSaldos]=useState(null);
  const [inversiones,setInversiones]=useState([]);
  const [inversionError,setInversionError]=useState('');
  const [historial,setHistorial]=useState(null);
  const [pagina,setPagina]=useState(1);
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(true);
  const [cargaHistorial,setCargaHistorial]=useState(true);
  const [error,setError]=useState('');
  const [errorHistorial,setErrorHistorial]=useState('');
  const [notice,setNotice]=useState('');
  const [modal,setModal]=useState(null);
  const [exportando,setExportando]=useState('');
  const [verInversiones,setVerInversiones]=useState(false);
  const totalDisponible=useMemo(()=>saldos?sumar(saldos,'saldo'):null,[saldos]);
  const refrescar=()=>setRevision(r=>r+1);
  useEffect(()=>{
    let activo=true;const ctl=new AbortController();setLoading(true);setError('');setInversionError('');
    consultarSaldos(ctl.signal).then(r=>{if(activo)setSaldos(r);}).catch(e=>{if(activo){setSaldos(null);setError(e.message);}}).finally(()=>{if(activo)setLoading(false);});
    consultarInversiones(ctl.signal).then(r=>{if(activo)setInversiones(r);}).catch(e=>{if(activo){setInversiones([]);setInversionError(e.message);}});
    return()=>{activo=false;ctl.abort();};
  },[revision]);
  useEffect(()=>{
    let activo=true;const ctl=new AbortController();setCargaHistorial(true);setErrorHistorial('');
    consultarHistorial(filtros,(pagina-1)*PAGE,PAGE,ctl.signal).then(r=>{
      if(activo){setHistorial(r);const max=Math.max(1,Math.ceil(Number(r.total)/PAGE));if(pagina>max)setPagina(max);}
    }).catch(e=>{if(activo){setHistorial(null);setErrorHistorial(e.message);}}).finally(()=>{if(activo)setCargaHistorial(false);});
    return()=>{activo=false;ctl.abort();};
  },[filtros,pagina,revision]);
  const elegirBolsa=(id)=>{
    const f={...filtros,categoria:id};setFiltros(f);setBorrador(f);setPagina(1);
  };
  const aplicar=e=>{
    e.preventDefault();if(borrador.desde&&borrador.hasta&&borrador.desde>borrador.hasta){setNotice('La fecha final debe ser igual o posterior a la inicial.');return;}
    setNotice('');setFiltros({...borrador});setPagina(1);
  };
  const abrir=(tipo,operacion=null)=>{setNotice('');setModal({tipo,operacion});};
  const exito=folio=>{setModal(null);setNotice('Movimiento registrado: '+folio);setPagina(1);refrescar();window.dispatchEvent(new Event('legacy:tesoreria-actualizada'));};
  const verDocumento=async path=>{
    const ventana=window.open('about:blank','_blank');
    if(!ventana){setNotice('Permite ventanas emergentes para abrir el comprobante.');return;}
    ventana.opener=null;
    try{ventana.location.href=await abrirComprobante(path);}catch(e){ventana.close();setNotice(e.message);}
  };
  const descargar=async tipo=>{setExportando(tipo);setNotice('');try{await exportar(filtros,tipo);}catch(e){setNotice('No se pudo exportar: '+e.message);}finally{setExportando('');}};
  const pagTotal=Math.max(1,Math.ceil(Number(historial?.total||0)/PAGE));
  return <div className="bg-slate-50 min-h-full p-3 md:p-6 space-y-5">
    <header className="flex flex-wrap justify-between items-start gap-3">
      <div><h1 className="font-bold text-2xl md:text-3xl text-slate-900">Tesorería Interna</h1>
        <p className="text-sm text-slate-600 mt-1">Control de los recursos administrativos del Fondo Legacy.</p></div>
      <button onClick={refrescar} disabled={loading} type="button" className={secund}>{loading?'Actualizando…':'Actualizar'}</button>
    </header>
    <section className="rounded-2xl bg-emerald-900 text-white p-5 md:p-7 flex flex-wrap justify-between items-center gap-4">
      <div><p className="text-emerald-100 text-sm">Saldo total disponible para administración</p>
        <p className="font-bold text-3xl md:text-4xl tabular-nums mt-1">{loading?'…':moneda(totalDisponible)}</p>
        <p className="text-emerald-200 text-xs mt-2">No incluye el ahorro de socios ni capital de préstamos.</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={loading||!saldos} onClick={()=>abrir('retiro')} className={btn+' bg-white text-emerald-900 hover:bg-emerald-50'}>+ Registrar retiro</button>
        <button type="button" disabled={loading||!saldos} onClick={()=>abrir('traspaso')} className={btn+' bg-emerald-800 border border-emerald-600 text-white'}>⇄ Traspasar</button>
      </div>
    </section>
    {error&&<p role="alert" className="text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">No se pudo consultar los saldos. {error}</p>}
    {notice&&<div role="status" className="bg-blue-50 border border-blue-200 p-3 rounded-xl text-blue-900 flex items-center justify-between gap-2"><span>{notice}</span><button onClick={()=>setNotice('')} className="text-xl" type="button" aria-label="Cerrar aviso">×</button></div>}
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {BOLSAS.map(b=>{
        const s=saldos?.find(r=>r.categoria===b.id);
        const claseTarjeta='text-left rounded-2xl border p-4 transition hover:shadow-md '+b.fondo+' '+b.borde+' '+b.texto+(filtros.categoria===b.id?' ring-2 ring-offset-2 ring-emerald-600':'');
        const contenido=<>
          <div className="flex justify-between gap-2 items-center"><h2 className="font-semibold">{b.nombre}</h2><span className="text-xl" aria-hidden="true">{b.icono}</span></div>
          <p className="text-xs mt-3">Saldo disponible</p><p className="text-2xl font-bold tabular-nums break-words">{loading?'…':moneda(s?.saldo)}</p>
          <div className="border-t border-current/20 mt-3 pt-3 space-y-1 text-xs">
            <div className="flex justify-between gap-2"><span>{b.cobro?'Recaudado acumulado':'Interés distribuido'}</span><b>{moneda(b.cobro?s?.recaudado:s?.distribuido)}</b></div>
            <div className="flex justify-between gap-2"><span>Otras entradas</span><b>{moneda(s?.otras_entradas)}</b></div>
            <div className="flex justify-between gap-2"><span>Salidas</span><b>{moneda(s?.salidas)}</b></div>
            {b.id==='inversiones'&&<div className="flex justify-between gap-2"><span>Capital invertido pendiente</span><b>{moneda(s?.capital_invertido)}</b></div>}
          </div>
          <p className="font-semibold text-xs mt-3">Ver movimientos →</p>
        </>;
        return b.id==='inversiones'?<div key={b.id} className={claseTarjeta}>
          <button type="button" onClick={()=>elegirBolsa(b.id)} className="w-full text-left">{contenido}</button>
          <button type="button" onClick={()=>setVerInversiones(true)} className="mt-3 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100">Ver inversiones →</button>
        </div>:<button type="button" key={b.id} onClick={()=>elegirBolsa(b.id)} className={claseTarjeta}>{contenido}</button>;
      })}
    </section>
    <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-bold text-slate-900">Control de inversiones</h2><p className="text-xs text-slate-500">Distingue el capital invertido del gasto definitivo y registra las recuperaciones.</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!saldos||loading} className={secund} onClick={()=>abrir('inversion')}>+ Registrar inversión</button>
          <button type="button" disabled={!saldos||loading||!inversiones.length||!!inversionError} className={secund} onClick={()=>abrir('recuperacion')}>Registrar recuperación</button>
          <button type="button" className={secund} onClick={()=>setVerInversiones(true)}>Ver inversiones</button>
        </div>
      </div>
      {inversionError&&<p className="text-red-700 text-sm mt-2">No se pudieron consultar las inversiones. {inversionError}</p>}
    </section>
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="p-4 md:p-5 border-b flex flex-wrap justify-between gap-3 items-center">
        <div><h2 className="font-bold text-lg text-slate-900">Historial de movimientos</h2><p className="text-xs text-slate-500">{filtros.categoria?nombreBolsa(filtros.categoria):'Todas las bolsas'} · Saldo histórico por orden de registro.</p></div>
        <div className="flex gap-2">
          <button disabled={!!exportando||cargaHistorial||!historial} onClick={()=>descargar('excel')} type="button" className={secund}>{exportando==='excel'?'Exportando…':'Excel ↓'}</button>
          <button disabled={!!exportando||cargaHistorial||!historial} onClick={()=>descargar('pdf')} type="button" className={secund}>{exportando==='pdf'?'Exportando…':'PDF ↓'}</button>
        </div>
      </div>
      <form className="p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 items-end" onSubmit={aplicar}>
        {label('Bolsa',<select className={campo} value={borrador.categoria} onChange={e=>setBorrador(f=>({...f,categoria:e.target.value}))}><option value="">Todas</option>{BOLSAS.map(b=><option key={b.id} value={b.id}>{b.nombre}</option>)}</select>)}
        {label('Movimiento',<select className={campo} value={borrador.tipo} onChange={e=>setBorrador(f=>({...f,tipo:e.target.value}))}><option value="">Todos</option>{Object.entries(TIPOS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>)}
        {label('Desde',<input className={campo} type="date" value={borrador.desde} onChange={e=>setBorrador(f=>({...f,desde:e.target.value}))}/>)}
        {label('Hasta',<input className={campo} type="date" value={borrador.hasta} onChange={e=>setBorrador(f=>({...f,hasta:e.target.value}))}/>)}
        {label('Buscar folio o concepto',<input className={campo} value={borrador.busqueda} onChange={e=>setBorrador(f=>({...f,busqueda:e.target.value}))} placeholder="Folio, proveedor…"/>)}
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-5">
          <button type="submit" className={prim}>Aplicar filtros</button>
          <button type="button" onClick={()=>{const f=filtrosVacios();setFiltros(f);setBorrador(f);setPagina(1);}} className={secund}>Limpiar</button>
        </div>
      </form>
      {errorHistorial&&<p className="text-red-700 p-4 bg-red-50" role="alert">No se pudo cargar el historial. {errorHistorial}</p>}
      {cargaHistorial?<p className="p-8 text-center text-slate-500">Cargando movimientos…</p>:historial&&(
        <div className="overflow-x-auto">
          {historial.movimientos.length===0?<p className="p-8 text-center text-slate-500">No hay movimientos para estos filtros.</p>:<table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-y"><tr>{['Fecha / folio','Bolsa / movimiento','Concepto / referencia','Entrada','Salida','Saldo','Responsable','Acciones'].map(h=><th scope="col" key={h} className="px-3 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>{historial.movimientos.map(r=><tr key={r.id_asiento} className="border-b border-slate-100 hover:bg-slate-50">
              <td className="p-3"><p>{fechaCorta(r.fecha)}</p><p className="font-medium text-xs text-slate-500">{r.folio}</p></td>
              <td className="p-3"><p className="font-medium">{nombreBolsa(r.categoria)}</p><p className="text-xs text-slate-500">{TIPOS[r.tipo]}</p>{r.anulada&&<span className="text-xs text-red-700">Anulado</span>}</td>
              <td className="p-3 min-w-[190px] whitespace-normal"><p className="font-medium">{r.concepto}</p><p className="text-xs text-slate-500">{[r.beneficiario,r.forma_pago,r.referencia_pago].filter(Boolean).join(' · ')}</p>
                {r.tipo==='recuperacion'&&<p className="text-xs text-indigo-700">Capital: {moneda(r.capital)} · Rendimiento: {moneda(r.rendimiento)}</p>}</td>
              <td className="p-3 tabular-nums text-emerald-700 font-semibold">{Number(r.importe)>0?moneda(r.importe):'—'}</td>
              <td className="p-3 tabular-nums text-red-700 font-semibold">{Number(r.importe)<0?moneda(-Number(r.importe)):'—'}</td>
              <td className="p-3 tabular-nums font-semibold">{moneda(r.saldo)}</td>
              <td className="p-3"><p>{r.responsable}</p><p className="text-xs text-slate-500">{horaLocal(r.registrado_en)}</p></td>
              <td className="p-3 space-x-2">
                {r.comprobante&&<button onClick={()=>verDocumento(r.comprobante)} type="button" className="text-blue-700 hover:underline">Comprobante</button>}
                {r.operacion_id&&r.tipo!=='anulacion'&&!r.anulada&&<button disabled={!saldos||loading} onClick={()=>abrir('anulacion',r)} type="button" className="text-red-700 hover:underline disabled:opacity-40">Anular</button>}
              </td>
            </tr>)}</tbody>
          </table>}
        </div>
      )}
      <footer className="p-4 flex flex-wrap justify-between items-center gap-3 border-t border-slate-100 text-sm text-slate-600">
        <span>{historial?Number(historial.total).toLocaleString('es-MX'):'—'} registros · 20 por página</span>
        <div className="flex items-center gap-2"><button type="button" disabled={pagina<=1||cargaHistorial} onClick={()=>setPagina(p=>p-1)} className={secund}>Anterior</button><span>{pagina} / {pagTotal}</span><button type="button" disabled={pagina>=pagTotal||cargaHistorial} onClick={()=>setPagina(p=>p+1)} className={secund}>Siguiente</button></div>
      </footer>
    </section>
    {verInversiones&&<ModalInversiones alCerrar={()=>setVerInversiones(false)}/>}
    {modal&&saldos&&<ModalOperacion key={modal.tipo+String(modal.operacion?.operacion_id||'')} tipo={modal.tipo} bolsa={filtros.categoria} operacion={modal.operacion}
      saldos={saldos} inversiones={inversiones} alCerrar={()=>setModal(null)} alGuardar={exito}/>}
  </div>;
}
