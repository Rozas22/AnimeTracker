'use client';

import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { MASTERY_EMBLEM_MODEL } from '@/lib/cromos/card-look';
import { checkModel, loadModelViewer } from '@/lib/cromos/model-viewer';

/**
 * Hueco para un emblema 3D sobre las cartas de Maestría (Nv. 5) en la vista
 * ampliada. Solo aparece si MASTERY_EMBLEM_MODEL tiene ruta, el archivo
 * existe y el visor carga; si no, no pinta nada y la carta 2D queda igual.
 * Va encima de la cresta, sin recibir toques (no tapa la carta).
 */
export function MasteryEmblem3D({ level, src = MASTERY_EMBLEM_MODEL }: { level?: number; src?: string | null }): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const [ready, setReady] = useState(false);
  const active = (level ?? 1) >= 5 && !!src;

  useEffect(() => {
    if (!active || !src) return;
    let alive = true;
    checkModel(src)
      .then((ok) => (ok ? loadModelViewer() : false))
      .then((ok) => alive && setReady(ok))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [active, src]);

  if (!active || !ready || !src) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 z-30 h-[26%] w-[42%] -translate-x-1/2 -translate-y-[58%]">
      <model-viewer
        src={src}
        alt=""
        auto-rotate={reduce ? undefined : true}
        rotation-per-second="40deg"
        disable-zoom
        disable-pan
        interaction-prompt="none"
        shadow-intensity="0"
        exposure="1.1"
        loading="lazy"
        style={{ width: '100%', height: '100%', background: 'transparent' }}
      />
    </div>
  );
}
