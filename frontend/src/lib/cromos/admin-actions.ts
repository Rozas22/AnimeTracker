'use server';

// Herramientas del Modo Admin para probar cartas y niveles. Solo funcionan
// para la cuenta de admin VERIFICADA (token de AniList comprobado en el
// servidor) y con el Modo Admin encendido; a cualquier otra cuenta le
// responden "no autorizado" aunque llame a la acción a mano.
import { cookies } from 'next/headers';
import { ADMIN_MODE_COOKIE, isAdminModeOn } from '@/lib/admin/mode';
import { getVerifiedAniListId, isVerifiedAdmin } from '@/lib/session-server';
import { createAdminClient } from '@/lib/supabase/server';
import { MAX_CARD_LEVEL } from './rarity';
import { DEF_COLUMNS, toView, type DefinitionRow } from './server';
import { hasRealImage } from './pool';
import type { CardView } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = (): any => createAdminClient();
const DENIED = 'No autorizado.';

export interface AdminCardHit extends CardView {
  /** Nivel de tu copia, o null si no la tienes */
  ownedLevel: number | null;
  copies: number;
}

export async function setAdminModeAction(on: boolean): Promise<{ ok: boolean; error?: string }> {
  if (!(await isVerifiedAdmin())) return { ok: false, error: DENIED };
  if (on) {
    cookies().set(ADMIN_MODE_COOKIE, '1', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
  } else {
    cookies().delete(ADMIN_MODE_COOKIE);
  }
  return { ok: true };
}

/** Busca cartas de personaje por nombre o anime (máx. 24). */
export async function searchCardsAdminAction(query: string): Promise<{ ok: boolean; error?: string; cards?: AdminCardHit[] }> {
  if (!(await isAdminModeOn())) return { ok: false, error: DENIED };
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: DENIED };
  // Solo letras, números, espacios y signos simples: nada que rompa el filtro or()
  const q = String(query ?? '')
    .replace(/[^\p{L}\p{N} .'-]/gu, ' ')
    .trim()
    .slice(0, 60);
  let req = db().from('card_definitions').select(DEF_COLUMNS).eq('kind', 'character').order('id', { ascending: false }).limit(24);
  if (q) req = req.or(`name.ilike.%${q}%,anime_title.ilike.%${q}%`);
  const { data, error } = await req;
  if (error) return { ok: false, error: 'No se pudo buscar.' };
  const rows = ((data ?? []) as DefinitionRow[]).filter((d) => hasRealImage(d.image_url));
  const owned = new Map<number, { level: number; copies: number }>();
  if (rows.length) {
    const { data: mine } = await db().from('user_cards').select('card_id, level, copies').eq('anilist_id', me).in('card_id', rows.map((r) => r.id));
    for (const m of (mine ?? []) as Array<{ card_id: number; level: number; copies: number }>) owned.set(m.card_id, { level: m.level, copies: m.copies });
  }
  return {
    ok: true,
    cards: rows.map((r) => ({ ...toView(r), ownedLevel: owned.get(r.id)?.level ?? null, copies: owned.get(r.id)?.copies ?? 0 })),
  };
}

/** Añade una copia de la carta a tu colección (si ya la tienes, +1 copia). */
export async function grantCardAdminAction(cardId: number): Promise<{ ok: boolean; error?: string; copies?: number; level?: number }> {
  if (!(await isAdminModeOn())) return { ok: false, error: DENIED };
  const me = await getVerifiedAniListId();
  const id = Number(cardId);
  if (!me || !Number.isSafeInteger(id) || id <= 0) return { ok: false, error: DENIED };
  const { data: def } = await db().from('card_definitions').select('id, kind').eq('id', id).maybeSingle();
  if (!def || def.kind !== 'character') return { ok: false, error: 'Esa carta no existe.' };
  const { data: cur } = await db().from('user_cards').select('copies, level').eq('anilist_id', me).eq('card_id', id).maybeSingle();
  const now = new Date().toISOString();
  const { error } = cur
    ? await db().from('user_cards').update({ copies: cur.copies + 1, last_obtained_at: now }).eq('anilist_id', me).eq('card_id', id)
    : await db().from('user_cards').insert({ anilist_id: me, card_id: id, copies: 1, level: 1 });
  if (error) return { ok: false, error: 'No se pudo añadir.' };
  return { ok: true, copies: (cur?.copies ?? 0) + 1, level: cur?.level ?? 1 };
}

/** Pone tu copia de la carta en el nivel indicado (1-5), sin coste. */
export async function setCardLevelAdminAction(cardId: number, level: number): Promise<{ ok: boolean; error?: string; level?: number }> {
  if (!(await isAdminModeOn())) return { ok: false, error: DENIED };
  const me = await getVerifiedAniListId();
  const id = Number(cardId);
  const to = Math.trunc(Number(level));
  if (!me || !Number.isSafeInteger(id) || id <= 0 || !(to >= 1 && to <= MAX_CARD_LEVEL)) return { ok: false, error: DENIED };
  const { data, error } = await db()
    .from('user_cards')
    .update({ level: to, leveled_at: new Date().toISOString() })
    .eq('anilist_id', me)
    .eq('card_id', id)
    .select('level');
  if (error || !data?.length) return { ok: false, error: 'No tienes esa carta.' };
  return { ok: true, level: to };
}
