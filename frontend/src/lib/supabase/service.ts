// Cliente con service role SIN dependencias de Next (vale en pages/api, crons y app/).
// Solo servidor: nunca importar desde componentes de cliente.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseServerKey, getSupabaseUrl } from './env';

let client: SupabaseClient | null = null;

export function serviceClient(): SupabaseClient {
  client ??= createClient(getSupabaseUrl(), getSupabaseServerKey(), { auth: { autoRefreshToken: false, persistSession: false } });
  return client;
}
