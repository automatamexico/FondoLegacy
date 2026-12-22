import React, { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { SUPABASE_URL } from '../lib/supabaseConfig';

const privateBuckets = new Set(['fondo-documentos','fotos-socios','documentos-socios',
  'avales-y-varios','Fotos-Afiliados','Beneficiarios-Afore','beneficiarios_fondo',
  'documentos-identidad-socios','documentos-prestamos']);
const emptyAvatar = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="16" fill="#e2e8f0"/><circle cx="48" cy="36" r="17" fill="#94a3b8"/><path d="M17 85c1-20 13-31 31-31s30 11 31 31" fill="#94a3b8"/></svg>'
);
function privatePath(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    const u = new URL(value, window.location.origin);
    if (u.origin !== new URL(SUPABASE_URL).origin) return null;
    const prefix = '/storage/v1/object/public/';
    if (!u.pathname.startsWith(prefix)) return null;
    const rest = u.pathname.slice(prefix.length);
    const sep = rest.indexOf('/');
    if (sep < 0) return null;
    const bucket = decodeURIComponent(rest.slice(0,sep));
    if (!privateBuckets.has(bucket)) return null;
    return {bucket, path:decodeURIComponent(rest.slice(sep+1))};
  } catch (_) { return null; }
}
// Las referencias históricas se conservan en DB; sólo la URL de lectura es temporal.
export async function resolveProtectedAsset(value, download = false) {
  const path = privatePath(value);
  if (!path) return value || '';
  const { data, error } = await supabase.storage.from(path.bucket)
    .createSignedUrl(path.path, 300, download ? { download:true } : undefined);
  if (error || !data?.signedUrl) throw new Error('No tienes acceso a este archivo o ya no existe.');
  return data.signedUrl;
}
function useProtectedAsset(value,download=false) {
  const needsSign = !!privatePath(value);
  const [signed,setSigned] = useState({source:null,url:''});
  useEffect(() => {
    if (!needsSign) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const url = await resolveProtectedAsset(value,download);
        if (active) setSigned({source:value,url});
      } catch (_) {
        if (active) setSigned({source:value,url:''});
      }
    };
    void refresh();
    const timer = setInterval(refresh,240000);
    return () => {active=false;clearInterval(timer);};
  },[value,download,needsSign]);
  return needsSign ? (signed.source===value?signed.url:'') : (value||'');
}
export function ProtectedImage({src, fallback=emptyAvatar,onError,...props}) {
  const url = useProtectedAsset(src);
  return <img {...props} src={url||fallback} onError={(e)=>{
    if (e.currentTarget.src!==fallback) e.currentTarget.src=fallback;
    if (onError && !privatePath(src)) onError(e);
  }}/>;
}
export function ProtectedLink({href,download,onClick,children,...props}) {
  const url = useProtectedAsset(href,Boolean(download));
  return <a {...props} href={url||undefined} download={download}
    aria-disabled={!url} onClick={(e)=>{
      if (!url) {e.preventDefault();e.stopPropagation();return;}
      if (onClick) onClick(e);
    }}>{children}</a>;
}
export function ProtectedFrame({src,className,...props}) {
  const url = useProtectedAsset(src);
  if (!url) return <div className={className}>Archivo no disponible o sin permiso de lectura.</div>;
  return <iframe {...props} className={className} src={url}/>;
}
export async function openProtectedAsset(value) {
  const tab = window.open('about:blank','_blank');
  if (!tab) {window.alert('Activa las ventanas emergentes para abrir el archivo.');return;}
  tab.opener = null;
  try {tab.location.replace(await resolveProtectedAsset(value));}
  catch (_) {tab.close();window.alert('No se pudo abrir el archivo.');}
}

export function localInitialsAvatar(name, color='0f766e') {
  const initials = String(name || 'Socio').trim().split(/\s+/).slice(0,2)
    .map(part=>part[0] || '').join('').toUpperCase().replace(/[^\p{L}\p{N}]/gu,'');
  const safeColor = /^[a-fA-F0-9]{6}$/.test(color) ? color : '0f766e';
  return 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" fill="#${safeColor}"/><text x="80" y="90" font-family="Arial,sans-serif" font-size="55" text-anchor="middle" fill="white">${initials || 'S'}</text></svg>`
  );
}
