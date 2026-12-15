'use client';

import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Loader2, Send, Smartphone } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getPushConfigAction, removePushSubscriptionAction, savePushSubscriptionAction, sendTestPushAction } from '@/lib/notifications/actions';

type State = 'loading' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on' | 'unconfigured';

function toUint8(base64: string): Uint8Array {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIOS = (): boolean => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = (): boolean =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function registration(): Promise<ServiceWorkerRegistration> {
  return (await navigator.serviceWorker.getRegistration()) ?? navigator.serviceWorker.register('/sw.js');
}

/** Activa o desactiva los avisos en ESTE dispositivo y permite mandar una prueba. */
export function PushSettings(): React.JSX.Element {
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /** Clave pública VAPID, pedida al servidor */
  const [vapid, setVapid] = useState('');
  const [missing, setMissing] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const cfg = await getPushConfigAction().catch(() => ({ publicKey: '', missing: ['servidor'] }));
      setVapid(cfg.publicKey);
      setMissing(cfg.missing);
      if (!cfg.publicKey) return setState('unconfigured');
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      if (!supported) return setState(isIOS() && !isStandalone() ? 'ios-install' : 'unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      const sub = await (await registration()).pushManager.getSubscription().catch(() => null);
      setState(sub && Notification.permission === 'granted' ? 'on' : 'off');
    })().catch(() => setState('unsupported'));
  }, []);

  const enable = async (): Promise<void> => {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setState(perm === 'denied' ? 'denied' : 'off');
        return;
      }
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      // Si la suscripción es de una clave antigua, se rehace con la nueva
      const current = sub?.options.applicationServerKey;
      if (sub && current) {
        const a = new Uint8Array(current);
        const b = toUint8(vapid);
        if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
          await sub.unsubscribe();
          sub = null;
        }
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toUint8(vapid) as BufferSource });
      const json = sub.toJSON();
      const res = await savePushSubscriptionAction({ endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' });
      if (!res.ok) {
        setMsg({ ok: false, text: res.error ?? 'No se pudo activar.' });
        return;
      }
      setState('on');
      setMsg({ ok: true, text: 'Avisos activados en este dispositivo.' });
    } catch {
      setMsg({ ok: false, text: 'El navegador no ha permitido activar los avisos.' });
    } finally {
      setBusy(false);
    }
  };

  const disable = async (): Promise<void> => {
    setBusy(true);
    setMsg(null);
    try {
      const sub = await (await registration()).pushManager.getSubscription();
      if (sub) {
        await removePushSubscriptionAction(sub.endpoint);
        await sub.unsubscribe();
      }
      setState('off');
    } finally {
      setBusy(false);
    }
  };

  const test = async (): Promise<void> => {
    setBusy(true);
    setMsg(null);
    const res = await sendTestPushAction().catch(() => ({ ok: false, error: 'No se pudo enviar.' }));
    setMsg(res.ok ? { ok: true, text: 'Enviada. Debería llegarte en unos segundos.' } : { ok: false, text: res.error ?? 'No se pudo enviar.' });
    setBusy(false);
  };

  return (
    <div id="avisos" className="bento-card scroll-mt-24 space-y-3 p-6">
      <div className="flex items-center gap-2.5">
        <Bell className="h-4 w-4 text-emerald-400" aria-hidden="true" />
        <h2 className="font-display text-base font-bold text-white">Avisos en el móvil</h2>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Te avisamos cuando sale un episodio nuevo de una serie que estás viendo, cuando se estrena algo de tu lista de pendientes y cuando ganas premios. Todos los avisos quedan también en la campana.
      </p>

      {state === 'loading' && <p className="text-xs text-muted-foreground">Comprobando este dispositivo…</p>}
      {state === 'unconfigured' && (
        <p className="text-xs text-amber-300">
          Los avisos push aún no están configurados en el servidor{missing.length ? ` (falta ${missing.join(' y ')})` : ''}. La campana funciona igualmente.
        </p>
      )}
      {state === 'unsupported' && <p className="text-xs text-amber-300">Este navegador no admite avisos push. Prueba con Chrome, Edge, Firefox o Safari actualizados.</p>}
      {state === 'ios-install' && (
        <div className="flex gap-2.5 rounded-xl bg-white/[0.04] p-3 text-xs text-slate-300">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-kurama" aria-hidden="true" />
          <p>
            En iPhone los avisos solo funcionan con la app instalada: pulsa <strong className="text-white">Compartir</strong> → <strong className="text-white">Añadir a pantalla de inicio</strong>, abre KuramaTracker desde ese icono y vuelve aquí.
          </p>
        </div>
      )}
      {state === 'denied' && (
        <p className="text-xs text-amber-300">Has bloqueado las notificaciones para esta web. Actívalas en los ajustes del navegador (icono del candado junto a la dirección) y recarga.</p>
      )}

      {(state === 'off' || state === 'on') && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={state === 'on' ? disable : enable}
            disabled={busy}
            className={cn(
              'inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60',
              state === 'on' ? 'bg-white/[0.06] text-white hover:bg-white/[0.1]' : 'bg-kurama text-ink hover:brightness-110'
            )}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : state === 'on' ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            {state === 'on' ? 'Desactivar en este dispositivo' : 'Activar avisos'}
          </button>
          {state === 'on' && (
            <button
              type="button"
              onClick={test}
              disabled={busy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-60"
            >
              <Send className="h-4 w-4" /> Enviar prueba
            </button>
          )}
        </div>
      )}
      {msg && (
        <p role="status" className={cn('text-xs', msg.ok ? 'text-emerald-300' : 'text-amber-300')}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
