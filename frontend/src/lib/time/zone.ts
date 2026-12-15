'use client';

import { useEffect, useState } from 'react';

/**
 * Zona horaria con la que se pintan las horas en el servidor y en el primer
 * render del navegador. El servidor (Vercel) va en UTC y el navegador en la
 * hora local: si cada uno formatea con la suya, el HTML no coincide y React
 * lanza errores de hidratación (#425 / #422). Ambos empiezan en Madrid y,
 * tras montar, se pasa a la zona real del navegador.
 */
export const SSR_TIME_ZONE = 'Europe/Madrid';

/** Zona horaria segura para render: Madrid hasta montar, después la del navegador. */
export function useClientTimeZone(): string {
  const [tz, setTz] = useState(SSR_TIME_ZONE);
  useEffect(() => {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (local && local !== SSR_TIME_ZONE) setTz(local);
  }, []);
  return tz;
}

const cache = new Map<string, Intl.DateTimeFormat>();

/** Intl.DateTimeFormat en español para una zona, reutilizado entre renders. */
export function dateFormat(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  let fmt = cache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('es-ES', { ...options, timeZone });
    cache.set(key, fmt);
  }
  return fmt;
}
