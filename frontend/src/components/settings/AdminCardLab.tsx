'use client';

import React, { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Coins, Loader2, Plus, Search, ShieldCheck } from 'lucide-react';
import { addCoinsAdminAction, grantCardAdminAction, searchCardsAdminAction, setAdminModeAction, type AdminCardHit } from '@/lib/cromos/admin-actions';
import { HoloCard } from '@/components/cromos/HoloCard';

/**
 * Modo Admin (solo se renderiza para la cuenta de admin verificada): un
 * interruptor y, encendido, un buscador para añadirse cualquier carta. Los
 * niveles se cambian desde la vista ampliada del álbum (/cromos).
 */
export function AdminCardLab({ initialOn }: { initialOn: boolean }): React.JSX.Element {
  const [on, setOn] = useState(initialOn);
  const [toggling, startToggle] = useTransition();
  const [query, setQuery] = useState('');
  const [cards, setCards] = useState<AdminCardHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const seq = useRef(0);
  const [coinInput, setCoinInput] = useState('');
  const [coinBusy, setCoinBusy] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);

  const addCoins = async (amount: number): Promise<void> => {
    if (coinBusy || !(amount > 0)) return;
    setCoinBusy(true);
    const res = await addCoinsAdminAction(amount).catch(() => ({ ok: false, error: 'No se pudieron añadir.' }) as Awaited<ReturnType<typeof addCoinsAdminAction>>);
    setCoinBusy(false);
    if (!res.ok) return setMessage(res.error ?? 'No se pudieron añadir.');
    setBalance(res.coins ?? null);
    setCoinInput('');
    setMessage(`+${amount.toLocaleString('es-ES')} monedas. Saldo: ${(res.coins ?? 0).toLocaleString('es-ES')}.`);
  };

  const search = async (q: string): Promise<void> => {
    const n = ++seq.current;
    setSearching(true);
    const res = await searchCardsAdminAction(q).catch(() => ({ ok: false, error: 'No se pudo buscar.' }) as Awaited<ReturnType<typeof searchCardsAdminAction>>);
    if (n !== seq.current) return;
    setSearching(false);
    if (!res.ok) return setMessage(res.error ?? 'No se pudo buscar.');
    setCards(res.cards ?? []);
  };

  // Búsqueda con una pequeña espera mientras se escribe
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => void search(query), 300);
    return () => clearTimeout(t);
  }, [query, on]);

  const toggle = (): void => {
    const next = !on;
    startToggle(async () => {
      const res = await setAdminModeAction(next);
      if (res.ok) {
        setOn(next);
        setMessage(next ? 'Modo Admin activado.' : 'Modo Admin desactivado.');
        if (!next) setCards(null);
      } else setMessage(res.error ?? 'No se pudo cambiar.');
    });
  };

  const grant = async (card: AdminCardHit): Promise<void> => {
    setBusyId(card.id);
    const res = await grantCardAdminAction(card.id).catch(() => ({ ok: false, error: 'No se pudo añadir.' }) as Awaited<ReturnType<typeof grantCardAdminAction>>);
    setBusyId(null);
    if (!res.ok) return setMessage(res.error ?? 'No se pudo añadir.');
    setCards((list) => list?.map((c) => (c.id === card.id ? { ...c, ownedLevel: res.level ?? 1, copies: res.copies ?? 1 } : c)) ?? null);
    setMessage(`${card.name} añadida (${res.copies === 1 ? '1 copia' : `${res.copies} copias`}).`);
  };

  return (
    <section aria-labelledby="modo-admin" className="bento-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="modo-admin" className="flex items-center gap-2 font-display text-lg font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-kurama" aria-hidden="true" />
            Modo Admin
          </h2>
          <p className="text-xs text-muted-foreground">Solo para tu cuenta. Añade cartas y cambia su nivel al instante para probarlas.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Modo Admin"
          onClick={toggle}
          disabled={toggling}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-kurama' : 'bg-white/15'}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-6' : 'left-1'}`} />
        </button>
      </div>

      {message && (
        <p role="status" className="mt-3 text-xs text-slate-300">
          {message}
        </p>
      )}

      {on && (
        <div className="mt-4 space-y-3">
          <p className="text-xs text-slate-300">
            Para subir o bajar niveles, abre una carta en{' '}
            <Link href="/cromos?tab=album" className="font-semibold text-kurama underline-offset-2 hover:underline">
              tu álbum
            </Link>{' '}
            y usa los controles «Admin: Nv. − / +».
          </p>
          <div className="space-y-2 rounded-xl bg-white/[0.04] p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Coins className="h-4 w-4 text-amber-300" aria-hidden="true" />
              Añadirme monedas
              {balance !== null && <span className="font-normal text-slate-400">· saldo {balance.toLocaleString('es-ES')}</span>}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {[100, 1000, 10000].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => void addCoins(n)}
                  disabled={coinBusy}
                  className="h-9 rounded-lg bg-amber-300/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-300/25 disabled:opacity-60"
                >
                  +{n.toLocaleString('es-ES')}
                </button>
              ))}
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void addCoins(Math.trunc(Number(coinInput)));
                }}
              >
                <label className="sr-only" htmlFor="admin-coins">
                  Cantidad de monedas
                </label>
                <input
                  id="admin-coins"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  value={coinInput}
                  onChange={(e) => setCoinInput(e.target.value)}
                  placeholder="Otra cantidad"
                  className="h-9 w-32 rounded-lg bg-white/[0.06] px-3 text-xs text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-kurama"
                />
                <button type="submit" disabled={coinBusy || !coinInput} className="inline-flex h-9 items-center gap-1 rounded-lg bg-kurama px-3 text-xs font-bold text-ink disabled:opacity-50">
                  {coinBusy ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Plus className="h-3 w-3" aria-hidden="true" />}
                  Añadir
                </button>
              </form>
            </div>
          </div>
          <label className="relative block">
            <span className="sr-only">Buscar carta por nombre o anime</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar carta por nombre o anime"
              className="h-11 w-full rounded-xl bg-white/[0.06] pl-9 pr-3 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-kurama"
            />
          </label>
          {searching && !cards ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Buscando…
            </p>
          ) : cards && cards.length === 0 ? (
            <p className="text-xs text-muted-foreground">No hay cartas con ese nombre.</p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-3">
              {(cards ?? []).map((c) => (
                <li key={c.id} className="flex flex-col items-center gap-1.5">
                  <HoloCard card={{ ...c, level: c.ownedLevel ?? 1 }} size="sm" flat />
                  <button
                    type="button"
                    onClick={() => void grant(c)}
                    disabled={busyId === c.id}
                    className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-white/[0.08] text-[11px] font-bold text-white hover:bg-white/[0.14] disabled:opacity-60"
                  >
                    {busyId === c.id ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Plus className="h-3 w-3" aria-hidden="true" />}
                    {c.ownedLevel ? `+1 copia (x${c.copies})` : 'Añadir'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
