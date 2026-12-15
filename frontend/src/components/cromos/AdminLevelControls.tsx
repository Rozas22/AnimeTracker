'use client';

import React, { useState } from 'react';
import { Loader2, Minus, Plus, ShieldCheck, Zap } from 'lucide-react';
import { setCardLevelAdminAction, setCardSupremeAdminAction } from '@/lib/cromos/admin-actions';
import { MAX_CARD_LEVEL } from '@/lib/cromos/rarity';
import type { ArtMode } from '@/lib/cromos/card-art';

const ART_MODES: { mode: ArtMode; label: string }[] = [
  { mode: 'auto', label: 'Auto' },
  { mode: 'base', label: 'Base' },
  { mode: 'epic', label: 'Épica' },
];

/**
 * Modo Admin: sube o baja el nivel de tu copia al instante, sin coste, para
 * probar el aspecto y las animaciones de cada nivel. El servidor vuelve a
 * comprobar que eres el admin verificado y que el modo está encendido.
 * También deja comparar la ilustración base con la épica (solo en tu pantalla).
 */
export function AdminLevelControls({
  cardId,
  level,
  onChanged,
  artMode,
  onArtMode,
  hasEpic = false,
  testArt = false,
  evolvable = false,
  supreme = false,
  onSupreme,
}: {
  cardId: number;
  level: number;
  onChanged: (from: number, to: number) => void;
  artMode?: ArtMode;
  onArtMode?: (mode: ArtMode) => void;
  /** La carta tiene ilustración épica en card-art.ts */
  hasEpic?: boolean;
  /** La variante es de la lista de prueba (CARD_ART_TEST) */
  testArt?: boolean;
  /** Puede evolucionar a Supremo */
  evolvable?: boolean;
  supreme?: boolean;
  onSupreme?: (on: boolean) => void;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = async (to: number): Promise<void> => {
    if (busy || to < 1 || to > MAX_CARD_LEVEL) return;
    setBusy(true);
    setError(null);
    const res = await setCardLevelAdminAction(cardId, to).catch(() => ({ ok: false, error: 'No se pudo cambiar.' }) as Awaited<ReturnType<typeof setCardLevelAdminAction>>);
    setBusy(false);
    if (!res.ok) return setError(res.error ?? 'No se pudo cambiar.');
    onChanged(level, res.level ?? to);
  };

  const toggleSupreme = async (): Promise<void> => {
    if (busy || !onSupreme) return;
    setBusy(true);
    setError(null);
    const res = await setCardSupremeAdminAction(cardId, !supreme).catch(() => ({ ok: false, error: 'No se pudo cambiar.' }));
    setBusy(false);
    if (!res.ok) return setError(res.error ?? 'No se pudo cambiar.');
    onSupreme(!supreme);
  };

  const btn = 'inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.08] text-white hover:bg-white/[0.14] disabled:opacity-40';
  return (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-dashed border-kurama/40 p-2 text-xs text-slate-200">
      <ShieldCheck className="h-4 w-4 text-kurama" aria-hidden="true" />
      <span className="font-semibold">Admin: Nv.</span>
      <button type="button" className={btn} onClick={() => void set(level - 1)} disabled={busy || level <= 1} aria-label="Bajar un nivel">
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="w-5 text-center font-display text-base font-bold text-white tabular">{busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : level}</span>
      <button type="button" className={btn} onClick={() => void set(level + 1)} disabled={busy || level >= MAX_CARD_LEVEL} aria-label="Subir un nivel">
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
      {Array.from({ length: MAX_CARD_LEVEL }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => void set(n)}
          disabled={busy || n === level}
          className={`h-9 min-w-9 rounded-lg px-2 font-bold ${n === level ? 'bg-kurama text-ink' : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'}`}
          aria-label={`Poner nivel ${n}`}
        >
          {n}
        </button>
      ))}
      {evolvable && onSupreme && (
        <button
          type="button"
          onClick={() => void toggleSupreme()}
          disabled={busy}
          aria-pressed={supreme}
          className={`inline-flex h-9 items-center gap-1 rounded-lg px-2.5 font-bold ${supreme ? 'bg-cyan-300 text-ink' : 'bg-white/[0.06] text-cyan-100 hover:bg-white/[0.12]'}`}
        >
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          {supreme ? 'Quitar Supremo' : 'Supremo'}
        </button>
      )}
      {artMode && onArtMode && (
        <div role="group" aria-label="Ilustración de la carta" className="flex w-full flex-wrap items-center justify-center gap-1.5 border-t border-white/10 pt-2">
          <span className="font-semibold">Arte:</span>
          {ART_MODES.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              onClick={() => onArtMode(mode)}
              aria-pressed={artMode === mode}
              className={`h-8 rounded-lg px-2.5 font-bold ${artMode === mode ? 'bg-kurama text-ink' : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'}`}
            >
              {label}
            </button>
          ))}
          <span className="w-full text-center text-[11px] text-muted-foreground">
            {hasEpic
              ? testArt
                ? 'Variante de PRUEBA (portada del anime en AniList): solo la ves tú con "Épica" o en local. Auto: desde Nv. 4.'
                : 'Esta carta tiene ilustración épica (Auto: desde Nv. 4).'
              : 'Sin ilustración épica: se ve siempre la del catálogo.'}
          </span>
        </div>
      )}
      {error && (
        <p role="alert" className="w-full text-center text-amber-300">
          {error}
        </p>
      )}
    </div>
  );
}
