'use client';

import React, { useState, useEffect, useTransition } from 'react';
import {
  Search,
  Sparkles,
  Filter,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { AnimeCard, AnimeGridSkeleton } from './AnimeCard';
import { AnimeDetailModal } from './AnimeDetailModal';
import { searchAnimeCatalogAction } from '@/lib/anilist/actions';
import { saveProgress } from '@/lib/anilist/client-save';
import type {
  Media,
  MediaFormat,
  MediaStatus,
  MediaListStatus,
} from '@/types/anilist';

export interface SearchCatalogViewProps {
  initialMedia: Media[];
  initialHasNextPage: boolean;
  anilistUserId: number;
  /** Tu estado en la lista de cada anime, para marcar los carteles */
  myStatuses: Record<number, MediaListStatus>;
}

/** Géneros de AniList (sin los de adultos) con su nombre en español. */
const GENRES: ReadonlyArray<[string, string]> = [
  ['Action', 'Acción'],
  ['Adventure', 'Aventura'],
  ['Comedy', 'Comedia'],
  ['Drama', 'Drama'],
  ['Fantasy', 'Fantasía'],
  ['Horror', 'Terror'],
  ['Mahou Shoujo', 'Mahou Shoujo'],
  ['Mecha', 'Mecha'],
  ['Music', 'Música'],
  ['Mystery', 'Misterio'],
  ['Psychological', 'Psicológico'],
  ['Romance', 'Romance'],
  ['Sci-Fi', 'Ciencia ficción'],
  ['Slice of Life', 'Recuentos de la vida'],
  ['Sports', 'Deportes'],
  ['Supernatural', 'Sobrenatural'],
  ['Thriller', 'Suspense'],
];

/** Temáticas: en AniList son etiquetas, no géneros (Isekai, por ejemplo). */
const THEMES: ReadonlyArray<[string, string]> = [
  ['Isekai', 'Isekai'],
  ['Reincarnation', 'Reencarnación'],
  ['Shounen', 'Shounen'],
  ['Seinen', 'Seinen'],
  ['Shoujo', 'Shoujo'],
  ['Josei', 'Josei'],
  ['Super Power', 'Superpoderes'],
  ['Magic', 'Magia'],
  ['Martial Arts', 'Artes marciales'],
  ['School', 'Escolar'],
  ['Dungeon', 'Mazmorras'],
  ['Video Games', 'Videojuegos'],
  ['Cultivation', 'Cultivo'],
  ['Gods', 'Dioses'],
  ['Demons', 'Demonios'],
  ['Vampire', 'Vampiros'],
  ['Military', 'Militar'],
  ['Samurai', 'Samuráis'],
  ['Ninja', 'Ninjas'],
  ['Detective', 'Detectives'],
  ['Survival', 'Supervivencia'],
  ['Post-Apocalyptic', 'Postapocalíptico'],
  ['Zombie', 'Zombis'],
  ['Revenge', 'Venganza'],
  ['Time Manipulation', 'Viajes en el tiempo'],
  ['Time Loop', 'Bucle temporal'],
  ['Iyashikei', 'Iyashikei (relajante)'],
  ['Idol', 'Idols'],
  ['Food', 'Cocina'],
];

/** Temáticas a un toque bajo el buscador. */
const QUICK_THEMES = ['Isekai', 'Reincarnation', 'Shounen', 'Super Power', 'Magic', 'Dungeon'];

/** "g:Action" → género, "t:Isekai" → etiqueta */
const splitCategory = (value: string): { genre?: string; tag?: string } =>
  value.startsWith('g:') ? { genre: value.slice(2) } : value.startsWith('t:') ? { tag: value.slice(2) } : {};

export function SearchCatalogView({
  initialMedia,
  initialHasNextPage,
  anilistUserId,
  myStatuses,
}: SearchCatalogViewProps): React.JSX.Element {
  const [query, setQuery] = useState<string>('');
  const [format, setFormat] = useState<MediaFormat | 'ALL'>('ALL');
  const [status, setStatus] = useState<MediaStatus | 'ALL'>('ALL');
  const [category, setCategory] = useState<string>('ALL');
  const [statuses, setStatuses] = useState<Record<number, MediaListStatus>>(myStatuses);

  const [results, setResults] = useState<Media[]>(initialMedia);
  const [page, setPage] = useState<number>(1);
  const [hasNextPage, setHasNextPage] = useState<boolean>(initialHasNextPage);
  const [rateLimitWarning, setRateLimitWarning] = useState<string | null>(null);
  const [selectedMedia, setSelectedMedia] = useState<Media | null>(null);

  const [isSearching, startSearchTransition] = useTransition();
  const [isLoadingMore, startLoadMoreTransition] = useTransition();

  // Búsqueda con debounce de 380ms a través del Server Proxy con caché
  useEffect(() => {
    const timer = setTimeout(() => {
      startSearchTransition(async () => {
        const res = await searchAnimeCatalogAction({
          query: query.trim() || undefined,
          page: 1,
          perPage: 18,
          format,
          status,
          ...splitCategory(category),
        });

        if (res.rateLimited && res.error) {
          setRateLimitWarning(res.error);
          return;
        }

        setRateLimitWarning(null);
        if (res.data) {
          setResults(res.data.media);
          setHasNextPage(res.data.pageInfo.hasNextPage);
          setPage(1);
        }
      });
    }, 380);

    return () => clearTimeout(timer);
  }, [query, format, status, category]);

  const handleLoadMore = (): void => {
    const nextPage = page + 1;
    startLoadMoreTransition(async () => {
      const res = await searchAnimeCatalogAction({
        query: query.trim() || undefined,
        page: nextPage,
        perPage: 18,
        format,
        status,
        ...splitCategory(category),
      });

      if (res.data) {
        setResults((prev) => [...prev, ...res.data!.media]);
        setHasNextPage(res.data.pageInfo.hasNextPage);
        setPage(nextPage);
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Cabecera y Barra de Búsqueda */}
      <div className="bento-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 border border-sky-400/35 text-sky-400">
              <Search className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                Explorar Catálogo de AniList
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                  <Sparkles className="h-3 w-3" />
                  Caché Edge 1h
                </span>
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Búsqueda instantánea protegida por Server Actions para evitar bloqueos 429.
              </p>
            </div>
          </div>
        </div>

        {/* Input Principal + Filtros */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Escribe el nombre de un anime (ej. Solo Leveling, Jujutsu Kaisen, One Piece)..."
              className="w-full rounded-xl bg-background/90 border border-white/15 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-kurama"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 rounded-xl bg-background/90 border border-white/15 px-3 py-2">
            <Filter className="h-3.5 w-3.5 text-kurama shrink-0" />
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as MediaFormat | 'ALL')}
              className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none"
            >
              <option value="ALL" className="bg-slate-900">Formato: Todos</option>
              <option value="TV" className="bg-slate-900">TV</option>
              <option value="MOVIE" className="bg-slate-900">Película</option>
              <option value="OVA" className="bg-slate-900">OVA</option>
              <option value="ONA" className="bg-slate-900">ONA</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 rounded-xl bg-background/90 border border-white/15 px-3 py-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as MediaStatus | 'ALL')}
              className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none"
            >
              <option value="ALL" className="bg-slate-900">Estado: Todos</option>
              <option value="RELEASING" className="bg-slate-900">En Emisión</option>
              <option value="FINISHED" className="bg-slate-900">Finalizado</option>
              <option value="NOT_YET_RELEASED" className="bg-slate-900">Próximamente</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5 rounded-xl bg-background/90 border border-white/15 px-3 py-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Género o temática"
              className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none"
            >
              <option value="ALL" className="bg-slate-900">Género: Todos</option>
              <optgroup label="Géneros" className="bg-slate-900">
                {GENRES.map(([value, label]) => (
                  <option key={value} value={`g:${value}`} className="bg-slate-900">
                    {label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Temáticas" className="bg-slate-900">
                {THEMES.map(([value, label]) => (
                  <option key={value} value={`t:${value}`} className="bg-slate-900">
                    {label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {/* Temáticas rápidas */}
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Temáticas rápidas">
          {QUICK_THEMES.map((value) => {
            const active = category === `t:${value}`;
            const label = THEMES.find(([v]) => v === value)?.[1] ?? value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(active ? 'ALL' : `t:${value}`)}
                className={
                  active
                    ? 'h-9 shrink-0 rounded-full bg-kurama px-3.5 text-xs font-bold text-ink'
                    : 'h-9 shrink-0 rounded-full bg-white/[0.07] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12]'
                }
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Aviso si AniList reporta Rate Limit temporal */}
      {rateLimitWarning && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
          <span>{rateLimitWarning} Mostrando últimos resultados en caché.</span>
        </div>
      )}

      {/* Resultados o Skeletons */}
      {isSearching ? (
        <AnimeGridSkeleton count={12} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 pt-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {results.map((media) => (
              <AnimeCard
                key={media.id}
                media={media}
                listStatus={statuses[media.id] ?? null}
                onSelect={(m) => setSelectedMedia(m)}
              />
            ))}
          </div>

          {hasNextPage && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={handleLoadMore}
                className="inline-flex items-center gap-2 rounded-2xl bg-card hover:bg-white/[0.08] border border-kurama/40 px-6 py-3 text-xs font-bold text-kurama shadow-lg transition-all"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Cargando más animes...
                  </>
                ) : (
                  'Cargar más resultados'
                )}
              </button>
            </div>
          )}
        </>
      )}

      {/* Modal para ver sinopsis, dónde verlo y añadir a Mi Lista */}
      <AnimeDetailModal
        media={selectedMedia}
        onClose={() => setSelectedMedia(null)}
        onSaveProgress={async (payload: {
          mediaId: number;
          status: MediaListStatus;
          progress: number;
          score: number;
        }) => {
          setStatuses((prev) => ({ ...prev, [payload.mediaId]: payload.status }));
          await saveProgress({
            anilistUserId,
            mediaId: payload.mediaId,
            status: payload.status,
            progress: payload.progress,
            scoreRaw: Math.round(payload.score * 10),
            totalEpisodesDelta: payload.progress,
          });
        }}
      />
    </div>
  );
}
