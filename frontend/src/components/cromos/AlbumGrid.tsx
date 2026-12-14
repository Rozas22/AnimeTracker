'use client';

import React, { useMemo, useState } from 'react';
import { Check, Pin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { setShowcaseAction } from '@/lib/cromos/actions';
import { RARITIES, RARITY_RANK, RARITY_STYLES, SHOWCASE_SLOTS, type Rarity } from '@/lib/cromos/rarity';
import type { OwnedCard } from '@/lib/cromos/types';
import { HoloCard } from './HoloCard';
import { CardLightbox } from './CardLightbox';
import { ShowcaseGallery } from './ShowcaseGallery';

type Sort = 'recent' | 'rarity' | 'name';

/**
 * Álbum: tus cartas filtrables por rareza y anime, y la vitrina (hasta 3
 * cartas que se ven en tu perfil y en el ranking de la Arena).
 */
export function AlbumGrid({ cards, initialShowcase }: { cards: OwnedCard[]; initialShowcase: number[] }): React.JSX.Element {
  const [rarity, setRarity] = useState<Rarity | 'all'>('all');
  const [anime, setAnime] = useState<string>('all');
  const [sort, setSort] = useState<Sort>('recent');
  /** Carta del álbum abierta en grande */
  const [zoom, setZoom] = useState<number | null>(null);
  const [showcase, setShowcase] = useState<number[]>(initialShowcase);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<number[]>(initialShowcase);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const animes = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cards) {
      const key = c.kind === 'exclusive' ? 'Exclusivas' : c.animeTitle ?? 'Otros';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));
  }, [cards]);

  const counts = useMemo(() => {
    const out: Record<Rarity, number> = { common: 0, rare: 0, epic: 0, mythic: 0 };
    for (const c of cards) out[c.rarity] += 1;
    return out;
  }, [cards]);

  const visible = useMemo(() => {
    const list = cards.filter(
      (c) => (rarity === 'all' || c.rarity === rarity) && (anime === 'all' || (c.kind === 'exclusive' ? 'Exclusivas' : c.animeTitle ?? 'Otros') === anime)
    );
    const sorted = [...list];
    if (sort === 'rarity') sorted.sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity] || a.name.localeCompare(b.name, 'es'));
    if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return sorted;
  }, [cards, rarity, anime, sort]);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const toggle = (id: number): void => {
    setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : d.length >= SHOWCASE_SLOTS ? d : [...d, id]));
  };

  const save = async (): Promise<void> => {
    setSaving(true);
    const res = await setShowcaseAction(draft).catch(() => ({ ok: false, error: 'No se pudo guardar.' }));
    setSaving(false);
    if (!res.ok) {
      setMessage(res.error ?? 'No se pudo guardar.');
      return;
    }
    setShowcase(draft);
    setEditing(false);
    setMessage('Vitrina guardada: se verá en tu perfil y en el ranking de la Arena.');
  };

  if (!cards.length) {
    return <p className="rounded-2xl bg-card p-5 text-sm text-slate-300">Tu álbum está vacío. Abre tu primer sobre para empezar la colección.</p>;
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="vitrina" className="rounded-2xl bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="vitrina" className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Pin className="h-4 w-4 text-kurama" aria-hidden="true" />
            Tu vitrina
          </h2>
          {editing ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => void save()} disabled={saving} className="h-10 rounded-xl bg-kurama px-4 text-xs font-bold text-ink disabled:opacity-60">
                {saving ? 'Guardando…' : `Guardar (${draft.length}/${SHOWCASE_SLOTS})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(showcase);
                  setEditing(false);
                }}
                className="h-10 rounded-xl bg-white/[0.08] px-4 text-xs font-bold text-white"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(showcase);
                setEditing(true);
                setMessage(null);
              }}
              className="h-10 rounded-xl bg-white/[0.08] px-4 text-xs font-bold text-white hover:bg-white/[0.14]"
            >
              Elegir cartas
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {editing ? `Toca hasta ${SHOWCASE_SLOTS} cartas del álbum para fijarlas.` : 'Hasta 3 cartas que se ven en tu perfil público y en el ranking de la Arena.'}
        </p>
        {(editing ? draft : showcase).length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">Aún no has fijado ninguna carta.</p>
        ) : (
          <ShowcaseGallery cards={(editing ? draft : showcase).flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []))} size="sm" className="mt-1" />
        )}
        {message && (
          <p role="status" className="mt-2 text-xs text-slate-300">
            {message}
          </p>
        )}
      </section>

      <div className="space-y-3">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filtrar por rareza">
          <button
            type="button"
            aria-pressed={rarity === 'all'}
            onClick={() => setRarity('all')}
            className={cn('h-9 shrink-0 rounded-full px-3.5 text-xs font-bold', rarity === 'all' ? 'bg-kurama text-ink' : 'bg-white/[0.07] text-white')}
          >
            Todas ({cards.length})
          </button>
          {RARITIES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rarity === r}
              onClick={() => setRarity(rarity === r ? 'all' : r)}
              className={cn('h-9 shrink-0 rounded-full px-3.5 text-xs font-bold', rarity === r ? 'text-ink' : 'bg-white/[0.07] text-white')}
              style={rarity === r ? { background: RARITY_STYLES[r].color } : undefined}
            >
              {RARITY_STYLES[r].label} ({counts[r]})
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={anime}
            onChange={(e) => setAnime(e.target.value)}
            aria-label="Filtrar por anime"
            className="h-10 min-w-0 flex-1 rounded-xl border border-white/15 bg-background px-3 text-xs font-semibold text-white"
          >
            <option value="all">Todos los animes</option>
            {animes.map(([name, n]) => (
              <option key={name} value={name}>
                {name} ({n})
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label="Ordenar"
            className="h-10 rounded-xl border border-white/15 bg-background px-3 text-xs font-semibold text-white"
          >
            <option value="recent">Más recientes</option>
            <option value="rarity">Por rareza</option>
            <option value="name">Por nombre</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] justify-items-center gap-3 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))]">
        {visible.map((c, i) => {
          const picked = draft.includes(c.id);
          return (
            <div key={c.id} className="relative w-full max-w-[168px]">
              <HoloCard
                card={c}
                copies={c.copies}
                className="!w-full"
                onClick={editing ? () => toggle(c.id) : () => setZoom(i)}
                selected={editing ? picked : undefined}
              />
              {editing && picked && (
                <span className="pointer-events-none absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-kurama text-ink">
                  <Check className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
            </div>
          );
        })}
      </div>
      {visible.length === 0 && <p className="text-sm text-slate-400">No hay cartas con ese filtro.</p>}
      <CardLightbox cards={visible} index={zoom} onIndex={setZoom} onClose={() => setZoom(null)} />
    </div>
  );
}
