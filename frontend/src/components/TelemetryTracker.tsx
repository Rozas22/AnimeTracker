'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const SESSION_KEY = 'kurama_session_hash';

/** Id anónimo y aleatorio que solo vive mientras la pestaña está abierta. Sin cookies. */
function sessionHash(): string | undefined {
  try {
    let hash = sessionStorage.getItem(SESSION_KEY);
    if (!hash) {
      hash = crypto.randomUUID().replace(/-/g, '');
      sessionStorage.setItem(SESSION_KEY, hash);
    }
    return hash;
  } catch {
    return undefined;
  }
}

/** Cuenta una visita en cada cambio de página. No pinta nada. */
export function TelemetryTracker(): null {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    const referrer = last.current === null ? document.referrer : undefined;
    last.current = pathname;

    const body = JSON.stringify({
      event_type: 'pageview',
      metadata: { path: pathname, referrer, session_hash: sessionHash() },
    });
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon?.('/api/telemetry', blob)) return;
    } catch {
      /* se intenta con fetch */
    }
    fetch('/api/telemetry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  }, [pathname]);

  return null;
}
