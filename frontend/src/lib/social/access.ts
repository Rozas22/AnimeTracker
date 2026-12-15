// Solo servidor: quién puede ver el perfil de quién (y retarle).
// Amigos = personas con las que compartes al menos una liga privada activa.
import { serviceClient } from '@/lib/supabase/service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => serviceClient();

export interface ProfileUserRow {
  anilist_id: number;
  username: string | null;
  quiz_points: number | null;
  monthly_quiz_points: number | null;
  anime_points: number | null;
  level: number | null;
  current_streak: number | null;
  profile_visibility: string | null;
  selected_frame: string | null;
  card_bonus_xp_cents: number | null;
}

const USER_COLUMNS =
  'anilist_id, username, quiz_points, monthly_quiz_points, anime_points, level, current_streak, profile_visibility, selected_frame, card_bonus_xp_cents';

/** ¿Comparten alguna liga privada (sin estar expulsados)? */
export async function shareLeague(a: number, b: number): Promise<boolean> {
  if (a === b) return true;
  const { data } = await db()
    .from('private_league_members')
    .select('league_id, anilist_id')
    .in('anilist_id', [a, b])
    .is('removed_at', null)
    .limit(400);
  const seen = new Map<string, Set<number>>();
  for (const r of (data ?? []) as Array<{ league_id: string; anilist_id: number }>) {
    const s = seen.get(r.league_id) ?? new Set<number>();
    s.add(Number(r.anilist_id));
    if (s.size === 2) return true;
    seen.set(r.league_id, s);
  }
  return false;
}

export type ProfileAccess =
  | { ok: true; user: ProfileUserRow; friend: boolean; self: boolean }
  | { ok: false; reason: 'not_found' | 'private' | 'friends_only' };

/**
 * Público: cualquiera con sesión. Amigos: solo quien comparte liga privada.
 * Privado: solo su dueño. Nunca devuelve más columnas de las que se enseñan.
 */
export async function getProfileAccess(me: number, target: number): Promise<ProfileAccess> {
  if (!Number.isSafeInteger(target) || target <= 0) return { ok: false, reason: 'not_found' };
  const { data } = await db().from('users').select(USER_COLUMNS).eq('anilist_id', target).maybeSingle();
  const user = (data ?? null) as ProfileUserRow | null;
  if (!user) return { ok: false, reason: 'not_found' };
  const self = me === target;
  const friend = self || (await shareLeague(me, target));
  if (self) return { ok: true, user, friend, self };
  const vis = user.profile_visibility ?? 'public';
  if (vis === 'private') return { ok: false, reason: 'private' };
  if (vis === 'friends' && !friend) return { ok: false, reason: 'friends_only' };
  return { ok: true, user, friend, self };
}

/** Ids de tus amigos (para enlaces y rivales sugeridos) */
export async function getFriendIds(me: number): Promise<number[]> {
  const { data: mine } = await db().from('private_league_members').select('league_id').eq('anilist_id', me).is('removed_at', null).limit(50);
  const leagues = ((mine ?? []) as Array<{ league_id: string }>).map((r) => r.league_id);
  if (!leagues.length) return [];
  const { data } = await db().from('private_league_members').select('anilist_id').in('league_id', leagues).is('removed_at', null).limit(500);
  return Array.from(new Set(((data ?? []) as Array<{ anilist_id: number }>).map((r) => Number(r.anilist_id)).filter((id) => id !== me)));
}
