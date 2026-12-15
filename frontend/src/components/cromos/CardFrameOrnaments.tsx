import React from 'react';

/**
 * Remates del marco de los niveles altos, encima del borde recortado:
 * Nv. 4 esquineras doradas con remaches; Nv. 5 esquineras de fuego, cresta
 * arriba y placa «Maestría» abajo. Las medidas van en el mismo sistema que el
 * recorte CSS (--cut en % del ancho): viewBox 100×140 = carta 5:7.
 */
const CUT: Record<4 | 5, number> = { 4: 7, 5: 9 };

export function CardFrameOrnaments({ level, small }: { level: number; small?: boolean }): React.JSX.Element | null {
  if (level < 4) return null;
  const lv = (level >= 5 ? 5 : 4) as 4 | 5;
  const c = CUT[lv];
  const arm = lv === 5 ? 12 : 9;
  const id = `orn-${lv}`;
  const corner = `M0 ${c + arm} L0 ${c} L${c} 0 L${c + arm} 0`;
  const corners: Array<string | undefined> = [undefined, 'translate(100 0) scale(-1 1)', 'translate(0 140) scale(1 -1)', 'translate(100 140) scale(-1 -1)'];
  return (
    <>
      <svg aria-hidden="true" className="card-ornaments pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 140" preserveAspectRatio="none">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            {lv === 5 ? (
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
        {corners.map((t, i) => (
          <g key={i} transform={t}>
            <path d={corner} fill="none" stroke={`url(#${id})`} strokeWidth={lv === 5 ? 3.2 : 2.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <circle cx={c / 2 + 0.6} cy={c / 2 + 0.6} r={lv === 5 ? 1.7 : 1.3} fill={`url(#${id})`} />
          </g>
        ))}
      </svg>
      {lv === 5 && !small && (
        <>
          {/* Cresta sobre el borde superior */}
          <svg aria-hidden="true" className="card-crest pointer-events-none absolute left-1/2 top-0 h-[9%] w-[26%] -translate-x-1/2 -translate-y-[55%] overflow-visible" viewBox="0 0 52 24">
            <path d="M2 22 L10 8 L18 16 L26 2 L34 16 L42 8 L50 22 Z" fill="url(#orn-5-crest)" stroke="#fff3c4" strokeWidth="1.2" strokeLinejoin="round" />
            <circle cx="26" cy="13" r="3" fill="#fff3c4" />
            <defs>
              <linearGradient id="orn-5-crest" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffd86b" />
                <stop offset="1" stopColor="#ff4d00" />
              </linearGradient>
            </defs>
          </svg>
          {/* Placa de Maestría sobre el borde inferior */}
          <span className="card-plate pointer-events-none absolute bottom-0 left-1/2 z-10 -translate-x-1/2 translate-y-1/2 whitespace-nowrap rounded-md border border-amber-200/80 bg-gradient-to-r from-orange-600 via-amber-400 to-orange-600 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.18em] text-ink shadow-[0_0_14px_rgb(255_122_24/0.7)]">
            Maestría
          </span>
        </>
      )}
    </>
  );
}
