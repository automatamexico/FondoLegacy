// Reutiliza el helper administrativo existente, que verifica JWT y rol activo.
const { adminAction, fail } = require('./lib/legacy-admin.cjs');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money = /^\d{1,8}(\.\d{1,2})?$/;
const idValido = v => typeof v === 'string' && /^\d{1,10}$/.test(v) && Number(v)>0 && Number(v)<=2147483647;
const formaValida = v => v === null || ['Efectivo','Transferencia'].includes(v);
const fechaValida = v => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v.startsWith('0000')) return false;
  const d = new Date(v+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===v;
};
const keys=new Set(['solicitud','id_ahorro','id_socio','monto','fecha','forma_pago','monto_anterior','fecha_anterior','forma_anterior','motivo','pin']);

exports.handler = event => adminAction(event, async (db, profile, body) => {
  if (Object.keys(body).some(k=>!keys.has(k)) || Object.keys(body).length!==keys.size)
    fail(400,'Datos de la modificación inválidos.');
  const {solicitud,id_ahorro,id_socio,monto,fecha,forma_pago,monto_anterior,fecha_anterior,forma_anterior,motivo,pin}=body;
  if (typeof solicitud!=='string' || !uuid.test(solicitud) || !idValido(id_ahorro) || !idValido(id_socio) ||
    ![monto,monto_anterior].every(v=>typeof v==='string' && money.test(v) && Number(v)>0) ||
    !fechaValida(fecha) || !fechaValida(fecha_anterior) ||
    !formaValida(forma_pago) || !formaValida(forma_anterior) || (forma_anterior!==null && forma_pago===null) ||
    typeof motivo!=='string' || motivo.trim().length===0 || motivo.trim().length>1000)
    fail(400,'Revisa monto, fecha, forma de pago y motivo.');
  if (typeof pin!=='string'||!/^\d{6}$/.test(pin)) fail(400,'Captura tu PIN administrativo de seis dígitos.');
  const actor=String(profile.id_usuario);
  if (!/^\d+$/.test(actor)) fail(403,'Identidad administrativa inválida.');
  // La RPC privada valida el PIN y lo descarta antes de generar la auditoría.
  const r=await db.rpc('legacy_ahorros_editar',{
    p_solicitud:solicitud,p_actor:actor,p_id_ahorro:id_ahorro,p_id_socio:id_socio,p_monto:monto,
    p_fecha:fecha,p_forma:forma_pago,p_monto_anterior:monto_anterior,p_fecha_anterior:fecha_anterior,
    p_forma_anterior:forma_anterior,p_motivo:motivo.trim(),p_pin:pin
  });
  if(r.error){
    if(['55P03','40P01','40001'].includes(r.error.code)) fail(409,'Hay otra operación en curso. Reintenta con las mismas cifras.');
    if(r.error.code==='42501') fail(403,r.error.message==='Se requiere un administrador activo.' ? r.error.message : 'PIN administrativo incorrecto o no configurado, o acceso no autorizado.');
    if(r.error.code==='P0001') fail(400,r.error.message);
    // Una excepción inesperada no permite afirmar que la operación falló.
    fail(500,'No se pudo confirmar la modificación. Reintenta con la misma solicitud.');
  }
  if(!r.data || r.data.solicitud_id!==solicitud) fail(500,'No se pudo confirmar la modificación. Reintenta con la misma solicitud.');
  return r.data;
});
