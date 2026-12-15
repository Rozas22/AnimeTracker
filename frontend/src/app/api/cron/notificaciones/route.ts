import { NextResponse, type NextRequest } from 'next/server';
import { runAiringNotifications } from '@/lib/notifications/airing';
import { announceWrapped } from '@/lib/wrapped/announce';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Cron diario (vercel.json): avisos de episodios de hoy + push al móvil, y en diciembre el del Wrapped */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const airing = await runAiringNotifications();
    // En diciembre, aviso (una sola vez por año) de que el Wrapped está listo
    const wrapped = await announceWrapped().catch(() => 0);
    return NextResponse.json({ ok: true, ...airing, wrapped });
  } catch (e) {
    console.error('[cron notificaciones]', (e as Error).message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
