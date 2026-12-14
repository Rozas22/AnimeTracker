// Proxy del navegador al Hub. Solo acepta visitas: los eventos de negocio
// (altas, progreso, quiz) se envían desde el servidor y no se pueden falsear desde aquí.
import { NextResponse, type NextRequest } from 'next/server';
import { trackServerEvent } from '@/lib/telemetry';

export const dynamic = 'force-dynamic';

const MAX_BODY = 2048;
const clip = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v ? v.slice(0, max) : undefined);

/** Quita ids y códigos de las rutas para no mandar nada que identifique a alguien. */
function cleanPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null;
  return raw
    .split(/[?#]/)[0]!
    .replace(/^\/(unirse)\/[^/]+/, '/$1/[codigo]')
    .replace(/^\/(ligas)\/[^/]+/, '/$1/[id]')
    .slice(0, 200);
}

/** Del referrer solo se guarda el dominio externo (p. ej. "google.com"). */
function cleanReferrer(raw: unknown, host: string | null): string | undefined {
  if (typeof raw !== 'string' || !raw) return undefined;
  try {
    const ref = new URL(raw).hostname.replace(/^www\./, '');
    return ref && ref !== host?.replace(/^www\./, '') ? ref.slice(0, 100) : undefined;
  } catch {
    return undefined;
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const host = req.headers.get('host');
  const origin = req.headers.get('origin');
  // Solo desde la propia web
  if (origin && host && new URL(origin).host !== host) return new NextResponse(null, { status: 403 });

  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return new NextResponse(null, { status: 413 });
    const body = JSON.parse(text) as { event_type?: unknown; metadata?: Record<string, unknown> };
    if (body.event_type !== 'pageview') return new NextResponse(null, { status: 400 });
    const meta = body.metadata ?? {};
    const path = cleanPath(meta.path);
    if (!path) return new NextResponse(null, { status: 400 });

    void trackServerEvent('pageview', {
      metadata: {
        path,
        referrer: cleanReferrer(meta.referrer, host),
        session_hash: clip(meta.session_hash, 64),
      },
    });
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  return new NextResponse(null, { status: 204 });
}
