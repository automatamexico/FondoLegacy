import { ProtectedImage, localInitialsAvatar } from './ProtectedAsset';
import { authenticatedFetch as fetch, supabase } from '../supabaseClient';
import React, { useEffect, useMemo, useState } from 'react';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

const headers = {
  'Content-Type': 'application/json',
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
};

const money = (value) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(value || 0));

const dateText = (value) => {
  if (!value) return 'Sin información';
  const raw = String(value).length <= 10 ? `${value}T00:00:00` : value;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return 'Sin información';
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
};

const avatarFallback = (socio) => {
  const name = `${socio?.nombre || ''} ${socio?.apellido_paterno || ''}`.trim() || 'Socio';
  return localInitialsAvatar(name);
};

const ProfileIcon = ({ name }) => {
  let shape;
  switch (name) {
    case 'person':
      shape = <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.7-3.4 3-5 7-5s6.3 1.6 7 5" /></>;
      break;
    case 'mail':
      shape = <><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>;
      break;
    case 'phone':
      shape = <path d="M7 3.8h3l1.4 4-2 1.6a15 15 0 0 0 5.2 5.2l1.6-2 4 1.4v3c0 1.1-.9 2-2 2A15.2 15.2 0 0 1 5 5.8c0-1.1.9-2 2-2Z" />;
      break;
    case 'map':
      shape = <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.2" /></>;
      break;
    case 'postal':
      shape = <><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" /><path d="m4.5 8 7.5 4 7.5-4M12 12v8.5" /></>;
      break;
    case 'calendar':
      shape = <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4m8-4v4M4 10h16" /></>;
      break;
    case 'member':
      shape = <><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.5-1.5 1.4-2 3-2s2.5.5 3 2m2-5h3m-3 3h3" /></>;
      break;
    case 'shield':
      shape = <><path d="M12 3 19 6v5c0 4.5-3 7.8-7 10-4-2.2-7-5.5-7-10V6l7-3Z" /><path d="m9 12 2 2 4-4" /></>;
    default:
      shape = <><circle cx="12" cy="12" r="8" /><path d="M12 8v8m-4-4h8" /></>;
  }

  return <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>;
};

const SocioPortalModule = ({ currentUser, onLogout }) => {
  const idSocio = currentUser?.id_socio;
  const [active, setActive] = useState('inicio');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [socio, setSocio] = useState(null);
  const [ahorros, setAhorros] = useState([]);
  const [prestamos, setPrestamos] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [afore, setAfore] = useState(null);
  const [aportacionesAfore, setAportacionesAfore] = useState([]);
  const [errorAfore, setErrorAfore] = useState('');

  useEffect(() => {
    const cargar = async () => {
      if (!idSocio) {
        setError('No se encontró el número de socio asociado a esta cuenta.');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setErrorAfore('');
        setAfore(null);
        setAportacionesAfore([]);
        const socioRes = await fetch(
          `${SUPABASE_URL}/rest/v1/socios?id_socio=eq.${idSocio}&select=*`,
          { headers }
        );
        const socioData = await socioRes.json();
        const socioActual = socioData?.[0] || null;
        setSocio(socioActual);

        const [ahorrosRes, prestamosRes] = await Promise.all([
          fetch(`${SUPABASE_URL}/rest/v1/ahorros?id_socio=eq.${idSocio}&select=*&order=fecha.desc`, { headers }),
          fetch(`${SUPABASE_URL}/rest/v1/prestamos?id_socio=eq.${idSocio}&select=*&order=id_prestamo.desc`, { headers }),
        ]);

        const ahorrosData = await ahorrosRes.json();
        const prestamosData = await prestamosRes.json();
        setAhorros(Array.isArray(ahorrosData) ? ahorrosData : []);
        setPrestamos(Array.isArray(prestamosData) ? prestamosData : []);

        const idsPrestamos = (prestamosData || []).map((p) => p.id_prestamo).filter(Boolean);
        if (idsPrestamos.length > 0) {
          const pagosRes = await fetch(
            `${SUPABASE_URL}/rest/v1/pagos_prestamos?id_prestamo=in.(${idsPrestamos.join(',')})&select=*&order=fecha_programada.desc`,
            { headers }
          );
          const pagosData = await pagosRes.json();
          setPagos(Array.isArray(pagosData) ? pagosData : []);
        } else {
          setPagos([]);
        }

        if (socioActual) {
          try {
            const {data:authData,error:authError} = await supabase.auth.getUser();
            const uid = authData?.user?.id;
            if (authError || !uid) throw new Error('No se pudo verificar la sesión.');
            const aforeRes = await fetch(
              `${SUPABASE_URL}/rest/v1/afore_afiliados?user_id=eq.${encodeURIComponent(uid)}&select=id_afiliado,estatus,foto_url`,
              { headers }
            );
            if (!aforeRes.ok) throw new Error('No se encontró la información de afiliación AFORE.');
            const aforeData = await aforeRes.json();
            const aforeActual = aforeData?.[0] || null;
            setAfore(aforeActual);

            if (aforeActual?.id_afiliado) {
              const aportacionesRes = await fetch(
                `${SUPABASE_URL}/rest/v1/ahorro_afore?id_afiliado=eq.${aforeActual.id_afiliado}&select=*&order=fecha_hora.desc`,
                { headers }
              );
              if (!aportacionesRes.ok) throw new Error('No se pudieron cargar las aportaciones AFORE.');
              const aportacionesData = await aportacionesRes.json();
              setAportacionesAfore(Array.isArray(aportacionesData) ? aportacionesData : []);
            }
          } catch (errorAforeCarga) {
            console.error('Error cargando la información AFORE del socio:', errorAforeCarga);
            setErrorAfore('No fue posible cargar el detalle de tus aportaciones AFORE.');
          }
        }
      } catch (e) {
        setError('No fue posible cargar tu información. Intenta nuevamente.');
      } finally {
        setLoading(false);
      }
    };

    cargar();
  }, [idSocio]);

  const saldoAhorro = useMemo(
    () => ahorros.reduce((sum, item) => sum + Number(item.ahorro_aportado || 0), 0),
    [ahorros]
  );

  const saldoAfore = useMemo(
    () => aportacionesAfore.reduce((sum, item) => sum + Number(item.ahorro_aportado || 0), 0),
    [aportacionesAfore]
  );

  const prestamosActivos = useMemo(
    () => prestamos.filter((p) => !['liquidado', 'cancelado'].includes(String(p.estatus || '').toLowerCase())),
    [prestamos]
  );

  const proximoPago = useMemo(() => {
    return pagos
      .filter((p) => String(p.estatus || '').toLowerCase() !== 'pagado')
      .sort((a, b) => String(a.fecha_programada || '').localeCompare(String(b.fecha_programada || '')))[0] || null;
  }, [pagos]);

  const ultimoAhorro = ahorros[0] || null;
  const ultimaAportacionAfore = aportacionesAfore[0] || null;
  const nombreCompleto = socio
    ? `${socio.nombre || ''} ${socio.apellido_paterno || ''} ${socio.apellido_materno || ''}`.replace(/\s+/g, ' ').trim()
    : currentUser?.name || 'Socio';

  const navItems = [
    { id: 'inicio', label: 'Inicio', icon: '⌂' },
    { id: 'ahorros', label: 'Ahorros', icon: '💰' },
    { id: 'prestamos', label: 'Préstamos', icon: '💳' },
    { id: 'pagos', label: 'Pagos', icon: '✓' },
    ...(afore ? [{ id: 'afore', label: 'AFORE', icon: '📈' }] : []),
    { id: 'perfil', label: 'Perfil', icon: '👤' },
  ];

  if (loading) {
    return <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-600">Cargando tu portal…</div>;
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-red-200 p-6 text-center max-w-md w-full">
          <p className="text-red-600 font-semibold">{error}</p>
          <button onClick={onLogout} className="mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white">Cerrar sesión</button>
        </div>
      </div>
    );
  }

  const Inicio = () => (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-teal-900 to-emerald-700 text-white p-5 md:p-8 shadow-xl">
        <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-white/10" />
        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-center gap-4">
            <ProtectedImage src={socio?.foto_url || avatarFallback(socio)} fallback={avatarFallback(socio)} alt="Socio" className="w-20 h-20 rounded-2xl object-cover border-2 border-white/40 shadow-lg" />
            <div>
              <p className="text-emerald-100 text-sm">Bienvenido a tu cuenta</p>
              <h1 className="text-2xl md:text-3xl font-bold">{nombreCompleto}</h1>
              <div className="mt-2 flex flex-wrap gap-2 text-sm">
                <span className="px-3 py-1 rounded-full bg-white/15">Socio #{socio?.id_socio}</span>
                <span className="px-3 py-1 rounded-full bg-white/15">Miembro desde {dateText(socio?.miembro_desde)}</span>
              </div>
            </div>
          </div>
          <div className="md:text-right">
            <p className="text-emerald-100 text-sm">Ahorro acumulado</p>
            <p className="text-3xl md:text-4xl font-extrabold">{money(saldoAhorro)}</p>
            <p className="text-emerald-100 text-xs mt-1">Saldo informativo de tu cuenta</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button onClick={() => setActive('ahorros')} className="text-left bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between"><span className="text-2xl">💰</span><span className="text-emerald-600">Ver →</span></div>
          <p className="mt-4 text-sm text-slate-500">Mi ahorro</p>
          <p className="text-2xl font-bold text-slate-900">{money(saldoAhorro)}</p>
          <p className="text-xs text-slate-500 mt-1">{ultimoAhorro?.compensacion_id?'Última compensación':'Última aportación'}: {ultimoAhorro ? money(ultimoAhorro.ahorro_aportado) : 'Sin movimientos'}</p>
        </button>

        <button onClick={() => setActive('prestamos')} className="text-left bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between"><span className="text-2xl">💳</span><span className="text-blue-600">Ver →</span></div>
          <p className="mt-4 text-sm text-slate-500">Préstamos activos</p>
          <p className="text-2xl font-bold text-slate-900">{prestamosActivos.length}</p>
          <p className="text-xs text-slate-500 mt-1">Consulta montos, plazos y estatus</p>
        </button>

        <button onClick={() => setActive('pagos')} className="text-left bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between"><span className="text-2xl">📅</span><span className="text-amber-600">Ver →</span></div>
          <p className="mt-4 text-sm text-slate-500">Próximo pago</p>
          <p className="text-2xl font-bold text-slate-900">{proximoPago ? money(proximoPago.monto_pago) : 'Sin pendientes'}</p>
          <p className="text-xs text-slate-500 mt-1">{proximoPago ? dateText(proximoPago.fecha_programada) : 'Tu cuenta está al corriente'}</p>
        </button>
      </div>

      {afore && (
        <button onClick={() => setActive('afore')} className="w-full text-left bg-gradient-to-r from-indigo-950 to-blue-800 text-white rounded-2xl p-5 shadow-lg">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-blue-200 text-sm">Mi AFORE · total acumulado</p>
              <p className="text-2xl font-bold mt-1">{errorAfore ? 'No disponible' : money(saldoAfore)}</p>
              <p className="text-blue-100 text-xs mt-1">
                {errorAfore
                  ? 'No se pudo consultar el historial AFORE'
                  : ultimaAportacionAfore
                  ? `Última aportación: ${dateText(ultimaAportacionAfore.fecha_hora || ultimaAportacionAfore.fecha)}`
                  : 'Aún no tienes aportaciones registradas'}
              </p>
            </div>
            <span className="text-2xl">→</span>
          </div>
        </button>
      )}
    </div>
  );
const MisAhorros = () => (
  <div className="space-y-4">
    <div>
      <h2 className="text-2xl font-bold text-slate-900">Mis ahorros</h2>
      <p className="text-slate-600">
        Consulta exclusivamente tus aportaciones y movimientos.
      </p>
    </div>

    <div className="bg-gradient-to-br from-emerald-900 to-emerald-600 text-white rounded-3xl p-6 shadow-lg">
      <p className="text-emerald-100 text-sm">Ahorro acumulado</p>
      <p className="text-3xl font-extrabold mt-1">
        {money(saldoAhorro)}
      </p>
      <p className="text-emerald-100 text-xs mt-2">
        Saldo correspondiente al socio #{idSocio}
      </p>
    </div>

    {ahorros.length === 0 ? (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-500">
        No tienes movimientos de ahorro registrados.
      </div>
    ) : (
      <div className="space-y-3">
        {ahorros.map((movimiento) => {
          const monto = Number(movimiento.ahorro_aportado || 0);
          const esRetiro = monto < 0 || movimiento.es_retiro;

          return (
            <div
              key={movimiento.id_ahorro}
              className="bg-white rounded-2xl border border-slate-200 p-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {movimiento.compensacion_id ? 'Compensación de ahorro a deuda' : esRetiro ? 'Retiro' : 'Aportación'}
                  </p>

                  <p
                    className={`text-xl font-bold ${
                      esRetiro ? 'text-red-600' : 'text-emerald-600'
                    }`}
                  >
                    {money(monto)}
                  </p>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    esRetiro
                      ? 'bg-red-100 text-red-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {movimiento.compensacion_id ? 'Compensación' : esRetiro ? 'Retiro' : 'Ahorro'}
                </span>
              </div>

              <div className="mt-4">
                <p className="text-xs text-slate-500">Fecha</p>
                <p className="font-medium text-slate-900">
                  {dateText(movimiento.fecha)}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
const MisPrestamos = () => (
  <div className="space-y-4">
    <div>
      <h2 className="text-2xl font-bold text-slate-900">Mis préstamos</h2>
      <p className="text-slate-600">
        Consulta únicamente los préstamos asociados a tu cuenta.
      </p>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <p className="text-sm text-slate-500">Préstamos activos</p>
        <p className="text-3xl font-bold text-blue-600 mt-1">
          {prestamosActivos.length}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <p className="text-sm text-slate-500">Próximo pago</p>
        <p className="text-2xl font-bold text-slate-900 mt-1">
          {proximoPago ? money(proximoPago.monto_pago) : 'Sin pendientes'}
        </p>

        {proximoPago && (
          <p className="text-xs text-slate-500 mt-1">
            {dateText(proximoPago.fecha_programada)}
          </p>
        )}
      </div>
    </div>

    {prestamos.length === 0 ? (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-500">
        No tienes préstamos registrados.
      </div>
    ) : (
      <div className="space-y-3">
        {prestamos.map((prestamo) => {
          const activo = !['liquidado', 'cancelado'].includes(
            String(prestamo.estatus || '').toLowerCase()
          );

          return (
            <div
              key={prestamo.id_prestamo}
              className="bg-white rounded-2xl border border-slate-200 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">
                    Préstamo #{prestamo.id_prestamo}
                  </p>

                  <p className="text-2xl font-bold text-slate-900">
                    {money(prestamo.monto_solicitado)}
                    {pagos.some(p=>String(p.id_prestamo)===String(prestamo.id_prestamo)&&p.compensacion_id)&&<span className="block text-xs font-normal text-slate-600 mt-1">Capital pendiente: {money(Math.max(0,Number(prestamo.monto_solicitado)-pagos.filter(p=>String(p.id_prestamo)===String(prestamo.id_prestamo)&&p.estatus==='pagado').reduce((a,p)=>a+Number(p.capital_pagado||0),0)))}</span>}
                  </p>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    activo
                      ? 'bg-blue-100 text-blue-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {activo ? 'Activo' : prestamo.estatus || 'Finalizado'}
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-slate-500">Número de plazos</p>
                  <p className="font-semibold text-slate-900">
                    {prestamo.numero_plazos || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-slate-500">Tipo de plazo</p>
                  <p className="font-semibold text-slate-900 capitalize">
                    {prestamo.tipo_plazo || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-slate-500">Interés</p>
                  <p className="font-semibold text-slate-900">
                    {prestamo.interes || 0}%
                  </p>
                </div>

                <div>
                  <p className="text-slate-500">Fecha de solicitud</p>
                  <p className="font-semibold text-slate-900">
                    {dateText(prestamo.fecha_solicitud)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
  const Pagos = () => (
    <div className="space-y-4">
      <div><h2 className="text-2xl font-bold text-slate-900">Mis pagos</h2><p className="text-slate-600">Historial y próximos pagos de tus préstamos.</p></div>
      {pagos.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-500">No tienes pagos registrados.</div>
      ) : (
        <div className="space-y-3">
          {pagos.map((p) => {
            const pagado = String(p.estatus || '').toLowerCase() === 'pagado';
            return (
              <div key={p.id_pago} className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-xs text-slate-500">{p.clase_pago==='abono_capital'?'Abono a capital':p.clase_pago==='abono_parcial'?'Abono parcial':'Pago #'+p.numero_pago}</p><p className="font-bold text-slate-900">{money(p.monto_pago)}</p></div>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${pagado ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{pagado ? (p.compensacion_id&&Number(p.monto_pago)===0?'Saldada por compensación':'Pagado') : 'Pendiente'}</span>
                </div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <div><p className="text-slate-500">Fecha programada</p><p className="font-medium">{dateText(p.fecha_programada)}</p></div>
                  <div><p className="text-slate-500">Fecha de pago</p><p className="font-medium">{p.fecha_pago ? dateText(p.fecha_pago) : '—'}</p></div>
                  <div><p className="text-slate-500">Forma de pago</p><p className="font-medium">{p.forma_pago || '—'}</p></div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const Perfil = () => {
    const campos = [
      { label: 'Número de socio', value: socio?.id_socio, icon: 'member' },
      { label: 'Nombre completo', value: nombreCompleto, icon: 'person' },
      { label: 'Correo', value: socio?.email, icon: 'mail' },
      { label: 'Teléfono', value: socio?.telefono, icon: 'phone' },
      { label: 'Dirección', value: socio?.direccion, icon: 'map' },
      { label: 'Código postal', value: socio?.cp, icon: 'postal' },
      { label: 'Fecha de nacimiento', value: dateText(socio?.fecha_nacimiento), icon: 'calendar' },
      { label: 'Miembro desde', value: dateText(socio?.miembro_desde), icon: 'calendar' },
      { label: 'Número de afiliado AFORE', value: afore?.id_afiliado || (errorAfore ? 'No disponible' : 'Sin afiliación'), icon: 'member' },
      { label: 'Estatus de afiliación AFORE', value: afore?.estatus || (errorAfore ? 'No disponible' : 'No asociada'), icon: 'shield' },
    ];
    const fotoPerfil = socio?.foto_url || afore?.foto_url || avatarFallback(socio);

    return (
      <div className="space-y-5">
        <section className="bg-white rounded-3xl border border-slate-200 p-6 text-center shadow-sm">
          <ProtectedImage
            src={fotoPerfil}
            fallback={avatarFallback(socio)}
            alt={`Foto de ${nombreCompleto}`}
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = avatarFallback(socio);
            }}
            className="w-24 h-24 mx-auto rounded-full object-cover border-4 border-emerald-100 shadow-md"
          />
          <h2 className="mt-3 text-2xl font-bold text-slate-900">Mi perfil</h2>
          <p className="text-slate-600">Información asociada a tu cuenta.</p>
        </section>

        <section className="bg-white rounded-3xl border border-slate-200 p-4 md:p-6 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {campos.map(({ label, value, icon }) => (
              <div key={label} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 min-w-0">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <ProfileIcon name={icon} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="font-semibold text-slate-900 break-words">{value || 'Sin información'}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  };

  const Afore = () => (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Mi AFORE</h2>
        <p className="text-slate-600">Consulta el total acumulado y las fechas de tus aportaciones.</p>
      </div>

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-blue-900 to-teal-700 p-6 text-white shadow-xl">
        <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10" />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <p className="text-blue-100 text-sm">Total acumulado en tu AFORE</p>
            <p className="mt-2 text-3xl md:text-4xl font-extrabold">{errorAfore ? 'No disponible' : money(saldoAfore)}</p>
            <p className="mt-2 text-sm text-blue-100">
              {aportacionesAfore.length} {aportacionesAfore.length === 1 ? 'aportación registrada' : 'aportaciones registradas'}
            </p>
          </div>
          <span className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center text-2xl shrink-0" aria-hidden="true">📈</span>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Historial de aportaciones</h3>
          <p className="text-sm text-slate-500">Fechas y montos registrados en tu cuenta.</p>
        </div>

        {errorAfore ? (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-amber-800 text-sm">{errorAfore}</div>
        ) : aportacionesAfore.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-500">
            Aún no tienes aportaciones AFORE registradas.
          </div>
        ) : (
          <div className="space-y-3">
            {aportacionesAfore.map((movimiento, index) => (
              <article
                key={movimiento.id_ahorro_afore || movimiento.id_ahorro || `${movimiento.id_afiliado}-${movimiento.fecha_hora}-${index}`}
                className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-10 h-10 shrink-0 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-xl" aria-hidden="true">💰</span>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">{movimiento.concepto || 'Aportación AFORE'}</p>
                      <p className="text-xl font-bold text-emerald-700">{money(movimiento.ahorro_aportado)}</p>
                      {movimiento.notas && <p className="text-sm text-slate-500 mt-1 break-words">{movimiento.notas}</p>}
                    </div>
                  </div>
                  <div className="sm:shrink-0 text-left sm:text-right">
                    <p className="text-xs text-slate-500">Fecha de aportación</p>
                    <p className="text-sm font-semibold text-slate-800">{dateText(movimiento.fecha_hora || movimiento.fecha)}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold">FL</div><div><p className="font-bold text-slate-900 leading-tight">Fondo Legacy</p><p className="text-xs text-slate-500">Portal del socio</p></div></div>
          <button onClick={onLogout} className="px-3 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100">Salir</button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto flex">
        <aside className="hidden md:block w-64 shrink-0 p-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-3 sticky top-20">
            {navItems.map((item) => <button key={item.id} onClick={() => setActive(item.id)} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left mb-1 ${active === item.id ? 'bg-emerald-50 text-emerald-800 font-semibold' : 'text-slate-600 hover:bg-slate-50'}`}><span>{item.icon}</span>{item.label}</button>)}
          </div>
        </aside>

        <main className="flex-1 min-w-0 p-4 md:p-6 pb-24 md:pb-8">
          {active === 'inicio' && <Inicio />}
         {active === 'ahorros' && <MisAhorros />}
{active === 'prestamos' && <MisPrestamos />}
          {active === 'pagos' && <Pagos />}
          {active === 'afore' && <Afore />}
          {active === 'perfil' && <Perfil />}
        </main>
      </div>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-2 py-2 shadow-2xl">
      <div
  className={`grid ${
    navItems.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
  } gap-1`}
>
          {navItems.map((item) => <button key={item.id} onClick={() => setActive(item.id)} className={`min-w-[64px] px-2 py-1 rounded-xl text-center ${active === item.id ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'}`}><span className="block text-lg">{item.icon}</span><span className="block text-[9px] leading-tight font-medium truncate">{item.label}</span></button>)}
        </div>
      </nav>
    </div>
  );
};

export default SocioPortalModule;
