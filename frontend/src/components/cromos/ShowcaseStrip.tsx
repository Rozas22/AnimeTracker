import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { RARITY_STYLES } from '@/lib/cromos/rarity';
import type { CardView } from '@/lib/cromos/types';

/** Vitrina en miniatura (ranking de la Arena y perfil). */
export function ShowcaseStrip({ cards, size = 'xs', className }: { cards: CardView[]; size?: 'xs' | 'sm'; className?: string }): React.JSX.Element | null {
  if (!cards.length) return null;
  const box = size === 'xs' ? 'h-[30px] w-[22px] rounded-[4px]' : 'h-[64px] w-[46px] rounded-md';
  return (
    <span className={cn('inline-flex items-center gap-1', className)} aria-label={`Vitrina: ${cards.map((c) => c.name).join(', ')}`} role="img">
      {cards.map((c) => (
        <span
          key={c.id}
          title={`${c.name} · ${RARITY_STYLES[c.rarity].label}`}
          className={cn('relative block shrink-0 overflow-hidden bg-[#1b1f29]', box)}
          style={{ boxShadow: `0 0 0 1.5px ${RARITY_STYLES[c.rarity].color}${c.rarity === 'mythic' || c.rarity === 'epic' ? `, 0 0 10px -2px ${RARITY_STYLES[c.rarity].color}` : ''}` }}
        >
          {c.imageUrl && (
            <Image src={c.imageUrl} alt="" fill sizes={size === 'xs' ? '22px' : '46px'} className="object-cover" unoptimized={c.imageUrl.startsWith('http')} />
          )}
        </span>
      ))}
    </span>
  );
}
