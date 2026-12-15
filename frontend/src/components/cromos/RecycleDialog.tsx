'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Coins, Loader2, Recycle, X } from 'lucide-react';
import { recycleDuplicatesAction } from '@/lib/cromos/actions';
import { RARITIES, RARITY_STYLES, RECYCLE_VALUES, type Rarity } from '@/lib/cromos/rarity';
import type { OwnedCard, RecycleResult } from '@/lib/cromos/types';

/** Copias que sobran de cada carta normal (siempre se queda 1). Las exclusivas no cuentan. */
export function duplicatesOf(cards: OwnedCard[]): Array<{ card: OwnedCard; extra: number }> {
  return cards.filter((c) => c.kind === 'character' && c.copies > 1).map((c) => ({ card: c, extra: c.copies - 1 }));
}

const newRequestId = (): string => crypto.randomUUID();

/**
 * Resumen antes de reciclar TODAS las repetidas: cuántas copias de cada rareza,
 * cuánto vale cada una y el total. Nada se recicla hasta pulsar Confirmar.
 */
export function RecycleAllDialog({ cards, onClose, onDone }: { cards: OwnedCard[]; onClose: () => void; onDone: (res: RecycleResult) => void }): React.JSX.Element | null {
  const dups = useMemo(() => duplicatesOf(cards), [cards]);
  const rows = useMemo(() => {
    const out = RARITIES.map((r) => ({ rarity: r, copies: 0, cards: 0 }));
    for (const d of dups) {
      const row = out.find((o) => o.rarity === d.card.rarity)!;
      row.copies += d.extra;
      row.cards += 1;
    }
    return out.filter((r) => r.copies > 0);
  }, [dups]);
  const total = rows.reduce((s, r) => s + r.copies * RECYCLE_VALUES[r.rarity], 0);
  const copies = rows.reduce((s, r) => s + r.copies, 0);
  // Una clave por confirmación: si el clic llega dos veces, el servidor solo paga una
  const requestId = useRef(newRequestId());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, busy]);

  const inFlight = useRef(false);
  const confirm = async (): Promise<void> => {
    // El estado busy no llega a tiempo para un doble clic: se corta aquí
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const res = await recycleDuplicatesAction({ requestId: requestId.current }).catch(() => ({ ok: false, error: 'No se pudo reciclar. Tus cartas siguen igual.' }) as RecycleResult);
    setBusy(false);
    inFlight.current = false;
    if (!res.ok) return setError(res.error ?? 'No se pudo reciclar.');
    onDone(res);
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="reciclar-titulo" className="w-full max-w-md rounded-t-3xl border border-white/[0.08] bg-[#11141b] p-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <h2 id="reciclar-titulo" className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <Recycle className="h-5 w-5 text-kurama" aria-hidden="true" />
            Reciclar repetidas
          </h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar" className="-mr-2 -mt-1 rounded-lg p-2 text-muted-foreground hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        {copies === 0 ? (
          <p className="mt-3 text-sm text-slate-300">No tienes cartas repetidas que reciclar.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-300">
              Cambias {copies === 1 ? '1 copia repetida' : `${copies} copias repetidas`} por Monedas Kurama. Te quedas siempre con 1 copia de cada carta.
            </p>
            <table className="mt-4 w-full text-sm">
              <caption className="sr-only">Resumen del reciclaje</caption>
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="pb-2 font-semibold">Rareza</th>
                  <th className="pb-2 text-right font-semibold">Copias</th>
                  <th className="pb-2 text-right font-semibold">Cada una</th>
                  <th className="pb-2 text-right font-semibold">Monedas</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {rows.map((r) => (
                  <tr key={r.rarity} className="border-t border-white/[0.06]">
                    <td className="py-2">
                      <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink" style={{ background: RARITY_STYLES[r.rarity as Rarity].color }}>
                        {RARITY_STYLES[r.rarity as Rarity].label}
                      </span>
                    </td>
                    <td className="py-2 text-right text-white">{r.copies}</td>
                    <td className="py-2 text-right text-slate-400">{RECYCLE_VALUES[r.rarity as Rarity]}</td>
                    <td className="py-2 text-right font-semibold text-white">{r.copies * RECYCLE_VALUES[r.rarity as Rarity]}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-white/[0.12]">
                  <td colSpan={3} className="pt-2.5 font-semibold text-white">
                    Total
                  </td>
                  <td className="pt-2.5 text-right font-display text-lg font-extrabold text-amber-300 tabular">
                    +{total}
                  </td>
                </tr>
              </tfoot>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">Las cartas exclusivas de campeón no se reciclan. Esta acción no se puede deshacer.</p>
          </>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-amber-300">
            {error}
          </p>
        )}
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="h-11 flex-1 rounded-xl bg-white/[0.08] text-sm font-bold text-white hover:bg-white/[0.12]">
            Cancelar
          </button>
          {copies > 0 && (
            <button ref={confirmRef} type="button" onClick={() => void confirm()} disabled={busy} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-kurama text-sm font-bold text-ink disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
              {busy ? 'Reciclando…' : `Reciclar por ${total}`}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Reciclar copias de UNA carta desde la vista ampliada: elige cuántas
 * (como mucho todas menos 1), ve las monedas y confirma.
 */
export function RecycleOne({ card, onDone }: { card: OwnedCard; onDone: (cardId: number, res: RecycleResult) => void }): React.JSX.Element | null {
  const max = card.kind === 'character' ? card.copies - 1 : 0;
  const [count, setCount] = useState(max);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());

  useEffect(() => {
    setCount(max);
    setAsking(false);
    setError(null);
    requestId.current = newRequestId();
  }, [card.id, max]);

  if (max < 1) return null;
  const value = RECYCLE_VALUES[card.rarity];

  const inFlight = useRef(false);
  const confirm = async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const res = await recycleDuplicatesAction({ requestId: requestId.current, cardId: card.id, count }).catch(() => ({ ok: false, error: 'No se pudo reciclar.' }) as RecycleResult);
    setBusy(false);
    inFlight.current = false;
    if (!res.ok) return setError(res.error ?? 'No se pudo reciclar.');
    requestId.current = newRequestId();
    setAsking(false);
    onDone(card.id, res);
  };

  return (
    <div className="mt-3 rounded-xl bg-white/[0.05] p-3 text-left">
      {!asking ? (
        <button type="button" onClick={() => setAsking(true)} className="flex w-full min-h-[40px] items-center justify-center gap-2 text-sm font-semibold text-white">
          <Recycle className="h-4 w-4 text-kurama" aria-hidden="true" />
          Reciclar repetidas ({max}) · {value} monedas cada una
        </button>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300">Copias a reciclar</span>
            <div className="flex items-center gap-1" role="group" aria-label="Copias a reciclar">
              <button type="button" onClick={() => setCount((c) => Math.max(1, c - 1))} disabled={count <= 1 || busy} aria-label="Una menos" className="h-9 w-9 rounded-lg bg-white/[0.08] text-white disabled:opacity-40">
                −
              </button>
              <span className="w-8 text-center font-bold text-white tabular" aria-live="polite">
                {count}
              </span>
              <button type="button" onClick={() => setCount((c) => Math.min(max, c + 1))} disabled={count >= max || busy} aria-label="Una más" className="h-9 w-9 rounded-lg bg-white/[0.08] text-white disabled:opacity-40">
                +
              </button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Te quedarás con {card.copies - count} {card.copies - count === 1 ? 'copia' : 'copias'} y ganarás <strong className="text-amber-300">{count * value} monedas</strong>.
          </p>
          {error && (
            <p role="alert" className="text-xs text-amber-300">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setAsking(false)} disabled={busy} className="h-10 flex-1 rounded-lg bg-white/[0.08] text-xs font-bold text-white">
              Cancelar
            </button>
            <button type="button" onClick={() => void confirm()} disabled={busy} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-kurama text-xs font-bold text-ink disabled:opacity-60">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Coins className="h-3.5 w-3.5" />}
              Reciclar por {count * value}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
