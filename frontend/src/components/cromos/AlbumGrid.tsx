'use client';

import React, { useMemo, useState } from 'react';
import { Check, Pin, Recycle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { setShowcaseAction } from '@/lib/cromos/actions';
import { RARITIES, RARITY_RANK, RARITY_STYLES, SHOWCASE_SLOTS, type Rarity } from '@/lib/cromos/rarity';
import type { LevelUpResult, OwnedCard, RecycleResult, EvolveResult } from '@/lib/cromos/types';
import { RecycleAllDialog, duplicatesOf } from './RecycleDialog';
import { CollectionProgress } from './CollectionProgress';
import type { SetProgress } from '@/lib/cromos/types';
import { HoloCard } from './HoloCard';
import { CardLightbox } from './CardLightbox';
import { LevelUpCelebration, type LevelUpInfo } from './LevelUpCelebration';
import { ShowcaseGallery } from './ShowcaseGallery';
import { ShowcaseTribute } from './ShowcaseTribute';

type Sort = 'recent' | 'rarity' | 'name' | 'level';

/**
 * Álbum: tus cartas filtrables por rareza y anime, y la vitrina (hasta 3
 * cartas que se ven en tu perfil y en el ranking de la Arena).
 */
export function AlbumGrid({
  cards,
  initialShowcase,
  onCardsChange,
  sets = [],
  coins = 0,
  tributeClaimed = false,
  onTributeClaimed,
  adminMode = false,
}: {
  /** Modo Admin encendido (solo admin verificado): controles de nivel */
  adminMode?: boolean;
  /** Ya se recogió hoy el tributo de la vitrina */
  tributeClaimed?: boolean;
  /** Tras recoger el tributo: saldo nuevo */
  onTributeClaimed?: (coins: number | undefined) => void;
  /** Tus monedas (para subir de nivel) */
  coins?: number;
  sets?: SetProgress[];
  cards: OwnedCard[];
  initialShowcase: number[];
  /** Tras reciclar: cartas con las copias nuevas y saldo de monedas */
  onCardsChange?: (cards: OwnedCard[], coins?: number) => void;
}): React.JSX.Element {
  const [rarity, setRarity] = useState<Rarity | 'all'>('all');
  const [anime, setAnime] = useState<string>('all');
  const [sort, setSort] = useState<Sort>('recent');
  /** Carta del álbum abierta en grande */
  // Se guarda el id (no la posición): al subir de nivel o reciclar, la lista
  // puede reordenarse y la vista ampliada debe seguir en la misma carta
  const [zoomId, setZoomId] = useState<number | null>(null);
  const [showcase, setShowcase] = useState<number[]>(initialShowcase);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<number[]>(initialShowcase);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [recycling, setRecycling] = useState(false);
  const [celebration, setCelebration] = useState<LevelUpInfo | null>(null);
  const dupCount = useMemo(() => duplicatesOf(cards).reduce((s, d) => s + d.extra, 0), [cards]);

  const recycledAll = (res: RecycleResult): void => {
    setRecycling(false);
    onCardsChange?.(cards.map((c) => (c.kind === 'character' && c.copies > 1 ? { ...c, copies: 1 } : c)), res.coins);
    if (res.gained) setMessage(`Has reciclado ${res.recycled === 1 ? '1 copia' : `${res.recycled} copias`} y ganado ${res.gained} monedas.`);
  };

  const recycledOne = (cardId: number, res: RecycleResult): void => {
    onCardsChange?.(cards.map((c) => (c.id === cardId && typeof res.copiesLeft === 'number' ? { ...c, copies: res.copiesLeft } : c)), res.coins);
    setMessage(res.gained ? `+${res.gained} monedas por reciclar ${res.recycled === 1 ? '1 copia' : `${res.recycled} copias`}.` : null);
  };

  const leveled = (cardId: number, res: LevelUpResult): void => {
    const card = cards.find((c) => c.id === cardId);
    onCardsChange?.(
      cards.map((c) => (c.id === cardId ? { ...c, level: res.level ?? c.level, copies: typeof res.copiesLeft === 'number' ? res.copiesLeft : c.copies } : c)),
      res.coins
    );
    if (card && res.level) setMessage(`¡${card.name} sube a Nv. ${res.level}!${res.spent ? ` (−${res.spent} monedas)` : ''}`);
    // Celebración solo si de verdad ha subido (no en una petición repetida)
    const from = card?.level ?? 1;
    if (card && res.level && res.level > from) {
      const usedCopies = typeof res.copiesLeft === 'number' ? Math.max(0, card.copies - res.copiesLeft) : 0;
      setCelebration({ card: { ...card, level: res.level }, from, to: res.level, spent: res.spent ?? 0, usedCopies });
    }
  };

  // Evolución a Supremo: la carta cambia y su propia celebración
  const evolved = (cardId: number, res: EvolveResult): void => {
    const card = cards.find((c) => c.id === cardId);
    onCardsChange?.(cards.map((c) => (c.id === cardId ? { ...c, supreme: true, copies: typeof res.copiesLeft === 'number' ? res.copiesLeft : c.copies } : c)));
    if (card && !card.supreme) setCelebration({ card: { ...card, supreme: true }, from: 5, to: 5, spent: 0, usedCopies: res.used ?? 0, supreme: true });
  };

  // Modo Admin: Supremo al instante (en Nv. 5); al activarlo, la celebración
  const adminSupreme = (cardId: number, on: boolean): void => {
    const card = cards.find((c) => c.id === cardId);
    onCardsChange?.(cards.map((c) => (c.id === cardId ? { ...c, supreme: on, level: on ? 5 : c.level } : c)));
    if (card && on) setCelebration({ card: { ...card, level: 5, supreme: true }, from: card.level ?? 1, to: 5, spent: 0, usedCopies: 0, supreme: true });
  };

  // Modo Admin: nivel cambiado al instante; al subir, la misma celebración
  const adminLeveled = (cardId: number, from: number, to: number): void => {
    const card = cards.find((c) => c.id === cardId);
    onCardsChange?.(cards.map((c) => (c.id === cardId ? { ...c, level: to, supreme: to < 5 ? false : c.supreme } : c)));
    if (card && to > from) setCelebration({ card: { ...card, level: to }, from, to, spent: 0, usedCopies: 0 });
  };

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
    if (sort === 'level') sorted.sort((a, b) => (b.level ?? 1) - (a.level ?? 1) || RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity] || a.name.localeCompare(b.name, 'es'));
    return sorted;
  }, [cards, rarity, anime, sort]);
  const zoomIndex = zoomId === null ? null : (() => {
    const i = visible.findIndex((c) => c.id === zoomId);
    return i < 0 ? null : i;
  })();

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
          <ShowcaseGallery
            cards={(editing ? draft : showcase).flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []))}
            size="sm"
            className="mt-1"
            actions={{
              coins,
              onRecycled: onCardsChange ? recycledOne : undefined,
              onLeveled: onCardsChange ? leveled : undefined,
              onAdminLevel: adminMode && onCardsChange ? adminLeveled : undefined,
              onEvolved: onCardsChange ? evolved : undefined,
              onAdminSupreme: adminMode && onCardsChange ? adminSupreme : undefined,
            }}
          />
        )}
        {!editing && onTributeClaimed && (
          <ShowcaseTribute
            cards={showcase.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []))}
            claimed={tributeClaimed}
            onClaimed={(newCoins, gained) => {
              onTributeClaimed(newCoins);
              setMessage(gained > 0 ? `+${gained} monedas de tributo de tu vitrina.` : 'El tributo de hoy ya estaba recogido.');
            }}
          />
        )}
        {message && (
          <p role="status" className="mt-2 text-xs text-slate-300">
            {message}
          </p>
        )}
      </section>

      <CollectionProgress
        sets={sets}
        onPick={(animeId) => {
          const title = cards.find((c) => c.animeId === animeId && c.kind === 'character')?.animeTitle;
          if (title) setAnime(title);
        }}
      />

      {dupCount > 0 && !editing && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4">
          <p className="text-sm text-slate-300">
            Tienes <strong className="text-white">{dupCount === 1 ? '1 copia repetida' : `${dupCount} copias repetidas`}</strong>. Recíclalas por Monedas Kurama.
          </p>
          <button
            type="button"
            onClick={() => setRecycling(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/[0.08] px-4 text-xs font-bold text-white hover:bg-white/[0.14]"
          >
            <Recycle className="h-4 w-4 text-kurama" aria-hidden="true" />
            Reciclar repetidas
          </button>
        </div>
      )}
      {recycling && <RecycleAllDialog cards={cards} onClose={() => setRecycling(false)} onDone={recycledAll} />}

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
            <option value="level">Por nivel</option>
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
                onClick={editing ? () => toggle(c.id) : () => setZoomId(c.id)}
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
      <CardLightbox cards={visible} index={zoomIndex} onIndex={(i) => setZoomId(visible[i]?.id ?? null)} onClose={() => setZoomId(null)} onRecycled={onCardsChange ? recycledOne : undefined} onLeveled={onCardsChange ? leveled : undefined} coins={coins} onAdminLevel={adminMode && onCardsChange ? adminLeveled : undefined} onEvolved={onCardsChange ? evolved : undefined} onAdminSupreme={adminMode && onCardsChange ? adminSupreme : undefined} />
      {celebration && <LevelUpCelebration info={celebration} onClose={() => setCelebration(null)} />}
    </div>
  );
}
