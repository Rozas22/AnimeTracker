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

async function send(eventType: TelemetryEvent, options: TelemetryOptions): Promise<void> {
  const url = process.env.HUB_URL;
  const key = process.env.HUB_API_KEY;
  if (!url || !key) return;
  try {
    if (await isExcluded(options.actor)) return;
    await fetch(`${url.replace(/\/+$/, '')}/api/ingest`, {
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
    });
  } catch {
    /* El Hub nunca debe afectar a la app */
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
