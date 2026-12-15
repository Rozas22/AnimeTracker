import React from 'react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getVerifiedAniListId } from '@/lib/session-server';
import { countMetric } from '@/lib/metrics/server';
import { getWrapped, wrappedWindow } from '@/lib/wrapped/server';
import { WrappedExperience } from '@/components/wrapped/WrappedExperience';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Kurama Wrapped', robots: { index: false, follow: false } };

/** Histórico: el Wrapped congelado de un año pasado. */
export default async function WrappedYearPage({ params }: { params: { year: string } }): Promise<React.JSX.Element> {
  const me = await getVerifiedAniListId();
  if (!me) redirect('/entrar');
  const year = Number(params.year);
  if (!/^\d{4}$/.test(params.year)) notFound();
  if (year === wrappedWindow().year) redirect('/wrapped');
  const result = await getWrapped(me, year);
  if (!result.ok) notFound();
  await countMetric('wrapped_opened', 'past', me);
  return <WrappedExperience year={year} initial={result.data} showName={result.showName} />;
}
