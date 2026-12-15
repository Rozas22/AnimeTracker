'use client';

import React, { useCallback, useRef, useState } from 'react';
import Image from 'next/image';
import { Coins, Crown, Flower2, Leaf, Snowflake, Sparkles, Star, Sun, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LEVEL_NAMES, RARITY_STYLES, cardPower, cardTribute } from '@/lib/cromos/rarity';
import { MONTH_NAMES, MONTH_SHORT, SEASON_STYLES } from '@/lib/cromos/champion';
import type { AnimeSeason, CardView } from '@/lib/cromos/types';
import { CardFrameOrnaments } from './CardFrameOrnaments';
import { CardTapFx } from './CardTapFx';

const SEASON_ICONS: Record<AnimeSeason, typeof Sun> = { WINTER: Snowflake, SPRING: Flower2, SUMMER: Sun, FALL: Leaf };

const MAX_TILT = 14;

export interface HoloCardProps {
  card: CardView;
  /** Copias que tienes (se enseña "x3") */
  copies?: number;
  isNew?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Sin giro ni brillo (listas largas) */
  flat?: boolean;
  onClick?: () => void;
  selected?: boolean;
  /**
   * El giro sigue al dedo aunque se arrastre (vista ampliada). Por defecto el
   * dedo puede desplazar la página o una fila de cartas sin quedarse atrapado.
   */
  touchTilt?: boolean;
  /** Anima el marco y el aura de los niveles 4-5 (vista ampliada y vitrina; en listas van quietos) */
  levelMotion?: boolean;
  /** Reacciona a cada toque según su nivel (vista ampliada) */
  tapFx?: boolean;
  className?: string;
}

const SIZES = {
  sm: 'w-[118px]',
  md: 'w-[clamp(136px,42vw,168px)]',
  lg: 'w-[240px] sm:w-[260px]',
  xl: 'w-[min(78vw,46vh,360px)]',
} as const;
const IMAGE_SIZES = { sm: '120px', md: '170px', lg: '260px', xl: '(max-width: 640px) 80vw, 360px' } as const;

/**
 * Carta coleccionable: marco por rareza y brillo holográfico que sigue al
 * ratón o al dedo. Las épicas y míticas brillan más y llevan destellos.
 */
export function HoloCard({ card, copies, isNew, size = 'md', flat = false, onClick, selected, touchTilt = false, levelMotion = false, tapFx = false, className }: HoloCardProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef<number | null>(null);
  const style = RARITY_STYLES[card.rarity];
  // Cartas de Campeón Mensual: marco, emblema y colores de la estación del mes
  const champ = card.kind === 'exclusive' ? card.champion ?? null : null;
  const season = champ ? SEASON_STYLES[champ.season] : null;
  const SeasonIcon = champ ? SEASON_ICONS[champ.season] : null;
  const frameColor = season?.color ?? style.color;
  const frameAccent = season?.accent ?? style.accent;
  const small = size === 'sm';
  // Nivel de la copia (solo cartas de personaje): 2 pulida · 3 brillante · 4 radiante · 5 maestría
  const level = card.kind === 'character' ? Math.min(5, Math.max(1, Math.trunc(card.level ?? 1))) : 1;
  const awakened = level >= 5;
  const holo = flat ? 0 : level >= 3 ? Math.max(style.holo, 0.6) : style.holo;
  // Poder y tributo de la carta (ver CARD_LEVELS): se ven en el pie salvo en miniatura
  const showStats = card.kind === 'character' && size !== 'sm';
  const power = cardPower(card.rarity, level);
  const tribute = cardTribute(level);
  const subtitle = champ
    ? champ.muse
      ? `${champ.muse.name} · ${champ.muse.anime}`
      : champ.score !== null
        ? `1.º del mes · ${champ.score.toLocaleString('es-ES')} PL`
        : 'Carta exclusiva'
    : card.kind === 'exclusive'
      ? 'Carta exclusiva'
      : card.animeTitle;

  const move = useCallback(
    (clientX: number, clientY: number) => {
      const el = ref.current;
      if (!el || flat) return;
      const rect = el.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => {
        el.dataset.active = 'true';
        el.style.setProperty('--ry', `${(px - 0.5) * MAX_TILT * 2}deg`);
        el.style.setProperty('--rx', `${(0.5 - py) * MAX_TILT * 2}deg`);
        el.style.setProperty('--mx', `${px * 100}%`);
        el.style.setProperty('--my', `${py * 100}%`);
      });
    },
    [flat]
  );

  // Reacción al tocar: pulso de la carta (Web Animations, compone con el giro)
  // y capas de efectos que se montan en cada toque y se quitan solas
  const [taps, setTaps] = useState<number[]>([]);
  const tapSeq = useRef(0);
  const onTap = (): void => {
    if (!tapFx || flat) return;
    const el = ref.current;
    const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (el && !reduceMotion && typeof el.animate === 'function') {
      const k = level >= 5 ? 0.08 : level >= 3 ? 0.06 : 0.04;
      el.animate([{ scale: '1' }, { scale: String(1 - k) }, { scale: String(1 + k) }, { scale: '1' }], { duration: level >= 4 ? 520 : 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
    const id = ++tapSeq.current;
    // Como mucho 3 reacciones a la vez aunque se toque muy rápido
    setTaps((t) => [...t.slice(-2), id]);
  };
  const tapDone = useCallback((id: number) => setTaps((t) => t.filter((x) => x !== id)), []);

  const reset = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (frame.current) cancelAnimationFrame(frame.current);
    el.dataset.active = 'false';
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  }, []);

  const Tag = onClick ? 'button' : 'div';

  return (
    <div className={cn(SIZES[size], 'shrink-0', className)} style={{ perspective: '800px' }}>
      <div
        ref={ref}
        onPointerMove={(e) => move(e.clientX, e.clientY)}
        onPointerLeave={reset}
        onPointerUp={(e) => e.pointerType === 'touch' && reset()}
        onPointerCancel={reset}
        onClick={tapFx ? onTap : undefined}
        data-level={level > 1 ? level : undefined}
        data-shape={level > 1 ? 'true' : undefined}
        data-motion={levelMotion && !flat ? 'true' : undefined}
        className={cn('holo-card relative aspect-[5/7] w-full rounded-[14px] p-[3px]', flat && 'pointer-events-auto')}
        style={
          {
            '--holo': holo,
            '--c1': frameColor,
            '--c2': frameAccent,
            boxShadow: selected
              ? `0 0 0 3px hsl(74 90% 58%), 0 18px 40px -14px rgb(0 0 0 / 0.9)`
              : level >= 4 || card.rarity === 'mythic' || card.rarity === 'epic'
                ? `0 0 26px -6px ${frameColor}, 0 18px 40px -14px rgb(0 0 0 / 0.9)`
                : '0 18px 40px -16px rgb(0 0 0 / 0.85)',
            // 'none' solo en la vista ampliada: en filas y álbum el dedo desliza
            touchAction: touchTilt && !flat ? 'none' : 'pan-x pan-y',
          } as React.CSSProperties
        }
      >
        {level >= 3 && <span aria-hidden="true" className="card-aura pointer-events-none absolute -inset-[6px] rounded-[18px]" />}
        <span aria-hidden="true" className="holo-frame absolute inset-0 rounded-[14px]" />
        <Tag
          type={onClick ? 'button' : undefined}
          onClick={onClick}
          aria-label={onClick ? `${card.name}, ${champ ? 'carta de campeón' : style.label}${level > 1 ? `, nivel ${level}` : ''}` : undefined}
          aria-pressed={onClick && selected !== undefined ? selected : undefined}
          className="holo-inner relative flex h-full w-full flex-col overflow-hidden rounded-[11px] bg-[#11141b] text-left"
        >
          <span className={cn('block overflow-hidden', awakened ? 'absolute inset-0' : 'relative flex-1')}>
            {card.imageUrl ? (
              <Image
                src={card.imageUrl}
                alt=""
                fill
                sizes={IMAGE_SIZES[size]}
                className="object-cover"
                unoptimized={card.imageUrl.startsWith('http')}
              />
            ) : (
              <span className="flex h-full items-center justify-center text-muted-foreground">
                <Sparkles className="h-8 w-8" aria-hidden="true" />
              </span>
            )}
            {champ && season && SeasonIcon && (
              <>
                {/* Sin musa, el arte genérico se tiñe con el color de la estación */}
                {!champ.muse && <span aria-hidden="true" className="absolute inset-0" style={{ background: season.tint, mixBlendMode: 'color' }} />}
                <SeasonIcon aria-hidden="true" className={cn('absolute -right-3 top-6 rotate-12 opacity-25', small ? 'h-14 w-14' : 'h-24 w-24')} style={{ color: season.color }} />
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 flex items-end justify-between px-2 pb-1.5 pt-8"
                  style={{ background: `linear-gradient(to top, rgb(9 11 16 / 0.92), transparent)` }}
                >
                  <span className="font-display font-extrabold leading-none tracking-tight" style={{ color: season.color, fontSize: small ? 15 : size === 'xl' ? 30 : 21 }}>
                    {MONTH_SHORT[champ.month - 1]}
                    <span className="ml-1 text-white/85" style={{ fontSize: '0.62em' }}>
                      {champ.year}
                    </span>
                  </span>
                  {!small && <span className="text-[9px] font-bold uppercase tracking-wider text-white/75">{season.label}</span>}
                </span>
              </>
            )}
            {!flat && (
              <>
                <span aria-hidden="true" className="holo-shine pointer-events-none absolute inset-0" />
                {(card.rarity === 'epic' || card.rarity === 'mythic' || level >= 3) && (
                  <span aria-hidden="true" className="holo-sparkle pointer-events-none absolute inset-0" />
                )}
                {level >= 4 && <span aria-hidden="true" className="holo-foil pointer-events-none absolute inset-0" />}
                <span aria-hidden="true" className="holo-glare pointer-events-none absolute inset-0" />
              </>
            )}
            <span className="holo-badge-tl absolute left-1.5 top-1.5 flex gap-1">
              {champ ? (
                <span className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-ink" style={{ background: frameColor }}>
                  <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                  Campeón
                </span>
              ) : (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-ink"
                  style={{ background: style.color }}
                >
                  {style.label}
                </span>
              )}
              {isNew && <span className="rounded-md bg-white px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-ink">Nueva</span>}
            </span>
            {level > 1 && (
              <span
                className={cn('absolute z-10 flex items-center gap-[1px] rounded-md bg-black/70 px-1 py-0.5', awakened ? 'bottom-[46px] left-1.5' : 'bottom-1.5 left-1.5', small && awakened && 'bottom-[38px]')}
                title={`Nivel ${level} · ${LEVEL_NAMES[level]}`}
              >
                <span className="sr-only">
                  Nivel {level}, {LEVEL_NAMES[level]}
                </span>
                {Array.from({ length: level }, (_, i) => (
                  <Star key={i} aria-hidden="true" className={cn('fill-current', small ? 'h-2 w-2' : 'h-2.5 w-2.5', awakened ? 'text-orange-300' : level >= 4 ? 'text-amber-300' : 'text-slate-100')} />
                ))}
              </span>
            )}

            {champ && champ.edition > 0 && !(copies && copies > 1) ? (
              <span className="holo-badge-tr absolute right-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white tabular" title={`Edición n.º ${champ.edition}`}>
                #{champ.edition}
              </span>
            ) : null}
            {copies && copies > 1 ? (
              <span className="holo-badge-tr absolute right-1.5 top-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white tabular">x{copies}</span>
            ) : null}
          </span>
          <span
            className={cn('block border-t px-2 py-1.5', awakened && 'relative mt-auto border-transparent bg-gradient-to-t from-black/95 via-black/80 to-black/40 pt-3', awakened && !small && 'pb-3.5')}
            style={awakened ? undefined : { borderColor: `${frameColor}55` }}
          >
            <span className={cn('block truncate font-display font-bold text-white', size === 'sm' ? 'text-[11px]' : size === 'xl' ? 'text-base' : 'text-[13px]')}>
              {champ && size !== 'xl' ? `Campeón de ${MONTH_NAMES[champ.month - 1]}` : card.name}
            </span>
            {showStats ? (
              <span className={cn('flex items-center gap-1.5', size === 'xl' ? 'text-xs' : 'text-[10px]')}>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{subtitle}</span>
                <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-sky-200 tabular" title={`Poder ${power}`}>
                  <Zap className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  <span className="sr-only">Poder </span>
                  {power}
                </span>
                {tribute > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-amber-300 tabular" title={`En la vitrina da ${tribute} monedas al día`}>
                    <Coins className="h-2.5 w-2.5" aria-hidden="true" />+{tribute}
                    <span className="sr-only"> monedas al día en la vitrina</span>
                  </span>
                )}
              </span>
            ) : (
              <span className={cn('block truncate text-muted-foreground', size === 'xl' ? 'text-xs' : 'text-[10px]')}>{subtitle}</span>
            )}
          </span>
        </Tag>
        <CardFrameOrnaments level={level} small={small} />
        {taps.map((id) => (
          <CardTapFx key={id} level={level} coins={card.kind === 'character' ? tribute : undefined} onDone={() => tapDone(id)} />
        ))}
      </div>
    </div>
  );
}
