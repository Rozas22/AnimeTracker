'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Crown, Flame, Medal, Pause, Play, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MONTH_NAMES, MONTH_SHORT } from '@/lib/cromos/champion';
import { PACKS, RARITIES, RARITY_STYLES, type PackType, type Rarity } from '@/lib/cromos/rarity';
import type { WrappedData } from '@/lib/wrapped/types';
import { WrappedShare } from './WrappedShare';
import { trackWrappedFinishedAction } from '@/lib/wrapped/actions';

/** Lo que dura cada historia antes de pasar sola */
const SLIDE_MS = 7000;
/** Pulsación más larga que esto = mantener para pausar (no cuenta como toque) */
const HOLD_MS = 250;

const fmt = (n: number): string => n.toLocaleString('es-ES');

const RARITY_SINGULAR: Record<Rarity, string> = { common: 'común', rare: 'rara', epic: 'épica', mythic: 'mítica' };
const RARITY_PLURAL: Record<Rarity, string> = { common: 'comunes', rare: 'raras', epic: 'épicas', mythic: 'míticas' };

interface Slide {
  key: string;
  /** Para lectores de pantalla */
  label: string;
  /** Fondo de la historia */
  bg: string;
  body: React.ReactNode;
}

/** Número que sube hasta su valor (o aparece directamente con movimiento reducido). */
function CountUp({ value, className }: { value: number; className?: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number): void => {
      const p = Math.min(1, (t - start) / 1100);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return (
    <span className={cn('tabular', className)} aria-hidden="true">
      {fmt(shown)}
    </span>
  );
}

/** Entrada escalonada de cada bloque de la historia */
function Rise({ i = 0, children, className }: { i?: number; children: React.ReactNode; className?: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: reduce ? 0 : 0.15 + i * 0.12, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

const Kicker = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/70">{children}</p>
);

const Big = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <p className="font-display text-[clamp(3.2rem,16vw,5.5rem)] font-extrabold leading-none text-white">{children}</p>
);

function Cover({ src, alt, className }: { src: string | null; alt: string; className?: string }): React.JSX.Element {
  return src ? (
    // Portadas de AniList: se enlazan, no se guardan
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={cn('rounded-lg object-cover shadow-lg', className)} loading="lazy" />
  ) : (
    <span className={cn('block rounded-lg bg-white/10', className)} aria-hidden="true" />
  );
}

/** Las historias del año. Se saltan las que no tienen datos. */
function buildSlides(d: WrappedData): Slide[] {
  const a = d.anime;
  const hours = Math.round(a.minutes / 60);
  const out: Slide[] = [];

  out.push({
    key: 'intro',
    label: `Tu ${d.year} en Kurama`,
    bg: 'from-[#1a2b05] via-ink to-ink',
    body: (
      <div className="flex h-full flex-col justify-center">
        <Rise>
          <Sparkles className="h-10 w-10 text-kurama" aria-hidden="true" />
        </Rise>
        <Rise i={1}>
          <h2 className="mt-5 font-display text-5xl font-extrabold leading-[1.05] text-white">
            Tu {d.year}
            <br />
            <span className="text-kurama">en Kurama</span>
          </h2>
        </Rise>
        <Rise i={2}>
          <p className="mt-4 text-base text-white/80">
            {d.final ? 'Así fue tu año de anime.' : `Del 1 de enero a hoy. Si sigues viendo anime en diciembre, tu resumen se actualiza.`}
          </p>
        </Rise>
      </div>
    ),
  });

  if (a.episodes > 0) {
    out.push({
      key: 'episodes',
      label: `${fmt(a.episodes)} episodios, unas ${fmt(hours)} horas`,
      bg: 'from-[#0b2a3a] via-ink to-ink',
      body: (
        <div className="flex h-full flex-col justify-center gap-6">
          <Rise>
            <Kicker>Este año has visto</Kicker>
            <Big>
              <CountUp value={a.episodes} />
            </Big>
            <p className="mt-1 font-display text-2xl font-bold text-kurama">episodios</p>
          </Rise>
          <Rise i={1}>
            <p className="text-lg text-white">
              Unas <strong className="font-display text-2xl text-white">{fmt(hours)} horas</strong> de anime{hours >= 24 ? `: más de ${fmt(Math.floor(hours / 24))} ${Math.floor(hours / 24) === 1 ? 'día entero' : 'días enteros'}` : ''}.
            </p>
          </Rise>
          <Rise i={2}>
            <p className="text-sm text-white/70">
              En {fmt(a.titles)} {a.titles === 1 ? 'serie' : 'series'} distintas, repartidos en {fmt(a.activeDays)} {a.activeDays === 1 ? 'día' : 'días'}.
              {a.bulkEpisodes > 0 && ` Además marcaste ${fmt(a.bulkEpisodes)} episodios de golpe al completar series, que no cuentan aquí.`}
            </p>
          </Rise>
        </div>
      ),
    });
  }

  if (a.top.length > 0) {
    const [first, ...rest] = a.top;
    out.push({
      key: 'top',
      label: `Tu anime del año: ${first!.title}`,
      bg: 'from-[#2a0b2f] via-ink to-ink',
      body: (
        <div className="flex h-full flex-col justify-center gap-5">
          <Rise>
            <Kicker>Tu anime del año</Kicker>
          </Rise>
          <Rise i={1} className="flex items-end gap-4">
            <Cover src={first!.coverUrl} alt="" className="h-40 w-28 shrink-0" />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-bold text-amber-300">
                <Crown className="h-4 w-4" aria-hidden="true" /> N.º 1
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold leading-tight text-white">{first!.title}</p>
              <p className="mt-1 text-sm text-white/70">{fmt(first!.episodes)} episodios este año</p>
            </div>
          </Rise>
          {rest.length > 0 && (
            <Rise i={2}>
              <ol className="space-y-2" start={2}>
                {rest.map((t, i) => (
                  <li key={t.id} className="flex items-center gap-3">
                    <span className="w-5 text-right font-display text-sm font-bold text-white/60">{i + 2}</span>
                    <Cover src={t.coverUrl} alt="" className="h-11 w-8 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{t.title}</span>
                    <span className="shrink-0 text-xs text-white/60 tabular">{t.episodes} ep.</span>
                  </li>
                ))}
              </ol>
            </Rise>
          )}
        </div>
      ),
    });
  }

  if (a.genres.length > 0) {
    const max = a.genres[0]!.episodes || 1;
    out.push({
      key: 'genres',
      label: `Tu género: ${a.genres[0]!.name}`,
      bg: 'from-[#2f1d05] via-ink to-ink',
      body: (
        <div className="flex h-full flex-col justify-center gap-6">
          <Rise>
            <Kicker>Tu género del año</Kicker>
            <p className="mt-2 font-display text-5xl font-extrabold text-white">{a.genres[0]!.name}</p>
          </Rise>
          <Rise i={1}>
            <ul className="space-y-2.5">
              {a.genres.map((g, i) => (
                <li key={g.name}>
                  <div className="flex justify-between text-sm">
                    <span className={cn('font-semibold', i === 0 ? 'text-kurama' : 'text-white')}>{g.name}</span>
                    <span className="text-white/60 tabular">{fmt(g.episodes)} ep.</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-white/10">
                    <div className={cn('h-full rounded-full', i === 0 ? 'bg-kurama' : 'bg-white/40')} style={{ width: `${Math.max(6, (g.episodes / max) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Rise>
          {a.studio && (
            <Rise i={2}>
              <p className="text-sm text-white/80">
                Tu estudio más visto: <strong className="text-white">{a.studio}</strong>
              </p>
            </Rise>
          )}
        </div>
      ),
    });
  }

  if (a.busiestMonth !== null) {
    const max = Math.max(...a.byMonth, 1);
    out.push({
      key: 'rhythm',
      label: `Tu mes más intenso: ${MONTH_NAMES[a.busiestMonth]}`,
      bg: 'from-[#05282a] via-ink to-ink',
      body: (
        <div className="flex h-full flex-col justify-center gap-6">
          <Rise>
            <Kicker>Tu mes más intenso</Kicker>
            <p className="mt-2 font-display text-5xl font-extrabold text-white">{MONTH_NAMES[a.busiestMonth]}</p>
            <p className="mt-1 text-sm text-white/70">{fmt(a.byMonth[a.busiestMonth] ?? 0)} episodios</p>
          </Rise>
          <Rise i={1}>
            <div className="flex h-32 items-end gap-1" role="img" aria-label="Episodios por mes">
              {a.byMonth.map((n, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div className="flex w-full flex-1 items-end">
                    <div className={cn('w-full rounded-t', i === a.busiestMonth ? 'bg-kurama' : 'bg-white/25')} style={{ height: `${Math.max(n > 0 ? 6 : 2, (n / max) * 100)}%` }} />
                  </div>
                  <span className="text-[9px] font-semibold text-white/50">{MONTH_SHORT[i]!.slice(0, 1)}</span>
                </div>
              ))}
            </div>
          </Rise>
          <Rise i={2} className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/[0.07] p-3">
              <Flame className="h-5 w-5 text-orange-400" aria-hidden="true" />
              <p className="mt-1 font-display text-2xl font-bold text-white">{a.longestStreak} {a.longestStreak === 1 ? 'día' : 'días'}</p>
              <p className="text-xs text-white/60">tu racha más larga</p>
            </div>
            {a.bestDay && (
              <div className="rounded-xl bg-white/[0.07] p-3">
                <Sparkles className="h-5 w-5 text-kurama" aria-hidden="true" />
                <p className="mt-1 font-display text-2xl font-bold text-white">{a.bestDay.episodes} ep.</p>
                <p className="text-xs text-white/60">
                  tu mejor día ({Number(a.bestDay.date.slice(8, 10))} {MONTH_NAMES[Number(a.bestDay.date.slice(5, 7)) - 1]?.toLowerCase()})
                </p>
              </div>
            )}
          </Rise>
        </div>
      ),
    });
  }

  if (a.completed > 0) {
    out.push({
      key: 'completed',
      label: `${a.completed} series completadas`,
      bg: 'from-[#0b1f3a] via-ink to-ink',
      body: (
        <div className="flex h-full flex-col justify-center gap-5">
          <Rise>
            <Kicker>Series completadas</Kicker>
            <Big>
              <CountUp value={a.completed} />
            </Big>
          </Rise>
          {a.episodes > 0 && (
            <Rise i={1}>
              <p className="text-lg text-white">
                {a.seasonalShare >= 50
                  ? `El ${a.seasonalShare} % de lo que viste era de este año: vas al día con los estrenos.`
                  : a.seasonalShare > 0
                    ? `El ${a.seasonalShare} % de lo que viste se estrenó este año; el resto, clásicos y pendientes.`
                    : 'Este año tocó ponerse al día con series de otros años.'}
              </p>
            </Rise>
          )}
        </div>
      ),
    });
  }

  if (d.level.end > d.level.start) {
    out.push({
      key: 'level',
      label: `Has subido del nivel ${d.level.start} al ${d.level.end}`,
      bg: 'from-[#1a2b05] via-ink to-ink',
      body: (
        <div className="flex h-full flex-col justify-center gap-6">
          <Rise>
            <Kicker>Has subido de nivel</Kicker>
          </Rise>
          <Rise i={1} className="flex items-center gap-4">
            <span className="font-display text-5xl font-extrabold text-white/50">{d.level.start}</span>
            <ChevronRight className="h-8 w-8 text-kurama" aria-hidden="true" />
            <span className="font-display text-7xl font-extrabold text-kurama">{d.level.end}</span>
          </Rise>
          <Rise i={2}>
            <p className="text-lg text-white">
              +{d.level.end - d.level.start} {d.level.end - d.level.start === 1 ? 'nivel' : 'niveles'} este año. Ahora eres <strong>{d.level.titleEnd}</strong>.
            </p>
          </Rise>
        </div>
      ),
    });
  }

  const ar = d.arena;
  if ((ar.quizPointsLifetime ?? 0) > 0 || ar.answers > 0 || ar.challengePlays > 0 || ar.monthsWon.length > 0) {
    out.push({
      key: 'arena',
      label: 'Tu año en la Arena',
      bg: 'from-[#3a0b14] via-ink to-ink',
      body: (
        <div className="flex h-full flex-col justify-center gap-5">
          <Rise>
            <Kicker>Tu año en la Arena</Kicker>
          </Rise>
          {(ar.quizPointsLifetime ?? 0) > 0 && (
            <Rise i={1}>
              <Big>
                <CountUp value={ar.quizPointsLifetime ?? 0} />
              </Big>
              <p className="mt-1 font-display text-xl font-bold text-kurama">puntos de quiz</p>
            </Rise>
          )}
          {ar.monthsWon.length > 0 && (
            <Rise i={2} className="rounded-xl bg-amber-300/15 p-3">
              <p className="flex items-center gap-2 font-bold text-amber-200">
                <Trophy className="h-5 w-5" aria-hidden="true" />
                {ar.monthsWon.length === 1 ? 'Ganaste la liga de' : `Ganaste la liga ${ar.monthsWon.length} meses:`} {ar.monthsWon.map((m) => MONTH_NAMES[m - 1]).join(', ')}
              </p>
            </Rise>
          )}
          <Rise i={3} className="grid grid-cols-2 gap-3">
            {ar.challengePlays > 0 && (
              <div className="rounded-xl bg-white/[0.07] p-3">
                <p className="font-display text-2xl font-bold text-white">{fmt(ar.challengePlays)}</p>
                <p className="text-xs text-white/60">{ar.challengePlays === 1 ? 'reto diario jugado' : 'retos diarios jugados'}</p>
                {ar.bestChallenge !== null && <p className="mt-1 text-xs text-white/80">Mejor: {fmt(ar.bestChallenge)}</p>}
              </div>
            )}
            {ar.answers > 0 && (
              <div className="rounded-xl bg-white/[0.07] p-3">
                <p className="font-display text-2xl font-bold text-white">{Math.round((ar.correct / ar.answers) * 100)} %</p>
                <p className="text-xs text-white/60">
                  aciertos en {fmt(ar.answers)} preguntas{ar.answersSince ? ` (desde el ${Number(ar.answersSince.slice(8, 10))} de ${MONTH_NAMES[Number(ar.answersSince.slice(5, 7)) - 1]?.toLowerCase()})` : ''}
                </p>
              </div>
            )}
          </Rise>
        </div>
      ),
    });
  }

  const cr = d.cromos;
  if (cr.packsOpened > 0 || cr.cards > 0) {
    out.push({
      key: 'cromos',
      label: `Cromos: ${cr.packsOpened} sobres abiertos y ${cr.cards} cartas nuevas`,
      bg: 'from-[#1f0b3a] via-ink to-ink',
      body: (
        <div className="flex h-full flex-col justify-center gap-5">
          <Rise>
            <Kicker>Tus cromos</Kicker>
            <p className="mt-2 font-display text-4xl font-extrabold text-white">
              {fmt(cr.packsOpened)} {cr.packsOpened === 1 ? 'sobre' : 'sobres'} · {fmt(cr.cards)} {cr.cards === 1 ? 'carta' : 'cartas'}
            </p>
          </Rise>
          <Rise i={1} className="flex flex-wrap gap-2">
            {RARITIES.filter((r) => cr.byRarity[r] > 0).map((r) => (
              <span key={r} className="rounded-full px-3 py-1 text-xs font-bold text-ink" style={{ background: RARITY_STYLES[r].color }}>
                {cr.byRarity[r]} {(cr.byRarity[r] === 1 ? RARITY_SINGULAR : RARITY_PLURAL)[r]}
              </span>
            ))}
          </Rise>
          {cr.best && (
            <Rise i={2} className="flex items-center gap-4 rounded-2xl bg-white/[0.07] p-3">
              <Cover src={cr.best.imageUrl} alt="" className="h-28 w-20 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: RARITY_STYLES[cr.best.rarity].color }}>
                  Tu mejor carta · {RARITY_STYLES[cr.best.rarity].label}
                </p>
                <p className="mt-1 font-display text-xl font-bold text-white">{cr.best.name}</p>
                {cr.best.anime && <p className="truncate text-xs text-white/60">{cr.best.anime}</p>}
              </div>
            </Rise>
          )}
          <Rise i={3}>
            <p className="text-sm text-white/70">
              {cr.coinsEarned > 0 && `Ganaste ${fmt(cr.coinsEarned)} Monedas Kurama.`}
              {cr.setsCompleted > 0 && ` Completaste ${cr.setsCompleted} ${cr.setsCompleted === 1 ? 'colección' : 'colecciones'}.`}
              {Object.entries(cr.packsByType).length > 0 &&
                ` El que más abriste: ${PACKS[(Object.entries(cr.packsByType).sort((x, y) => y[1] - x[1])[0]![0]) as PackType]?.label ?? 'sobre'}.`}
            </p>
          </Rise>
        </div>
      ),
    });
  }

  out.push({
    key: 'persona',
    label: `Tu perfil anime: ${d.persona.title}`,
    bg: 'from-[#1a2b05] via-[#0c0e14] to-[#2a0b2f]',
    body: (
      <div className="flex h-full flex-col justify-center gap-5 text-center">
        <Rise>
          <Kicker>Tu perfil anime de {d.year}</Kicker>
        </Rise>
        <Rise i={1}>
          <Medal className="mx-auto h-14 w-14 text-kurama" aria-hidden="true" />
          <p className="mt-3 font-display text-5xl font-extrabold leading-tight text-white">{d.persona.title}</p>
        </Rise>
        <Rise i={2}>
          <p className="text-lg text-white/85">{d.persona.line}</p>
        </Rise>
      </div>
    ),
  });

  return out;
}

/** Resumen final (la tarjeta para compartir llega en la fase C). */
function FinalSlide({ d, showName, onReplay, onClose }: { d: WrappedData; showName: boolean; onReplay: () => void; onClose: () => void }): React.JSX.Element {
  const stats: Array<[string, string]> = [
    ['Episodios', fmt(d.anime.episodes)],
    ['Horas', fmt(Math.round(d.anime.minutes / 60))],
    ['Completadas', fmt(d.anime.completed)],
    ['Nivel', `${d.level.end}`],
  ];
  return (
    <div className="flex h-full flex-col justify-center gap-5">
      <Rise>
        <Kicker>Kurama Wrapped {d.year}</Kicker>
        <p className="mt-2 font-display text-3xl font-extrabold text-white">{d.persona.title}</p>
      </Rise>
      <Rise i={1} className="grid grid-cols-2 gap-2.5">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/[0.07] p-3">
            <p className="font-display text-2xl font-bold text-white tabular">{v}</p>
            <p className="text-xs text-white/60">{k}</p>
          </div>
        ))}
      </Rise>
      {d.anime.top[0] && (
        <Rise i={2} className="flex items-center gap-3 rounded-xl bg-white/[0.07] p-3">
          <Cover src={d.anime.top[0].coverUrl} alt="" className="h-14 w-10 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs text-white/60">Anime del año</p>
            <p className="truncate font-semibold text-white">{d.anime.top[0].title}</p>
          </div>
        </Rise>
      )}
      <Rise i={3}>
        <WrappedShare year={d.year} initialShowName={showName} />
      </Rise>
      <Rise i={4} className="flex gap-2">
        <button type="button" onClick={onReplay} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white/[0.1] text-sm font-bold text-white hover:bg-white/[0.16]">
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Ver otra vez
        </button>
        <button type="button" onClick={onClose} className="h-11 flex-1 rounded-xl bg-kurama text-sm font-bold text-ink">
          Terminar
        </button>
      </Rise>
      {!d.final && <p className="text-center text-xs text-white/50">Datos hasta el {new Date(d.through).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.</p>}
    </div>
  );
}

/**
 * Historias a pantalla completa: toca a la derecha para avanzar, a la
 * izquierda para volver, mantén pulsado para pausar. Con teclado: flechas,
 * espacio para pausar y Esc para salir.
 */
export function WrappedStories({ data, showName = false }: { data: WrappedData; showName?: boolean }): React.JSX.Element {
  const router = useRouter();
  const slides = useMemo(() => buildSlides(data), [data]);
  const total = slides.length + 1; // + resumen final
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const elapsed = useRef(0);
  const pressAt = useRef<number | null>(null);
  const isLast = index === total - 1;

  const close = useCallback(() => router.push('/'), [router]);

  // Métrica anónima: llegó al resumen final (una vez por visita)
  const counted = useRef(false);
  useEffect(() => {
    if (!isLast || counted.current) return;
    counted.current = true;
    void trackWrappedFinishedAction().catch(() => undefined);
  }, [isLast]);
  const go = useCallback(
    (to: number) => {
      elapsed.current = 0;
      setProgress(0);
      setIndex(Math.max(0, Math.min(total - 1, to)));
    },
    [total]
  );

  // Avance automático (se para en el resumen final y en pausa)
  useEffect(() => {
    if (paused || isLast) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number): void => {
      elapsed.current += t - last;
      last = t;
      const p = Math.min(1, elapsed.current / SLIDE_MS);
      setProgress(p);
      if (p >= 1) go(index + 1);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, isLast, index, go]);

  // Teclado y bloqueo del scroll de fondo
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'Escape') close();
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [index, go, close]);

  // Pausa si la pestaña se oculta
  useEffect(() => {
    const onVis = (): void => {
      if (document.hidden) setPaused(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const onPointerDown = (e: React.PointerEvent): void => {
    if ((e.target as HTMLElement).closest('button, a, input, label')) return;
    pressAt.current = performance.now();
    setPaused(true);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (pressAt.current === null) return;
    const held = performance.now() - pressAt.current;
    pressAt.current = null;
    setPaused(false);
    if (held > HOLD_MS || isLast) return;
    const rect = e.currentTarget.getBoundingClientRect();
    go(e.clientX - rect.left < rect.width * 0.35 ? index - 1 : index + 1);
  };

  const slide = slides[index];
  const bg = slide?.bg ?? 'from-[#1a2b05] via-ink to-[#2a0b2f]';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black" role="dialog" aria-modal="true" aria-label={`Kurama Wrapped ${data.year}`}>
      <div className={cn('relative flex h-[100dvh] w-full max-w-[460px] flex-col overflow-hidden bg-gradient-to-b sm:h-[min(100dvh,860px)] sm:rounded-3xl', bg)}>
        {/* Barras de progreso */}
        <div className="flex gap-1 px-3 pt-[max(env(safe-area-inset-top),0.75rem)]" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <div key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
              <div className="h-full bg-white" style={{ width: i < index ? '100%' : i === index ? `${(isLast ? 1 : progress) * 100}%` : '0%' }} />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between px-3 pt-2">
          <p className="text-xs font-bold text-white/80">
            Kurama Wrapped <span className="text-kurama">{data.year}</span>
          </p>
          <div className="flex items-center gap-1">
            {!isLast && (
              <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Reanudar' : 'Pausar'} className="rounded-full p-2.5 text-white/90 hover:bg-white/10">
                {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
              </button>
            )}
            <button type="button" onClick={close} aria-label="Cerrar" className="rounded-full p-2.5 text-white/90 hover:bg-white/10">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Lo que leen los lectores de pantalla al cambiar de historia */}
        <p className="sr-only" aria-live="polite">
          {`Historia ${index + 1} de ${total}: ${slide ? slide.label : 'resumen final'}`}
        </p>

        <div className="relative flex-1 touch-manipulation select-none px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)]" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => {
          pressAt.current = null;
          setPaused(false);
        }}>
          <div key={index} className="h-full">
            {slide ? slide.body : <FinalSlide d={data} showName={showName} onReplay={() => go(0)} onClose={close} />}
          </div>
        </div>
      </div>

      {/* Flechas fuera de la tarjeta en pantallas grandes */}
      <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Historia anterior" className="absolute left-[calc(50%-290px)] top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-3 text-white hover:bg-white/20 disabled:opacity-0 md:block">
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button type="button" onClick={() => go(index + 1)} disabled={isLast} aria-label="Historia siguiente" className="absolute right-[calc(50%-290px)] top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-3 text-white hover:bg-white/20 disabled:opacity-0 md:block">
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
