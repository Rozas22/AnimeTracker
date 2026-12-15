// Ilustraciones alternativas ("arte épico") de las cartas.
//
// Cada carta tiene su imagen base (la del catálogo de AniList). Aquí se le
// puede añadir una ilustración mejorada que se ve a partir de cierto nivel.
// Si una carta no está en la lista, o su imagen épica no carga, se ve la base:
// las cartas con una sola imagen funcionan igual que siempre.
//
// Cómo añadir una:
//  1. Guarda la imagen en public/cromos/arte/ (webp, vertical 5:7, unos 720×1008).
//  2. Añade una entrada con el id de personaje de AniList (el número de
//     anilist.co/character/<id>), p. ej.:
//       88892: { src: '/cromos/arte/88892.webp', focus: '50% 25%' },

import type { CardView } from './types';

export interface CardArtEntry {
  /** Ruta de la ilustración (en /public) o URL completa */
  src: string;
  /** Nivel desde el que se ve sola (por defecto EPIC_ART_FROM_LEVEL) */
  fromLevel?: number;
  /** Punto de foco de la ilustración (object-position), p. ej. '50% 25%' para la cara arriba */
  focus?: string;
  /** Variante propia del estado Supremo (si falta, se usa la épica y luego la base) */
  supreme?: string;
  supremeFocus?: string;
}

/** Nivel desde el que se ve el arte épico si la entrada no dice otro */
export const EPIC_ART_FROM_LEVEL = 4;

/** Ilustraciones alternativas por id de personaje de AniList */
export const CARD_ART: Record<number, CardArtEntry> = {};

/**
 * PRUEBA de variantes con imágenes que ya sirve AniList (portada oficial del
 * anime; nada descargado ni generado). Solo se ve en local o cuando el admin
 * fuerza "Épica" en el selector de arte: con "Auto", el resto de usuarios ve
 * siempre la foto del personaje. Para pasar una a real, muévela a CARD_ART.
 */
export const CARD_ART_TEST: Record<number, CardArtEntry> = {
  // Kurapika (mítica, evolucionable) · portada de HUNTER×HUNTER (2011)
  28: {
    src: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx11061-y5gsT1hoHuHw.png',
    fromLevel: 4,
    focus: '50% 20%',
    supreme: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx11061-y5gsT1hoHuHw.png',
    supremeFocus: '50% 55%',
  },
  // Katsuki Bakugou (épica) · portada de Boku no Hero Academia FINAL SEASON
  88892: {
    src: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx182896-mvxTVHGdDB4q.jpg',
    fromLevel: 4,
    focus: '50% 25%',
  },
};

/** En local se ven las variantes de prueba también en "Auto" */
const TEST_ART_IN_AUTO = process.env.NODE_ENV !== 'production';

/** auto: según el nivel · base: siempre la del catálogo · epic: siempre la épica si existe */
export type ArtMode = 'auto' | 'base' | 'epic';

export interface ResolvedArt {
  /** Imagen que se pinta */
  src: string | null;
  /** Imagen de reserva si la épica no carga (la base) */
  fallback: string | null;
  /** Se está viendo la ilustración épica */
  epic: boolean;
  /** Encuadre (object-position) */
  focus: string;
  /** La carta tiene ilustración épica disponible */
  hasEpic: boolean;
  /** La variante sale de la lista de prueba (CARD_ART_TEST) */
  isTest: boolean;
}

const DEFAULT_FOCUS = '50% 22%';

/** Elige qué imagen enseña la carta según su nivel y el modo */
export function cardArt(card: Pick<CardView, 'imageUrl' | 'characterId' | 'level' | 'kind' | 'supreme'>, mode: ArtMode = 'auto'): ResolvedArt {
  const id = card.kind === 'character' && card.characterId ? card.characterId : 0;
  const real = id ? CARD_ART[id] : undefined;
  const test = !real && id && (mode !== 'auto' || TEST_ART_IN_AUTO) ? CARD_ART_TEST[id] : undefined;
  const entry = real ?? test;
  const isTest = !!test;
  const base = card.imageUrl;
  const level = card.level ?? 1;
  // Supremo con variante propia: va primero (fallback a la base si no carga)
  if (entry?.supreme && card.supreme && mode !== 'base') {
    return { src: entry.supreme, fallback: base, epic: true, focus: entry.supremeFocus ?? entry.focus ?? DEFAULT_FOCUS, hasEpic: true, isTest };
  }
  const useEpic = !!entry && (mode === 'epic' || (mode === 'auto' && level >= (entry.fromLevel ?? EPIC_ART_FROM_LEVEL)));
  if (useEpic && entry) return { src: entry.src, fallback: base, epic: true, focus: entry.focus ?? DEFAULT_FOCUS, hasEpic: true, isTest };
  return { src: base, fallback: null, epic: false, focus: DEFAULT_FOCUS, hasEpic: !!entry, isTest };
}
