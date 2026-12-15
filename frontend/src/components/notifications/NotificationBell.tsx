'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Bell, BellRing, Settings, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getInboxAction, getUnreadCountAction, markAllReadAction } from '@/lib/notifications/actions';
import type { AppNotification } from '@/lib/notifications/types';

const READ_EVENT = 'kurama:notificaciones-leidas';

const ago = (iso: string): string => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
};

/**
 * Campana con el buzón de avisos. En escritorio se abre como un panel junto al
 * botón; en el móvil, como una hoja que sube desde abajo.
 */
export function NotificationBell({ className, iconClassName }: { className?: string; iconClassName?: string }): React.JSX.Element {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const refreshCount = useCallback(() => {
    getUnreadCountAction().then(setUnread).catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshCount();
    const onFocus = (): void => refreshCount();
    // La campana del escritorio y la del móvil se avisan entre sí al leer
    const onRead = (): void => setUnread(0);
    window.addEventListener('focus', onFocus);
    window.addEventListener(READ_EVENT, onRead);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(READ_EVENT, onRead);
    };
  }, [refreshCount, pathname]);

  const openPanel = async (): Promise<void> => {
    setOpen(true);
    const inbox = await getInboxAction().catch(() => ({ items: [], unread: 0 }));
    setItems(inbox.items);
    if (inbox.unread > 0) {
      await markAllReadAction().catch(() => undefined);
      window.dispatchEvent(new Event(READ_EVENT));
    }
  };

  const close = useCallback(() => {
    setOpen(false);
    btnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  // Al cambiar de página se cierra
  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => (open ? close() : void openPanel())}
        aria-label={unread > 0 ? `Notificaciones: ${unread} sin leer` : 'Notificaciones'}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn('relative transition-colors', className)}
      >
        <Bell className={cn('h-4 w-4', iconClassName)} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-kurama px-1 text-[10px] font-bold leading-none text-ink tabular">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {typeof document !== 'undefined' &&
        createPortal(
          // Sin animación de salida: al cerrar desaparece al instante y no bloquea toques
          <>
            {open && (
              <motion.div
                key="inbox"
                className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 md:items-start md:justify-start md:bg-black/30"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.15 }}
                onClick={(e) => e.target === e.currentTarget && close()}
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Notificaciones"
                  className="flex max-h-[80vh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/[0.08] bg-[#11141b] pb-[env(safe-area-inset-bottom)] shadow-2xl md:mb-0 md:ml-[17rem] md:mt-auto md:mb-20 md:max-h-[70vh] md:w-[380px] md:rounded-2xl md:pb-0"
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                >
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                    <h2 className="font-display text-base font-bold text-white">Notificaciones</h2>
                    <div className="flex items-center gap-1">
                      <Link href="/ajustes#avisos" onClick={() => setOpen(false)} aria-label="Ajustes de avisos" className="rounded-lg p-2 text-muted-foreground hover:bg-white/[0.06] hover:text-white">
                        <Settings className="h-4 w-4" />
                      </Link>
                      <button type="button" onClick={close} aria-label="Cerrar" className="rounded-lg p-2 text-muted-foreground hover:bg-white/[0.06] hover:text-white">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto overscroll-contain">
                    {items === null ? (
                      <div className="space-y-3 p-5" aria-busy="true">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />
                        ))}
                      </div>
                    ) : items.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                        <BellRing className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                        <p className="text-sm font-semibold text-white">Todo al día</p>
                        <p className="text-xs text-muted-foreground">Aquí verás los episodios nuevos de tus series, los estrenos y tus premios.</p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-white/[0.05]">
                        {items.map((n) => {
                          const inner = (
                            <div className={cn('flex gap-3 px-5 py-3.5 transition-colors', n.url && 'hover:bg-white/[0.03]')}>
                              {n.imageUrl ? (
                                <span className="relative h-12 w-9 shrink-0 overflow-hidden rounded-md bg-white/[0.05]">
                                  <Image src={n.imageUrl} alt="" fill sizes="36px" className="object-cover" unoptimized={n.imageUrl.startsWith('http')} />
                                </span>
                              ) : (
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-kurama/15 text-kurama">
                                  <Bell className="h-4 w-4" aria-hidden="true" />
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className={cn('text-sm leading-snug', n.read ? 'text-slate-300' : 'font-semibold text-white')}>{n.title}</p>
                                {n.body && <p className="mt-0.5 text-xs text-muted-foreground">{n.body}</p>}
                                <p className="mt-1 text-[11px] text-muted-foreground">{ago(n.createdAt)}</p>
                              </div>
                              {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-kurama" aria-label="Nueva" />}
                            </div>
                          );
                          return <li key={n.id}>{n.url ? <Link href={n.url} onClick={() => setOpen(false)}>{inner}</Link> : inner}</li>;
                        })}
                      </ul>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </>,
          document.body
        )}
    </>
  );
}
