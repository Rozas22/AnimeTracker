'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Coins, Sparkles, Star, Zap } from 'lucide-react';
import { CARD_LEVELS, SUPREME, cardPower, cardResonance, cardTribute } from '@/lib/cromos/rarity';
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
  /** Evolución a Supremo (la carta pasa de Maestría a Supremo) */
  supreme?: boolean;
}

const SUPREME_PERKS = [`Producción ${SUPREME.production} monedas/día y resonancia +${SUPREME.resonance} %`, 'Estadísticas y poder ×1,2 sobre Maestría', 'Ventaja de rareza mejorada', 'Marco con rayos de energía'];

/** Momento del impacto (ms): aquí la carta cambia al nivel nuevo */
const IMPACT_MS = 550;

/**
 * Celebración al subir de nivel en tres tiempos:
 * 1) carga: la carta tiembla y se le acumula brillo;
 * 2) impacto: destello, onda expansiva y giro; a mitad cambia al nivel nuevo;
 * 3) revelado: el aspecto nuevo entra por capas (marco, adornos, sello,
 *    cresta) y las mejoras aparecen una a una.
 * Con movimiento reducido solo hay un fundido. Se cierra con el botón, Esc o
 * tocando fuera (tras un instante, para no cerrarla sin querer).
 */
export function LevelUpCelebration({ info, onClose }: { info: LevelUpInfo; onClose: () => void }): React.JSX.Element | null {
  const reduce = useReducedMotion();
  // La carta enseña el nivel anterior hasta la mitad del giro
  const [shown, setShown] = useState(reduce ? info.to : info.from);
  // Pasado el impacto (para la evolución, que no cambia de nivel)
  const [impacted, setImpacted] = useState(!!reduce);
  const [mounted, setMounted] = useState(false);
  const openedAt = useRef(Date.now());
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMounted(true);
    openedAt.current = Date.now();
    if (reduce) return;
    const t = setTimeout(() => {
      setShown(info.to);
      setImpacted(true);
    }, IMPACT_MS);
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

  const evo = !!info.supreme;
  const next = evo ? { name: SUPREME.name, perks: SUPREME_PERKS } : CARD_LEVELS[info.to]!;
  const powerFrom = cardPower(info.card.rarity, info.from);
  const powerTo = cardPower(info.card.rarity, info.to, evo);
  const tributeFrom = cardTribute(info.from);
  const tributeTo = cardTribute(info.to, evo);
  const resonanceTo = cardResonance(info.to, evo);
  const evolvedNow = evo && impacted;
  // Color del impacto: el del nivel nuevo (fuego en Maestría, oro en Radiante)
  const glow = evo ? '#67e8f9' : info.to >= 5 ? '#ff7a18' : info.to >= 4 ? '#ffd86b' : '#c6f432';
  const cost = [info.usedCopies > 0 ? (info.usedCopies === 1 ? '1 copia' : `${info.usedCopies} copias`) : null, info.spent > 0 ? `${info.spent} monedas` : null]
    .filter(Boolean)
    .join(' y ');

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${info.card.name} sube a nivel ${info.to}, ${next.name}`}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-y-auto overflow-x-hidden overscroll-contain bg-black/90 px-4 py-6 backdrop-blur-md"
      style={{ justifyContent: 'safe center' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget && Date.now() - openedAt.current > 900) onClose();
      }}
    >
      {/* Impacto: destello y onda expansiva desde la carta */}
      {!reduce && (
        <>
          <motion.span
            aria-hidden="true"
            className="pointer-events-none fixed inset-0"
            style={{ background: `radial-gradient(circle at 50% 38%, rgb(255 255 255 / 0.95), ${glow}66 30%, transparent 65%)` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={{ duration: 0.75, times: [0, 0.18, 1], delay: IMPACT_MS / 1000 - 0.12 }}
          />
          <motion.span
            aria-hidden="true"
            className="pointer-events-none fixed left-1/2 top-[38%] h-[60vmin] w-[60vmin] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ border: `3px solid ${glow}`, boxShadow: `0 0 40px ${glow}, inset 0 0 40px ${glow}` }}
            initial={{ opacity: 0, scale: 0.2 }}
            animate={{ opacity: [0, 1, 0], scale: [0.2, 0.6, 1.8] }}
            transition={{ duration: 0.8, times: [0, 0.15, 1], ease: 'easeOut', delay: IMPACT_MS / 1000 - 0.08 }}
          />
        </>
      )}

      <div style={{ perspective: 1000 }}>
        <motion.div
          initial={reduce ? { opacity: 0 } : { rotateY: 0, scale: 0.86, x: 0 }}
          animate={
            reduce
              ? { opacity: 1 }
              : {
                  // Carga: tiembla cada vez más; impacto: giro completo y rebote
                  x: [0, -2, 2, -3, 3, -4, 4, 0],
                  rotateY: [0, 0, 360],
                  scale: [0.86, 0.92, 1.12, 0.98, 1],
                  filter: ['brightness(1)', 'brightness(1.9)', 'brightness(1)'],
                }
          }
          transition={
            reduce
              ? { duration: 0.3 }
              : {
                  x: { duration: 0.5, ease: 'easeIn' },
                  rotateY: { duration: 1.25, times: [0, 0.36, 1], ease: [0.2, 0.8, 0.2, 1] },
                  scale: { duration: 1.4, times: [0, 0.36, 0.55, 0.8, 1] },
                  filter: { duration: 1, times: [0, 0.45, 1] },
                }
          }
          style={{ transformStyle: 'preserve-3d' }}
        >
          <HoloCard card={{ ...info.card, level: shown, supreme: evolvedNow }} size="lg" levelMotion reveal={shown === info.to && (!evo || evolvedNow)} />
        </motion.div>
      </div>

      <div className="mt-5 flex items-center gap-2 font-display text-2xl font-extrabold text-white">
        <span className="text-slate-400">{evo && info.from === info.to ? 'Maestría' : `Nv. ${info.from}`}</span>
        <span aria-hidden="true" className="text-kurama">
          →
        </span>
        <AnimatePresence mode="wait">
          <motion.span
            key={`${shown}-${impacted}`}
            initial={reduce ? false : { scale: 1.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            className={evo ? 'text-cyan-200' : 'text-kurama'}
          >
            {evo ? SUPREME.name : `Nv. ${info.to}`}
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
        {/* Las mejoras entran una a una */}
        {[
          ...next.perks.map((p) => (
            <React.Fragment key={p}>
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-kurama" aria-hidden="true" />
              {p}
            </React.Fragment>
          )),
        ].map((content, i) => (
          <motion.li
            key={i}
            className="flex items-start gap-2"
            initial={reduce ? false : { opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduce ? 0 : 1.3 + i * 0.13, duration: 0.3 }}
          >
            {content}
          </motion.li>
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
