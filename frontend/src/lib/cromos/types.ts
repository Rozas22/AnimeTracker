import type { PackType, Rarity } from './rarity';

export interface CardView {
  id: number;
  name: string;
  imageUrl: string | null;
  animeId: number | null;
  animeTitle: string | null;
  rarity: Rarity;
  kind: 'character' | 'exclusive';
  /** Solo en las cartas de Campeón Mensual: qué mes, con cuántos puntos y su musa */
  champion?: ChampionEdition | null;
  /** Nivel de la copia de su dueño (1-5); sin dato = 1 */
  level?: number;
  /** Personaje de AniList (para buscar su ilustración alternativa en card-art.ts) */
  characterId?: number | null;
  /** Puede evolucionar a Supremo (cromos v8) */
  evolvable?: boolean;
  /** Tu copia es Supremo (tras Nv. 5) */
  supreme?: boolean;
}

export type AnimeSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export interface ChampionEdition {
  month: number;
  year: number;
  season: AnimeSeason;
  /** N.º de edición: agosto 2026 fue la 1 */
  edition: number;
  /** Puntos con los que se ganó el mes (null si no constan) */
  score: number | null;
  /** Personaje de la temporada que ilustra la carta (null = arte genérico) */
  muse: { name: string; anime: string } | null;
}

export interface OwnedCard extends CardView {
  copies: number;
  obtainedAt: string;
}

export interface PackView {
  id: string;
  type: PackType;
  source: string;
  createdAt: string;
}

export interface CromosState {
  coins: number;
  packs: PackView[];
  /** Sobres que se acaban de dar (bienvenida o progreso) para avisar */
  newPacks: number;
  totalCards: number;
  redeemsLeftToday: number;
  /** Ya se ha recogido hoy (día de Madrid) el tributo de la vitrina */
  tributeClaimedToday: boolean;
}

export interface TributeResult {
  ok: boolean;
  error?: string;
  /** Monedas recibidas ahora (0 si ya se había recogido) */
  gained?: number;
  /** Saldo final de monedas */
  coins?: number;
  /** Ya estaba recogido hoy */
  already?: boolean;
}

export interface OpenPackResult {
  ok: boolean;
  error?: string;
  type?: PackType;
  cards?: Array<CardView & { isNew: boolean }>;
}

export interface RecycleResult {
  ok: boolean;
  error?: string;
  /** Monedas ganadas en esta operación */
  gained?: number;
  /** Saldo final de monedas */
  coins?: number;
  /** Copias recicladas */
  recycled?: number;
  /** Copias que quedan de la carta (reciclaje de una sola carta) */
  copiesLeft?: number;
}

export interface EvolveResult {
  ok: boolean;
  error?: string;
  /** Copias que quedan */
  copiesLeft?: number;
  /** Copias gastadas */
  used?: number;
}

export interface LevelUpResult {
  ok: boolean;
  error?: string;
  /** Nivel nuevo de la carta */
  level?: number;
  /** Copias que quedan */
  copiesLeft?: number;
  /** Monedas gastadas */
  spent?: number;
  /** Saldo final de monedas */
  coins?: number;
}

/** Progreso de colección de un anime (sus personajes más queridos en AniList) */
export interface SetProgress {
  animeId: number;
  title: string;
  coverUrl: string | null;
  /** Personajes del set que ya tienes */
  owned: number;
  /** Personajes del set (hasta 15) */
  total: number;
  complete: boolean;
  /** Insignia "Coleccionista" conseguida (premio ya dado) */
  badge: boolean;
}

export interface CollectionSets {
  sets: SetProgress[];
  /** Sets que se acaban de completar en esta visita (para avisar) */
  newlyCompleted: string[];
}
