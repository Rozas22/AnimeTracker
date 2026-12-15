'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { CardLightbox, type LightboxCard } from './CardLightbox';
import { HoloCard } from './HoloCard';

/**
 * Fila de cartas que se desliza con el dedo (encaja carta a carta) y abre
 * cada una en grande al tocarla. Se ven todas: nada de ancho fijo que corte.
 */
type LightboxActions = Omit<React.ComponentProps<typeof CardLightbox>, 'cards' | 'index' | 'onIndex' | 'onClose'>;

export function ShowcaseGallery({
  cards,
  size = 'md',
  className,
  actions,
}: {
  cards: LightboxCard[];
  size?: 'sm' | 'md';
  className?: string;
  /** Las mismas acciones que el álbum (subir nivel, evolucionar, Admin) para tus propias cartas */
  actions?: LightboxActions;
}): React.JSX.Element | null {
  const [open, setOpen] = useState<number | null>(null);
  if (!cards.length) return null;
  return (
    <>
      <ul
        className={cn(
          // Margen interior para que el brillo de las cartas no se corte al desplazar
          '-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain scroll-smooth px-4 py-3 [scrollbar-width:none] [-webkit-overflow-scrolling:touch] sm:-mx-2 sm:px-2 [&::-webkit-scrollbar]:hidden',
          className
        )}
        style={{ touchAction: 'pan-x pan-y' }}
        aria-label="Cartas de la vitrina"
      >
        {cards.map((c, i) => (
          <li key={c.id} className="shrink-0 snap-start scroll-ml-4 sm:scroll-ml-2">
            <HoloCard card={c} copies={c.copies} size={size} levelMotion showcase onClick={() => setOpen(i)} />
          </li>
        ))}
      </ul>
      <CardLightbox {...actions} cards={cards} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
    </>
  );
}
