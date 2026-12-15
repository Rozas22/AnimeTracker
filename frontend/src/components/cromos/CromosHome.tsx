'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { Coins, GalleryVerticalEnd, Gift, Info, Package, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getCollectionAction, getCromosStateAction, getSetProgressAction, redeemPackAction } from '@/lib/cromos/actions';
import { COINS_PER_CORRECT_ANSWER, COINS_PER_RETO, PACKS, RARITIES, RARITY_STYLES, type PackType } from '@/lib/cromos/rarity';
import type { CollectionSets, CromosState, OwnedCard } from '@/lib/cromos/types';
import { PackOpening } from './PackOpening';
import { PackFallback } from './PackViewer3D';
import { AlbumGrid } from './AlbumGrid';
import { BattleHub } from './BattleHub';
import type { BattleFriend, BattleHistoryItem } from '@/lib/cromos/battle-server';

const PACK_ORDER: readonly PackType[] = ['mythic', 'epic', 'season', 'standard'];

export interface CromosHomeProps {
  initialState: CromosState;
  initialCollection: OwnedCard[];
  initialShowcase: number[];
  initialTab: 'sobres' | 'album' | 'batallas';
  /** Pestaña Batallas */
  battles?: { friends: BattleFriend[]; history: BattleHistoryItem[]; me: number };
  initialSets?: CollectionSets;
  /** Modo Admin encendido (lo decide el servidor) */
  adminMode?: boolean;
}

export function CromosHome({ initialState, initialCollection, initialShowcase, initialTab, initialSets, adminMode = false, battles }: CromosHomeProps): React.JSX.Element {
  const [state, setState] = useState(initialState);
  const [collection, setCollection] = useState(initialCollection);
  const [sets, setSets] = useState(initialSets?.sets ?? []);
  const [tab, setTab] = useState(initialTab);
  const [opening, setOpening] = useState<{ id: string; type: PackType } | null>(null);
  const [notice, setNotice] = useState<string | null>(
    initialSets?.newlyCompleted.length
      ? `¡Colección completa: ${initialSets.newlyCompleted.join(', ')}! Tienes un sobre de temporada nuevo.`
      : initialState.newPacks > 0 ? `¡Tienes ${initialState.newPacks} ${initialState.newPacks === 1 ? 'sobre nuevo' : 'sobres nuevos'}!` : null
  );
  const [busy, setBusy] = useState<PackType | null>(null);

  const byType = useMemo(() => {
    const map = new Map<PackType, string[]>();
    for (const p of state.packs) map.set(p.type, [...(map.get(p.type) ?? []), p.id]);
    return map;
  }, [state.packs]);

  const refresh = useCallback(async () => {
    // Primero los sets: si se completa alguno, su sobre ya sale en el estado
    const done = await getSetProgressAction().catch(() => null);
    const [s, c] = await Promise.all([getCromosStateAction(), getCollectionAction()]);
    if (s) setState(s);
    setCollection(c);
    if (done) {
      setSets(done.sets);
      if (done.newlyCompleted.length) setNotice(`¡Colección completa: ${done.newlyCompleted.join(', ')}! Tienes un sobre de temporada nuevo.`);
    }
  }, []);

  const openFirst = (type: PackType): void => {
    const id = byType.get(type)?.[0];
    if (id) setOpening({ id, type });
  };

  const redeem = async (type: PackType): Promise<void> => {
    setBusy(type);
    setNotice(null);
    const res = await redeemPackAction(type).catch(() => ({ ok: false, error: 'No se pudo canjear.' }) as const);
    setBusy(null);
    if (!res.ok) {
      setNotice(res.error ?? 'No se pudo canjear.');
      return;
    }
    await refresh();
    if ('packId' in res && res.packId) setOpening({ id: res.packId, type });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-white sm:text-3xl">
            <GalleryVerticalEnd className="h-7 w-7 text-kurama" aria-hidden="true" />
            Cromos
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Abre sobres con personajes de lo que ves y completa tu álbum.</p>
        </div>
        <div className="flex gap-2">
          <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-card px-3 text-sm font-bold text-white tabular">
            <Coins className="h-4 w-4 text-amber-300" aria-hidden="true" />
            {state.coins}
            <span className="sr-only">monedas Kurama</span>
          </span>
          <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-card px-3 text-sm font-bold text-white tabular">
            <Sparkles className="h-4 w-4 text-kurama" aria-hidden="true" />
            {state.totalCards} cartas
          </span>
        </div>
      </header>

      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-2xl border border-kurama/30 bg-kurama/[0.08] px-4 py-3 text-sm text-white">
          <Gift className="h-4 w-4 shrink-0 text-kurama" aria-hidden="true" />
          {notice}
        </div>
      )}

      <div className="flex gap-1 rounded-2xl bg-card p-1" role="tablist" aria-label="Secciones de cromos">
        {(
          [
            ['sobres', `Sobres (${state.packs.length})`],
            ['album', `Álbum (${collection.length})`],
            ['batallas', 'Batallas'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn('h-11 flex-1 rounded-xl text-sm font-bold transition-colors', tab === id ? 'bg-kurama text-ink' : 'text-muted-foreground hover:text-white')}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'batallas' ? (
        <BattleHub friends={battles?.friends ?? []} history={battles?.history ?? []} me={battles?.me ?? 0} adminMode={adminMode} />
      ) : tab === 'sobres' ? (
        <div className="space-y-8">
          <section aria-labelledby="mis-sobres" className="space-y-3">
            <h2 id="mis-sobres" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Tus sobres
            </h2>
            {state.packs.length === 0 ? (
              <div className="flex items-center gap-3 rounded-2xl bg-card p-5 text-sm text-slate-300">
                <Package className="h-6 w-6 shrink-0 text-muted-foreground" aria-hidden="true" />
                No tienes sobres ahora mismo. Termina el quiz de hoy, completa un anime o canjea monedas para conseguir más.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {PACK_ORDER.filter((t) => byType.has(t)).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => openFirst(type)}
                    className="group flex flex-col items-center rounded-2xl bg-card p-3 text-center transition-colors hover:bg-white/[0.06]"
                  >
                    <div className="h-36 w-full">
                      <PackFallback type={type} />
                    </div>
                    <span className="mt-2 font-display text-sm font-bold text-white">{PACKS[type].label}</span>
                    <span className="text-xs text-muted-foreground">x{byType.get(type)!.length}</span>
                    <span className="mt-2 inline-flex h-10 items-center rounded-xl bg-kurama px-4 text-xs font-bold text-ink">Abrir</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="canjear" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="canjear" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Canjear monedas
              </h2>
              <span className="text-xs text-muted-foreground">Te quedan {state.redeemsLeftToday} canjes hoy</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {(['standard', 'season', 'epic'] as const).map((type) => {
                const price = PACKS[type].price ?? 0;
                const can = state.coins >= price && state.redeemsLeftToday > 0;
                return (
                  <div key={type} className="flex items-center gap-3 rounded-2xl bg-card p-3">
                    <div className="h-20 w-16 shrink-0">
                      <PackFallback type={type} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm font-bold text-white">{PACKS[type].label}</p>
                      <p className="text-xs text-muted-foreground">{PACKS[type].description}</p>
                      <button
                        type="button"
                        disabled={!can || busy !== null}
                        onClick={() => void redeem(type)}
                        className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/[0.08] px-3 text-xs font-bold text-white transition-colors hover:bg-white/[0.14] disabled:opacity-45"
                      >
                        <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                        {busy === type ? 'Canjeando…' : `${price} monedas`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="como" className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-card p-4">
              <h2 id="como" className="flex items-center gap-1.5 text-sm font-bold text-white">
                <Gift className="h-4 w-4 text-kurama" aria-hidden="true" />
                Cómo conseguir sobres
              </h2>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
                <li>Terminar el quiz del día: 1 sobre de temporada.</li>
                <li>Completar un anime: 1 sobre estándar (hasta 3 al día).</li>
                <li>Cada 25 episodios vistos: 1 sobre estándar.</li>
                <li>Subir de nivel: 1 sobre; cada 10 niveles alcanzados, uno épico.</li>
                <li>Cada acierto en el quiz: {COINS_PER_CORRECT_ANSWER} monedas Kurama.</li>
                <li>Terminar el reto diario: {COINS_PER_RETO} monedas Kurama.</li>
                <li>Ganar el mes en la Arena: sobre mítico y carta exclusiva.</li>
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">Los sobres no se compran con dinero: solo se ganan jugando.</p>
            </div>
            <details className="self-start rounded-2xl bg-card p-4">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-white">
                <Info className="h-4 w-4 text-kurama" aria-hidden="true" />
                Probabilidades de cada sobre
              </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="py-1 pr-2 font-semibold">Sobre</th>
                      {RARITIES.map((r) => (
                        <th key={r} className="py-1 pr-2 font-semibold" style={{ color: RARITY_STYLES[r].color }}>
                          {RARITY_STYLES[r].label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PACK_ORDER.map((t) => (
                      <tr key={t} className="border-t border-white/[0.06]">
                        <td className="py-1.5 pr-2 text-white">{PACKS[t].label}</td>
                        {RARITIES.map((r) => (
                          <td key={r} className="py-1.5 pr-2 tabular">
                            {PACKS[t].odds[r]}%
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-muted-foreground">
                  Probabilidad de cada carta. La última carta de cada sobre es como mínimo de la rareza indicada: estándar y temporada, rara; épico, épica;
                  mítico, mítica.
                </p>
              </div>
            </details>
          </section>
        </div>
      ) : (
        <AlbumGrid
          cards={collection}
          initialShowcase={initialShowcase}
          sets={sets}
          coins={state.coins}
          adminMode={adminMode}
          tributeClaimed={state.tributeClaimedToday}
          onTributeClaimed={(coins) => setState((st) => ({ ...st, tributeClaimedToday: true, coins: typeof coins === 'number' ? coins : st.coins }))}
          onCardsChange={(next, coins) => {
            setCollection(next);
            if (typeof coins === 'number') setState((st) => ({ ...st, coins }));
          }}
        />
      )}

      {opening && (
        <PackOpening
          packId={opening.id}
          type={opening.type}
          onClose={(opened) => {
            setOpening(null);
            if (opened) void refresh();
          }}
          onNext={
            (byType.get(opening.type)?.filter((id) => id !== opening.id).length ?? 0) > 0
              ? () => {
                  const nextId = byType.get(opening.type)!.find((id) => id !== opening.id)!;
                  setState((s) => ({ ...s, packs: s.packs.filter((p) => p.id !== opening.id) }));
                  setOpening({ id: nextId, type: opening.type });
                  void refresh();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
