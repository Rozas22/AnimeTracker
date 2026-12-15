// Combate de cromos: función pura (el servidor la ejecuta con una semilla
// aleatoria y guarda el resultado; el navegador solo lo anima).
//
// 3 rondas. En cada ronda sale al azar una estadística y se enfrentan tu
// carta y la del rival en ese puesto (si su vitrina tiene menos de 3, se
// repiten). Cada valor varía ±10 %. Empate exacto: decide el total de la
// carta; si también empata, la ronda queda en tablas.

import { STAT_KEYS, cardStats, type StatKey } from './stats';
import type { CardView } from './types';

export const BATTLE_ROUNDS = 3;
export const BATTLE_WIN_COINS = 5;
export const BATTLE_DAILY_LIMIT = 20;
export const BATTLE_REWARDED_WINS = 3;

export interface BattleCardSnap {
  id: number;
  name: string;
  imageUrl: string | null;
  rarity: CardView['rarity'];
  kind: CardView['kind'];
  level: number;
  supreme: boolean;
  characterId: number | null;
  animeTitle: string | null;
}

export interface BattleRound {
  stat: StatKey;
  mine: BattleCardSnap & { value: number };
  theirs: BattleCardSnap & { value: number };
  winner: 'me' | 'them' | 'draw';
}

export interface BattleOutcome {
  rounds: BattleRound[];
  myScore: number;
  theirScore: number;
}

export function snapCard(c: CardView): BattleCardSnap {
  return {
    id: c.id,
    name: c.name,
    imageUrl: c.imageUrl,
    rarity: c.rarity,
    kind: c.kind,
    level: c.level ?? 1,
    supreme: !!c.supreme && (c.level ?? 1) >= 5,
    characterId: c.characterId ?? null,
    animeTitle: c.animeTitle,
  };
}

function seeded(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function simulateBattle(mine: CardView[], theirs: CardView[], seed: number): BattleOutcome {
  const rand = seeded(seed);
  const rounds: BattleRound[] = [];
  let myScore = 0;
  let theirScore = 0;
  for (let i = 0; i < BATTLE_ROUNDS; i++) {
    const a = mine[i % mine.length]!;
    const b = theirs[i % theirs.length]!;
    const stat = STAT_KEYS[Math.floor(rand() * STAT_KEYS.length)]!;
    const sa = cardStats(a, a.level, !!a.supreme && (a.level ?? 1) >= 5);
    const sb = cardStats(b, b.level, !!b.supreme && (b.level ?? 1) >= 5);
    const va = Math.round(sa.stats[stat] * (0.9 + rand() * 0.2));
    const vb = Math.round(sb.stats[stat] * (0.9 + rand() * 0.2));
    const winner = va !== vb ? (va > vb ? 'me' : 'them') : sa.total !== sb.total ? (sa.total > sb.total ? 'me' : 'them') : 'draw';
    if (winner === 'me') myScore++;
    if (winner === 'them') theirScore++;
    rounds.push({ stat, mine: { ...snapCard(a), value: va }, theirs: { ...snapCard(b), value: vb }, winner });
  }
  return { rounds, myScore, theirScore };
}
