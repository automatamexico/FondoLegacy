import React, { useState } from 'react';

// Ocultamiento visual; no modifica la cifra, la consulta ni sus permisos.
export default function ImportePrivado({ valor, className }) {
  const [visible, setVisible] = useState(false);
  const etiqueta = visible ? 'Ocultar importe' : 'Mostrar importe';
  return (
    <div className="flex items-center gap-2">
      <p className={className}>{visible ? valor : '***'}</p>
      <button type="button" onClick={() => setVisible(v => !v)}
        aria-label={etiqueta} aria-pressed={visible} title={etiqueta}
        className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {visible ? <>
            <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.8 5.3A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a16 16 0 0 1-2.5 3.4M6.2 6.2C3.5 8.5 2 12 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.1-.8"/>
          </> : <>
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/>
            <circle cx="12" cy="12" r="3"/>
          </>}
        </svg>
      </button>
    </div>
  );
}
