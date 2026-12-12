import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FallacyEntrySchema, parseJsonBoundary, type FallacyEntry } from './schemas';
import { filterGrimoireItems, formatSlotNumber, projectGrimoireItems } from './grimoireFilter';

const REPO_ROOT = path.resolve(__dirname, '../..');
const FALLACIES: FallacyEntry[] = parseJsonBoundary(
  fs.readFileSync(path.join(REPO_ROOT, 'data', 'fallacies.json'), 'utf-8'),
  z.array(FallacyEntrySchema),
);

describe('Grimoire redaction and filtering', () => {
  it('conceals every fallacy detail when nothing is discovered', () => {
    const emptyUnlocked = new Set<string>();
    const projected = projectGrimoireItems(FALLACIES, emptyUnlocked);

    expect(projected).toHaveLength(85);
    expect(formatSlotNumber(projected[0]!.slotNumber)).toBe('01');
    expect(formatSlotNumber(projected[84]!.slotNumber)).toBe('85');

    for (const item of projected) {
      expect(item.status).toBe('undiscovered');
      expect('entry' in item).toBe(false);
    }

    // Searching real fallacy names, Latin aliases, or definitions never matches locked entries
    expect(
      filterGrimoireItems({
        fallacies: FALLACIES,
        unlockedIds: emptyUnlocked,
        search: 'Straw Man',
        rarityFilter: 'all',
        unlockedOnly: false,
      }),
    ).toEqual([]);
    expect(
      filterGrimoireItems({
        fallacies: FALLACIES,
        unlockedIds: emptyUnlocked,
        search: 'Ad Hominem',
        rarityFilter: 'all',
        unlockedOnly: false,
      }),
    ).toEqual([]);
    expect(
      filterGrimoireItems({
        fallacies: FALLACIES,
        unlockedIds: emptyUnlocked,
        search: 'Populum',
        rarityFilter: 'all',
        unlockedOnly: false,
      }),
    ).toEqual([]);
    expect(
      filterGrimoireItems({
        fallacies: FALLACIES,
        unlockedIds: emptyUnlocked,
        search: 'person',
        rarityFilter: 'all',
        unlockedOnly: false,
      }),
    ).toEqual([]);

    // Filtering by rarity never leaks which locked slots belong to a rarity tier
    for (const rarity of ['common', 'uncommon', 'rare', 'arcane', 'mythic'] as const) {
      expect(
        filterGrimoireItems({
          fallacies: FALLACIES,
          unlockedIds: emptyUnlocked,
          search: '',
          rarityFilter: rarity,
          unlockedOnly: false,
        }),
      ).toEqual([]);
    }

    // Filtering by found-only returns empty
    expect(
      filterGrimoireItems({
        fallacies: FALLACIES,
        unlockedIds: emptyUnlocked,
        search: '',
        rarityFilter: 'all',
        unlockedOnly: true,
      }),
    ).toEqual([]);
  });

  it('reveals only discovered fallacies and keeps all others redacted', () => {
    const bulverism = FALLACIES.find((f) => f.id === 'bulverism');
    const strawMan = FALLACIES.find((f) => f.id === 'straw_man');
    expect(bulverism).toBeDefined();
    expect(strawMan).toBeDefined();

    const unlocked = new Set<string>(['straw_man', 'bulverism']);
    const allItems = filterGrimoireItems({
      fallacies: FALLACIES,
      unlockedIds: unlocked,
      search: '',
      rarityFilter: 'all',
      unlockedOnly: false,
    });

    expect(allItems).toHaveLength(85);
    const discovered = allItems.filter((item) => item.status === 'discovered');
    const undiscovered = allItems.filter((item) => item.status === 'undiscovered');
    expect(discovered).toHaveLength(2);
    expect(undiscovered).toHaveLength(83);

    for (const item of undiscovered) {
      expect('entry' in item).toBe(false);
    }

    // Search returns only matching discovered entries
    const strawResults = filterGrimoireItems({
      fallacies: FALLACIES,
      unlockedIds: unlocked,
      search: 'straw',
      rarityFilter: 'all',
      unlockedOnly: false,
    });
    expect(strawResults).toHaveLength(1);
    expect(strawResults[0]?.status).toBe('discovered');
    if (strawResults[0]?.status === 'discovered') {
      expect(strawResults[0].entry.name).toBe(strawMan!.name);
    }

    // Undiscovered fallacy still cannot be found via search
    expect(
      filterGrimoireItems({
        fallacies: FALLACIES,
        unlockedIds: unlocked,
        search: 'ad hominem',
        rarityFilter: 'all',
        unlockedOnly: false,
      }),
    ).toEqual([]);

    // Filtering by Bulverism's rarity returns only Bulverism and no undiscovered peers
    const rarityResults = filterGrimoireItems({
      fallacies: FALLACIES,
      unlockedIds: unlocked,
      search: '',
      rarityFilter: bulverism!.rarity,
      unlockedOnly: false,
    });
    expect(rarityResults).toHaveLength(1);
    expect(rarityResults[0]?.id).toBe('bulverism');
  });
});
