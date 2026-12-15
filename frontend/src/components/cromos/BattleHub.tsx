'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, Coins, Shield, Swords, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BATTLE_DAILY_LIMIT, BATTLE_REWARDED_WINS, BATTLE_WIN_COINS } from '@/lib/cromos/battle';
import type { BattleFriend, BattleHistoryItem } from '@/lib/cromos/battle-server';

const when = (iso: string): string => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/** Pestaña Batallas: a quién puedes retar y cómo te ha ido. */
export function BattleHub({ friends, history, me, adminMode }: { friends: BattleFriend[]; history: BattleHistoryItem[]; me: number; adminMode: boolean }): React.JSX.Element {
  return (
    <div className="space-y-6">
      <section className="space-y-2 rounded-2xl bg-card p-4">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <Swords className="h-4 w-4 text-kurama" aria-hidden="true" />
          Batallas de cromos
        </h2>
        <p className="text-sm text-slate-300">
          Reta la vitrina de un amigo con 3 de tus cartas. Gana quien se lleve más rondas. Victoria: +{BATTLE_WIN_COINS} monedas (hasta {BATTLE_REWARDED_WINS} al día, una por rival). Hasta {BATTLE_DAILY_LIMIT} batallas al día; nunca se pierden cartas ni monedas.
        </p>
        {adminMode && (
          <Link href={`/u/${me}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 text-xs font-bold text-white hover:bg-white/[0.12]">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            Admin: probar contra tu vitrina
          </Link>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          Tus amigos
        </h3>
        {friends.length ? (
          <ul className="divide-y divide-white/[0.06] rounded-2xl bg-card">
            {friends.map((f) => (
              <li key={f.id}>
                <Link href={`/u/${f.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.03]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#252a36] text-xs font-semibold text-white">{f.name.slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-white">{f.name}</span>
                  <span className="text-xs font-semibold text-kurama">Ver y retar</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">
            Tus amigos son las personas con las que compartes una{' '}
            <Link href="/ligas" className="font-semibold text-kurama underline-offset-2 hover:underline">
              liga privada
            </Link>
            . También puedes retar a cualquier perfil público desde{' '}
            <Link href="/grupo" className="font-semibold text-kurama underline-offset-2 hover:underline">
              El Grupo
            </Link>
            .
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Últimas batallas</h3>
        {history.length ? (
          <ul className="space-y-1.5">
            {history.map((b) => {
              const res = b.myScore > b.theirScore ? 'win' : b.myScore < b.theirScore ? 'lose' : 'draw';
              return (
                <li key={b.id} className="flex items-center gap-3 rounded-xl bg-card px-4 py-2.5 text-sm">
                  <span className={cn('w-16 shrink-0 font-bold', res === 'win' ? 'text-kurama' : res === 'lose' ? 'text-[#ff8da1]' : 'text-white')}>
                    {res === 'win' ? 'Victoria' : res === 'lose' ? 'Derrota' : 'Empate'}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-slate-200">
                    {b.attacker ? 'Retaste a ' : 'Te retó '}
                    <Link href={`/u/${b.rivalId}`} className="font-semibold text-white hover:underline">
                      {b.rivalName}
                    </Link>
                  </span>
                  <span className="font-display font-bold text-white tabular">
                    {b.myScore}–{b.theirScore}
                  </span>
                  {b.coins > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#ffd86b]">
                      <Coins className="h-3 w-3" aria-hidden="true" />+{b.coins}
                    </span>
                  )}
                  <span className="hidden text-xs text-muted-foreground sm:inline">{when(b.createdAt)}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">Aún no has jugado ninguna batalla.</p>
        )}
      </section>
    </div>
  );
}
