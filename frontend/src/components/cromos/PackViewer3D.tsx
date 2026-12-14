'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  className?: string;
}

/**
 * Sobre en 3D (modelo .glb de Meshy en /public/models). Si el modelo no está
 * subido, el navegador no admite WebGL o falla la carga, se ve el sobre 2D.
 */
export function PackViewer3D({ type, interactive = true, className }: PackViewer3DProps): React.JSX.Element {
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
      <model-viewer
        ref={viewer}
        src={pack.model}
        alt={pack.label}
        camera-controls={interactive || undefined}
        auto-rotate
        auto-rotate-delay="0"
        rotation-per-second="40deg"
        disable-zoom
        disable-pan
        interaction-prompt="none"
        shadow-intensity="1"
        exposure="1.1"
        touch-action="pan-y"
        className={cn('block h-full w-full', className)}
        style={{ background: 'transparent', ['--poster-color' as string]: 'transparent' }}
      />
    );
  }
  return <PackFallback type={type} className={className} pulsing={mode === 'checking'} />;
}

/** Sobre 2D animado: se usa mientras no esté el modelo 3D. */
export function PackFallback({ type, className, pulsing }: { type: PackType; className?: string; pulsing?: boolean }): React.JSX.Element {
  const pack = PACKS[type];
  // Se comprueba antes de pintarla: si la imagen aún no está subida, sobre dibujado
  const [posterOk, setPosterOk] = useState(false);
  useEffect(() => {
    let alive = true;
    const img = new window.Image();
    img.onload = () => alive && setPosterOk(true);
    img.onerror = () => alive && setPosterOk(false);
    img.src = pack.poster;
    return () => {
      alive = false;
    };
  }, [pack.poster]);
  const tones: Record<PackType, string> = {
    standard: 'from-slate-500 via-slate-300 to-slate-600',
    season: 'from-sky-500 via-cyan-300 to-indigo-500',
    epic: 'from-fuchsia-600 via-purple-400 to-pink-500',
    mythic: 'from-lime-300 via-amber-300 to-lime-500',
  };
  return (
    <div className={cn('flex h-full w-full items-center justify-center', className)}>
      <div className={cn('pack-float relative aspect-[3/4] h-[78%] max-h-full', pulsing && 'opacity-80')}>
        {posterOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pack.poster} alt="" onError={() => setPosterOk(false)} className="h-full w-full object-contain drop-shadow-2xl" />
        ) : (
          <div className={cn('relative h-full w-full overflow-hidden rounded-2xl bg-gradient-to-br shadow-2xl ring-1 ring-white/30 [container-type:inline-size]', tones[type])}>
            <span aria-hidden="true" className="absolute inset-x-0 top-[12%] h-[3px] bg-white/60" />
            <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgb(255_255_255/0.55),transparent_55%)]" />
            <span aria-hidden="true" className="absolute inset-x-0 top-[26%] text-center font-display text-[clamp(1.25rem,30cqw,3rem)] font-black leading-none text-white/90 drop-shadow">
              九
            </span>
            <span className="absolute inset-x-1 bottom-[10%] text-center font-display text-[clamp(0.45rem,9cqw,0.8rem)] font-extrabold uppercase leading-tight tracking-wide text-ink/85">
              {pack.label.replace('Sobre ', '')}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
