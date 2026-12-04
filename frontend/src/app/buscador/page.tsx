import React, { Suspense } from 'react';
import { getServerAuthenticatedUser } from '@/lib/auth';
import { getUserAnimeCollectionAction, searchAnimeCatalogAction } from '@/lib/anilist/actions';
import { getVerifiedAniListId } from '@/lib/session-server';
import type { MediaListStatus } from '@/types/anilist';

/** Tu estado de cada anime (la colección ya está en caché, no gasta peticiones extra). */
async function loadMyStatuses(): Promise<Record<number, MediaListStatus>> {
  const userId = await getVerifiedAniListId();
  if (!userId) return {};
  const collection = await getUserAnimeCollectionAction({ userId });
  const out: Record<number, MediaListStatus> = {};
  for (const row of collection.data ?? []) out[row.mediaId] = row.status;
  return out;
}
import { SearchCatalogView } from '@/components/anime/SearchCatalogView';
import { AnimeGridSkeleton } from '@/components/anime/AnimeCard';

async function BuscadorServerLoader(): Promise<React.JSX.Element> {
  const [authUser, catalogResult, myStatuses] = await Promise.all([
    getServerAuthenticatedUser(),
    searchAnimeCatalogAction({
      page: 1,
      perPage: 18,
      sort: ['TRENDING_DESC', 'POPULARITY_DESC'],
    }),
    loadMyStatuses().catch((): Record<number, MediaListStatus> => ({})),
  ]);

  return (
    <SearchCatalogView
      initialMedia={catalogResult.data?.media ?? []}
      initialHasNextPage={catalogResult.data?.pageInfo.hasNextPage ?? true}
      anilistUserId={authUser?.anilistId ?? 7952169}
      myStatuses={myStatuses}
    />
  );
}

export default function BuscadorPage(): React.JSX.Element {
  return (
    <Suspense fallback={<AnimeGridSkeleton count={18} />}>
      <BuscadorServerLoader />
    </Suspense>
  );
}
