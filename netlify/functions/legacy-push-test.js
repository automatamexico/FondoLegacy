const { adminAction, fail, result } = require('./lib/legacy-admin.cjs');
const { sendToken, credentials } = require('./lib/legacy-fcm.cjs');
exports.handler = event => adminAction(event,async(db,actor,body)=>{
  if(Object.keys(body).some(k=>k!=='id_socio'))fail(400,'Solicitud inválida.');
  const id=Number(body.id_socio);
  if(!Number.isSafeInteger(id)||id<=0)fail(400,'Selecciona un socio válido.');
  const identities=result(await db.from('identidades_portal').select('id_socio').eq('rol','usuario').eq('activo',true).eq('id_socio',id).limit(1));
  if(!identities?.length)fail(404,'El socio no tiene una identidad activa.');
  const row=result(await db.from('dispositivos_push').select('token,id_socio').eq('id_socio',id).eq('activo',true).order('actualizado_en',{ascending:false}).limit(3));
  if(!row?.length)return {ok:false,id_socio:id,dispositivos:0,aceptadas:0,fallidas:0,message:'No hay dispositivos activos para este socio.'};
  try{await credentials();}catch(e){fail(503,e?.message==='FCM_CONFIG'?'Falta la variable privada FONDO_LEGACY_FIREBASE_SERVICE_ACCOUNT o no es válida.':'Firebase no autorizó el envío. Revisa la cuenta de servicio.');}
  let accepted=0,failed=0,invalid=0,skipped=0;
  const codes=[];
  for(const device of row){
    const still=result(await db.from('dispositivos_push').select('token').eq('token',device.token).eq('id_socio',id).eq('activo',true).maybeSingle());
    if(!still){skipped++;continue;}
    try{
      const r=await sendToken(device.token);
      if(r.accepted){accepted++;continue;}
      failed++;codes.push(r.code);
      if(r.unregistered){
        const changed=await db.from('dispositivos_push').update({activo:false,actualizado_en:new Date().toISOString()}).eq('token',device.token).eq('id_socio',id).eq('activo',true);
        if(!changed.error)invalid++;
      }
    }catch(_){failed++;codes.push('FCM_CONEXION');}
  }
  return {ok:accepted>0,id_socio:id,dispositivos:row.length,aceptadas:accepted,fallidas:failed,inactivadas:invalid,omitidas:skipped,codigos:[...new Set(codes)],message:accepted?'Firebase aceptó el envío. Confirma que apareció en Android.':'No se aceptó el envío.'};
});
