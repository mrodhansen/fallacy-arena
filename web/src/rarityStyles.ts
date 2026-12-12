import type { Rarity } from './schemas';

export const RARITY_ORDER: readonly Rarity[] = [
  'common',
  'uncommon',
  'rare',
  'arcane',
  'mythic',
];

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'COMMON',
  uncommon: 'UNCOMMON',
  rare: 'RARE',
  arcane: 'ARCANE',
  mythic: 'MYTHIC',
};

export const RARITY_POINTS: Record<Rarity, number> = {
  common: 100,
  uncommon: 200,
  rare: 350,
  arcane: 550,
  mythic: 800,
};

export const RARITY_BADGE_CLASS: Record<Rarity, string> = {
  common: 'border-rarity-common text-rarity-common bg-velvet-900',
  uncommon: 'border-rarity-uncommon text-rarity-uncommon bg-velvet-900',
  rare: 'border-rarity-rare text-rarity-rare bg-velvet-900',
  arcane: 'border-rarity-arcane text-rarity-arcane bg-velvet-900',
  mythic: 'border-rarity-mythic text-rarity-mythic bg-mahogany-950',
};

export const RARITY_TEXT_CLASS: Record<Rarity, string> = {
  common: 'text-rarity-common',
  uncommon: 'text-rarity-uncommon',
  rare: 'text-rarity-rare',
  arcane: 'text-rarity-arcane',
  mythic: 'text-rarity-mythic',
};
