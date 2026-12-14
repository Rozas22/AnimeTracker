// Solo servidor: de dónde salen los personajes de cada sobre. Todo viene de
// AniList con caché larga (pocas peticiones) y no se guarda nada en Supabase
// hasta que alguien consigue la carta.
import { randomInt } from 'node:crypto';
import { getUserAnimeCollectionAction } from '@/lib/anilist/actions';
import { rarityFromFavourites, type Rarity } from './rarity';

const ANILIST_ENDPOINT = process.env.NEXT_PUBLIC_ANILIST_GRAPHQL_URL || 'https://graphql.anilist.co';
const DAY = 86_400;

export interface Candidate {
  characterId: number;
  name: string;
  imageUrl: string | null;
  favourites: number;
  rarity: Rarity;
  animeId: number;
  animeTitle: string;
}

async function gql<T>(query: string, variables: Record<string, unknown>, revalidate: number): Promise<T | null> {
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
      next: { revalidate, tags: ['anilist-cromos'] },
    });
    if (!res.ok) return null;
    return ((await res.json()) as { data?: T }).data ?? null;
  } catch {
    return null;
  }
}

interface CharacterNode {
  id: number;
  name: { userPreferred: string | null; full: string | null } | null;
  image: { large: string | null } | null;
  favourites: number | null;
}
interface MediaWithCharacters {
  id: number;
  title: { userPreferred: string | null; romaji: string | null } | null;
  characters: { nodes: CharacterNode[] } | null;
}

/**
 * Foto de verdad: AniList pone "default.jpg" (el cartel NO IMAGE) a los
 * personajes sin foto. Las cartas exclusivas usan imágenes de /cards.
 */
export function hasRealImage(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('/cards/')) return true;
  return url.startsWith('https://') && !/\/default\.(?:jpe?g|png|gif|webp)(?:\?.*)?$/i.test(url);
}

const toCandidate = (c: CharacterNode, animeId: number, animeTitle: string): Candidate | null => {
  const name = c.name?.userPreferred || c.name?.full;
  // Sin foto no hay carta: se coge otro personaje
  if (!name || !hasRealImage(c.image?.large)) return null;
  const favourites = c.favourites ?? 0;
  return {
    characterId: c.id,
    name: name.slice(0, 120),
    imageUrl: c.image?.large ?? null,
    favourites,
    rarity: rarityFromFavourites(favourites),
    animeId,
    animeTitle: animeTitle.slice(0, 200),
  };
};

const CHARACTERS_OF_MEDIA = `
  query ($ids: [Int]) {
    Page(perPage: 10) {
      media(id_in: $ids, type: ANIME) {
        id
        title { userPreferred romaji }
        characters(sort: [FAVOURITES_DESC], perPage: 15) {
          nodes { id name { userPreferred full } image { large } favourites }
        }
      }
    }
  }
`;

/** Personajes de hasta 10 animes (una petición, en caché 7 días). */
async function charactersOf(ids: number[]): Promise<Candidate[]> {
  if (!ids.length) return [];
  const data = await gql<{ Page: { media: MediaWithCharacters[] } }>(CHARACTERS_OF_MEDIA, { ids }, 7 * DAY);
  return (data?.Page.media ?? []).flatMap((m) => {
    const title = m.title?.userPreferred || m.title?.romaji || 'Anime';
    return (m.characters?.nodes ?? []).map((c) => toCandidate(c, m.id, title)).filter((c): c is Candidate => c !== null);
  });
}

function currentSeason(now = new Date()): { season: string; year: number } {
  const m = now.getUTCMonth();
  const season = m < 3 ? 'WINTER' : m < 6 ? 'SPRING' : m < 9 ? 'SUMMER' : 'FALL';
  return { season, year: now.getUTCFullYear() };
}

async function seasonAnimeIds(): Promise<number[]> {
  const { season, year } = currentSeason();
  const data = await gql<{ Page: { media: Array<{ id: number }> } }>(
    `query ($season: MediaSeason, $year: Int) {
      Page(perPage: 20) { media(type: ANIME, season: $season, seasonYear: $year, isAdult: false, sort: [POPULARITY_DESC]) { id } }
    }`,
    { season, year },
    DAY
  );
  return (data?.Page.media ?? []).map((m) => m.id);
}

/** Personajes más queridos de AniList: reserva para épicas y míticas. */
async function topCharacters(): Promise<Candidate[]> {
  const pages = await Promise.all(
    [1, 2].map((page) =>
      gql<{ Page: { characters: Array<CharacterNode & { media: { nodes: Array<{ id: number; isAdult: boolean | null; title: { userPreferred: string | null } | null }> } | null }> } }>(
        `query ($page: Int) {
          Page(page: $page, perPage: 50) {
            characters(sort: [FAVOURITES_DESC]) {
              id name { userPreferred full } image { large } favourites
              media(type: ANIME, sort: [POPULARITY_DESC], perPage: 1) { nodes { id isAdult title { userPreferred } } }
            }
          }
        }`,
        { page },
        7 * DAY
      )
    )
  );
  return pages.flatMap((p) =>
    (p?.Page.characters ?? []).flatMap((c) => {
      const anime = c.media?.nodes?.[0];
      if (!anime || anime.isAdult) return [];
      const cand = toCandidate(c, anime.id, anime.title?.userPreferred || 'Anime');
      return cand ? [cand] : [];
    })
  );
}

const pick = <T>(list: T[]): T => list[randomInt(list.length)]!;

/** Tus animes en grupos fijos de 10 (así cada grupo se cachea siempre igual). */
async function myAnimeChunk(userId: number): Promise<number[]> {
  const collection = await getUserAnimeCollectionAction({ userId });
  const ids = Array.from(
    new Set(
      (collection.data ?? [])
        .filter((e) => e.status === 'COMPLETED' || e.status === 'CURRENT' || e.status === 'REPEATING' || (e.status === 'PAUSED' && e.progress > 0))
        .map((e) => e.mediaId)
    )
  ).sort((a, b) => a - b);
  if (!ids.length) return [];
  const chunks: number[][] = [];
  for (let i = 0; i < ids.length; i += 10) chunks.push(ids.slice(i, i + 10));
  return pick(chunks);
}

/**
 * Candidatos para un sobre: estándar y épico salen de tu lista (y de la
 * temporada si tienes pocos animes); el de temporada, de la temporada actual.
 * Las míticas y épicas que falten salen de los personajes más queridos.
 */
export async function buildPool(userId: number, kind: 'mine' | 'season'): Promise<{ main: Candidate[]; reserve: Candidate[] }> {
  const [mineIds, seasonIds] = await Promise.all([kind === 'mine' ? myAnimeChunk(userId) : Promise.resolve([]), seasonAnimeIds()]);
  // Los 10 más populares de la temporada, siempre los mismos: una sola petición en caché
  const seasonPick = seasonIds.slice(0, 10);
  const ids = kind === 'season' || mineIds.length < 3 ? Array.from(new Set([...mineIds, ...seasonPick])).slice(0, 10) : mineIds;
  const [main, reserve] = await Promise.all([charactersOf(ids), topCharacters()]);
  return { main, reserve };
}

/** Elige una carta de esa rareza; si no hay, baja de rareza hasta encontrar. */
export function drawCandidate(pool: { main: Candidate[]; reserve: Candidate[] }, rarity: Rarity, used: Set<number>): Candidate | null {
  const order: Rarity[] = ['mythic', 'epic', 'rare', 'common'];
  for (const r of order.slice(order.indexOf(rarity))) {
    for (const list of [pool.main, pool.reserve]) {
      const options = list.filter((c) => c.rarity === r && !used.has(c.characterId));
      if (options.length) return pick(options);
    }
  }
  const any = pool.main.filter((c) => !used.has(c.characterId));
  return any.length ? pick(any) : null;
}

/** Foto actual de varios personajes (para reparar cartas guardadas sin foto). Null si AniList falla. */
export async function characterImages(ids: number[]): Promise<Map<number, string | null> | null> {
  const unique = Array.from(new Set(ids.filter((id) => id > 0))).slice(0, 50);
  if (!unique.length) return new Map();
  const data = await gql<{ Page: { characters: Array<{ id: number; image: { large: string | null } | null }> } }>(
    `query ($ids: [Int]) { Page(perPage: 50) { characters(id_in: $ids) { id image { large } } } }`,
    { ids: unique },
    3600
  );
  if (!data?.Page) return null;
  return new Map(data.Page.characters.map((c) => [c.id, c.image?.large ?? null]));
}
