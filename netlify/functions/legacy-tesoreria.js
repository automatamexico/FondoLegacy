const { adminAction, fail } = require('./lib/legacy-admin.cjs');

// Se usa la sesión verificada y el PIN administrativo existente.
// No se acepta actor, saldos, roles ni datos de autorización desde el navegador.
const claves = new Set(['tipo','origen','destino','monto','concepto','beneficiario','forma_pago',
  'referencia_pago','comprobante','referencia_id','capital','rendimiento']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
exports.handler = (event) => adminAction(event, async (db, profile, body) => {
  if (Object.keys(body).some(k=>!['id','pin','datos'].includes(k))) fail(400,'Campos no autorizados.');
  const { id, pin, datos } = body;
  if (typeof id !== 'string' || !uuid.test(id) || typeof pin!=='string' || !/^\d{6}$/.test(pin))
    fail(400,'Solicitud o PIN de seis dígitos inválido.');
  if (!datos || typeof datos!=='object' || Array.isArray(datos) ||
      Object.keys(datos).some(k=>!claves.has(k)) ||
      Object.values(datos).some(v=>v!==null && (typeof v!=='string' || v.length>500)))
    fail(400,'Datos del movimiento inválidos.');
  const actor = String(profile.id_usuario);
  if (!/^\d+$/.test(actor)) fail(403,'Identidad administrativa inválida.');
  const verificacion = await db.rpc('validar_pin_prestamos',{p_usuario_ref:actor,p_pin:pin});
  if (verificacion.error || verificacion.data !== true) fail(403,'PIN administrativo incorrecto o no configurado.');
  const res = await db.rpc('legacy_tesoreria_registrar',{p_id:id,p_actor:actor,p_datos:datos});
  if (res.error) {
    // Las reglas de negocio de la RPC producen mensajes explícitos P0001.
    // No reenviar consultas SQL ni mensajes internos de la base de datos.
    fail(res.error.code==='42501'?403:400,
      res.error.code==='P0001'?res.error.message:'No se pudo registrar el movimiento. Verifica los datos.');
  }
  return res.data;
});
