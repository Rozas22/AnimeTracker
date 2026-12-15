import React from 'react';
import { Loader2 } from 'lucide-react';

export default function WrappedLoading(): React.JSX.Element {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center" role="status">
      <Loader2 className="h-8 w-8 animate-spin text-kurama" aria-hidden="true" />
      <p className="font-display text-lg font-bold text-white">Preparando tu Wrapped…</p>
      <p className="text-sm text-muted-foreground">Estamos repasando tu año en AniList y en Kurama.</p>
    </div>
  );
}
