'use server';

import { getVerifiedAniListId } from '@/lib/session-server';
import { isAdminModeOn } from '@/lib/admin/mode';
import { playBattle, type BattleResult } from './battle-server';

/** Reta la vitrina de otra persona con 3 cartas tuyas. requestId: uno por combate. */
export async function playBattleAction(input: { opponentId: number; cardIds: number[]; requestId: string }): Promise<BattleResult> {
  const me = await getVerifiedAniListId();
  if (!me) return { ok: false, error: 'Inicia sesión para jugar.' };
  try {
    const admin = Number(input?.opponentId) === me ? await isAdminModeOn() : false;
    return await playBattle(me, Number(input?.opponentId), Array.isArray(input?.cardIds) ? input.cardIds.slice(0, 3).map(Number) : [], String(input?.requestId ?? ''), admin);
  } catch (e) {
    console.warn('[cromos] batalla:', e instanceof Error ? e.message : e);
    return { ok: false, error: 'No se pudo jugar esa batalla.' };
  }
}
