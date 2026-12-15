import React from 'react';
import Link from 'next/link';
import { CalendarHeart, Sparkles } from 'lucide-react';

/** Fuera de diciembre (o si no se pudo preparar): cuándo vuelve y los años pasados. */
export function WrappedClosed({ year, pastYears, failed = false }: { year: number; pastYears: number[]; failed?: boolean }): React.JSX.Element {
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <section className="rounded-2xl bg-card p-6 text-center">
        <CalendarHeart className="mx-auto h-10 w-10 text-kurama" aria-hidden="true" />
        <h1 className="mt-3 font-display text-2xl font-bold text-white">Kurama Wrapped</h1>
        <p className="mt-2 text-sm text-slate-300">
          {failed
            ? 'No hemos podido preparar tu resumen ahora mismo. Vuelve a intentarlo en un rato.'
            : `Tu resumen del año se abre cada diciembre. El de ${year} estará aquí el 1 de diciembre.`}
        </p>
      </section>
      {pastYears.length > 0 && (
        <section className="rounded-2xl bg-card p-5">
          <h2 className="text-sm font-bold text-white">Tus Wrapped anteriores</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {pastYears.map((y) => (
              <li key={y}>
                <Link href={`/wrapped/${y}`} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/[0.08] px-4 text-sm font-bold text-white hover:bg-white/[0.14]">
                  <Sparkles className="h-4 w-4 text-kurama" aria-hidden="true" />
                  {y}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
