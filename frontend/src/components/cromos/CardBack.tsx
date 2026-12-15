import React from 'react';
import { Crown, Shield, Sparkles, Swords, Wind, Zap } from 'lucide-react';
import { LEVEL_NAMES, MAX_CARD_LEVEL, RARITY_STYLES, SUPREME, cardPower, clampLevel } from '@/lib/cromos/rarity';
import { cardBonus } from '@/lib/cromos/bonuses';
import { ROLE_TEXT, STAT_KEYS, STAT_LABELS, STAT_SCALE, cardStats, type StatKey } from '@/lib/cromos/stats';
import type { CardView } from '@/lib/cromos/types';

const STAT_ICONS: Record<StatKey, typeof Swords> = { atk: Swords, def: Shield, spd: Wind, spi: Sparkles };
const STAT_COLORS: Record<StatKey, string> = { atk: '#fb7185', def: '#60a5fa', spd: '#4ade80', spi: '#c084fc' };

/**
 * Reverso del cromo: rol, cuatro estadísticas que escalan con el nivel (con
 * lo que tendrían en el siguiente), poder, Maestría y la ventaja que aporta
 * en el escaparate. Mismo tamaño que el anverso (lo pone su contenedor).
 */
export function CardBack({ card }: { card: CardView }): React.JSX.Element {
  const level = clampLevel(card.level);
  const style = RARITY_STYLES[card.rarity];
  const supreme = !!card.supreme && level >= MAX_CARD_LEVEL;
  // Lo siguiente: el nivel de arriba o, en Maestría de una evolucionable, Supremo
  const canEvolve = !supreme && level >= MAX_CARD_LEVEL && !!card.evolvable;
  const now = cardStats(card, level, supreme);
  const next = level < MAX_CARD_LEVEL ? cardStats(card, level + 1) : canEvolve ? cardStats(card, level, true) : null;
  const bonus = cardBonus(card, level, supreme);
  const nextBonus = level < MAX_CARD_LEVEL ? cardBonus(card, level + 1, false) : canEvolve ? cardBonus(card, level, true) : null;
  const nextName = level < MAX_CARD_LEVEL ? `Nv. ${level + 1}` : SUPREME.name;
  const pct = (v: number): string => `${Math.min(100, (v / STAT_SCALE) * 100).toFixed(1)}%`;

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden rounded-[14px] border-2 bg-[#0d1017] p-[6%] text-left text-white"
      style={{ borderColor: style.color, backgroundImage: `radial-gradient(circle at 50% 0%, ${style.accent}33, transparent 60%)` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-display text-[clamp(14px,4.4cqw,20px)] font-extrabold leading-tight">{card.name}</p>
          <p className="truncate text-[11px] text-slate-400">{card.animeTitle}</p>
        </div>
        <span className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink" style={{ background: style.color }}>
          {style.label}
        </span>
      </div>

      <div className="mt-[5%] rounded-lg bg-white/[0.06] px-2.5 py-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Rol</p>
        <p className="font-display text-base font-extrabold leading-tight" style={{ color: style.color }}>
          {now.role}
        </p>
        <p className="text-[11px] text-slate-300">{ROLE_TEXT[now.role]}</p>
      </div>

      <ul className="mt-[5%] space-y-[3.5%]" aria-label="Estadísticas">
        {STAT_KEYS.map((k) => {
          const Icon = STAT_ICONS[k];
          return (
            <li key={k}>
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-200">
                  <Icon className="h-3.5 w-3.5" style={{ color: STAT_COLORS[k] }} aria-hidden="true" />
                  {STAT_LABELS[k]}
                </span>
                <span className="tabular font-bold">
                  {now.stats[k]}
                  {next ? <span className="ml-1 font-semibold text-kurama">→ {next.stats[k]}</span> : null}
                </span>
              </div>
              <div className="relative mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                {next && <span className="absolute inset-y-0 left-0 rounded-full opacity-30" style={{ width: pct(next.stats[k]), background: STAT_COLORS[k] }} />}
                <span className="card-stat-bar absolute inset-y-0 left-0 rounded-full" style={{ width: pct(now.stats[k]), background: STAT_COLORS[k] }} />
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto space-y-1.5 pt-2 text-[11px]">
        <p className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 font-bold text-sky-200">
            <Zap className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Poder {cardPower(card.rarity, level, supreme)}
          </span>
          <span className="text-slate-400">Total {now.total}</span>
        </p>
        <p className="flex items-center gap-1">
          <Crown className={level >= MAX_CARD_LEVEL ? 'h-3.5 w-3.5 text-orange-300' : 'h-3.5 w-3.5 text-slate-500'} aria-hidden="true" />
          {supreme ? (
            <span className="font-semibold text-cyan-200">Supremo · más allá de la Maestría</span>
          ) : level >= MAX_CARD_LEVEL ? (
            <span className="font-semibold text-orange-300">Maestría alcanzada{canEvolve ? ' · puede evolucionar a Supremo' : ''}</span>
          ) : (
            <span className="text-slate-300">
              Nv. {level} · {LEVEL_NAMES[level]} — Maestría en Nv. {MAX_CARD_LEVEL}
            </span>
          )}
        </p>
        <p className="rounded-md bg-white/[0.06] px-2 py-1 text-slate-200">
          {bonus ? bonus.label : 'Sin ventaja propia: monedas por nivel en el escaparate.'}
          {nextBonus ? <span className="text-kurama"> · {nextName}: +{nextBonus.value}{nextBonus.kind === 'reto' ? ' monedas' : ' %'}</span> : null}
        </p>
      </div>
    </div>
  );
}
