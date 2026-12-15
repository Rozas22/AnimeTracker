import React from 'react';
import { cardLook, insetPolygon, silhouette, toPath } from '@/lib/cromos/card-look';

/**
 * Lo que va dibujado sobre el marco, con la misma silueta que el recorte CSS
 * (viewBox 100×140 = carta 5:7, ver card-look.ts):
 * Nv. 2-5 filo grabado que recorre el marco · Nv. 3 gemas en las muescas ·
 * Nv. 4 esquineras doradas · Nv. 5 filo de oro interior, esquineras de fuego,
 * cresta en el pico de arriba y placa «Maestría» en el de abajo.
 */
export function CardFrameOrnaments({ level, small, supreme = false }: { level: number; small?: boolean; supreme?: boolean }): React.JSX.Element | null {
  if (level < 2) return null;
  const look = cardLook(level);
  const shape = silhouette(look);
  // Filo grabado: a media altura del marco, con sombra debajo para dar relieve
  const engraved = toPath(insetPolygon(shape, look.frame * 0.5));
  const engravedShadow = toPath(insetPolygon(shape, look.frame * 0.5 + 0.35));
  const master = level >= 5;
  const { cut: c, notch: n, arch: a } = look;
  const arm = master ? 11 : 9;
  const corner = `M0 ${c + a + arm} L0 ${c + a} L${c} ${a} L${c + arm} ${a}`;
  const mirrors: Array<string | undefined> = [undefined, 'translate(100 0) scale(-1 1)', 'translate(0 140) scale(1 -1)', 'translate(100 140) scale(-1 -1)'];
  const gid = `orn-${level}`;

  return (
    <>
      <svg aria-hidden="true" className="card-ornaments pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 140" preserveAspectRatio="none">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            {master ? (
              <>
                <stop offset="0" stopColor="#fff3c4" />
                <stop offset="0.45" stopColor="#ff9a1f" />
                <stop offset="1" stopColor="#ff3d00" />
              </>
            ) : (
              <>
                <stop offset="0" stopColor="#fff3c4" />
                <stop offset="0.5" stopColor="#ffd86b" />
                <stop offset="1" stopColor="#b07a1c" />
              </>
            )}
          </linearGradient>
        </defs>

        {/* Filo grabado (Nv. 2-4 en el color de la rareza; Nv. 5 en oro) */}
        <path d={engravedShadow} fill="none" stroke="rgb(0 0 0 / 0.45)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path
          d={engraved}
          fill="none"
          // var() solo funciona en style, no en el atributo stroke
          style={{ stroke: master ? '#ffd86b' : level >= 4 ? '#fff3c4' : 'var(--c1)' }}
          strokeOpacity={master ? 0.95 : 0.85}
          strokeWidth={master ? 1.4 : 1}
          vectorEffect="non-scaling-stroke"
        />
        {/* Nv. 3-4: segunda capa de metal pegada al dibujo (marco en dos tonos):
            banda del color de la rareza sobre el cromo, plata dentro del oro */}
        {(level === 3 || level === 4) && (
          <path
            d={toPath(insetPolygon(shape, look.frame * 0.82))}
            fill="none"
            style={{ stroke: level === 3 ? 'var(--c1)' : '#e8edf5' }}
            strokeWidth={look.frame * 0.36}
            strokeLinejoin="miter"
          />
        )}
        {/* Nv. 5: segundo filo de oro pegado al dibujo (doble marco) */}
        {master && <path d={toPath(insetPolygon(shape, look.frame - 0.2))} fill="none" stroke="#ffd86b" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />}

        {/* Nv. 3: gemas en las muescas */}
        {level === 3 &&
          [n * 0.55, 100 - n * 0.55].map((x, i) => (
            <g key={i} className="card-gem">
              <path d={`M${x} ${70 - 2.6} L${x + 1.8} 70 L${x} ${70 + 2.6} L${x - 1.8} 70 Z`} style={{ fill: 'var(--c1)' }} stroke="#eef2f8" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
              <path d={`M${x - 0.5} ${70 - 1.2} L${x + 0.3} ${70 - 0.4}`} stroke="#fff" strokeWidth={1} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </g>
          ))}

        {/* Nv. 4-5: esquineras */}
        {level >= 4 &&
          mirrors.map((t, i) => (
            <g key={i} transform={t}>
              <path d={corner} fill="none" stroke={`url(#${gid})`} strokeWidth={master ? 3.2 : 2.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <circle cx={c / 2 + 0.8} cy={a + c / 2 + 0.8} r={master ? 1.7 : 1.3} fill={`url(#${gid})`} />
            </g>
          ))}
      </svg>

      {master && !small && (
        <>
          {/* Cresta sobre el pico de arriba */}
          <svg aria-hidden="true" className="card-crest pointer-events-none absolute left-1/2 top-0 h-[9%] w-[26%] -translate-x-1/2 -translate-y-[62%] overflow-visible" viewBox="0 0 52 24">
            <defs>
              <linearGradient id={supreme ? "orn-5-crest-s" : "orn-5-crest"} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={supreme ? '#e0f2fe' : '#ffd86b'} />
                <stop offset="1" stopColor={supreme ? '#7c3aed' : '#ff4d00'} />
              </linearGradient>
            </defs>
            <path d="M2 22 L10 8 L18 16 L26 2 L34 16 L42 8 L50 22 Z" fill={supreme ? "url(#orn-5-crest-s)" : "url(#orn-5-crest)"} stroke="#fff3c4" strokeWidth="1.2" strokeLinejoin="round" />
            <circle cx="26" cy="13" r="3" fill="#fff3c4" />
          </svg>
          {/* Placa de Maestría sobre el pico de abajo */}
          <span
            className={
              supreme
                ? 'card-plate pointer-events-none absolute bottom-0 left-1/2 z-10 -translate-x-1/2 translate-y-[40%] whitespace-nowrap rounded-md border border-cyan-100/80 bg-gradient-to-r from-violet-600 via-cyan-300 to-violet-600 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink shadow-[0_0_16px_rgb(34_211_238/0.8)]'
                : 'card-plate pointer-events-none absolute bottom-0 left-1/2 z-10 -translate-x-1/2 translate-y-[40%] whitespace-nowrap rounded-md border border-amber-200/80 bg-gradient-to-r from-orange-600 via-amber-400 to-orange-600 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink shadow-[0_0_14px_rgb(255_122_24/0.7)]'
            }
          >
            {supreme ? 'Supremo' : 'Maestría'}
          </span>
        </>
      )}
    </>
  );
}
