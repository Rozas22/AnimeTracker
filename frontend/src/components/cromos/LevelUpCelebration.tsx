'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Coins, Sparkles, Star, Zap } from 'lucide-react';
import { CARD_LEVELS, cardPower, cardResonance, cardTribute } from '@/lib/cromos/rarity';
import type { CardView } from '@/lib/cromos/types';
import { HoloCard } from './HoloCard';

export interface LevelUpInfo {
  card: CardView;
  from: number;
  to: number;
  /** Monedas gastadas */
  spent: number;
  /** Copias repetidas usadas */
  usedCopies: number;
}

/**
 * Celebración al subir de nivel: destello, la carta gira y reaparece con su
 * aspecto nuevo, el nivel sube con sus estrellas y un resumen de lo que mejora.
 * Con movimiento reducido solo hay un fundido. Se cierra con el botón, Esc o
 * tocando fuera (tras un instante, para no cerrarla sin querer).
 */
export function LevelUpCelebration({ info, onClose }: { info: LevelUpInfo; onClose: () => void }): React.JSX.Element | null {
  const reduce = useReducedMotion();
  // La carta enseña el nivel anterior hasta la mitad del giro
  const [shown, setShown] = useState(reduce ? info.to : info.from);
  const [mounted, setMounted] = useState(false);
  const openedAt = useRef(Date.now());
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMounted(true);
    openedAt.current = Date.now();
    if (reduce) return;
    const t = setTimeout(() => setShown(info.to), 550);
    return () => clearTimeout(t);
  }, [info.to, reduce]);

  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    // En captura: Esc cierra solo la celebración, no la vista ampliada de debajo
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  if (!mounted) return null;

  const next = CARD_LEVELS[info.to]!;
  const powerFrom = cardPower(info.card.rarity, info.from);
  const powerTo = cardPower(info.card.rarity, info.to);
  const tributeFrom = cardTribute(info.from);
  const tributeTo = cardTribute(info.to);
  const resonanceTo = cardResonance(info.to);
  const cost = [info.usedCopies > 0 ? (info.usedCopies === 1 ? '1 copia' : `${info.usedCopies} copias`) : null, info.spent > 0 ? `${info.spent} monedas` : null]
    .filter(Boolean)
    .join(' y ');

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${info.card.name} sube a nivel ${info.to}, ${next.name}`}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-y-auto overscroll-contain bg-black/90 px-4 py-6 backdrop-blur-md"
      style={{ justifyContent: 'safe center' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget && Date.now() - openedAt.current > 900) onClose();
      }}
    >
      {/* Destello */}
      {!reduce && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{ background: 'radial-gradient(circle at 50% 40%, rgb(255 255 255 / 0.95), rgb(198 244 50 / 0.35) 35%, transparent 70%)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0] }}
          transition={{ duration: 0.9, times: [0, 0.55, 1], delay: 0.2 }}
        />
      )}

      <div style={{ perspective: 1000 }}>
        <motion.div
          initial={reduce ? { opacity: 0 } : { rotateY: 0, scale: 0.85 }}
          animate={reduce ? { opacity: 1 } : { rotateY: 360, scale: [0.85, 1.08, 1] }}
          transition={reduce ? { duration: 0.3 } : { duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
          style={{ transformStyle: 'preserve-3d' }}
        >
          <HoloCard card={{ ...info.card, level: shown }} size="lg" levelMotion />
        </motion.div>
      </div>

      <div className="mt-5 flex items-center gap-2 font-display text-2xl font-extrabold text-white">
        <span className="text-slate-400">Nv. {info.from}</span>
        <span aria-hidden="true" className="text-kurama">
          →
        </span>
        <AnimatePresence mode="wait">
          <motion.span
            key={shown}
            initial={reduce ? false : { scale: 1.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            className="text-kurama"
          >
            Nv. {info.to}
          </motion.span>
        </AnimatePresence>
      </div>
      <p className="mt-1 text-sm font-semibold text-slate-200">
        {info.card.name} ahora es <span className="text-kurama">{next.name}</span>
      </p>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {Array.from({ length: info.to }, (_, i) => (
          <motion.span
            key={i}
            initial={reduce || i < info.from ? false : { scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: reduce ? 0 : 0.9 + (i - info.from + 1) * 0.12, type: 'spring', stiffness: 400, damping: 14 }}
          >
            <Star className={i >= info.from ? 'h-5 w-5 fill-amber-300 text-amber-300' : 'h-5 w-5 fill-slate-300 text-slate-300'} />
          </motion.span>
        ))}
      </div>

      <motion.ul
        className="mt-4 w-full max-w-xs space-y-1.5 rounded-xl bg-white/[0.06] p-3 text-sm text-slate-200"
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: reduce ? 0 : 1.15, duration: 0.3 }}
      >
        {next.perks.map((p) => (
          <li key={p} className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-kurama" aria-hidden="true" />
            {p}
          </li>
        ))}
        <li className="flex items-start gap-2">
          <Zap className="mt-0.5 h-4 w-4 shrink-0 fill-sky-200 text-sky-200" aria-hidden="true" />
          <span>
            Poder {powerFrom} → <strong className="text-white">{powerTo}</strong>
          </span>
        </li>
        <li className="flex items-start gap-2">
          <Coins className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            En el escaparate +{tributeFrom} → <strong className="text-white">+{tributeTo} monedas/día</strong>
            {resonanceTo > 0 ? <> y resonancia <strong className="text-white">+{resonanceTo} %</strong></> : null}
          </span>
        </li>
        {cost && <li className="pt-1 text-xs text-muted-foreground">Has usado {cost}.</li>}
      </motion.ul>

      <button ref={button} type="button" onClick={onClose} className="mt-4 h-11 rounded-xl bg-kurama px-8 text-sm font-bold text-ink">
        ¡Genial!
      </button>
    </motion.div>,
    document.body
  );
}
