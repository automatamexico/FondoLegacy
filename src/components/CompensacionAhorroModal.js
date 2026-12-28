import React, {useState,useEffect,useRef,useLayoutEffect} from 'react';
import {supabase} from '../supabaseClient';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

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


const money=v=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(v||0));
const date=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
// Generar una propuesta local a partir de la vista previa del servidor.
// No registra movimientos, ni incluye PIN o referencias de autorización.
function crearPdfCompensacion(plan,socio){
 const esCapital=plan.modalidad==='capital';
 const filas=esCapital?plan.corrida:plan.pagos;
 if(!Array.isArray(filas))throw new Error('La vista previa no contiene el detalle de cuotas.');
 const doc=new jsPDF({unit:'pt',format:'letter'});
 const w=doc.internal.pageSize.getWidth(),h=doc.internal.pageSize.getHeight();
 const margen=36,ancho=w-2*margen,verde='#087F5B',oscuro='#0F172A';
 const baseTabla={
  margin:{top:102,bottom:54,left:margen,right:margen},
  theme:'striped',showHead:'everyPage',rowPageBreak:'avoid',
  styles:{font:'helvetica',fontSize:9,cellPadding:6,textColor:oscuro,overflow:'linebreak'},
  headStyles:{fillColor:verde,textColor:'#FFFFFF',fontStyle:'bold'},
  alternateRowStyles:{fillColor:'#F1F5F9'}
 };
 const titulo=esCapital?'Nueva corrida del préstamo':'Cuotas a pagar con ahorro';
 const nombre=[socio?.nombre,socio?.apellido_paterno,socio?.apellido_materno].filter(Boolean).join(' ')||'Nombre no disponible';
 const fechaPlan=date(plan.fecha);
 doc.setProperties({title:'Propuesta de compensación - Préstamo #'+plan.id_prestamo,author:'Fondo Legacy',subject:'Simulación previa a la autorización'});
 doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(oscuro);
 const nombreLineas=doc.splitTextToSize('Socio #'+plan.id_socio+' - '+nombre,ancho);
 doc.text(nombreLineas,margen,103);
 let y=103+nombreLineas.length*14;
 doc.setFont('helvetica','normal');doc.setFontSize(10);
 doc.text('Modalidad: '+(esCapital?'Abono directo a capital':'Pago de cuotas con ahorro'),margen,y);y+=15;
 doc.text('Importes expresados en pesos mexicanos (MXN).',margen,y);y+=11;
 doc.autoTable({...baseTabla,startY:y,
  head:[['Concepto','Antes','Después']],
  body:[
   ['Ahorro disponible del socio',money(plan.ahorro_antes),money(plan.ahorro_despues)],
   ['Capital pendiente de este préstamo',money(plan.capital_antes),money(plan.capital_despues)],
   ['Total por pagar (con intereses)',money(plan.deuda_antes),money(plan.deuda_despues)]
  ],
  columnStyles:{0:{cellWidth:ancho-230},1:{cellWidth:115,halign:'right'},2:{cellWidth:115,halign:'right',fontStyle:'bold'}}
 });
 doc.autoTable({...baseTabla,startY:doc.lastAutoTable.finalY+12,
  head:[['Ahorro a utilizar','Capital que se paga','Interés que se paga']],
  body:[[money(plan.monto),money(plan.capital),money(plan.interes)]],
  columnStyles:{0:{halign:'right'},1:{halign:'right'},2:{halign:'right'}},
  styles:{...baseTabla.styles,fontStyle:'bold',fontSize:11}
 });
 y=doc.lastAutoTable.finalY+21;
 // Reservar espacio suficiente para el título y las primeras filas.
 if(y>h-145){doc.addPage();y=112;}
 doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(oscuro);
 doc.text(titulo+' #'+plan.id_prestamo,margen,y);
 doc.autoTable({...baseTabla,startY:y+8,
  head:[esCapital?['Cuota','Fecha','Cuota anterior','Capital de cuota','Interés de cuota','Cuota nueva']:['Cuota','Fecha','Pendiente antes','Capital aplicado','Interés aplicado','Pendiente después']],
  body:filas.map(x=>[
   '#'+x.numero_pago+(x.devengado?' (exigible)':''),date(x.fecha),
   money(x.antes),money(x.capital),money(x.interes),money(x.despues)
  ]),
  styles:{...baseTabla.styles,fontSize:8.5,cellPadding:5},
  columnStyles:{0:{cellWidth:62},1:{cellWidth:73},2:{halign:'right'},3:{halign:'right'},4:{halign:'right'},5:{halign:'right',fontStyle:'bold'}}
 });
 // Encabezado y pie en todas las páginas, incluidas las de continuación.
 const paginas=doc.getNumberOfPages();
 for(let i=1;i<=paginas;i++){
  doc.setPage(i);
  doc.setFillColor(verde);doc.rect(0,0,w,65,'F');
  doc.setFont('helvetica','bold');doc.setFontSize(17);doc.setTextColor('#FFFFFF');
  doc.text('Fondo Legacy',margen,27);
  doc.setFontSize(12);doc.text('Propuesta de compensación de ahorro',margen,47);
  doc.setFontSize(9);doc.setTextColor(oscuro);
  doc.text('SIN APLICAR - NO ES COMPROBANTE DE PAGO',margen,82);
  doc.setFont('helvetica','normal');doc.setTextColor('#475569');
  doc.text('Préstamo #'+plan.id_prestamo+' | '+fechaPlan,w-margen,82,{align:'right'});
  doc.setDrawColor('#CBD5E1');doc.line(margen,h-47,w-margen,h-47);
  doc.setFontSize(8);doc.setTextColor('#475569');
  doc.text('Propuesta sujeta a validación y autorización. No hay entrega ni entrada de efectivo.',margen,h-34);
  doc.text('Página '+i+' de '+paginas,w-margen,h-20,{align:'right'});
 }
 return doc;
}

function abrirPdfCompensacion(plan,socio){
 // Ninguna llamada al servidor. Si el navegador bloquea la pestaña, descargar.
 const doc=crearPdfCompensacion(plan,socio);
 const archivo='propuesta_compensacion_prestamo_'+plan.id_prestamo+'.pdf';
 const ventana=window.open('','_blank');
 if(!ventana){doc.save(archivo);return;}
 let url;
 try{
  ventana.opener=null;
  url=URL.createObjectURL(doc.output('blob'));
  ventana.location.replace(url);
  const vigilar=window.setInterval(()=>{
   if(ventana.closed){window.clearInterval(vigilar);URL.revokeObjectURL(url);}
  },5000);
 }catch(e){
  if(url)URL.revokeObjectURL(url);
  ventana.close();
  doc.save(archivo);
 }
}

const cats=[['sobres','Sobres'],['gastos_generales','Gastos generales'],['inversiones','Inversiones'],['sueldos','Sueldos']];
const empty=()=>Object.fromEntries(cats.map(([k])=>[k,'0']));
const campo='w-full border border-slate-300 rounded-xl px-3 py-2 bg-white';
const btn='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-40';
export const etiquetaPago=p=>p.clase_pago==='abono_capital'?'Abono a capital':p.clase_pago==='abono_parcial'?'Abono parcial':p.clase_pago==='reversion'?'Reversión':p.numero_pago===0?'Abono adicional':String(p.numero_pago??'—');
async function rpc(name,args,signal){
 let r=supabase.rpc(name,args);if(signal)r=r.abortSignal(signal);
 const {data,error}=await r;if(error)throw new Error(error.message||'No se pudo consultar la compensación.');return data;
}
export default function CompensacionAhorroModal({socio,prestamoInicial,montoInicial,alCerrar,alAplicar}){
 const idSocio=socio?.id_socio;
 const [info,setInfo]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [loan,setLoan]=useState(String(prestamoInicial||'')),[modo,setModo]=useState('cuotas'),[monto,setMonto]=useState(montoInicial?Number(montoInicial).toFixed(2):'');
 const [porcentajes,setPorcentajes]=useState(empty),[plan,setPlan]=useState(null),[pin,setPin]=useState('');
 const [motivo,setMotivo]=useState(''),[autorizacion,setAutorizacion]=useState(''),[consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false),[incierto,setIncierto]=useState(false),[resultado,setResultado]=useState(null);
 const req=useRef(null),solicitud=useRef(null),ocupar=useRef(false);
 useEffect(()=>{const ctrl=new AbortController();setLoading(true);rpc('legacy_comp_prestamos',{p_socio:idSocio},ctrl.signal).then(r=>{
  if(ctrl.signal.aborted)return;setInfo(r);setLoan(old=>r.prestamos.some(p=>String(p.id_prestamo)===old)?old:String(r.prestamos[0]?.id_prestamo??''));
 }).catch(e=>{if(!ctrl.signal.aborted)setError(e.message);}).finally(()=>{if(!ctrl.signal.aborted)setLoading(false);});return()=>ctrl.abort();},[idSocio]);
 const p=info?.prestamos.find(p=>String(p.id_prestamo)===loan);
 const max=Math.max(0,Math.min(Number(info?.cifras?.ahorro||0),modo==='cuotas'?Number(p?.deuda||0):p?.cuotas_futuras?Number(p.saldo_capital)-Number(p.capital_exigible):0));
 const limpiar=()=>{setPlan(null);setError('');setPin('');solicitud.current=null;req.current=null;};
 const cambiar=(setter,v)=>{setter(v);limpiar();};
 const puntos=()=>{
  const r=Object.fromEntries(cats.map(([k])=>{
   const raw=modo==='capital'?'0':String(porcentajes[k]||'0');
   if(!/^\d{1,3}(\.\d{1,2})?$/.test(raw)||Number(raw)>100)throw new Error('Revisa los porcentajes (0 a 100).');
   return [k,Math.round(Number(raw)*100)];
  }));if(Object.values(r).reduce((a,b)=>a+b,0)>10000)throw new Error('Los porcentajes no pueden sumar más de 100%.');return r;
 };
 const previsualizar=async()=>{
  if(ocupar.current)return;ocupar.current=true;setBusy(true);setError('');setPlan(null);
  try{
   if(!p||!/^\d{1,8}(\.\d{1,2})?$/.test(String(monto))||Number(monto)<=0||Number(monto)>max)throw new Error('Captura un importe mayor a cero y dentro del máximo disponible.');
   const pb=puntos(),importe=Number(monto).toFixed(2);
   const r=await rpc('legacy_comp_previsualizar',{p_socio:idSocio,p_prestamo:Number(loan),p_modo:modo,p_monto:importe,p_puntos:pb});
   if(!r?.firma)throw new Error('No se pudo generar la vista previa.');
   setPlan(r);solicitud.current=crypto.randomUUID();
  }catch(e){setError(e.message);}finally{ocupar.current=false;setBusy(false);}
 };
 const registrar=async()=>{
  if(ocupar.current||!plan)return;
  ocupar.current=true;setBusy(true);setError('');
  try{
   if(!/^\d{6}$/.test(pin))throw new Error('Captura el PIN administrativo.');
   if(!req.current){
    if(!consent||motivo.trim().length<3||autorizacion.trim().length<3)throw new Error('Captura el motivo y la referencia de autorización del socio.');
    req.current={id:solicitud.current,id_socio:idSocio,id_prestamo:Number(loan),modo,monto:Number(plan.monto).toFixed(2),puntos:plan.puntos,firma:plan.firma,motivo:motivo.trim(),autorizacion:autorizacion.trim()};
   }
   const {data,error}=await supabase.auth.getSession();
   if(error||!data?.session?.access_token)throw new Error('Inicia sesión nuevamente.');
   let r;
   try{r=await fetch('/.netlify/functions/legacy-compensaciones',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({...req.current,pin})});}
   catch(e){setIncierto(true);throw new Error('No se recibió respuesta. Reintenta esta misma solicitud para evitar duplicados.');}
   const j=await r.json().catch(()=>null);
   if(!r.ok||!j?.folio){
    if(r.status>=500||r.ok)setIncierto(true);
    else if(!incierto)req.current=null;
    throw new Error(j?.message||'No se recibió confirmación. Revisa el historial.');
   }
   setResultado(j);setIncierto(false);setPin('');window.dispatchEvent(new Event('legacy:pago-registrado'));
  }catch(e){setError(e.message);}finally{ocupar.current=false;setBusy(false);}
 };
 const congelado=busy||incierto||!!resultado;
 const salir=()=>{if(resultado){alAplicar?.();alCerrar();}else if(!busy){if(incierto&&!window.confirm('La operación no fue confirmada. Consulta el historial antes de iniciar otra. ¿Cerrar?'))return;alCerrar();}};
 return <div className="fixed inset-0 z-[110] bg-black/50 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Aplicar ahorro a deuda">
  <section className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[95vh] overflow-y-auto p-4 md:p-6 space-y-4">
   <div className="flex justify-between items-start gap-2">
    <div><h2 className="text-xl font-bold">Aplicar ahorro a deuda</h2><p className="text-sm text-slate-600">{[socio?.nombre,socio?.apellido_paterno,socio?.apellido_materno].filter(Boolean).join(' ')} · Socio #{idSocio}</p></div>
    <button type="button" disabled={busy} onClick={salir} className="px-3 py-2 bg-slate-100 rounded-lg">Cerrar</button>
   </div>
   {loading&&<p>Consultando saldo y préstamos…</p>}
   {!loading&&info&&!info.prestamos.length&&<p className="bg-amber-50 p-3 rounded-xl">El socio no tiene préstamos activos.</p>}
   {info&&p&&!resultado&&<>
    <div className="grid grid-cols-2 gap-2">
     {[['Ahorro disponible del socio',info.cifras.ahorro],['Máximo aplicable a este préstamo',max]].map(([k,v])=><div key={k} className="bg-slate-50 border rounded-xl p-3"><p className="text-xs text-slate-600">{k}</p><p className="text-lg font-bold tabular-nums">{money(v)}</p></div>)}
    </div>
    <label className="block text-sm font-medium">Selecciona el préstamo a pagar<select className={campo+' mt-1'} value={loan} disabled={congelado} onChange={e=>cambiar(setLoan,e.target.value)}>
     {info.prestamos.map(z=><option key={z.id_prestamo} value={z.id_prestamo}>Préstamo #{z.id_prestamo} · Original {money(z.monto_solicitado)} · Resta por pagar {money(z.deuda)}</option>)}
    </select></label>
    <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
     <h3 className="font-semibold text-slate-900 mb-2">Préstamo #{p.id_prestamo} seleccionado</h3>
     <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {[['Monto original del préstamo',p.monto_solicitado],['Capital pendiente (sin intereses)',p.saldo_capital],['Total por pagar (con intereses)',p.deuda]].map(([k,v])=><div key={k} className="min-w-0"><p className="text-xs text-slate-600">{k}</p><p className="font-bold tabular-nums text-slate-900">{money(v)}</p></div>)}
     </div>
     <p className="text-xs text-slate-600 mt-2">La compensación solo se aplica a este préstamo. Los demás préstamos del socio no se modifican.</p>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
     {[['cuotas','Pago de cuotas con ahorro','De la más antigua a la más reciente, interés de cada cuota primero.'],['capital','Abono directo a capital','Conserva fechas y plazo; reduce las cuotas futuras. No paga vencidos.']].map(([v,t,d])=><button key={v} type="button" disabled={congelado} onClick={()=>cambiar(setModo,v)} className={'text-left rounded-xl border p-3 '+(modo===v?'border-emerald-600 bg-emerald-50':'border-slate-200')}><p className="font-semibold">{t}</p><p className="text-xs text-slate-600 mt-1">{d}</p></button>)}
    </div>
    {modo==='capital'&&<p className="text-sm bg-blue-50 text-blue-800 p-3 rounded-xl">Solo se abona al capital del préstamo #{p.id_prestamo}. Se conservan las cuotas vencidas o exigibles hoy (capital reservado: {money(p.capital_exigible)}).</p>}
    <div className="flex items-end gap-2"><div className="flex-1"><label className="block text-sm mb-1 font-medium">Monto a aplicar</label><CampoMontoRetiro name="comp-monto" valor={monto} onChange={v=>cambiar(setMonto,v)} disabled={congelado}/></div>
    <button type="button" disabled={congelado||max<=0} onClick={()=>cambiar(setMonto,max.toFixed(2))} className="px-3 py-3 border rounded-xl text-sm">Aplicar máximo</button></div>
    {modo==='cuotas'&&<div><h3 className="font-semibold text-sm mb-2">Distribuir solo el interés cobrado</h3><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
     {cats.map(([k,label])=><label className="text-xs" key={k}>{label} (%)<input type="number" min="0" max="100" step="0.01" value={porcentajes[k]} disabled={congelado} className={campo+' mt-1'} onChange={e=>cambiar(setPorcentajes,{...porcentajes,[k]:e.target.value})}/></label>)}
     </div><p className="text-xs text-slate-500 mt-2">El remanente se registra como intereses netos. Ningún porcentaje se aplica al capital.</p></div>}
    <button type="button" className={btn} disabled={congelado||max<=0} onClick={previsualizar}>{busy&&!plan?'Calculando…':'Previsualizar compensación'}</button>
   </>}
   {plan&&!resultado&&<>
    <div className="border border-emerald-200 bg-emerald-50 rounded-xl p-3 space-y-3">
     <h3 className="font-bold">Resultado antes de autorizar · Préstamo #{plan.id_prestamo}</h3>
     <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
       <thead><tr className="text-xs text-slate-600"><th className="pb-2 font-medium" scope="col">Concepto</th><th className="pb-2 pl-2 text-right font-medium" scope="col">Antes</th><th className="pb-2 pl-2 text-right font-medium" scope="col">Después</th></tr></thead>
       <tbody>
        {[['Ahorro disponible del socio',plan.ahorro_antes,plan.ahorro_despues],['Capital pendiente de este préstamo',plan.capital_antes,plan.capital_despues],['Total por pagar de este préstamo (con intereses)',plan.deuda_antes,plan.deuda_despues]].map(([k,v,w])=><tr key={k} className="border-t border-emerald-200"><th scope="row" className="py-2 pr-2 font-normal">{k}</th><td className="py-2 pl-2 text-right whitespace-nowrap tabular-nums">{money(v)}</td><td className="py-2 pl-2 text-right whitespace-nowrap font-bold tabular-nums text-emerald-900">{money(w)}</td></tr>)}
       </tbody>
      </table>
     </div>
     <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-emerald-200">
      {[['Ahorro a utilizar',plan.monto],['Capital que se paga',plan.capital],['Interés que se paga',plan.interes]].map(([k,v])=><div key={k}><p className="text-xs text-slate-700">{k}</p><p className="font-bold tabular-nums">{money(v)}</p></div>)}
     </div>
     {modo==='capital'&&<p className="text-xs text-emerald-900">Importes de las cuotas futuras recalculados sobre el saldo insoluto. El abono no paga intereses ni modifica las fechas programadas.</p>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
     <h3 className="text-sm font-semibold">{modo==='capital'?'Nueva corrida del préstamo':'Cuotas a pagar con ahorro'} #{plan.id_prestamo}</h3>
     <button type="button" disabled={congelado} onClick={()=>{try{abrirPdfCompensacion(plan,socio);}catch(e){setError(e.message||'No se pudo generar el PDF.');}}} className="px-3 py-2 rounded-lg border border-emerald-200 text-emerald-700 bg-white hover:bg-emerald-50 text-sm font-semibold disabled:opacity-40">Previsualizar en PDF</button>
    </div>
    <div className="overflow-x-auto max-h-56 overflow-y-auto border rounded-xl">
    <table className="w-full text-sm text-left"><thead className="bg-slate-100 sticky top-0"><tr>{(modo==='capital'?['Cuota','Fecha','Cuota anterior','Capital de cuota','Interés de cuota','Cuota nueva']:['Cuota','Fecha','Pendiente antes','Capital aplicado','Interés aplicado','Pendiente después']).map(h=><th className="p-2 whitespace-nowrap" key={h}>{h}</th>)}</tr></thead><tbody>
    {(modo==='cuotas'?plan.pagos:plan.corrida).map(x=><tr key={x.id_pago} className="border-t"><td className="p-2">#{x.numero_pago}{x.devengado?' · exigible':''}</td><td className="p-2 whitespace-nowrap">{date(x.fecha)}</td>{['antes','capital','interes','despues'].map(k=><td key={k} className="p-2 tabular-nums">{money(x[k])}</td>)}</tr>)}
    </tbody></table></div>
    {modo==='cuotas'&&<p className="text-sm text-slate-700">Interés distribuido: {cats.map(([k,t])=>t+' '+money(plan.pagos.reduce((s,x)=>s+Number(x.reparto[k]||0),0))).join(' · ')} · Neto {money(plan.pagos.reduce((s,x)=>s+Number(x.reparto.intereses_neto||0),0))}</p>}
    <p className="text-sm font-medium text-emerald-800">Operación interna: no hay entrega ni entrada de efectivo.</p>
    <label className="text-sm block font-medium">Motivo obligatorio<input maxLength={500} className={campo} value={motivo} disabled={congelado} onChange={e=>setMotivo(e.target.value)}/></label>
    <label className="text-sm block font-medium">Referencia de autorización del socio (folio/documento)<input maxLength={250} className={campo} value={autorizacion} disabled={congelado} onChange={e=>setAutorizacion(e.target.value)}/></label>
    <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={consent} disabled={congelado} onChange={e=>setConsent(e.target.checked)}/> Confirmo que el socio autorizó usar estos ahorros para su deuda.</label>
    <label className="text-sm block font-medium">PIN administrativo<input type="password" inputMode="numeric" maxLength={6} autoComplete="off" className={campo+' max-w-xs mt-1'} value={pin} disabled={busy} onChange={e=>setPin(e.target.value.replace(/\D/g,''))}/></label>
    <button type="button" className={btn+' w-full'} disabled={busy||!consent||pin.length!==6} onClick={registrar}>{busy?'Registrando…':incierto?'Reintentar misma solicitud':'Autorizar y aplicar compensación'}</button>
   </>}
   {error&&<div role="alert" className="bg-red-50 text-red-700 rounded-xl p-3 text-sm">{error}</div>}
   {resultado&&<div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl"><h3 className="font-bold text-emerald-800">Compensación registrada · COMP-{String(resultado.folio).padStart(6,'0')}</h3><p className="mt-2">Ahorro aplicado: {money(resultado.detalle.monto)}. Capital: {money(resultado.detalle.capital)}. Interés: {money(resultado.detalle.interes)}.</p><button type="button" onClick={salir} className={btn+' mt-3'}>Aceptar</button></div>}
  </section>
 </div>;
}

export function CompensacionesHistorial({socioId=null,alCerrar}){
 const [page,setPage]=useState(0),[res,setRes]=useState(null),[err,setErr]=useState(''),[loading,setLoading]=useState(true),[detail,setDetail]=useState(null);
 useEffect(()=>{const c=new AbortController();setLoading(true);setErr('');rpc('legacy_comp_historial',{p_socio:socioId,p_offset:page*20,p_limite:20},c.signal)
 .then(r=>{if(!c.signal.aborted)setRes(r);}).catch(e=>{if(!c.signal.aborted)setErr(e.message);}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[page,socioId]);
 const ver=async r=>{try{setErr('');const d=await rpc('legacy_comp_detalle',{p_id:r.id});setDetail({r,d});}catch(e){setErr(e.message);}};
 return <div className="fixed inset-0 z-[110] bg-black/50 flex justify-center items-center p-3" role="dialog" aria-modal="true" aria-label="Historial de compensaciones">
 <section className="bg-white rounded-2xl w-full max-w-6xl max-h-[94vh] overflow-y-auto p-4 md:p-6 space-y-4">
  <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-bold">Compensaciones de ahorro</h2><button type="button" onClick={alCerrar} className="px-3 py-2 bg-slate-100 rounded-lg">Cerrar</button></div>
  {err&&<p className="text-red-700 bg-red-50 p-3 rounded-xl">{err}</p>}
  {loading?<p>Cargando…</p>:!res?.filas?.length?<p>No hay compensaciones registradas.</p>:<>
   <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-100"><tr>{['Fecha / folio','Socio / préstamo','Modalidad','Monto','Responsable','Detalle'].map(x=><th key={x} className="p-3 whitespace-nowrap">{x}</th>)}</tr></thead><tbody>
   {res.filas.map(r=><tr key={r.id} className="border-b"><td className="p-3 whitespace-nowrap">{date(r.fecha)}<p className="text-xs text-slate-500">COMP-{String(r.folio).padStart(6,'0')}</p></td><td className="p-3">{r.socio_nombre}<p className="text-xs">Socio #{r.id_socio} · Préstamo #{r.id_prestamo}</p></td><td className="p-3">{r.modalidad==='capital'?'Abono a capital':'Pago de cuotas'}</td><td className="p-3 font-semibold">{money(r.monto)}</td><td className="p-3">{r.actor_nombre} · Admin #{r.actor_usuario}</td><td className="p-3"><button type="button" onClick={()=>ver(r)} className="text-indigo-700 underline">Ver detalle</button></td></tr>)}
   </tbody></table></div>
   <div className="flex justify-between items-center text-sm"><span>{res.total} registros · Página {page+1} de {Math.max(1,Math.ceil(res.total/20))}</span><div className="flex gap-2"><button type="button" disabled={page===0} onClick={()=>setPage(p=>p-1)} className="border px-3 py-2 rounded-lg disabled:opacity-40">Anterior</button><button type="button" disabled={(page+1)*20>=res.total} onClick={()=>setPage(p=>p+1)} className="border px-3 py-2 rounded-lg disabled:opacity-40">Siguiente</button></div></div>
  </>}
  {detail&&<div className="rounded-xl border bg-slate-50 p-4 space-y-3"><div className="flex justify-between"><h3 className="font-bold">Detalle COMP-{String(detail.r.folio).padStart(6,'0')}</h3><button type="button" className="underline" onClick={()=>setDetail(null)}>Ocultar</button></div>
   <p className="text-sm">Motivo: {detail.r.motivo} · Autorización del socio: {detail.r.autorizacion_socio}</p>
   <div className="grid grid-cols-1 md:grid-cols-3 gap-2">{[['Ahorro',detail.r.ahorro_antes,detail.r.ahorro_despues],['Capital',detail.r.capital_antes,detail.r.capital_despues],['Cuotas pendientes',detail.r.deuda_antes,detail.r.deuda_despues]].map(([k,a,b])=><div className="bg-white p-3 rounded-lg border" key={k}><p className="font-semibold">{k}</p><p>{money(a)} → {money(b)}</p></div>)}</div>
   <p className="text-sm">Capital aplicado: {money(detail.r.capital)} · Interés: {money(detail.r.interes)} · Sin movimiento de efectivo.</p>
   <div className="overflow-x-auto max-h-64"><table className="w-full text-sm"><thead><tr>{['Cuota','Fecha','Antes','Después','Capital','Interés'].map(x=><th key={x} className="p-2 text-left">{x}</th>)}</tr></thead><tbody>{(detail.r.modalidad==='capital'?detail.d.corrida:detail.d.pagos).map(x=><tr key={x.id_pago} className="border-t"><td className="p-2">#{x.numero_pago}{x.devengado?' · exigible':''}</td><td>{date(x.fecha)}</td>{['antes','despues','capital','interes'].map(k=><td key={k} className="p-2">{money(x[k])}</td>)}</tr>)}</tbody></table></div>
  </div>}
 </section></div>;
}
