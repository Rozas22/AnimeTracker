'use client';

import React, { useMemo, useState } from 'react';
import { Medal } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SetProgress } from '@/lib/cromos/types';

type Filter = 'all' | 'almost' | 'done';
/** Te faltan como mucho estas cartas: "casi completo" (igual que sets.ts) */
const ALMOST_MISSING = 3;
const isAlmost = (s: SetProgress): boolean => !s.complete && s.owned > 0 && s.total - s.owned <= ALMOST_MISSING;

/** Colecciones por anime: insignias, progreso ("Frieren 7/15") y filtro de casi completas. */
export function CollectionProgress({ sets, onPick }: { sets: SetProgress[]; onPick: (animeId: number) => void }): React.JSX.Element | null {
  const [filter, setFilter] = useState<Filter>('all');
  const [expanded, setExpanded] = useState(false);
  const badges = sets.filter((s) => s.badge);
  const almost = sets.filter(isAlmost);
  const list = useMemo(() => (filter === 'almost' ? almost : filter === 'done' ? badges : sets), [filter, sets, almost, badges]);
  if (!sets.length) return null;
  const shown = expanded ? list : list.slice(0, 6);

  return (
    <section aria-labelledby="colecciones" className="rounded-2xl bg-card p-4">
      <h2 id="colecciones" className="text-sm font-bold text-white">Colecciones por anime</h2>
      <p className="mt-1 text-xs text-muted-foreground">Reúne los personajes más queridos de cada anime. Al completar uno ganas un sobre de temporada y su insignia.</p>
      {badges.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Insignias de coleccionista">
          {badges.map((s) => (
            <li key={s.animeId} className="inline-flex items-center gap-1 rounded-full bg-amber-300/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
              <Medal className="h-3.5 w-3.5" aria-hidden="true" />
              Coleccionista: {s.title}
            </li>
          ))}
        </ul>
      )}
      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filtrar colecciones">
        {([
          ['all', `Todas (${sets.length})`],
          ['almost', `Casi completas (${almost.length})`],
          ['done', `Completadas (${badges.length})`],
        ] as Array<[Filter, string]>).map(([f, label]) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={cn('h-9 shrink-0 rounded-full px-3 text-xs font-bold', filter === f ? 'bg-kurama text-ink' : 'bg-white/[0.07] text-white')}>
            {label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">{filter === 'almost' ? 'Ninguna colección está a 3 cartas o menos de completarse.' : 'Aún no has completado ninguna colección.'}</p>
      ) : (
        <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
          {shown.map((s) => (
            <li key={s.animeId} className="min-w-0">
              <button type="button" onClick={() => onPick(s.animeId)} className="flex w-full items-center gap-3 rounded-xl bg-white/[0.04] p-2 text-left hover:bg-white/[0.08]">
                {s.coverUrl ? <img src={s.coverUrl} alt="" className="h-12 w-9 shrink-0 rounded-md object-cover" loading="lazy" /> : <span className="h-12 w-9 shrink-0 rounded-md bg-white/[0.06]" />}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-white">{s.title}</span>
                    <span className={cn('shrink-0 text-xs font-bold tabular', s.complete ? 'text-amber-300' : 'text-slate-300')}>
                      {s.owned}/{s.total}
                    </span>
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/[0.08]" role="progressbar" aria-valuemin={0} aria-valuemax={s.total} aria-valuenow={s.owned} aria-label={`${s.title}: ${s.owned} de ${s.total}`}>
                    <span className={cn('block h-full rounded-full', s.complete ? 'bg-amber-300' : 'bg-kurama')} style={{ width: `${Math.round((s.owned / Math.max(1, s.total)) * 100)}%` }} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {list.length > 6 && (
        <button type="button" onClick={() => setExpanded((e) => !e)} className="mt-2 h-9 text-xs font-bold text-kurama">
          {expanded ? 'Ver menos' : `Ver las ${list.length}`}
        </button>
      )}
    </section>
  );
}
