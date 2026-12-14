'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronRight, X } from 'lucide-react';
import { openPackAction } from '@/lib/cromos/actions';
import { PACKS, RARITY_RANK, RARITY_STYLES, type PackType, type Rarity } from '@/lib/cromos/rarity';
import type { CardView } from '@/lib/cromos/types';
import { HoloCard } from './HoloCard';
import { PACK_TONES, PackViewer3D } from './PackViewer3D';

type Revealed = CardView & { isNew: boolean };

export interface PackOpeningProps {
  packId: string;
  type: PackType;
  onClose: (opened: boolean) => void;
  /** Hay más sobres de este tipo: botón "Abrir otro" */
  onNext?: () => void;
}

/** Cuánto hay que deslizar (en ancho del sobre) para rasgarlo. */
const TEAR_DISTANCE = 0.55;

/**
 * Pantalla completa para abrir un sobre: se rasga deslizando el dedo por la
 * solapa (o tocándolo), sale luz del color de la mejor carta y las cartas se
 * enseñan una a una, la mejor al final, con más espectáculo cuanto más rara.
 * Las cartas las decide el servidor.
 */
export function PackOpening({ packId, type, onClose, onNext }: PackOpeningProps): React.JSX.Element {
  const reduce = useReducedMotion() ?? false;
  const [phase, setPhase] = useState<'ready' | 'opening' | 'burst' | 'reveal' | 'summary' | 'error'>('ready');
  const [cards, setCards] = useState<Revealed[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [tear, setTear] = useState(0);
  const [glow, setGlow] = useState<string | null>(null);
  const drag = useRef<{ x: number; width: number; moved: boolean } | null>(null);
  const pack = PACKS[type];

  useEffect(() => {
    setPhase('ready');
    setCards([]);
    setIndex(0);
    setError(null);
    setTear(0);
    setGlow(null);
  }, [packId]);

  // Escape cierra, y no se hace scroll del fondo
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && phase !== 'opening' && phase !== 'burst') onClose(phase !== 'ready');
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, phase]);

  const open = useCallback(async () => {
    setPhase('opening');
    setTear(1);
    const started = Date.now();
    const res = await openPackAction(packId).catch(() => ({ ok: false, error: 'No se pudo abrir el sobre. Tu sobre sigue guardado.' }) as const);
    // El rasgado se ve entero aunque el servidor vaya rápido
    await new Promise((r) => setTimeout(r, Math.max(0, (reduce ? 0 : 750) - (Date.now() - started))));
    if (!res.ok || !('cards' in res) || !res.cards?.length) {
      setError(res.error ?? 'No se pudo abrir el sobre.');
      setTear(0);
      setPhase('error');
      return;
    }
    const best = res.cards.reduce<Rarity>((b, c) => (RARITY_RANK[c.rarity] > RARITY_RANK[b] ? c.rarity : b), 'common');
    setCards(res.cards);
    setIndex(0);
    // La luz que sale del sobre ya avisa de lo que viene
    setGlow(best === 'common' ? PACK_TONES[type].glow : RARITY_STYLES[best].accent);
    setPhase('burst');
    await new Promise((r) => setTimeout(r, reduce ? 0 : best === 'mythic' ? 1300 : best === 'epic' ? 1000 : 700));
    setPhase('reveal');
  }, [packId, reduce, type]);

  // Rasgar deslizando el dedo (o tocar el sobre para abrirlo)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (phase !== 'ready') return;
    drag.current = { x: e.clientX, width: e.currentTarget.getBoundingClientRect().width, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || phase !== 'ready') return;
    const dx = Math.abs(e.clientX - d.x);
    if (dx > 6) d.moved = true;
    setTear(Math.min(1, dx / (d.width * TEAR_DISTANCE)));
  };
  const onPointerUp = (): void => {
    const d = drag.current;
    drag.current = null;
    if (!d || phase !== 'ready') return;
    if (!d.moved || tear >= 1) void open();
    else setTear(0);
  };

  const next = (): void => {
    if (index < cards.length - 1) setIndex((i) => i + 1);
    else setPhase('summary');
  };

  const current = cards[index];
  const showPack = phase === 'ready' || phase === 'opening' || phase === 'burst' || phase === 'error';

  return (
    <div className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-[#07080c]/95 backdrop-blur-md" role="dialog" aria-modal="true" aria-label={`Abrir ${pack.label}`}>
      <div className="relative z-10 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),1rem)]">
        <p className="font-display text-sm font-bold text-white">{pack.label}</p>
        {phase !== 'opening' && phase !== 'burst' && (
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

      <div className="relative flex flex-1 flex-col items-center justify-center px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)]">
        {showPack && (
          <>
            <motion.div
              className="h-[54vh] w-full max-w-sm touch-none select-none"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                drag.current = null;
                if (phase === 'ready') setTear(0);
              }}
              animate={phase === 'burst' && !reduce ? { scale: [1, 1.04, 0.9], y: [0, -6, 30], opacity: [1, 1, 0] } : phase === 'opening' && !reduce ? { x: [0, -3, 3, -2, 0] } : { scale: 1, y: 0, opacity: 1 }}
              transition={phase === 'burst' ? { duration: 1, times: [0, 0.5, 1] } : { duration: 0.3, repeat: phase === 'opening' ? Infinity : 0 }}
              role={phase === 'ready' ? 'button' : undefined}
              aria-label={phase === 'ready' ? 'Abrir sobre' : undefined}
              style={{ cursor: phase === 'ready' ? 'grab' : 'default' }}
            >
              <PackViewer3D type={type} interactive={phase === 'ready'} torn={phase === 'opening' || phase === 'burst'} tearProgress={tear} glowColor={glow} />
            </motion.div>
            {phase === 'error' ? (
              <div className="mt-4 max-w-sm text-center">
                <p className="text-sm text-rose-200">{error}</p>
                <button type="button" onClick={() => void open()} className="mt-3 h-12 rounded-xl bg-white/[0.1] px-6 text-sm font-bold text-white">
                  Reintentar
                </button>
              </div>
            ) : phase === 'ready' ? (
              <>
                <button
                  type="button"
                  onClick={() => void open()}
                  className="mt-6 inline-flex h-14 min-w-[200px] items-center justify-center gap-2 rounded-2xl bg-kurama px-8 font-display text-base font-extrabold text-ink shadow-[0_0_40px_-8px_hsl(74_90%_58%)] transition-transform active:scale-95"
                >
                  Abrir sobre
                </button>
                <p className="mt-3 text-center text-xs text-muted-foreground">Desliza el dedo por la solapa para rasgarlo · {pack.cards} cartas</p>
              </>
            ) : (
              <p className="mt-6 h-14 font-display text-sm font-bold text-white/80" aria-live="polite">
                {phase === 'burst' && glow && glow !== PACK_TONES[type].glow ? '¡Algo brilla dentro…!' : 'Abriendo…'}
              </p>
            )}
          </>
        )}

        {phase === 'reveal' && current && (
          <CardReveal key={current.id + '-' + index} card={current} index={index} total={cards.length} reduce={reduce} onNext={next} />
        )}

        {phase === 'summary' && (
          <div className="flex w-full max-w-3xl flex-col items-center">
            <p className="font-display text-xl font-extrabold text-white">¡Sobre abierto!</p>
            <p className="mt-1 text-sm text-muted-foreground">{cards.filter((c) => c.isNew).length} nuevas para tu álbum</p>
            <div className="mt-5 flex max-w-full flex-wrap justify-center gap-3">
              {cards.map((c, i) => (
                <motion.div
                  key={c.id + '-' + i}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, rotateY: 90 }}
                  animate={{ opacity: 1, y: 0, rotateY: 0 }}
                  transition={{ delay: reduce ? 0 : i * 0.08, type: 'spring', stiffness: 200, damping: 20 }}
                  style={{ filter: RARITY_RANK[c.rarity] >= RARITY_RANK.epic ? `drop-shadow(0 0 14px ${RARITY_STYLES[c.rarity].accent}88)` : undefined }}
                >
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

// ─── Revelación de cada carta según su rareza ────────────────────────────────

/** Cómo entra cada rareza: común sobria, rara con brillo, épica y mítica a lo grande. */
const ENTRANCE: Record<Rarity, { initial: Record<string, number>; transition: Record<string, unknown> }> = {
  common: { initial: { rotateY: 90, opacity: 0, y: 16, scale: 0.95 }, transition: { duration: 0.35, ease: 'easeOut' } },
  rare: { initial: { rotateY: 180, opacity: 0, scale: 0.75 }, transition: { type: 'spring', stiffness: 190, damping: 20 } },
  epic: { initial: { rotateY: 360, opacity: 0, scale: 0.35, y: 60 }, transition: { type: 'spring', stiffness: 130, damping: 9 } },
  mythic: { initial: { rotateY: 540, opacity: 0, scale: 0.2, y: 90 }, transition: { type: 'spring', stiffness: 110, damping: 8 } },
};
/** Tiempo de "carga" (reverso brillando) antes de enseñar las épicas y míticas. */
const CHARGE_MS: Record<Rarity, number> = { common: 0, rare: 0, epic: 750, mythic: 1300 };

function CardReveal({ card, index, total, reduce, onNext }: { card: Revealed; index: number; total: number; reduce: boolean; onNext: () => void }): React.JSX.Element {
  const style = RARITY_STYLES[card.rarity];
  const big = card.rarity === 'epic' || card.rarity === 'mythic';
  const [shown, setShown] = useState(reduce || !big);

  useEffect(() => {
    if (shown) return;
    const t = setTimeout(() => setShown(true), CHARGE_MS[card.rarity]);
    return () => clearTimeout(t);
  }, [shown, card.rarity]);

  useEffect(() => {
    if (!shown || !big || reduce) return;
    try {
      navigator.vibrate?.(card.rarity === 'mythic' ? [40, 60, 40, 60, 120] : [30, 50, 70]);
    } catch {
      /* sin vibración */
    }
  }, [shown, big, reduce, card.rarity]);

  const entrance = ENTRANCE[card.rarity];
  const onTap = (): void => (shown ? onNext() : setShown(true));

  return (
    <button type="button" onClick={onTap} className="relative flex w-full flex-1 flex-col items-center justify-center" aria-label={shown ? 'Siguiente carta' : 'Enseñar carta'}>
      {/* Destello a pantalla completa en las míticas */}
      {shown && card.rarity === 'mythic' && !reduce && (
        <motion.span aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 bg-white" initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} />
      )}
      <motion.div
        className="relative"
        animate={shown && big && !reduce ? { x: [0, -12, 10, -7, 5, -2, 0], y: [0, 5, -4, 3, -1, 0] } : { x: 0, y: 0 }}
        transition={{ duration: 0.55, delay: 0.12 }}
      >
        {!reduce && <RevealFx rarity={card.rarity} active={shown} color={style.color} accent={style.accent} />}
        <AnimatePresence mode="wait">
          {!shown ? (
            <CardBack key="back" color={style.color} accent={style.accent} mythic={card.rarity === 'mythic'} />
          ) : (
            <motion.div
              key="front"
              initial={reduce ? { opacity: 0 } : entrance.initial}
              animate={{ rotateY: 0, opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={reduce ? { duration: 0.2 } : entrance.transition}
              className="relative"
              style={{ transformPerspective: 900, filter: big ? `drop-shadow(0 0 26px ${style.accent}aa)` : card.rarity === 'rare' ? `drop-shadow(0 0 14px ${style.color}88)` : undefined }}
            >
              <HoloCard card={card} isNew={card.isNew} size="lg" />
              {/* Barrido de luz limpio en raras (y también en las grandes) */}
              {card.rarity !== 'common' && !reduce && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[14px]">
                  <motion.span
                    className="absolute inset-y-0 w-1/2 -skew-x-12"
                    style={{ background: 'linear-gradient(90deg, transparent, rgb(255 255 255 / 0.75), transparent)' }}
                    initial={{ x: '-130%' }}
                    animate={{ x: '260%' }}
                    transition={{ duration: card.rarity === 'rare' ? 0.8 : 1.1, delay: 0.35, ease: 'easeInOut', repeat: big ? 1 : 0, repeatDelay: 0.9 }}
                  />
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <div className="relative z-10 mt-7 flex h-16 flex-col items-center">
        {shown ? (
          <motion.p
            initial={big && !reduce ? { opacity: 0, scale: 2.2, letterSpacing: '0.5em' } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0, letterSpacing: big ? '0.12em' : '0em' }}
            transition={{ duration: big ? 0.5 : 0.25, delay: big ? 0.25 : 0.1 }}
            className={big ? 'font-display text-2xl font-black uppercase' : 'font-display text-lg font-bold'}
            style={
              card.rarity === 'mythic'
                ? { backgroundImage: `linear-gradient(90deg, ${style.color}, ${style.accent}, #fff, ${style.accent})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', filter: `drop-shadow(0 0 10px ${style.accent})` }
                : { color: style.color, textShadow: big ? `0 0 16px ${style.accent}` : undefined }
            }
          >
            {big ? `¡${style.label}!` : style.label}
            {card.isNew ? <span className="ml-2 align-middle text-xs font-bold normal-case tracking-normal text-white">· ¡Nueva!</span> : null}
          </motion.p>
        ) : (
          <p className="font-display text-sm font-bold" style={{ color: style.accent }}>
            {card.rarity === 'mythic' ? '¡¿Qué es esta luz?!' : '¡Algo especial…!'}
          </p>
        )}
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
          Carta {index + 1} de {total} · toca para seguir
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </p>
      </div>
    </button>
  );
}

/** Reverso brillante y temblando antes de una épica o mítica. */
function CardBack({ color, accent, mythic }: { color: string; accent: string; mythic: boolean }): React.JSX.Element {
  return (
    <motion.div
      key="back"
      initial={{ scale: 0.6, opacity: 0, rotateY: -30 }}
      animate={{ scale: [1, 1.04, 1, 1.06, 1], opacity: 1, rotateY: 0, rotate: [0, -2, 2, -3, 3, 0] }}
      exit={{ rotateY: 90, scale: 1.1, opacity: 0, transition: { duration: 0.18 } }}
      transition={{ duration: mythic ? 1.2 : 0.7, ease: 'easeInOut' }}
      className="relative flex aspect-[5/7] w-[240px] items-center justify-center overflow-hidden rounded-[14px] sm:w-[260px]"
      style={{
        transformPerspective: 900,
        background: `radial-gradient(circle at 50% 40%, ${accent}, ${color} 45%, #111 100%)`,
        boxShadow: `0 0 0 3px ${accent}, 0 0 50px 10px ${accent}88`,
      }}
    >
      <span aria-hidden="true" className="absolute inset-0" style={{ background: 'repeating-linear-gradient(45deg, rgb(255 255 255 / 0.08) 0 6px, transparent 6px 14px)' }} />
      <motion.span
        aria-hidden="true"
        className="font-display text-7xl font-black text-white"
        style={{ textShadow: `0 0 24px ${accent}, 0 0 50px #fff` }}
        animate={{ scale: [1, 1.15, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 0.5, repeat: Infinity }}
      >
        九
      </motion.span>
    </motion.div>
  );
}

/** Luz, aura, rayos, ondas y partículas detrás de la carta, según la rareza. */
function RevealFx({ rarity, active, color, accent }: { rarity: Rarity; active: boolean; color: string; accent: string }): React.JSX.Element | null {
  const particles = useMemo(() => {
    const n = rarity === 'mythic' ? 28 : rarity === 'epic' ? 16 : 0;
    return Array.from({ length: n }, (_, i) => {
      const angle = (i / n) * Math.PI * 2 + Math.sin(i * 12.9) * 0.4;
      const dist = 150 + ((Math.sin(i * 78.2) + 1) / 2) * (rarity === 'mythic' ? 170 : 110);
      return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, size: 4 + ((i * 7) % 6), delay: ((i * 13) % 10) / 60, color: i % 2 ? color : accent };
    });
  }, [rarity, color, accent]);

  if (rarity === 'common') {
    return <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[120%] w-[140%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25 blur-3xl" style={{ background: color }} />;
  }
  if (rarity === 'rare') {
    return (
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[130%] w-[160%] rounded-full blur-3xl"
        style={{ x: '-50%', y: '-50%', background: `radial-gradient(circle, ${color}, transparent 65%)` }}
        initial={{ opacity: 0, scale: 0.5 }}
        animate={active ? { opacity: 0.55, scale: 1 } : { opacity: 0.2, scale: 0.7 }}
        transition={{ duration: 0.6 }}
      />
    );
  }

  const mythic = rarity === 'mythic';
  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
      {/* Rayos de luz girando */}
      <motion.span
        className="absolute left-0 top-0 rounded-full mix-blend-screen"
        style={{ x: '-50%', y: '-50%',
          width: mythic ? 820 : 620,
          height: mythic ? 820 : 620,
          background: `repeating-conic-gradient(from 0deg, ${accent}99 0deg 5deg, transparent 5deg ${mythic ? 16 : 24}deg)`,
          maskImage: 'radial-gradient(circle, black 8%, transparent 62%)',
          WebkitMaskImage: 'radial-gradient(circle, black 8%, transparent 62%)',
        }}
        initial={{ opacity: 0, scale: 0.4 }}
        animate={active ? { opacity: mythic ? 0.95 : 0.7, scale: 1, rotate: 360 } : { opacity: 0.35, scale: 0.6, rotate: 30 }}
        transition={{ opacity: { duration: 0.5 }, scale: { duration: 0.6 }, rotate: { duration: mythic ? 9 : 14, repeat: Infinity, ease: 'linear' } }}
      />
      {/* Aura que late */}
      <motion.span
        className="absolute left-0 top-0 rounded-full blur-3xl"
        style={{ x: '-50%', y: '-50%', width: mythic ? 460 : 380, height: mythic ? 560 : 460, background: `radial-gradient(circle, ${accent}, ${color} 40%, transparent 70%)` }}
        animate={active ? { opacity: [0.55, 0.95, 0.55], scale: [1, 1.12, 1] } : { opacity: [0.2, 0.5, 0.2], scale: [0.8, 0.9, 0.8] }}
        transition={{ duration: active ? 1.6 : 0.5, repeat: Infinity, ease: 'easeInOut' }}
      />
      {active && (
        <>
          {/* Ondas expansivas */}
          {Array.from({ length: mythic ? 2 : 1 }, (_, i) => (
            <motion.span
              key={i}
              className="absolute left-0 top-0 rounded-full border-4"
              style={{ x: '-50%', y: '-50%', width: 200, height: 200, borderColor: i ? color : accent }}
              initial={{ scale: 0.3, opacity: 0.95 }}
              animate={{ scale: 3.6, opacity: 0 }}
              transition={{ duration: 0.9, delay: 0.1 + i * 0.22, ease: 'easeOut' }}
            />
          ))}
          {/* Partículas que salen disparadas */}
          {particles.map((p, i) => (
            <motion.span
              key={i}
              className="absolute left-0 top-0 rounded-full"
              style={{ width: p.size, height: p.size, background: p.color, boxShadow: `0 0 10px 2px ${p.color}` }}
              initial={{ x: 0, y: 0, scale: 1.4, opacity: 1 }}
              animate={{ x: p.x, y: p.y, scale: 0, opacity: 0 }}
              transition={{ duration: 1.1 + p.delay * 2, delay: 0.08 + p.delay, ease: [0.15, 0.7, 0.3, 1] }}
            />
          ))}
        </>
      )}
    </span>
  );
}
