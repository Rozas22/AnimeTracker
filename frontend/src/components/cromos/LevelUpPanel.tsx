'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpCircle, Coins, Loader2, Star } from 'lucide-react';
import { levelUpCardAction } from '@/lib/cromos/actions';
import { CARD_LEVELS, LEVEL_NAMES, MAX_CARD_LEVEL, cardPower, cardTribute, levelCost } from '@/lib/cromos/rarity';
import type { LevelUpResult, OwnedCard } from '@/lib/cromos/types';

const newRequestId = (): string => crypto.randomUUID();

/**
 * Subir de nivel UNA carta desde la vista ampliada: enseña qué pide el
 * siguiente nivel (copias repetidas + monedas) y sube al confirmar. El coste
 * real lo comprueba y lo cobra la base de datos.
 */
export function LevelUpPanel({ card, coins, onDone }: { card: OwnedCard; coins: number; onDone: (cardId: number, res: LevelUpResult) => void }): React.JSX.Element | null {
  const level = Math.min(MAX_CARD_LEVEL, Math.max(1, card.level ?? 1));
  const cost = card.kind === 'character' ? levelCost(card.rarity, level, card.copies) : null;
  const [asking, setAsking] = useState(false);
  const [useCoins, setUseCoins] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const inFlight = useRef(false);

  useEffect(() => {
    setAsking(false);
    setUseCoins(false);
    setError(null);
    requestId.current = newRequestId();
  }, [card.id, level]);

  if (card.kind !== 'character') return null;

  if (!cost) {
    return (
      <p className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500/20 to-amber-400/10 px-3 py-2 text-xs font-semibold text-orange-200">
        <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        Nivel máximo: carta {LEVEL_NAMES[MAX_CARD_LEVEL]!.toLowerCase()}
      </p>
    );
  }

  const needsSubstitute = cost.missing > 0;
  const blockedByCopies = needsSubstitute && !cost.canSubstitute;
  const price = useCoins ? cost.coinsWithSubstitute : cost.coins;
  const canPay = coins >= price;
  const ready = !blockedByCopies && (!needsSubstitute || useCoins) && canPay;

  const confirm = async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const res = await levelUpCardAction({ requestId: requestId.current, cardId: card.id, useCoins }).catch(
      () => ({ ok: false, error: 'No se pudo subir de nivel. Tu carta sigue igual.' }) as LevelUpResult
    );
    setBusy(false);
    inFlight.current = false;
    if (!res.ok) return setError(res.error ?? 'No se pudo subir de nivel.');
    requestId.current = newRequestId();
    setAsking(false);
    onDone(card.id, res);
  };

  const copiesText = (n: number): string => (n === 1 ? '1 copia repetida' : `${n} copias repetidas`);

  return (
    <div className="mt-3 rounded-xl bg-white/[0.05] p-3 text-left">
      {!asking ? (
        <button type="button" onClick={() => setAsking(true)} className="flex min-h-[40px] w-full items-center justify-center gap-2 text-sm font-semibold text-white">
          <ArrowUpCircle className="h-4 w-4 text-kurama" aria-hidden="true" />
          Subir a Nv. {cost.to} · {LEVEL_NAMES[cost.to]}
        </button>
      ) : (
        <div className="space-y-2.5">
          <p className="text-sm font-semibold text-white">
            Nv. {level} → Nv. {cost.to} <span className="text-kurama">{LEVEL_NAMES[cost.to]}</span>
          </p>
          <p className="rounded-lg bg-kurama/10 px-2 py-1.5 text-xs text-slate-200">
            <span className="font-semibold text-kurama">Ganas: </span>
            {[
              ...CARD_LEVELS[cost.to]!.perks,
              `poder ${cardPower(card.rarity, level)} → ${cardPower(card.rarity, cost.to)}`,
              `escaparate ${cardTribute(level)} → ${cardTribute(cost.to)} monedas/día`,
            ].join(' · ')}
          </p>
          <ul className="space-y-1 text-xs text-slate-300">
            <li>
              Pide {copiesText(cost.copies)}
              {cost.coins > 0 ? ` y ${cost.coins} monedas` : ''}.
            </li>
            <li>
              Tienes {copiesText(card.copies - 1)}
              {cost.useCopies > 0 ? `: se usarán ${cost.useCopies}` : ''}. Siempre te quedas con 1 copia.
            </li>
          </ul>
          {blockedByCopies && <p className="text-xs text-amber-300">Para el Nv. {cost.to} necesitas una copia repetida de esta carta. Consíguela en un sobre.</p>}
          {needsSubstitute && cost.canSubstitute && (
            <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-white/[0.04] p-2 text-xs text-slate-200">
              <input type="checkbox" checked={useCoins} onChange={(e) => setUseCoins(e.target.checked)} disabled={busy} className="mt-0.5 h-4 w-4 accent-[#c6f432]" />
              <span>
                Pagar con monedas {cost.missing === 1 ? 'la copia que falta' : `las ${cost.missing} copias que faltan`} (
                {cost.coinsWithSubstitute - cost.coins} monedas)
              </span>
            </label>
          )}
          {needsSubstitute && cost.canSubstitute && !useCoins && (
            <p className="text-xs text-muted-foreground">Consigue más copias en sobres o marca la casilla para pagarlas con monedas.</p>
          )}
          {!blockedByCopies && (!needsSubstitute || useCoins) && (
            <p className="text-xs text-muted-foreground">
              Total: <strong className="text-amber-300">{price} monedas</strong> · tienes {coins}.
              {!canPay ? <span className="text-amber-300"> Te faltan {price - coins}.</span> : null}
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs text-amber-300">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setAsking(false)} disabled={busy} className="h-10 flex-1 rounded-lg bg-white/[0.08] text-xs font-bold text-white">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={busy || !ready}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-kurama text-xs font-bold text-ink disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : price > 0 ? <Coins className="h-3.5 w-3.5" /> : <ArrowUpCircle className="h-3.5 w-3.5" />}
              {busy ? 'Subiendo…' : `Subir a Nv. ${cost.to}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
