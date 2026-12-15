// Cliente con service role SIN dependencias de Next (vale en pages/api, crons y app/).
// Solo servidor: nunca importar desde componentes de cliente.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseServerKey, getSupabaseUrl } from './env';

let client: SupabaseClient | null = null;

export function serviceClient(): SupabaseClient {
  client ??= createClient(getSupabaseUrl(), getSupabaseServerKey(), {
    auth: { autoRefreshToken: false, persistSession: false },
    // Next guarda en su caché de datos los fetch de las rutas; una consulta a
    // la base de datos nunca debe salir de esa caché (devolvería datos viejos).
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
  return client;
}
