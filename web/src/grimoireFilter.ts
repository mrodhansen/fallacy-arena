import type { FallacyEntry, Rarity } from './schemas';

export type GrimoireItemView =
  | {
      status: 'discovered';
      id: string;
      slotNumber: number;
      entry: FallacyEntry;
    }
  | {
      status: 'undiscovered';
      id: string;
      slotNumber: number;
    };

export function formatSlotNumber(slotNumber: number): string {
  return slotNumber.toString().padStart(2, '0');
}

export function projectGrimoireItems(
  fallacies: readonly FallacyEntry[],
  unlockedIds: ReadonlySet<string>,
): GrimoireItemView[] {
  return fallacies.map((entry, index) => {
    const slotNumber = index + 1;
    if (unlockedIds.has(entry.id)) {
      return {
        status: 'discovered',
        id: entry.id,
        slotNumber,
        entry,
      };
    }
    return {
      status: 'undiscovered',
      id: entry.id,
      slotNumber,
    };
  });
}

export function filterGrimoireItems(params: {
  fallacies: readonly FallacyEntry[];
  unlockedIds: ReadonlySet<string>;
  search: string;
  rarityFilter: Rarity | 'all';
  unlockedOnly: boolean;
}): GrimoireItemView[] {
  const query = params.search.trim().toLowerCase();
  const projected = projectGrimoireItems(params.fallacies, params.unlockedIds);

  return projected.filter((item) => {
    if (item.status === 'undiscovered') {
      if (params.unlockedOnly) return false;
      if (params.rarityFilter !== 'all') return false;
      if (query.length > 0) return false;
      return true;
    }

    if (params.rarityFilter !== 'all' && item.entry.rarity !== params.rarityFilter) {
      return false;
    }

    if (query.length > 0) {
      return (
        item.entry.name.toLowerCase().includes(query) ||
        item.entry.latin_or_alias.toLowerCase().includes(query) ||
        item.entry.short_def.toLowerCase().includes(query)
      );
    }

    return true;
  });
}
