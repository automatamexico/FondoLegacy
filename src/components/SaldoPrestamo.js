import React from 'react';
import { conciliarPrestamo, cuotaPendiente, pagoRealizado, leerPagosCompletos } from '../utils/foliosPagos';

// Los importes se calculan exclusivamente a partir de las cuotas persistidas.
// No se utiliza la cuota fija como aproximacion ni se confunde capital con deuda.
const cents = (value) => {
  if (value == null || !/^\d+(?:\.\d{1,2})?$/.test(String(value))) return null;
  const n = Math.round(Number(value) * 100);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
};
const noVerificado = () => ({ estado: 'no_verificado' });

export const CAMPOS_PRESTAMO_SALDO =
  'id_prestamo,id_socio,numero_prestamo_socio,monto_solicitado,monto_a_pagar,numero_plazos,interes,tipo_plazo,estatus,eliminado,motor_financiero_version,fecha_solicitud,fecha_hora_solicitud';

export function calcularSaldoActual(prestamo, filas) {
  if (!prestamo || !Array.isArray(filas)) return noVerificado();
  const estado = String(prestamo.estatus || '').toLowerCase();
  if (prestamo.eliminado === true || ['cancelado','cancelada','eliminado'].includes(estado)) return { estado: 'no_aplica' };
  if (!['activo','liquidado'].includes(estado) || Number(prestamo.motor_financiero_version) !== 1 ||
      !/^\d+$/.test(String(prestamo.id_prestamo)) ||
      !Number.isInteger(Number(prestamo.numero_plazos)) || Number(prestamo.numero_plazos) < 1 ||
      cents(prestamo.monto_a_pagar) === null) return noVerificado();

  const ids = new Set();
  for (const p of filas) {
    const id = String(p.id_pago);
    if (!/^\d+$/.test(id) || ids.has(id) || String(p.id_prestamo) !== String(prestamo.id_prestamo) ||
        (!pagoRealizado(p) && !cuotaPendiente(p)) || !['cuota','abono_capital','abono_parcial'].includes(p.clase_pago)) return noVerificado();
    ids.add(id);
  }

  const realizados = filas.filter(pagoRealizado);
  const pendientes = filas.filter(cuotaPendiente);
  const conciliado = conciliarPrestamo(prestamo, realizados, pendientes);
  if (conciliado.estado !== 'ok') return noVerificado();

  // La conciliacion existente contrasta capital pagado contra capital pendiente
  // de todas las cuotas. Ademas se contrasta el importe total del encabezado.
  let capital = 0, interes = 0, pagado = 0;
  for (const p of pendientes) {
    const monto = cents(p.monto_pago), i = cents(p.interes_programado);
    if (monto === null || i === null || i > monto) return noVerificado();
    capital += monto - i;
    interes += i;
  }
  for (const p of realizados) {
    const monto = cents(p.monto_pagado);
    if (monto === null || cents(p.monto_pago) !== monto) return noVerificado();
    pagado += monto;
  }
  const total = capital + interes;
  if (![capital, interes, total, pagado, total + pagado].every(Number.isSafeInteger) ||
      cents(conciliado.capitalCuotas) !== capital || cents(prestamo.monto_a_pagar) !== total + pagado ||
      (estado === 'liquidado' && total !== 0)) return noVerificado();

  return { estado: 'ok', capital: capital / 100, interes: interes / 100, total: total / 100 };
}

export function agruparSaldosPrestamos(prestamos, filas) {
  const grupos = new Map();
  for (const p of filas) {
    const k = String(p.id_prestamo);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(p);
  }
  return prestamos.map(p => {
    const pagos = grupos.get(String(p.id_prestamo)) || [];
    const cuotas = pagos.filter(r => r.clase_pago === 'cuota');
    return {
      ...p,
      saldoActual: calcularSaldoActual(p, pagos),
      cuotasSaldadas: cuotas.length > 0 && cuotas.every(pagoRealizado),
    };
  });
}

// Todas las filas, incluso pagos con ahorro y abonos parciales/a capital.
// Se mantiene el acceso autenticado y el RLS existente.
export async function leerFilasSaldoPrestamos(fetchAutenticado, urlSupabase, headers, prestamos) {
  const ids = [...new Set(prestamos.map(p => String(p.id_prestamo)))];
  if (ids.some(id => !/^\d+$/.test(id))) throw new Error('Identificador de préstamo inválido.');
  const filas = [];
  for (let i = 0; i < ids.length; i += 50) {
    filas.push(...await leerPagosCompletos(fetchAutenticado,
      `${urlSupabase}/rest/v1/pagos_prestamos?id_prestamo=in.(${ids.slice(i,i+50).join(',')})&select=id_pago,id_prestamo,numero_pago,clase_pago,interes_programado,compensacion_id,fecha_programada,fecha_pago,fecha_hora_pago,monto_pago,monto_pagado,interes_pagado,capital_pagado,forma_pago,nota,estatus`, headers));
  }
  return filas;
}

// Recorrer por ID para no omitir préstamos si se alcanza el limite REST.
export async function leerPrestamosSaldoSocio(fetchAutenticado, urlSupabase, headers, idSocio, soloNoEliminados = false) {
  if (!/^\d+$/.test(String(idSocio))) throw new Error('Identificador de socio inválido.');
  const filas = [];
  let ultimo = '0';
  for (;;) {
    const url = `${urlSupabase}/rest/v1/prestamos?id_socio=eq.${idSocio}&id_prestamo=gt.${ultimo}&select=${CAMPOS_PRESTAMO_SALDO}&order=id_prestamo.asc&limit=200${soloNoEliminados ? '&eliminado=eq.false' : ''}`;
    const res = await fetchAutenticado(url, { headers, cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudieron consultar los préstamos del socio.');
    const datos = await res.json();
    if (!Array.isArray(datos)) throw new Error('Respuesta de préstamos inválida.');
    if (!datos.length) return filas;
    const siguiente = String(datos[datos.length - 1].id_prestamo);
    if (!/^\d+$/.test(siguiente) || siguiente === ultimo) throw new Error('No se pudo completar el listado de préstamos.');
    filas.push(...datos);
    ultimo = siguiente;
  }
}

const fmt = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);

export default function SaldoPrestamo({ saldo, compacto = false }) {
  if (saldo?.estado === 'no_aplica') return <p className="text-xs text-slate-500">Saldo no aplicable a préstamo cancelado.</p>;
  if (saldo?.estado !== 'ok') return (
    <p className={compacto ? 'text-xs text-amber-800 mt-1' : 'mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800'}>
      Saldo no verificado. Consulta la corrida completa antes de aplicar otro pago.
    </p>
  );
  if (compacto) return (
    <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs sm:text-sm tabular-nums">
      <div><dt className="text-slate-600">Capital pendiente</dt><dd className="font-semibold text-slate-900">{fmt(saldo.capital)}</dd></div>
      <div><dt className="text-slate-600">Interés pendiente</dt><dd className="font-semibold text-slate-900">{fmt(saldo.interes)}</dd></div>
      <div><dt className="text-emerald-800">Total pendiente</dt><dd className="font-bold text-emerald-800">{fmt(saldo.total)}</dd></div>
    </dl>
  );
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 tabular-nums">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><dt className="text-sm text-slate-600">Capital pendiente</dt><dd className="mt-1 font-bold text-xl text-slate-900">{fmt(saldo.capital)}</dd></div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><dt className="text-sm text-slate-600">Interés pendiente</dt><dd className="mt-1 font-bold text-xl text-slate-900">{fmt(saldo.interes)}</dd></div>
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><dt className="text-sm text-emerald-800">Total pendiente por pagar</dt><dd className="mt-1 font-bold text-xl text-emerald-800">{fmt(saldo.total)}</dd></div>
    </dl>
  );
}
