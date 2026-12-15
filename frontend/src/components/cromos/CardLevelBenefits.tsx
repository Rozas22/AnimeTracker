import React from 'react';
import { ArrowRight, Coins, Radio, Zap } from 'lucide-react';
import { CARD_LEVELS, MAX_CARD_LEVEL, cardPower, clampLevel } from '@/lib/cromos/rarity';
import type { Rarity } from '@/lib/cromos/rarity';

/**
 * Qué da la carta en el escaparate en su nivel y qué gana en el siguiente:
 * producción diaria, resonancia (% a todo el escaparate) y poder.
 */
export function CardLevelBenefits({ rarity, level }: { rarity: Rarity; level?: number }): React.JSX.Element {
  const lv = clampLevel(level);
  const now = CARD_LEVELS[lv]!;
  const next = lv < MAX_CARD_LEVEL ? CARD_LEVELS[lv + 1]! : null;
  const row = (l: typeof now): React.ReactNode => (
    <>
      <span className="inline-flex items-center gap-1 text-amber-300">
        <Coins className="h-3.5 w-3.5" aria-hidden="true" />
        {l.production}/día
      </span>
      <span className="inline-flex items-center gap-1 text-fuchsia-300">
        <Radio className="h-3.5 w-3.5" aria-hidden="true" />
        {l.resonance > 0 ? `Resonancia +${l.resonance} %` : 'Sin resonancia'}
      </span>
      <span className="inline-flex items-center gap-1 text-sky-200">
        <Zap className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        Poder {cardPower(rarity, l.level)}
      </span>
    </>
  );
  return (
    <div className="mt-3 space-y-1.5 rounded-xl bg-white/[0.05] p-3 text-left text-xs">
      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">En el escaparate</p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-white">Ahora (Nv. {lv}):</span>
        {row(now)}
      </p>
      {next ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1 font-semibold text-kurama">
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            Nv. {next.level} {next.name}:
          </span>
          {row(next)}
        </p>
      ) : (
        <p className="font-semibold text-orange-300">Nivel máximo: Maestría.</p>
      )}
    </div>
  );
}
