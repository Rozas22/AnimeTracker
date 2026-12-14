// Solo servidor: cromos y sobres. Todas las recompensas pasan por funciones
// de Supabase que las dan una sola vez (supabase_migration_cromos.sql).
// No tocan los puntos de la liga ni del quiz.
import { randomInt } from 'node:crypto';
import { trackServerEvent } from '@/lib/telemetry';
import { createAdminClient } from '@/lib/supabase/server';
import { getUserAnimeCollectionAction } from '@/lib/anilist/actions';
import { buildPool, drawCandidate, type Candidate } from './pool';
import { MAX_REDEEMS_PER_DAY, PACKS, RARITIES, RARITY_RANK, SHOWCASE_SLOTS, type PackType, type Rarity } from './rarity';
import type { CardView, CromosState, OpenPackResult, OwnedCard, PackView } from './types';

/* Las tablas de cromos no están en los tipos generados de Supabase */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => createAdminClient();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PACK_TYPES: readonly PackType[] = ['standard', 'season', 'epic', 'mythic'];
const startOfUtcDay = (): string => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z').toISOString();
const utcDay = (): string => new Date().toISOString().slice(0, 10);

interface DefinitionRow {
  id: number;
  kind: 'character' | 'exclusive';
  anilist_character_id: number | null;
  name: string;
  image_url: string | null;
  anime_id: number | null;
  anime_title: string | null;
  rarity: Rarity;
}

const toView = (d: DefinitionRow): CardView => ({
  id: d.id,
  name: d.name,
  imageUrl: d.image_url,
  animeId: d.anime_id,
  animeTitle: d.anime_title,
  rarity: d.rarity,
  kind: d.kind,
});

const DEF_COLUMNS = 'id, kind, anilist_character_id, name, image_url, anime_id, anime_title, rarity';

// ─── Alta y recompensas por progreso ──────────────────────────────────────

/**
 * Da de alta en los cromos (sobre de bienvenida según tu nivel, una sola vez)
 * y reparte los sobres pendientes por episodios y niveles. Devuelve cuántos
 * sobres nuevos ha dado.
 */
export async function syncProgressRewards(me: number): Promise<number> {
  const { data: user } = await db().from('users').select('level, anime_points, cards_enrolled_at').eq('anilist_id', me).maybeSingle();
  if (!user) return 0;
  const episodes = Math.max(0, Math.floor((user.anime_points ?? 0) / 10));
  const level = Math.max(0, user.level ?? 0);
  let given = 0;
  if (!user.cards_enrolled_at) {
    const { data } = await db().rpc('enrol_cards', { p_user: me, p_episodes: episodes, p_level: level });
    given += Number(data) || 0;
  }
  const { data: progress } = await db().rpc('award_progress_packs', { p_user: me, p_episodes: episodes, p_level: level });
  given += (Number(progress?.episodes) || 0) + (Number(progress?.levels) || 0);
  return given;
}

/** 1 sobre por anime completado a partir del alta (como mucho 3 al día). */
export async function rewardCompletedAnime(me: number, mediaIds: number[]): Promise<number> {
  let given = 0;
  for (const id of mediaIds.slice(0, 10)) {
    const { data } = await db().rpc('grant_reward', {
      p_user: me,
      p_key: `completado:${Math.trunc(id)}`,
      p_source: 'completado',
      p_pack_type: 'standard',
      p_packs: 1,
      p_coins: 0,
      p_daily_cap: 3,
    });
    if (data === 'granted') given += 1;
    if (data === 'capped') break;
  }
  return given;
}

/**
 * Después de guardar progreso: sobres por episodios/niveles y por los animes
 * que acabas de completar (solo si antes no estaban completados). Nunca lanza
 * error: un fallo aquí no debe estropear el guardado.
 */
export async function afterProgressSaved(me: number, completedIds: number[]): Promise<void> {
  try {
    await syncProgressRewards(me);
    const ids = completedIds.map((id) => Math.trunc(id)).filter((id) => id > 0);
    if (!ids.length) return;
    // La colección en caché aún es la de antes de guardar
    const collection = await getUserAnimeCollectionAction({ userId: me });
    const before = new Map((collection.data ?? []).map((e) => [e.mediaId, e.status]));
    const fresh = ids.filter((id) => before.get(id) !== 'COMPLETED');
    if (fresh.length) await rewardCompletedAnime(me, fresh);
  } catch (e) {
    console.warn('[cromos] progreso:', e instanceof Error ? e.message : e);
  }
}

/** Monedas por un acierto del quiz (una vez por pregunta y día). */
export async function rewardQuizAnswer(me: number, questionId: string, coins: number): Promise<void> {
  await db().rpc('grant_reward', {
    p_user: me,
    p_key: `quiz-acierto:${utcDay()}:${questionId}`.slice(0, 80),
    p_source: 'quiz-monedas',
    p_pack_type: null,
    p_packs: 0,
    p_coins: coins,
    p_daily_cap: 0,
  });
}

/** Sobre de temporada por terminar el quiz del día. */
export async function rewardQuizCompleted(me: number): Promise<boolean> {
  const { data } = await db().rpc('grant_reward', {
    p_user: me,
    p_key: `quiz:${utcDay()}`,
    p_source: 'quiz',
    p_pack_type: 'season',
    p_packs: 1,
    p_coins: 0,
    p_daily_cap: 0,
  });
  return data === 'granted';
}

// ─── Estado, apertura y canje ─────────────────────────────────────────────

export async function getCromosState(me: number): Promise<CromosState> {
  const newPacks = await syncProgressRewards(me).catch(() => 0);
  const [{ data: user }, { data: packs }, { count: totalCards }, { count: redeemed }] = await Promise.all([
    db().from('users').select('kurama_coins').eq('anilist_id', me).maybeSingle(),
    db().from('user_packs').select('id, pack_type, source, created_at').eq('anilist_id', me).is('opened_at', null).order('created_at', { ascending: true }).limit(100),
    db().from('user_cards').select('card_id', { count: 'exact', head: true }).eq('anilist_id', me),
    db().from('user_packs').select('id', { count: 'exact', head: true }).eq('anilist_id', me).eq('source', 'canje').gte('created_at', startOfUtcDay()),
  ]);
  return {
    coins: user?.kurama_coins ?? 0,
    packs: ((packs ?? []) as Array<{ id: string; pack_type: PackType; source: string; created_at: string }>).map(
      (p): PackView => ({ id: p.id, type: p.pack_type, source: p.source, createdAt: p.created_at })
    ),
    newPacks,
    totalCards: totalCards ?? 0,
    redeemsLeftToday: Math.max(0, MAX_REDEEMS_PER_DAY - (redeemed ?? 0)),
  };
}

/** Tira la rareza de una carta según las probabilidades del sobre. */
function rollRarity(type: PackType, minimum: Rarity | null): Rarity {
  const odds = PACKS[type].odds;
  const allowed = RARITIES.filter((r) => !minimum || RARITY_RANK[r] >= RARITY_RANK[minimum]);
  const total = allowed.reduce((s, r) => s + odds[r], 0);
  if (total <= 0) return minimum ?? 'common';
  let roll = randomInt(total * 100) / 100;
  for (const r of allowed) {
    roll -= odds[r];
    if (roll < 0) return r;
  }
  return allowed[allowed.length - 1]!;
}

/** Registra las cartas que aún no existen y devuelve sus ids. */
async function ensureDefinitions(cands: Candidate[]): Promise<Map<number, DefinitionRow>> {
  const rows = cands.map((c) => ({
    kind: 'character',
    anilist_character_id: c.characterId,
    name: c.name,
    image_url: c.imageUrl,
    anime_id: c.animeId,
    anime_title: c.animeTitle,
    rarity: c.rarity,
    favourites: c.favourites,
  }));
  // La rareza se queda la de la primera vez: una carta no cambia de rareza en tu álbum
  await db().from('card_definitions').upsert(rows, { onConflict: 'anilist_character_id', ignoreDuplicates: true });
  const { data } = await db().from('card_definitions').select(DEF_COLUMNS).in('anilist_character_id', cands.map((c) => c.characterId));
  return new Map(((data ?? []) as DefinitionRow[]).map((d) => [d.anilist_character_id!, d]));
}

async function definitionsById(ids: number[]): Promise<Map<number, DefinitionRow>> {
  if (!ids.length) return new Map();
  const { data } = await db().from('card_definitions').select(DEF_COLUMNS).in('id', ids);
  return new Map(((data ?? []) as DefinitionRow[]).map((d) => [d.id, d]));
}

export async function openPack(me: number, packId: string): Promise<OpenPackResult> {
  if (!UUID_RE.test(packId)) return { ok: false, error: 'Ese sobre no existe.' };
  const { data: pack } = await db().from('user_packs').select('id, pack_type, opened_at, opening').eq('id', packId).eq('anilist_id', me).maybeSingle();
  if (!pack) return { ok: false, error: 'Ese sobre no existe.' };
  const type = pack.pack_type as PackType;

  // Ya abierto (p. ej. dos pestañas a la vez): se enseña lo que salió
  if (pack.opened_at) {
    const ids = (pack.opening ?? []) as number[];
    const defs = await definitionsById(ids);
    return { ok: true, type, cards: ids.flatMap((id) => (defs.get(id) ? [{ ...toView(defs.get(id)!), isNew: false }] : [])) };
  }

  const config = PACKS[type];
  const pool = await buildPool(me, type === 'season' ? 'season' : 'mine');
  if (!pool.main.length && !pool.reserve.length) return { ok: false, error: 'AniList no responde ahora mismo. Tu sobre sigue guardado: inténtalo en un rato.' };

  const used = new Set<number>();
  const drawn: Candidate[] = [];
  for (let i = 0; i < config.cards; i++) {
    const isLast = i === config.cards - 1;
    const rarity = rollRarity(type, isLast ? config.guaranteed : null);
    const card = drawCandidate(pool, rarity, used);
    if (!card) break;
    used.add(card.characterId);
    drawn.push(card);
  }
  if (!drawn.length) return { ok: false, error: 'No se pudieron preparar las cartas. Tu sobre sigue guardado.' };

  const defs = await ensureDefinitions(drawn);
  const ids = drawn.flatMap((c) => (defs.get(c.characterId) ? [defs.get(c.characterId)!.id] : []));
  const { data: before } = await db().from('user_cards').select('card_id').eq('anilist_id', me).in('card_id', ids);
  const owned = new Set(((before ?? []) as Array<{ card_id: number }>).map((r) => r.card_id));

  const { data: res, error } = await db().rpc('open_pack', { p_user: me, p_pack: packId, p_cards: ids });
  if (error || !res) return { ok: false, error: 'No se pudo abrir el sobre. Inténtalo de nuevo.' };
  if (res.status === 'already_opened') return openPack(me, packId);
  if (res.status !== 'ok') return { ok: false, error: 'No se pudo abrir el sobre.' };

  // Se enseñan en orden: la mejor al final
  const cards = drawn
    .map((c) => defs.get(c.characterId))
    .filter((d): d is DefinitionRow => !!d)
    .map((d) => ({ ...toView(d), isNew: !owned.has(d.id) }))
    .sort((a, b) => RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity]);
  void trackServerEvent('content_updated', { actor: me, metadata: { action: 'card_pack_opened', pack_type: type } });
  return { ok: true, type, cards };
}

const REDEEM_ERRORS: Record<string, string> = {
  no_coins: 'No tienes monedas suficientes.',
  daily_limit: `Ya has canjeado ${MAX_REDEEMS_PER_DAY} sobres hoy. Vuelve mañana.`,
  invalid: 'Ese sobre no se puede canjear.',
};

export async function redeemPack(me: number, type: PackType): Promise<{ ok: boolean; error?: string; packId?: string }> {
  const price = PACK_TYPES.includes(type) ? PACKS[type].price : null;
  if (!price) return { ok: false, error: REDEEM_ERRORS.invalid };
  const { data, error } = await db().rpc('redeem_pack', { p_user: me, p_pack_type: type, p_price: price });
  if (error || !data) return { ok: false, error: 'No se pudo canjear. Inténtalo de nuevo.' };
  if (data.status !== 'ok') return { ok: false, error: REDEEM_ERRORS[data.status] ?? 'No se pudo canjear.' };
  return { ok: true, packId: data.pack as string };
}

// ─── Álbum y vitrina ───────────────────────────────────────────────────────

export async function getCollection(me: number): Promise<OwnedCard[]> {
  const { data } = await db()
    .from('user_cards')
    .select(`copies, last_obtained_at, card:card_definitions(${DEF_COLUMNS})`)
    .eq('anilist_id', me)
    .order('last_obtained_at', { ascending: false })
    .limit(2000);
  return ((data ?? []) as Array<{ copies: number; last_obtained_at: string; card: DefinitionRow | null }>).flatMap((r) =>
    r.card ? [{ ...toView(r.card), copies: r.copies, obtainedAt: r.last_obtained_at }] : []
  );
}

/** Vitrinas de varios usuarios a la vez (perfil, ranking de la Arena). */
export async function getShowcases(userIds: number[]): Promise<Map<number, CardView[]>> {
  const out = new Map<number, CardView[]>();
  const ids = Array.from(new Set(userIds.filter((id) => Number.isFinite(id) && id > 0))).slice(0, 100);
  if (!ids.length) return out;
  const { data } = await db()
    .from('user_showcase')
    .select(`anilist_id, slot, card:card_definitions(${DEF_COLUMNS})`)
    .in('anilist_id', ids)
    .order('slot', { ascending: true });
  for (const r of (data ?? []) as Array<{ anilist_id: number; card: DefinitionRow | null }>) {
    if (!r.card) continue;
    out.set(r.anilist_id, [...(out.get(r.anilist_id) ?? []), toView(r.card)]);
  }
  return out;
}

export async function setShowcase(me: number, cardIds: number[]): Promise<{ ok: boolean; error?: string }> {
  const ids = Array.from(new Set(cardIds.map((id) => Math.trunc(Number(id))).filter((id) => id > 0))).slice(0, SHOWCASE_SLOTS);
  const { data, error } = await db().rpc('set_showcase', { p_user: me, p_cards: ids });
  if (error || data !== 'ok') return { ok: false, error: data === 'not_owned' ? 'Solo puedes fijar cartas que tienes.' : 'No se pudo guardar la vitrina.' };
  return { ok: true };
}

/** Resumen para el perfil: vitrina, sobres sin abrir y total de cartas. */
export async function getProfileCromos(me: number): Promise<{ showcase: CardView[]; unopened: number; totalCards: number }> {
  await syncProgressRewards(me).catch(() => 0);
  const [showcases, { count: unopened }, { count: totalCards }] = await Promise.all([
    getShowcases([me]),
    db().from('user_packs').select('id', { count: 'exact', head: true }).eq('anilist_id', me).is('opened_at', null),
    db().from('user_cards').select('card_id', { count: 'exact', head: true }).eq('anilist_id', me),
  ]);
  return { showcase: showcases.get(me) ?? [], unopened: unopened ?? 0, totalCards: totalCards ?? 0 };
}
