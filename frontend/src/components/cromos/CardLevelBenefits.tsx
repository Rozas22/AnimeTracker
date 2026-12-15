import React from 'react';
import { ArrowRight, Coins, Radio, Sparkles, Zap } from 'lucide-react';
import { RARITY_COINS, cardBonus } from '@/lib/cromos/bonuses';
import { CARD_LEVELS, MAX_CARD_LEVEL, SUPREME, cardPower, clampLevel } from '@/lib/cromos/rarity';
import type { Rarity } from '@/lib/cromos/rarity';

/**
 * Qué da la carta en el escaparate en su nivel y qué gana en el siguiente:
 * monedas al día (nivel + rareza), resonancia, poder y la ventaja propia de
 * su rareza (XP o monedas del Reto).
 */
export function CardLevelBenefits({ rarity, level, supreme = false, evolvable = false }: { rarity: Rarity; level?: number; supreme?: boolean; evolvable?: boolean }): React.JSX.Element {
  const lv = clampLevel(level);
  const isSupreme = supreme && lv >= MAX_CARD_LEVEL;
  type Row = { level: number; name: string; production: number; resonance: number; supreme: boolean };
  const asRow = (n: number): Row => ({ ...CARD_LEVELS[n]!, supreme: false });
  const supremeRow: Row = { level: MAX_CARD_LEVEL, name: SUPREME.name, production: SUPREME.production, resonance: SUPREME.resonance, supreme: true };
  const now = isSupreme ? supremeRow : asRow(lv);
  const next = isSupreme ? null : lv < MAX_CARD_LEVEL ? asRow(lv + 1) : evolvable ? supremeRow : null;
  const row = (l: Row): React.ReactNode => (
    <>
      <span className="inline-flex items-center gap-1 text-amber-300">
        <Coins className="h-3.5 w-3.5" aria-hidden="true" />
        {l.production + RARITY_COINS[rarity]}/día
      </span>
      <span className="inline-flex items-center gap-1 text-fuchsia-300">
        <Radio className="h-3.5 w-3.5" aria-hidden="true" />
        {l.resonance > 0 ? `Resonancia +${l.resonance} %` : 'Sin resonancia'}
      </span>
      <span className="inline-flex items-center gap-1 text-sky-200">
        <Zap className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        Poder {cardPower(rarity, l.level, l.supreme)}
      </span>
      {(() => {
        const b = cardBonus({ rarity, kind: 'character' }, l.level, l.supreme);
        return b ? (
          <span className="inline-flex items-center gap-1 text-kurama">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {b.label}
          </span>
        ) : null;
      })()}
    </>
  );
  return (
    <div className="mt-3 space-y-1.5 rounded-xl bg-white/[0.05] p-3 text-left text-xs">
      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">En el escaparate</p>
      {RARITY_COINS[rarity] > 0 && (
        <p className="text-[11px] text-slate-400">Incluye +{RARITY_COINS[rarity]} moneda{RARITY_COINS[rarity] === 1 ? '' : 's'} al día por su rareza.</p>
      )}
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-white">Ahora ({isSupreme ? SUPREME.name : `Nv. ${lv}`}):</span>
        {row(now)}
      </p>
      {next ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1 font-semibold text-kurama">
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            {next.supreme ? `Evolución ${SUPREME.name}` : `Nv. ${next.level} ${next.name}`}:
          </span>
          {row(next)}
        </p>
      ) : (
        <p className={isSupreme ? 'font-semibold text-cyan-200' : 'font-semibold text-orange-300'}>{isSupreme ? 'Estado máximo: Supremo.' : 'Nivel máximo: Maestría.'}</p>
      )}
    </div>
  );
}
