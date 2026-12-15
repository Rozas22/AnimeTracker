import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Lock } from 'lucide-react';
import { FriendProfileView } from '@/components/profile/FriendProfileView';
import { getProfileAccess } from '@/lib/social/access';
import { buildFriendProfile } from '@/lib/social/profile';
import { getCollection } from '@/lib/cromos/server';
import { getVerifiedAniListId } from '@/lib/session-server';
import { isAdminModeOn } from '@/lib/admin/mode';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Perfil', robots: { index: false, follow: false }, referrer: 'no-referrer' };

const REASONS: Record<string, string> = {
  not_found: 'Este perfil no existe.',
  private: 'Este perfil es privado.',
  friends_only: 'Este perfil solo lo ven sus amigos: las personas con las que comparte una liga privada.',
};

export default async function UserProfilePage({ params }: { params: { id: string } }): Promise<React.JSX.Element> {
  const me = await getVerifiedAniListId();
  if (!me) redirect('/entrar');
  const target = Number(params.id);
  const access = await getProfileAccess(me, target);
  if (!access.ok) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <Lock className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <p className="mt-3 text-sm text-slate-200">{REASONS[access.reason]}</p>
        <Link href="/grupo" className="mt-5 inline-flex h-10 items-center rounded-xl bg-white/[0.08] px-4 text-sm font-bold text-white">
          Volver a El Grupo
        </Link>
      </div>
    );
  }
  const [profile, myCards, adminMode] = await Promise.all([buildFriendProfile(access.user), getCollection(me), isAdminModeOn()]);
  const canBattle = profile.showcase.length > 0 && (!access.self || adminMode);
  return <FriendProfileView profile={profile} myCards={myCards} self={access.self} friend={access.friend} canBattle={canBattle} />;
}
