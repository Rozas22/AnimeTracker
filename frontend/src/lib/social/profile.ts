// Solo servidor: datos del perfil de otra persona. Solo lo público de AniList
// (consulta sin token: AniList ya oculta listas privadas y entradas privadas)
// y lo que la app enseña en El Grupo. Nada de nombre real, edad, país,
// avatar ni horas de conexión: puede haber menores.
import { calculatePL, getLeagueInfo, resolveDisplayFrame, resolveUnifiedUserLevel } from '@/lib/league';
import { getShowcases } from '@/lib/cromos/server';
import { serviceClient } from '@/lib/supabase/service';
import type { CardView } from '@/lib/cromos/types';
import type { ProfileUserRow } from './access';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => serviceClient();

export interface ProfileAnime {
  id: number;
  title: string;
  cover: string | null;
  progress?: number;
  episodes?: number | null;
  score?: number;
}

export interface ProfileAnimeData {
  watching: ProfileAnime[];
  top: ProfileAnime[];
  stats: { count: number; episodes: number; hours: number; meanScore: number; completed: number } | null;
}

export interface FriendProfile {
  id: number;
  name: string;
  level: number;
  title: string;
  frame: string;
  leagueId: string;
  leagueName: string;
  totalPL: number;
  monthPL: number;
  streak: number;
  showcase: CardView[];
  cardCount: number;
  /** null = su lista de AniList no es pública o AniList no respondió */
  anime: ProfileAnimeData | null;
}

interface ListRow {
  progress: number | null;
  score: number | null;
  private: boolean | null;
  media: { id: number; title: { userPreferred: string | null } | null; coverImage: { large: string | null } | null; episodes: number | null; isAdult?: boolean | null } | null;
}

const QUERY = `
query ($id: Int) {
  User(id: $id) { statistics { anime { count episodesWatched minutesWatched meanScore statuses { status count } } } }
  watching: Page(perPage: 12) { mediaList(userId: $id, type: ANIME, status: CURRENT, sort: UPDATED_TIME_DESC) { progress score(format: POINT_10_DECIMAL) private media { id title { userPreferred } coverImage { large } episodes isAdult } } }
  top: Page(perPage: 20) { mediaList(userId: $id, type: ANIME, sort: SCORE_DESC) { progress score(format: POINT_10_DECIMAL) private media { id title { userPreferred } coverImage { large } episodes isAdult } } }
}`;

const toAnime = (r: ListRow): ProfileAnime | null =>
  r.media && !r.private && !r.media.isAdult
    ? { id: r.media.id, title: r.media.title?.userPreferred ?? 'Anime', cover: r.media.coverImage?.large ?? null, progress: r.progress ?? 0, episodes: r.media.episodes, score: r.score ?? 0 }
    : null;

export async function fetchPublicAnime(anilistId: number): Promise<ProfileAnimeData | null> {
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { id: anilistId } }),
      next: { revalidate: 3600, tags: [`anilist-public-${anilistId}`] },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: {
        User?: { statistics?: { anime?: { count: number; episodesWatched: number; minutesWatched: number; meanScore: number; statuses?: Array<{ status: string; count: number }> } } } | null;
        watching?: { mediaList?: ListRow[] } | null;
        top?: { mediaList?: ListRow[] } | null;
      };
    };
    const d = json.data;
    if (!d?.User) return null;
    const s = d.User.statistics?.anime;
    return {
      watching: (d.watching?.mediaList ?? []).map(toAnime).filter((a): a is ProfileAnime => !!a).slice(0, 8),
      top: (d.top?.mediaList ?? [])
        .map(toAnime)
        .filter((a): a is ProfileAnime => !!a && (a.score ?? 0) > 0)
        .slice(0, 8),
      stats: s && s.count > 0
        ? {
            count: s.count,
            episodes: s.episodesWatched,
            hours: Math.round(s.minutesWatched / 60),
            meanScore: Math.round((s.meanScore / 10) * 10) / 10,
            completed: s.statuses?.find((x) => x.status === 'COMPLETED')?.count ?? 0,
          }
        : null,
    };
  } catch {
    return null;
  }
}

export async function buildFriendProfile(user: ProfileUserRow): Promise<FriendProfile> {
  const levelData = resolveUnifiedUserLevel({
    supabaseAnimePoints: user.anime_points ?? 0,
    supabaseStoredLevel: user.level ?? 1,
    cardBonusXpCents: user.card_bonus_xp_cents ?? 0,
  });
  const totalPL = calculatePL(levelData.totalEpisodesWatched, user.quiz_points ?? 0);
  const league = getLeagueInfo(totalPL);
  const [showcases, countRes, anime] = await Promise.all([
    getShowcases([user.anilist_id]).catch(() => new Map<number, CardView[]>()),
    db().from('user_cards').select('card_id', { count: 'exact', head: true }).eq('anilist_id', user.anilist_id),
    fetchPublicAnime(user.anilist_id),
  ]);
  return {
    id: user.anilist_id,
    name: user.username ?? `Usuario #${user.anilist_id}`,
    level: levelData.computedLevel,
    title: levelData.userTitle,
    frame: resolveDisplayFrame(levelData.computedLevel, user.selected_frame),
    leagueId: league.id,
    leagueName: league.name,
    totalPL,
    monthPL: user.monthly_quiz_points ?? 0,
    streak: user.current_streak ?? 0,
    showcase: showcases.get(user.anilist_id) ?? [],
    cardCount: (countRes as { count?: number | null }).count ?? 0,
    anime,
  };
}
