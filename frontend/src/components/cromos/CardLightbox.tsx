'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LEVEL_NAMES, RARITY_STYLES } from '@/lib/cromos/rarity';
import { SEASON_STYLES } from '@/lib/cromos/champion';
import type { CardView, EvolveResult, LevelUpResult, OwnedCard, RecycleResult } from '@/lib/cromos/types';
import { RecycleOne } from './RecycleDialog';
import { LevelUpPanel } from './LevelUpPanel';
import { EvolvePanel } from './EvolvePanel';
import { CardLevelBenefits } from './CardLevelBenefits';
import { AdminLevelControls } from './AdminLevelControls';
import { cardArt, type ArtMode } from '@/lib/cromos/card-art';
import { MasteryEmblem3D } from './MasteryEmblem3D';
import { HoloCard } from './HoloCard';
import { CardBack } from './CardBack';

/** inert como atributo HTML (React 18 aún no lo conoce): la cara oculta no recibe foco ni toques */
const inert = (on: boolean): Record<string, string> => (on ? { inert: '' } : {});

export type LightboxCard = CardView & { copies?: number; obtainedAt?: string };

const fmtDate = (iso?: string): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
};

/**
 * Cromo en grande. Se cierra tocando fuera, con la X o con Escape; las
 * flechas (o ← →) pasan a la carta de al lado si se abrió desde una lista.
 */
export function CardLightbox({
  cards,
  index,
  onIndex,
  onClose,
  onRecycled,
  onLeveled,
  coins,
  onAdminLevel,
  onEvolved,
  onAdminSupreme,
}: {
  /** Si se pasa (álbum), tus cartas en Nv. 5 evolucionables pueden pasar a Supremo */
  onEvolved?: (cardId: number, res: EvolveResult) => void;
  /** Modo Admin: activar o quitar Supremo al instante */
  onAdminSupreme?: (cardId: number, on: boolean) => void;
  /** Modo Admin (solo admin verificado): cambiar el nivel al instante */
  onAdminLevel?: (cardId: number, from: number, to: number) => void;
  cards: LightboxCard[];
  index: number | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  /** Si se pasa, las cartas con copias repetidas se pueden reciclar desde aquí (álbum) */
  onRecycled?: (cardId: number, res: RecycleResult) => void;
  /** Si se pasa (álbum), tus cartas se pueden subir de nivel desde aquí */
  onLeveled?: (cardId: number, res: LevelUpResult) => void;
  /** Tus monedas, para enseñar si te llega para subir de nivel */
  coins?: number;
}): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const closeRef = useRef<HTMLButtonElement>(null);
  // Modo Admin: comparar ilustración base y épica (solo en esta pantalla)
  const [artMode, setArtMode] = useState<ArtMode>('auto');
  const open = index !== null && !!cards[index];
  const card = open ? cards[index!]! : null;
  // Anverso / reverso (solo cartas de personaje); vuelve al anverso al cambiar de carta
  const [flipped, setFlipped] = useState(false);
  const cardKey = card ? `${card.id}-${index}` : '';
  useEffect(() => setFlipped(false), [cardKey]);
  const canFlip = card?.kind === 'character';

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const prevFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && index! < cards.length - 1) onIndex(index! + 1);
      else if (e.key === 'ArrowLeft' && index! > 0) onIndex(index! - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      prevFocus?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, cards.length]);

  if (typeof document === 'undefined') return null;
  const style = card ? RARITY_STYLES[card.rarity] : null;
  const date = fmtDate(card?.obtainedAt);

  // Se cierra al instante (sin animación de salida) para que nunca quede una capa invisible bloqueando toques
  return createPortal(
    <>
      {card && style && (
        <motion.div
          key="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${card.name}, carta ${style.label.toLowerCase()}`}
          style={{ justifyContent: 'safe center' }}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-y-auto overscroll-contain bg-black/85 px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-[max(env(safe-area-inset-top),1rem)] backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="absolute right-4 top-[max(env(safe-area-inset-top),1rem)] flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.1] text-white hover:bg-white/[0.18]"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>

          {/* pt-4: espacio para la cresta del marco de Nv. 5 */}
          <div className="flex items-center gap-2 pt-4 sm:gap-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <NavButton dir="prev" disabled={index! <= 0} onClick={() => onIndex(index! - 1)} className="hidden sm:flex" />
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={card.id + '-' + index}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, rotateY: -20 }}
                animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                exit={reduce ? { opacity: 0, transition: { duration: 0.1 } } : { opacity: 0, scale: 0.92, transition: { duration: 0.12 } }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                style={{ transformPerspective: 900, filter: card.rarity === 'epic' || card.rarity === 'mythic' ? `drop-shadow(0 0 30px ${style.accent}77)` : undefined }}
              >
                <div className="card-flip relative" data-flipped={canFlip && flipped ? 'true' : undefined} onDoubleClick={() => canFlip && setFlipped((f) => !f)}>
                  <div className="card-flip-inner">
                    <div className="card-face" aria-hidden={canFlip && flipped ? true : undefined} {...inert(canFlip && flipped)}>
                      <HoloCard card={card} copies={card.copies} size="xl" touchTilt levelMotion tapFx artMode={onAdminLevel ? artMode : 'auto'} />
                      {/* Nv. 5: emblema 3D opcional (desactivado mientras no haya modelo) */}
                      {card.kind === 'character' && !flipped && <MasteryEmblem3D level={card.level} />}
                    </div>
                    {canFlip && (
                      <div className="card-face card-face--back" aria-hidden={!flipped} {...inert(!flipped)}>
                        <CardBack card={card} />
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
            <NavButton dir="next" disabled={index! >= cards.length - 1} onClick={() => onIndex(index! + 1)} className="hidden sm:flex" />
          </div>

          {canFlip && (
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              aria-pressed={flipped}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.08] px-3 text-xs font-bold text-white hover:bg-white/[0.14]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {flipped ? 'Ver anverso' : 'Ver estadísticas'}
            </button>
          )}

          <div className="mt-3 max-w-sm text-center">
            <p className="font-display text-xl font-extrabold text-white">{card.name}</p>
            {card.champion ? (
              <div className="mt-1 space-y-0.5 text-sm text-slate-300">
                <p>
                  Carta de campeón · {SEASON_STYLES[card.champion.season].label}
                  {card.champion.edition > 0 ? ` · Edición n.º ${card.champion.edition}` : ''}
                </p>
                <p className="text-xs text-slate-400">
                  {card.champion.score !== null
                    ? `1.º de la liga mensual con ${card.champion.score.toLocaleString('es-ES')} PL`
                    : '1.º de la liga mensual'}
                </p>
                {card.champion.muse && (
                  <p className="text-xs text-slate-400">
                    Musa del mes: <span className="text-slate-200">{card.champion.muse.name}</span>
                    {card.champion.muse.anime ? ` (${card.champion.muse.anime})` : ''}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-0.5 text-sm text-slate-300">{card.kind === 'exclusive' ? 'Carta exclusiva' : card.animeTitle}</p>
            )}
            <p className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="rounded-md px-2 py-0.5 font-bold uppercase tracking-wider text-ink" style={{ background: card.champion ? SEASON_STYLES[card.champion.season].color : style.color }}>
                {card.champion ? 'Campeón · ' : ''}
                {style.label}
              </span>
              {card.kind === 'character' && (card.level ?? 1) > 1 ? (
                <span className="rounded-md bg-white/10 px-2 py-0.5 font-bold text-white">
                  Nv. {card.level} · {LEVEL_NAMES[card.level ?? 1]}
                </span>
              ) : null}
              {card.copies ? <span className="text-slate-300">{card.copies === 1 ? '1 copia' : `${card.copies} copias`}</span> : null}
              {date && <span className="text-slate-400">· desde el {date}</span>}
            </p>
            {card.kind === 'character' && <CardLevelBenefits rarity={card.rarity} level={card.level} supreme={card.supreme} evolvable={card.evolvable} />}
            {onAdminLevel && card.kind === 'character' && card.obtainedAt ? (
              <AdminLevelControls
                cardId={card.id}
                level={card.level ?? 1}
                onChanged={(from, to) => onAdminLevel(card.id, from, to)}
                artMode={artMode}
                onArtMode={setArtMode}
                hasEpic={cardArt(card, 'epic').hasEpic}
                testArt={cardArt(card, 'epic').isTest}
                evolvable={card.evolvable}
                supreme={card.supreme}
                onSupreme={onAdminSupreme ? (on) => onAdminSupreme(card.id, on) : undefined}
              />
            ) : null}
            {onLeveled && card.kind === 'character' && card.copies && card.obtainedAt ? (
              <LevelUpPanel card={card as OwnedCard} coins={coins ?? 0} onDone={onLeveled} />
            ) : null}
            {onEvolved && card.kind === 'character' && card.copies && card.obtainedAt ? <EvolvePanel card={card as OwnedCard} onDone={onEvolved} /> : null}
            {onRecycled && card.copies && card.copies > 1 && card.kind === 'character' && card.obtainedAt ? (
              <RecycleOne card={card as OwnedCard} onDone={onRecycled} />
            ) : null}
            {cards.length > 1 && (
              // En el móvil las flechas van aquí abajo para no tapar la carta
              <div className="mt-2 flex items-center justify-center gap-3">
                <NavButton dir="prev" disabled={index! <= 0} onClick={() => onIndex(index! - 1)} className="sm:hidden" />
                <p className="text-[11px] text-muted-foreground tabular">
                  {index! + 1} de {cards.length}
                </p>
                <NavButton dir="next" disabled={index! >= cards.length - 1} onClick={() => onIndex(index! + 1)} className="sm:hidden" />
              </div>
            )}
          </div>
        </motion.div>
      )}
    </>,
    document.body
  );
}

function NavButton({ dir, disabled, onClick, className }: { dir: 'prev' | 'next'; disabled: boolean; onClick: () => void; className?: string }): React.JSX.Element {
  const Icon = dir === 'prev' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === 'prev' ? 'Carta anterior' : 'Carta siguiente'}
      className={cn('h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white transition-opacity hover:bg-white/[0.16] disabled:pointer-events-none disabled:opacity-25 sm:h-12 sm:w-12', className)}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}
