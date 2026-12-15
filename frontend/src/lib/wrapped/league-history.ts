// Solo servidor: guarda la clasificación final de cada mes de la liga, para el Wrapped.
// Solo lee los puntos: no cambia nada del cálculo de la liga.
import { serviceClient } from '@/lib/supabase/service';

const CHUNK = 500;

/**
 * Copia los puntos del mes de cada participante (los que tienen más de 0)
 * con su puesto. Llamar ANTES de poner monthly_quiz_points a cero.
 * Si el mes ya estaba guardado no cambia nada. Un fallo aquí nunca bloquea el cierre.
 */
export async function recordLeagueMonth(month: number, year: number): Promise<number> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = serviceClient() as any;
    const players: Array<{ anilist_id: number; monthly_quiz_points: number }> = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from('users').select('anilist_id, monthly_quiz_points').gt('monthly_quiz_points', 0).order('monthly_quiz_points', { ascending: false }).order('anilist_id').range(from, from + 999);
      if (error) throw new Error(error.message);
      players.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }

    // Empates: mismo puesto (1, 2, 2, 4…)
    const rows: Array<{ year: number; month: number; anilist_id: number; points: number; rank: number }> = [];
    players.forEach((p, i) => {
      const prev = rows[i - 1];
      rows.push({ year, month, anilist_id: p.anilist_id, points: p.monthly_quiz_points, rank: prev && prev.points === p.monthly_quiz_points ? prev.rank : i + 1 });
    });

    let saved = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      const { error } = await db.from('league_month_history').upsert(chunk, { onConflict: 'year,month,anilist_id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
      saved += chunk.length;
    }
    return saved;
  } catch (e) {
    console.error('[liga] histórico del mes:', e instanceof Error ? e.message : e);
    return 0;
  }
}
