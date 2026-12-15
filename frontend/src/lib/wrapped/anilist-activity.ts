// Solo servidor: lee la actividad de anime de AniList de un año, por páginas.
//
// AniList junta varias actualizaciones seguidas en una sola actividad ("3 - 5")
// y la edita durante un tiempo, así que solo se dan por buenas (se "asientan")
// las actividades de hace más de SETTLE_SECONDS; las recientes se vuelven a
// leer en cada actualización. Cada lectura pide como mucho MAX_PAGES páginas
// (AniList limita a 30 peticiones por minuto): quien tenga mucha actividad
// verá su Wrapped completo tras unas pocas visitas o tras el cron.
import type { ActivityAgg, ActivityState, MediaAgg } from './types';

const ANILIST_ENDPOINT = process.env.NEXT_PUBLIC_ANILIST_GRAPHQL_URL || 'https://graphql.anilist.co';
export const MAX_PAGES = 8;
/** 8 días: más que el tiempo máximo de fusión de actividades de AniList */
export const SETTLE_SECONDS = 8 * 86_400;
/** Un día con tantos "completed" sin episodios previos es una importación de lista */
export const IMPORT_DAY_THRESHOLD = 8;

interface ActivityNode {
  id: number;
  status: string | null;
  progress: string | null;
  createdAt: number;
  media: {
    id: number;
    episodes: number | null;
    duration: number | null;
    seasonYear: number | null;
    genres: string[] | null;
    title: { userPreferred: string | null } | null;
    coverImage: { medium: string | null } | null;
    studios: { nodes: Array<{ name: string }> } | null;
  } | null;
}

const QUERY = `
  query ($user: Int, $from: Int, $to: Int, $page: Int) {
    Page(page: $page, perPage: 50) {
      pageInfo { hasNextPage }
      activities(userId: $user, type: ANIME_LIST, createdAt_greater: $from, createdAt_lesser: $to, sort: ID) {
        ... on ListActivity {
          id status progress createdAt
          media {
            id episodes duration seasonYear genres
            title { userPreferred }
            coverImage { medium }
            studios(isMain: true) { nodes { name } }
          }
        }
      }
    }
  }
`;

export const emptyAgg = (): ActivityAgg => ({ episodes: 0, minutes: 0, rewatched: 0, byMonth: Array(12).fill(0), days: {}, media: {}, imported: 0, importDays: [], importedIds: [], bulk: 0 });

export const emptyState = (yearStart: number): ActivityState => ({ v: 1, settledUntil: yearStart, settledIds: [], base: emptyAgg(), complete: false });

const cloneAgg = (a: ActivityAgg): ActivityAgg => JSON.parse(JSON.stringify(a)) as ActivityAgg;

/** Una página de actividades. Null si AniList falla o limita. */
async function fetchPage(user: number, from: number, to: number, page: number, token: string | null): Promise<{ items: ActivityNode[]; more: boolean } | null> {
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ query: QUERY, variables: { user, from, to, page } }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { Page?: { pageInfo?: { hasNextPage?: boolean }; activities?: ActivityNode[] } } };
    const p = json.data?.Page;
    if (!p) return null;
    return { items: (p.activities ?? []).filter((a) => a && a.media), more: Boolean(p.pageInfo?.hasNextPage) };
  } catch {
    return null;
  }
}

/** "5" → 1 episodio; "3 - 5" → 3 episodios. */
export function episodesIn(progress: string | null): { count: number; last: number } {
  if (!progress) return { count: 0, last: 0 };
  const nums = progress.split('-').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isFinite(n) && n >= 0);
  if (!nums.length) return { count: 0, last: 0 };
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  return { count: Math.min(hi - lo + 1, 500), last: hi };
}

const dayKey = (ts: number): string => new Date(ts * 1000).toISOString().slice(5, 10);

function mediaOf(agg: ActivityAgg, a: ActivityNode): MediaAgg {
  const m = a.media!;
  const key = String(m.id);
  return (agg.media[key] ??= {
    t: (m.title?.userPreferred || 'Anime').slice(0, 120),
    c: m.coverImage?.medium && m.coverImage.medium.length <= 400 ? m.coverImage.medium : null,
    eps: 0,
    last: 0,
    total: m.episodes ?? null,
    dur: m.duration ?? null,
    g: (m.genres ?? []).slice(0, 4),
    s: m.studios?.nodes?.[0]?.name?.slice(0, 80) ?? null,
    sy: m.seasonYear ?? null,
  });
}

function addEpisodes(agg: ActivityAgg, med: MediaAgg, count: number, ts: number): void {
  if (count <= 0) return;
  med.eps += count;
  agg.episodes += count;
  agg.minutes += count * (med.dur ?? 24);
  const month = new Date(ts * 1000).getUTCMonth();
  agg.byMonth[month] = (agg.byMonth[month] ?? 0) + count;
  const d = dayKey(ts);
  agg.days[d] = (agg.days[d] ?? 0) + count;
}

/**
 * Suma un bloque de actividades (en orden) a unos acumulados. Los días con
 * muchos "completed" de animes sin episodios previos se tratan como
 * importación de lista y no cuentan como vistos.
 */
export function applyActivities(agg: ActivityAgg, items: ActivityNode[]): void {
  // Detección de importación por día
  const bareCompletions = new Map<string, number>();
  for (const a of items) {
    if (a.status !== 'completed') continue;
    const prev = agg.media[String(a.media!.id)];
    if (!prev || prev.last === 0) bareCompletions.set(dayKey(a.createdAt), (bareCompletions.get(dayKey(a.createdAt)) ?? 0) + 1);
  }
  for (const a of items) {
    const status = a.status ?? '';
    const isImportDay = (bareCompletions.get(dayKey(a.createdAt)) ?? 0) >= IMPORT_DAY_THRESHOLD;
    if (status === 'watched episode' || status === 'rewatched episode') {
      const med = mediaOf(agg, a);
      const { count, last } = episodesIn(a.progress);
      addEpisodes(agg, med, count, a.createdAt);
      if (status === 'rewatched episode') agg.rewatched += count;
      med.last = Math.max(med.last, last);
    } else if (status === 'completed' || status === 'rewatched') {
      const prev = agg.media[String(a.media!.id)];
      const bare = !prev || prev.last === 0;
      if (bare && isImportDay) {
        agg.imported += 1;
        const d = dayKey(a.createdAt);
        if (!agg.importDays.includes(d)) agg.importDays.push(d);
        if (!agg.importedIds.includes(a.media!.id)) agg.importedIds.push(a.media!.id);
        continue;
      }
      const med = mediaOf(agg, a);
      const total = med.total ?? (a.media!.episodes ?? 0);
      if (bare) {
        // Completado sin episodios antes: se registró de golpe (quizá visto otro año).
        // Cuenta como completado, pero sus episodios van aparte.
        if (status === 'completed') agg.bulk += total;
      } else {
        // El último episodio no genera "watched episode": se suma lo que faltaba
        const remaining = Math.max(0, total - med.last);
        addEpisodes(agg, med, remaining, a.createdAt);
        if (status === 'rewatched') agg.rewatched += remaining;
      }
      med.last = Math.max(med.last, total);
      if (status === 'completed') med.done = true;
    }
  }
}

/**
 * Pone al día el estado de un año: lee lo nuevo desde lo ya asentado, asienta
 * lo antiguo y devuelve también los acumulados totales (asentado + reciente).
 */
export async function readYearActivity(
  user: number,
  year: number,
  state: ActivityState,
  token: string | null,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<{ state: ActivityState; total: ActivityAgg }> {
  const yearEnd = Math.floor(Date.UTC(year + 1, 0, 1) / 1000);
  const to = Math.min(yearEnd, nowSec + 60);
  // Siempre al empezar un día (UTC): un día nunca queda partido entre asentado y reciente
  const settleBefore = Math.min(yearEnd, Math.floor((nowSec - SETTLE_SECONDS) / 86_400) * 86_400);
  const next: ActivityState = { ...state, base: cloneAgg(state.base), settledIds: [...state.settledIds] };
  const recent: ActivityNode[] = [];
  const seen = new Set(state.settledIds);
  let page = 1;
  let reachedEnd = false;
  let pending: ActivityNode[] = [];

  while (page <= MAX_PAGES) {
    const res = await fetchPage(user, next.settledUntil - 1, to, page, token);
    if (!res) break;
    for (const a of res.items) if (!seen.has(a.id)) pending.push(a);
    if (!res.more) {
      reachedEnd = true;
      break;
    }
    page += 1;
  }

  // Asentar lo antiguo (en orden), dejar lo reciente para sumarlo aparte
  pending.sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
  let cut = settleBefore;
  if (!reachedEnd && pending.length) {
    // Lectura a medias: el último día leído puede seguir en la página siguiente.
    // Se asienta solo hasta el día anterior (si eso deja algo que asentar).
    const lastDay = Math.floor(pending[pending.length - 1]!.createdAt / 86_400) * 86_400;
    if (pending.some((a) => a.createdAt < lastDay)) cut = Math.min(cut, lastDay);
  }
  const settle = pending.filter((a) => a.createdAt < cut);
  // Si no se llegó al final, el último segundo leído puede tener más actividades en la página siguiente
  const lastTs = settle.length ? settle[settle.length - 1]!.createdAt : null;
  applyActivities(next.base, settle);
  if (lastTs !== null) {
    if (lastTs > next.settledUntil) next.settledIds = [];
    next.settledUntil = Math.max(next.settledUntil, lastTs);
    next.settledIds.push(...settle.filter((a) => a.createdAt === lastTs).map((a) => a.id));
    next.settledIds = next.settledIds.slice(-200);
  }
  if (reachedEnd) recent.push(...pending.filter((a) => a.createdAt >= settleBefore));
  pending = [];

  next.complete = reachedEnd;
  const total = cloneAgg(next.base);
  applyActivities(total, recent);
  return { state: next, total };
}
