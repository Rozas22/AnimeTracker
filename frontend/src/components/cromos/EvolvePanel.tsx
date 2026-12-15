'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Zap } from 'lucide-react';
import { evolveCardAction } from '@/lib/cromos/actions';
import { MAX_CARD_LEVEL, SUPREME, cardPower, cardTribute } from '@/lib/cromos/rarity';
import type { EvolveResult, OwnedCard } from '@/lib/cromos/types';

const newRequestId = (): string => crypto.randomUUID();

/**
 * Evolución a Supremo desde la vista ampliada: solo cartas evolucionables en
 * Nv. 5 que aún no lo son. Enseña qué gana y cuántas copias pide; lo
 * comprueba y lo cobra la base de datos (evolve_card_supreme).
 */
export function EvolvePanel({ card, onDone }: { card: OwnedCard; onDone: (cardId: number, res: EvolveResult) => void }): React.JSX.Element | null {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const inFlight = useRef(false);

  useEffect(() => {
    setAsking(false);
    setError(null);
    requestId.current = newRequestId();
  }, [card.id]);

  if (card.kind !== 'character' || !card.evolvable || card.supreme || (card.level ?? 1) < MAX_CARD_LEVEL) return null;
  const spare = Math.max(0, card.copies - 1);
  const ready = spare >= SUPREME.copies;

  const confirm = async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const res = await evolveCardAction({ requestId: requestId.current, cardId: card.id }).catch(
      () => ({ ok: false, error: 'No se pudo evolucionar. Tu carta sigue igual.' }) as EvolveResult
    );
    setBusy(false);
    inFlight.current = false;
    if (!res.ok) return setError(res.error ?? 'No se pudo evolucionar.');
    requestId.current = newRequestId();
    setAsking(false);
    onDone(card.id, res);
  };

  return (
    <div className="supreme-panel mt-3 rounded-xl p-3 text-left">
      {!asking ? (
        <button type="button" onClick={() => setAsking(true)} className="flex min-h-[40px] w-full items-center justify-center gap-2 text-sm font-bold text-cyan-100">
          <Zap className="h-4 w-4 fill-cyan-200 text-cyan-200" aria-hidden="true" />
          Evolucionar a {SUPREME.name}
        </button>
      ) : (
        <div className="space-y-2.5">
          <p className="text-sm font-semibold text-white">
            Maestría → <span className="text-cyan-200">{SUPREME.name}</span>
          </p>
          <p className="rounded-lg bg-cyan-300/10 px-2 py-1.5 text-xs text-slate-200">
            <span className="font-semibold text-cyan-200">Ganas: </span>
            {[
              `poder ${cardPower(card.rarity, MAX_CARD_LEVEL)} → ${cardPower(card.rarity, MAX_CARD_LEVEL, true)}`,
              `escaparate ${cardTribute(MAX_CARD_LEVEL)} → ${cardTribute(MAX_CARD_LEVEL, true)} monedas/día`,
              `resonancia +${SUPREME.resonance} %`,
              'ventaja de rareza mejorada',
              'marco con rayos de energía',
            ].join(' · ')}
          </p>
          <p className="text-xs text-slate-300">
            Pide {SUPREME.copies} copias repetidas. Tienes {spare}. Siempre te quedas con 1 copia.
          </p>
          {!ready && <p className="text-xs text-amber-300">Te faltan {SUPREME.copies - spare} copias repetidas. Consíguelas en sobres.</p>}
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
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-300 text-xs font-bold text-ink disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Zap className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
              {busy ? 'Evolucionando…' : 'Evolucionar'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
