import { numeroPrestamoVisible } from '../utils/numeroPrestamoVisible';
import { cargarFoliosPagos, leerPagosCompletos, esCompensacionPago, origenConFolio, origenPago, resumenCompensaciones, sinMovimientoComp, fechaMovimientoPago, conciliarPrestamo, pagoRealizado, cuotaPendiente, sumaMoneda } from '../utils/foliosPagos';
import { authenticatedFetch as fetch } from '../supabaseClient';
// src/components/ReportesModule.js
import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import ExcelJS from 'exceljs/dist/exceljs.min.js';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

const etiquetaControl = p => p.clase_pago==='abono_capital'?'CAP':p.clase_pago==='abono_parcial'?'PARC':p.numero_pago ?? '';
const ordenarControl = filas => filas.some(p=>p.compensacion_id) ? [...filas].sort((a,b)=>{
  const da=fechaMovimientoPago(a), db=fechaMovimientoPago(b);
  if(da&&db) return String(da).localeCompare(String(db))||Number(a.id_pago||0)-Number(b.id_pago||0);
  if(da||db) return da?-1:1;
  return Number(a.numero_pago||0)-Number(b.numero_pago||0);
}) : [...filas].sort((a,b)=>Number(a.numero_pago||0)-Number(b.numero_pago||0));

// Logo cuadrado solicitado (se mantiene)
const LOGO_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co/storage/v1/object/public/Logos/logo_fondo_blanco.png';

const monthNames = [
  'Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'
];
const fmtMoney = (n) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(n || 0));
const fmtFechaLarga = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d)) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = monthNames[d.getMonth()] || '';
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

// === NUEVO: fecha corta "01-ene-25" ===
const MES_ABR = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const fmtFechaCorta = (val) => {
  if (!val) return '';
  const d = new Date(String(val).length===10?val+'T00:00:00':val);
  if (isNaN(d)) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = MES_ABR[d.getMonth()];
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}-${mmm}-${yy}`;
};

// intenta leer un campo de fecha válido del préstamo
const getFechaPrestamo = (p) =>
  p?.fecha_prestamo || p?.fecha_otorgamiento || p?.fecha_desembolso || p?.fecha_inicio || p?.fecha || null;

// intenta leer el monto principal del préstamo
const getMontoPrestamo = (p) =>
  Number(p?.monto_prestamo ?? p?.monto ?? p?.principal ?? p?.cantidad ?? p?.monto_solicitado ?? 0);

// Helpers para PDF
const ymd = (d) => {
  const Y = d.getFullYear();
  const M = String(d.getMonth()+1).padStart(2,'0');
  const D = String(d.getDate()).padStart(2,'0');
  return `${Y}-${M}-${D}`;
};
const fetchJSON = async (path, options = {}) => {
  const r = await fetch(`${SUPABASE_URL}${path}`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      ...options.headers
    },
    ...options
  });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  const ct = r.headers.get('content-type') || '';
  return ct.includes('application/json') ? r.json() : r.blob();
};
const blobToBase64 = (blob) =>
  new Promise((res) => {
    const reader = new FileReader();
    reader.onloadend = () => res(reader.result);
    reader.readAsDataURL(blob);
  });

export default function ReportesModule() {
  // ========= NUEVO: Selector de tipo de reporte =========
  const [activeReport, setActiveReport] = useState('control-prestamos'); // 'control-prestamos' | 'corrida-pdf'

  // ========= (EXISTENTE) Control de préstamos (Excel/Tabla) =========
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [selectedSocio, setSelectedSocio] = useState(null);
  const [rows, setRows] = useState([]);
  const [prestamosControl, setPrestamosControl] = useState([]);
  const [prestamoExcelSel, setPrestamoExcelSel] = useState(null);
  
  const [exportandoExcel, setExportandoExcel] = useState(false);
  const [errorExcel, setErrorExcel] = useState('');
  const [loadingRows, setLoadingRows] = useState(false);
  const [errorRows, setErrorRows] = useState('');

  const headers = useMemo(
    () => [
      { key: 'no', label: 'No' },
      { key: 'fechaPrestamo', label: 'Fecha préstamo' },
      { key: 'prestamo', label: 'Préstamo' },
      { key: 'fechaAbono', label: 'Fecha de abono' },
      { key: 'abonoCapital', label: 'Abono a capital préstamo' },
      { key: 'saldo', label: 'Saldo' },
      { key: 'totalPagado', label: 'Total pagado' },
      { key: 'origen', label: 'Origen / folio' }
    ],
    []
  );

  const handleSearch = async (term) => {
    setSearchTerm(term);
    setSelectedSocio(null);
    setRows([]);
    setPrestamosControl([]);
    setPrestamoExcelSel(null);
    
    setErrorExcel('');
    setErrorRows('');
    if (!term || term.trim().length < 1) {
      setSuggestions([]);
      return;
    }
    setIsSearching(true);
    try {
      const resp = await fetch(
        `${SUPABASE_URL}/rest/v1/socios?select=id_socio,nombre,apellido_paterno,apellido_materno`,
        {
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`
          }
        }
      );
      if (!resp.ok) throw new Error('No se pudo buscar socios');
      const data = await resp.json();

      const t = term.toLowerCase();
      const filtered = data
        .filter((s) => {
          const full = `${s.nombre || ''} ${s.apellido_paterno || ''} ${s.apellido_materno || ''}`.trim().toLowerCase();
          return String(s.id_socio).includes(t) || full.includes(t);
        })
        .slice(0, 15);

      setSuggestions(filtered);
    } catch (e) {
      setSuggestions([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handlePickSocio = async (s) => {
    setSelectedSocio(s);
    setSuggestions([]);
    setSearchTerm(`ID: ${s.id_socio} — ${s.nombre} ${s.apellido_paterno ?? ''} ${s.apellido_materno ?? ''}`.trim());
    await cargarControlPrestamos(s.id_socio, s);
  };

  const cargarControlPrestamos = async (idSocio) => {
    setLoadingRows(true);
    setErrorRows('');
    setRows([]);
    setPrestamosControl([]);
    setPrestamoExcelSel(null);
    
    setErrorExcel('');
    try {
      const rPrest = await fetch(
        `${SUPABASE_URL}/rest/v1/prestamos?select=*&id_socio=eq.${idSocio}`,
        {
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`
          }
        }
      );
      if (!rPrest.ok) throw new Error('No se pudieron cargar los préstamos del socio');
      const prestamos = await rPrest.json();

      if (!prestamos || prestamos.length === 0) {
        setRows([]);
        setPrestamosControl([]);
        setErrorRows('Este socio no tiene préstamos registrados.');
        setLoadingRows(false);
        return;
      }

      const prestIds = prestamos.map((p) => p.id_prestamo).filter(Boolean);
      if (prestIds.length === 0) {
        setRows([]);
        setErrorRows('No se encontraron IDs de préstamo válidos.');
        setLoadingRows(false);
        return;
      }

      const pagos = [];
      for(let i=0;i<prestIds.length;i+=50){
        pagos.push(...await leerPagosCompletos(fetch,
          `${SUPABASE_URL}/rest/v1/pagos_prestamos?select=id_prestamo,id_pago,numero_pago,clase_pago,compensacion_id,interes_programado,fecha_programada,fecha_pago,fecha_hora_pago,forma_pago,monto_pago,monto_pagado,capital_pagado,interes_pagado,estatus&id_prestamo=in.(${prestIds.slice(i,i+50).join(',')})`,
          {apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}));
      }
      const pagosConFolios=await cargarFoliosPagos(pagos);

      setPrestamosControl(prestamos);
      setPrestamoExcelSel(prestamos[0] || null);
      

      const pagosByPrestamo = new Map();
      pagosConFolios.forEach((p) => {
        if (!pagosByPrestamo.has(p.id_prestamo)) pagosByPrestamo.set(p.id_prestamo, []);
        pagosByPrestamo.get(p.id_prestamo).push(p);
      });

      const outRows = [];
      for (const prest of prestamos) {
        const prestamoId = prest.id_prestamo;
        const montoPrestamo = getMontoPrestamo(prest);
        const fechaPrestamo = getFechaPrestamo(prest);

        let saldo = Math.round(montoPrestamo*100);
        let totalPagadoAcum = 0;

        const pagosDeEste = ordenarControl(pagosByPrestamo.get(prestamoId) || []);
        if (pagosDeEste.length === 0) {
          outRows.push({
            no: '-',
            fechaPrestamo: fmtFechaLarga(fechaPrestamo),
            prestamo: fmtMoney(montoPrestamo),
            fechaAbono: '',
            abonoCapital: fmtMoney(0),
            saldo: fmtMoney(montoPrestamo),
            totalPagado: fmtMoney(0)
          });
          continue;
        }

        if(!prest.eliminado&&['activo','liquidado'].includes(String(prest.estatus).toLowerCase())&&conciliarPrestamo(prest,pagosDeEste.filter(pagoRealizado),pagosDeEste.filter(cuotaPendiente)).estado!=='ok') throw new Error('Préstamo #'+numeroPrestamoVisible(prest)+' pendiente de conciliación.');
        pagosDeEste.forEach((pg) => {
          const abonoCap = Number(pg.capital_pagado || 0);
          const montoPagado = Number(pg.monto_pagado || 0);

          totalPagadoAcum += Math.round(montoPagado*100);
          saldo -= Math.round(abonoCap*100);

          outRows.push({
            no: etiquetaControl(pg),
            fechaPrestamo: fmtFechaLarga(fechaPrestamo),
            prestamo: fmtMoney(montoPrestamo),
            fechaAbono: fmtFechaLarga(pg.fecha_pago),
            abonoCapital: fmtMoney(abonoCap),
            saldo: fmtMoney(saldo/100),
            totalPagado: fmtMoney(totalPagadoAcum/100),
            origen: origenConFolio(pg), compensacion: esCompensacionPago(pg)
          });
        });
      }

      setRows(outRows);
    } catch (err) {
      setRows([]);
      setErrorRows('Ocurrió un error al generar el control de préstamos.');
    } finally {
      setLoadingRows(false);
    }
  };

  const generarExcelControlPrestamo = async () => {
    if (!selectedSocio || !prestamoExcelSel || String(prestamoExcelSel.id_socio)!==String(selectedSocio.id_socio)) {
      setErrorExcel('Selecciona al socio y el préstamo que deseas exportar.');
      return;
    }

    setExportandoExcel(true);
    setErrorExcel('');
    try {
      const response = await fetch(`${process.env.PUBLIC_URL || ''}/plantilla_control_prestamos.xlsx`);
      if (!response.ok) throw new Error('No se encontró la plantilla de control de préstamos.');

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await response.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new Error('La plantilla no contiene una hoja de cálculo.');

      // ExcelJS puede cargar celdas distintas con la MISMA referencia de style.
      // Separar los estilos ANTES de escribir formatos, fuentes o rellenos.
      const clonarEstilo = estilo => JSON.parse(JSON.stringify(estilo || {}));
      const sinRelleno = () => ({type:'pattern',pattern:'none'});
      const rellenoComp = () => ({type:'pattern',pattern:'solid',fgColor:{argb:'FFFDE8E7'}});
      const aplicarRelleno = (cell,comp) => {
        cell.style = {...clonarEstilo(cell.style),fill:comp?rellenoComp():sinRelleno()};
      };
      for(let r=1;r<=sheet.rowCount;r++){
        const row=sheet.getRow(r);
        row.style=clonarEstilo(row.style);
        for(let col=1;col<=Math.max(8,sheet.columnCount);col++){
          const cell=sheet.getCell(r,col);
          cell.style=clonarEstilo(cell.style);
        }
      }


      const prestamo = prestamoExcelSel;
      const pagosPrestamo = ordenarControl(await cargarFoliosPagos(await leerPagosCompletos(fetch,
        `${SUPABASE_URL}/rest/v1/pagos_prestamos?id_prestamo=eq.${prestamo.id_prestamo}&select=id_prestamo,id_pago,numero_pago,clase_pago,compensacion_id,interes_programado,fecha_programada,fecha_pago,fecha_hora_pago,forma_pago,monto_pago,monto_pagado,capital_pagado,interes_pagado,estatus`,
        {apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`})));

      const nombreCompleto = `${selectedSocio.nombre || ''} ${selectedSocio.apellido_paterno || ''} ${selectedSocio.apellido_materno || ''}`.trim();
      const montoSolicitado = Number(prestamo.monto_solicitado ?? prestamo.monto_prestamo ?? 0);
      const fechaPrestamo = prestamo.fecha_solicitud || prestamo.fecha_desembolso || prestamo.created_at || null;

      const fechaExcel = (value) => {
        if (!value) return null;
        if (value instanceof Date && !Number.isNaN(value.getTime())) {
          return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
        }
        const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime())
          ? null
          : new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
      };
      const fechaLargaExcel = (value) => {
        const date = fechaExcel(value);
        if (!date) return '';
        const dia = String(date.getUTCDate()).padStart(2, '0');
        const mes = monthNames[date.getUTCMonth()]?.toLowerCase() || '';
        return `${dia}/${mes}/${date.getUTCFullYear()}`;
      };
      const pagoLiquidado = (pago) =>
        String(pago.estatus || '').toLowerCase() === 'pagado' || Number(pago.monto_pagado || 0) > 0;

      // Un control de préstamo no puede ocultar un descuadre ni estimar intereses.
      const conciliacion=conciliarPrestamo(prestamo,pagosPrestamo.filter(pagoRealizado),pagosPrestamo.filter(cuotaPendiente));
      if(conciliacion.estado!=='ok') throw new Error('El préstamo no está conciliado al centavo. No se puede emitir el control de préstamo.');
      let saldoCentavos=Math.round(montoSolicitado*100);

      // La plantilla ya contiene 26 renglones; se agregan los necesarios conservando el estilo.
      const filasDisponibles = 26;
      const filasExtra = Math.max(0, pagosPrestamo.length - filasDisponibles);
      if (filasExtra) {
        sheet.spliceRows(33, 0, ...Array.from({ length: filasExtra }, () => []));
        for (let i = 0; i < filasExtra; i += 1) {
          const rowNumber = 33 + i;
          for (let col = 1; col <= 8; col += 1) {
            const source = sheet.getCell(32, col);
            const target = sheet.getCell(rowNumber, col);
            target.style = clonarEstilo(source.style);
          }
          sheet.getRow(rowNumber).height = sheet.getRow(32).height;
          sheet.mergeCells(`G${rowNumber}:H${rowNumber}`);
        }
      }

      sheet.getCell('A3').value = `Fecha Préstamo ${fechaLargaExcel(fechaPrestamo)}`;
      sheet.getCell('G3').value = `Monto Solicitado: ${fmtMoney(montoSolicitado)}`;
      sheet.getCell('A4').value = `NOMBRE: ${nombreCompleto}      No. Socio ${selectedSocio.id_socio}      Préstamo #${numeroPrestamoVisible(prestamo)}`;
      sheet.getCell('A4').alignment={...sheet.getCell('A4').alignment,shrinkToFit:true};
      sheet.getColumn(9).width=34;
      sheet.getCell('I6').value='ORIGEN / FOLIO';
      sheet.getCell('I6').style=clonarEstilo(sheet.getCell('G6').style);
      sheet.getCell('I6').alignment={horizontal:'center',vertical:'middle',wrapText:true};
      sheet.getCell('D6').value='IMPORTE CUOTA / PAGADO';
      sheet.getCell('D6').alignment={...sheet.getCell('D6').alignment,wrapText:true};
      sheet.getRow(6).height=Math.max(sheet.getRow(6).height||0,32);
      sheet.getCell('G5').value = fechaExcel(prestamo.fecha_vencimiento || pagosPrestamo.filter(p=>p.clase_pago==='cuota').map(p=>p.fecha_programada).filter(Boolean).sort().pop());

      pagosPrestamo.forEach((pago, index) => {
        const rowNumber = 7 + index;
        const pagado = pagoLiquidado(pago);
        const montoProgramado = Number(pago.monto_pago || 0);
        const abonoCentavos=pagado?Math.round(Number(pago.capital_pagado)*100):
          Math.round(montoProgramado*100)-Math.round(Number(pago.interes_programado)*100);
        if(abonoCentavos<0||abonoCentavos>saldoCentavos) throw new Error('Descuadre de capital en cuota '+pago.numero_pago);
        const abonoCapital=abonoCentavos/100;
        const montoEnHoja=pagado?Number(pago.monto_pagado):montoProgramado;
        saldoCentavos-=abonoCentavos;
        const saldo=saldoCentavos/100;
        sheet.getCell(`A${rowNumber}`).value = etiquetaControl(pago) || index + 1;

        sheet.getCell(`B${rowNumber}`).value = fechaExcel(pago.fecha_programada);
        sheet.getCell(`C${rowNumber}`).value = abonoCapital;
        sheet.getCell(`D${rowNumber}`).value = montoEnHoja;
        sheet.getCell(`E${rowNumber}`).value = pagado ? fechaExcel(pago.fecha_pago || (sinMovimientoComp(pago)?fechaMovimientoPago(pago):null)) : null;
        sheet.getCell(`F${rowNumber}`).value = saldo;
        sheet.getCell(`G${rowNumber}`).value = null;
        for (let col = 1; col <= 6; col += 1) {
          const cell = sheet.getCell(rowNumber, col);
          cell.font = { ...cell.font, name: 'Calibri', size: 14, bold: true };
        }
        sheet.getCell(`A${rowNumber}`).numFmt = '0';
        sheet.getCell(`B${rowNumber}`).numFmt = 'd-mmm-yy';
        sheet.getCell(`C${rowNumber}`).numFmt = '"$"#,##0.00;-"$"#,##0.00;"$"0.00';
        sheet.getCell(`D${rowNumber}`).numFmt = sheet.getCell(`C${rowNumber}`).numFmt;
        sheet.getCell(`E${rowNumber}`).numFmt = 'd-mmm-yy';
        sheet.getCell(`F${rowNumber}`).numFmt = '#,##0.00';
        const origen=sheet.getCell(`I${rowNumber}`);
        origen.style=clonarEstilo(sheet.getCell(`G${rowNumber}`).style);
        origen.value=origenConFolio(pago);
        origen.font={name:'Calibri',size:11,bold:esCompensacionPago(pago),color:{argb:esCompensacionPago(pago)?'FF991B1B':'FF17212D'}};
        origen.alignment={horizontal:'left',vertical:'middle',wrapText:true};
        const esComp=esCompensacionPago(pago);
        if(esComp) sheet.getRow(rowNumber).height=Math.max(sheet.getRow(rowNumber).height||0,34);
        // El relleno se aplica SOLO a esta fila, incluidos bordes de la firma fusionada.
        // También reasignarlo en filas ordinarias para quitar cualquier relleno heredado.
        for(let col=1;col<=9;col++) aplicarRelleno(sheet.getCell(rowNumber,col),esComp);
        // El identificador de cuota es un entero, no moneda.
        sheet.getCell(`A${rowNumber}`).numFmt='0';
      });

      if(saldoCentavos!==0) throw new Error('El control de préstamo no cierra en $0.00. No se emitirá el archivo.');
      let lastRow = Math.max(32, 6 + pagosPrestamo.length);
      // Extender bordes de la nueva columna en las filas reservadas de la plantilla.
      for(let r=7+pagosPrestamo.length;r<=lastRow;r++){
        sheet.getCell(r,9).style=clonarEstilo(sheet.getCell(r,7).style);
        for(let col=1;col<=9;col++) aplicarRelleno(sheet.getCell(r,col),false);
      }
      const compensaciones=resumenCompensaciones(pagosPrestamo);
      if(compensaciones.length){
        let n=6+pagosPrestamo.length+2;
        // Usar los renglones reservados vacíos: el resumen queda junto a los pagos.
        // Liberar únicamente las celdas de firma de esos renglones, sin tocar firmas de pagos.
        for(let r=n;r<=n+1+compensaciones.length;r++){
          if(r<=lastRow) sheet.unMergeCells(`G${r}:H${r}`);
        }
        sheet.mergeCells(n,1,n,9);
        const titulo=sheet.getCell(n,1);
        titulo.value='RESUMEN DE COMPENSACIONES · Incluidas en los pagos de arriba (no sumar nuevamente)';
        titulo.font={name:'Calibri',size:12,bold:true,color:{argb:'FF17212D'}};
        aplicarRelleno(titulo,false);
        titulo.alignment={vertical:'middle',wrapText:true};sheet.getRow(n).height=26;
        n++;
        sheet.mergeCells(n,1,n,3); sheet.mergeCells(n,7,n,9);
        sheet.getCell(n,1).value='Folio';sheet.getCell(n,4).value='Monto aplicado';sheet.getCell(n,5).value='Capital';sheet.getCell(n,6).value='Interés';sheet.getCell(n,7).value='Modalidad';
        sheet.getRow(n).font={name:'Calibri',size:11,bold:true};
        for(let col=1;col<=9;col++) aplicarRelleno(sheet.getCell(n,col),false);
        for(const c of compensaciones){
          n++;sheet.mergeCells(n,1,n,3);sheet.mergeCells(n,7,n,9);
          sheet.getCell(n,1).value=c.folio;sheet.getCell(n,4).value=c.monto;sheet.getCell(n,5).value=c.capital;sheet.getCell(n,6).value=c.interes;
          sheet.getCell(n,7).value=c.modo==='ADC'?'ADC · Abono a capital':'PCA · Pago de cuotas con ahorro';
          for(let col=1;col<=9;col++){
            const cell=sheet.getCell(n,col);cell.font={name:'Calibri',size:11,bold:true};
            aplicarRelleno(cell,true);
            cell.alignment={vertical:'middle',wrapText:true};
            if(col>=4&&col<=6)cell.numFmt='"$"#,##0.00';
          }
          sheet.getRow(n).height=25;
        }
        lastRow=n;
      }
      sheet.pageSetup = { ...sheet.pageSetup, fitToWidth: 1, fitToHeight: 0, orientation: 'landscape' };
      sheet.pageSetup.fitToPage = true;
      sheet.pageSetup.printArea = `A1:I${lastRow}`;
      sheet.pageSetup.printTitlesRow = '1:6';

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const nombreArchivoSocio = nombreCompleto
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '');
      const ahora = new Date();
      const fechaDescarga = `${String(ahora.getDate()).padStart(2, '0')}${String(ahora.getMonth() + 1).padStart(2, '0')}${ahora.getFullYear()}`;
      link.download = `control_prestamo_${nombreArchivoSocio}_${fechaDescarga}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error al exportar control de préstamo:', error);
      setErrorExcel(error.message || 'No se pudo generar el Excel del préstamo.');
    } finally {
      setExportandoExcel(false);
    }
  };

  // ========= NUEVO: Corrida de préstamo (PDF) =========
  const [termPdf, setTermPdf] = useState('');
  const [sugPdf, setSugPdf] = useState([]);
  const [socioPdf, setSocioPdf] = useState(null);
  const [prestamosPdf, setPrestamosPdf] = useState([]);
  const [prestamoSelPdf, setPrestamoSelPdf] = useState(null);
  const [pagosPdf, setPagosPdf] = useState([]);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [errPdf, setErrPdf] = useState('');

  useEffect(() => {
    const run = async () => {
      const t = (termPdf || '').trim().toLowerCase();
      if (!t) { setSugPdf([]); return; }
      try {
        const all = await fetchJSON(`/rest/v1/socios?select=id_socio,nombre,apellido_paterno,apellido_materno`);
        const fil = (all || []).filter(s =>
          String(s.id_socio).includes(t) ||
          `${s.nombre} ${s.apellido_paterno} ${s.apellido_materno}`.toLowerCase().includes(t)
        ).slice(0, 15);
        setSugPdf(fil);
      } catch {
        setSugPdf([]);
      }
    };
    run();
  }, [termPdf]);

  const seleccionarSocioPdf = async (s) => {
    setSocioPdf(s);
    setTermPdf(`ID: ${s.id_socio} — ${s.nombre} ${s.apellido_paterno} ${s.apellido_materno}`);
    setSugPdf([]);
    const prs = await fetchJSON(`/rest/v1/prestamos?id_socio=eq.${s.id_socio}&select=id_prestamo,id_socio,numero_prestamo_socio,monto_solicitado,numero_plazos,interes,tipo_plazo,fecha_solicitud,estatus&order=id_prestamo.desc`).catch(() => []);
    setPrestamosPdf(prs || []);
    setPrestamoSelPdf(null);
    setPagosPdf([]);
    setErrPdf('');
  };

  const cargarPagosPdf = async (id_prestamo) => {
    setPagosPdf([]);
    setErrPdf('');
    if (!id_prestamo) return;
    setLoadingPdf(true);
    try {
      const rows = await cargarFoliosPagos(await leerPagosCompletos(fetch,
        `${SUPABASE_URL}/rest/v1/pagos_prestamos?id_prestamo=eq.${id_prestamo}&select=id_pago,id_prestamo,numero_pago,clase_pago,compensacion_id,interes_programado,fecha_programada,fecha_pago,fecha_hora_pago,forma_pago,monto_pago,monto_pagado,capital_pagado,interes_pagado,estatus`,
        {apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}));

      setPagosPdf(rows || []);
    } catch (e) {
      setErrPdf('No se pudo cargar la corrida (pagos programados).');
    } finally {
      setLoadingPdf(false);
    }
  };

  const totalesPdf = useMemo(() => {
    const totPagado=sumaMoneda(pagosPdf.filter(pagoRealizado),'monto_pagado');
    const totInteres=sumaMoneda(pagosPdf.filter(pagoRealizado),'interes_pagado');
    const totCapital=sumaMoneda(pagosPdf.filter(pagoRealizado),'capital_pagado');
    return { totPagado, totInteres, totCapital };
  }, [pagosPdf]);

  const getLogoDataURL = async () => {
    try {
      const blob = await (await fetch(LOGO_URL)).blob();
      return await blobToBase64(blob);
    } catch {
      return null;
    }
  };

  const generarPDF = async () => {
    if (!socioPdf || !prestamoSelPdf || String(prestamoSelPdf.id_socio)!==String(socioPdf.id_socio) || loadingPdf || errPdf || pagosPdf.some(r=>String(r.id_prestamo)!==String(prestamoSelPdf.id_prestamo))) { alert('Selecciona socio y vuelve a cargar la corrida del préstamo.'); return; }

    if(conciliarPrestamo(prestamoSelPdf,pagosPdf.filter(pagoRealizado),pagosPdf.filter(cuotaPendiente)).estado!=='ok'){
      setErrPdf('El préstamo no está conciliado al centavo. No se puede emitir el PDF.'); return;
    }
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const primary = '#0ea15a';  // verde solicitado
    const dark = '#0F172A';     // slate-900
    const gray = '#64748B';     // slate-500

    // Header
    doc.setFillColor(primary);
    doc.rect(0, 0, 595, 80, 'F');

    // Logo cuadrado
    try {
      const dataUrl = await getLogoDataURL();
      const LOGO_SIZE = 50;
      if (dataUrl) doc.addImage(dataUrl, 'PNG', 30, 15, LOGO_SIZE, LOGO_SIZE);
      else {
        doc.setFont('helvetica','bold'); doc.setFontSize(18); doc.setTextColor('#FFFFFF');
        doc.text('TU LOGO', 30, 50);
      }
    } catch {
      doc.setFont('helvetica','bold'); doc.setFontSize(18); doc.setTextColor('#FFFFFF');
      doc.text('TU LOGO', 30, 50);
    }

    doc.setFont('helvetica','bold'); doc.setFontSize(18); doc.setTextColor('#FFFFFF');
    doc.text('Reporte de Corrida de Préstamo', 565, 50, { align: 'right' });

    // Datos
    let y = 110;
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(dark);
    doc.text('Datos del socio', 30, y); y += 8;
    doc.setDrawColor(primary); doc.setLineWidth(1); doc.line(30, y, 200, y); y += 14;

    doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor(gray);
    const socioLine1 = `ID: ${socioPdf.id_socio}   Nombre: ${socioPdf.nombre} ${socioPdf.apellido_paterno || ''} ${socioPdf.apellido_materno || ''}`;
    doc.text(socioLine1, 30, y); y += 16;

    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(dark);
    doc.text('Datos del préstamo', 30, y); y += 8;
    doc.setDrawColor(primary); doc.setLineWidth(1); doc.line(30, y, 200, y); y += 14;

    const p = prestamoSelPdf;
    doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor(gray);
    doc.text(`Préstamo #${numeroPrestamoVisible(p)} — Estatus: ${String(p.estatus || '').toUpperCase()}`, 30, y); y += 16;
    // Fecha con formato corto
    doc.text(`Fecha de solicitud: ${p.fecha_solicitud ? fmtFechaCorta(p.fecha_solicitud) : ''}`, 30, y); y += 16;
    doc.text(`Monto solicitado: ${fmtMoney(p.monto_solicitado)}  ·  Plazo: ${p.numero_plazos} ${p.tipo_plazo || 'plazos'}  ·  Interés: ${p.interes}%`, 30, y); y += 24;

    // === Tabla (orden y nombres solicitados) + Saldo + Firma ===
    // Orden requerido: No, F.Abono, F.Pago, Monto a Pagar, Pagado, Estatus (+ agregamos Saldo)
    const columns = [
      { header: 'No', dataKey: 'no' },
      { header: 'F. Abono', dataKey: 'fabono' },
      { header: 'F. Pago', dataKey: 'fpago' },
      { header: 'Monto a Pagar', dataKey: 'montoPagar' },
      { header: 'Pagado', dataKey: 'pagado' },
      { header: 'Estatus / origen / folio', dataKey: 'st' },
      { header: 'Saldo', dataKey: 'saldo' },
      { header: 'Firma', dataKey: 'firma' }, // se mantiene
    ];

    // Saldo decreciente basado en capital_pagado
    let saldoCorrida = Math.round(Number(p.monto_solicitado || 0)*100);
    const rowsPdf = ordenarControl(pagosPdf || []).map(r => {
      const estatus = String(r.estatus || '').toUpperCase();
      const fAbono = r.fecha_programada ? fmtFechaCorta(r.fecha_programada) : '';
      const fPago = fmtFechaCorta(fechaMovimientoPago(r));
      const pagado = (r.monto_pagado != null) ? fmtMoney(r.monto_pagado) : '';
      const firma  = (estatus === 'PAGADO') ? 'VALIDADO' : '';

      // restamos solo capital_pagado (abono a capital)
      const abonoCapital = pagoRealizado(r)?Math.round(Number(r.capital_pagado)*100):0;
      saldoCorrida -= abonoCapital;

      return {
        no: etiquetaControl(r),
        fabono: fAbono,
        fpago: fPago,
        montoPagar: fmtMoney(r.monto_pago),
        pagado,
        st: esCompensacionPago(r)?origenConFolio(r):estatus+(r.forma_pago?' / '+origenPago(r):''),
        compensacion:esCompensacionPago(r),
        saldo: fmtMoney(saldoCorrida/100),
        firma
      };
    });

    doc.autoTable({
      startY: y,
      headStyles: { fillColor: primary, textColor: '#ffffff', fontStyle: 'bold' },
      bodyStyles: { textColor: '#0F172A' },
      alternateRowStyles: { fillColor: '#F8FAFC' },
      styles: { fontSize: 9, cellPadding: 4, overflow:'linebreak' },
      columnStyles:{st:{cellWidth:126}},
      didParseCell: ({section,row,cell})=>{if(section==='body'&&row.raw.compensacion){cell.styles.fillColor=[253,232,231];cell.styles.textColor=[153,27,27];}},
      columns,
      body: rowsPdf
    });

    let endY = doc.lastAutoTable.finalY || (y + 20);
    if(endY>700){doc.addPage();endY=30;}

    // Totales (sin cambios)
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor('#0F172A');
    doc.text('Totales', 30, endY + 24);
    doc.setDrawColor(primary); doc.setLineWidth(1); doc.line(30, endY + 28, 100, endY + 28);

    doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor('#64748B');
    doc.text(`Total pagado: ${fmtMoney(totalesPdf.totPagado)}`, 30, endY + 46);
    doc.text(`Intereses pagados: ${fmtMoney(totalesPdf.totInteres)}`, 30, endY + 64);
    doc.text(`Capital pagado: ${fmtMoney(totalesPdf.totCapital)}`, 30, endY + 82);

    // Pie con fecha corta
    doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor('#94A3B8');
    const hoy = new Date();
    doc.text(`Generado el ${fmtFechaCorta(hoy)} · ${ymd(hoy)}`, 30, 820);

    doc.save(`Corrida_Socio_${socioPdf.id_socio}_Prestamo_${numeroPrestamoVisible(p)}.pdf`);
  };

  // ========= RENDER =========
  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Reportes</h2>
        <p className="text-slate-600">Selecciona tu tipo de reporte y genera la salida correspondiente</p>
      </div>

      {/* Selección de tipo de reporte */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={() => setActiveReport('control-prestamos')}
          className={`text-left rounded-2xl border p-5 transition-all ${
            activeReport === 'control-prestamos'
              ? 'border-green-300 bg-green-50'
              : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center">
              <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h18M3 9h18M3 15h18M3 21h18" />
              </svg>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Control de préstamos (Tabla/Excel)</h3>
              <p className="text-sm text-slate-600">Consulta y exporta el control por préstamo.</p>
            </div>
          </div>
        </button>

        <button
          onClick={() => setActiveReport('corrida-pdf')}
          className={`text-left rounded-2xl border p-5 transition-all ${
            activeReport === 'corrida-pdf'
              ? 'border-sky-300 bg-sky-50'
              : 'border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-sky-100 flex items-center justify-center">
              <svg className="w-5 h-5 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 3h10a2 2 0 012 2v11l-4 4H7a2 2 0 01-2-2V5a2 2 0 012-2z" />
              </svg>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Corrida de préstamo (PDF)</h3>
              <p className="text-sm text-slate-600">Genera un PDF elegante con logo, tabla y totales.</p>
            </div>
          </div>
        </button>
      </div>

      {/* ===== VISTA: CONTROL DE PRÉSTAMOS (EXISTENTE) ===== */}
      {activeReport === 'control-prestamos' && (
        <div className="bg-white rounded-2xl border border-slate-200">
          <div className="p-6 space-y-4">
            <h4 className="text-lg font-semibold text-slate-900">Parámetros del reporte</h4>

            {/* Buscador de socio */}
            <div className="relative">
              <input
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="Buscar ID de socio o Nombre completo"
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              {isSearching && (
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  Buscando…
                </span>
              )}

              {/* Sugerencias */}
              {suggestions.length > 0 && (
                <div className="absolute z-10 mt-2 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-72 overflow-auto">
                  {suggestions.map((s) => {
                    const full = `${s.nombre || ''} ${s.apellido_paterno || ''} ${s.apellido_materno || ''}`.trim();
                    return (
                      <button
                        key={s.id_socio}
                        onClick={() => handlePickSocio(s)}
                        className="w-full text-left px-4 py-2 hover:bg-slate-50"
                      >
                        <span className="font-medium text-slate-800">ID: {s.id_socio}</span>
                        <span className="text-slate-600"> — {full}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Seleccionado */}
            <div className="pt-2">
              <h5 className="text-sm font-medium text-slate-700 mb-2">Selecciona un socio</h5>
              {selectedSocio ? (
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                  <div className="text-slate-800">
                    <span className="font-semibold">
                      ID {selectedSocio.id_socio} — {selectedSocio.nombre} {selectedSocio.apellido_paterno}{' '}
                      {selectedSocio.apellido_materno}
                    </span>
                  </div>
                  <button
                    className="text-sm text-blue-600 hover:underline"
                    onClick={() => {
                      setSelectedSocio(null);
                      setRows([]);
                      setPrestamosControl([]);
                      setPrestamoExcelSel(null);
                      
                      setSearchTerm('');
                      setSuggestions([]);
                      setErrorRows('');
                      setErrorExcel('');
                    }}
                  >
                    Limpiar selección
                  </button>
                </div>
              ) : (
                <p className="text-slate-500">Aún no has seleccionado un socio.</p>
              )}
            </div>

            {selectedSocio && prestamosControl.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div>
                  <h5 className="text-sm font-medium text-slate-700">Exportar control para entregar al socio</h5>
                  <p className="text-xs text-slate-500 mt-1">
                    Elige un préstamo. El archivo conserva el formato de control Legacy e incluye el calendario de pagos.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <select
                    value={prestamoExcelSel?.id_prestamo || ''}
                    onChange={(e) => {
                      const selected = prestamosControl.find(
                        (p) => String(p.id_prestamo) === e.target.value
                      );
                      setPrestamoExcelSel(selected || null);
                      setErrorExcel('');
                    }}
                    className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                  >
                    <option value="">Selecciona un préstamo</option>
                    {prestamosControl.map((p) => (
                      <option key={p.id_prestamo} value={p.id_prestamo}>
                        Préstamo #{numeroPrestamoVisible(p)} · {fmtMoney(p.monto_solicitado ?? p.monto_prestamo)} · {p.estatus || 'sin estatus'}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={generarExcelControlPrestamo}
                    disabled={!prestamoExcelSel || exportandoExcel}
                    className={`px-5 py-3 rounded-xl font-semibold text-white ${prestamoExcelSel && !exportandoExcel ? 'bg-green-600 hover:bg-green-700' : 'bg-slate-400 cursor-not-allowed'}`}
                  >
                    {exportandoExcel ? 'Generando Excel…' : 'Exportar Excel Legacy'}
                  </button>
                </div>
                {errorExcel && <p className="text-sm text-red-600">{errorExcel}</p>}
              </div>
            )}

            {/* Resultados */}
            <div className="pt-4">
              <h5 className="text-sm font-medium text-slate-700 mb-2">
                {selectedSocio ? `Préstamos de ${selectedSocio.nombre}` : 'Resultados'}
              </h5>

              {loadingRows && <p className="text-slate-600">Cargando información…</p>}
              {!loadingRows && errorRows && <p className="text-red-600">{errorRows}</p>}
              {!loadingRows && !errorRows && rows.length === 0 && selectedSocio && (
                <p className="text-slate-600">No hay información que mostrar.</p>
              )}

              {!loadingRows && !errorRows && rows.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-200">
                        {headers.map((h) => (
                          <th key={h.key} className="text-left py-3 px-4 font-semibold text-slate-700">
                            {h.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, idx) => (
                        <tr key={idx} className={`border-b border-slate-100 ${r.compensacion?'bg-red-50':'hover:bg-slate-50'}`}>
                          <td className="py-3 px-4 text-slate-800">{r.no}</td>
                          <td className="py-3 px-4 text-slate-800">{r.fechaPrestamo}</td>
                          <td className="py-3 px-4 text-slate-800">{r.prestamo}</td>
                          <td className="py-3 px-4 text-slate-800">{r.fechaAbono}</td>
                          <td className="py-3 px-4 text-slate-800">{r.abonoCapital}</td>
                          <td className="py-3 px-4 text-slate-800">{r.saldo}</td>
                          <td className="py-3 px-4 text-slate-800">{r.totalPagado}</td>
                          <td className="py-3 px-4 text-sm whitespace-pre-line">{r.origen||'—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===== VISTA: CORRIDA DE PRÉSTAMO (PDF) ===== */}
      {activeReport === 'corrida-pdf' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
          <div>
            <h4 className="text-lg font-semibold text-slate-900">Corrida de préstamo (PDF)</h4>
            <p className="text-slate-600">Genera un PDF con encabezado, logo, tabla y totales.</p>
          </div>

          {/* Buscar socio */}
          <div className="relative">
            <input
              value={termPdf}
              onChange={(e) => setTermPdf(e.target.value)}
              placeholder="Buscar ID de socio o Nombre completo"
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            {sugPdf.length > 0 && (
              <div className="absolute z-10 mt-2 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-72 overflow-auto">
                {sugPdf.map((s) => (
                  <button
                    key={s.id_socio}
                    onClick={() => seleccionarSocioPdf(s)}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50"
                  >
                    #{s.id_socio} — {s.nombre} {s.apellido_paterno} {s.apellido_materno}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Préstamos del socio */}
          {socioPdf && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h5 className="font-semibold text-slate-900">
                  Préstamos del socio seleccionado
                </h5>
                <span className="text-sm text-slate-500">Socio: <strong>#{socioPdf.id_socio}</strong></span>
              </div>

              {prestamosPdf.length === 0 ? (
                <p className="text-slate-500">El socio no tiene préstamos.</p>
              ) : (
                <div className="grid gap-2">
                  {prestamosPdf.map(p => (
                    <label key={p.id_prestamo} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border">
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="prestamoPdf"
                          checked={prestamoSelPdf?.id_prestamo === p.id_prestamo}
                          onChange={() => { setPrestamoSelPdf(p); cargarPagosPdf(p.id_prestamo); }}
                        />
                        <span className="font-medium">
                          #{numeroPrestamoVisible(p)} — {fmtMoney(p.monto_solicitado)} · {p.numero_plazos} {p.tipo_plazo || 'plazos'} · {p.interes}% · {p.estatus}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        Solicitado: {p.fecha_solicitud ? fmtFechaCorta(p.fecha_solicitud) : ''}
                      </span>
                    </label>
                  ))}
                </div>
              )}

              {errPdf && <p className="text-red-600 mt-3">{errPdf}</p>}

              <div className="mt-4 flex items-center gap-3">
                <button
                  onClick={generarPDF}
                  disabled={!prestamoSelPdf || loadingPdf || !!errPdf}
                  className={`px-4 py-2 rounded-xl text-white ${prestamoSelPdf && !loadingPdf ? 'bg-sky-600 hover:bg-sky-700' : 'bg-slate-400 cursor-not-allowed'}`}
                >
                  {loadingPdf ? 'Cargando corrida…' : 'Exportar PDF'}
                </button>
                {prestamoSelPdf && pagosPdf.length > 0 && (
                  <span className="text-sm text-slate-500">
                    Registros en la corrida: <strong>{pagosPdf.length}</strong> · Total pagado: <strong>{fmtMoney(totalesPdf.totPagado)}</strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
