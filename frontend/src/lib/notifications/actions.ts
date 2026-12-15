'use server';

// Acciones de la campana y del aviso en el móvil. La identidad sale siempre de
// la sesión verificada; el navegador nunca dice quién es.
import { getVerifiedAniListId } from '@/lib/session-server';
import { getInbox, markAllRead, removePushSubscription, savePushSubscription, unreadCount } from './server';
import { pushReady, sendPushToUser, vapidPublicKey } from './push';
import type { AppNotification } from './types';

export async function getUnreadCountAction(): Promise<number> {
  const me = await getVerifiedAniListId();
  return me ? unreadCount(me).catch(() => 0) : 0;
}

export async function getInboxAction(): Promise<{ items: AppNotification[]; unread: number }> {
  const me = await getVerifiedAniListId();
  if (!me) return { items: [], unread: 0 };
  return getInbox(me).catch(() => ({ items: [], unread: 0 }));
}

export async function markAllReadAction(): Promise<void> {
  const me = await getVerifiedAniListId();
  if (me) await markAllRead(me).catch(() => undefined);
}

export async function savePushSubscriptionAction(sub: { endpoint: string; p256dh: string; auth: string }): Promise<{ ok: boolean; error?: string }> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: 'Entra con tu cuenta para activar los avisos.' };
  const ok = await savePushSubscription(me, sub).catch(() => false);
  return ok ? { ok } : { ok, error: 'No se pudo guardar este dispositivo. Inténtalo de nuevo.' };
}

export async function removePushSubscriptionAction(endpoint: string): Promise<void> {
  const me = await getVerifiedAniListId();
  if (me && typeof endpoint === 'string') await removePushSubscription(me, endpoint).catch(() => undefined);
}

/** Manda una notificación de prueba a tus dispositivos */
export async function sendTestPushAction(): Promise<{ ok: boolean; error?: string }> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: 'Entra con tu cuenta.' };
  if (!pushReady()) return { ok: false, error: 'Las notificaciones push no están configuradas en el servidor.' };
  const sent = await sendPushToUser(me, { title: 'KuramaTracker', body: '¡Listo! Así te llegarán los avisos de tus series.', url: '/', tag: 'prueba' }).catch(() => 0);
  return sent > 0 ? { ok: true } : { ok: false, error: 'No ha llegado a ningún dispositivo. Desactiva y vuelve a activar los avisos.' };
}

/**
 * Configuración de push para este navegador. Se lee en el servidor en cada
 * visita, así que no hace falta recompilar para que la clave pública llegue.
 * missing dice qué variable falta en Vercel (sin enseñar ningún valor).
 */
export async function getPushConfigAction(): Promise<{ publicKey: string; missing: string[] }> {
  const publicKey = vapidPublicKey();
  const missing: string[] = [];
  if (!publicKey) missing.push('NEXT_PUBLIC_VAPID_PUBLIC_KEY');
  if (!process.env.VAPID_PRIVATE_KEY) missing.push('VAPID_PRIVATE_KEY');
  if (!missing.length && !pushReady()) missing.push('VAPID (las dos claves no forman pareja)');
  return { publicKey: missing.length ? '' : publicKey, missing };
}
