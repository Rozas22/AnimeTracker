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
  /**
   * Modelo 3D (.glb) e imagen (.webp) del sobre en /public/models. null =
   * todavía no se han subido: se ve el sobre dibujado y no se pide nada (antes
   * se pedían igual y cada sobre daba un 404 en la consola). Al subir los
   * archivos, poner aquí su ruta, p. ej. '/models/sobre-estandar.glb'.
   */
  model: string | null;
  poster: string | null;
}

export const PACKS: Record<PackType, PackConfig> = {
  standard: {
    label: 'Sobre estándar',
    description: 'Personajes de los animes de tu lista.',
    cards: 4,
    odds: { common: 70, rare: 24, epic: 5, mythic: 1 },
    guaranteed: 'rare',
    price: 100,
    model: null,
    poster: null,
  },
  season: {
    label: 'Sobre de temporada',
    description: 'Personajes de los animes de esta temporada.',
    cards: 4,
    odds: { common: 65, rare: 27, epic: 7, mythic: 1 },
    guaranteed: 'rare',
    price: 150,
    model: null,
    poster: null,
  },
  epic: {
    label: 'Sobre épico',
    description: 'Más cartas y una épica asegurada.',
    cards: 5,
    odds: { common: 50, rare: 35, epic: 12, mythic: 3 },
    guaranteed: 'epic',
    price: 400,
    model: null,
    poster: null,
  },
  mythic: {
    label: 'Sobre mítico Kurama',
    description: 'Solo para ganadores: una mítica asegurada.',
    cards: 5,
    odds: { common: 0, rare: 50, epic: 38, mythic: 12 },
    guaranteed: 'mythic',
    price: null,
    model: null,
    poster: null,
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

// ─── Niveles de cromo (Nv. 1 a Nv. 5) ─────────────────────────────────────
// Deben coincidir con card_level_copies / card_level_coins / level_up_card en
// la base de datos, que es la que cobra. Aquí solo se usan para enseñar el coste.

export const MAX_CARD_LEVEL = 5;
/** Desde este nivel, las copias que falten se pueden pagar con monedas */
export const COIN_SUBSTITUTE_FROM = 3;
/** Cada copia que falte cuesta esto por el valor de reciclaje (reciclarla da 1x) */
export const COIN_SUBSTITUTE_FACTOR = 5;

const LEVEL_COPIES: Record<number, number> = { 2: 1, 3: 1, 4: 2, 5: 2 };
const LEVEL_COIN_FACTOR: Record<number, number> = { 2: 0, 3: 2, 4: 4, 5: 8 };

export interface CardLevelInfo {
  level: number;
  name: string;
  /** Multiplicador del poder de la carta */
  powerMult: number;
  /** Monedas al día que produce la carta en el escaparate (= showcase_tribute() en SQL) */
  production: number;
  /** % que suma al total del escaparate (= showcase_resonance() en SQL) */
  resonance: number;
  /** Qué estrena este nivel (para el resumen de la animación y el panel) */
  perks: string[];
}

/**
 * Lo que da cada nivel. Única fuente para la carta, el panel y la animación.
 * Producción y resonancia deben coincidir con showcase_tribute() y
 * showcase_resonance() (cromos v6), que son las que pagan. El poder es
 * informativo: no cuenta para la liga.
 */
export const CARD_LEVELS: Record<number, CardLevelInfo> = {
  1: { level: 1, name: 'Base', powerMult: 1, production: 1, resonance: 0, perks: [] },
  2: { level: 2, name: 'Pulida', powerMult: 1.2, production: 3, resonance: 0, perks: ['Esquinas biseladas y borde metálico'] },
  3: { level: 3, name: 'Brillante', powerMult: 1.5, production: 5, resonance: 5, perks: ['Resonancia: +5 % a todo el escaparate', 'Muescas en el marco y aura activa'] },
  4: { level: 4, name: 'Radiante', powerMult: 1.9, production: 8, resonance: 10, perks: ['Resonancia: +10 % a todo el escaparate', 'Marco dorado con esquineras', 'Brillo holográfico que sigue al cursor'] },
  5: { level: 5, name: 'Maestría', powerMult: 2.5, production: 12, resonance: 15, perks: ['Resonancia: +15 % a todo el escaparate', 'Marco de Maestría con cresta y borde de fuego', 'Imagen a toda la carta'] },
};

export const LEVEL_NAMES: Record<number, string> = Object.fromEntries(Object.values(CARD_LEVELS).map((l) => [l.level, l.name]));

/** Poder base de cada rareza (nivel 1) */
export const BASE_POWER: Record<Rarity, number> = { common: 10, rare: 20, epic: 35, mythic: 50 };

/**
 * Estado Supremo (cromos v8): tras Maestría, las cartas evolucionables pueden
 * evolucionar gastando copias repetidas. La carta sigue en Nv. 5; Supremo
 * mejora producción, resonancia, poder y su ventaja de rareza. Debe
 * coincidir con supreme_copies / claim_showcase_tribute (v8).
 */
export const SUPREME = { name: 'Supremo', copies: 5, production: 18, resonance: 20, powerMult: 3 } as const;

export const clampLevel = (level: number | undefined): number => Math.min(MAX_CARD_LEVEL, Math.max(1, Math.trunc(level ?? 1)));

/** Poder de una carta según rareza y nivel */
export function cardPower(rarity: Rarity, level?: number, supreme = false): number {
  return Math.round(BASE_POWER[rarity] * (supreme ? SUPREME.powerMult : CARD_LEVELS[clampLevel(level)]!.powerMult));
}

/** Monedas al día que produce en el escaparate */
export function cardTribute(level?: number, supreme = false): number {
  return supreme ? SUPREME.production : CARD_LEVELS[clampLevel(level)]!.production;
}

/** % de resonancia que aporta al escaparate */
export function cardResonance(level?: number, supreme = false): number {
  return supreme ? SUPREME.resonance : CARD_LEVELS[clampLevel(level)]!.resonance;
}

export interface ShowcaseTributeBreakdown {
  /** Suma de lo que produce cada carta */
  production: number;
  /** % total de resonancia */
  resonance: number;
  /** Lo que se cobra al día: producción × (1 + resonancia), redondeado */
  total: number;
}

/**
 * Tributo diario del escaparate a partir de los niveles de sus cartas de
 * personaje. Mismo cálculo que claim_showcase_tribute (cromos v6).
 */
export function showcaseTribute(levels: Array<number | { level?: number; supreme?: boolean }>, rarityCoins = 0): ShowcaseTributeBreakdown {
  // rarityCoins: lo que suman las cartas por su rareza (showcaseBonuses en bonuses.ts, cromos v7)
  const items = levels.map((l) => (typeof l === 'number' ? { level: l, supreme: false } : { level: l.level, supreme: !!l.supreme }));
  const production = items.reduce((s, l) => s + cardTribute(l.level, l.supreme), 0) + rarityCoins;
  const resonance = items.reduce((s, l) => s + cardResonance(l.level, l.supreme), 0);
  return { production, resonance, total: Math.round((production * (100 + resonance)) / 100) };
}

export interface LevelCost {
  to: number;
  /** Copias repetidas que pide el nivel */
  copies: number;
  /** Copias repetidas tuyas que se usarían */
  useCopies: number;
  /** Copias que faltan */
  missing: number;
  /** Se pueden pagar con monedas las que faltan */
  canSubstitute: boolean;
  /** Monedas del nivel (sin contar las copias que falten) */
  coins: number;
  /** Monedas si se pagan con monedas las copias que faltan */
  coinsWithSubstitute: number;
}

/** Coste de subir una carta desde `level` teniendo `copies` copias (null si ya está al máximo). */
export function levelCost(rarity: Rarity, level: number, copies: number): LevelCost | null {
  const to = level + 1;
  if (to > MAX_CARD_LEVEL) return null;
  const need = LEVEL_COPIES[to]!;
  const useCopies = Math.max(0, Math.min(copies - 1, need));
  const missing = need - useCopies;
  const coins = RECYCLE_VALUES[rarity] * LEVEL_COIN_FACTOR[to]!;
  return {
    to,
    copies: need,
    useCopies,
    missing,
    canSubstitute: to >= COIN_SUBSTITUTE_FROM,
    coins,
    coinsWithSubstitute: coins + missing * COIN_SUBSTITUTE_FACTOR * RECYCLE_VALUES[rarity],
  };
}
