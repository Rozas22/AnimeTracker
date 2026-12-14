import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CromosHome } from '@/components/cromos/CromosHome';
import { getCollection, getCromosState, getShowcases } from '@/lib/cromos/server';
import { getVerifiedAniListId } from '@/lib/session-server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Cromos', robots: { index: false, follow: false } };

export default async function CromosPage({ searchParams }: { searchParams?: { tab?: string } }): Promise<React.JSX.Element> {
  const me = await getVerifiedAniListId();
  if (!me) redirect('/entrar');
  const state = await getCromosState(me);
  const [collection, showcases] = await Promise.all([getCollection(me), getShowcases([me])]);
  return (
    <CromosHome
      initialState={state}
      initialCollection={collection}
      initialShowcase={(showcases.get(me) ?? []).map((c) => c.id)}
      initialTab={searchParams?.tab === 'album' ? 'album' : 'sobres'}
    />
  );
}
