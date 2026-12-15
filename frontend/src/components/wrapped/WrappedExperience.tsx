'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getWrappedAction } from '@/lib/wrapped/actions';
import type { WrappedData } from '@/lib/wrapped/types';
import { WrappedStories } from './WrappedStories';

/** Cada cuánto se pide el resto mientras se lee una actividad muy larga (AniList limita peticiones) */
const POLL_MS = 15_000;
const MAX_POLLS = 20;

/**
 * Si es la primera vez y tienes mucha actividad, el resumen se prepara en
 * varias tandas: se espera aquí hasta tenerlo completo y luego se abren las historias.
 */
export function WrappedExperience({ year, initial, showName = false }: { year: number; initial: WrappedData; showName?: boolean }): React.JSX.Element {
  const [data, setData] = useState(initial);
  const [polls, setPolls] = useState(0);
  const waiting = data.partial && polls < MAX_POLLS;

  useEffect(() => {
    if (!waiting) return;
    const t = window.setTimeout(async () => {
      const res = await getWrappedAction(year).catch(() => null);
      if (res?.ok) setData(res.data);
      setPolls((p) => p + 1);
    }, POLL_MS);
    return () => window.clearTimeout(t);
  }, [waiting, polls, year]);

  if (waiting) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center" role="status" aria-live="polite">
        <Loader2 className="h-8 w-8 animate-spin text-kurama" aria-hidden="true" />
        <p className="font-display text-lg font-bold text-white">Preparando tu Wrapped…</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Tienes mucha actividad este año ({data.anime.episodes} episodios repasados de momento). AniList nos deja leerla poco a poco: en un minuto o dos lo tienes.
        </p>
      </div>
    );
  }
  return <WrappedStories data={data} showName={showName} />;
}
