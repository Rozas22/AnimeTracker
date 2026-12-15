// Kurama Wrapped: convierte los acumulados en el resumen que se enseña.
// Funciones puras (sin red ni base de datos) para poder probarlas solas.
import { calculateLevel, getTitleForLevel } from '@/lib/league';
import type { ActivityAgg, PersonaKey, WrappedAnime, WrappedData } from './types';

export interface AnimeExtras {
  /** Animes con completedAt dentro del año (de la lista de AniList) */
  completedFromList: Array<{ id: number; day: string }>;
}

/** Racha más larga de días seguidos con algún episodio. */
export function longestStreak(year: number, days: Record<string, number>): number {
  const keys = Object.keys(days).filter((k) => (days[k] ?? 0) > 0).sort();
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const k of keys) {
    const t = Date.UTC(year, Number(k.slice(0, 2)) - 1, Number(k.slice(3, 5)));
    run = prev !== null && t - prev === 86_400_000 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

export function animeSection(year: number, agg: ActivityAgg, extras: AnimeExtras): WrappedData['anime'] {
  const media = Object.entries(agg.media).map(([id, m]) => ({ id: Number(id), ...m }));
  const watched = media.filter((m) => m.eps > 0);
  const top: WrappedAnime[] = [...watched]
    .sort((a, b) => b.eps - a.eps || a.t.localeCompare(b.t))
    .slice(0, 5)
    .map((m) => ({ id: m.id, title: m.t, coverUrl: m.c, episodes: m.eps }));

  const genres = new Map<string, number>();
  const studios = new Map<string, number>();
  let seasonal = 0;
  for (const m of watched) {
    for (const g of m.g) genres.set(g, (genres.get(g) ?? 0) + m.eps);
    if (m.s) studios.set(m.s, (studios.get(m.s) ?? 0) + m.eps);
    if (m.sy === year) seasonal += m.eps;
  }

  const completed = new Set(media.filter((m) => m.done).map((m) => m.id));
  // Completados según la lista (p. ej. entradas privadas sin actividad), sin contar importaciones
  const importDays = new Set(agg.importDays);
  const importedIds = new Set(agg.importedIds ?? []);
  for (const c of extras.completedFromList) if (!importDays.has(c.day) && !importedIds.has(c.id)) completed.add(c.id);

  let busiest: number | null = null;
  agg.byMonth.forEach((n, i) => {
    if (n > 0 && (busiest === null || n > (agg.byMonth[busiest] ?? 0))) busiest = i;
  });
  let bestDay: { date: string; episodes: number } | null = null;
  for (const [d, n] of Object.entries(agg.days)) if (!bestDay || n > bestDay.episodes) bestDay = { date: `${year}-${d}`, episodes: n };

  return {
    episodes: agg.episodes,
    minutes: Math.round(agg.minutes),
    titles: watched.length,
    completed: completed.size,
    rewatchedEpisodes: agg.rewatched,
    top,
    genres: Array.from(genres.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, episodes]) => ({ name, episodes })),
    studio: Array.from(studios.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    byMonth: agg.byMonth.slice(0, 12),
    busiestMonth: busiest,
    activeDays: Object.values(agg.days).filter((n) => n > 0).length,
    longestStreak: longestStreak(year, agg.days),
    bestDay,
    seasonalShare: agg.episodes > 0 ? Math.round((seasonal / agg.episodes) * 100) : 0,
    importedTitles: agg.imported,
    bulkEpisodes: agg.bulk ?? 0,
  };
}

/** Nivel al empezar y al acabar el año, a partir de los episodios totales. */
export function levelSection(totalEpisodesNow: number, episodesThisYear: number): WrappedData['level'] {
  const end = calculateLevel(Math.max(0, totalEpisodesNow)).computedLevel;
  const start = calculateLevel(Math.max(0, totalEpisodesNow - episodesThisYear)).computedLevel;
  return { start: Math.min(start, end), end, titleEnd: getTitleForLevel(end) };
}

const PERSONAS: Record<PersonaKey, { title: string; line: string }> = {
  maratonista: { title: 'Maratonista', line: 'Cuando una serie te engancha, no hay quien te pare.' },
  temporada: { title: 'Cazador de temporada', line: 'Vas al día con los estrenos del año.' },
  arena: { title: 'Gladiador de la Arena', line: 'El quiz y el reto diario son lo tuyo.' },
  coleccionista: { title: 'Coleccionista', line: 'Tu álbum de cromos no para de crecer.' },
  explorador: { title: 'Explorador', line: 'Pruebas de todo: géneros, estudios y épocas.' },
  fiel: { title: 'Fiel a sus series', line: 'Pocas series, pero las disfrutas a fondo.' },
  recien: { title: 'Recién llegado', line: 'Tu historia en Kurama acaba de empezar.' },
};

/** Un "perfil anime" del año, con reglas simples y explicables. */
export function personaFor(d: Omit<WrappedData, 'persona'>): WrappedData['persona'] {
  const a = d.anime;
  let key: PersonaKey;
  if (a.episodes < 12 && d.arena.answers < 10 && d.cromos.cards < 10) key = 'recien';
  else if ((a.bestDay?.episodes ?? 0) >= 12) key = 'maratonista';
  else if (a.seasonalShare >= 50 && a.episodes >= 24) key = 'temporada';
  else if (d.arena.answers >= 100 || d.arena.challengePlays >= 30 || d.arena.monthsWon.length > 0) key = 'arena';
  else if (d.cromos.cards >= 50) key = 'coleccionista';
  else if (a.genres.length >= 5 && a.titles >= 10) key = 'explorador';
  else key = 'fiel';
  return { key, ...PERSONAS[key] };
}
