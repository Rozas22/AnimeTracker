import React from 'react';
import Link from 'next/link';
import { ChevronRight, GalleryVerticalEnd, Package, Zap } from 'lucide-react';
import { cardPower } from '@/lib/cromos/rarity';
import type { CardView } from '@/lib/cromos/types';
import { ShowcaseGallery } from './ShowcaseGallery';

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
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {totalCards} cartas en tu álbum
            {showcase.some((c) => c.kind === 'character') && (
              <span className="inline-flex items-center gap-0.5 font-bold text-sky-200">
                <Zap className="h-3 w-3 fill-current" aria-hidden="true" />
                Poder de vitrina {showcase.reduce((s, c) => s + (c.kind === 'character' ? cardPower(c.rarity, c.level, c.supreme) : 0), 0)}
              </span>
            )}
          </p>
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
        <ShowcaseGallery cards={showcase} className="mt-1" />
      ) : (
        <p className="mt-3 text-sm text-slate-400">
          {totalCards > 0 ? 'Elige hasta 3 cartas en el álbum para enseñarlas aquí.' : 'Abre tu primer sobre para empezar la colección.'}
        </p>
      )}
    </section>
  );
}
