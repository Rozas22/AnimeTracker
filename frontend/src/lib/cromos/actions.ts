'use server';

// Acciones de cromos para el navegador. La identidad sale siempre de la
// sesión verificada: el navegador nunca dice quién es ni qué carta le toca.
import { getVerifiedAniListId } from '@/lib/session-server';
import { claimShowcaseTribute, evolveCardSupreme, getCollection, getCromosState, levelUpCard, openPack, recycleAllDuplicates, recycleDuplicates, redeemPack, setShowcase } from './server';
import type { PackType } from './rarity';
import { getSetProgress } from './sets';
import type { CollectionSets, CromosState, LevelUpResult, TributeResult, OpenPackResult, OwnedCard, RecycleResult, EvolveResult } from './types';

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

/**
 * Recicla copias repetidas por Monedas Kurama. Con cardId, solo esa carta
 * (count copias); sin cardId, todas las repetidas. requestId lo genera el
 * navegador una vez por confirmación: repetir la petición no paga dos veces.
 */
export async function recycleDuplicatesAction(input: { requestId: string; cardId?: number; count?: number }): Promise<RecycleResult> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: NOT_LOGGED };
  try {
    return input?.cardId !== undefined
      ? await recycleDuplicates(me, Number(input.cardId), Number(input.count), String(input.requestId ?? ''))
      : await recycleAllDuplicates(me, String(input?.requestId ?? ''));
  } catch (e) {
    console.warn('[cromos] reciclar:', e instanceof Error ? e.message : e);
    return { ok: false, error: 'No se pudo reciclar. Tus cartas siguen igual.' };
  }
}

/** Progreso de los sets por anime; reclama el premio de los que estén completos. */
export async function getSetProgressAction(): Promise<CollectionSets> {
  const me = await getVerifiedAniListId();
  if (!me) return { sets: [], newlyCompleted: [] };
  try {
    return await getSetProgress(me);
  } catch (e) {
    console.warn('[cromos] sets:', e instanceof Error ? e.message : e);
    return { sets: [], newlyCompleted: [] };
  }
}

/**
 * Sube un nivel una carta tuya. requestId lo genera el navegador una vez por
 * confirmación: repetir la petición no cobra dos veces. useCoins: pagar con
 * monedas las copias que falten (solo desde el Nv. 3).
 */
export async function levelUpCardAction(input: { requestId: string; cardId: number; useCoins?: boolean }): Promise<LevelUpResult> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: NOT_LOGGED };
  try {
    return await levelUpCard(me, Number(input?.cardId), String(input?.requestId ?? ''), Boolean(input?.useCoins));
  } catch (e) {
    console.warn('[cromos] subir de nivel:', e instanceof Error ? e.message : e);
    return { ok: false, error: 'No se pudo subir de nivel. Tu carta sigue igual.' };
  }
}

/**
 * Evoluciona a Supremo una carta tuya en Nv. 5 (gasta copias repetidas).
 * requestId: uno por confirmación, para no cobrar dos veces.
 */
export async function evolveCardAction(input: { requestId: string; cardId: number }): Promise<EvolveResult> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: NOT_LOGGED };
  try {
    return await evolveCardSupreme(me, Number(input?.cardId), String(input?.requestId ?? ''));
  } catch (e) {
    console.warn('[cromos] evolucionar:', e instanceof Error ? e.message : e);
    return { ok: false, error: 'No se pudo evolucionar. Tu carta sigue igual.' };
  }
}

/** Recoge el tributo de hoy de tu vitrina (una vez al día; lo calcula la base de datos). */
export async function claimTributeAction(): Promise<TributeResult> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: NOT_LOGGED };
  try {
    return await claimShowcaseTribute(me);
  } catch (e) {
    console.warn('[cromos] tributo:', e instanceof Error ? e.message : e);
    return { ok: false, error: 'No se pudo recoger el tributo. Inténtalo de nuevo.' };
  }
}
