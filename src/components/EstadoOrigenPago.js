import React from 'react';
import { esCompensacionPago, etiquetaEstatusPago, colorEstatusPago, folioPago, origenPago } from '../utils/foliosPagos';

export default function EstadoOrigenPago({pago, mostrarOrigen=true}) {
  return <div className="space-y-1 max-w-xs">
    <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-medium ${colorEstatusPago(pago)}`}>{etiquetaEstatusPago(pago)}</span>
    {esCompensacionPago(pago)?<div className="text-xs font-semibold text-red-800 break-words">{folioPago(pago)||'Folio no disponible'}</div>:
      mostrarOrigen&&pago.forma_pago&&<div className="text-xs text-slate-600">{origenPago(pago)}</div>}
  </div>;
}
