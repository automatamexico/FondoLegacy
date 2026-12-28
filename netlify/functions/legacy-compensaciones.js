const {adminAction,fail}=require('./lib/legacy-admin.cjs');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const keys=['id','id_socio','id_prestamo','modo','monto','puntos','firma','motivo','autorizacion','consentimiento','pin'];
const cats=['sobres','gastos_generales','inversiones','sueldos'];
exports.handler=event=>adminAction(event,async(db,profile,b)=>{
 if(Object.keys(b).some(k=>!keys.includes(k))||keys.some(k=>!(k in b)))fail(400,'Datos de compensación incompletos.');
 const {id,id_socio,id_prestamo,modo,monto,puntos,firma,motivo,autorizacion,consentimiento,pin}=b;
 const entero=v=> /^\d{1,10}$/.test(String(v))&&Number(v)>0&&Number(v)<=2147483647;
 if(typeof id!=='string'||!uuid.test(id)||!entero(id_socio)||!entero(id_prestamo)||
   !['cuotas','capital'].includes(modo)||typeof monto!=='string'||!/^\d{1,8}(\.\d{1,2})?$/.test(monto)||Number(monto)<=0||
   typeof firma!=='string'||! /^[a-f0-9]{32}$/.test(firma)||typeof motivo!=='string'||motivo.trim().length<3||motivo.length>500||
   typeof autorizacion!=='string'||(autorizacion.trim().length>0&&autorizacion.trim().length<3)||autorizacion.length>250||
   !puntos||Array.isArray(puntos)||typeof puntos!=='object'||Object.keys(puntos).length!==4||
   cats.some(k=>!Number.isInteger(puntos[k])||puntos[k]<0||puntos[k]>10000)||cats.reduce((s,k)=>s+puntos[k],0)>10000||
   (modo==='capital'&&cats.some(k=>puntos[k]!==0)))fail(400,'Datos de compensación inválidos.');
 if(consentimiento!==true)fail(400,'Confirma la autorización del socio.');
 if(typeof pin!=='string'||!/^\d{6}$/.test(pin))fail(400,'Captura el PIN administrativo de seis dígitos.');
 const actor=String(profile.id_usuario);
 const ver=await db.rpc('validar_pin_prestamos',{p_usuario_ref:actor,p_pin:pin});
 if(ver.error||ver.data!==true)fail(403,'PIN administrativo incorrecto o no configurado.');
 const r=await db.rpc('legacy_comp_registrar_folio',{p_id:id,p_actor:actor,p_socio:String(id_socio),p_prestamo:String(id_prestamo),
  p_modo:modo,p_monto:monto,p_puntos:puntos,p_firma:firma,p_motivo:motivo,p_autorizacion:autorizacion,p_confirmacion:consentimiento});
 if(r.error){
  if(['55P03','40P01','40001'].includes(r.error.code)) fail(409,'Otra operación está en curso. Reintenta con la misma solicitud.');
  fail(r.error.code==='42501'?403:400,r.error.code==='P0001'?r.error.message:'No se pudo registrar la compensación. Revisa los datos.');
 }
 if(!r.data?.folio)fail(500,'No fue posible confirmar el registro. Reintenta con la misma solicitud.');
 return r.data;
});
