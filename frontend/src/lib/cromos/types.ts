import type { PackType, Rarity } from './rarity';

export interface CardView {
  id: number;
  name: string;
  imageUrl: string | null;
  animeId: number | null;
  animeTitle: string | null;
  rarity: Rarity;
  kind: 'character' | 'exclusive';
}

export interface OwnedCard extends CardView {
  copies: number;
  obtainedAt: string;
}

export interface PackView {
  id: string;
  type: PackType;
  source: string;
  createdAt: string;
}

export interface CromosState {
  coins: number;
  packs: PackView[];
  /** Sobres que se acaban de dar (bienvenida o progreso) para avisar */
  newPacks: number;
  totalCards: number;
  redeemsLeftToday: number;
}

export interface OpenPackResult {
  ok: boolean;
  error?: string;
  type?: PackType;
  cards?: Array<CardView & { isNew: boolean }>;
}
