import { z } from 'zod';

export const RaritySchema = z.enum(['common', 'uncommon', 'rare', 'arcane', 'mythic']);
export type Rarity = z.infer<typeof RaritySchema>;

export const SpritePoseSchema = z.enum(['idle', 'argue', 'react', 'fainted']);
export type SpritePose = z.infer<typeof SpritePoseSchema>;

export const FallacyEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  latin_or_alias: z.string(),
  rarity: RaritySchema,
  base_points: z.number().int(),
  short_def: z.string(),
  example: z.string(),
  detection_cue: z.string(),
  subtle_tip: z.string(),
  judge_quip: z.string(),
});
export type FallacyEntry = z.infer<typeof FallacyEntrySchema>;

export const RoundLeadSchema = z.enum(['opponent', 'player']);
export type RoundLead = z.infer<typeof RoundLeadSchema>;

export const StoryRoundSchema = z.object({
  round: z.number().int(),
  lead: RoundLeadSchema,
  stance: z.string(),
  spiel: z.string(),
  hint_fallacy_id: z.string(),
  hint_prompt: z.string(),
});

export const StoryOpponentSchema = z.object({
  id: z.string(),
  tier: z.number().int(),
  name: z.string(),
  title: z.string(),
  venue: z.string(),
  target_score: z.number().int(),
  exchanges_per_round: z.number().int(),
  topic: z.string(),
  question: z.string(),
  opponent_position: z.string(),
  player_position: z.string(),
  bio: z.string(),
  intro_line: z.string(),
  ai_system_prompt: z.string(),
  rounds: z.array(StoryRoundSchema),
  victory_line: z.string(),
  defeat_line: z.string(),
  visual_prompt_notes: z.string(),
});
export type StoryOpponent = z.infer<typeof StoryOpponentSchema>;

export const FreePlayTopicSchema = z.object({
  title: z.string(),
  stance_side: z.enum(['left', 'right']),
  opponent_position: z.string(),
  player_position: z.string(),
  opponent_opening: z.string(),
  suggested_angle: z.string(),
});
export type FreePlayTopic = z.infer<typeof FreePlayTopicSchema>;

export const TopicPackSchema = z.object({
  pack_id: z.string(),
  pack_name: z.string(),
  topics: z.array(FreePlayTopicSchema),
});
export type TopicPack = z.infer<typeof TopicPackSchema>;

export const AiPersonaSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  target_score: z.number().int(),
  system_prompt: z.string(),
});
export type AiPersona = z.infer<typeof AiPersonaSchema>;

export const FreePlayDataSchema = z.object({
  topic_packs: z.array(TopicPackSchema),
  personas: z.array(AiPersonaSchema),
});
export type FreePlayData = z.infer<typeof FreePlayDataSchema>;

export const ScoredFallacySchema = z.object({
  id: z.string(),
  name: z.string(),
  rarity: RaritySchema,
  base_points: z.number().int(),
  use_count_in_match: z.number().int(),
  decay_multiplier: z.number(),
  cleverness: z.number().int(),
  cleverness_multiplier: z.number(),
  stealth_multiplier: z.number(),
  subtotal_points: z.number().int(),
  quote: z.string(),
  explanation: z.string(),
  judge_quip: z.string(),
  is_new_unlock: z.boolean(),
  is_stealth: z.boolean(),
  counted_for_combo: z.boolean(),
});
export type ScoredFallacy = z.infer<typeof ScoredFallacySchema>;

export const TurnScoreBreakdownSchema = z.object({
  total_points: z.number().int(),
  combo_count: z.number().int(),
  combo_multiplier: z.number(),
  avg_cleverness: z.number(),
  stealth_bonus_triggered: z.boolean(),
  genuine_logic_penalty: z.boolean(),
  highest_rarity: RaritySchema.nullable(),
  items: z.array(ScoredFallacySchema),
  judge_quip: z.string(),
});
export type TurnScoreBreakdown = z.infer<typeof TurnScoreBreakdownSchema>;

export const TranscriptTurnSchema = z.object({
  turn_index: z.number().int(),
  opponent_spiel: z.string(),
  player_argument: z.string(),
  breakdown: TurnScoreBreakdownSchema,
});
export type TranscriptTurn = z.infer<typeof TranscriptTurnSchema>;

export const ProgressSnapshotSchema = z.object({
  unlocked_fallacies: z.array(z.string()),
  defeated_opponents: z.array(z.string()),
  best_scores: z.record(z.string(), z.number().int()),
});
export type ProgressSnapshot = z.infer<typeof ProgressSnapshotSchema>;

export const MatchStateSnapshotSchema = z.object({
  mode: z.enum(['story', 'free_play']),
  phase: z.enum(['menu', 'active', 'judging', 'victory', 'defeat']),
  opponent_id: z.string(),
  opponent_name: z.string(),
  opponent_title: z.string(),
  opponent_sprite_id: z.string(),
  venue: z.string(),
  topic: z.string(),
  question: z.string(),
  opponent_position: z.string(),
  player_position: z.string(),
  round_index: z.number().int(),
  round_number: z.number().int(),
  total_rounds: z.number().int(),
  exchange_in_round: z.number().int(),
  exchanges_per_round: z.number().int(),
  round_lead: RoundLeadSchema,
  round_stance: z.string(),
  round_hint_fallacy_id: z.string().nullable(),
  round_hint_prompt: z.string().nullable(),
  persona_id: z.string().nullable(),
  score: z.number().int(),
  target_score: z.number().int(),
  active_speaker: z.enum(['opponent', 'player', 'judge']),
  opponent_pose: SpritePoseSchema,
  current_opponent_text: z.string(),
  opponent_reaction: z.string().nullable(),
  current_crowd_bark: z.string(),
  last_breakdown: TurnScoreBreakdownSchema.nullable(),
  history: z.array(TranscriptTurnSchema),
  progress: ProgressSnapshotSchema,
  pending_sfx: z.array(z.string()),
});
export type MatchStateSnapshot = z.infer<typeof MatchStateSnapshotSchema>;

export const JudgeApiResponseSchema = z.object({
  fallacies: z.array(
    z.object({
      id: z.string(),
      cleverness: z.number().int().min(1).max(10),
      quote: z.string(),
      explanation: z.string(),
    }),
  ),
  genuine_logic_detected: z.boolean(),
  judge_quip: z.string(),
  opponent_reply: z.string().nullable(),
  opponent_reaction: z.string().nullable().optional(),
});
export type JudgeApiResponse = z.infer<typeof JudgeApiResponseSchema>;

export const FreePlayOpenResponseSchema = z.object({
  question: z.string().min(1),
  opponent_position: z.string().min(1),
  player_position: z.string().min(1),
  opening_spiel: z.string().min(1),
});
export type FreePlayOpenResponse = z.infer<typeof FreePlayOpenResponseSchema>;

export function parseJsonBoundary<T>(rawJson: string, schema: z.ZodType<T>): T {
  const parsed: unknown = JSON.parse(rawJson);
  return schema.parse(parsed);
}
