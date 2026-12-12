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
  it('validates all 75 fallacies in data/fallacies.json', () => {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'fallacies.json'), 'utf-8');
    const items = parseJsonBoundary(raw, z.array(FallacyEntrySchema));
    expect(items).toHaveLength(75);
    const ids = new Set(items.map((f) => f.id));
    expect(ids.size).toBe(75);
  });

  it('validates all 6 Story Mode opponents in data/story_opponents.json', () => {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'story_opponents.json'), 'utf-8');
    const opponents = parseJsonBoundary(raw, z.array(StoryOpponentSchema));
    expect(opponents).toHaveLength(6);
    expect(opponents.map((o) => o.tier)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('validates Free Play 60 topics and 4 personas in data/freeplay.json', () => {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'freeplay.json'), 'utf-8');
    const fp = parseJsonBoundary(raw, FreePlayDataSchema);
    expect(fp.personas).toHaveLength(4);
    const totalTopics = fp.topic_packs.reduce((acc, p) => acc + p.topics.length, 0);
    expect(totalTopics).toBe(60);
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
});
