const { adminAction, fail } = require('./lib/legacy-admin.cjs');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money = /^\d{1,13}(\.\d{1,2})?$/;
const keys = new Set(['solicitud','id_socio','monto','forma','nota','excepcion','ahorro_esperado','deuda_esperada','pin']);

exports.handler = event => adminAction(event, async (db, profile, body) => {
  if (Object.keys(body).some(k => !keys.has(k))) fail(400,'Campos no autorizados.');
  const {solicitud,id_socio,monto,forma,nota,excepcion,ahorro_esperado,deuda_esperada,pin}=body;
  const id=String(id_socio ?? '');
  if (typeof solicitud!=='string' || !uuid.test(solicitud) || !/^\d{1,15}$/.test(id) || Number(id)<=0 ||
      ![monto,ahorro_esperado,deuda_esperada].every(v=>typeof v==='string' && money.test(v)) ||
      Number(monto)<=0 || !['EFECTIVO','TRANSFERENCIA'].includes(forma) || typeof excepcion!=='boolean' ||
      (nota!==null && (typeof nota!=='string'||nota.length>1000))) fail(400,'Datos del retiro inválidos.');
  const actor=String(profile.id_usuario);
  if (!/^\d+$/.test(actor)) fail(403,'Identidad administrativa inválida.');
  if (excepcion) {
    if (typeof pin!=='string'||!/^\d{6}$/.test(pin)) fail(400,'Captura tu PIN administrativo de seis dígitos.');
    const verificacion=await db.rpc('validar_pin_prestamos',{p_usuario_ref:actor,p_pin:pin});
    if (verificacion.error||verificacion.data!==true) fail(403,'PIN administrativo incorrecto o no configurado.');
  } else if (pin!=null && pin!=='') fail(400,'El PIN solo se recibe para una excepción.');
  const r=await db.rpc('legacy_retiros_registrar',{
    p_solicitud:solicitud,p_actor:actor,p_id_socio:id,p_monto:monto,p_forma:forma,p_nota:nota,
    p_excepcion:excepcion,p_ahorro_esperado:ahorro_esperado,p_deuda_esperada:deuda_esperada
  });
  if (r.error) {
    if(r.error.code==='55P03'||r.error.code==='40P01'||r.error.code==='40001') fail(409,'Hay otra operación en curso. Reintenta con las mismas cifras.');
    fail(r.error.code==='42501'?403:400,r.error.code==='P0001'?r.error.message:'No se pudo registrar el retiro. Verifica los datos.');
  }
  if(!r.data) fail(500,'No se pudo confirmar el retiro. Reintenta con la misma solicitud.');
  return r.data;
});
