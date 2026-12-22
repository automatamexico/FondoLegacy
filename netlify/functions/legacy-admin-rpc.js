const { adminAction, fail, result } = require('./lib/legacy-admin.cjs');
// No es un proxy genérico. Sólo ocho funciones antiguas necesarias por el portal.
// La referencia de quien ejecuta se obtiene de Auth, no de localStorage ni del cuerpo.
const specs = Object.freeze({
  validar_pin_prestamos: ['p_usuario_ref', 'p_pin'],
  listar_estado_pines_admin: [],
  consultar_estado_pines_admin: ['p_usuario_actual_ref','p_pin_actual'],
  cancelar_prestamo_seguro: ['p_id_prestamo','p_usuario_ref','p_pin','p_motivo'],
  restaurar_prestamo_seguro: ['p_id_prestamo','p_usuario_ref','p_pin','p_motivo'],
  modificar_corrida_prestamo_seguro: ['p_id_prestamo','p_usuario_ref','p_pin','p_motivo',
    'p_monto_solicitado','p_numero_plazos','p_tipo_plazo','p_interes'],
  consultar_auditoria_prestamos: ['p_usuario_ref','p_pin','p_id_socio','p_limite'],
  gestionar_pin_admin_prestamos: ['p_usuario_actual_ref','p_pin_actual',
    'p_usuario_destino_ref','p_pin_nuevo']
});
exports.handler = (event) => adminAction(event, async (db, profile, body) => {
  const { name, args } = body;
  if (!Object.prototype.hasOwnProperty.call(specs, name)) fail(403, 'Función no autorizada.');
  if (!args || typeof args !== 'object' || Array.isArray(args)) fail(400, 'Argumentos inválidos.');
  const allowed = specs[name];
  if (Object.keys(args).some(k => !allowed.includes(k))) fail(400, 'Argumentos no permitidos.');
  const payload = {};
  for (const key of allowed) {
    if (key === 'p_usuario_ref' || key === 'p_usuario_actual_ref') payload[key] = String(profile.id_usuario);
    else if (Object.prototype.hasOwnProperty.call(args,key)) {
      const value = args[key];
      if (value !== null && !['string','number','boolean'].includes(typeof value)) fail(400,'Argumentos inválidos.');
      payload[key] = value;
    }
  }
  if (name === 'gestionar_pin_admin_prestamos') {
    const id = Number(payload.p_usuario_destino_ref);
    if (!Number.isSafeInteger(id) || id <= 0) fail(400,'Administrador destino inválido.');
    const target = result(await db.from('identidades_portal').select('rol,activo').eq('id_usuario',id).maybeSingle(),
      'No se pudo verificar el administrador destino.');
    if (target?.rol !== 'admin' || !target.activo) fail(400,'El destino debe ser un administrador activo.');
    payload.p_usuario_destino_ref = String(id);
  }
  const res = await db.rpc(name, payload);
  if (res.error) fail(400, 'La operación fue rechazada. Verifica el PIN y los datos.');
  return res.data;
});
