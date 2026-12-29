// El consecutivo de cada socio no es el ID primario global.
// Nunca inventar el número a partir del ID global ni del índice de una lista filtrada.
export function numeroPrestamoVisible(prestamo) {
  const valor = String(prestamo?.numero_prestamo_socio ?? '').trim();
  return /^[1-9]\d*$/.test(valor) ? valor : '—';
}
