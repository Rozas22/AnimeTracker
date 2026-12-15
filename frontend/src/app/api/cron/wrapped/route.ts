import { NextResponse, type NextRequest } from 'next/server';
import { finalizeYear } from '@/lib/wrapped/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Cron diario del 1 al 14 de enero (vercel.json): congela el Kurama Wrapped
 * del año que acaba de terminar. Repetirlo no hace nada nuevo con lo ya congelado.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  const now = new Date();
  // Por defecto, el año anterior; ?year= solo para pruebas y nunca el año en curso
  const asked = Number(req.nextUrl.searchParams.get('year'));
  const year = Number.isSafeInteger(asked) && asked >= 2026 && asked < now.getUTCFullYear() ? asked : now.getUTCFullYear() - 1;
  try {
    return NextResponse.json({ ok: true, year, ...(await finalizeYear(year, Date.now() + 50_000)) });
  } catch (e) {
    console.error('[cron wrapped]', (e as Error).message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
