import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {consultarMora,consultarMoras,gestionarMora,formatoMora,sumaMora,tieneMora,borradorMora,calcularDecision,prepararDecision} from '../lib/moras';

const money=formatoMora;
const fecha=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
const fechaHora=v=>v?new Date(v).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}):'—';
const control='w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-violet-500 focus:outline-none disabled:opacity-50';
const btn='px-4 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40';
const secund=btn+' border border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
const prim=btn+' bg-violet-700 text-white hover:bg-violet-800';
const etiquetas={aplicar:'Aplicación de mora',condonar:'Condonación',pendiente:'Decisión pendiente',cobrar:'Cobro',anular_cobro:'Anulación de cobro'};
const diaEstatus={pendiente:'Sin decidir',aplicado:'Aplicado',condonado:'Condonado'};

export function MoraResumen({d,completo=false}){
  return <div className="space-y-3">
    {completo&&<div className="flex flex-wrap gap-3 items-start justify-between">
      <div><h3 className="text-lg font-semibold">{d.socio} · Socio #{d.id_socio}</h3><p className="text-sm text-slate-600">Préstamo #{d.prestamo} · Cuota #{d.cuota} · Vencimiento: {fecha(d.vencimiento)} · {d.estatus_cuota}</p></div>
    </div>}
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3"><p className="text-xs text-slate-600">Capital pendiente de la cuota</p><p className="font-bold tabular-nums">{money(d.capital_pendiente)}</p></div>
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3"><p className="text-xs text-amber-800">Días calculados (máx. 30)</p><p className="font-bold text-amber-900">{d.dias_transcurridos}</p></div>
      <div className="bg-violet-50 border border-violet-200 rounded-xl p-3"><p className="text-xs text-violet-800">Mora calculada total</p><p className="font-bold text-violet-900">{money(d.calculada)}</p></div>
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3"><p className="text-xs text-amber-800">Sin decidir · {d.dias_sin_decidir} días</p><p className="font-bold">{money(d.sin_decidir)}</p></div>
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-3"><p className="text-xs text-blue-800">Autorizada por cobrar</p><p className="font-bold">{money(d.por_cobrar)}</p></div>
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3"><p className="text-xs text-emerald-800">Cobrada neta</p><p className="font-bold">{money(d.cobrada)}</p></div>
    </div>
    <p className="text-xs text-slate-500">0.25% diario únicamente sobre el capital vencido; hasta 30 días por cuota. No se capitaliza la mora.</p>
    {d.dias.length>0&&<details className="border border-slate-200 rounded-xl p-3">
      <summary className="cursor-pointer text-sm font-semibold text-violet-800">Ver cálculo diario ({d.dias.length} días)</summary>
      <div className="overflow-x-auto max-h-56 mt-2"><table className="w-full text-sm text-left"><thead className="bg-slate-50 sticky top-0"><tr><th className="p-2">Fecha</th><th className="p-2">Capital</th><th className="p-2">Mora</th><th className="p-2">Estado</th></tr></thead>
        <tbody>{d.dias.map(x=><tr key={x.dia} className="border-b border-slate-100"><td className="p-2 whitespace-nowrap">{fecha(x.dia)}</td><td className="p-2 whitespace-nowrap">{money(x.capital)}</td><td className="p-2 whitespace-nowrap">{money(x.importe)}</td><td className="p-2">{diaEstatus[x.estado]}</td></tr>)}</tbody>
      </table></div>
    </details>}
  </div>;
}

export function MoraDecisionFields({detalle:d,borrador:b,onChange,disabled=false,enPago=false,capturaTotal=null}){
  const x=calcularDecision(d,b);
  const elegir=accion=>onChange({...b,accion,dias:'1',cobrar:false,forma:'',referencia:accion==='anular_cobro'?b.referencia:null});
  const set=(k,v)=>onChange({...b,[k]:v});
  const opciones=[];
  if(Number(d.dias_sin_decidir)>0)opciones.push(['completa','Aplicar mora completa'],['parcial','Aplicar solo algunos días'],['condonar','Condonar mora no decidida']);
  if(Number(d.por_cobrar)>0)opciones.push(['cobrar','Registrar cobro de la mora ya autorizada']);
  if(tieneMora(d))opciones.push(['pendiente','Dejar mora pendiente de decisión o cobro']);
  const recibe=b.accion==='cobrar'||(x.aplicar&&b.cobrar);
  return <div className="space-y-3">
    {b.accion==='anular_cobro'?<div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-rose-800 text-sm">
      Anular cobro de {money(x.reversa?.cobrado)}. El monto volverá a quedar pendiente de cobro. No se modifica la mensualidad.
      <button type="button" disabled={disabled} onClick={()=>elegir('')} className="block mt-2 font-semibold underline">Cancelar anulación</button>
    </div>:<>
      <div className="grid grid-cols-1 gap-2">
        {opciones.map(([k,t])=><label key={k} className={'flex items-center gap-2 border rounded-xl p-3 text-sm cursor-pointer '+(b.accion===k?'bg-violet-50 border-violet-400':'border-slate-200')}>
          <input type="radio" name={enPago?'decision-mora-pago':'decision-mora'} checked={b.accion===k} disabled={disabled} onChange={()=>elegir(k)}/>{t}
        </label>)}
      </div>
      {b.accion==='parcial'&&<label className="block text-sm font-medium">Días a aplicar (de 1 a {d.dias_sin_decidir})
        <input type="number" inputMode="numeric" min="1" max={d.dias_sin_decidir} step="1" className={control+' mt-1'} disabled={disabled} value={b.dias} onChange={e=>set('dias',e.target.value)}/>
        <span className="text-xs text-slate-500">Se aplican los días pendientes más antiguos. Los demás días calculados hasta hoy se condonan; los días futuros se calculan normalmente.</span>
      </label>}
      {x.aplicar&&<label className="flex gap-2 items-start bg-emerald-50 p-3 rounded-lg text-sm text-emerald-900">
        <input className="mt-0.5" type="checkbox" disabled={disabled||!x.accionValida||x.cobro===0&&x.aplicado+Number(d.por_cobrar)<=0} checked={b.cobrar} onChange={e=>set('cobrar',e.target.checked)}/>
        <span>Confirmo que recibí el dinero de la mora ahora. Si no se marca, solo se autoriza el cargo y queda pendiente de cobro.</span>
      </label>}
      {(x.aplicar||b.accion==='condonar'||b.accion==='cobrar')&&<div className="bg-slate-50 border rounded-xl p-3 space-y-1.5 text-sm">
        {x.aplicar&&<div className="flex justify-between"><span>Mora que se autorizará</span><b>{money(x.aplicado)}</b></div>}
        {(x.aplicar||b.accion==='condonar')&&<div className="flex justify-between"><span>Importe que se condonará</span><b>{money(x.condonado)}</b></div>}
        {recibe&&<div className="flex justify-between text-emerald-800"><span>Mora efectivamente recibida</span><b>{money(x.cobro)}</b></div>}
        {enPago&&recibe&&capturaTotal!==null&&<div className="flex justify-between border-t pt-2 font-bold text-emerald-900"><span>Mensualidad + mora recibida</span><span>{money(capturaTotal+x.cobro)}</span></div>}
      </div>}
      {recibe&&(enPago?<p className="text-xs text-emerald-700">Se registra con la misma forma de pago de la mensualidad, como entrada independiente de Tesorería.</p>:<label className="block text-sm font-medium">Forma de pago de la mora
        <select className={control+' mt-1'} value={b.forma} disabled={disabled} onChange={e=>set('forma',e.target.value)}><option value="">Selecciona forma de pago</option><option>Efectivo</option><option>Transferencia</option></select>
        <span className="text-xs text-slate-500">Confirma únicamente si ya recibiste el importe mostrado.</span>
      </label>)}
    </>}
    {b.accion&&<div className="space-y-3">
      <label className="block text-sm font-medium">Motivo de la decisión *
        <textarea rows={2} maxLength={1000} className={control+' mt-1'} disabled={disabled} value={b.motivo} onChange={e=>set('motivo',e.target.value)} placeholder="Ej. Acuerdo con el socio..."/>
      </label>
      <label className="block text-sm font-medium">PIN administrativo (6 dígitos) *
        <input className={control+' mt-1'} type="password" inputMode="numeric" autoComplete="off" maxLength={6} disabled={disabled} value={b.pin} onChange={e=>set('pin',e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="••••••"/>
      </label>
      <p className="text-xs text-slate-500">Se registra la identidad administrativa, importe, días, motivo y fecha. El PIN no se guarda en la bitácora.</p>
    </div>}
  </div>;
}

// Utilizado en el modal compartido de pagos y préstamos. Consulta la cifra del servidor
// aunque el estado local de la cuota siga diciendo "pendiente".
export function useMoraPago(id){
  const [detalle,setDetalle]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [borrador,setBorrador]=useState(borradorMora);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const ctrl=new AbortController();
    setDetalle(null);setLoading(true);setError('');setBorrador(borradorMora());
    if(!id){setError('No se encontró la cuota para verificar la mora.');setLoading(false);return ()=>ctrl.abort();}
    consultarMora(id,ctrl.signal).then(d=>{if(!ctrl.signal.aborted)setDetalle(d);})
      .catch(e=>{if(!ctrl.signal.aborted)setError(e.message);}).finally(()=>{if(!ctrl.signal.aborted)setLoading(false);});
    return ()=>ctrl.abort();
  },[id,revision]);
  let valido=!!detalle&&String(detalle.id_pago)===String(id)&&!loading&&!error;
  if(valido&&tieneMora(detalle)){try{prepararDecision(detalle,borrador,'validar',true);}catch(_){valido=false;}}
  const solicitud=useRef(null);
  const actualizar=b=>{solicitud.current=null;setBorrador(b);};
  const preparar=()=>{
    if(!valido)throw new Error('Verifica y autoriza la mora antes de confirmar el pago.');
    if(!tieneMora(detalle))return null;
    if(!solicitud.current)solicitud.current=crypto.randomUUID();
    const p=prepararDecision(detalle,borrador,solicitud.current,true);
    // Sólo enviar los campos que acepta la RPC transaccional del pago.
    const {forma,referencia,...payload}=p;return payload;
  };
  return {detalle,loading,error,borrador,actualizar,valido,preparar,reintentar:()=>{solicitud.current=null;setRevision(r=>r+1);}};
}

function DetalleGestion({id,cerrar,alCambiar}){
  const [detalle,setDetalle]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[aviso,setAviso]=useState('');
  const [borrador,setBorrador]=useState(borradorMora),[guardando,setGuardando]=useState(false),[intento,setIntento]=useState(0);
  const ref=useRef(null),lock=useRef(false);
  useEffect(()=>{
    const ctrl=new AbortController();setLoading(true);setError('');setDetalle(null);setBorrador(borradorMora());ref.current=null;
    consultarMora(id,ctrl.signal).then(d=>{if(!ctrl.signal.aborted)setDetalle(d);}).catch(e=>{if(!ctrl.signal.aborted)setError(e.message);})
      .finally(()=>{if(!ctrl.signal.aborted)setLoading(false);});
    return ()=>ctrl.abort();
  },[id,intento]);
  const actualizar=b=>{ref.current=null;setBorrador(b);setAviso('');};
  let valido=false;
  if(detalle&&borrador.accion){try{prepararDecision(detalle,borrador,'validar');valido=true;}catch(_){}}
  const guardar=async()=>{
    if(lock.current||!valido)return;lock.current=true;setGuardando(true);setError('');setAviso('');
    try{
      if(!ref.current)ref.current=crypto.randomUUID();
      const decision=prepararDecision(detalle,borrador,ref.current);
      const r=await gestionarMora(detalle,decision);setDetalle(r);setBorrador(borradorMora());ref.current=null;
      setAviso('Decisión registrada correctamente.');alCambiar();
    }catch(e){setError((e.message||'No se pudo confirmar la decisión.')+' Si cambió la información, consulta nuevamente.');}
    finally{lock.current=false;setGuardando(false);}
  };
  return <div className="fixed inset-0 bg-black/50 z-[80] flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Detalle y gestión de mora">
    <div className="w-full max-w-3xl bg-white rounded-2xl shadow-xl max-h-[94vh] overflow-y-auto">
      <div className="p-4 border-b flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Gestionar mora</h2><button type="button" disabled={guardando} className={secund} onClick={cerrar}>Volver al listado</button></div>
      <div className="p-4 space-y-4">
        {loading&&<p>Consultando mora...</p>}
        {error&&<div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 p-3 text-sm">{error}<button type="button" disabled={guardando} onClick={()=>setIntento(n=>n+1)} className="ml-2 underline font-semibold">Actualizar</button></div>}
        {aviso&&<div className="bg-emerald-50 p-3 rounded-xl text-emerald-800 text-sm">{aviso}</div>}
        {detalle&&<>
          <MoraResumen d={detalle} completo/>
          {(tieneMora(detalle)||borrador.accion==='anular_cobro')&&<div className="border border-slate-200 rounded-xl p-4 space-y-3"><h3 className="font-semibold">Decisión administrativa</h3>
            <MoraDecisionFields detalle={detalle} borrador={borrador} onChange={actualizar} disabled={guardando}/>
            <div className="flex justify-end"><button type="button" disabled={!valido||guardando} onClick={guardar} className={prim}>{guardando?'Registrando...':'Autorizar con PIN'}</button></div>
          </div>}
          <h3 className="font-semibold pt-2">Historial de decisiones y cobros</h3>
          {!detalle.historial.length&&<p className="text-sm text-slate-500">Sin decisiones registradas.</p>}
          <div className="space-y-2">{[...detalle.historial].reverse().map(h=>{
            const anulada=detalle.historial.some(a=>a.referencia===h.id);
            return <div key={h.id} className="border border-slate-200 rounded-xl p-3 space-y-1.5">
              <div className="flex items-start justify-between gap-3"><div><div className="font-semibold text-sm">{etiquetas[h.accion]||h.accion}{anulada?' · Cobro anulado':''}</div><p className="text-sm text-slate-600">{h.motivo}</p></div>
                {Number(h.cobrado)>0&&!anulada&&<button type="button" disabled={guardando} className="text-xs font-semibold text-rose-700 underline" onClick={()=>actualizar({...borradorMora(),accion:'anular_cobro',referencia:h.id})}>Anular cobro</button>}
              </div>
              <div className="flex flex-wrap gap-3 text-xs">{Number(h.dias_aplicados)>0&&<span>Aplicada: {money(h.aplicado)} · {h.dias_aplicados} días</span>}{Number(h.dias_condonados)>0&&<span>Condonada: {money(h.condonado)} · {h.dias_condonados} días</span>}{Number(h.cobrado)!==0&&<b className={Number(h.cobrado)<0?'text-rose-700':'text-emerald-700'}>Cobro: {money(h.cobrado)} {h.forma_pago||''}</b>}</div>
              <p className="text-xs text-slate-500">{h.responsable} · #{h.actor_usuario} · {fechaHora(h.fecha)}</p><p className="text-xs text-slate-400 break-all">Folio: {h.folio || 'MORA-'+h.id}</p>
            </div>;
          })}</div>
        </>}
      </div>
    </div>
  </div>;
}

export default function TarjetaMoras({actualizacion}){
  const [datos,setDatos]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
  const [abierto,setAbierto]=useState(false),[detalle,setDetalle]=useState(null),[busqueda,setBusqueda]=useState(''),[filtro,setFiltro]=useState('pendientes'),[pagina,setPagina]=useState(1);
  const ctrl=useRef(null);
  const cargar=useCallback(async()=>{
    ctrl.current?.abort();const c=new AbortController();ctrl.current=c;setLoading(true);setError('');
    try{const d=await consultarMoras(c.signal);if(!c.signal.aborted)setDatos(d);}
    catch(e){if(!c.signal.aborted){setDatos(null);setError(e.message);}}
    finally{if(!c.signal.aborted)setLoading(false);}
  },[]);
  useEffect(()=>{cargar();window.addEventListener('legacy:pago-registrado',cargar);window.addEventListener('legacy:moras-actualizada',cargar);
    return ()=>{ctrl.current?.abort();window.removeEventListener('legacy:pago-registrado',cargar);window.removeEventListener('legacy:moras-actualizada',cargar);};
  },[cargar,actualizacion]);
  const filtrados=useMemo(()=>{
    const s=busqueda.trim().toLowerCase();
    return (datos||[]).filter(d=>(filtro==='todos'||(filtro==='pendientes'&&tieneMora(d))||(filtro==='cobradas'&&Number(d.cobrada)>0))
      &&(!s||[d.socio,d.id_socio,d.prestamo,d.cuota].some(v=>String(v).toLowerCase().includes(s))));
  },[datos,busqueda,filtro]);
  const pmax=Math.max(1,Math.ceil(filtrados.length/20)),p=Math.min(pagina,pmax);
  const mostrar=k=>loading?'…':datos===null?'—':money(sumaMora(datos,k));
  const resumen=<div className="grid grid-cols-2 sm:grid-cols-5 gap-2">{[['Calculadas en total','calculada'],['Sin decidir','sin_decidir'],['Aplicadas por cobrar','por_cobrar'],['Cobradas netas','cobrada'],['Condonadas','condonada']].map(([t,k])=><div key={k} className="bg-slate-50 border rounded-xl p-3"><p className="text-xs text-slate-600">{t}</p><p className="font-semibold tabular-nums">{mostrar(k)}</p></div>)}</div>;
  return <>
    <div className="bg-white rounded-2xl border border-slate-200 p-6">
      <div className="flex items-center space-x-3 mb-2"><div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center shrink-0"><span className="text-purple-600">⏰</span></div>
        <div><h3 className="font-semibold text-slate-900">Acumulado de moras cobradas</h3><p className="text-2xl font-bold text-purple-600">{mostrar('cobrada')}</p></div>
      </div>
      <div className="text-xs text-slate-600 space-y-1 mt-2"><div className="flex justify-between gap-2"><span>Sin decidir</span><b>{mostrar('sin_decidir')}</b></div><div className="flex justify-between gap-2"><span>Por cobrar</span><b>{mostrar('por_cobrar')}</b></div></div>
      {error&&<p className="text-xs text-rose-700 mt-2">No se pudieron consultar las moras.</p>}
      <div className="flex justify-end mt-3"><button type="button" onClick={()=>{setAbierto(true);cargar();}} className="text-sm font-medium text-violet-700 hover:underline">Gestionar moras →</button></div>
    </div>
    {abierto&&<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Listado de moras">
      <div className="w-full max-w-6xl bg-white rounded-2xl max-h-[94vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between gap-2 p-4 border-b"><div><h2 className="text-xl font-bold">Moras por cuota vencida</h2><p className="text-sm text-slate-500">Consulta, autoriza, condona o registra cobros por separado.</p></div><button type="button" className={secund} onClick={()=>setAbierto(false)}>Cerrar</button></div>
        <div className="p-4 space-y-4">
          {resumen}
          <div className="flex flex-col sm:flex-row gap-2"><input className={control+' flex-1'} type="search" placeholder="Buscar socio, préstamo o cuota" value={busqueda} onChange={e=>{setBusqueda(e.target.value);setPagina(1);}}/><select className={control+' sm:w-52'} value={filtro} onChange={e=>{setFiltro(e.target.value);setPagina(1);}}><option value="pendientes">Pendientes de decisión o cobro</option><option value="todos">Todas las moras</option><option value="cobradas">Moras cobradas</option></select><button type="button" onClick={cargar} disabled={loading} className={secund}>Actualizar</button></div>
          {error&&<div role="alert" className="p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
          {loading?<p className="text-center text-slate-500 py-6">Consultando moras...</p>:!error&&filtrados.length===0?<p className="text-center text-slate-500 py-6">No hay moras para los filtros seleccionados.</p>:!error&&<div className="overflow-x-auto"><table className="w-full text-sm text-left">
            <thead className="bg-slate-50"><tr>{['Socio / préstamo','Cuota / vencimiento','Días','Sin decidir','Por cobrar','Cobrada','Acciones'].map(t=><th key={t} className="p-3">{t}</th>)}</tr></thead><tbody>{filtrados.slice((p-1)*20,p*20).map(d=><tr key={d.id_pago} className="border-b border-slate-100">
              <td className="p-3"><b>{d.socio}</b><p className="text-xs text-slate-500">Socio #{d.id_socio} · Préstamo #{d.prestamo}</p></td><td className="p-3 whitespace-nowrap">#{d.cuota} · {fecha(d.vencimiento)}<p className="text-xs text-slate-500">{d.estatus_cuota}</p></td>
              <td className="p-3">{d.dias_transcurridos}/30</td><td className="p-3 text-amber-800 font-semibold">{money(d.sin_decidir)}</td><td className="p-3 text-blue-800 font-semibold">{money(d.por_cobrar)}</td><td className="p-3 text-emerald-800 font-semibold">{money(d.cobrada)}</td>
              <td className="p-3"><button type="button" onClick={()=>setDetalle(d.id_pago)} className="text-violet-700 font-semibold hover:underline whitespace-nowrap">{tieneMora(d)?'Gestionar':'Ver detalle'}</button></td>
            </tr>)}</tbody>
          </table><div className="flex justify-between items-center mt-3 text-sm text-slate-500"><span>{filtrados.length} cuotas · Página {p} de {pmax}</span><div className="flex gap-2"><button type="button" disabled={p<=1} onClick={()=>setPagina(p-1)} className={secund}>Anterior</button><button type="button" disabled={p>=pmax} onClick={()=>setPagina(p+1)} className={secund}>Siguiente</button></div></div></div>}
        </div>
      </div>
    </div>}
    {detalle!==null&&<DetalleGestion id={detalle} cerrar={()=>setDetalle(null)} alCambiar={cargar}/>}
  </>;
}
