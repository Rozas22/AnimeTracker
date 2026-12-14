// Premios de cromos del cierre de mes. Sin imports de Next: lo llaman las
// rutas de pages/api (cron-reset-monthly y close-month), igual que el podio
// del reto. Cada premio se da una sola vez (grant_reward / grant_card).
import { createClient } from '@supabase/supabase-js';
import { getSupabaseServerKey, getSupabaseUrl } from '@/lib/supabase/env';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/* Vale el cliente de supabase-js de aquí o el de administrador de Next */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/**
 * Premio del campeón de un mes: sobre mítico y la carta exclusiva de ese mes.
 * Idempotente (claves campeon:AAAA-MM y carta-campeon:AAAA-MM): se puede
 * llamar otra vez para entregar meses ganados antes de que existieran los cromos.
 * Devuelve cuántas cosas nuevas ha dado (0, 1 o 2).
 */
export async function grantChampionPrize(db: Db, user: number, month: number, year: number): Promise<number> {
  if (!(month >= 1 && month <= 12) || !(year > 2000)) return 0;
  const tag = `${year}-${String(month).padStart(2, '0')}`;
  let given = 0;
  const { data: pack } = await db.rpc('grant_reward', { p_user: user, p_key: `campeon:${tag}`, p_source: 'campeon', p_pack_type: 'mythic', p_packs: 1, p_coins: 0, p_daily_cap: 0 });
  if (pack === 'granted') given += 1;
  const slug = `campeon-${tag}`;
  await db
    .from('card_definitions')
    .upsert(
      { kind: 'exclusive', slug, name: `Campeón de la Arena · ${MONTHS[month - 1]} ${year}`, image_url: '/cards/campeon.webp', rarity: 'mythic' },
      { onConflict: 'slug', ignoreDuplicates: true }
    );
  const { data: card } = await db.from('card_definitions').select('id').eq('slug', slug).maybeSingle();
  if (card) {
    const { data: res } = await db.rpc('grant_card', { p_user: user, p_card: (card as { id: number }).id, p_key: `carta-campeon:${tag}` });
    if (res === 'granted') given += 1;
  }
  return given;
}

/**
 * 1.º del mes: sobre mítico y la carta exclusiva de ese mes.
 * 2.º y 3.º: un sobre épico. Nunca lanza error (no debe parar el cierre).
 */
export async function rewardMonthlyPodium(month: number, year: number): Promise<void> {
  try {
    const db = createClient(getSupabaseUrl(), getSupabaseServerKey());
    const { data: top } = await db
      .from('users')
      .select('anilist_id')
      .gt('monthly_quiz_points', 0)
      .order('monthly_quiz_points', { ascending: false })
      .limit(3);
    const podium = ((top ?? []) as Array<{ anilist_id: number }>).map((u) => u.anilist_id);
    if (!podium.length) return;
    const tag = `${year}-${String(month).padStart(2, '0')}`;
    const [first, ...rest] = podium;
    await grantChampionPrize(db, first!, month, year);

    for (const [i, user] of rest.entries()) {
      await db.rpc('grant_reward', { p_user: user, p_key: `podio:${tag}`, p_source: `podio-${i + 2}`, p_pack_type: 'epic', p_packs: 1, p_coins: 0, p_daily_cap: 0 });
    }
  } catch (e) {
    console.error('[cromos] podio del mes:', e instanceof Error ? e.message : e);
  }
}
