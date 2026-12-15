// Rarezas, sobres y probabilidades. Se comparte entre servidor y navegador:
// las probabilidades se enseñan en la app tal cual se usan al abrir.

export type Rarity = 'common' | 'rare' | 'epic' | 'mythic';
export type PackType = 'standard' | 'season' | 'epic' | 'mythic';

export const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'mythic'];

export interface RarityStyle {
  label: string;
  /** Color principal del marco y del brillo */
  color: string;
  /** Segundo color del degradado holográfico */
  accent: string;
  /** 0-1: cuánto brillo holográfico lleva la carta */
  holo: number;
}

export const RARITY_STYLES: Record<Rarity, RarityStyle> = {
  common: { label: 'Común', color: '#9aa4b2', accent: '#cbd5e1', holo: 0.15 },
  rare: { label: 'Rara', color: '#38bdf8', accent: '#a78bfa', holo: 0.45 },
  epic: { label: 'Épica', color: '#c084fc', accent: '#f472b6', holo: 0.75 },
  mythic: { label: 'Mítica', color: '#d9f99d', accent: '#fbbf24', holo: 1 },
};

/** Rareza de un personaje según sus favoritos en AniList. */
export function rarityFromFavourites(favourites: number): Rarity {
  // Unos 30 personajes de AniList pasan de 20.000 (el n.º 1 ronda los 40.000)
  if (favourites >= 20_000) return 'mythic';
  if (favourites >= 8_000) return 'epic';
  if (favourites >= 1_000) return 'rare';
  return 'common';
}

export interface PackConfig {
  label: string;
  description: string;
  cards: number;
  /** Probabilidades (en %) de cada carta normal */
  odds: Record<Rarity, number>;
  /** La última carta es como mínimo de esta rareza */
  guaranteed: Rarity | null;
  /** Precio en monedas Kurama (null = no se puede canjear) */
  price: number | null;
  /** Modelo 3D en /public/models y su imagen de reserva */
  model: string;
  poster: string;
}

export const PACKS: Record<PackType, PackConfig> = {
  standard: {
    label: 'Sobre estándar',
    description: 'Personajes de los animes de tu lista.',
    cards: 4,
    odds: { common: 70, rare: 24, epic: 5, mythic: 1 },
    guaranteed: 'rare',
    price: 100,
    model: '/models/sobre-estandar.glb',
    poster: '/models/sobre-estandar.webp',
  },
  season: {
    label: 'Sobre de temporada',
    description: 'Personajes de los animes de esta temporada.',
    cards: 4,
    odds: { common: 65, rare: 27, epic: 7, mythic: 1 },
    guaranteed: 'rare',
    price: 150,
    model: '/models/sobre-temporada.glb',
    poster: '/models/sobre-temporada.webp',
  },
  epic: {
    label: 'Sobre épico',
    description: 'Más cartas y una épica asegurada.',
    cards: 5,
    odds: { common: 50, rare: 35, epic: 12, mythic: 3 },
    guaranteed: 'epic',
    price: 400,
    model: '/models/sobre-epico.glb',
    poster: '/models/sobre-epico.webp',
  },
  mythic: {
    label: 'Sobre mítico Kurama',
    description: 'Solo para ganadores: una mítica asegurada.',
    cards: 5,
    odds: { common: 0, rare: 50, epic: 38, mythic: 12 },
    guaranteed: 'mythic',
    price: null,
    model: '/models/sobre-mitico.glb',
    poster: '/models/sobre-mitico.webp',
  },
};

export const RARITY_RANK: Record<Rarity, number> = { common: 0, rare: 1, epic: 2, mythic: 3 };

/** Cuántas monedas da cada acierto del quiz. */
export const COINS_PER_CORRECT_ANSWER = 10;
/** Monedas por terminar el reto diario (una vez al día). */
export const COINS_PER_RETO = 30;
/** Cada cuántos niveles hay un sobre épico de tramo. */
export const LEVEL_TIER = 10;
/** Canjes de monedas por sobre permitidos al día. */
export const MAX_REDEEMS_PER_DAY = 3;
/** Cartas que caben en la vitrina. */
export const SHOWCASE_SLOTS = 3;

/**
 * Monedas por cada copia repetida que se recicla. Deben coincidir con
 * public.recycle_value() en la base de datos, que es la que paga.
 * Un sobre estándar cuesta 100: reciclar nunca da más que abrir.
 */
export const RECYCLE_VALUES: Record<Rarity, number> = { common: 5, rare: 15, epic: 40, mythic: 120 };
