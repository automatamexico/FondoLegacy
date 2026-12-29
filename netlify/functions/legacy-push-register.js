const { createClient } = require('@supabase/supabase-js');
const URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const reply = (statusCode, payload) => ({statusCode, headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}, body:JSON.stringify(payload)});

// The validated Auth identity, not the phone or a cached profile, determines the owner.
exports.handler = async (event) => {
  try {
    if (event.httpMethod !== 'POST') return reply(405,{message:'Método no permitido.'});
    const authorization = event.headers?.authorization || event.headers?.Authorization || '';
    const match = /^Bearer (\S+)$/.exec(authorization);
    if (!match) return reply(401,{message:'Sesión requerida.'});
    if (!event.body || event.body.length > 4096) return reply(400,{message:'Solicitud inválida.'});
    let body;
    try { body = JSON.parse(event.body); } catch (_) { return reply(400,{message:'JSON inválido.'}); }
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !['token','active'].includes(k)) ||
        typeof body.token !== 'string' || !/^[A-Za-z0-9_:.\-]{20,2048}$/.test(body.token) || typeof body.active !== 'boolean') {
      return reply(400,{message:'Solicitud de dispositivo inválida.'});
    }
    const key = process.env.FONDO_LEGACY_SERVICE_ROLE_KEY;
    if (!key) return reply(503,{message:'Servidor pendiente de configuración.'});
    const db = createClient(URL,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const auth = await db.auth.getUser(match[1]);
    if (auth.error || !auth.data?.user?.id) return reply(401,{message:'Sesión no válida.'});
    const profile = await db.from('identidades_portal').select('id_socio,rol,activo').eq('auth_user_id',auth.data.user.id).maybeSingle();
    if (profile.error) return reply(500,{message:'No se pudo verificar la identidad.'});
    if (profile.data?.rol !== 'usuario' || profile.data?.activo !== true || !Number.isSafeInteger(Number(profile.data?.id_socio)) || Number(profile.data?.id_socio) <= 0) {
      return reply(403,{message:'Se requiere un socio activo.'});
    }
    const id_socio = Number(profile.data.id_socio);
    const actualizado_en = new Date().toISOString();
    const res = body.active
      ? await db.from('dispositivos_push').upsert({token:body.token,id_socio,plataforma:'android',activo:true,actualizado_en},{onConflict:'token'})
      : await db.from('dispositivos_push').update({activo:false,actualizado_en}).eq('token',body.token).eq('id_socio',id_socio);
    if (res.error) return reply(500,{message:'No se pudo actualizar el dispositivo.'});
    return reply(200,{ok:true,active:body.active});
  } catch (_) {
    // Never log access JWT, Firebase registration tokens or secrets.
    return reply(500,{message:'No se pudo completar el registro.'});
  }
};
