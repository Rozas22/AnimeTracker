// Solo servidor: cromos y sobres. Todas las recompensas pasan por funciones
// de Supabase que las dan una sola vez (supabase_migration_cromos.sql).
// No tocan los puntos de la liga ni del quiz.
import { randomInt } from 'node:crypto';
import { trackServerEvent } from '@/lib/telemetry';
import { createAdminClient } from '@/lib/supabase/server';
import { getUserAnimeCollectionAction } from '@/lib/anilist/actions';
import { buildPool, characterImages, drawCandidate, hasRealImage, type Candidate } from './pool';
import { grantChampionPrize } from './podium';
import { showcaseBonuses } from './bonuses';
import { COINS_PER_CORRECT_ANSWER, COINS_PER_RETO, LEVEL_TIER, MAX_REDEEMS_PER_DAY, PACKS, RARITIES, RARITY_RANK, SHOWCASE_SLOTS, type PackType, type Rarity } from './rarity';
import { parseEdition } from './champion';
import { refreshOwnedChampionCards } from './champion-server';
import type { CardView, CromosState, LevelUpResult, TributeResult, OpenPackResult, OwnedCard, PackView, RecycleResult, EvolveResult } from './types';

/* Las tablas de cromos no están en los tipos generados de Supabase */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => createAdminClient();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PACK_TYPES: readonly PackType[] = ['standard', 'season', 'epic', 'mythic'];
const startOfUtcDay = (): string => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z').toISOString();
const utcDay = (): string => new Date().toISOString().slice(0, 10);

export interface DefinitionRow {
  id: number;
  kind: 'character' | 'exclusive';
  anilist_character_id: number | null;
  evolvable?: boolean | null;
  name: string;
  image_url: string | null;
  anime_id: number | null;
  anime_title: string | null;
  rarity: Rarity;
  edition?: unknown;
}

export const toView = (d: DefinitionRow): CardView => ({
  id: d.id,
  name: d.name,
  characterId: d.anilist_character_id,
  evolvable: !!d.evolvable,
  imageUrl: d.image_url,
  animeId: d.anime_id,
  animeTitle: d.anime_title,
  rarity: d.rarity,
  kind: d.kind,
  champion: d.kind === 'exclusive' ? parseEdition(d.edition) : null,
});

export const DEF_COLUMNS = 'id, kind, anilist_character_id, name, image_url, anime_id, anime_title, rarity, edition, evolvable';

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

/**
 * XP extra de las cartas del escaparate por un guardado de progreso. La
 * calcula la base de datos (grant_card_xp, cromos v7) con tus cartas reales y
 * solo por episodios por encima del máximo ya registrado. Nunca lanza error.
 */
export async function grantCardXp(me: number, mediaId: number, progress: number, delta: number): Promise<number> {
  if (!(mediaId > 0) || delta === 0) return 0;
  try {
    const { data, error } = await db().rpc('grant_card_xp', {
      p_user: me,
      p_media: Math.trunc(mediaId),
      p_progress: Math.max(0, Math.trunc(progress)),
      p_delta: Math.trunc(delta),
    });
    if (error) throw new Error(error.message);
    return Number(data) || 0;
  } catch (e) {
    console.warn('[cromos] xp extra:', e instanceof Error ? e.message : e);
    return 0;
  }
}

/** Monedas por terminar el reto diario (una vez por día). */
export async function rewardRetoCompleted(me: number, day: string): Promise<void> {
  await grant(me, `reto:${day.slice(0, 10)}`, 'reto-monedas', null, 0, COINS_PER_RETO);
  // Épicas del escaparate: monedas extra (una vez por día, con tope). Solo
  // monedas: la puntuación del Reto y los PL de la liga no cambian.
  const showcase = (await getShowcases([me])).get(me) ?? [];
  const extra = showcaseBonuses(showcase).retoCoins;
  if (extra > 0) await grant(me, `reto-epica:${day.slice(0, 10)}`, 'reto-epica', null, 0, extra);
}

// ─── Puesta al día (idempotente) ──────────────────────────────────────────

/** Día en que se estrenaron los cromos: lo jugado desde entonces da premio aunque se perdiera. */
const CROMOS_LAUNCH = '2026-12-14';
/** Preguntas del quiz diario: con todas respondidas, el quiz cuenta como terminado. */
const QUIZ_SIZE = 5;

async function grant(me: number, key: string, source: string, packType: PackType | null, packs: number, coins: number): Promise<string | null> {
  const { data } = await db().rpc('grant_reward', {
    p_user: me,
    p_key: key.slice(0, 80),
    p_source: source,
    p_pack_type: packType,
    p_packs: packs,
    p_coins: coins,
    p_daily_cap: 0,
  });
  return (data as string) ?? null;
}

/**
 * Entrega lo que se pudo quedar sin dar: monedas del quiz y del reto desde el
 * estreno, el sobre del quiz terminado, los meses ganados en la Arena (también
 * los de antes de existir los cromos), los tramos de nivel (épico cada 10) y
 * el sobre del nivel con el que entraste. Cada cosa tiene su clave en
 * reward_grants, así que nunca se da dos veces. Devuelve los sobres nuevos.
 */
async function catchUpRewards(me: number): Promise<number> {
  const since = `${CROMOS_LAUNCH}T00:00:00Z`;
  const [{ data: user }, { data: granted }, { data: answers }, { data: plays }, { data: wins }] = await Promise.all([
    db().from('users').select('level, cards_enrolled_at').eq('anilist_id', me).maybeSingle(),
    db().from('reward_grants').select('reward_key').eq('anilist_id', me).limit(10000),
    db().from('quiz_answers').select('question_id, correct, answered_at').eq('anilist_id', me).gte('answered_at', since).limit(5000),
    db().from('challenge_plays').select('day').eq('anilist_id', me).not('finished_at', 'is', null).gte('day', CROMOS_LAUNCH).limit(2000),
    db().from('monthly_winners').select('month, year').eq('anilist_id', me).limit(500),
  ]);
  if (!user?.cards_enrolled_at) return 0;
  const have = new Set(((granted ?? []) as Array<{ reward_key: string }>).map((r) => r.reward_key));
  let packs = 0;
  const give = async (key: string, source: string, type: PackType | null, n: number, coins: number): Promise<void> => {
    if (have.has(key.slice(0, 80))) return;
    if ((await grant(me, key, source, type, n, coins)) === 'granted') packs += n;
  };

  // Quiz: monedas por acierto y sobre por terminarlo
  const perDay = new Map<string, number>();
  for (const a of (answers ?? []) as Array<{ question_id: string; correct: boolean; answered_at: string }>) {
    const day = new Date(a.answered_at).toISOString().slice(0, 10);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    if (a.correct) await give(`quiz-acierto:${day}:${a.question_id}`, 'quiz-monedas', null, 0, COINS_PER_CORRECT_ANSWER);
  }
  for (const [day, n] of perDay) if (n >= QUIZ_SIZE) await give(`quiz:${day}`, 'quiz', 'season', 1, 0);

  // Reto diario terminado: monedas
  for (const p of (plays ?? []) as Array<{ day: string }>) await give(`reto:${String(p.day).slice(0, 10)}`, 'reto-monedas', null, 0, COINS_PER_RETO);

  // Meses ganados en la Arena
  for (const w of (wins ?? []) as Array<{ month: number; year: number }>) {
    const tag = `${w.year}-${String(w.month).padStart(2, '0')}`;
    if (have.has(`campeon:${tag}`) && have.has(`carta-campeon:${tag}`)) continue;
    packs += await grantChampionPrize(db(), me, w.month, w.year);
  }

  // Niveles: un épico por cada tramo de 10 alcanzado y un sobre por el nivel con el que entraste
  const level = Math.max(0, Number(user.level) || 0);
  for (let tier = LEVEL_TIER; tier <= level; tier += LEVEL_TIER) await give(`nivel-tramo:${tier}`, 'nivel-tramo', 'epic', 1, 0);
  if (level > 0) await give('nivel-alta', 'nivel', 'standard', 1, 0);
  return packs;
}

/**
 * Cartas guardadas sin foto (el cartel NO IMAGE de AniList): si el personaje
 * ya tiene foto se arregla la carta; si no, se quita del álbum y se da un
 * sobre estándar a cambio (una vez por carta).
 */
async function repairBrokenCards(me: number): Promise<number> {
  const { data } = await db().from('user_cards').select(`card_id, card:card_definitions(${DEF_COLUMNS})`).eq('anilist_id', me).limit(2000);
  const broken = ((data ?? []) as Array<{ card_id: number; card: DefinitionRow | null }>).filter(
    (r) => r.card && r.card.kind === 'character' && !hasRealImage(r.card.image_url)
  );
  if (!broken.length) return 0;
  const images = await characterImages(broken.map((r) => r.card!.anilist_character_id ?? 0));
  if (!images) return 0; // AniList no responde: se intenta en la próxima visita
  let packs = 0;
  for (const r of broken) {
    const img = images.get(r.card!.anilist_character_id ?? 0);
    if (hasRealImage(img)) {
      await db().from('card_definitions').update({ image_url: img }).eq('id', r.card_id);
      continue;
    }
    await db().from('user_showcase').delete().eq('anilist_id', me).eq('card_id', r.card_id);
    await db().from('user_cards').delete().eq('anilist_id', me).eq('card_id', r.card_id);
    if ((await grant(me, `carta-sin-imagen:${r.card_id}`, 'reparacion', 'standard', 1, 0)) === 'granted') packs += 1;
  }
  return packs;
}

/** Todo lo pendiente: alta, progreso, puesta al día y cartas sin foto. Nunca lanza error. */
export async function syncAllRewards(me: number): Promise<number> {
  let given = 0;
  for (const step of [syncProgressRewards, catchUpRewards, repairBrokenCards, refreshOwnedChampionCards]) {
    try {
      given += await step(me);
    } catch (e) {
      console.warn('[cromos] puesta al día:', e instanceof Error ? e.message : e);
    }
  }
  return given;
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

/** Día de hoy en Madrid (AAAA-MM-DD): el mismo que usa claim_showcase_tribute */
function madridDay(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export async function getCromosState(me: number): Promise<CromosState> {
  const newPacks = await syncAllRewards(me);
  const [{ data: user }, { data: packs }, { count: totalCards }, { count: redeemed }, { data: tribute }] = await Promise.all([
    db().from('users').select('kurama_coins').eq('anilist_id', me).maybeSingle(),
    db().from('user_packs').select('id, pack_type, source, created_at').eq('anilist_id', me).is('opened_at', null).order('created_at', { ascending: true }).limit(100),
    db().from('user_cards').select('card_id', { count: 'exact', head: true }).eq('anilist_id', me),
    db().from('user_packs').select('id', { count: 'exact', head: true }).eq('anilist_id', me).eq('source', 'canje').gte('created_at', startOfUtcDay()),
    db().from('reward_grants').select('reward_key').eq('anilist_id', me).eq('reward_key', `tributo:${madridDay()}`).maybeSingle(),
  ]);
  return {
    coins: user?.kurama_coins ?? 0,
    packs: ((packs ?? []) as Array<{ id: string; pack_type: PackType; source: string; created_at: string }>).map(
      (p): PackView => ({ id: p.id, type: p.pack_type, source: p.source, createdAt: p.created_at })
    ),
    newPacks,
    totalCards: totalCards ?? 0,
    redeemsLeftToday: Math.max(0, MAX_REDEEMS_PER_DAY - (redeemed ?? 0)),
    tributeClaimedToday: Boolean(tribute),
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
  const defs = (data ?? []) as DefinitionRow[];
  // Una carta guardada sin foto se arregla con la foto que trae AniList ahora
  for (const d of defs) {
    if (hasRealImage(d.image_url)) continue;
    const fresh = cands.find((c) => c.characterId === d.anilist_character_id)?.imageUrl;
    if (!hasRealImage(fresh)) continue;
    await db().from('card_definitions').update({ image_url: fresh }).eq('id', d.id);
    d.image_url = fresh;
  }
  return new Map(defs.map((d) => [d.anilist_character_id!, d]));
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
    // La carta asegurada nunca baja de rareza: si AniList no da personajes de
    // esa rareza ahora (p. ej. límite de peticiones), el sobre no se abre.
    if (isLast && config.guaranteed && RARITY_RANK[card.rarity] < RARITY_RANK[config.guaranteed]) {
      return { ok: false, error: 'AniList va lento ahora mismo y no podemos asegurarte la mejor carta. Tu sobre sigue guardado: inténtalo en un rato.' };
    }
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
    .select(`copies, level, supreme, last_obtained_at, card:card_definitions(${DEF_COLUMNS})`)
    .eq('anilist_id', me)
    .order('last_obtained_at', { ascending: false })
    .limit(2000);
  return ((data ?? []) as Array<{ copies: number; level: number | null; supreme: boolean | null; last_obtained_at: string; card: DefinitionRow | null }>).flatMap((r) =>
    r.card && hasRealImage(r.card.image_url) ? [{ ...toView(r.card), copies: r.copies, level: r.level ?? 1, supreme: !!r.supreme, obtainedAt: r.last_obtained_at }] : []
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
  const rows = ((data ?? []) as Array<{ anilist_id: number; card: DefinitionRow | null }>).filter((r) => r.card && hasRealImage(r.card.image_url));
  // Nivel de cada carta fijada (el de la copia de su dueño): una consulta pequeña más
  const levels = new Map<string, number>();
  const supremes = new Set<string>();
  if (rows.length) {
    const { data: lv } = await db()
      .from('user_cards')
      .select('anilist_id, card_id, level, supreme')
      .in('anilist_id', Array.from(new Set(rows.map((r) => r.anilist_id))))
      .in('card_id', Array.from(new Set(rows.map((r) => r.card!.id))));
    for (const l of (lv ?? []) as Array<{ anilist_id: number; card_id: number; level: number | null; supreme: boolean | null }>) {
      levels.set(`${l.anilist_id}:${l.card_id}`, l.level ?? 1);
      if (l.supreme) supremes.add(`${l.anilist_id}:${l.card_id}`);
    }
  }
  for (const r of rows) {
    out.set(r.anilist_id, [...(out.get(r.anilist_id) ?? []), { ...toView(r.card!), level: levels.get(`${r.anilist_id}:${r.card!.id}`) ?? 1, supreme: supremes.has(`${r.anilist_id}:${r.card!.id}`) }]);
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
  await syncAllRewards(me);
  const [showcases, { count: unopened }, { count: totalCards }] = await Promise.all([
    getShowcases([me]),
    db().from('user_packs').select('id', { count: 'exact', head: true }).eq('anilist_id', me).is('opened_at', null),
    db().from('user_cards').select('card_id', { count: 'exact', head: true }).eq('anilist_id', me),
  ]);
  return { showcase: showcases.get(me) ?? [], unopened: unopened ?? 0, totalCards: totalCards ?? 0 };
}

// ─── Reciclar repetidas ───────────────────────────────────────────────────
// Lo hace todo la base de datos en una transacción (recycle_duplicates /
// recycle_all_duplicates): comprueba que te queda 1 copia, bloquea las
// exclusivas y apunta la operación en reward_grants con una clave única, así
// que un doble clic o un reintento con el mismo requestId nunca paga dos veces.

const RECYCLE_ERRORS: Record<string, string> = {
  not_enough: 'Siempre te quedas con al menos 1 copia de cada carta.',
  blocked: 'Las cartas exclusivas de campeón no se pueden reciclar.',
  nothing: 'No tienes cartas repetidas que reciclar.',
  invalid: 'No se pudo reciclar esa carta.',
};

type RecycleRow = { status?: string; gained?: number; coins?: number; recycled?: number; copies?: number };

function toRecycleResult(row: RecycleRow | null): RecycleResult {
  const status = row?.status ?? 'invalid';
  if (status === 'ok') return { ok: true, gained: row?.gained ?? 0, coins: row?.coins, recycled: row?.recycled ?? 0, copiesLeft: row?.copies };
  // La misma petición ya se cobró: no es un error, solo no se paga otra vez
  if (status === 'already') return { ok: true, gained: 0, coins: row?.coins, recycled: 0 };
  return { ok: false, error: RECYCLE_ERRORS[status] ?? RECYCLE_ERRORS.invalid };
}

const recycleKey = (requestId: string): string | null => {
  const id = String(requestId ?? '').toLowerCase();
  return UUID_RE.test(id) ? `reciclaje:${id}` : null;
};

export async function recycleDuplicates(me: number, cardId: number, count: number, requestId: string): Promise<RecycleResult> {
  const key = recycleKey(requestId);
  const n = Math.floor(Number(count));
  if (!key || !Number.isSafeInteger(cardId) || cardId <= 0 || !(n >= 1 && n <= 999)) return { ok: false, error: RECYCLE_ERRORS.invalid };
  const { data, error } = await db().rpc('recycle_duplicates', { p_user: me, p_card: cardId, p_count: n, p_key: key });
  if (error) {
    console.warn('[cromos] reciclar:', error.message);
    return { ok: false, error: 'No se pudo reciclar. Tus cartas siguen igual.' };
  }
  return toRecycleResult(data as RecycleRow);
}

export async function recycleAllDuplicates(me: number, requestId: string): Promise<RecycleResult> {
  const key = recycleKey(requestId);
  if (!key) return { ok: false, error: RECYCLE_ERRORS.invalid };
  const { data, error } = await db().rpc('recycle_all_duplicates', { p_user: me, p_key: key });
  if (error) {
    console.warn('[cromos] reciclar todas:', error.message);
    return { ok: false, error: 'No se pudo reciclar. Tus cartas siguen igual.' };
  }
  return toRecycleResult(data as RecycleRow);
}

// ─── Subir de nivel un cromo ──────────────────────────────────────────────
// Todo lo decide level_up_card (supabase_migration_cromos_v4.sql): coste,
// copias, monedas y una clave única por petición para no cobrar dos veces.

const LEVEL_ERRORS: Record<string, string> = {
  not_owned: 'Esa carta no es tuya.',
  max: 'Esta carta ya está al nivel máximo.',
  blocked: 'Las cartas exclusivas de campeón no suben de nivel.',
  not_enough: 'Te faltan copias repetidas de esta carta.',
  no_coins: 'No tienes monedas suficientes.',
  invalid: 'No se pudo subir de nivel esa carta.',
};

type LevelRow = { status?: string; level?: number; copies?: number; spent?: number; coins?: number };

export async function levelUpCard(me: number, cardId: number, requestId: string, useCoins: boolean): Promise<LevelUpResult> {
  const id = String(requestId ?? '').toLowerCase();
  if (!UUID_RE.test(id) || !Number.isSafeInteger(cardId) || cardId <= 0) return { ok: false, error: LEVEL_ERRORS.invalid };
  const { data, error } = await db().rpc('level_up_card', { p_user: me, p_card: cardId, p_key: `mejora:${id}`, p_allow_coins: Boolean(useCoins) });
  if (error) {
    console.warn('[cromos] subir de nivel:', error.message);
    return { ok: false, error: 'No se pudo subir de nivel. Tu carta sigue igual.' };
  }
  const row = (data ?? null) as LevelRow | null;
  const status = row?.status ?? 'invalid';
  // La misma petición ya se cobró: se devuelve cómo quedó, sin cobrar otra vez
  if (status === 'ok' || status === 'already') return { ok: true, level: row?.level, copiesLeft: row?.copies, spent: row?.spent ?? 0, coins: row?.coins };
  // 'invalid' con datos válidos suele ser la base de datos con otra versión de
  // level_up_card (p. ej. una que espera otra clave): que quede en los logs
  if (status === 'invalid' || !LEVEL_ERRORS[status]) console.warn('[cromos] level_up_card respondió', status, 'para la carta', cardId);
  return { ok: false, error: LEVEL_ERRORS[status] ?? LEVEL_ERRORS.invalid };
}

// ─── Evolución a Supremo ──────────────────────────────────────────────────
// Todo lo decide evolve_card_supreme (supabase_migration_cromos_v8.sql):
// evolucionable, Nv. 5, copias repetidas y una clave única por petición.

const EVOLVE_ERRORS: Record<string, string> = {
  not_owned: 'Esa carta no es tuya.',
  not_evolvable: 'Esta carta no puede evolucionar.',
  already_supreme: 'Esta carta ya es Supremo.',
  needs_max: 'Primero sube la carta a Nv. 5 (Maestría).',
  not_enough: 'Te faltan copias repetidas de esta carta.',
  invalid: 'No se pudo evolucionar esa carta.',
};

export async function evolveCardSupreme(me: number, cardId: number, requestId: string): Promise<EvolveResult> {
  const id = String(requestId ?? '').toLowerCase();
  if (!UUID_RE.test(id) || !Number.isSafeInteger(cardId) || cardId <= 0) return { ok: false, error: EVOLVE_ERRORS.invalid };
  const { data, error } = await db().rpc('evolve_card_supreme', { p_user: me, p_card: cardId, p_key: `supremo:${id}` });
  if (error) {
    console.warn('[cromos] evolucionar:', error.message);
    return { ok: false, error: 'No se pudo evolucionar. Tu carta sigue igual.' };
  }
  const row = (data ?? null) as { status?: string; copies?: number; used?: number } | null;
  const status = row?.status ?? 'invalid';
  if (status === 'ok' || status === 'already') return { ok: true, copiesLeft: row?.copies, used: row?.used ?? 0 };
  return { ok: false, error: EVOLVE_ERRORS[status] ?? EVOLVE_ERRORS.invalid };
}

// ─── Tributo diario de la vitrina ─────────────────────────────────────────
// claim_showcase_tribute (cromos v5) suma lo que da cada carta de la vitrina
// según su nivel y lo paga una vez al día (día de Madrid).

type TributeRow = { status?: string; gained?: number; coins?: number };

export async function claimShowcaseTribute(me: number): Promise<TributeResult> {
  const { data, error } = await db().rpc('claim_showcase_tribute', { p_user: me });
  if (error) {
    console.warn('[cromos] tributo:', error.message);
    return { ok: false, error: 'No se pudo recoger el tributo. Inténtalo de nuevo.' };
  }
  const row = (data ?? null) as TributeRow | null;
  switch (row?.status) {
    case 'ok':
      return { ok: true, gained: row.gained ?? 0, coins: row.coins };
    case 'already':
      return { ok: true, gained: 0, coins: row.coins, already: true };
    case 'nothing':
      return { ok: false, error: 'Pon cartas de personaje en tu escaparate para recibir tributo.' };
    default:
      console.warn('[cromos] claim_showcase_tribute respondió', row?.status);
      return { ok: false, error: 'No se pudo recoger el tributo. Inténtalo de nuevo.' };
  }
}
