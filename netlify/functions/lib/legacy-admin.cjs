const { createClient } = require('@supabase/supabase-js');
const url = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const reply = (statusCode, payload) => ({
  statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  body: JSON.stringify(payload ?? null)
});
function result(response, message) {
  if (response.error) fail(400, message || 'No se pudo completar la operación.');
  return response.data;
}
async function adminAction(event, fn) {
  try {
    if (event.httpMethod !== 'POST') fail(405, 'Método no permitido.');
    if (!event.body || event.body.length > 32768) fail(400, 'Solicitud inválida.');
    const match = /^Bearer (\S+)$/.exec(event.headers?.authorization || event.headers?.Authorization || '');
    if (!match) fail(401, 'Inicia sesión nuevamente.');
    const key = process.env.FONDO_LEGACY_SERVICE_ROLE_KEY;
    if (!key) fail(503, 'Falta la configuración segura del servidor.');
    const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const auth = await db.auth.getUser(match[1]);
    if (auth.error || !auth.data?.user?.id) fail(401, 'Sesión no válida.');
    const profile = await db.from('identidades_portal').select('id_usuario,rol,activo')
      .eq('auth_user_id', auth.data.user.id).maybeSingle();
    if (profile.error || profile.data?.rol !== 'admin' || profile.data?.activo !== true)
      fail(403, 'Se requiere un administrador activo.');
    let body;
    try { body = JSON.parse(event.body); } catch (_) { fail(400, 'JSON inválido.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Solicitud inválida.');
    return reply(200, await fn(db, profile.data, body));
  } catch (error) {
    // No registrar ni devolver contraseñas, PIN, claves ni JWT.
    return reply(error instanceof HttpError ? error.status : 500, {
      message: error instanceof HttpError ? error.message : 'Error de servidor. Intenta nuevamente.'
    });
  }
}
module.exports = { adminAction, fail, result };
