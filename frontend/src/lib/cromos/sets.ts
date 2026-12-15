// Solo servidor: progreso de colección por anime ("sets").
//
// Un set son los personajes que el pool de sobres puede dar de un anime: los
// 15 con más favoritos en AniList que tienen foto (la misma regla que
// pool.ts). Se guardan en card_sets y se refrescan como mucho una vez al día
// por anime, así que AniList no se consulta en cada visita.
//
// El premio (1 sobre de temporada + insignia "Coleccionista: <anime>") lo da
// la función claim_set_reward de la base de datos, que vuelve a comprobar que
// el set está completo y usa la clave set:<animeId> en reward_grants: nunca se
// da dos veces. No toca puntos de la liga.
import { createAdminClient } from '@/lib/supabase/server';
import { hasRealImage } from './image';
import type { CollectionSets, SetProgress } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => createAdminClient();

const ANILIST_ENDPOINT = process.env.NEXT_PUBLIC_ANILIST_GRAPHQL_URL || 'https://graphql.anilist.co';
/** Igual que pool.ts: los 15 personajes más queridos de cada anime */
export const SET_MAX = 15;
/** Sets más pequeños no cuentan (coincide con public.set_min_size()) */
export const SET_MIN = 5;
/** Te faltan como mucho estas cartas: "casi completo" */
export const ALMOST_MISSING = 3;
const DAY_MS = 86_400_000;
/** Como mucho 2 peticiones a AniList (20 animes) por visita; el resto, en la siguiente */
const MAX_REFRESH_PER_VISIT = 20;

interface SetRow {
  anime_id: number;
  anime_title: string;
  cover_url: string | null;
  character_ids: number[];
  refreshed_at: string;
}

const SETS_QUERY = `
  query ($ids: [Int]) {
    Page(perPage: 10) {
      media(id_in: $ids, type: ANIME) {
        id
        title { userPreferred romaji }
        coverImage { medium }
        characters(sort: [FAVOURITES_DESC], perPage: ${SET_MAX}) {
          nodes { id name { userPreferred full } image { large } }
        }
      }
    }
  }
`;

interface MediaNode {
  id: number;
  title: { userPreferred: string | null; romaji: string | null } | null;
  coverImage: { medium: string | null } | null;
  characters: { nodes: Array<{ id: number; name: { userPreferred: string | null; full: string | null } | null; image: { large: string | null } | null }> } | null;
}

/** Personajes de hasta 10 animes. Null si AniList falla (se reintenta en otra visita). */
async function fetchSets(ids: number[]): Promise<MediaNode[] | null> {
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: SETS_QUERY, variables: { ids } }),
      // La puerta de verdad es card_sets.refreshed_at; esto solo evita repetir la misma petición
      next: { revalidate: 3600, tags: ['anilist-cromos'] },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { Page?: { media?: MediaNode[] } } };
    return json.data?.Page?.media ?? null;
  } catch {
    return null;
  }
}

/** Mismo filtro que el pool: con nombre y con foto de verdad. */
const setCharacters = (m: MediaNode): number[] =>
  (m.characters?.nodes ?? [])
    .filter((c) => (c.name?.userPreferred || c.name?.full) && hasRealImage(c.image?.large))
    .map((c) => c.id)
    .slice(0, SET_MAX);

/** Rellena o refresca los sets que faltan o tienen más de un día. */
async function refreshSets(stale: Array<{ id: number; title: string }>): Promise<SetRow[]> {
  const out: SetRow[] = [];
  const todo = stale.slice(0, MAX_REFRESH_PER_VISIT);
  for (let i = 0; i < todo.length; i += 10) {
    const chunk = todo.slice(i, i + 10);
    const media = await fetchSets(chunk.map((c) => c.id));
    if (!media) break; // AniList no responde: nos quedamos con lo que había
    const byId = new Map(media.map((m) => [m.id, m]));
    const now = new Date().toISOString();
    const rows: SetRow[] = chunk.map(({ id, title }) => {
      const m = byId.get(id);
      return {
        anime_id: id,
        anime_title: (m?.title?.userPreferred || m?.title?.romaji || title || 'Anime').slice(0, 200),
        cover_url: m?.coverImage?.medium && m.coverImage.medium.length <= 400 ? m.coverImage.medium : null,
        // Si AniList ya no lo devuelve, se guarda vacío y no cuenta como set
        character_ids: m ? setCharacters(m) : [],
        refreshed_at: now,
      };
    });
    const { error } = await db().from('card_sets').upsert(rows, { onConflict: 'anime_id' });
    if (error) console.warn('[cromos] sets:', error.message);
    out.push(...rows);
  }
  return out;
}

/**
 * Progreso de tus sets (uno por cada anime del que tienes alguna carta) y, si
 * alguno está completo y aún no tenía premio, lo reclama.
 */
export async function getSetProgress(me: number): Promise<CollectionSets> {
  const [{ data: owned }, { data: grants }] = await Promise.all([
    db().from('user_cards').select('card:card_definitions(anilist_character_id, anime_id, anime_title, kind)').eq('anilist_id', me).gt('copies', 0).limit(2000),
    db().from('reward_grants').select('reward_key').eq('anilist_id', me).eq('source', 'coleccion').like('reward_key', 'set:%'),
  ]);

  const ownedChars = new Set<number>();
  const animes = new Map<number, string>();
  for (const r of (owned ?? []) as Array<{ card: { anilist_character_id: number | null; anime_id: number | null; anime_title: string | null; kind: string } | null }>) {
    if (!r.card || r.card.kind !== 'character' || !r.card.anilist_character_id) continue;
    ownedChars.add(r.card.anilist_character_id);
    if (r.card.anime_id) animes.set(r.card.anime_id, r.card.anime_title ?? 'Anime');
  }
  const granted = new Set(((grants ?? []) as Array<{ reward_key: string }>).map((g) => Number(g.reward_key.slice(4))).filter(Number.isSafeInteger));

  const ids = Array.from(new Set([...animes.keys(), ...granted]));
  if (!ids.length) return { sets: [], newlyCompleted: [] };

  const { data: cached } = await db().from('card_sets').select('anime_id, anime_title, cover_url, character_ids, refreshed_at').in('anime_id', ids);
  const rows = new Map<number, SetRow>(((cached ?? []) as SetRow[]).map((r) => [Number(r.anime_id), { ...r, anime_id: Number(r.anime_id), character_ids: (r.character_ids ?? []).map(Number) }]));

  // Solo se refresca lo de animes de los que tienes cartas (las insignias ya dadas no lo necesitan)
  const stale = Array.from(animes.entries())
    .filter(([id]) => {
      const r = rows.get(id);
      return !r || Date.now() - new Date(r.refreshed_at).getTime() > DAY_MS;
    })
    .map(([id, title]) => ({ id, title }));
  if (stale.length) for (const r of await refreshSets(stale)) rows.set(r.anime_id, r);

  const duplicates = duplicateSets(ids.map((id) => rows.get(id)).filter((r): r is SetRow => !!r), granted);

  const sets: SetProgress[] = [];
  const newlyCompleted: string[] = [];
  for (const id of ids) {
    const r = rows.get(id);
    if (!r || duplicates.has(id)) continue;
    const total = r.character_ids.length;
    const have = r.character_ids.filter((c) => ownedChars.has(c)).length;
    let badge = granted.has(id);
    const valid = total >= SET_MIN;
    if (!badge && valid && have === total) {
      const { data: status, error } = await db().rpc('claim_set_reward', { p_user: me, p_anime: id });
      if (error) console.warn('[cromos] premio de set:', error.message);
      if (status === 'granted') {
        badge = true;
        newlyCompleted.push(r.anime_title);
        await notifyCompleted(me, id, r.anime_title, r.cover_url);
      } else if (status === 'already') badge = true;
    }
    // Un set demasiado pequeño no se enseña, salvo que ya tengas su insignia
    if (!valid && !badge) continue;
    sets.push({ animeId: id, title: r.anime_title, coverUrl: r.cover_url, owned: have, total, complete: total > 0 && have >= total, badge });
  }

  sets.sort((a, b) => Number(b.badge) - Number(a.badge) || b.owned / Math.max(1, b.total) - a.owned / Math.max(1, a.total) || a.title.localeCompare(b.title, 'es'));
  return { sets, newlyCompleted };
}

/**
 * Secuelas con casi los mismos personajes (p. ej. una 2.ª temporada) se
 * completarían con las mismas cartas y darían dos premios. Si un set comparte
 * al menos SAME_SET_SHARE de sus personajes con otro, solo cuenta uno: el que
 * ya tiene insignia o, si no, el de anime_id más bajo (normalmente el original).
 */
const SAME_SET_SHARE = 2 / 3;

function duplicateSets(rows: SetRow[], granted: Set<number>): Set<number> {
  const order = [...rows].sort((a, b) => Number(granted.has(b.anime_id)) - Number(granted.has(a.anime_id)) || a.anime_id - b.anime_id);
  const kept: SetRow[] = [];
  const hidden = new Set<number>();
  for (const r of order) {
    const chars = new Set(r.character_ids);
    const same = kept.some((k) => {
      const shared = k.character_ids.filter((c) => chars.has(c)).length;
      return shared >= SAME_SET_SHARE * Math.min(chars.size, k.character_ids.length);
    });
    // Una insignia ya ganada se enseña siempre
    if (same && !granted.has(r.anime_id)) hidden.add(r.anime_id);
    else kept.push(r);
  }
  return hidden;
}

async function notifyCompleted(me: number, animeId: number, title: string, cover: string | null): Promise<void> {
  try {
    const { notifyUser } = await import('@/lib/notifications/server');
    await notifyUser(
      me,
      [
        {
          kind: 'coleccion',
          title: `¡Set completo: ${title}!`.slice(0, 140),
          body: 'Ganas la insignia de Coleccionista y un sobre de temporada.',
          url: '/cromos?tab=album',
          imageUrl: cover ?? undefined,
          key: `set:${animeId}`,
        },
      ],
      false
    );
  } catch {
    /* el premio ya está dado; el aviso es secundario */
  }
}
