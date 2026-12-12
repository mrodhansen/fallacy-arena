import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  FallacyEntrySchema,
  FreePlayDataSchema,
  StoryOpponentSchema,
  parseJsonBoundary,
} from './schemas';

const REPO_ROOT = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(REPO_ROOT, 'data');

describe('Data & Boundary Schemas', () => {
  it('validates all 85 fallacies and rhetorical tactics in data/fallacies.json with zero tip leaks', () => {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'fallacies.json'), 'utf-8');
    const items = parseJsonBoundary(raw, z.array(FallacyEntrySchema));
    expect(items).toHaveLength(85);
    const ids = new Set(items.map((f) => f.id));
    expect(ids.size).toBe(85);
    expect(ids.has('motte_and_bailey')).toBe(true);
    expect(ids.has('gish_gallop')).toBe(true);
    expect(ids.has('sealioning')).toBe(true);
    expect(ids.has('persuasive_definition')).toBe(true);

    for (const f of items) {
      const baseName = f.name.split('(')[0]!.trim().toLowerCase();
      expect(
        f.subtle_tip.toLowerCase().includes(baseName),
        `subtle_tip for ${f.id} leaked its own name`,
      ).toBe(false);
    }
  });

  it('validates all 6 Story Mode opponents with structured rounds, Idaho public land, and academic Grand Arbiter', () => {
    const fallaciesRaw = fs.readFileSync(path.join(DATA_DIR, 'fallacies.json'), 'utf-8');
    const fallacies = parseJsonBoundary(fallaciesRaw, z.array(FallacyEntrySchema));
    const fallacyNames = fallacies.map((f) => f.name.split('(')[0]!.trim().toLowerCase());

    const raw = fs.readFileSync(path.join(DATA_DIR, 'story_opponents.json'), 'utf-8');
    const opponents = parseJsonBoundary(raw, z.array(StoryOpponentSchema));
    expect(opponents).toHaveLength(6);
    expect(opponents.map((o) => o.tier)).toEqual([1, 2, 3, 4, 5, 6]);

    // Escalating back-and-forth depth from Tier 1 (8 exchanges) up to Tier 6 Grand Arbiter (24 exchanges)
    expect(opponents.map((o) => o.rounds.length * o.exchanges_per_round)).toEqual([
      8, 8, 12, 18, 18, 24,
    ]);

    // Every opponent alternates Opponent-lead (odd rounds) and Player-lead (even rounds)
    for (const opp of opponents) {
      opp.rounds.forEach((r, idx) => {
        expect(r.lead).toBe(idx % 2 === 0 ? 'opponent' : 'player');
      });
    }

    // Case 01 is the Idaho public land sale debate
    expect(opponents[0]!.id).toBe('barnaby');
    expect(opponents[0]!.question).toMatch(/Idaho/i);
    expect(opponents[0]!.question).toMatch(/public land/i);
    expect(opponents[0]!.opponent_position).toMatch(/debt/i);

    // Case 06 Grand Arbiter is a real fiercely debated academic controversy (determinism & free will)
    expect(opponents[5]!.id).toBe('aristotle_ix');
    expect(opponents[5]!.question).toMatch(/free will/i);
    expect(opponents[5]!.exchanges_per_round).toBe(4);

    // Ensure no Story round hint leaks an undiscovered fallacy's name
    for (const opp of opponents) {
      for (const r of opp.rounds) {
        const lowerHint = r.hint_prompt.toLowerCase();
        for (const name of fallacyNames) {
          expect(
            lowerHint.includes(name),
            `Hint prompt for ${opp.id} round ${r.round} leaked fallacy name "${name}"`,
          ).toBe(false);
        }
      }
    }
  });

  it('validates Free Play 60 polarizing topics (30 left, 30 right) and 4 personas', () => {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'freeplay.json'), 'utf-8');
    const fp = parseJsonBoundary(raw, FreePlayDataSchema);
    expect(fp.personas).toHaveLength(4);
    expect(fp.topic_packs).toHaveLength(6);
    const allTopics = fp.topic_packs.flatMap((p) => p.topics);
    expect(allTopics).toHaveLength(60);

    const leftCount = allTopics.filter((t) => t.stance_side === 'left').length;
    const rightCount = allTopics.filter((t) => t.stance_side === 'right').length;
    expect(leftCount).toBe(30);
    expect(rightCount).toBe(30);

    expect(
      allTopics.some((t) => /Idaho/i.test(t.title) && /public land/i.test(t.title)),
    ).toBe(true);
  });

  it('validates golden test cases reference only real fallacy IDs', () => {
    const fallaciesRaw = fs.readFileSync(path.join(DATA_DIR, 'fallacies.json'), 'utf-8');
    const idSet = new Set(
      parseJsonBoundary(fallaciesRaw, z.array(FallacyEntrySchema)).map((f) => f.id),
    );
    const goldenRaw = fs.readFileSync(path.join(DATA_DIR, 'golden_tests.json'), 'utf-8');
    const goldenSchema = z.array(
      z.object({
        id: z.string(),
        expected_fallacies: z.array(z.string()),
      }),
    );
    const cases = parseJsonBoundary(goldenRaw, goldenSchema);
    expect(cases).toHaveLength(24);
    for (const c of cases) {
      for (const fid of c.expected_fallacies) {
        expect(idSet.has(fid), `Unknown fallacy ID ${fid} in golden test ${c.id}`).toBe(true);
      }
    }
  });

  it('enforces zero arbitrary Tailwind bracket values or inline styles in TSX files', () => {
    const srcDir = path.join(REPO_ROOT, 'web', 'src');
    const tsxFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.tsx')) tsxFiles.push(full);
      }
    };
    walk(srcDir);
    expect(tsxFiles.length).toBeGreaterThan(0);

    for (const file of tsxFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(content, `Arbitrary color in ${file}`).not.toMatch(/\[#/);
      expect(content, `Arbitrary pixel value in ${file}`).not.toMatch(/-\[\d/);
      expect(content, `Inline style prop in ${file}`).not.toMatch(/\bstyle=\{\{/);
    }
  });

  it('enforces base-path-safe assetUrl() helper for all static assets (GitHub Pages ready)', () => {
    const srcDir = path.join(REPO_ROOT, 'web', 'src');
    const codeFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if ((entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) && !entry.name.endsWith('.test.ts')) {
          codeFiles.push(full);
        }
      }
    };
    walk(srcDir);

    for (const file of codeFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(content, `Hardcoded root-relative asset path in ${file}`).not.toMatch(
        /['"`]\/(?:ui|sprites|sfx)\//,
      );
    }
  });
});
