// Solo servidor: la "musa" de cada carta de Campeón Mensual y la puesta al día
// de las cartas ya repartidas. Nada de imágenes en Supabase Storage: la musa
// usa la imagen del personaje en AniList y, si falla, queda el arte genérico.
import { serviceClient } from '@/lib/supabase/service';
import { hasRealImage } from './image';
import { championName, editionNumber, seasonOfMonth } from './champion';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => serviceClient();
const ANILIST = process.env.NEXT_PUBLIC_ANILIST_GRAPHQL_URL || 'https://graphql.anilist.co';
export const GENERIC_CHAMPION_ART = '/cards/campeon.webp';
/** Si AniList no dio musa, se vuelve a intentar pasado este tiempo */
const RETRY_MS = 24 * 3600_000;

export interface Muse {
  name: string;
  anime: string;
  characterId: number;
  imageUrl: string;
}

interface SeasonMedia {
  title: { userPreferred: string | null } | null;
  characters: { nodes: Array<{ id: number; name: { userPreferred: string | null; full: string | null } | null; image: { large: string | null } | null }> } | null;
}

const QUERY = `query ($season: MediaSeason, $year: Int) {
  Page(perPage: 8) {
    media(type: ANIME, season: $season, seasonYear: $year, isAdult: false, format_in: [TV, ONA], sort: [POPULARITY_DESC]) {
      title { userPreferred }
      characters(sort: [FAVOURITES_DESC], role: MAIN, perPage: 4) { nodes { id name { userPreferred full } image { large } } }
    }
  }
}`;

const seasonCache = new Map<string, Promise<SeasonMedia[] | null>>();

/** Series más populares de la temporada (null si AniList falla: se reintenta otro día) */
function seasonTop(season: string, year: number): Promise<SeasonMedia[] | null> {
  const key = `${season}-${year}`;
  if (!seasonCache.has(key)) {
    const job = fetch(ANILIST, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { season, year } }),
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    })
      .then(async (r) => (r.ok ? (((await r.json()) as { data?: { Page?: { media?: SeasonMedia[] } } }).data?.Page?.media ?? []) : null))
      .catch(() => null);
    seasonCache.set(key, job);
    // Un fallo no se queda en caché
    job.then((v) => v === null && seasonCache.delete(key)).catch(() => undefined);
  }
  return seasonCache.get(key)!;
}

/**
 * Musa del mes: protagonista más querido de la serie más popular de esa
 * temporada. Cada mes de la temporada toma una serie distinta (1.ª, 2.ª, 3.ª)
 * para que las tres cartas no se repitan. Devuelve:
 *  - la musa, si la hay;
 *  - null si AniList respondió pero no hay datos útiles (arte genérico);
 *  - undefined si AniList falló (se reintentará).
 */
export async function findMuse(month: number, year: number): Promise<Muse | null | undefined> {
  const list = await seasonTop(seasonOfMonth(month), year);
  if (list === null) return undefined;
  const usable = list.filter((m) => m.characters?.nodes?.some((c) => hasRealImage(c.image?.large)));
  if (!usable.length) return null;
  const start = (month - 1) % 3;
  for (let i = 0; i < usable.length; i++) {
    const media = usable[(start + i) % usable.length]!;
    const ch = media.characters!.nodes.find((c) => hasRealImage(c.image?.large) && (c.name?.userPreferred || c.name?.full));
    if (ch) {
      return {
        name: (ch.name?.userPreferred ?? ch.name?.full ?? '').slice(0, 80),
        anime: (media.title?.userPreferred ?? '').slice(0, 120),
        characterId: ch.id,
        imageUrl: ch.image!.large!,
      };
    }
  }
  return null;
}

/** Puntos con los que se ganó el mes, según monthly_winners */
async function winningScore(month: number, year: number): Promise<number | null> {
  const { data } = await db().from('monthly_winners').select('score').eq('month', month).eq('year', year).order('score', { ascending: false }).limit(1);
  const s = Number((data as Array<{ score: number }> | null)?.[0]?.score);
  return Number.isFinite(s) && s >= 0 ? s : null;
}

interface ChampionRow {
  id: number;
  slug: string;
  image_url: string | null;
  edition: Record<string, unknown> | null;
}

/** ¿Hay que (re)calcular esta carta? */
function needsRefresh(row: ChampionRow): boolean {
  const e = row.edition;
  if (!e || e.v !== 1) return true;
  if (e.muse) return false;
  const tried = typeof e.museTried === 'string' ? Date.parse(e.museTried) : NaN;
  return !(tried > Date.now() - RETRY_MS);
}

/**
 * Completa una carta de campeón: nombre del mes, edición, puntos y musa.
 * Mismo id y mismo slug: no toca reward_grants ni las copias de nadie.
 */
async function refreshChampionCard(row: ChampionRow): Promise<void> {
  const m = /^campeon-(\d{4})-(\d{2})$/.exec(row.slug);
  if (!m) return;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const prev = row.edition ?? {};
  const [score, muse] = await Promise.all([
    typeof prev.score === 'number' ? Promise.resolve(prev.score as number) : winningScore(month, year).catch(() => null),
    prev.muse ? Promise.resolve(undefined) : findMuse(month, year).catch(() => undefined),
  ]);
  const edition: Record<string, unknown> = {
    v: 1,
    month,
    year,
    season: seasonOfMonth(month),
    edition: editionNumber(month, year),
    score,
    muse: prev.muse ?? (muse ? { name: muse.name, anime: muse.anime, characterId: muse.characterId } : null),
    museTried: prev.muse ? prev.museTried ?? null : new Date().toISOString(),
  };
  const image = prev.muse ? row.image_url : muse ? muse.imageUrl : row.image_url && row.image_url !== '' ? row.image_url : GENERIC_CHAMPION_ART;
  await db()
    .from('card_definitions')
    .update({ name: championName(month, year), edition, image_url: image ?? GENERIC_CHAMPION_ART })
    .eq('id', row.id)
    .eq('kind', 'exclusive');
}

/** Pone al día las cartas de campeón que tiene el usuario (como mucho 4 por visita). */
export async function refreshOwnedChampionCards(me: number): Promise<number> {
  const { data } = await db()
    .from('user_cards')
    .select('card:card_definitions!inner(id, slug, image_url, edition, kind)')
    .eq('anilist_id', me)
    .eq('card.kind', 'exclusive')
    .like('card.slug', 'campeon-%')
    .limit(200);
  const rows = ((data ?? []) as Array<{ card: ChampionRow | null }>).flatMap((r) => (r.card ? [r.card] : [])).filter(needsRefresh).slice(0, 4);
  for (const row of rows) await refreshChampionCard(row).catch((e) => console.warn('[cromos] carta de campeón:', (e as Error).message));
  return 0;
}

/** Para el cierre de mes: deja la carta nueva ya completa (si AniList responde). */
export async function refreshChampionBySlug(slug: string): Promise<void> {
  const { data } = await db().from('card_definitions').select('id, slug, image_url, edition').eq('slug', slug).maybeSingle();
  if (data && needsRefresh(data as ChampionRow)) await refreshChampionCard(data as ChampionRow);
}
