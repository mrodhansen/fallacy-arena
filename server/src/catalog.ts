import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const RaritySchema = z.enum(['common', 'uncommon', 'rare', 'arcane', 'mythic']);
export type Rarity = z.infer<typeof RaritySchema>;

export const FallacySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  latin_or_alias: z.string(),
  rarity: RaritySchema,
  base_points: z.number().int().positive(),
  short_def: z.string().min(1),
  example: z.string().min(1),
  detection_cue: z.string().min(1),
  subtle_tip: z.string().min(1),
  judge_quip: z.string().min(1),
});
export type FallacyItem = z.infer<typeof FallacySchema>;

export const PersonaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  target_score: z.number().int().positive(),
  system_prompt: z.string().min(1),
});
export type AiPersona = z.infer<typeof PersonaSchema>;

export const StoryOpponentCatalogSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  question: z.string().min(1),
  opponent_position: z.string().min(1),
  player_position: z.string().min(1),
  ai_system_prompt: z.string().min(1),
});
export type StoryOpponentCatalogItem = z.infer<typeof StoryOpponentCatalogSchema>;

const FreePlayFileSchema = z.object({
  personas: z.array(PersonaSchema).min(1),
});

function resolveDataDir(): string {
  const candidates = [
    process.env.DATA_DIR,
    path.resolve(__dirname, '../../data'),
    path.resolve(__dirname, '../data'),
    path.resolve(process.cwd(), 'data'),
    path.resolve(process.cwd(), '../data'),
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'fallacies.json'))) {
      return dir;
    }
  }
  throw new Error(`Could not locate data/fallacies.json in candidates: ${candidates.join(', ')}`);
}

export interface LoadedCatalog {
  fallacies: FallacyItem[];
  fallacyIdSet: Set<string>;
  personasById: Map<string, AiPersona>;
  storyOpponentsById: Map<string, StoryOpponentCatalogItem>;
  compactCatalogPrompt: string;
}

let cachedCatalog: LoadedCatalog | null = null;

export function getCatalog(): LoadedCatalog {
  if (cachedCatalog) return cachedCatalog;
  const dir = resolveDataDir();
  const rawFallacies: unknown = JSON.parse(
    fs.readFileSync(path.join(dir, 'fallacies.json'), 'utf-8'),
  );
  const fallacies = z.array(FallacySchema).min(1).parse(rawFallacies);

  const rawFreeplay: unknown = JSON.parse(
    fs.readFileSync(path.join(dir, 'freeplay.json'), 'utf-8'),
  );
  const freeplay = FreePlayFileSchema.parse(rawFreeplay);

  const rawStoryOpponents: unknown = JSON.parse(
    fs.readFileSync(path.join(dir, 'story_opponents.json'), 'utf-8'),
  );
  const storyOpponents = z.array(StoryOpponentCatalogSchema).min(1).parse(rawStoryOpponents);

  const fallacyIdSet = new Set(fallacies.map((f) => f.id));
  const personasById = new Map(freeplay.personas.map((p) => [p.id, p]));
  const storyOpponentsById = new Map(storyOpponents.map((o) => [o.id, o]));

  const compactCatalogPrompt = fallacies
    .map((f) => `- ${f.id} (${f.name}, ${f.rarity}): ${f.short_def} [Cue: ${f.detection_cue}]`)
    .join('\n');

  cachedCatalog = {
    fallacies,
    fallacyIdSet,
    personasById,
    storyOpponentsById,
    compactCatalogPrompt,
  };
  return cachedCatalog;
}
