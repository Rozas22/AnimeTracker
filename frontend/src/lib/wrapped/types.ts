// Kurama Wrapped: tipos compartidos (servidor y pantalla).
import type { Rarity } from '@/lib/cromos/rarity';

export interface WrappedAnime {
  id: number;
  title: string;
  coverUrl: string | null;
  episodes: number;
}

export interface WrappedData {
  version: 1;
  year: number;
  /** Hasta cuándo llegan los datos (ISO) */
  through: string;
  /** true mientras aún se está leyendo la actividad de AniList (primera vez) */
  partial: boolean;
  /** Congelado: el año ya terminó */
  final: boolean;

  anime: {
    episodes: number;
    minutes: number;
    /** Animes con al menos un episodio este año */
    titles: number;
    completed: number;
    rewatchedEpisodes: number;
    top: WrappedAnime[];
    genres: Array<{ name: string; episodes: number }>;
    studio: string | null;
    /** Episodios por mes (0 = enero) */
    byMonth: number[];
    busiestMonth: number | null;
    activeDays: number;
    longestStreak: number;
    bestDay: { date: string; episodes: number } | null;
    /** Animes del año en curso (temporadas de este año) */
    seasonalShare: number;
    /** Días en que se añadieron muchos animes de golpe (importación de lista): no cuentan como vistos */
    importedTitles: number;
    /** Episodios de series marcadas como completadas de golpe (sin episodios antes): aparte del total */
    bulkEpisodes: number;
  };

  level: {
    start: number;
    end: number;
    titleEnd: string;
  };

  arena: {
    /** Puntos de quiz acumulados. En 2026 es todo lo hecho desde que existe Kurama */
    quizPointsLifetime: number | null;
    answers: number;
    correct: number;
    /** Desde cuándo hay respuestas guardadas (las del quiz se guardan desde el 19-11-2026) */
    answersSince: string | null;
    challengePlays: number;
    bestChallenge: number | null;
    monthsWon: number[];
    leagueMonths: Array<{ month: number; points: number; rank: number | null }>;
  };

  cromos: {
    packsOpened: number;
    packsByType: Record<string, number>;
    cards: number;
    byRarity: Record<Rarity, number>;
    best: { name: string; imageUrl: string | null; anime: string | null; rarity: Rarity } | null;
    coinsEarned: number;
    coinsFromRecycling: number;
    setsCompleted: number;
  };

  persona: { key: PersonaKey; title: string; line: string };
}

export type PersonaKey = 'maratonista' | 'temporada' | 'arena' | 'coleccionista' | 'explorador' | 'fiel' | 'recien';

/** Acumulados de la actividad de AniList (estado interno, no se enseña tal cual) */
export interface MediaAgg {
  t: string;
  c: string | null;
  eps: number;
  /** Último episodio visto este año (para contar el final al completar) */
  last: number;
  total: number | null;
  dur: number | null;
  g: string[];
  s: string | null;
  sy: number | null;
  done?: boolean;
}

export interface ActivityAgg {
  episodes: number;
  minutes: number;
  rewatched: number;
  byMonth: number[];
  /** Episodios por día del año: 'MM-DD' → episodios */
  days: Record<string, number>;
  media: Record<string, MediaAgg>;
  imported: number;
  /** Días 'MM-DD' detectados como importación de lista */
  importDays: string[];
  /** Animes importados (no cuentan como vistos ni completados este año) */
  importedIds: number[];
  /** Episodios de animes marcados como completados sin episodios previos este año */
  bulk: number;
}

export interface ActivityState {
  v: 1;
  /** Actividades hasta este instante (s) ya están asentadas y sumadas en base */
  settledUntil: number;
  /** Ids asentados justo en settledUntil (para no contarlos dos veces) */
  settledIds: number[];
  base: ActivityAgg;
  /** true si la última lectura llegó hasta el final */
  complete: boolean;
}
