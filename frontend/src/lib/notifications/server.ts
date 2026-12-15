// Solo servidor: buzón de la campana. Lectura y escritura con service role;
// la identidad siempre viene de la sesión verificada de quien llama.
import { serviceClient } from '@/lib/supabase/service';
import { sendPushToUser } from './push';
import type { AppNotification } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => serviceClient();

export interface NewNotification {
  kind: string;
  title: string;
  body?: string;
  url?: string;
  imageUrl?: string;
  /** Misma clave = mismo aviso: nunca se repite */
  key: string;
}

const clip = (s: string | undefined, n: number): string | null => (s ? s.slice(0, n) : null);

/**
 * Guarda avisos en el buzón (ignorando los repetidos) y devuelve los nuevos.
 * Con push = true manda además una notificación al móvil: una sola, que
 * resume todos los avisos nuevos, para no llenar la pantalla de bloqueo.
 */
export async function notifyUser(user: number, items: NewNotification[], push = true): Promise<number> {
  if (!items.length) return 0;
  const rows = items.map((n) => ({
    anilist_id: user,
    kind: n.kind,
    title: n.title.slice(0, 140),
    body: clip(n.body, 400),
    url: clip(n.url, 200),
    image_url: clip(n.imageUrl, 400),
    dedupe_key: n.key.slice(0, 200),
  }));
  const { data, error } = await db()
    .from('user_notifications')
    .upsert(rows, { onConflict: 'anilist_id,dedupe_key', ignoreDuplicates: true })
    .select('dedupe_key');
  if (error) {
    console.warn('[notificaciones] No se pudo guardar:', error.message);
    return 0;
  }
  const fresh = new Set(((data ?? []) as Array<{ dedupe_key: string }>).map((r) => r.dedupe_key));
  const created = items.filter((n) => fresh.has(n.key.slice(0, 200)));
  if (push && created.length) {
    const first = created[0]!;
    await sendPushToUser(
      user,
      created.length === 1
        ? { title: first.title, body: first.body, url: first.url ?? '/', image: first.imageUrl, tag: first.kind }
        : { title: `Tienes ${created.length} avisos nuevos`, body: created.slice(0, 4).map((n) => n.title).join(' · '), url: '/', tag: 'resumen' }
    ).catch(() => 0);
  }
  return created.length;
}

export async function getInbox(user: number): Promise<{ items: AppNotification[]; unread: number }> {
  const [{ data }, { count }] = await Promise.all([
    db().from('user_notifications').select('id, kind, title, body, url, image_url, created_at, read_at').eq('anilist_id', user).order('created_at', { ascending: false }).limit(30),
    db().from('user_notifications').select('id', { count: 'exact', head: true }).eq('anilist_id', user).is('read_at', null),
  ]);
  const items = ((data ?? []) as Array<Record<string, string | number | null>>).map((r) => ({
    id: Number(r.id),
    kind: String(r.kind),
    title: String(r.title),
    body: (r.body as string | null) ?? null,
    url: (r.url as string | null) ?? null,
    imageUrl: (r.image_url as string | null) ?? null,
    createdAt: String(r.created_at),
    read: r.read_at !== null,
  }));
  return { items, unread: count ?? 0 };
}

export async function unreadCount(user: number): Promise<number> {
  const { count } = await db().from('user_notifications').select('id', { count: 'exact', head: true }).eq('anilist_id', user).is('read_at', null);
  return count ?? 0;
}

export async function markAllRead(user: number): Promise<void> {
  await db().from('user_notifications').update({ read_at: new Date().toISOString() }).eq('anilist_id', user).is('read_at', null);
}

/**
 * Guarda qué series sigue el usuario (Viendo / Planeado) para avisarle de los
 * episodios. Solo escribe si algo ha cambiado.
 */
export async function syncWatchlist(user: number, entries: Array<{ mediaId: number; status: string }>): Promise<void> {
  const want = new Map<number, 'CURRENT' | 'PLANNING'>();
  for (const e of entries) {
    if (e.status === 'CURRENT' || e.status === 'REPEATING') want.set(e.mediaId, 'CURRENT');
    else if (e.status === 'PLANNING' && !want.has(e.mediaId)) want.set(e.mediaId, 'PLANNING');
  }
  const { data } = await db().from('notify_watchlist').select('anime_id, status').eq('anilist_id', user).limit(2000);
  const have = new Map<number, string>(((data ?? []) as Array<{ anime_id: number; status: string }>).map((r) => [r.anime_id, r.status]));
  const upserts = Array.from(want)
    .filter(([id, st]) => have.get(id) !== st)
    .slice(0, 1000)
    .map(([anime_id, status]) => ({ anilist_id: user, anime_id, status, updated_at: new Date().toISOString() }));
  const removed = Array.from(have.keys()).filter((id) => !want.has(id));
  if (upserts.length) await db().from('notify_watchlist').upsert(upserts, { onConflict: 'anilist_id,anime_id' });
  if (removed.length) await db().from('notify_watchlist').delete().eq('anilist_id', user).in('anime_id', removed.slice(0, 1000));
}

// ─── Suscripciones push de este dispositivo ───────────────────────────────────
const validEndpoint = (u: string): boolean => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && u.length <= 1000;
  } catch {
    return false;
  }
};

export async function savePushSubscription(user: number, sub: { endpoint: string; p256dh: string; auth: string }): Promise<boolean> {
  if (!validEndpoint(sub.endpoint) || !sub.p256dh || !sub.auth || sub.p256dh.length > 200 || sub.auth.length > 100) return false;
  const { error } = await db()
    .from('push_subscriptions')
    .upsert([{ anilist_id: user, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth, user_agent: null, updated_at: new Date().toISOString() }], { onConflict: 'endpoint' });
  return !error;
}

export async function removePushSubscription(user: number, endpoint: string): Promise<void> {
  await db().from('push_subscriptions').delete().eq('anilist_id', user).eq('endpoint', endpoint);
}
