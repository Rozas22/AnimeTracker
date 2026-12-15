// Cartas de Campeón Mensual: datos compartidos entre servidor y navegador.
import type { AnimeSeason, ChampionEdition } from './types';

export const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'] as const;
export const MONTH_SHORT = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'] as const;

/** Primer mes con campeón: agosto de 2026 es la edición #1 */
const FIRST_EDITION = { year: 2026, month: 8 };

/** Temporada de anime del mes (como en AniList): ene-mar invierno, abr-jun primavera… */
export function seasonOfMonth(month: number): AnimeSeason {
  return (['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const)[Math.floor((month - 1) / 3)]!;
}

/** N.º de edición (meses desde agosto de 2026). Antes de esa fecha da 0 o menos y no se enseña. */
export function editionNumber(month: number, year: number): number {
  return (year - FIRST_EDITION.year) * 12 + (month - FIRST_EDITION.month) + 1;
}

export function championName(month: number, year: number): string {
  return `Campeón de ${MONTH_NAMES[month - 1]} ${year}`;
}

export interface SeasonStyle {
  label: string;
  /** Marco y brillo de la carta */
  color: string;
  accent: string;
  /** Tinte sobre el arte genérico, para que cada estación se vea distinta */
  tint: string;
}

export const SEASON_STYLES: Record<AnimeSeason, SeasonStyle> = {
  WINTER: { label: 'Invierno', color: '#9fdcff', accent: '#e0e7ff', tint: 'rgba(96,165,250,0.45)' },
  SPRING: { label: 'Primavera', color: '#ff9ccf', accent: '#bef264', tint: 'rgba(244,114,182,0.42)' },
  SUMMER: { label: 'Verano', color: '#facc15', accent: '#2dd4bf', tint: 'rgba(250,204,21,0.38)' },
  FALL: { label: 'Otoño', color: '#fb923c', accent: '#e11d48', tint: 'rgba(234,88,12,0.45)' },
};

/** Lee la columna edition de card_definitions sin fiarse de su forma */
export function parseEdition(raw: unknown): ChampionEdition | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  const month = Number(e.month);
  const year = Number(e.year);
  if (!(month >= 1 && month <= 12) || !(year > 2000)) return null;
  const muse = e.muse && typeof e.muse === 'object' ? (e.muse as Record<string, unknown>) : null;
  return {
    month,
    year,
    season: seasonOfMonth(month),
    edition: editionNumber(month, year),
    score: typeof e.score === 'number' && e.score >= 0 ? e.score : null,
    muse: muse && typeof muse.name === 'string' ? { name: muse.name, anime: typeof muse.anime === 'string' ? muse.anime : '' } : null,
  };
}
