'use client';

import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Coins, Swords } from 'lucide-react';
import { cn } from '@/lib/utils';
import { STAT_LABELS } from '@/lib/cromos/stats';
import type { BattleCardSnap, BattleRound } from '@/lib/cromos/battle';
import type { CardView } from '@/lib/cromos/types';
import { HoloCard } from './HoloCard';

const ROUND_MS = 1900;

const toCard = (s: BattleCardSnap): CardView => ({
  id: s.id,
  name: s.name,
  imageUrl: s.imageUrl,
  animeId: null,
  animeTitle: s.animeTitle,
  rarity: s.rarity,
  kind: s.kind,
  level: s.level,
  supreme: s.supreme,
  characterId: s.characterId,
});

/** Combate ronda a ronda (el resultado ya viene decidido por el servidor). */
export function BattleArena({
  rounds,
  myScore,
  theirScore,
  coins,
  rivalName,
  onAgain,
  onClose,
}: {
  rounds: BattleRound[];
  myScore: number;
  theirScore: number;
  coins: number;
  rivalName: string;
  onAgain?: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(reduce ? rounds.length : 0);

  useEffect(() => {
    if (step >= rounds.length) return;
    const t = setTimeout(() => setStep((s) => s + 1), ROUND_MS);
    return () => clearTimeout(t);
  }, [step, rounds.length]);

  const done = step >= rounds.length;
  const current = rounds[Math.min(step, rounds.length - 1)]!;
  const shown = rounds.slice(0, done ? rounds.length : step + 1);
  const me = shown.filter((r) => r.winner === 'me').length - (done ? 0 : current.winner === 'me' ? 1 : 0);
  const them = shown.filter((r) => r.winner === 'them').length - (done ? 0 : current.winner === 'them' ? 1 : 0);
  const verdict = myScore > theirScore ? 'win' : myScore < theirScore ? 'lose' : 'draw';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-3 font-display text-2xl font-extrabold tabular">
        <span className="text-kurama">Tú {done ? myScore : me}</span>
        <Swords className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        <span className="text-[#ff8da1]">
          {done ? theirScore : them} {rivalName}
        </span>
      </div>

      {!done && (
        <motion.div key={step} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3" aria-live="polite">
          <p className="text-center text-sm font-semibold text-slate-200">
            Ronda {step + 1} · <span className="text-kurama">{STAT_LABELS[current.stat]}</span>
          </p>
          <div className="flex items-start justify-center gap-3">
            {([['mine', current.mine, 'me'] as const, ['theirs', current.theirs, 'them'] as const]).map(([k, snap, side], i) => (
              <motion.div
                key={k}
                initial={reduce ? false : { x: i === 0 ? -40 : 40, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                className="flex flex-col items-center gap-2"
              >
                <HoloCard card={toCard(snap)} size="sm" flat />
                <motion.span
                  initial={reduce ? false : { scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: reduce ? 0 : 0.7 }}
                  className={cn(
                    'rounded-lg px-2.5 py-1 font-display text-lg font-extrabold tabular',
                    current.winner === side ? 'bg-kurama text-ink' : current.winner === 'draw' ? 'bg-white/10 text-white' : 'bg-white/[0.06] text-muted-foreground'
                  )}
                >
                  {snap.value}
                </motion.span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}

      {done && (
        <motion.div initial={reduce ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-3 text-center">
          <p className={cn('font-display text-3xl font-extrabold', verdict === 'win' ? 'text-kurama' : verdict === 'lose' ? 'text-[#ff8da1]' : 'text-white')}>
            {verdict === 'win' ? '¡Victoria!' : verdict === 'lose' ? 'Derrota' : 'Empate'}
          </p>
          {coins > 0 ? (
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffd86b]">
              <Coins className="h-4 w-4" aria-hidden="true" />+{coins} monedas
            </p>
          ) : verdict === 'win' ? (
            <p className="text-xs text-muted-foreground">Hoy ya has cobrado esta victoria o tus 3 victorias premiadas.</p>
          ) : null}
          <ol className="space-y-1.5 text-left text-xs">
            {rounds.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-3 py-2">
                <span className="text-muted-foreground">
                  R{i + 1} · {STAT_LABELS[r.stat]}
                </span>
                <span className="min-w-0 flex-1 truncate text-right text-slate-200">
                  {r.mine.name} <b className={r.winner === 'me' ? 'text-kurama' : ''}>{r.mine.value}</b> – <b className={r.winner === 'them' ? 'text-[#ff8da1]' : ''}>{r.theirs.value}</b> {r.theirs.name}
                </span>
              </li>
            ))}
          </ol>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="h-11 flex-1 rounded-xl bg-white/[0.08] text-sm font-bold text-white">
              Cerrar
            </button>
            {onAgain && (
              <button type="button" onClick={onAgain} className="h-11 flex-1 rounded-xl bg-kurama text-sm font-bold text-ink">
                Revancha
              </button>
            )}
          </div>
        </motion.div>
      )}
      {!done && (
        <button type="button" onClick={() => setStep(rounds.length)} className="mx-auto block text-xs font-semibold text-muted-foreground underline-offset-2 hover:underline">
          Ver resultado
        </button>
      )}
    </div>
  );
}
