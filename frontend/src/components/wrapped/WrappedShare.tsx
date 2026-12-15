'use client';

import React, { useState } from 'react';
import { Loader2, Share2 } from 'lucide-react';
import { setWrappedShowNameAction } from '@/lib/wrapped/actions';

/**
 * Comparte tu Wrapped como imagen. La imagen se genera con tu sesión y se
 * descarga o se pasa al menú de compartir del móvil: no hay enlace público.
 * Tu nombre no sale salvo que lo actives.
 */
export function WrappedShare({ year, initialShowName }: { year: number; initialShowName: boolean }): React.JSX.Element {
  const [showName, setShowName] = useState(initialShowName);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const toggleName = async (v: boolean): Promise<void> => {
    setShowName(v);
    const res = await setWrappedShowNameAction(year, v).catch(() => ({ ok: false }));
    if (!res.ok) {
      setShowName(!v);
      setMsg('No se pudo guardar. Inténtalo de nuevo.');
    }
  };

  const share = async (): Promise<void> => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/wrapped/tarjeta?year=${year}&nombre=${showName ? 1 : 0}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const file = new File([await res.blob()], `kurama-wrapped-${year}.png`, { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `Mi Kurama Wrapped ${year}` });
        } catch (e) {
          if ((e as Error).name !== 'AbortError') throw e;
        }
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setMsg('Imagen descargada.');
      }
    } catch {
      setMsg('No se pudo crear la imagen. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={share} disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold text-ink disabled:opacity-70">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
        {busy ? 'Creando imagen…' : 'Compartir imagen'}
      </button>
      <label className="flex cursor-pointer items-center justify-center gap-2 text-xs text-white/70">
        <input type="checkbox" checked={showName} onChange={(e) => void toggleName(e.target.checked)} className="h-4 w-4 accent-[#c6f432]" />
        Mostrar mi nombre en la imagen
      </label>
      <p className="min-h-[1rem] text-center text-xs text-white/60" role="status" aria-live="polite">
        {msg}
      </p>
    </div>
  );
}
