import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { getVerifiedAniListId } from '@/lib/session-server';
import { countMetric } from '@/lib/metrics/server';
import { serviceClient } from '@/lib/supabase/service';
import { renderWrappedCard } from '@/lib/wrapped/card';
import { FIRST_WRAPPED_YEAR, getWrapped, wrappedWindow } from '@/lib/wrapped/server';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'private, no-store' };

/**
 * GET /api/wrapped/tarjeta?year=2026 → la imagen de tu propio Wrapped.
 * Solo con sesión: no hay enlace público ni se puede pedir la de otra persona.
 */
export async function GET(req: NextRequest): Promise<Response> {
  const me = await getVerifiedAniListId();
  if (!me) return new Response('Inicia sesión', { status: 401, headers: noStore });

  const raw = req.nextUrl.searchParams.get('year');
  const year = raw ? Number(raw) : wrappedWindow().year;
  if (!Number.isInteger(year) || year < FIRST_WRAPPED_YEAR || year > wrappedWindow().year) {
    return new Response('Año no válido', { status: 400, headers: noStore });
  }

  const token = cookies().get('kurama_anilist_token')?.value ?? null;
  const result = await getWrapped(me, year, { token });
  if (!result.ok) return new Response('Sin Wrapped', { status: 404, headers: noStore });

  let name: string | null = null;
  if (result.showName) {
    const { data } = await serviceClient().from('users').select('username').eq('anilist_id', me).maybeSingle();
    name = (data as { username?: string } | null)?.username ?? null;
  }
  const card = await renderWrappedCard(result.data, name, noStore);
  await countMetric('wrapped_shared', 'all', me);
  return card;
}
