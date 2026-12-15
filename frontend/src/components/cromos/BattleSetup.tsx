'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { Check, Loader2, Swords, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { playBattleAction } from '@/lib/cromos/battle-actions';
import type { BattleResult } from '@/lib/cromos/battle-server';
import { BATTLE_DAILY_LIMIT, BATTLE_REWARDED_WINS, BATTLE_WIN_COINS } from '@/lib/cromos/battle';
import { cardStats } from '@/lib/cromos/stats';
import { RARITY_STYLES } from '@/lib/cromos/rarity';
import type { CardView, OwnedCard } from '@/lib/cromos/types';
import { BattleArena } from './BattleArena';

const newId = (): string => crypto.randomUUID();

/** Ventana de reto: eliges 3 cartas tuyas y luchas contra su vitrina. */
export function BattleSetup({
  opponentId,
  rivalName,
  rivalCards,
  myCards,
  onClose,
}: {
  opponentId: number;
  rivalName: string;
  rivalCards: CardView[];
  myCards: OwnedCard[];
  onClose: () => void;
}): React.JSX.Element {
  const ranked = useMemo(
    () =>
      myCards
        .map((c) => ({ card: c, total: cardStats(c, c.level, !!c.supreme && (c.level ?? 1) >= 5).total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 60),
    [myCards]
  );
  const [picked, setPicked] = useState<number[]>(() => ranked.slice(0, 3).map((r) => r.card.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BattleResult | null>(null);
  const requestId = useRef(newId());
  const inFlight = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [busy, onClose]);

  const toggle = (id: number): void =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));

  const fight = async (): Promise<void> => {
    if (inFlight.current || picked.length !== 3) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const res = await playBattleAction({ opponentId, cardIds: picked, requestId: requestId.current }).catch(
      () => ({ ok: false, error: 'No se pudo jugar esa batalla.' }) as BattleResult
    );
    inFlight.current = false;
    setBusy(false);
    if (!res.ok) return setError(res.error ?? 'No se pudo jugar esa batalla.');
    requestId.current = newId();
    setResult(res);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`Batalla contra ${rivalName}`} className="fixed inset-0 z-[80] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#12151d] p-4 shadow-2xl ring-1 ring-white/10">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Swords className="h-5 w-5 text-kurama" aria-hidden="true" />
            Reto a {rivalName}
          </h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar" className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {result?.ok && result.rounds ? (
          <BattleArena
            rounds={result.rounds}
            myScore={result.myScore ?? 0}
            theirScore={result.theirScore ?? 0}
            coins={result.coins ?? 0}
            rivalName={rivalName}
            onAgain={() => setResult(null)}
            onClose={onClose}
          />
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Su vitrina</p>
              <div className="mt-1.5 flex gap-1.5">
                {rivalCards.map((c) => (
                  <span key={c.id} className="relative h-16 w-12 overflow-hidden rounded-md bg-[#1b1f29]" style={{ boxShadow: `0 0 0 1.5px ${RARITY_STYLES[c.rarity].color}` }} title={c.name}>
                    {c.imageUrl && <Image src={c.imageUrl} alt={c.name} fill sizes="48px" className="object-cover" unoptimized={c.imageUrl.startsWith('http')} />}
                  </span>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-300">
              Elige 3 cartas ({picked.length}/3). En cada ronda sale una estadística al azar y gana la más alta (±10 % de suerte). Victoria: +{BATTLE_WIN_COINS} monedas, hasta {BATTLE_REWARDED_WINS} al día y una por rival. Máximo {BATTLE_DAILY_LIMIT} batallas al día. No se pierde nada.
            </p>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Tus cartas">
              {ranked.map(({ card, total }) => {
                const on = picked.includes(card.id);
                return (
                  <li key={card.id}>
                    <button
                      type="button"
                      onClick={() => toggle(card.id)}
                      aria-pressed={on}
                      className={cn('relative block w-full overflow-hidden rounded-lg bg-[#1b1f29] text-left transition-transform active:scale-95', on ? 'ring-2 ring-kurama' : 'ring-1 ring-white/10')}
                    >
                      <span className="relative block aspect-[5/7]">
                        {card.imageUrl && <Image src={card.imageUrl} alt="" fill sizes="110px" className="object-cover" unoptimized={card.imageUrl.startsWith('http')} />}
                        {on && (
                          <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-kurama text-ink">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="sr-only">elegida, puesto {picked.indexOf(card.id) + 1}</span>
                          </span>
                        )}
                      </span>
                      <span className="block truncate px-1.5 pt-1 text-[11px] font-semibold text-white">{card.name}</span>
                      <span className="block px-1.5 pb-1 text-[10px] tabular" style={{ color: RARITY_STYLES[card.rarity].color }}>
                        Nv. {card.level ?? 1}
                        {card.supreme && (card.level ?? 1) >= 5 ? ' · Supremo' : ''} · {total}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {error && (
              <p role="alert" className="text-sm text-amber-300">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={() => void fight()}
              disabled={busy || picked.length !== 3}
              className="sticky bottom-0 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-kurama text-sm font-bold text-ink disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Swords className="h-4 w-4" aria-hidden="true" />}
              {busy ? 'Luchando…' : '¡Luchar!'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
