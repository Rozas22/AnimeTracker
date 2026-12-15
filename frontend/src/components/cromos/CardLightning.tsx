'use client';

import React, { useEffect, useMemo, useRef } from 'react';

/**
 * Rayos de energía alrededor del marco (Supremo; una chispa suave en Nv. 5).
 *
 * Rendimiento: los rayos se calculan una sola vez por carta (semilla fija) y
 * solo se anima su opacidad con CSS, que va por el compositor: nada de
 * JavaScript por fotograma ni canvas. Fuera de pantalla se pausan
 * (IntersectionObserver) y con "reducir movimiento" no se pintan. Solo se
 * monta en la vista ampliada, la vitrina y la celebración (levelMotion).
 */

// La carta mide 100 × 140 en el viewBox; el SVG sobresale un 7 % por cada lado
const W = 100;
const H = 140;
const PERIM = 2 * (W + H);

function seeded(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Punto del perímetro (d en unidades) y su normal hacia fuera */
function onPerimeter(d: number): { x: number; y: number; nx: number; ny: number } {
  const p = ((d % PERIM) + PERIM) % PERIM;
  if (p < W) return { x: p, y: 0, nx: 0, ny: -1 };
  if (p < W + H) return { x: W, y: p - W, nx: 1, ny: 0 };
  if (p < 2 * W + H) return { x: W - (p - W - H), y: H, nx: 0, ny: 1 };
  return { x: 0, y: H - (p - 2 * W - H), nx: -1, ny: 0 };
}

/** Rayo quebrado que sigue el borde por fuera, con una rama */
function boltAlongEdge(rand: () => number, start: number, length: number): string {
  const steps = Math.max(4, Math.round(length / 6));
  const pts: string[] = [];
  let branch = '';
  for (let i = 0; i <= steps; i++) {
    const { x, y, nx, ny } = onPerimeter(start + (length * i) / steps);
    const off = i === 0 || i === steps ? 0.5 : 1 + rand() * 4.5;
    const px = x + nx * off;
    const py = y + ny * off;
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
    if (i === Math.floor(steps / 2)) {
      const len = 4 + rand() * 6;
      branch = `M${px.toFixed(1)},${py.toFixed(1)} L${(px + nx * len + (rand() - 0.5) * 4).toFixed(1)},${(py + ny * len + (rand() - 0.5) * 4).toFixed(1)}`;
    }
  }
  return `M${pts.join(' L')} ${branch}`;
}

/** Rayo quebrado de un punto a otro (descarga al tocar) */
function boltBetween(rand: () => number, x1: number, y1: number, x2: number, y2: number): string {
  const steps = 6;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const j = i === 0 || i === steps ? 0 : (rand() - 0.5) * 9;
    pts.push(`${(x1 + dx * t + nx * j).toFixed(1)},${(y1 + dy * t + ny * j).toFixed(1)}`);
  }
  return `M${pts.join(' L')}`;
}

export interface LightningSurge {
  id: number;
  /** Punto tocado, en % de la carta */
  x: number;
  y: number;
}

export function CardLightning({ seed, mode, surge }: { seed: number; mode: 'subtle' | 'supreme'; surge?: LightningSurge | null }): React.JSX.Element {
  const ref = useRef<SVGSVGElement>(null);

  // Dos versiones de cada rayo para que parpadee cambiando de forma
  const bolts = useMemo(() => {
    const rand = seeded(seed * 2654435761);
    const n = mode === 'supreme' ? 4 : 1;
    return Array.from({ length: n }, (_, i) => {
      const start = (PERIM * i) / n + rand() * (PERIM / n) * 0.6;
      const length = mode === 'supreme' ? 45 + rand() * 40 : 30 + rand() * 20;
      return {
        a: boltAlongEdge(rand, start, length),
        b: boltAlongEdge(rand, start + 4, length),
        delay: (mode === 'supreme' ? i * 0.7 + rand() * 0.6 : 1 + rand() * 3).toFixed(2),
        period: (mode === 'supreme' ? 2.4 + rand() * 1.4 : 6 + rand() * 3).toFixed(2),
      };
    });
  }, [seed, mode]);

  const surgeBolts = useMemo(() => {
    if (!surge) return [];
    const rand = seeded(surge.id * 7919 + seed);
    const x = (surge.x / 100) * W;
    const y = (surge.y / 100) * H;
    return Array.from({ length: 5 }, (_, i) => {
      const { x: ex, y: ey, nx, ny } = onPerimeter(rand() * PERIM + i * 37);
      return boltBetween(rand, x, y, ex + nx * 3, ey + ny * 3);
    });
  }, [surge, seed]);

  // Fuera de pantalla, las animaciones se pausan
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => {
      el.dataset.paused = entry?.isIntersecting ? 'false' : 'true';
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <svg ref={ref} aria-hidden="true" className="card-lightning" data-mode={mode} viewBox="-7 -9.8 114 159.6" preserveAspectRatio="none">
      {bolts.map((b, i) => (
        <g key={i} className="bolt" style={{ '--d': `${b.delay}s`, '--p': `${b.period}s` } as React.CSSProperties}>
          <g className="bolt-a">
            <path d={b.a} className="bolt-glow" />
            <path d={b.a} className="bolt-core" />
          </g>
          <g className="bolt-b">
            <path d={b.b} className="bolt-glow" />
            <path d={b.b} className="bolt-core" />
          </g>
        </g>
      ))}
      {surge && (
        <g key={surge.id} className="bolt-surge">
          {surgeBolts.map((d, i) => (
            <g key={i}>
              <path d={d} className="bolt-glow" />
              <path d={d} className="bolt-core" />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
