import React from 'react';
import Link from 'next/link';
import { ChevronRight, Sparkles } from 'lucide-react';

/** Acceso destacado al Wrapped en el inicio (solo se pinta en diciembre). */
export function WrappedBanner({ year }: { year: number }): React.JSX.Element {
  return (
    <Link
      href="/wrapped"
      className="group relative flex items-center gap-4 overflow-hidden rounded-2xl bg-gradient-to-r from-[#1a2b05] via-[#14171f] to-[#2a0b2f] p-4 ring-1 ring-kurama/30 transition hover:ring-kurama/60 sm:p-5"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-kurama text-ink">
        <Sparkles className="h-6 w-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-kurama">Nuevo · Solo en diciembre</span>
        <span className="block font-display text-lg font-bold text-white sm:text-xl">Tu Kurama Wrapped {year}</span>
        <span className="block text-xs text-slate-300 sm:text-sm">Episodios, tu anime del año, la Arena y tus cromos, en historias.</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-white/70 transition group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
