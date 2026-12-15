'use client';

import React, { useEffect, useRef } from 'react';
import { cardLook } from '@/lib/cromos/card-look';

/**
 * Reacción de un toque en la carta, desde el punto tocado y siempre dentro de
 * la silueta (.tapfx-clip). Cuánto hace cada nivel sale de CARD_LOOKS:
 * Nv.1-2 destello · Nv.3 + onda y chispas · Nv.4 + barrido de foil ·
 * Nv.5 + estallido de fuego y monedas que suben. El rebote de la carta lo
 * hace HoloCard. Se monta en cada toque (con key) y se quita sola.
 */
const LIFETIME_MS = 1200;

export function CardTapFx({ level, x, y, coins, onDone }: { level: number; x: number; y: number; coins?: number; onDone: () => void }): React.JSX.Element {
  // El temporizador empieza una sola vez al montar, aunque el padre se repinte
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), LIFETIME_MS);
    return () => clearTimeout(t);
  }, []);

  const { tap } = cardLook(level);
  const fire = tap.burst;
  return (
    <span
      aria-hidden="true"
      className="tapfx pointer-events-none absolute inset-0 z-20"
      data-level={level}
      style={{ '--tx': `${x}%`, '--ty': `${y}%` } as React.CSSProperties}
    >
      <span className="tapfx-clip">
        <span className="tapfx-flash absolute inset-0" />
        {tap.sweep && <span className="tapfx-sweep absolute inset-0" />}
        {fire && <span className="tapfx-burst absolute inset-0" />}
        {tap.ripple && <span className="tapfx-ripple absolute" />}
        {Array.from({ length: tap.sparks }, (_, i) => {
          const angle = (i / tap.sparks) * Math.PI * 2 + (i % 2 ? 0.25 : 0);
          // Distancia en px: las chispas no salen de la carta (el clip las recorta)
          const dist = 34 + (i % 3) * 14;
          return (
            <span
              key={i}
              className="tapfx-spark absolute"
              style={
                {
                  '--dx': `${Math.cos(angle) * dist}px`,
                  '--dy': `${Math.sin(angle) * dist}px`,
                  color: fire ? (i % 2 ? '#ffd86b' : '#ff7a18') : level >= 4 ? (i % 2 ? '#fff3c4' : '#7dd3fc') : '#e2e8f0',
                  background: 'currentColor',
                  animationDelay: `${(i % 4) * 25}ms`,
                } as React.CSSProperties
              }
            />
          );
        })}
        {fire &&
          typeof coins === 'number' &&
          coins > 0 &&
          [-1, 0, 1].map((i) => (
            <span
              key={i}
              className="tapfx-coin absolute whitespace-nowrap font-display text-lg font-extrabold text-amber-200"
              style={{ '--cx': `${i * 28}px`, animationDelay: `${(i + 1) * 110}ms` } as React.CSSProperties}
            >
              +{coins}
            </span>
          ))}
      </span>
    </span>
  );
}
