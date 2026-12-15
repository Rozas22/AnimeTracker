'use client';

import React, { useRef, useState } from 'react';
import { Check, Coins, Loader2, Radio, Sparkles, Swords, Zap } from 'lucide-react';
import { MAX_XP_PCT, showcaseBonuses } from '@/lib/cromos/bonuses';
import { claimTributeAction } from '@/lib/cromos/actions';
import { cardPower, showcaseTribute } from '@/lib/cromos/rarity';
import type { CardView, TributeResult } from '@/lib/cromos/types';

/** Poder total de una vitrina (solo cartas de personaje) */
export function showcasePower(cards: CardView[]): number {
  return cards.reduce((s, c) => s + (c.kind === 'character' ? cardPower(c.rarity, c.level, c.supreme) : 0), 0);
}

/**
 * Poder de la vitrina y tributo diario: las cartas fijadas dan monedas una vez
 * al día según su nivel. La cantidad que se enseña es orientativa; la que se
 * paga la calcula la base de datos (claim_showcase_tribute).
 */
export function ShowcaseTribute({
  cards,
  claimed,
  onClaimed,
}: {
  cards: CardView[];
  claimed: boolean;
  onClaimed: (coins: number | undefined, gained: number) => void;
}): React.JSX.Element | null {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  if (!cards.length) return null;

  const power = showcasePower(cards);
  const bonuses = showcaseBonuses(cards);
  const breakdown = showcaseTribute(cards.filter((c) => c.kind === 'character').map((c) => ({ level: c.level ?? 1, supreme: c.supreme })), bonuses.rarityCoins);
  const tribute = breakdown.total;

  const claim = async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const res: TributeResult = await claimTributeAction().catch(() => ({ ok: false, error: 'No se pudo recoger el tributo. Inténtalo de nuevo.' }));
    inFlight.current = false;
    setBusy(false);
    if (!res.ok) return setError(res.error ?? 'No se pudo recoger el tributo.');
    onClaimed(res.coins, res.gained ?? 0);
  };

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.04] p-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-1 font-bold text-sky-200">
          <Zap className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          Poder {power}
        </span>
        <span className="inline-flex items-center gap-1 text-amber-300">
          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
          {tribute > 0 ? `+${tribute} monedas al día` : 'Pon cartas de personaje para recibir monedas cada día'}
        </span>
        {tribute > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Radio className="h-3 w-3 text-fuchsia-300" aria-hidden="true" />
            {breakdown.resonance > 0 ? `${breakdown.production} de producción + ${breakdown.resonance} % de resonancia` : `${breakdown.production} de producción · resonancia desde Nv. 3`}
          </span>
        )}
      </div>
      {(bonuses.xpPct > 0 || bonuses.retoCoins > 0) && (
        <ul className="flex w-full flex-wrap gap-x-3 gap-y-1 text-[11px]" aria-label="Ventajas activas del escaparate">
          {bonuses.xpPct > 0 && (
            <li className="inline-flex items-center gap-1 text-kurama">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              +{bonuses.xpPct} % de XP al registrar episodios
              {bonuses.xpPctRaw > MAX_XP_PCT ? <span className="text-slate-400"> (tope {MAX_XP_PCT} %)</span> : null}
            </li>
          )}
          {bonuses.retoCoins > 0 && (
            <li className="inline-flex items-center gap-1 text-fuchsia-200">
              <Swords className="h-3 w-3" aria-hidden="true" />+{bonuses.retoCoins} monedas al terminar el Reto diario
            </li>
          )}
        </ul>
      )}
      {tribute > 0 &&
        (claimed ? (
          <span className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-semibold text-slate-300">
            <Check className="h-3.5 w-3.5 text-kurama" aria-hidden="true" />
            Recogido hoy
          </span>
        ) : (
          <button
            type="button"
            onClick={() => void claim()}
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-300 px-3 text-xs font-bold text-ink disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Coins className="h-3.5 w-3.5" aria-hidden="true" />}
            {busy ? 'Recogiendo…' : `Recoger tributo`}
          </button>
        ))}
      {error && (
        <p role="alert" className="w-full text-xs text-amber-300">
          {error}
        </p>
      )}
    </div>
  );
}
