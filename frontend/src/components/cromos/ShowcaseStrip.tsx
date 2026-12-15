'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { LEVEL_NAMES, RARITY_STYLES } from '@/lib/cromos/rarity';
import { cardLook } from '@/lib/cromos/card-look';
import type { CardView } from '@/lib/cromos/types';
import { CardLightbox } from './CardLightbox';

/** Vitrina en miniatura (ranking de la Arena). Al tocarla se ven las cartas en grande. */
export function ShowcaseStrip({ cards, size = 'xs', className }: { cards: CardView[]; size?: 'xs' | 'sm'; className?: string }): React.JSX.Element | null {
  const [open, setOpen] = useState<number | null>(null);
  if (!cards.length) return null;
  const box = size === 'xs' ? 'h-[30px] w-[22px] rounded-[4px]' : 'h-[64px] w-[46px] rounded-md';
  return (
    <>
      {/* Un solo botón para toda la tira: las miniaturas son muy pequeñas para tocarlas una a una */}
      <button
        type="button"
        onClick={() => setOpen(0)}
        className={cn('-m-1 inline-flex items-center gap-1 rounded-md p-1 transition-colors hover:bg-white/[0.06]', className)}
        aria-label={`Ver vitrina en grande: ${cards.map((c) => ((c.level ?? 1) > 1 ? `${c.name} (Nv. ${c.level})` : c.name)).join(', ')}`}
      >
        {cards.map((c) => {
          const level = c.kind === 'character' ? (c.level ?? 1) : 1;
          // Nv. 4 marco dorado, Nv. 5 fuego; si no, el color de la rareza
          const ring = level >= 5 ? '#ff7a18' : level >= 4 ? '#ffd86b' : RARITY_STYLES[c.rarity].color;
          const glow = level >= 4 || c.rarity === 'mythic' || c.rarity === 'epic';
          return (
          <span
            key={c.id}
            title={`${c.name} · ${RARITY_STYLES[c.rarity].label}${level > 1 ? ` · Nv. ${level} ${LEVEL_NAMES[level]}` : ''}`}
            className={cn('relative block shrink-0 overflow-hidden bg-[#1b1f29]', box)}
            style={{ boxShadow: `0 0 0 ${level >= 4 ? 2 : 1.5}px ${ring}${glow ? `, 0 0 10px -2px ${ring}` : ''}` }}
          >
            {c.imageUrl && (
              <Image src={c.imageUrl} alt="" fill sizes={size === 'xs' ? '22px' : '46px'} className="object-cover" unoptimized={c.imageUrl.startsWith('http')} />
            )}
            {/* Sello del nivel (Nv. 3+), como en la carta grande */}
            {cardLook(level).seal && (
              <span
                aria-hidden="true"
                className={cn('card-seal absolute bottom-0 right-0', size === 'xs' ? '!h-[11px] !w-[11px] !text-[7px]' : '!h-[16px] !w-[16px] !text-[9px]')}
                data-seal={cardLook(level).seal!}
              >
                {level}
              </span>
            )}
          </span>
          );
        })}
      </button>
      <CardLightbox cards={cards} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
    </>
  );
}
