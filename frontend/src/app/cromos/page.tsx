import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CromosHome } from '@/components/cromos/CromosHome';
import { getCollection, getCromosState, getShowcases } from '@/lib/cromos/server';
import { getSetProgress } from '@/lib/cromos/sets';
import { getVerifiedAniListId } from '@/lib/session-server';
import { isAdminModeOn } from '@/lib/admin/mode';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Cromos', robots: { index: false, follow: false } };

export default async function CromosPage({ searchParams }: { searchParams?: { tab?: string } }): Promise<React.JSX.Element> {
  const me = await getVerifiedAniListId();
  if (!me) redirect('/entrar');
  // Primero los sets: si alguno se completa, su sobre ya sale en el estado
  const sets = await getSetProgress(me).catch(() => ({ sets: [], newlyCompleted: [] as string[] }));
  const state = await getCromosState(me);
  const [collection, showcases, adminMode] = await Promise.all([getCollection(me), getShowcases([me]), isAdminModeOn()]);
  return (
    <CromosHome
      initialState={state}
      initialCollection={collection}
      initialShowcase={(showcases.get(me) ?? []).map((c) => c.id)}
      initialSets={sets}
      initialTab={searchParams?.tab === 'album' ? 'album' : 'sobres'}
      adminMode={adminMode}
    />
  );
}
