import React from 'react';
import Link from 'next/link';
import { Gift } from 'lucide-react';

/** Tus Wrapped de años anteriores, en el perfil. Solo los ves tú. */
export function WrappedHistory({ years }: { years: number[] }): React.JSX.Element {
  return (
    <section aria-labelledby="tus-wrapped" className="rounded-[18px] bg-card p-5 ring-1 ring-white/5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-kurama/15 text-kurama">
          <Gift className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="tus-wrapped" className="font-display text-lg font-bold text-white">
            Tus Wrapped
          </h2>
          <p className="text-sm text-muted-foreground">Vuelve a ver cómo fue cada año. Solo los ves tú.</p>
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {years.map((y) => (
          <li key={y}>
            <Link href={`/wrapped/${y}`} className="inline-flex h-10 items-center rounded-full bg-white/[0.07] px-4 font-display text-sm font-bold text-white transition hover:bg-kurama hover:text-ink">
              Wrapped {y}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
