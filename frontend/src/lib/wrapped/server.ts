// Solo servidor: Kurama Wrapped.
//
// · El Wrapped del año en curso se ve durante todo diciembre. Se guarda en
//   wrapped_snapshots y se actualiza como mucho cada 6 horas: de AniList solo
//   se lee la actividad nueva (activity_state), y de Supabase solo recuentos.
// · El 1 de enero un cron congela el del año que termina (finalized_at); a
//   partir de ahí no cambia y queda como histórico.
// · No toca monthly_quiz_points ni el cálculo de la liga. No guarda imágenes.
import { serviceClient } from '@/lib/supabase/service';
import { getUserAnimeCollectionAction } from '@/lib/anilist/actions';
import { RARITY_RANK, type Rarity } from '@/lib/cromos/rarity';
import { emptyState, readYearActivity } from './anilist-activity';
import { animeSection, levelSection, personaFor } from './compute';
import type { ActivityState, WrappedData } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => serviceClient();

/** Mes en que se abre el Wrapped (0 = enero): diciembre */
export const WRAPPED_MONTH = 11;
/** Primer año con Wrapped */
export const FIRST_WRAPPED_YEAR = 2026;
const REFRESH_MS = 6 * 3_600_000;
/** Las respuestas del quiz se guardan una a una desde esta fecha */
const QUIZ_ANSWERS_SINCE = '2026-11-19';

export function wrappedWindow(now = new Date()): { year: number; open: boolean } {
  return { year: now.getUTCFullYear(), open: now.getUTCMonth() === WRAPPED_MONTH };
}

const yearRange = (year: number): { from: string; to: string } => ({
  from: new Date(Date.UTC(year, 0, 1)).toISOString(),
  to: new Date(Date.UTC(year + 1, 0, 1)).toISOString(),
});

interface SnapshotRow {
  data: WrappedData | Record<string, never>;
  activity_state: ActivityState | Record<string, never>;
  computed_at: string;
  finalized_at: string | null;
  show_name: boolean;
}

async function loadSnapshot(me: number, year: number): Promise<SnapshotRow | null> {
  const { data } = await db().from('wrapped_snapshots').select('data, activity_state, computed_at, finalized_at, show_name').eq('anilist_id', me).eq('year', year).maybeSingle();
  return (data as SnapshotRow | null) ?? null;
}

const isState = (s: unknown): s is ActivityState => Boolean(s && typeof s === 'object' && (s as ActivityState).v === 1);
const isData = (d: unknown): d is WrappedData => Boolean(d && typeof d === 'object' && (d as WrappedData).version === 1);

/** Quiz, reto, liga y cromos del año (todo de Supabase, solo recuentos). */
async function kuramaSections(me: number, year: number): Promise<{ arena: WrappedData['arena']; cromos: WrappedData['cromos']; user: { animePoints: number; quizPoints: number | null } }> {
  const { from, to } = yearRange(year);
  const [user, answers, correct, plays, league, packs, cards, grants] = await Promise.all([
    db().from('users').select('anime_points, quiz_points').eq('anilist_id', me).maybeSingle(),
    db().from('quiz_answers').select('question_id', { count: 'exact', head: true }).eq('anilist_id', me).gte('answered_at', from).lt('answered_at', to),
    db().from('quiz_answers').select('question_id', { count: 'exact', head: true }).eq('anilist_id', me).eq('correct', true).gte('answered_at', from).lt('answered_at', to),
    db().from('challenge_plays').select('score').eq('anilist_id', me).not('finished_at', 'is', null).gte('day', from.slice(0, 10)).lt('day', to.slice(0, 10)).limit(400),
    db().from('league_month_history').select('month, points, rank').eq('anilist_id', me).eq('year', year).order('month'),
    db().from('user_packs').select('pack_type').eq('anilist_id', me).gte('opened_at', from).lt('opened_at', to).limit(5000),
    db().from('user_cards').select('card:card_definitions(name, image_url, anime_title, rarity, favourites)').eq('anilist_id', me).gte('first_obtained_at', from).lt('first_obtained_at', to).limit(3000),
    db().from('reward_grants').select('source, coins').eq('anilist_id', me).gte('granted_at', from).lt('granted_at', to).limit(5000),
  ]);

  const scores = ((plays.data ?? []) as Array<{ score: number | null }>).map((p) => p.score ?? 0);
  const leagueRows = ((league.data ?? []) as Array<{ month: number; points: number; rank: number | null }>).map((r) => ({ month: r.month, points: r.points, rank: r.rank }));

  const packsByType: Record<string, number> = {};
  for (const p of (packs.data ?? []) as Array<{ pack_type: string }>) packsByType[p.pack_type] = (packsByType[p.pack_type] ?? 0) + 1;

  const byRarity: Record<Rarity, number> = { common: 0, rare: 0, epic: 0, mythic: 0 };
  let best: WrappedData['cromos']['best'] = null;
  let bestFav = -1;
  for (const r of (cards.data ?? []) as Array<{ card: { name: string; image_url: string | null; anime_title: string | null; rarity: Rarity; favourites: number | null } | null }>) {
    if (!r.card) continue;
    byRarity[r.card.rarity] += 1;
    const fav = r.card.favourites ?? 0;
    if (!best || RARITY_RANK[r.card.rarity] > RARITY_RANK[best.rarity] || (r.card.rarity === best.rarity && fav > bestFav)) {
      best = { name: r.card.name, imageUrl: r.card.image_url, anime: r.card.anime_title, rarity: r.card.rarity };
      bestFav = fav;
    }
  }

  let coinsEarned = 0;
  let coinsFromRecycling = 0;
  let setsCompleted = 0;
  for (const g of (grants.data ?? []) as Array<{ source: string; coins: number | null }>) {
    coinsEarned += g.coins ?? 0;
    if (g.source === 'reciclaje') coinsFromRecycling += g.coins ?? 0;
    if (g.source === 'coleccion') setsCompleted += 1;
  }

  const packsOpened = Object.values(packsByType).reduce((s, n) => s + n, 0);
  return {
    user: { animePoints: (user.data?.anime_points as number | null) ?? 0, quizPoints: (user.data?.quiz_points as number | null) ?? null },
    arena: {
      // En 2026 (el año en que nació Kurama) el acumulado es todo lo del año
      quizPointsLifetime: year === FIRST_WRAPPED_YEAR ? ((user.data?.quiz_points as number | null) ?? null) : null,
      answers: answers.count ?? 0,
      correct: correct.count ?? 0,
      answersSince: year === FIRST_WRAPPED_YEAR ? QUIZ_ANSWERS_SINCE : null,
      challengePlays: scores.length,
      bestChallenge: scores.length ? Math.max(...scores) : null,
      monthsWon: leagueRows.filter((r) => r.rank === 1).map((r) => r.month),
      leagueMonths: leagueRows,
    },
    cromos: {
      packsOpened,
      packsByType,
      cards: Object.values(byRarity).reduce((s, n) => s + n, 0),
      byRarity,
      best,
      coinsEarned,
      coinsFromRecycling,
      setsCompleted,
    },
  };
}

/** Animes completados según la lista de AniList (completedAt dentro del año). */
async function completedFromList(me: number, year: number): Promise<Array<{ id: number; day: string }>> {
  const res = await getUserAnimeCollectionAction({ userId: me }).catch(() => null);
  return (res?.data ?? []).flatMap((e) => {
    const c = e.completedAt;
    if (e.status !== 'COMPLETED' || !c?.year || c.year !== year || !c.month || !c.day) return [];
    return [{ id: e.mediaId, day: `${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}` }];
  });
}

/** Calcula (o pone al día) el Wrapped de un año y lo guarda. */
async function compute(me: number, year: number, prev: SnapshotRow | null, token: string | null, final: boolean): Promise<{ data: WrappedData; complete: boolean }> {
  const state = isState(prev?.activity_state) ? prev!.activity_state : emptyState(Math.floor(Date.UTC(year, 0, 1) / 1000));
  const [{ state: next, total }, kurama, listDone] = await Promise.all([
    readYearActivity(me, year, state, token),
    kuramaSections(me, year),
    year === new Date().getUTCFullYear() || final ? completedFromList(me, year) : Promise.resolve([]),
  ]);

  const anime = animeSection(year, total, { completedFromList: listDone });
  const level = levelSection(Math.floor(kurama.user.animePoints / 10), anime.episodes);
  const base = {
    version: 1 as const,
    year,
    through: new Date(Math.min(Date.now(), Date.UTC(year + 1, 0, 1) - 1)).toISOString(),
    partial: !next.complete,
    final: final && next.complete,
    anime,
    level,
    arena: kurama.arena,
    cromos: kurama.cromos,
  };
  const data: WrappedData = { ...base, persona: personaFor(base) };

  const now = new Date().toISOString();
  const { error } = await db()
    .from('wrapped_snapshots')
    .upsert(
      { anilist_id: me, year, data, activity_state: next, computed_at: now, finalized_at: data.final ? now : null, show_name: prev?.show_name ?? false },
      { onConflict: 'anilist_id,year' }
    );
  if (error) console.warn('[wrapped] guardar:', error.message);
  return { data, complete: next.complete };
}

export type WrappedResult =
  | { ok: true; data: WrappedData; showName: boolean }
  | { ok: false; reason: 'closed' | 'missing' | 'error' };

/**
 * Wrapped de un año para el usuario. El del año en curso solo en diciembre
 * (y se actualiza); los de años pasados, si quedaron guardados.
 */
export async function getWrapped(me: number, year: number, opts: { token?: string | null; now?: Date } = {}): Promise<WrappedResult> {
  const win = wrappedWindow(opts.now);
  if (!Number.isSafeInteger(year) || year < FIRST_WRAPPED_YEAR || year > win.year) return { ok: false, reason: 'missing' };
  const snap = await loadSnapshot(me, year);

  if (year < win.year) {
    // Año pasado: lo guardado. Si el cron aún no lo congeló, se termina ahora.
    if (snap?.finalized_at && isData(snap.data)) return { ok: true, data: snap.data, showName: snap.show_name };
    if (!snap) return { ok: false, reason: 'missing' };
    try {
      const { data } = await compute(me, year, snap, opts.token ?? null, true);
      return { ok: true, data, showName: snap.show_name };
    } catch {
      return isData(snap.data) ? { ok: true, data: snap.data, showName: snap.show_name } : { ok: false, reason: 'error' };
    }
  }

  if (!win.open) return { ok: false, reason: 'closed' };
  const fresh = snap && isData(snap.data) && !snap.data.partial && Date.now() - new Date(snap.computed_at).getTime() < REFRESH_MS;
  if (fresh) return { ok: true, data: snap!.data as WrappedData, showName: snap!.show_name };
  try {
    const { data } = await compute(me, year, snap, opts.token ?? null, false);
    return { ok: true, data, showName: snap?.show_name ?? false };
  } catch (e) {
    console.warn('[wrapped] calcular:', e instanceof Error ? e.message : e);
    return snap && isData(snap.data) ? { ok: true, data: snap.data, showName: snap.show_name } : { ok: false, reason: 'error' };
  }
}

/** Mostrar o no el nombre en la tarjeta compartible (oculto por defecto). */
export async function setWrappedShowName(me: number, year: number, show: boolean): Promise<boolean> {
  const { data, error } = await db().from('wrapped_snapshots').update({ show_name: show }).eq('anilist_id', me).eq('year', year).select('anilist_id');
  return !error && Array.isArray(data) && data.length > 0;
}

/**
 * Cron de enero: congela el Wrapped del año anterior de todos los usuarios con
 * actividad. Se puede llamar varias veces: solo hace lo que falte y se para
 * antes de agotar el tiempo (AniList limita a 30 peticiones por minuto).
 */
export async function finalizeYear(year: number, deadlineMs: number, now = new Date()): Promise<{ finalized: number; pending: number }> {
  if (year < FIRST_WRAPPED_YEAR || year >= now.getUTCFullYear()) return { finalized: 0, pending: 0 };
  const { data: users } = await db().from('users').select('anilist_id').gt('anime_points', 0).limit(5000);
  const { data: done } = await db().from('wrapped_snapshots').select('anilist_id').eq('year', year).not('finalized_at', 'is', null).limit(5000);
  const doneSet = new Set(((done ?? []) as Array<{ anilist_id: number }>).map((d) => Number(d.anilist_id)));
  const todo = ((users ?? []) as Array<{ anilist_id: number }>).map((u) => Number(u.anilist_id)).filter((id) => !doneSet.has(id));
  let finalized = 0;
  for (const id of todo) {
    if (Date.now() > deadlineMs) break;
    try {
      const snap = await loadSnapshot(id, year);
      const { complete } = await compute(id, year, snap, null, true);
      if (complete) finalized += 1;
    } catch (e) {
      console.warn('[wrapped] congelar:', e instanceof Error ? e.message : e);
    }
  }
  return { finalized, pending: todo.length - finalized };
}
