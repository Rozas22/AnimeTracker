// Solo servidor: envío de Web Push. Las claves VAPID salen SOLO de variables
// de entorno; sin ellas no se envía nada (la campana sigue funcionando).
import webpush from 'web-push';
import { serviceClient } from '@/lib/supabase/service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => serviceClient();

export interface PushPayload {
  title: string;
  body?: string;
  url?: string;
  image?: string;
  tag?: string;
}

let configured: boolean | null = null;

/** true si hay claves VAPID y se han cargado bien */
/** Clave pública VAPID leída en el servidor (no depende de la compilación). */
export function vapidPublicKey(): string {
  return (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '').trim().replace(/^["']+|["']+$/g, '');
}

const vapidPrivateKey = (): string => (process.env.VAPID_PRIVATE_KEY || '').trim().replace(/^["']+|["']+$/g, '');

export function pushReady(): boolean {
  if (configured !== null) return configured;
  const pub = vapidPublicKey();
  const priv = vapidPrivateKey();
  if (!pub || !priv) return (configured = false);
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://www.kuramatracker.com', pub, priv);
    configured = true;
  } catch (e) {
    console.warn('[push] Claves VAPID no válidas:', (e as Error).message);
    configured = false;
  }
  return configured;
}

/**
 * Envía el aviso a todos los dispositivos del usuario. Las suscripciones que
 * el navegador ya ha dado de baja (404/410) se borran. Devuelve cuántos llegaron.
 */
export async function sendPushToUser(user: number, payload: PushPayload): Promise<number> {
  if (!pushReady()) return 0;
  const { data: subs } = await db().from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('anilist_id', user).limit(10);
  if (!subs?.length) return 0;
  const body = JSON.stringify(payload);
  let sent = 0;
  const gone: string[] = [];
  await Promise.all(
    (subs as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 12, urgency: 'normal' });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410 || code === 403) gone.push(s.id);
        else console.warn('[push] Envío fallido:', code ?? (e as Error).message);
      }
    })
  );
  if (gone.length) await db().from('push_subscriptions').delete().in('id', gone);
  return sent;
}
