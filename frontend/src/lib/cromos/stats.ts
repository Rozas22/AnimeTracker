// Estadísticas del reverso de la carta (base para comparaciones y batallas).
//
// Cada rareza tiene un presupuesto de puntos que se reparte entre las cuatro
// estadísticas según el personaje: el reparto sale siempre igual para el
// mismo personaje (se deriva de su id) y ninguna baja del 15 %. Todo se
// multiplica por el multiplicador de nivel (el mismo que el Poder), así que
// escala de Nv. 1 a Nv. 5. Función pura: sirve igual en el servidor.

import { CARD_LEVELS, SUPREME, clampLevel, type Rarity } from './rarity';

export type StatKey = 'atk' | 'def' | 'spd' | 'spi';

export const STAT_LABELS: Record<StatKey, string> = { atk: 'Ataque', def: 'Defensa', spd: 'Velocidad', spi: 'Espíritu' };
export const STAT_KEYS: readonly StatKey[] = ['atk', 'def', 'spd', 'spi'];

/** Presupuesto de puntos en Nv. 1 por rareza */
export const STAT_BUDGET: Record<Rarity, number> = { common: 120, rare: 160, epic: 200, mythic: 240 };

export type CardRole = 'Atacante' | 'Guardián' | 'Veloz' | 'Místico';
const ROLE_BY_STAT: Record<StatKey, CardRole> = { atk: 'Atacante', def: 'Guardián', spd: 'Veloz', spi: 'Místico' };
export const ROLE_TEXT: Record<CardRole, string> = {
  Atacante: 'Golpea primero y fuerte.',
  Guardián: 'Aguanta y protege al equipo.',
  Veloz: 'Actúa antes que nadie.',
  Místico: 'Energía y efectos especiales.',
};

export interface CardStats {
  stats: Record<StatKey, number>;
  total: number;
  role: CardRole;
}

/** Número pseudoaleatorio estable a partir de una semilla (mulberry32) */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Reparto del personaje: 4 pesos que suman 1, ninguno por debajo de 0,15 */
export function statWeights(seed: number): Record<StatKey, number> {
  const rand = seeded(seed || 1);
  const raw = STAT_KEYS.map(() => 0.25 + rand());
  const sum = raw.reduce((s, v) => s + v, 0);
  // 0,6 se reparte en proporción y cada una tiene fijo 0,1 → mínimo ~0,15
  const w = raw.map((v) => 0.1 + (0.6 * v) / sum);
  return { atk: w[0]!, def: w[1]!, spd: w[2]!, spi: w[3]! };
}

export function cardStats(card: { id: number; characterId?: number | null; rarity: Rarity }, level?: number, supreme = false): CardStats {
  const mult = supreme ? SUPREME.powerMult : CARD_LEVELS[clampLevel(level)]!.powerMult;
  const weights = statWeights(card.characterId ?? card.id * 7919);
  const budget = STAT_BUDGET[card.rarity] * mult;
  const stats = Object.fromEntries(STAT_KEYS.map((k) => [k, Math.round(budget * weights[k])])) as Record<StatKey, number>;
  const top = STAT_KEYS.reduce((best, k) => (stats[k] > stats[best] ? k : best), 'atk' as StatKey);
  return { stats, total: STAT_KEYS.reduce((s, k) => s + stats[k], 0), role: ROLE_BY_STAT[top] };
}

/** Máximo posible de una estadística (mítica en Maestría con el reparto más alto), para las barras */
export const STAT_SCALE = Math.round(STAT_BUDGET.mythic * SUPREME.powerMult * 0.48);
