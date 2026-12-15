import { NextResponse, type NextRequest } from 'next/server';
import { runAiringNotifications } from '@/lib/notifications/airing';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Cron diario (vercel.json): avisos de episodios de hoy + push al móvil */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, ...(await runAiringNotifications()) });
  } catch (e) {
    console.error('[cron notificaciones]', (e as Error).message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
