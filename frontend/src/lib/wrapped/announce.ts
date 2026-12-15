// Solo servidor: avisa en la campana (y por push a quien lo tenga activado)
// de que el Wrapped del año está listo. Solo en diciembre y una vez por año:
// la clave wrapped:<año> hace que el aviso nunca se repita.
import { serviceClient } from '@/lib/supabase/service';
import { notifyUser } from '@/lib/notifications/server';
import { wrappedWindow } from './server';

export async function announceWrapped(now = new Date()): Promise<number> {
  const win = wrappedWindow(now);
  if (!win.open) return 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (serviceClient() as any).from('users').select('anilist_id').limit(5000);
  let sent = 0;
  for (const u of (data ?? []) as Array<{ anilist_id: number }>) {
    try {
      sent += await notifyUser(Number(u.anilist_id), [
        {
          kind: 'wrapped',
          title: `¡Tu Kurama Wrapped ${win.year} ya está aquí!`,
          body: 'Tu año de anime, la Arena y tus cromos, en historias. Disponible todo diciembre.',
          url: '/wrapped',
          key: `wrapped:${win.year}`,
        },
      ]);
    } catch {
      /* un usuario que falle no frena al resto */
    }
  }
  return sent;
}
