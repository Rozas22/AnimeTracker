'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Clock, Flame, Layers, Medal, Star, Swords, Tv } from 'lucide-react';
import { AnimeFrame } from '@/components/frames/AnimeFrame';
import { ShowcaseGallery } from '@/components/cromos/ShowcaseGallery';
import { BattleSetup } from '@/components/cromos/BattleSetup';
import { FRAME_STYLES, type FrameType } from '@/lib/league';
import type { FriendProfile, ProfileAnime } from '@/lib/social/profile';
import type { OwnedCard } from '@/lib/cromos/types';

const TIER_COLOR: Record<string, string> = { bronze: '#c08457', silver: '#c9cfdb', gold: '#e3b341', diamond: '#7cc8f0' };
const nf = new Intl.NumberFormat('es-ES');

function AnimeRow({ title, items, kind }: { title: string; items: ProfileAnime[]; kind: 'watching' | 'top' }): React.JSX.Element | null {
  if (!items.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h2>
      <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0">
        {items.map((a) => (
          <li key={a.id} className="w-[104px] shrink-0 sm:w-auto">
            <div className="group block">
              <span className="relative block aspect-[2/3] overflow-hidden rounded-xl bg-[#1b1f29]">
                {a.cover && <Image src={a.cover} alt="" fill sizes="(max-width: 640px) 104px, 160px" className="object-cover transition-transform duration-300 group-hover:scale-105" />}
                <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-bold text-white tabular">
                  {kind === 'top' ? (
                    <span className="inline-flex items-center gap-0.5">
                      <Star className="h-3 w-3 fill-[#ffd86b] text-[#ffd86b]" aria-hidden="true" />
                      {a.score?.toLocaleString('es-ES')}
                    </span>
                  ) : (
                    `${a.progress}${a.episodes ? `/${a.episodes}` : ''} ep.`
                  )}
                </span>
              </span>
              <span className="mt-1 line-clamp-2 text-xs font-medium text-slate-200">{a.title}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FriendProfileView({
  profile,
  myCards,
  self,
  friend,
  canBattle,
}: {
  profile: FriendProfile;
  myCards: OwnedCard[];
  self: boolean;
  friend: boolean;
  canBattle: boolean;
}): React.JSX.Element {
  const [battle, setBattle] = useState(false);
  const frame = profile.frame as FrameType;
  const stats = profile.anime?.stats;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <Link href="/grupo" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        El Grupo
      </Link>

      <header className="flex items-center gap-4 rounded-2xl bg-card p-5" style={{ boxShadow: 'var(--shadow-tile)' }}>
        <AnimeFrame frame={frame} size={72} label={FRAME_STYLES[frame].label} showcase={{ title: profile.name, subtitle: `Nv. ${profile.level} · ${profile.title}` }}>
          <span className="grid h-full w-full place-items-center bg-[#252a36] text-xl font-semibold text-white">{profile.name.slice(0, 2).toUpperCase()}</span>
        </AnimeFrame>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-bold text-white">{profile.name}</h1>
          <p className="truncate text-sm text-muted-foreground">
            Nv. {profile.level} · {profile.title}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Medal className="h-3.5 w-3.5" style={{ color: TIER_COLOR[profile.leagueId] }} aria-hidden="true" />
              Liga {profile.leagueName}
            </span>
            {friend && !self && <span className="rounded-md bg-kurama/15 px-1.5 py-0.5 font-semibold text-kurama">Amigo · liga privada</span>}
            {self && <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-semibold text-white">Tu perfil</span>}
          </p>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['PL total', nf.format(profile.totalPL), null],
          ['PL este mes', nf.format(profile.monthPL), null],
          ['Racha', `${profile.streak} d`, <Flame key="f" className="h-4 w-4 text-[#ff8a3d]" aria-hidden="true" />],
          ['Cartas', nf.format(profile.cardCount), <Layers key="l" className="h-4 w-4 text-muted-foreground" aria-hidden="true" />],
        ].map(([label, value, icon]) => (
          <div key={label as string} className="rounded-xl bg-card p-3" style={{ boxShadow: 'var(--shadow-tile)' }}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-display text-lg font-semibold text-white tabular">
              {icon}
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <section className="space-y-2 rounded-2xl bg-card p-4" style={{ boxShadow: 'var(--shadow-tile)' }}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Vitrina</h2>
          {canBattle && (
            <button type="button" onClick={() => setBattle(true)} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-kurama px-4 text-sm font-bold text-ink">
              <Swords className="h-4 w-4" aria-hidden="true" />
              {self ? 'Probar batalla (Admin)' : 'Retar'}
            </button>
          )}
        </div>
        {profile.showcase.length ? (
          <ShowcaseGallery cards={profile.showcase} size="sm" />
        ) : (
          <p className="py-4 text-sm text-muted-foreground">Aún no tiene cartas en su vitrina, así que no se le puede retar.</p>
        )}
        {canBattle && myCards.length < 3 && <p className="text-xs text-amber-300">Necesitas al menos 3 cartas para retar. Abre sobres en Cromos.</p>}
      </section>

      {profile.anime ? (
        <>
          {stats && (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Animes', nf.format(stats.count), <Tv key="t" className="h-4 w-4 text-muted-foreground" aria-hidden="true" />],
                ['Episodios', nf.format(stats.episodes), null],
                ['Horas', nf.format(stats.hours), <Clock key="c" className="h-4 w-4 text-muted-foreground" aria-hidden="true" />],
                ['Nota media', stats.meanScore ? stats.meanScore.toLocaleString('es-ES') : '—', <Star key="s" className="h-4 w-4 text-[#ffd86b]" aria-hidden="true" />],
              ].map(([label, value, icon]) => (
                <div key={label as string} className="rounded-xl bg-card p-3" style={{ boxShadow: 'var(--shadow-tile)' }}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 flex items-center gap-1 font-display text-lg font-semibold text-white tabular">
                    {icon}
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <AnimeRow title="Viendo ahora" items={profile.anime.watching} kind="watching" />
          <AnimeRow title="Sus mejor puntuados" items={profile.anime.top} kind="top" />
          {!profile.anime.watching.length && !profile.anime.top.length && <p className="text-sm text-muted-foreground">Todavía no tiene animes públicos en su lista.</p>}
        </>
      ) : (
        <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">Su lista de AniList no es pública, así que no se ven sus animes.</p>
      )}

      {battle && <BattleSetup opponentId={profile.id} rivalName={self ? 'tu vitrina' : profile.name} rivalCards={profile.showcase} myCards={myCards} onClose={() => setBattle(false)} />}
    </div>
  );
}
