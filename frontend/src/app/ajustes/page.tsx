import React from 'react';
import Link from 'next/link';
import { getServerAuthenticatedUser } from '@/lib/auth';
import { SettingsClientView } from '@/components/settings/SettingsClientView';
import { AdminPrizePanel } from '@/components/settings/AdminPrizePanel';
import { AdminCardLab } from '@/components/settings/AdminCardLab';
import { isAdminModeOn } from '@/lib/admin/mode';
import { isVerifiedAdmin } from '@/lib/session-server';
import { createClient } from '@/lib/supabase/server';

const DEFAULT_AVATAR_URL =
  'https://s4.anilist.co/file/anilistcdn/user/avatar/large/b7952169-aN2k8haFFNOq.png';

export default async function AjustesPage(): Promise<React.JSX.Element> {
  const [authUser, isAdmin, adminMode] = await Promise.all([getServerAuthenticatedUser(), isVerifiedAdmin(), isAdminModeOn()]);

  // Premio del mes en curso para el panel de administración
  let currentPrize = null;
  if (isAdmin) {
    const now = new Date();
    const { data } = await createClient()
      .from('monthly_prizes')
      .select('*')
      .eq('month', now.getMonth() + 1)
      .eq('year', now.getFullYear())
      .maybeSingle();
    currentPrize = data ?? null;
  }

  const username =
    authUser.anilistViewer?.name ??
    authUser.profile?.username ??
    'Rozas22';

  const avatarUrl =
    authUser.anilistViewer?.avatar?.large ||
    authUser.anilistViewer?.avatar?.medium ||
    DEFAULT_AVATAR_URL;

  const siteUrl =
    authUser.anilistViewer?.siteUrl ??
    `https://anilist.co/user/${username}`;

  return (
    <div className="space-y-8">
    <SettingsClientView
      anilistId={authUser.anilistId}
      username={username}
      avatarUrl={avatarUrl}
      siteUrl={siteUrl}
      initialProfile={authUser.profile}
      initialUnifiedLevel={authUser.unifiedLevel}
    />
    {isAdmin && (
      <Link href="/admin/metricas" className="bento-card flex items-center justify-between p-6 font-display font-bold text-white transition-colors hover:text-kurama">
        Métricas del reto
        <span aria-hidden="true">→</span>
      </Link>
    )}
    {isAdmin && <AdminPrizePanel initialPrize={currentPrize} />}
    {isAdmin && <AdminCardLab initialOn={adminMode} />}
    </div>
  );
}
