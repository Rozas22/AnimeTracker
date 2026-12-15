import { cookies } from 'next/headers';
import { isVerifiedAdmin } from '@/lib/session-server';

/**
 * Modo Admin: un interruptor en Ajustes que solo ve la cuenta de admin.
 * La cookie solo guarda la preferencia de enseñar las herramientas; NO da
 * permisos: cada acción vuelve a comprobar isVerifiedAdmin() en el servidor.
 */
export const ADMIN_MODE_COOKIE = 'kurama-admin-mode';

/** true solo si quien pide es el admin verificado Y tiene el modo encendido. */
export async function isAdminModeOn(): Promise<boolean> {
  if (cookies().get(ADMIN_MODE_COOKIE)?.value !== '1') return false;
  return isVerifiedAdmin();
}
