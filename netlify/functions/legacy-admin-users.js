const { adminAction, fail, result } = require('./lib/legacy-admin.cjs');
const id = (v) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n <= 0) fail(400, 'Identificador inválido.');
  return n;
};
const email = (v) => {
  const s = String(v || '').trim().toLowerCase();
  if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(400,'Correo inválido.');
  return s;
};
const password = (v, required) => {
  const s = typeof v === 'string' ? v : '';
  if ((required || s) && (s.length < 10 || s.length > 128)) fail(400,'Utiliza una contraseña de 10 a 128 caracteres.');
  return s;
};
const cleanText = (v,max=200) => String(v ?? '').trim().slice(0,max);
const columns = 'id_usuario,nombre,usuario,email,rol,id_socio,activo';
const getUser = async (db,n) => result(await db.from('usuarios_sistema').select(columns).eq('id_usuario',n).maybeSingle(),
  'No se pudo consultar el usuario.');
const getIdentity = async (db,n) => result(await db.from('identidades_portal').select('auth_user_id,id_usuario,id_socio,rol,activo').eq('id_usuario',n).maybeSingle(),
  'No se pudo verificar la identidad.');
const getMember = async (db,n) => {
  const s = result(await db.from('socios').select('id_socio,nombre,apellido_paterno,apellido_materno,email,estatus').eq('id_socio',n).maybeSingle(),
    'No se pudo verificar el socio.');
  if (!s) fail(400,'El socio no existe.');
  return s;
};
async function getMemberIdentity(db, socioId) {
  const identity = result(await db.from('identidades_portal')
    .select('auth_user_id,id_usuario,id_socio,rol,activo')
    .eq('id_socio',socioId).eq('rol','usuario').maybeSingle(),
    'No se pudo consultar la identidad del socio.');
  return identity;
}
async function getAfore(db, identity) {
  if (!identity) return null;
  return result(await db.from('afore_afiliados').select('id_afiliado')
    .eq('user_id',identity.auth_user_id).maybeSingle(),'No se pudo consultar la afiliación AFORE.');
}
async function syncAfore(db, socioId) {
  const identity = await getMemberIdentity(db,socioId);
  if (!identity) fail(409,'El socio debe tener acceso al portal antes de afiliarse al AFORE.');
  const existing = await getAfore(db,identity);
  if (existing) return {linked:true,id_afiliado:existing.id_afiliado};
  const s = result(await db.from('socios')
    .select('id_socio,nombre,apellido_paterno,apellido_materno,email,telefono,direccion,cp,fecha_nacimiento,miembro_desde,estatus,foto_url')
    .eq('id_socio',socioId).single(),'No se pudo consultar el perfil del socio.');
  const registeredEmail = email(s.email);
  const auth = await db.auth.admin.getUserById(identity.auth_user_id);
  if (auth.error || !auth.data?.user || email(auth.data.user.email)!==registeredEmail)
    fail(409,'Verifica que el correo del socio coincida con su acceso al portal.');
  const matches = result(await db.from('afore_afiliados').select('id_afiliado')
    .ilike('email',registeredEmail.replace(/[\\%_]/g,'\\$&')).limit(1),
    'No se pudo verificar si ya existe una afiliación.');
  if (matches.length) fail(409,'Ya hay una afiliación AFORE con este correo. Revisa su vínculo antes de crear otra.');
  const payload = {
    user_id:identity.auth_user_id,
    nombre:s.nombre, apellido_paterno:s.apellido_paterno, apellido_materno:s.apellido_materno,
    email:registeredEmail,
    telefono:s.telefono, direccion:s.direccion, cp:s.cp,
    fecha_nacimiento:s.fecha_nacimiento,
    miembro_desde:String(s.miembro_desde || new Date().toISOString()).slice(0,10),
    estatus:s.estatus===false?'inactivo':'activo',
    es_referido:false, nombre_referido:'Nuevo', foto_url:s.foto_url || null,
    'contraseña':'AUTH_MANAGED'
  };
  const inserted = await db.from('afore_afiliados').insert(payload).select('id_afiliado').single();
  if (inserted.error) {
    // Concurrent retry must not duplicate the account. The UNIQUE index enforces this.
    const retry = await getAfore(db,identity);
    if (retry) return {linked:true,id_afiliado:retry.id_afiliado};
    fail(400,'No se pudo registrar la afiliación AFORE. El socio ya está guardado; vuelve a editarlo.');
  }
  return {linked:true,id_afiliado:inserted.data.id_afiliado};
}
async function upsert(db, actor, incoming, target) {
  const role = incoming.rol;
  if (!['admin','usuario'].includes(role)) fail(400, 'En esta etapa sólo se admiten administrador y socio.');
  const e = email(incoming.email);
  const memberId = role === 'usuario' ? id(incoming.id_socio) : null;
  if (memberId) {
    const s = await getMember(db,memberId);
    if (email(s.email)!==e) fail(400,'El correo del acceso debe coincidir con el correo registrado del socio.');
    const existing = result(await db.from('usuarios_sistema').select('id_usuario').eq('id_socio',memberId),'No se pudo verificar el socio.');
    if (existing.some(x=>x.id_usuario !== target?.id_usuario)) fail(409,'Ese socio ya tiene una cuenta.');
  }
  const payload = { nombre:cleanText(incoming.nombre) || null, usuario:cleanText(incoming.usuario || e.split('@')[0],100),
    email:e, rol:role, id_socio:memberId, activo:incoming.activo===true, contrasena:'AUTH_MANAGED' };
  const pass = password(incoming.contrasena || incoming.password,!target);
  if (!target) {
    // Un administrador efectúa la comprobación de correo fuera del sistema antes de alta.
    const created = await db.auth.admin.createUser({ email:e, password:pass, email_confirm:true });
    if (created.error || !created.data?.user?.id) fail(400,'No se pudo crear el acceso en Auth. Verifica que el correo no esté registrado.');
    const uid = created.data.user.id;
    let legacyId = null;
    try {
      const row = result(await db.from('usuarios_sistema').insert(payload).select(columns).single(),'No se pudo registrar el perfil.');
      legacyId = row.id_usuario;
      result(await db.from('identidades_portal').insert({auth_user_id:uid,id_usuario:legacyId,id_socio:memberId,rol:role,activo:payload.activo}),
        'No se pudo vincular la nueva identidad.');
      return row;
    } catch (err) {
      // Si falla el alta, retirar lo creado. Si falla la compensación, no existe
      // una identidad activa utilizable; no vincular ciegamente por email.
      if (legacyId) await db.from('identidades_portal').delete().eq('id_usuario',legacyId);
      if (legacyId) await db.from('usuarios_sistema').delete().eq('id_usuario',legacyId);
      await db.auth.admin.deleteUser(uid);
      throw err;
    }
  }
  if (target.id_usuario === 999 || target.id_usuario === actor.id_usuario)
    fail(400,'La cuenta administradora principal se gestiona desde Supabase Auth.');
  const identity = await getIdentity(db,target.id_usuario);
  if (!identity) fail(409,'La identidad aún no está vinculada. Revisa el registro en Supabase.');
  // No reasignar un UID a otro socio ni promover una identidad sin un flujo específico.
  if (identity.rol!==role || identity.id_socio!==memberId)
    fail(400,'No se puede cambiar el rol ni el socio de una identidad existente en esta etapa.');
  // Fail-closed: mientras se actualizan credenciales, el acceso está suspendido.
  result(await db.from('identidades_portal').update({activo:false}).eq('id_usuario',target.id_usuario),
    'No se pudo suspender temporalmente el acceso.');
  try {
    const attrs = {};
    if (e!==email(target.email)) { attrs.email=e; attrs.email_confirm=true; }
    if (pass) attrs.password=pass;
    if (Object.keys(attrs).length) {
      const changed = await db.auth.admin.updateUserById(identity.auth_user_id,attrs);
      if (changed.error) fail(400,'No se pudo actualizar la credencial de Auth.');
    }
    const row = result(await db.from('usuarios_sistema').update(payload).eq('id_usuario',target.id_usuario).select(columns).single(),
      'No se pudo actualizar el perfil.');
    result(await db.from('identidades_portal').update({activo:payload.activo}).eq('id_usuario',target.id_usuario),
      'No se pudo reactivar el acceso.');
    return row;
  } catch (_) {
    fail(409,'No se completó la actualización; la cuenta quedó desactivada por seguridad. Revisa Auth y el perfil.');
  }
}
exports.handler = (event) => adminAction(event, async (db,actor,body) => {
  if (body.action==='afore_status' || body.action==='sync_afore') {
    const socioId = id(body.id_socio);
    if (body.action==='sync_afore') return await syncAfore(db,socioId);
    const identity = await getMemberIdentity(db,socioId);
    const record = await getAfore(db,identity);
    return {linked:Boolean(record),id_afiliado:record?.id_afiliado || null};
  }
  if (body.action==='reset_password') {
    const target = await getUser(db,id(body.id_usuario));
    if (!target || target.rol!=='usuario' || target.id_usuario===999 || target.id_usuario===actor.id_usuario)
      fail(403,'Sólo se permite restablecer el acceso de un socio.');
    const identity = await getIdentity(db,target.id_usuario);
    if (!identity || identity.rol!=='usuario' || identity.id_socio!==target.id_socio)
      fail(409,'No se pudo comprobar la identidad del socio.');
    const pass = password(body.password,true);
    if (!pass || pass==='AUTH_MANAGED') fail(400,'Introduce una nueva contraseña válida.');
    if (typeof body.pin!=='string' || !/^\d{6}$/.test(body.pin)) fail(400,'Introduce tu PIN administrativo de 6 dígitos.');
    const valid = await db.rpc('validar_pin_prestamos',{p_usuario_ref:String(actor.id_usuario),p_pin:body.pin});
    if (valid.error || valid.data!==true) fail(403,'PIN administrativo incorrecto.');
    const changed = await db.auth.admin.updateUserById(identity.auth_user_id,{password:pass});
    if (changed.error) fail(400,'No se pudo restablecer el acceso en Auth.');
    return {ok:true}; // Never return or store the new password in application tables.
  }
  if (body.action==='save') {
    if (!body.user || typeof body.user!=='object' || Array.isArray(body.user)) fail(400,'Datos de usuario inválidos.');
    const target = body.id_usuario == null ? null : await getUser(db,id(body.id_usuario));
    if (body.id_usuario!=null && !target) fail(404,'No existe el usuario.');
    return await upsert(db,actor,body.user,target);
  }
  if (body.action==='sync_member') {
    const s = await getMember(db,id(body.id_socio));
    const rows = result(await db.from('usuarios_sistema').select(columns).eq('id_socio',s.id_socio),'No se pudo verificar la cuenta del socio.');
    if (rows.length>1) fail(409,'El socio tiene más de una cuenta; requiere revisión.');
    const target = rows[0] || null;
    if (target && target.rol !== 'usuario') fail(409,'El socio ya está asociado a otra clase de cuenta.');
    const name = [s.nombre,s.apellido_paterno,s.apellido_materno].filter(Boolean).join(' ');
    return await upsert(db,actor,{nombre:name,usuario:target?.usuario || email(s.email).split('@')[0],
      email:s.email,rol:'usuario',id_socio:s.id_socio,activo:s.estatus!==false && (!target || target.activo===true),contrasena:body.password},target);
  }
  if (body.action==='disable') {
    const target = await getUser(db,id(body.id_usuario));
    if (!target) fail(404,'No existe el usuario.');
    if (target.id_usuario===999 || target.id_usuario===actor.id_usuario) fail(400,'No puedes desactivar la cuenta administradora principal.');
    result(await db.from('identidades_portal').update({activo:false}).eq('id_usuario',target.id_usuario),'No se pudo desactivar la identidad.');
    result(await db.from('usuarios_sistema').update({activo:false}).eq('id_usuario',target.id_usuario),'No se pudo actualizar el perfil.');
    if (target.id_socio) await db.from('dispositivos_push').update({activo:false}).eq('id_socio',target.id_socio);
    return {ok:true};
  }
  fail(400,'Operación no reconocida.');
});
