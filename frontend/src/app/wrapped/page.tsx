import React from 'react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getVerifiedAniListId } from '@/lib/session-server';
import { countMetric } from '@/lib/metrics/server';
import { getWrapped, wrappedWindow } from '@/lib/wrapped/server';
import { wrappedYears } from '@/lib/wrapped/history';
import { WrappedExperience } from '@/components/wrapped/WrappedExperience';
import { WrappedClosed } from '@/components/wrapped/WrappedClosed';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Kurama Wrapped', robots: { index: false, follow: false } };

/** Tu Kurama Wrapped del año en curso (todo diciembre). */
export default async function WrappedPage(): Promise<React.JSX.Element> {
  const me = await getVerifiedAniListId();
  if (!me) redirect('/entrar');
  const win = wrappedWindow();
  if (!win.open) return <WrappedClosed year={win.year} pastYears={await wrappedYears(me)} />;
  const token = cookies().get('kurama_anilist_token')?.value ?? null;
  const result = await getWrapped(me, win.year, { token });
  if (!result.ok) return <WrappedClosed year={win.year} pastYears={await wrappedYears(me)} failed />;
  await countMetric('wrapped_opened', 'current', me);
  return <WrappedExperience year={win.year} initial={result.data} showName={result.showName} />;
}
