'use client';

import React, { useCallback, useRef } from 'react';
import Image from 'next/image';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { RARITY_STYLES } from '@/lib/cromos/rarity';
import type { CardView } from '@/lib/cromos/types';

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
export function HoloCard({ card, copies, isNew, size = 'md', flat = false, onClick, selected, touchTilt = false, className }: HoloCardProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef<number | null>(null);
  const style = RARITY_STYLES[card.rarity];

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
        className={cn('holo-card relative aspect-[5/7] w-full rounded-[14px] p-[3px]', flat && 'pointer-events-auto')}
        style={
          {
            '--holo': flat ? 0 : style.holo,
            '--c1': style.color,
            '--c2': style.accent,
            boxShadow: selected
              ? `0 0 0 3px hsl(74 90% 58%), 0 18px 40px -14px rgb(0 0 0 / 0.9)`
              : card.rarity === 'mythic' || card.rarity === 'epic'
                ? `0 0 26px -6px ${style.color}, 0 18px 40px -14px rgb(0 0 0 / 0.9)`
                : '0 18px 40px -16px rgb(0 0 0 / 0.85)',
            // 'none' solo en la vista ampliada: en filas y álbum el dedo desliza
            touchAction: touchTilt && !flat ? 'none' : 'pan-x pan-y',
          } as React.CSSProperties
        }
      >
        <span aria-hidden="true" className="holo-frame absolute inset-0 rounded-[14px]" />
        <Tag
          type={onClick ? 'button' : undefined}
          onClick={onClick}
          aria-label={onClick ? `${card.name}, ${style.label}` : undefined}
          aria-pressed={onClick && selected !== undefined ? selected : undefined}
          className="relative flex h-full w-full flex-col overflow-hidden rounded-[11px] bg-[#11141b] text-left"
        >
          <span className="relative block flex-1 overflow-hidden">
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
            {!flat && (
              <>
                <span aria-hidden="true" className="holo-shine pointer-events-none absolute inset-0" />
                {(card.rarity === 'epic' || card.rarity === 'mythic') && (
                  <span aria-hidden="true" className="holo-sparkle pointer-events-none absolute inset-0" />
                )}
                <span aria-hidden="true" className="holo-glare pointer-events-none absolute inset-0" />
              </>
            )}
            <span className="absolute left-1.5 top-1.5 flex gap-1">
              <span
                className="rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-ink"
                style={{ background: style.color }}
              >
                {style.label}
              </span>
              {isNew && <span className="rounded-md bg-white px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-ink">Nueva</span>}
            </span>
            {copies && copies > 1 ? (
              <span className="absolute right-1.5 top-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white tabular">x{copies}</span>
            ) : null}
          </span>
          <span className="block border-t px-2 py-1.5" style={{ borderColor: `${style.color}55` }}>
            <span className={cn('block truncate font-display font-bold text-white', size === 'sm' ? 'text-[11px]' : size === 'xl' ? 'text-base' : 'text-[13px]')}>{card.name}</span>
            <span className={cn('block truncate text-muted-foreground', size === 'xl' ? 'text-xs' : 'text-[10px]')}>{card.kind === 'exclusive' ? 'Carta exclusiva' : card.animeTitle}</span>
          </span>
        </Tag>
      </div>
    </div>
  );
}
