// Solo servidor: qué años de Wrapped tiene guardados un usuario (para el histórico).
import { serviceClient } from '@/lib/supabase/service';

export async function wrappedYears(me: number): Promise<number[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (serviceClient() as any).from('wrapped_snapshots').select('year').eq('anilist_id', me).not('finalized_at', 'is', null).order('year', { ascending: false });
  return ((data ?? []) as Array<{ year: number }>).map((r) => r.year);
}
