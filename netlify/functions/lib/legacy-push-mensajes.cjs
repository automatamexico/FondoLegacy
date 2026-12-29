const { credentials } = require('./legacy-fcm.cjs');

function mensaje(tipo, dias) {
  const tit = 'Fondo Legacy';

  const cuerpos = {
    ahorro: 'Se registró una aportación a tu ahorro. Consulta tu cuenta.',
    pago: 'Se registró un pago de tu préstamo. Consulta tu cuenta.',
    renovacion_pagada: 'El pago de la renovación de tu afiliación a Fondo Legacy se registró correctamente. ¡Gracias por seguir formando parte de nosotros!',
    afore: 'Se registró una aportación a tu AFORE. Consulta tu cuenta.'
  };

  if (cuerpos[tipo]) {
    return { title: tit, body: cuerpos[tipo] };
  }

  if (!Number.isInteger(dias) || dias < 0 || dias > 3) {
    throw new Error('Recordatorio inválido');
  }

  if (tipo === 'recordatorio_renovacion') {
    const textos = {
      3: 'La renovación de tu afiliación a Fondo Legacy vence en 3 días. Realiza el pago de tu renovación.',
      2: 'La renovación de tu afiliación a Fondo Legacy vence en 2 días. Realiza el pago de tu renovación.',
      1: 'La renovación de tu afiliación a Fondo Legacy vence mañana. Recuerda realizar tu pago.',
      0: 'Tu afiliación a Fondo Legacy vence hoy. Realiza el pago de tu renovación.'
    };

    return { title: tit, body: textos[dias] };
  }

  if (tipo !== 'recordatorio_pago') {
    throw new Error('Tipo inválido');
  }

  return {
    title: tit,
    body: 'Tu próximo pago' +
      (dias === 0 ? ' vence hoy.' :
       dias === 1 ? ' vence mañana.' :
       ` vence en ${dias} días.`) +
      ' Consulta tu cuenta.'
  };
}

async function enviar(token, tipo, dias, cred) {
  try {
    const c = cred || await credentials();

    const r = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(c.projectId)}/messages:send`,
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(6500),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${c.token}`
        },
        body: JSON.stringify({
          message: {
            token,
            notification: mensaje(tipo, dias),
            data: {
              open_url: 'https://www.fondolegacy.com/'
            },
            android: {
              priority: 'HIGH',
              ttl: tipo.startsWith('recordatorio_') ? '300s' : '3600s'
            }
          }
        })
      }
    );

    const body = await r.json().catch(() => null);

    if (r.ok) {
      return body?.name ? 'ACEPTADA' : 'INDETERMINADA';
    }

    if (
      Array.isArray(body?.error?.details) &&
      body.error.details.some(d => d?.errorCode === 'UNREGISTERED')
    ) {
      return 'UNREGISTERED';
    }

    if (body?.error && [429, 500, 503].includes(r.status)) {
      return 'REINTENTAR';
    }

    return body?.error ? 'RECHAZADA' : 'INDETERMINADA';

  } catch (_) {
    return 'INDETERMINADA';
  }
}

module.exports = { mensaje, enviar };
