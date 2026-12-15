// Solo servidor: avisos diarios de episodios de las series que sigue cada usuario.
import { serviceClient } from '@/lib/supabase/service';
import { notifyUser, type NewNotification } from './server';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => serviceClient();
const ANILIST = process.env.NEXT_PUBLIC_ANILIST_GRAPHQL_URL || 'https://graphql.anilist.co';

interface Airing {
  episode: number;
  airingAt: number;
  media: { id: number; isAdult: boolean; title: { userPreferred: string | null; romaji: string | null }; coverImage: { large: string | null } | null };
}

const QUERY = `query ($start: Int!, $end: Int!, $page: Int!) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: [TIME]) {
      episode airingAt
      media { id isAdult title { userPreferred romaji } coverImage { large } }
    }
  }
}`;

/** Episodios que se emiten en las próximas `hours` horas (como mucho 6 páginas) */
async function upcomingEpisodes(hours: number): Promise<Airing[]> {
  const start = Math.floor(Date.now() / 1000);
  const end = start + hours * 3600;
  const out: Airing[] = [];
  for (let page = 1; page <= 6; page++) {
    const res = await fetch(ANILIST, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { start, end, page } }),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    });
    if (!res.ok) break;
    const json = (await res.json()) as { data?: { Page?: { pageInfo?: { hasNextPage?: boolean }; airingSchedules?: Airing[] } } };
    const p = json.data?.Page;
    out.push(...(p?.airingSchedules ?? []).filter((a) => a.media && !a.media.isAdult));
    if (!p?.pageInfo?.hasNextPage) break;
  }
  return out;
}

const hourMadrid = (sec: number): string =>
  new Date(sec * 1000).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

/**
 * Crea los avisos de "nuevo episodio hoy" (series en Viendo) y "se estrena hoy"
 * (series en Planeado, episodio 1) y manda un push por usuario con el resumen.
 */
export async function runAiringNotifications(): Promise<{ episodes: number; users: number; created: number }> {
  const airing = await upcomingEpisodes(24);
  if (!airing.length) return { episodes: 0, users: 0, created: 0 };
  const byMedia = new Map<number, Airing>();
  for (const a of airing) if (!byMedia.has(a.media.id)) byMedia.set(a.media.id, a);

  const ids = Array.from(byMedia.keys());
  const rows: Array<{ anilist_id: number; anime_id: number; status: string }> = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db().from('notify_watchlist').select('anilist_id, anime_id, status').in('anime_id', ids.slice(i, i + 200)).limit(10000);
    rows.push(...((data ?? []) as typeof rows));
  }

  const perUser = new Map<number, NewNotification[]>();
  for (const r of rows) {
    const a = byMedia.get(r.anime_id);
    if (!a) continue;
    const title = a.media.title.userPreferred ?? a.media.title.romaji ?? 'Tu serie';
    const premiere = r.status === 'PLANNING';
    if (premiere && a.episode !== 1) continue; // de lo planeado solo avisamos del estreno
    const n: NewNotification = premiere
      ? { kind: 'estreno', title: `Se estrena hoy: ${title}`, body: `El episodio 1 sale a las ${hourMadrid(a.airingAt)}.`, url: '/lista', imageUrl: a.media.coverImage?.large ?? undefined, key: `estreno:${a.media.id}` }
      : { kind: 'episodio', title: `${title} · episodio ${a.episode}`, body: `Sale hoy a las ${hourMadrid(a.airingAt)}.`, url: '/lista', imageUrl: a.media.coverImage?.large ?? undefined, key: `ep:${a.media.id}:${a.episode}` };
    const list = perUser.get(r.anilist_id) ?? [];
    list.push(n);
    perUser.set(r.anilist_id, list);
  }

  let created = 0;
  for (const [user, items] of perUser) created += await notifyUser(user, items.slice(0, 20)).catch(() => 0);

  // Limpieza: el buzón guarda 60 días
  await db().from('user_notifications').delete().lt('created_at', new Date(Date.now() - 60 * 86400_000).toISOString());
  return { episodes: byMedia.size, users: perUser.size, created };
}
