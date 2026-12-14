'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronRight, Loader2, X } from 'lucide-react';
import { openPackAction } from '@/lib/cromos/actions';
import { PACKS, RARITY_STYLES, type PackType } from '@/lib/cromos/rarity';
import type { CardView } from '@/lib/cromos/types';
import { HoloCard } from './HoloCard';
import { PackViewer3D } from './PackViewer3D';

type Revealed = CardView & { isNew: boolean };

export interface PackOpeningProps {
  packId: string;
  type: PackType;
  onClose: (opened: boolean) => void;
  /** Hay más sobres de este tipo: botón "Abrir otro" */
  onNext?: () => void;
}

/**
 * Pantalla completa para abrir un sobre: el sobre en 3D, la apertura y las
 * cartas una a una (la mejor al final). Las cartas las decide el servidor.
 */
export function PackOpening({ packId, type, onClose, onNext }: PackOpeningProps): React.JSX.Element {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<'ready' | 'opening' | 'reveal' | 'summary' | 'error'>('ready');
  const [cards, setCards] = useState<Revealed[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const pack = PACKS[type];

  useEffect(() => {
    setPhase('ready');
    setCards([]);
    setIndex(0);
    setError(null);
  }, [packId]);

  // Escape cierra, y no se hace scroll del fondo
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && phase !== 'opening') onClose(phase !== 'ready');
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, phase]);

  const open = useCallback(async () => {
    setPhase('opening');
    const started = Date.now();
    const res = await openPackAction(packId).catch(() => ({ ok: false, error: 'No se pudo abrir el sobre. Tu sobre sigue guardado.' }) as const);
    // Un poco de suspense aunque el servidor vaya rápido
    const wait = Math.max(0, (reduce ? 0 : 1100) - (Date.now() - started));
    await new Promise((r) => setTimeout(r, wait));
    if (!res.ok || !('cards' in res) || !res.cards?.length) {
      setError(res.error ?? 'No se pudo abrir el sobre.');
      setPhase('error');
      return;
    }
    setCards(res.cards);
    setIndex(0);
    setPhase('reveal');
  }, [packId, reduce]);

  const next = (): void => {
    if (index < cards.length - 1) setIndex((i) => i + 1);
    else setPhase('summary');
  };

  const current = cards[index];
  const best = current ? RARITY_STYLES[current.rarity] : null;

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#07080c]/95 backdrop-blur-md" role="dialog" aria-modal="true" aria-label={`Abrir ${pack.label}`}>
      <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),1rem)]">
        <p className="font-display text-sm font-bold text-white">{pack.label}</p>
        {phase !== 'opening' && (
          <button
            type="button"
            onClick={() => onClose(phase !== 'ready' && phase !== 'error')}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.08] text-white hover:bg-white/[0.14]"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)]">
        {(phase === 'ready' || phase === 'opening' || phase === 'error') && (
          <>
            <div className={phase === 'opening' ? 'pack-shake h-[52vh] w-full max-w-sm' : 'h-[52vh] w-full max-w-sm'}>
              <PackViewer3D type={type} interactive={phase === 'ready'} />
            </div>
            {phase === 'error' ? (
              <div className="mt-4 max-w-sm text-center">
                <p className="text-sm text-rose-200">{error}</p>
                <button type="button" onClick={() => void open()} className="mt-3 h-12 rounded-xl bg-white/[0.1] px-6 text-sm font-bold text-white">
                  Reintentar
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={phase === 'opening'}
                onClick={() => void open()}
                className="mt-6 inline-flex h-14 min-w-[200px] items-center justify-center gap-2 rounded-2xl bg-kurama px-8 font-display text-base font-extrabold text-ink shadow-[0_0_40px_-8px_hsl(74_90%_58%)] transition-transform active:scale-95 disabled:opacity-80"
              >
                {phase === 'opening' ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    Abriendo…
                  </>
                ) : (
                  'Abrir sobre'
                )}
              </button>
            )}
            {phase === 'ready' && <p className="mt-3 text-xs text-muted-foreground">{pack.cards} cartas</p>}
          </>
        )}

        {phase === 'reveal' && current && best && (
          <button type="button" onClick={next} className="flex w-full flex-1 flex-col items-center justify-center" aria-label="Siguiente carta">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id + '-' + index}
                initial={reduce ? { opacity: 0 } : { rotateY: 180, scale: 0.6, opacity: 0, y: 40 }}
                animate={reduce ? { opacity: 1 } : { rotateY: 0, scale: 1, opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { x: -120, opacity: 0, rotate: -8 }}
                transition={{ type: 'spring', stiffness: 160, damping: 18 }}
                className="relative"
                style={{ transformPerspective: 900 }}
              >
                {(current.rarity === 'epic' || current.rarity === 'mythic') && !reduce && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: 0.3, opacity: 0.9 }}
                    animate={{ scale: 2.2, opacity: 0 }}
                    transition={{ duration: 1.1, ease: 'easeOut' }}
                    className="pointer-events-none absolute inset-0 rounded-full blur-2xl"
                    style={{ background: best.color }}
                  />
                )}
                <HoloCard card={current} isNew={current.isNew} size="lg" />
              </motion.div>
            </AnimatePresence>
            <p className="mt-6 font-display text-lg font-bold" style={{ color: best.color }}>
              {best.label}
              {current.isNew ? ' · ¡Nueva!' : ''}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
              Carta {index + 1} de {cards.length} · toca para seguir
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </p>
          </button>
        )}

        {phase === 'summary' && (
          <div className="flex w-full max-w-3xl flex-col items-center">
            <p className="font-display text-xl font-extrabold text-white">¡Sobre abierto!</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {cards.filter((c) => c.isNew).length} nuevas para tu álbum
            </p>
            <div className="mt-5 flex max-w-full flex-wrap justify-center gap-3">
              {cards.map((c, i) => (
                <motion.div key={c.id + '-' + i} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : i * 0.07 }}>
                  <HoloCard card={c} isNew={c.isNew} size="sm" />
                </motion.div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {onNext && (
                <button type="button" onClick={onNext} className="h-12 rounded-xl bg-kurama px-6 text-sm font-bold text-ink">
                  Abrir otro
                </button>
              )}
              <button type="button" onClick={() => onClose(true)} className="h-12 rounded-xl bg-white/[0.1] px-6 text-sm font-bold text-white">
                Listo
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
