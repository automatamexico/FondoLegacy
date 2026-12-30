import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';

// Consulta de lectura, autorizada por el JWT real en Supabase.
// No se envía el nombre/ID del administrador desde el navegador.
export function useResponsablesMovimientos(tipo, ids) {
  const clave = [...new Set(ids.map(id => String(id)).filter(id => /^[1-9]\d*$/.test(id)))].sort().join(',');
  const [estado, setEstado] = useState({ tipo: '', clave: '', status: '', filas: {} });

  useEffect(() => {
    if (!clave) return;
    let cancelado = false;
    const cargar = async () => {
      try {
        const lista = clave.split(',');
        const filas = {};
        for (let i = 0; i < lista.length; i += 100) {
          const { data, error } = await supabase.rpc('legacy_responsables_movimientos', {
            p_tipo: tipo, p_ids: lista.slice(i, i + 100)
          });
          if (cancelado) return;
          if (error || !Array.isArray(data)) throw new Error('No se pudo consultar al responsable');
          data.forEach(r => { filas[String(r.id_movimiento)] = r; });
        }
        if (!cancelado) setEstado({ tipo, clave, status: 'ok', filas });
      } catch (_) {
        if (!cancelado) setEstado({ tipo, clave, status: 'error', filas: {} });
      }
    };
    cargar();
    return () => { cancelado = true; };
  }, [tipo, clave]);

  return id => {
    if (!clave) return '—';
    if (estado.tipo !== tipo || estado.clave !== clave) return 'Consultando…';
    if (estado.status === 'error') return 'No disponible';
    const fila = estado.filas[String(id)];
    if (!fila) return 'Sin registro previo';
    if (fila.actor_usuario == null) return fila.actor_nombre || 'Sin registro previo';
    return (fila.actor_nombre || 'Nombre no registrado') + ' · Admin #' + fila.actor_usuario;
  };
}
