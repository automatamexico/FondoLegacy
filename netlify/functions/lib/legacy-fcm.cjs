const { createSign } = require('node:crypto');
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const b64 = value => Buffer.from(value).toString('base64url');
let cache;
function configuration() {
  let c;
  try { c = JSON.parse(process.env.FONDO_LEGACY_FIREBASE_SERVICE_ACCOUNT || ''); } catch (_) { throw new Error('FCM_CONFIG'); }
  if (c.type !== 'service_account' || !/^[a-z0-9][a-z0-9-]{3,62}$/.test(c.project_id || '') ||
      typeof c.client_email !== 'string' || !c.client_email.endsWith('.gserviceaccount.com') ||
      typeof c.private_key !== 'string' || !c.private_key.includes('PRIVATE KEY')) throw new Error('FCM_CONFIG');
  return c;
}
async function request(url, options) {
  const response = await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
  let body;
  try { body=await response.json(); } catch (_) { body={}; }
  return {ok:response.ok,status:response.status,body};
}
async function credentials() {
  const c=configuration();
  if (cache?.projectId===c.project_id && cache?.email===c.client_email && cache?.keyId===c.private_key_id && Date.now()<cache.until) return cache;
  const now=Math.floor(Date.now()/1000);
  const header={alg:'RS256',typ:'JWT'};
  if(c.private_key_id)header.kid=c.private_key_id;
  const signingInput=b64(JSON.stringify(header))+'.'+b64(JSON.stringify({iss:c.client_email,scope:SCOPE,aud:TOKEN_URL,iat:now,exp:now+3600}));
  const signature=createSign('RSA-SHA256').update(signingInput).end().sign(c.private_key).toString('base64url');
  const r=await request(TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:signingInput+'.'+signature})});
  if(!r.ok||typeof r.body.access_token!=='string')throw new Error('FCM_AUTH');
  const expires=Number(r.body.expires_in);
  cache={projectId:c.project_id,email:c.client_email,keyId:c.private_key_id,token:r.body.access_token,until:Date.now()+Math.max(0,(Number.isFinite(expires)?expires-60:0))*1000};
  return cache;
}
async function sendToken(token) {
  const c=await credentials();
  const r=await request(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(c.projectId)}/messages:send`,{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${c.token}`},body:JSON.stringify({message:{token,notification:{title:'Fondo Legacy',body:'Notificación de prueba recibida correctamente.'},data:{open_url:'https://www.fondolegacy.com/'},android:{priority:'HIGH',ttl:'60s'}}})
  });
  if(r.ok && typeof r.body.name==='string')return {accepted:true};
  const unregistered=Array.isArray(r.body?.error?.details)&&r.body.error.details.some(d=>d?.errorCode==='UNREGISTERED');
  if(unregistered)return {accepted:false,unregistered:true,code:'UNREGISTERED'};
  if(r.status===401)cache=undefined;
  const code=[400,401,403,404,429,500,503].includes(r.status)?`FCM_HTTP_${r.status}`:'FCM_ERROR';
  return {accepted:false,code};
}
module.exports={sendToken,credentials};
