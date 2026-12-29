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
            {label('Capital recuperado',<input className={campo} inputMode="decimal" value={form.capital} disabled={congelado} onChange={e=>actualizar('capital',e.target.value)}/>)}
            {label('Rendimiento recibido',<input className={campo} inputMode="decimal" value={form.rendimiento} disabled={congelado} onChange={e=>actualizar('rendimiento',e.target.value)}/>)}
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

async function exportar(filtros,tipo) {
  const rows=[];
  let offset=0,total=0;
  do {const r=await consultarHistorial(filtros,offset,500);total=Number(r.total);rows.push(...r.movimientos);offset+=r.movimientos.length;if(!r.movimientos.length)break;}while(offset<total);
  const headers=['Fecha','Folio','Bolsa','Movimiento','Concepto','Beneficiario','Forma de pago','Referencia','Entrada','Salida','Saldo','Responsable','Estado'];
  const datos=rows.map(r=>[fechaCorta(r.fecha),r.folio,nombreBolsa(r.categoria),TIPOS[r.tipo]||r.tipo,r.concepto,r.beneficiario||'',r.forma_pago||'',r.referencia_pago||'',
    Math.max(0,Number(r.importe)),Math.max(0,-Number(r.importe)),Number(r.saldo),r.responsable,r.anulada?'Anulado':r.tipo==='anulacion'?'Reversión':'Registrado']);
  const nombre='Tesoreria_Legacy_'+new Date().toISOString().slice(0,10);
  if(tipo==='excel'){
    const mod=await import('exceljs');
    const ExcelJS=mod.default?.Workbook?mod.default:mod;
    const workbook=new ExcelJS.Workbook();const ws=workbook.addWorksheet('Movimientos');
    ws.addRow(['FONDO LEGACY · TESORERÍA INTERNA']);ws.mergeCells('A1:M1');
    ws.getRow(1).font={bold:true,size:16,color:{argb:'FFFFFFFF'}};ws.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF065F46'}};
    ws.addRow(['Filtro: '+(filtros.categoria?nombreBolsa(filtros.categoria):'Todas las bolsas')+' · '+(filtros.desde||'Inicio')+' a '+(filtros.hasta||'Hoy')]);ws.mergeCells('A2:M2');
    ws.addRow(headers);ws.getRow(3).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(3).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF047857'}};
    datos.forEach(row=>ws.addRow(row));[14,23,23,26,45,26,20,22,18,18,18,24,16].forEach((w,i)=>{ws.getColumn(i+1).width=w;});
    [9,10,11].forEach(c=>{ws.getColumn(c).numFmt='"$"#,##0.00';});
    ws.views=[{state:'frozen',ySplit:3}];ws.autoFilter={from:'A3',to:'M3'};
    const blob=new Blob([await workbook.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const url=URL.createObjectURL(blob);
    try {const a=document.createElement('a');a.href=url;a.download=nombre+'.xlsx';document.body.appendChild(a);a.click();a.remove();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  } else {
    const {jsPDF}=await import('jspdf');
    const autoTable=(await import('jspdf-autotable')).default;
    const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
    doc.setFontSize(16);doc.setTextColor(6,95,70);doc.text('Fondo Legacy | Tesorería Interna',14,15);
    doc.setFontSize(10);doc.setTextColor(71,85,105);doc.text((filtros.categoria?nombreBolsa(filtros.categoria):'Todas las bolsas')+' · '+(filtros.desde||'Inicio')+' a '+(filtros.hasta||'Hoy'),14,22);
    autoTable(doc,{startY:28,head:[['Fecha','Folio','Bolsa / tipo','Concepto','Entrada','Salida','Saldo','Responsable','Estado']],
      body:datos.map(r=>[r[0],r[1],r[2]+' / '+r[3],r[4],moneda(r[8]),moneda(r[9]),moneda(r[10]),r[11],r[12]]),
      styles:{fontSize:8,cellPadding:2,overflow:'linebreak'},headStyles:{fillColor:[6,95,70]},columnStyles:{4:{halign:'right'},5:{halign:'right'},6:{halign:'right'}},margin:{left:10,right:10}});
    doc.save(nombre+'.pdf');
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
