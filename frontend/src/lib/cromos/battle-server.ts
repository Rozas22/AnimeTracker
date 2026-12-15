// Solo servidor: batallas de cromos contra la vitrina de un amigo.
import { randomInt } from 'node:crypto';
import { serviceClient } from '@/lib/supabase/service';
import { getProfileAccess } from '@/lib/social/access';
import { notifyUser } from '@/lib/notifications/server';
import { getCollection, getShowcases } from './server';
import { simulateBattle, type BattleRound } from './battle';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => serviceClient();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface BattleResult {
  ok: boolean;
  error?: string;
  rounds?: BattleRound[];
  myScore?: number;
  theirScore?: number;
  coins?: number;
  /** Batallas que te quedan hoy */
  left?: number;
}

export interface BattleHistoryItem {
  id: string;
  /** Tú retaste (true) o te retaron (false) */
  attacker: boolean;
  rivalId: number;
  rivalName: string;
  myScore: number;
  theirScore: number;
  coins: number;
  createdAt: string;
}

const ERRORS: Record<string, string> = {
  invalid: 'No se pudo jugar esa batalla.',
  limit: 'Ya has jugado las 20 batallas de hoy. Vuelve mañana.',
  hidden: 'No puedes ver el perfil de esa persona.',
  empty: 'Su vitrina está vacía: no hay cartas contra las que luchar.',
  cards: 'Elige 3 cartas distintas tuyas.',
  self: 'No puedes retarte a ti mismo.',
};

async function nameOf(id: number): Promise<string> {
  const { data } = await db().from('users').select('username').eq('anilist_id', id).maybeSingle();
  return (data?.username as string | null) ?? `Usuario #${id}`;
}

export async function playBattle(me: number, opponent: number, cardIds: number[], requestId: string, adminMode: boolean): Promise<BattleResult> {
  const key = String(requestId ?? '').toLowerCase();
  const ids = Array.from(new Set((cardIds ?? []).map(Number))).filter((n) => Number.isSafeInteger(n) && n > 0);
  if (!UUID_RE.test(key) || !Number.isSafeInteger(opponent) || opponent <= 0) return { ok: false, error: ERRORS.invalid };
  if (ids.length !== 3 || cardIds.length !== 3) return { ok: false, error: ERRORS.cards };
  if (opponent === me && !adminMode) return { ok: false, error: ERRORS.self };

  // Repetir la misma petición devuelve la misma batalla
  const { data: prev } = await db()
    .from('card_battles')
    .select('challenger, challenger_score, opponent_score, rounds, coins')
    .eq('request_key', `batalla:${key}`)
    .maybeSingle();
  if (prev) {
    if (Number(prev.challenger) !== me) return { ok: false, error: ERRORS.invalid };
    return { ok: true, rounds: prev.rounds as BattleRound[], myScore: prev.challenger_score, theirScore: prev.opponent_score, coins: prev.coins };
  }

  const access = await getProfileAccess(me, opponent);
  if (!access.ok) return { ok: false, error: ERRORS.hidden };

  const [collection, showcases] = await Promise.all([getCollection(me), getShowcases([opponent])]);
  const byId = new Map(collection.map((c) => [c.id, c]));
  const mine = ids.map((id) => byId.get(id));
  if (mine.some((c) => !c)) return { ok: false, error: ERRORS.cards };
  const theirs = showcases.get(opponent) ?? [];
  if (!theirs.length) return { ok: false, error: ERRORS.empty };

  const outcome = simulateBattle(mine as NonNullable<(typeof mine)[number]>[], theirs, randomInt(1, 2 ** 31));
  const { data, error } = await db().rpc('record_card_battle', {
    p_user: me,
    p_opponent: opponent,
    p_key: `batalla:${key}`,
    p_my_score: outcome.myScore,
    p_opp_score: outcome.theirScore,
    p_rounds: outcome.rounds,
  });
  if (error) {
    console.warn('[cromos] batalla:', error.message);
    return { ok: false, error: ERRORS.invalid };
  }
  const row = (data ?? {}) as { status?: string; id?: string; coins?: number; left?: number };
  if (row.status === 'already') return playBattle(me, opponent, cardIds, requestId, adminMode);
  if (row.status !== 'ok') return { ok: false, error: ERRORS[row.status ?? 'invalid'] ?? ERRORS.invalid };

  if (opponent !== me) {
    const myName = await nameOf(me);
    const verdict = outcome.myScore > outcome.theirScore ? 'ha ganado' : outcome.myScore < outcome.theirScore ? 'ha perdido' : 'ha empatado';
    await notifyUser(opponent, [
      {
        kind: 'batalla',
        title: `${myName} ha retado a tu vitrina`,
        body: `${myName} ${verdict} ${outcome.myScore}–${outcome.theirScore} contra tus cartas. Puedes devolverle el reto desde su perfil.`,
        url: `/u/${me}`,
        // Uno por retador y día: las revanchas no llenan su campana
        key: `batalla:${me}:${new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })}`,
      },
    ]).catch(() => 0);
  }
  return { ok: true, rounds: outcome.rounds, myScore: outcome.myScore, theirScore: outcome.theirScore, coins: row.coins ?? 0, left: row.left };
}

export async function getBattleHistory(me: number): Promise<BattleHistoryItem[]> {
  const { data } = await db()
    .from('card_battles')
    .select('id, challenger, opponent, challenger_score, opponent_score, coins, created_at')
    .or(`challenger.eq.${me},opponent.eq.${me}`)
    .order('created_at', { ascending: false })
    .limit(20);
  const rows = (data ?? []) as Array<{ id: string; challenger: number; opponent: number; challenger_score: number; opponent_score: number; coins: number; created_at: string }>;
  const rivals = Array.from(new Set(rows.map((r) => (Number(r.challenger) === me ? Number(r.opponent) : Number(r.challenger)))));
  const names = new Map<number, string>();
  if (rivals.length) {
    const { data: us } = await db().from('users').select('anilist_id, username').in('anilist_id', rivals);
    for (const u of (us ?? []) as Array<{ anilist_id: number; username: string | null }>) names.set(Number(u.anilist_id), u.username ?? `Usuario #${u.anilist_id}`);
  }
  return rows.map((r) => {
    const attacker = Number(r.challenger) === me;
    const rivalId = attacker ? Number(r.opponent) : Number(r.challenger);
    return {
      id: r.id,
      attacker,
      rivalId,
      rivalName: names.get(rivalId) ?? `Usuario #${rivalId}`,
      myScore: attacker ? r.challenger_score : r.opponent_score,
      theirScore: attacker ? r.opponent_score : r.challenger_score,
      coins: attacker ? r.coins : 0,
      createdAt: r.created_at,
    };
  });
}

export interface BattleFriend {
  id: number;
  name: string;
}

/** Pestaña Batallas: tus amigos (comparten liga privada) y tu historial */
export async function getBattleHub(me: number): Promise<{ friends: BattleFriend[]; history: BattleHistoryItem[] }> {
  const { getFriendIds } = await import('@/lib/social/access');
  const [ids, history] = await Promise.all([getFriendIds(me), getBattleHistory(me)]);
  let friends: BattleFriend[] = [];
  if (ids.length) {
    const { data } = await db().from('users').select('anilist_id, username, profile_visibility').in('anilist_id', ids.slice(0, 100));
    friends = ((data ?? []) as Array<{ anilist_id: number; username: string | null; profile_visibility: string | null }>)
      .filter((u) => (u.profile_visibility ?? 'public') !== 'private')
      .map((u) => ({ id: Number(u.anilist_id), name: u.username ?? `Usuario #${u.anilist_id}` }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }
  return { friends, history };
}
