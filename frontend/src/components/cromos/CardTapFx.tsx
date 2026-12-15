'use client';

import React, { useEffect, useRef } from 'react';

/**
 * Reacción de un toque en la carta, más intensa cuanto más nivel:
 * Nv.1 pulso · Nv.2 onda metálica por el marco · Nv.3 onda y destellos ·
 * Nv.4 barrido holográfico y chispas · Nv.5 estallido de energía, chispas de
 * fuego y monedas que suben. Se monta en cada toque (con key) y se quita sola.
 * El pulso de la carta lo hace HoloCard; aquí solo van las capas de encima.
 */
const SPARKS: Record<number, number> = { 1: 0, 2: 0, 3: 8, 4: 12, 5: 16 };
const LIFETIME_MS = 1300;

export function CardTapFx({ level, coins, onDone }: { level: number; coins?: number; onDone: () => void }): React.JSX.Element {
  // El temporizador empieza una sola vez al montar, aunque el padre se repinte
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), LIFETIME_MS);
    return () => clearTimeout(t);
  }, []);

  const sparks = SPARKS[level] ?? 0;
  const fire = level >= 5;
  return (
    <span aria-hidden="true" className="tapfx pointer-events-none absolute inset-0 z-20" data-level={level}>
      {level >= 2 && <span className="tapfx-ring absolute inset-0" />}
      {level >= 4 && (
        <span className="tapfx-clip absolute inset-[3px] overflow-hidden rounded-[11px]">
          <span className="tapfx-sweep absolute inset-0" />
          {fire && <span className="tapfx-burst absolute inset-0" />}
        </span>
      )}
      {Array.from({ length: sparks }, (_, i) => {
        const angle = (i / sparks) * Math.PI * 2 + (i % 2 ? 0.2 : 0);
        const dist = 46 + (i % 3) * 10;
        return (
          <span
            key={i}
            className="tapfx-spark absolute left-1/2 top-1/2"
            style={
              {
                '--dx': `${Math.cos(angle) * dist}%`,
                '--dy': `${Math.sin(angle) * dist * 0.72}%`,
                background: fire ? (i % 2 ? '#ffd86b' : '#ff7a18') : level >= 4 ? (i % 2 ? '#fff3c4' : '#7dd3fc') : '#ffffff',
                animationDelay: `${(i % 4) * 25}ms`,
              } as React.CSSProperties
            }
          />
        );
      })}
      {fire &&
        typeof coins === 'number' &&
        coins > 0 &&
        [0, 1, 2].map((i) => (
          <span key={i} className="tapfx-coin absolute font-display text-lg font-extrabold text-amber-200" style={{ left: `${30 + i * 20}%`, animationDelay: `${i * 120}ms` }}>
            +{coins}
          </span>
        ))}
    </span>
  );
}
