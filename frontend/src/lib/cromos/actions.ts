'use server';

// Acciones de cromos para el navegador. La identidad sale siempre de la
// sesión verificada: el navegador nunca dice quién es ni qué carta le toca.
import { getVerifiedAniListId } from '@/lib/session-server';
import { getCollection, getCromosState, openPack, redeemPack, setShowcase } from './server';
import type { PackType } from './rarity';
import type { CromosState, OpenPackResult, OwnedCard } from './types';

const NOT_LOGGED = 'Entra con tu cuenta para ver tus cromos.';

export async function getCromosStateAction(): Promise<CromosState | null> {
  const me = await getVerifiedAniListId();
  return me ? getCromosState(me) : null;
}

export async function openPackAction(packId: string): Promise<OpenPackResult> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: NOT_LOGGED };
  try {
    return await openPack(me, String(packId ?? ''));
  } catch (e) {
    console.warn('[cromos] abrir:', e instanceof Error ? e.message : e);
    return { ok: false, error: 'No se pudo abrir el sobre. Tu sobre sigue guardado.' };
  }
}

export async function redeemPackAction(type: PackType): Promise<{ ok: boolean; error?: string; packId?: string }> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: NOT_LOGGED };
  return redeemPack(me, type);
}

export async function getCollectionAction(): Promise<OwnedCard[]> {
  const me = await getVerifiedAniListId();
  return me ? getCollection(me) : [];
}

export async function setShowcaseAction(cardIds: number[]): Promise<{ ok: boolean; error?: string }> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: NOT_LOGGED };
  return setShowcase(me, Array.isArray(cardIds) ? cardIds : []);
}
