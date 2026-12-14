import React from 'react';
import Link from 'next/link';
import { ChevronRight, GalleryVerticalEnd, Package } from 'lucide-react';
import type { CardView } from '@/lib/cromos/types';
import { HoloCard } from './HoloCard';

/** Bloque del perfil: tu vitrina y los sobres que tienes sin abrir. */
export function ProfileCromos({ showcase, unopened, totalCards }: { showcase: CardView[]; unopened: number; totalCards: number }): React.JSX.Element {
  return (
    <section aria-labelledby="perfil-cromos" className="rounded-2xl bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="perfil-cromos" className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <GalleryVerticalEnd className="h-5 w-5 text-kurama" aria-hidden="true" />
            Mi vitrina de cromos
          </h2>
          <p className="text-xs text-muted-foreground">{totalCards} cartas en tu álbum</p>
        </div>
        <Link
          href="/cromos"
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-kurama px-4 text-sm font-bold text-ink"
        >
          {unopened > 0 ? (
            <>
              <Package className="h-4 w-4" aria-hidden="true" />
              Abrir {unopened} {unopened === 1 ? 'sobre' : 'sobres'}
            </>
          ) : (
            <>
              Ver álbum
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </Link>
      </div>
      {showcase.length > 0 ? (
        <div className="mt-4 flex gap-3 overflow-x-auto pb-1">
          {showcase.map((c) => (
            <HoloCard key={c.id} card={c} size="md" />
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-400">
          {totalCards > 0 ? 'Elige hasta 3 cartas en el álbum para enseñarlas aquí.' : 'Abre tu primer sobre para empezar la colección.'}
        </p>
      )}
    </section>
  );
}
