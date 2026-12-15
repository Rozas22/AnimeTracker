'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { cn } from '@/lib/utils';
import { PACKS, type PackType } from '@/lib/cromos/rarity';

/* <model-viewer> es un web component: se declara para TypeScript */
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string;
        alt?: string;
        poster?: string;
        'camera-controls'?: boolean;
        'auto-rotate'?: boolean;
        'auto-rotate-delay'?: string;
        'rotation-per-second'?: string;
        'disable-zoom'?: boolean;
        'disable-pan'?: boolean;
        'interaction-prompt'?: string;
        'shadow-intensity'?: string;
        exposure?: string;
        loading?: string;
        reveal?: string;
        'touch-action'?: string;
      };
    }
  }
}

let loader: Promise<boolean> | null = null;
/** Carga model-viewer solo cuando hace falta (y el descompresor desde este dominio). */
function loadModelViewer(): Promise<boolean> {
  if (!loader) {
    loader = import('@google/model-viewer')
      .then((mod) => {
        const MV = (mod as unknown as { ModelViewerElement?: { dracoDecoderLocation: string } }).ModelViewerElement;
        if (MV) MV.dracoDecoderLocation = '/decoders/draco/';
        return true;
      })
      .catch(() => false);
  }
  return loader;
}

/** Comprueba si el .glb está subido antes de pedir el visor (sin él no se carga nada). */
const modelExists = new Map<string, Promise<boolean>>();
function checkModel(src: string): Promise<boolean> {
  if (!modelExists.has(src)) {
    modelExists.set(
      src,
      fetch(src, { method: 'HEAD' })
        .then((r) => r.ok && !String(r.headers.get('content-type') ?? '').includes('text/html'))
        .catch(() => false)
    );
  }
  return modelExists.get(src)!;
}

export interface PackViewer3DProps {
  type: PackType;
  /** Gira solo y deja girarlo con el dedo */
  interactive?: boolean;
  /** El sobre se está rasgando/abriendo */
  torn?: boolean;
  /** Cuánto se ha deslizado el dedo por la tira de arriba (0 a 1) */
  tearProgress?: number;
  /** Color de la luz que sale del sobre al abrirlo (la mejor carta) */
  glowColor?: string | null;
  className?: string;
}

/**
 * Sobre en 3D (modelo .glb de Meshy en /public/models). Si el modelo no está
 * subido, el navegador no admite WebGL o falla la carga, se ve el sobre
 * dibujado (PackArt), que también se inclina y se rasga.
 */
export function PackViewer3D({ type, interactive = true, torn = false, tearProgress = 0, glowColor = null, className }: PackViewer3DProps): React.JSX.Element {
  const pack = PACKS[type];
  const [mode, setMode] = useState<'checking' | '3d' | 'fallback'>('checking');
  const viewer = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    setMode('checking');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const webgl = (() => {
      try {
        return !!document.createElement('canvas').getContext('webgl2');
      } catch {
        return false;
      }
    })();
    if (!webgl || reduce) {
      setMode('fallback');
      return;
    }
    // Sin modelo subido no se pide nada al servidor
    if (!pack.model) {
      setMode('fallback');
      return;
    }
    void checkModel(pack.model)
      .then((ok) => (ok ? loadModelViewer() : false))
      .then((ok) => alive && setMode(ok ? '3d' : 'fallback'));
    return () => {
      alive = false;
    };
  }, [pack.model]);

  useEffect(() => {
    const el = viewer.current;
    if (!el || mode !== '3d') return;
    const onError = (): void => setMode('fallback');
    el.addEventListener('error', onError);
    return () => el.removeEventListener('error', onError);
  }, [mode]);

  if (mode === '3d') {
    return (
      <motion.div
        className={cn('relative h-full w-full', className)}
        animate={torn ? { scale: [1, 1.08, 0.2], opacity: [1, 1, 0], rotate: [0, -6, 10] } : { scale: 1, opacity: 1, rotate: 0 }}
        transition={{ duration: torn ? 0.9 : 0.3, ease: 'easeIn' }}
      >
        <model-viewer
          ref={viewer}
          src={pack.model ?? undefined}
          alt={pack.label}
          camera-controls={(interactive && !torn) || undefined}
          auto-rotate
          auto-rotate-delay="0"
          rotation-per-second={torn ? '400deg' : '40deg'}
          disable-zoom
          disable-pan
          interaction-prompt="none"
          shadow-intensity="1"
          exposure="1.1"
          touch-action="pan-y"
          className="block h-full w-full"
          style={{ background: 'transparent', ['--poster-color' as string]: 'transparent' }}
        />
        {torn && <PackBurst color={glowColor ?? PACK_TONES[type].glow} />}
      </motion.div>
    );
  }
  return <PackArt type={type} className={className} pulsing={mode === 'checking'} interactive={interactive} torn={torn} tearProgress={tearProgress} glowColor={glowColor} />;
}

/** Colores de cada sobre: papel metalizado, tinta y luz. */
export const PACK_TONES: Record<PackType, { a: string; b: string; c: string; ink: string; glow: string; stars: number }> = {
  standard: { a: '#475569', b: '#e2e8f0', c: '#334155', ink: '#0f172a', glow: '#e2e8f0', stars: 1 },
  season: { a: '#0369a1', b: '#67e8f9', c: '#4338ca', ink: '#082f49', glow: '#38bdf8', stars: 2 },
  epic: { a: '#86198f', b: '#f0abfc', c: '#be185d', ink: '#2e1065', glow: '#c084fc', stars: 3 },
  mythic: { a: '#4d7c0f', b: '#fde68a', c: '#b45309', ink: '#1a2e05', glow: '#fbbf24', stars: 4 },
};

/** Bordes sellados en zigzag (arriba y abajo), como un sobre de cromos de verdad. */
const CRIMP = (() => {
  const n = 22;
  const d = 1.6;
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= n; i++) {
    const x = ((i * 100) / n).toFixed(2);
    top.push(`${x}% ${i % 2 ? d : 0}%`);
    bottom.unshift(`${x}% ${i % 2 ? 100 - d : 100}%`);
  }
  return `polygon(${[...top, ...bottom].join(',')})`;
})();

/** Línea de rasgado (algo irregular) a la altura de la solapa. */
const TEAR_Y = 16;
const TEAR = (() => {
  const pts: string[] = [];
  for (let i = 0; i <= 20; i++) pts.push(`${i * 5}% ${(TEAR_Y + Math.sin(i * 2.3) * 0.9).toFixed(2)}%`);
  return pts;
})();
const BODY_CLIP = `polygon(${[...TEAR, '100% 100%', '0% 100%'].join(',')})`;
const CAP_CLIP = `polygon(${['0% 0%', '100% 0%', ...[...TEAR].reverse()].join(',')})`;

/** Luz que sale del sobre al abrirse. */
function PackBurst({ color }: { color: string }): React.JSX.Element {
  return (
    <>
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[16%] h-[120%] w-[140%] rounded-full blur-2xl"
        style={{ x: '-50%', y: '-50%', background: `radial-gradient(circle, ${color} 0%, transparent 60%)` }}
        initial={{ opacity: 0, scale: 0.2 }}
        animate={{ opacity: [0, 0.95, 0.7], scale: [0.2, 1, 1.15] }}
        transition={{ duration: 0.9, ease: 'easeOut' }}
      />
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[16%] h-[160%] w-[160%] rounded-full opacity-70 mix-blend-screen"
        style={{ x: '-50%', y: '-50%', background: `repeating-conic-gradient(from 0deg, ${color}aa 0deg 6deg, transparent 6deg 22deg)`, maskImage: 'radial-gradient(circle, black 10%, transparent 60%)', WebkitMaskImage: 'radial-gradient(circle, black 10%, transparent 60%)' }}
        initial={{ opacity: 0, rotate: 0, scale: 0.3 }}
        animate={{ opacity: 0.8, rotate: 90, scale: 1 }}
        transition={{ duration: 1.4, ease: 'easeOut' }}
      />
    </>
  );
}

/** Cara del sobre: papel metalizado con relieve, sellos, solapa y emblema. */
function PackFace({ type, shineX }: { type: PackType; shineX: MotionValue<string> }): React.JSX.Element {
  const t = PACK_TONES[type];
  const pack = PACKS[type];
  return (
    <div className="absolute inset-0 [container-type:inline-size]" style={{ clipPath: CRIMP, background: `linear-gradient(160deg, ${t.a} 0%, ${t.b} 46%, ${t.c} 100%)` }}>
      {/* Arrugas del papel y sombra de los laterales (relieve) */}
      <span aria-hidden="true" className="absolute inset-0" style={{ background: 'repeating-linear-gradient(90deg, rgb(255 255 255 / 0.07) 0 2px, transparent 2px 11px), linear-gradient(90deg, rgb(0 0 0 / 0.38), transparent 9%, transparent 91%, rgb(0 0 0 / 0.38))' }} />
      {/* Brillo metalizado que se mueve al inclinarlo */}
      <motion.span aria-hidden="true" className="absolute inset-0 mix-blend-overlay" style={{ backgroundImage: 'linear-gradient(105deg, transparent 32%, rgb(255 255 255 / 0.75) 46%, transparent 60%)', backgroundSize: '260% 100%', backgroundPositionX: shineX }} />
      {/* Sellos de arriba y abajo */}
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[9%]" style={{ background: 'repeating-linear-gradient(90deg, rgb(0 0 0 / 0.28) 0 1px, rgb(255 255 255 / 0.22) 1px 3px)', boxShadow: 'inset 0 -2px 3px rgb(0 0 0 / 0.35)' }} />
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[8%]" style={{ background: 'repeating-linear-gradient(90deg, rgb(0 0 0 / 0.28) 0 1px, rgb(255 255 255 / 0.22) 1px 3px)', boxShadow: 'inset 0 2px 3px rgb(0 0 0 / 0.35)' }} />
      {/* Línea para rasgar */}
      <span aria-hidden="true" className="absolute inset-x-[4%] border-t-2 border-dashed border-white/55" style={{ top: `${TEAR_Y}%` }} />
      <span aria-hidden="true" className="absolute right-[5%] font-display text-[clamp(0.4rem,5.5cqw,0.65rem)] font-extrabold uppercase tracking-widest text-white/80" style={{ top: `${TEAR_Y - 5.5}%` }}>
        ◂ abrir
      </span>
      {/* Marca */}
      <span className="absolute inset-x-0 top-[21%] text-center font-display text-[clamp(0.45rem,7cqw,0.8rem)] font-black uppercase tracking-[0.35em] text-white/90 drop-shadow">Kurama</span>
      <span
        aria-hidden="true"
        className="absolute left-1/2 top-[29%] flex aspect-square w-[46%] -translate-x-1/2 items-center justify-center rounded-full"
        style={{ background: `radial-gradient(circle at 35% 30%, rgb(255 255 255 / 0.65), ${t.a} 55%, ${t.c})`, boxShadow: `0 0 0 3px rgb(255 255 255 / 0.55), 0 0 0 6px ${t.ink}33, 0 10px 30px -6px ${t.ink}, inset 0 -6px 14px rgb(0 0 0 / 0.35)` }}
      >
        <span className="font-display text-[clamp(1.3rem,24cqw,3.2rem)] font-black leading-none text-white" style={{ textShadow: `0 2px 0 ${t.ink}, 0 0 18px rgb(255 255 255 / 0.6)` }}>
          九
        </span>
      </span>
      <span className="absolute inset-x-1 top-[63%] text-center font-display text-[clamp(0.6rem,11cqw,1.25rem)] font-black uppercase leading-none tracking-wide" style={{ color: t.ink, textShadow: '0 1px 0 rgb(255 255 255 / 0.5)' }}>
        {pack.label.replace('Sobre ', '')}
      </span>
      <span aria-hidden="true" className="absolute inset-x-0 top-[72%] text-center text-[clamp(0.5rem,8cqw,0.95rem)] tracking-[0.2em]" style={{ color: t.ink }}>
        {'★'.repeat(t.stars)}
      </span>
      <span className="absolute left-1/2 top-[80%] -translate-x-1/2 rounded-full px-[0.6em] py-[0.15em] font-display text-[clamp(0.4rem,6cqw,0.7rem)] font-extrabold uppercase tracking-wider text-white" style={{ background: `${t.ink}cc` }}>
        {pack.cards} cartas
      </span>
      {(type === 'epic' || type === 'mythic') && <span aria-hidden="true" className="holo-sparkle absolute inset-0" style={{ ['--holo' as string]: type === 'mythic' ? 1 : 0.7 }} />}
    </div>
  );
}

/**
 * Sobre dibujado: forma de sobre con solapa, sellos en zigzag, relieve y
 * brillo. Se inclina siguiendo el dedo o el ratón y se rasga por la solapa.
 */
export function PackArt({
  type,
  className,
  pulsing,
  interactive = true,
  torn = false,
  tearProgress = 0,
  glowColor = null,
}: {
  type: PackType;
  className?: string;
  pulsing?: boolean;
  interactive?: boolean;
  torn?: boolean;
  tearProgress?: number;
  glowColor?: string | null;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const t = PACK_TONES[type];
  const pack = PACKS[type];
  // Si hay imagen del sobre subida (.webp), se usa esa en vez del dibujo
  const [posterOk, setPosterOk] = useState(false);
  useEffect(() => {
    // Sin imagen subida no se pide nada al servidor
    if (!pack.poster) {
      setPosterOk(false);
      return;
    }
    let alive = true;
    const img = new window.Image();
    img.onload = () => alive && setPosterOk(true);
    img.onerror = () => alive && setPosterOk(false);
    img.src = pack.poster;
    return () => {
      alive = false;
    };
  }, [pack.poster]);

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rotY = useSpring(useTransform(px, [-0.5, 0.5], [-22, 22]), { stiffness: 140, damping: 16 });
  const rotX = useSpring(useTransform(py, [-0.5, 0.5], [16, -16]), { stiffness: 140, damping: 16 });
  const shineX = useTransform(px, [-0.5, 0.5], ['100%', '0%']);

  const onMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!interactive || reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const onLeave = (): void => {
    px.set(0);
    py.set(0);
  };

  const lift = Math.min(1, Math.max(0, tearProgress));
  const glow = glowColor ?? t.glow;

  return (
    <div className={cn('flex h-full w-full items-center justify-center', className)} style={{ perspective: '1100px' }}>
      <div onPointerMove={onMove} onPointerLeave={onLeave} className={cn('relative aspect-[5/7] h-[80%] max-h-full', !torn && !reduce && 'pack-float', pulsing && 'opacity-80')}>
        {/* Sombra en el suelo */}
        <span aria-hidden="true" className="absolute -bottom-[7%] left-1/2 h-[6%] w-[80%] -translate-x-1/2 rounded-[50%] bg-black/60 blur-md" />
        <motion.div className="relative h-full w-full" style={{ rotateX: rotX, rotateY: rotY, transformStyle: 'preserve-3d', filter: `drop-shadow(0 18px 28px rgb(0 0 0 / 0.55)) drop-shadow(0 0 22px ${t.glow}55)` }}>
          {posterOk ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pack.poster ?? undefined} alt="" onError={() => setPosterOk(false)} className="h-full w-full object-contain" />
          ) : (
            <>
              {/* Cuerpo del sobre */}
              <motion.div className="absolute inset-0" style={{ clipPath: BODY_CLIP }} animate={torn ? { y: '4%' } : { y: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
                <PackFace type={type} shineX={shineX} />
              </motion.div>
              {/* Solapa: se levanta al deslizar y sale volando al rasgar */}
              <motion.div
                aria-hidden="true"
                className="absolute inset-0"
                style={{ clipPath: CAP_CLIP, transformOrigin: '0% 16%' }}
                animate={torn ? { x: '55%', y: '-45%', rotate: 38, opacity: 0 } : { x: 0, y: `${-lift * 3}%`, rotate: -lift * 9, opacity: 1 }}
                transition={torn ? { duration: 0.7, ease: [0.3, 0.7, 0.4, 1] } : { type: 'spring', stiffness: 300, damping: 24 }}
              >
                <PackFace type={type} shineX={shineX} />
              </motion.div>
              {/* Rendija de luz mientras se rasga */}
              {(lift > 0 || torn) && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[3%] h-[3px] rounded-full"
                  style={{ top: `${TEAR_Y}%`, width: `${torn ? 94 : lift * 94}%`, background: glow, boxShadow: `0 0 14px 4px ${glow}` }}
                />
              )}
            </>
          )}
          {torn && <PackBurst color={glow} />}
        </motion.div>
      </div>
    </div>
  );
}

/** Compatibilidad: el sobre 2D de antes. */
export function PackFallback({ type, className, pulsing }: { type: PackType; className?: string; pulsing?: boolean }): React.JSX.Element {
  return <PackArt type={type} className={className} pulsing={pulsing} interactive={false} />;
}
