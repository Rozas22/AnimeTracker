// Solo servidor: envía eventos al Hub central de telemetría.
// Nunca manda quién es el usuario (ni id ni nombre): solo el tipo de evento y datos anónimos.
import { waitUntil } from '@vercel/functions';
import { isExcluded } from '@/lib/metrics/server';

export type TelemetryEvent = 'pageview' | 'signup' | 'content_updated' | 'purchase';

export interface TelemetryOptions {
  revenue?: number;
  variable_cost?: number;
  metadata?: Record<string, unknown>;
  /** Quién hizo la acción, solo para no contar la cuenta del administrador. No se envía. */
  actor?: number;
}

/** Quita espacios, comillas sobrantes y barras finales (errores típicos al pegar en Vercel). */
const cleanEnv = (v: string | undefined): string => (v ?? '').trim().replace(/^["']+|["']+$/g, '').trim();

/**
 * Solo el origen del Hub (https://dominio): si HUB_URL se pegó con una ruta del
 * panel (p. ej. /projects/kuramatracker), el evento acabaría en la página de login.
 */
function hubOrigin(raw: string): string {
  try {
    return new URL(raw).origin;
  } catch {
    return '';
  }
}

async function send(eventType: TelemetryEvent, options: TelemetryOptions): Promise<void> {
  const url = hubOrigin(cleanEnv(process.env.HUB_URL));
  const key = cleanEnv(process.env.HUB_API_KEY).replace(/\/+$/, '');
  if (!url || !key) {
    console.error(`[telemetría] Falta ${!url ? 'HUB_URL (o no es una URL válida)' : 'HUB_API_KEY'}: no se envía "${eventType}" al Hub.`);
    return;
  }
  try {
    // La cuenta y el navegador del administrador no cuentan (a propósito)
    if (await isExcluded(options.actor)) {
      console.info(`[telemetría] "${eventType}" no enviado: visita del administrador.`);
      return;
    }
    const res = await fetch(`${url}/api/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key },
      body: JSON.stringify({
        event_type: eventType,
        revenue: options.revenue,
        variable_cost: options.variable_cost,
        metadata: options.metadata ?? {},
        occurred_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
      // Una redirección (p. ej. a /login) no es un envío correcto: se registra como error
      redirect: 'manual',
    });
    if (res.status >= 300 && res.status < 400) {
      console.error(`[telemetría] El Hub redirigió "${eventType}" a ${res.headers.get('location') ?? '?'} (${res.status}): revisa HUB_URL.`);
    } else if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 200);
      console.error(`[telemetría] El Hub respondió ${res.status} a "${eventType}": ${detail}`);
    }
  } catch (e) {
    // El Hub nunca debe afectar a la app, pero el fallo queda en los logs
    console.error(`[telemetría] No se pudo enviar "${eventType}" al Hub:`, (e as Error).message);
  }
}

/**
 * Envía el evento sin hacer esperar al usuario: la respuesta sale ya y
 * Vercel mantiene viva la función hasta que termina el envío (máx. 3 s).
 */
export function trackServerEvent(eventType: TelemetryEvent, options: TelemetryOptions = {}): Promise<void> {
  const job = send(eventType, options);
  try {
    waitUntil(job);
  } catch {
    /* fuera de Vercel la promesa sigue sola */
  }
  return job;
}
