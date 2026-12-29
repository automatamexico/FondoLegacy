import React, { useState } from 'react';
import { supabase } from '../supabaseClient';
import { MoraResumen,MoraDecisionFields,useMoraPago } from './MorasLegacy';
import { tieneMora } from '../lib/moras';

export const categoriasDistribucion = [
  ['sobres', 'Sobres'],
  ['gastos_generales', 'Gastos generales'],
  ['inversiones', 'Inversiones'],
  ['sueldos', 'Sueldos'],
];
export const formatoIntereses = (centavos) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(centavos / 100);

function decimalExacto(valor) {
  const texto = String(valor ?? '').trim();
  const m = texto.match(/^(\d{1,16})(?:\.(\d{0,10}))?$/);
  if (!m) throw new Error('Revisa los importes y la tasa de interés del préstamo.');
  const dec = m[2] || '';
  return { n: BigInt(m[1] + dec), d: 10n ** BigInt(dec.length) };
}
const redondearDivision = (n, d) => (n + d / 2n) / d;
const numeroSeguro = (n) => {
  const numero = Number(n);
  if (!Number.isSafeInteger(numero) || n > 999999999999999n) throw new Error('El importe supera el máximo permitido.');
  return numero;
};
export function calcularBasePago(monto, prestamo, cuota) {
  if (!prestamo) throw new Error('No se encontró la información del préstamo.');
  const pago = decimalExacto(monto);
  if (pago.n <= 0n || (pago.n * 100n) % pago.d !== 0n) throw new Error('Indica un monto válido, con máximo dos decimales.');
  const total = numeroSeguro(pago.n * 100n / pago.d);
  if (cuota?.interes_programado == null || cuota?.monto_pago == null)
    throw new Error('Esta cuota no tiene desglose validado. No se puede cobrar hasta conciliarla.');
  const imp=decimalExacto(cuota.monto_pago);
  if (pago.n * imp.d !== imp.n * pago.d)
    throw new Error('El pago ordinario debe cubrir el importe exacto de la cuota. Para parcialidades, usa compensaciones con ahorro.');
  const p=decimalExacto(cuota.interes_programado);
  if ((p.n*100n)%p.d!==0n) throw new Error('Interés programado inválido.');
  const interes=numeroSeguro(p.n*100n/p.d);
  if(interes>total) throw new Error('El interés excede la cuota. No se puede registrar.');
  return { total, interes, capital: total - interes };
}

export function calcularDistribucion(base, seleccion, porcentajes) {
  const puntos = {};
  for (const [clave, etiqueta] of categoriasDistribucion) {
    const valor = seleccion[clave] ? String(porcentajes[clave] ?? '').trim() : '0';
    if (!/^\d{1,3}(?:\.\d{0,2})?$/.test(valor)) throw new Error('Indica un porcentaje válido para ' + etiqueta + '.');
    const [entero, frac = ''] = valor.split('.');
    const bps = Number(entero) * 100 + Number(frac.padEnd(2, '0'));
    if (bps > 10000) throw new Error('El porcentaje de ' + etiqueta + ' no puede superar 100%.');
    puntos[clave] = bps;
  }
  const suma = Object.values(puntos).reduce((a,b) => a+b,0);
  if (suma > 10000) throw new Error('Los porcentajes no pueden sumar más del 100% del interés.');
  const bruto = BigInt(base.interes);
  const partes = categoriasDistribucion.map(([clave], i) => {
    const brutoParte = bruto * BigInt(puntos[clave]);
    return { clave, i, monto: brutoParte / 10000n, resto: brutoParte % 10000n };
  });
  // Repartir los centavos de redondeo por los mayores restos, sin superar
  // el interés disponible y manteniendo una suma exacta (también al 100%).
  const objetivo = redondearDivision(bruto * BigInt(suma), 10000n);
  const faltan = Number(objetivo - partes.reduce((a,p) => a+p.monto,0n));
  const orden = [...partes].sort((a,b) => a.resto === b.resto ? a.i-b.i : a.resto > b.resto ? -1 : 1);
  for (let i=0; i<faltan; i++) orden[i].monto += 1n;
  const montos = Object.fromEntries(partes.map(p => [p.clave, Number(p.monto)]));
  return { ...base, montos, puntos, porcentajeTotal:suma/100,
    interesesNetos:base.interes - Number(objetivo) };
}

// RPC transaccional: sólo el administrador autorizado puede aplicar el pago.
// Su importe bruto y su reparto se registran en una única operación SQL.
export async function registrarPagoDistribuido({ idPago, idPrestamo, distribucion, formaPago, nota, fechaHora }) {
  if (!idPago || !idPrestamo || !distribucion) throw new Error('Faltan datos del pago.');
  const { error, data } = await supabase.rpc('legacy_pago_distribuido_con_mora', {
    p_id_pago: idPago,
    p_id_prestamo: idPrestamo,
    p_monto: (distribucion.total / 100).toFixed(2),
    p_interes_esperado: (distribucion.interes / 100).toFixed(2),
    p_puntos_base: distribucion.puntos,
    p_forma_pago: formaPago,
    p_nota: nota || null,
    p_fecha_hora_pago: fechaHora,
    p_mora: distribucion.mora || null,
  });
  if (error) throw new Error(error.message || 'No se pudo registrar el pago y su distribución.');
  if (!data || data.id_pago == null) throw new Error('No se pudo confirmar el registro. Consulta el historial antes de reintentar.');
  window.dispatchEvent(new Event('legacy:pago-registrado'));
  if (distribucion.mora) window.dispatchEvent(new Event('legacy:tesoreria-actualizada'));
  return data;
}

export default function DistribuirPagoIntereses({ monto, prestamo, cuota, onCancelar, onConfirmar, guardando }) {
  const [seleccion, setSeleccion] = useState({});
  const [porcentajes, setPorcentajes] = useState({});
  const mora = useMoraPago(cuota?.id_pago);
  let base = null, reparto = null, error = '';
  try {
    base = calcularBasePago(monto, prestamo, cuota);
    reparto = calcularDistribucion(base, seleccion, porcentajes);
  } catch (e) { error = e.message; }
  return (
    <div className="fixed inset-0 bg-black/50 z-[90] flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label="Distribuir el pago">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[94vh] overflow-y-auto p-4 sm:p-6 space-y-4">
        <div>
          <h3 className="text-xl font-bold text-slate-900">Distribuir el pago</h3>
          <p className="text-sm text-slate-600 mt-1">Distribuye únicamente los intereses cobrados. El abono a capital no participa.</p>
        </div>
        {base && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs text-slate-500">Pago total</p><p className="font-bold tabular-nums">{formatoIntereses(base.total)}</p></div>
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3"><p className="text-xs text-blue-700">Capital protegido</p><p className="font-bold text-blue-900 tabular-nums">{formatoIntereses(base.capital)}</p></div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><p className="text-xs text-emerald-700">Interés a distribuir</p><p className="font-bold text-emerald-900 tabular-nums">{formatoIntereses(base.interes)}</p></div>
          </div>
        )}
        {mora.loading && <p className="text-sm text-slate-500">Verificando si la cuota tiene mora...</p>}
        {mora.error && <div role="alert" className="bg-rose-50 rounded-lg p-3 text-sm text-rose-700">{mora.error}<button type="button" disabled={guardando} className="ml-2 underline font-semibold" onClick={mora.reintentar}>Volver a consultar</button></div>}
        {tieneMora(mora.detalle) && <div className="border border-violet-200 rounded-xl p-3 space-y-3">
          <h3 className="text-lg font-bold text-violet-900">Gestionar mora de la cuota</h3>
          <MoraResumen d={mora.detalle}/>
          <MoraDecisionFields detalle={mora.detalle} borrador={mora.borrador} onChange={mora.actualizar} disabled={guardando} enPago capturaTotal={base?base.total/100:null}/>
          <button type="button" disabled={guardando} className="text-xs text-violet-700 underline" onClick={mora.reintentar}>Actualizar cálculo</button>
        </div>}
        <div className="space-y-2">
          {categoriasDistribucion.map(([clave, etiqueta]) => (
            <div key={clave} className="rounded-lg border border-slate-200 p-3">
              <label className="flex items-center gap-2 font-medium text-sm text-slate-800">
                <input type="checkbox" checked={!!seleccion[clave]} disabled={guardando || !base || base.interes === 0}
                  onChange={e => { setSeleccion(prev => ({ ...prev, [clave]: e.target.checked })); setPorcentajes(prev => ({ ...prev, [clave]: '' })); }} />
                {etiqueta}
                <span className="ml-auto font-semibold tabular-nums">{reparto ? formatoIntereses(reparto.montos[clave]) : '—'}</span>
              </label>
              {seleccion[clave] && (
                <div className="flex items-center gap-2 mt-2">
                  <label htmlFor={'pct-distribuir-'+clave} className="text-xs text-slate-600">Porcentaje de interés</label>
                  <input id={'pct-distribuir-'+clave} type="number" inputMode="decimal" min="0" max="100" step="0.01"
                    disabled={guardando} value={porcentajes[clave] ?? ''} placeholder="0"
                    onChange={e => setPorcentajes(prev => ({ ...prev, [clave]: e.target.value }))}
                    className="w-24 border rounded-lg px-3 py-2 text-right" />
                  <span>%</span>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4">
          <p className="text-sm font-semibold text-emerald-900">Intereses — remanente</p>
          <p className="text-2xl font-bold text-emerald-800 tabular-nums">{reparto ? formatoIntereses(reparto.interesesNetos) : '—'}</p>
          {reparto && <p className="text-xs text-emerald-700">Distribuido: {reparto.porcentajeTotal.toFixed(2)}%. El resto se registra como intereses netos.</p>}
        </div>
        {error && <p role="alert" className="text-sm rounded-lg bg-red-50 text-red-700 p-3">{error}</p>}
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
          <button type="button" disabled={guardando} onClick={onCancelar} className="px-4 py-2 rounded-lg bg-slate-100">Regresar</button>
          <button type="button" disabled={guardando || !reparto || !mora.valido} onClick={() => onConfirmar({...reparto,mora:mora.preparar()})}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white disabled:opacity-50">
            {guardando ? 'Aplicando…' : 'Confirmar y aplicar pago'}
          </button>
        </div>
      </div>
    </div>
  );
}
