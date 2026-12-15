'use server';

import { cookies } from 'next/headers';
import { getVerifiedAniListId } from '@/lib/session-server';
import { countMetric } from '@/lib/metrics/server';
import { getWrapped, setWrappedShowName, wrappedWindow, type WrappedResult } from './server';

/**
 * Tu Kurama Wrapped. Sin año: el del año en curso (solo en diciembre).
 * Con tu token de AniList también cuenta la actividad de entradas privadas.
 */
export async function getWrappedAction(year?: number): Promise<WrappedResult> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, reason: 'missing' };
  const token = cookies().get('kurama_anilist_token')?.value ?? null;
  return getWrapped(me, Number(year ?? wrappedWindow().year), { token });
}

export async function setWrappedShowNameAction(year: number, show: boolean): Promise<{ ok: boolean }> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false };
  return { ok: await setWrappedShowName(me, Number(year), Boolean(show)) };
}

/** Cuenta (sin guardar quién) que alguien llegó al resumen final. Tu cuenta no cuenta. */
export async function trackWrappedFinishedAction(): Promise<void> {
  const me = await getVerifiedAniListId();
  if (me) await countMetric('wrapped_finished', 'all', me);
}
