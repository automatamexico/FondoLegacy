import jsPDF from 'jspdf';
import { supabase } from '../supabaseClient';

// El formato replica las columnas de la plantilla de control en Reportes.
// Ningún dato financiero se estima aquí: se utiliza la corrida del servidor.
const meses = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const mesesLargos = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const dinero = new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',minimumFractionDigits:2,maximumFractionDigits:2});
const importe = new Intl.NumberFormat('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const money = n => dinero.format(Number(n));
const fecha = (valor,larga=false) => {
  const m=String(valor ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || !meses[Number(m[2])-1] || Number(m[3])<1 || Number(m[3])>31) throw new Error('La corrida contiene una fecha inválida.');
  return larga ? m[3]+'/'+mesesLargos[Number(m[2])-1]+'/'+m[1] : Number(m[3])+'-'+meses[Number(m[2])-1]+'-'+m[1].slice(2);
};
const centavos = v => {
  if (v == null || !/^\d+(?:\.\d{1,2})?$/.test(String(v))) throw new Error('El servidor devolvió un importe inválido.');
  const [entera,dec='']=String(v).split('.');
  const n=Number(entera)*100+Number(dec.padEnd(2,'0'));
  if(!Number.isSafeInteger(n)) throw new Error('Importe fuera del rango exacto.');
  return n;
};

// La suma de capital y el saldo final también se revisan antes de imprimir.
export function validarCorridaPrevia(plan) {
  if(!plan || !Array.isArray(plan.cuotas) || !plan.nombre_socio
    || !Number.isInteger(Number(plan.numero_plazos)) || Number(plan.numero_plazos)<1
    || plan.cuotas.length!==Number(plan.numero_plazos)) throw new Error('La corrida no está completa.');
  let saldo=centavos(plan.monto_solicitado), capital=0, intereses=0, total=0;
  fecha(plan.fecha_solicitud); fecha(plan.fecha_vencimiento);
  let anterior=String(plan.fecha_solicitud);
  for(let i=0;i<plan.cuotas.length;i++){
    const x=plan.cuotas[i]; fecha(x.fecha_programada);
    const c=centavos(x.capital),it=centavos(x.interes),p=centavos(x.cuota);
    if(Number(x.numero_pago)!==i+1 || String(x.fecha_programada)<=anterior ||
      c<=0 || p!==c+it || centavos(x.saldo_inicial)!==saldo || c>saldo || centavos(x.saldo_final)!==saldo-c) throw new Error('La cuota '+(i+1)+' no cuadra al centavo.');
    anterior=String(x.fecha_programada); saldo-=c;capital+=c;intereses+=it;total+=p;
  }
  if(saldo!==0 || capital!==centavos(plan.total_capital) || intereses!==centavos(plan.total_interes) ||
    total!==centavos(plan.total_por_pagar) || anterior!==String(plan.fecha_vencimiento)) throw new Error('La corrida no está conciliada. No se emitirá el PDF.');
  return plan;
}

export function crearPdfCorridaPrestamo(datos) {
  const plan=validarCorridaPrevia(datos);
  const doc=new jsPDF({unit:'pt',format:'letter',orientation:'landscape'});
  const W=doc.internal.pageSize.getWidth(), H=doc.internal.pageSize.getHeight();
  const L=26, ancho=W-2*L;
  const columnas=[45,82,94,100,82,80,168,89].map(v=>v*ancho/740);
  const periodos={mensual:'Mensuales',quincenal:'Quincenales',semanal:'Semanales'};
  const colHeaders=[['# PAGO'],['FECHA','ABONO'],['ABONO A','CAPITAL'],['IMPORTE CUOTA','/ PAGADO'],['FECHA DE','PAGO'],['SALDO'],['FIRMA DE RECIBIDO'],['ORIGEN / FOLIO']];
  const verdeClaro='#E2EFDA', gris='#F2F2F2', durazno='#FCE4D6', negro='#111111';
  const filaH=22; 
  doc.setProperties({title:'Control de préstamo - Propuesta - '+plan.nombre_socio,author:'Fondo Legacy',subject:'Corrida antes de autorización'});
  doc.setLineWidth(.65);
  const caja=(x,y,w,h,relleno='#FFFFFF')=>{
    doc.setFillColor(relleno);doc.setDrawColor(negro);doc.rect(x,y,w,h,'FD');
  };
  const texto=(contenido,x,y,w,h,{size=11,bold=true,align='center',color=negro}={})=>{
    doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(color);
    const lineas=Array.isArray(contenido)?contenido:[String(contenido??'')];
    const limite=Math.max(1,w-12);
    let fs=size;
    while(fs>7 && lineas.some(v=>doc.getTextWidth(v)>limite)){fs-=.5;doc.setFontSize(fs);}
    const tx=align==='left'?x+6:align==='right'?x+w-6:x+w/2;
    const lh=fs*1.12, inicio=y+h/2-(lineas.length-1)*lh/2+fs*.32;
    lineas.forEach((v,i)=>doc.text(v,tx,inicio+i*lh,{align}));
  };
  let y=0;
  const cabecera=()=>{
    y=24;
    const aviso='CORRIDA PREVIA A AUTORIZACIÓN · PRÉSTAMO SIN REGISTRAR';
    texto(aviso,L,y,ancho,18,{size:10,color:'#116344'});y+=20;
    caja(L,y,ancho,24);texto('FONDO DE INVERSIÓN, AHORRO Y PRÉSTAMO LEGACY',L,y,ancho,24,{size:16});y+=24;
    caja(L,y,ancho,22);texto('CONTROL DE PRESTAMOS E INTERESES',L,y,ancho,22,{size:14});y+=22;
    const izquierda=ancho*.58;
    caja(L,y,izquierda,23,gris);texto('Fecha Préstamo '+fecha(plan.fecha_solicitud,true),L,y,izquierda,23,{size:12});
    caja(L+izquierda,y,ancho-izquierda,23,gris);texto('Monto Solicitado: '+money(plan.monto_solicitado),L+izquierda,y,ancho-izquierda,23,{size:12});y+=23;
    doc.setFont('helvetica','bold');doc.setFontSize(12);
    const nombre=doc.splitTextToSize('NOMBRE: '+plan.nombre_socio+'     No. Socio '+plan.id_socio,ancho-18);
    const altoNombre=Math.max(25,nombre.length*15+10);
    caja(L,y,ancho,altoNombre,verdeClaro);texto(nombre,L,y,ancho,altoNombre,{size:12});y+=altoNombre;
    caja(L,y,izquierda,22,verdeClaro);texto('Fecha de vencimiento pagaré',L,y,izquierda,22);
    caja(L+izquierda,y,ancho-izquierda,22,durazno);texto(fecha(plan.fecha_vencimiento),L+izquierda,y,ancho-izquierda,22);y+=22;
    // Resumen adicional; las columnas del control no se alteran.
    texto('Plazos: '+plan.numero_plazos+' '+(periodos[plan.tipo_plazo]||plan.tipo_plazo)+'  |  Tasa: '+Number(plan.tasa_periodo).toFixed(2)+'% por periodo  |  Interés total: '+money(plan.total_interes)+'  |  Total a pagar: '+money(plan.total_por_pagar),
      L,y,ancho,24,{size:10,bold:true});y+=24;
    let x=L;
    colHeaders.forEach((t,i)=>{caja(x,y,columnas[i],32);texto(t,x,y,columnas[i],32,{size:10});x+=columnas[i];});
    y+=32;
  };
  const pie=()=>{
    doc.setLineWidth(.5);doc.setDrawColor('#999999');doc.line(L,H-34,W-L,H-34);
    texto('Propuesta informativa; no acredita desembolso ni pago. Importes en MXN.',L,H-31,ancho,22,{size:9,bold:false,align:'left',color:'#333333'});
  };
  cabecera();
  for(const x of plan.cuotas){
    if(y+filaH>H-40){pie();doc.addPage();cabecera();}
    const valores=[String(x.numero_pago),fecha(x.fecha_programada),money(x.capital),money(x.cuota),'',importe.format(Number(x.saldo_final)),'','Pendiente'];
    let pos=L;
    valores.forEach((v,i)=>{
      caja(pos,y,columnas[i],filaH);
      texto(v,pos,y,columnas[i],filaH,{size:11,bold:i!==7,align:[2,3,5].includes(i)?'right':i===7?'left':'center'});
      pos+=columnas[i];
    });
    y+=filaH;
  }
  pie();
  const paginas=doc.getNumberOfPages();
  for(let p=1;p<=paginas;p++){doc.setPage(p);texto('Página '+p+' de '+paginas,W-126,H-31,100,22,{size:9,bold:false,align:'right',color:'#333333'});}
  return doc;
}

function nombreArchivo(plan) {
  const nombre=String(plan.nombre_socio).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'_').replace(/^_+|_+$/g,'');
  return 'propuesta_control_prestamo_'+nombre+'_'+String(plan.fecha_solicitud).split('-').reverse().join('')+'.pdf';
}

export async function abrirVistaCorridaPrestamo(terminos) {
  // Reserva la pestaña dentro del clic para evitar el bloqueador de popups.
  const ventana=window.open('','_blank');
  let url=null;
  try {
    if(ventana){ventana.opener=null;ventana.document.title='Preparando corrida de préstamo…';ventana.document.body.textContent='Generando la corrida financiera exacta…';}
    const {data,error}=await supabase.rpc('legacy_vista_corrida_alta',terminos);
    if(error) throw new Error(error.message||'No se pudo consultar el motor financiero.');
    // No admitir una respuesta que corresponda a otro conjunto de términos.
    if(Number(data?.id_socio)!==Number(terminos.p_id_socio) ||
      centavos(data.monto_solicitado)!==centavos(terminos.p_capital) ||
      centavos(data.tasa_periodo)!==centavos(terminos.p_tasa_periodo) ||
      Number(data.numero_plazos)!==Number(terminos.p_plazos) ||
      data.tipo_plazo!==terminos.p_tipo_plazo || data.fecha_solicitud!==terminos.p_fecha) throw new Error('La corrida no coincide con la información capturada.');
    const doc=crearPdfCorridaPrestamo(data), archivo=nombreArchivo(data);
    if(!ventana){doc.save(archivo);return data;}
    if(ventana.closed) return data;
    // Viewer PDF nativo del navegador: permite imprimir y descargar.
    url=URL.createObjectURL(doc.output('blob'));ventana.location.replace(url);
    const revisar=window.setInterval(()=>{if(ventana.closed){window.clearInterval(revisar);URL.revokeObjectURL(url);}},4000);
    return data;
  } catch(e){
    if(url) URL.revokeObjectURL(url);
    if(ventana&&!ventana.closed) ventana.close();
    throw e;
  }
}
