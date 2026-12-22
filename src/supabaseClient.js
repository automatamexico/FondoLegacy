import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './lib/supabaseConfig';

// Single auth client for the entire portal. The public API key identifies
// the project; row access is authorized using the session JWT and RLS.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export async function authenticatedFetch(input, init = {}) {
  const url = new URL(
    typeof input === 'string' || input instanceof URL ? input : input.url,
    window.location.origin
  );
  // Never attach the session token to a different origin.
  if (url.origin !== new URL(SUPABASE_URL).origin) {
    return globalThis.fetch(input, init);
  }
  const { data, error } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (error || !token) {
    throw new Error('La sesión expiró. Vuelve a iniciar sesión.');
  }
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init.headers).forEach((value, name) => headers.set(name, value));
  const rpcPrefix = '/rest/v1/rpc/';
  if (url.pathname.startsWith(rpcPrefix)) {
    const rpcName = url.pathname.slice(rpcPrefix.length);
    if (String(init.method || 'GET').toUpperCase() !== 'POST') {
      throw new Error('Método administrativo no permitido.');
    }
    return globalThis.fetch('/.netlify/functions/legacy-admin-rpc', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: rpcName, args: JSON.parse(init.body || '{}') })
    });
  }
  headers.set('apikey', SUPABASE_ANON_KEY);
  headers.set('Authorization', `Bearer ${token}`);
  return globalThis.fetch(input, { ...init, headers, redirect: 'error' });
}

export async function getPortalIdentity(session) {
  if (!session?.user?.id) throw new Error('No existe una sesión válida.');
  const { data, error } = await supabase
    .from('identidades_portal')
    .select('id_usuario,id_socio,rol,activo')
    .eq('auth_user_id', session.user.id)
    .eq('activo', true)
    .maybeSingle();
  if (error || !data) {
    throw new Error('Tu cuenta no tiene una identidad habilitada en Fondo Legacy.');
  }
  if (!['admin','usuario'].includes(data.rol)) {
    throw new Error('Este rol requiere una migración de permisos antes de ingresar.');
  }
  if (data.rol === 'usuario' && !data.id_socio) {
    throw new Error('Tu cuenta no tiene un socio asociado.');
  }
  return {
    id: data.id_usuario,
    id_usuario: data.id_usuario,
    name: session.user.email,
    role: data.rol,
    rol: data.rol,
    id_socio: data.id_socio,
    email: session.user.email,
  };
}

export async function legacyAdminUser(payload) {
  const { data, error } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (error || !token) throw new Error('Vuelve a iniciar sesión.');
  const res = await globalThis.fetch('/.netlify/functions/legacy-admin-users', {
    method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
    body:JSON.stringify(payload)
  });
  const result = await res.json().catch(()=>null);
  if (!res.ok || !result) throw new Error(result?.message || 'No se pudo gestionar el acceso.');
  return result;
}
