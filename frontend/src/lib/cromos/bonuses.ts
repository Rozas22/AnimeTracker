// Ventajas por rareza de las cartas del escaparate.
//
// Solo cuentan las cartas de personaje fijadas en el escaparate (3 como
// máximo). Lo que se paga lo calcula siempre el servidor con las cartas que
// tienes de verdad; aquí está el mismo cálculo para enseñarlo en pantalla.
// Debe coincidir con supabase_migration_cromos_v7.sql:
//   · showcase_rarity_coins()  → RARITY_COINS
//   · showcase_xp_pct()        → xpPercent()
//
// Nada de esto toca la liga oficial ni sus puntos (PL): la XP extra sube el
// nivel de perfil, no los episodios con los que se calculan los PL.

import { clampLevel, type Rarity } from './rarity';

/** Monedas al día que suma cada carta en el escaparate según su rareza (además de su nivel) */
export const RARITY_COINS: Record<Rarity, number> = { common: 0, rare: 1, epic: 2, mythic: 3 };

/** Raras: % de XP extra al registrar episodios, por nivel (se suman entre raras) */
export const RARE_XP_PCT: Record<number, number> = { 1: 2, 2: 4, 3: 6, 4: 8, 5: 10 };
/** Míticas: multiplicador global de XP, por nivel (no se suman: cuenta la mayor) */
export const MYTHIC_XP_PCT: Record<number, number> = { 1: 3, 2: 4, 3: 5, 4: 7, 5: 10 };
/** Épicas: monedas extra al terminar el Reto diario, por nivel (se suman entre épicas) */
export const EPIC_RETO_COINS: Record<number, number> = { 1: 3, 2: 6, 3: 9, 4: 12, 5: 15 };
/** Supremo: un paso por encima de Nv. 5 (= showcase_xp_pct en cromos v8) */
export const SUPREME_BONUS = { rareXp: 12, mythicXp: 12, epicReto: 18 } as const;

/** Topes para que el escaparate no se dispare */
export const MAX_XP_PCT = 15;
export const MAX_RETO_BONUS = 30;
/** XP extra máxima al día (10 XP = 1 episodio) */
export const MAX_BONUS_XP_PER_DAY = 60;

export interface BonusCard {
  rarity: Rarity;
  level?: number;
  kind?: 'character' | 'exclusive';
  supreme?: boolean;
}

export type BonusKind = 'xp' | 'xp-global' | 'reto';

export interface CardBonus {
  kind: BonusKind;
  /** Valor: % de XP o monedas del Reto */
  value: number;
  /** Texto corto para la carta */
  label: string;
}

/** Ventaja propia de una carta en su nivel (null en comunes y exclusivas) */
export function cardBonus(card: BonusCard, level = card.level, supreme = !!card.supreme): CardBonus | null {
  if (card.kind && card.kind !== 'character') return null;
  const lv = clampLevel(level);
  switch (card.rarity) {
    case 'rare': {
      const v = supreme ? SUPREME_BONUS.rareXp : RARE_XP_PCT[lv]!;
      return { kind: 'xp', value: v, label: `+${v} % de XP al registrar episodios` };
    }
    case 'epic': {
      const v = supreme ? SUPREME_BONUS.epicReto : EPIC_RETO_COINS[lv]!;
      return { kind: 'reto', value: v, label: `+${v} monedas al terminar el Reto diario` };
    }
    case 'mythic': {
      const v = supreme ? SUPREME_BONUS.mythicXp : MYTHIC_XP_PCT[lv]!;
      return { kind: 'xp-global', value: v, label: `Multiplicador de XP +${v} %` };
    }
    default:
      return null;
  }
}

export interface ShowcaseBonuses {
  /** Monedas al día por rareza (se suman a la producción) */
  rarityCoins: number;
  /** % de XP extra total, ya con el tope */
  xpPct: number;
  /** % antes del tope (para avisar si se pasa) */
  xpPctRaw: number;
  /** Monedas extra al terminar el Reto, ya con el tope */
  retoCoins: number;
}

/** Ventajas de todo el escaparate (mismo cálculo que el servidor) */
export function showcaseBonuses(cards: BonusCard[]): ShowcaseBonuses {
  const chars = cards.filter((c) => !c.kind || c.kind === 'character');
  const rarityCoins = chars.reduce((s, c) => s + RARITY_COINS[c.rarity], 0);
  const value = (c: BonusCard): number => cardBonus(c)?.value ?? 0;
  const rareXp = chars.filter((c) => c.rarity === 'rare').reduce((s, c) => s + value(c), 0);
  const mythicXp = Math.max(0, ...chars.filter((c) => c.rarity === 'mythic').map(value));
  const xpPctRaw = rareXp + mythicXp;
  const reto = chars.filter((c) => c.rarity === 'epic').reduce((s, c) => s + value(c), 0);
  return { rarityCoins, xpPct: Math.min(MAX_XP_PCT, xpPctRaw), xpPctRaw, retoCoins: Math.min(MAX_RETO_BONUS, reto) };
}
