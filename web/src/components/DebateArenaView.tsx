import { useEffect, useMemo, useRef, useState } from 'react';
import type { FallacyArenaWasm } from '../wasm-pkg/fallacy_wasm';
import type {
  FallacyEntry,
  MatchStateSnapshot,
  ScoredFallacy,
  StoryOpponent,
} from '../schemas';
import { RARITY_BADGE_CLASS, RARITY_LABEL, RARITY_TEXT_CLASS } from '../rarityStyles';
import { StageCanvas } from './StageCanvas';
import { soundManager } from '../audio';

interface DebateArenaViewProps {
  wasm: FallacyArenaWasm;
  snapshot: MatchStateSnapshot;
  fallacies: FallacyEntry[];
  storyOpponents: StoryOpponent[];
  muted: boolean;
  submitError: string | null;
  draft: string;
  onDraftChange: (value: string) => void;
  onSnapshotSync: (next: MatchStateSnapshot) => void;
  onSubmitArgument: () => void;
  onCancelSubmission: () => void;
  onOpenGrimoire: () => void;
  onToggleMute: () => void;
  onReturnToMenu: () => void;
  onRematch: () => void;
  onNextStoryOpponent: (nextId: string) => void;
  onNewRandomFreePlay: () => void;
}

function formatClock(ms: number): string {
  const totalSec = Math.ceil(Math.max(0, ms) / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function DebateArenaView({
  wasm,
  snapshot,
  fallacies,
  storyOpponents,
  muted,
  submitError,
  draft,
  onDraftChange,
  onSnapshotSync,
  onSubmitArgument,
  onCancelSubmission,
  onOpenGrimoire,
  onToggleMute,
  onReturnToMenu,
  onRematch,
  onNextStoryOpponent,
  onNewRandomFreePlay,
}: DebateArenaViewProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [selectedBadge, setSelectedBadge] = useState<ScoredFallacy | null>(null);
  const [showIdeas, setShowIdeas] = useState(false);
  const [ideaSeed, setIdeaSeed] = useState(0);

  // Auto-focus input when entering an active turn
  useEffect(() => {
    if (snapshot.phase === 'active') {
      textareaRef.current?.focus();
    }
  }, [snapshot.phase, snapshot.round_index]);

  // Reset selected badge detail when a new breakdown arrives
  useEffect(() => {
    setSelectedBadge(snapshot.last_breakdown?.items[0] ?? null);
  }, [snapshot.last_breakdown]);

  // Escape closes badge detail
  useEffect(() => {
    if (!selectedBadge) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedBadge(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedBadge]);

  const usedInMatch = useMemo(() => {
    const set = new Set<string>();
    for (const turn of snapshot.history) {
      for (const item of turn.breakdown.items) {
        set.add(item.id);
      }
    }
    return set;
  }, [snapshot.history]);

  const inspirationCards = useMemo(() => {
    const unused = fallacies.filter((f) => !usedInMatch.has(f.id));
    const pool = unused.length >= 3 ? unused : fallacies;
    if (pool.length === 0) return [];
    const picks: FallacyEntry[] = [];
    const stride = Math.max(1, Math.floor(pool.length / 3));
    for (let i = 0; i < Math.min(3, pool.length); i += 1) {
      const idx = (ideaSeed * 7 + i * stride + snapshot.round_index * 3) % pool.length;
      const entry = pool[idx];
      if (entry && !picks.some((p) => p.id === entry.id)) {
        picks.push(entry);
      }
    }
    return picks;
  }, [fallacies, usedInMatch, ideaSeed, snapshot.round_index]);

  const nextStoryOpponent = useMemo(() => {
    if (snapshot.mode !== 'story') return null;
    const idx = storyOpponents.findIndex((o) => o.id === snapshot.opponent_id);
    if (idx < 0 || idx + 1 >= storyOpponents.length) return null;
    return storyOpponents[idx + 1] ?? null;
  }, [snapshot.mode, snapshot.opponent_id, storyOpponents]);

  const scorePct = Math.min(
    100,
    Math.max(0, Math.round((snapshot.score / Math.max(1, snapshot.target_score)) * 100)),
  );
  const timePct = Math.min(
    100,
    Math.max(0, Math.round((snapshot.remaining_ms / Math.max(1, snapshot.total_ms)) * 100)),
  );
  const lowTime = snapshot.remaining_ms <= 20_000 && snapshot.phase === 'active';
  const isJudging = snapshot.phase === 'judging';
  const isEnded = snapshot.phase === 'victory' || snapshot.phase === 'defeat';

  const newUnlocksThisMatch = useMemo(() => {
    const list: ScoredFallacy[] = [];
    for (const turn of snapshot.history) {
      for (const item of turn.breakdown.items) {
        if (item.is_new_unlock) list.push(item);
      }
    }
    return list;
  }, [snapshot.history]);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-2.5 px-3 py-2.5 sm:px-4 lg:h-screen lg:overflow-hidden">
      {/* Top HUD */}
      <header className="grid shrink-0 gap-2.5 rounded border-2 border-brass-500 bg-mahogany-950 px-3 py-2.5 shadow-xl md:grid-cols-12 md:items-center">
        <div className="md:col-span-4">
          <div className="flex items-center gap-2">
            <span className="rounded bg-velvet-900 px-2 py-0.5 font-pixel text-xs text-brass-400">
              {snapshot.mode === 'story' ? 'STORY' : 'FREE PLAY'}
            </span>
            <span className="font-mono text-base text-parchment-300">
              TURN {snapshot.round_index + 1}
            </span>
          </div>
          <div className="mt-1 truncate text-base font-bold text-parchment-100">
            vs {snapshot.opponent_name}
          </div>
          <div className="truncate text-xs text-parchment-300">
            {snapshot.opponent_title} • {snapshot.venue}
          </div>
        </div>

        {/* Score Meter */}
        <div className="md:col-span-3">
          <div className="flex items-baseline justify-between font-pixel text-xs">
            <span className="text-brass-300">FALLACY SCORE</span>
            <span className="text-rarity-mythic">
              {snapshot.score} / {snapshot.target_score}
            </span>
          </div>
          <svg
            viewBox="0 0 100 6"
            preserveAspectRatio="none"
            className="mt-1.5 h-3 w-full overflow-hidden rounded border border-brass-600 bg-velvet-950"
            aria-label={`Fallacy score ${snapshot.score} of ${snapshot.target_score}`}
          >
            <rect x="0" y="0" width={scorePct} height="6" className="fill-rarity-mythic" />
          </svg>
        </div>

        {/* Timer */}
        <div className="md:col-span-2">
          <div className="flex items-baseline justify-between font-pixel text-xs">
            <span className={lowTime ? 'animate-pulse text-crimson-500' : 'text-logic-400'}>
              {isJudging ? 'PAUSED' : 'CLOCK'}
            </span>
            <span className={lowTime ? 'animate-pulse text-crimson-500' : 'text-parchment-100'}>
              {formatClock(snapshot.remaining_ms)}
            </span>
          </div>
          <svg
            viewBox="0 0 100 6"
            preserveAspectRatio="none"
            className="mt-1.5 h-3 w-full overflow-hidden rounded border border-velvet-700 bg-velvet-950"
            aria-label={`Remaining time ${formatClock(snapshot.remaining_ms)}`}
          >
            <rect
              x="0"
              y="0"
              width={timePct}
              height="6"
              className={
                isJudging
                  ? 'fill-brass-400'
                  : lowTime
                    ? 'fill-crimson-500'
                    : 'fill-logic-400'
              }
            />
          </svg>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 md:col-span-3">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiTick();
              onOpenGrimoire();
            }}
            className="rounded border border-brass-400 bg-velvet-900 px-2.5 py-1.5 font-pixel text-xs text-brass-300 hover:bg-mahogany-800"
          >
            GRIMOIRE ({snapshot.progress.unlocked_fallacies.length})
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="rounded border border-velvet-700 bg-velvet-900 px-2.5 py-1.5 font-pixel text-xs text-parchment-200 hover:border-brass-400"
          >
            {muted ? 'MUTE' : 'SFX'}
          </button>
          <button
            type="button"
            onClick={() => {
              soundManager.playUiTick();
              onReturnToMenu();
            }}
            className="rounded border border-crimson-600 bg-velvet-900 px-2.5 py-1.5 font-pixel text-xs text-crimson-300 hover:bg-crimson-600/30"
          >
            MENU
          </button>
        </div>
      </header>

      {/* Main Arena Layout */}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
        {/* Left / Center Stage + Opponent Box + Input */}
        <div className="flex min-h-0 flex-col gap-2.5 lg:col-span-8">
          <StageCanvas wasm={wasm} snapshot={snapshot} onSnapshotSync={onSnapshotSync} />

          {/* Topic + Opponent Speech Box */}
          <section className="flex min-h-0 shrink-0 flex-col rounded border-2 border-mahogany-600 bg-velvet-900 px-3.5 py-2.5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-velvet-700 pb-1.5">
              <span className="font-pixel text-xs text-brass-300">
                {snapshot.opponent_name.toUpperCase()} SAYS:
              </span>
              <span className="text-xs text-parchment-300">Motion: {snapshot.topic}</span>
            </div>
            <p className="mt-1.5 max-h-24 overflow-y-auto pr-1 text-sm leading-relaxed text-parchment-100">
              &ldquo;{snapshot.current_opponent_text}&rdquo;
            </p>
          </section>

          {/* Argument Input Console */}
          <section className="flex shrink-0 flex-col rounded border-2 border-brass-500 bg-mahogany-950 px-3.5 py-2.5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="argument-box" className="font-pixel text-xs text-brass-300">
                YOUR FALLACIOUS REBUTTAL
              </label>
              <div className="flex items-center gap-3 text-xs text-parchment-300">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiTick();
                    setShowIdeas((v) => !v);
                  }}
                  className="font-semibold text-logic-400 hover:underline"
                >
                  {showIdeas ? 'Hide Fallacy Ideas' : 'Need Fallacy Ideas?'}
                </button>
                <span>{draft.length} / 1200</span>
              </div>
            </div>

            {showIdeas && (
              <div className="mt-3 rounded border border-velvet-700 bg-velvet-950 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-pixel text-xs text-logic-400">
                    TRY WEAVING THESE INTO YOUR REPLY
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiTick();
                      setIdeaSeed((s) => s + 1);
                    }}
                    className="rounded border border-brass-500 px-2 py-0.5 text-xs text-brass-300 hover:bg-mahogany-900"
                  >
                    Shuffle 3
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {inspirationCards.map((idea) => (
                    <div
                      key={idea.id}
                      className="rounded border border-velvet-700 bg-velvet-900 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-parchment-100">{idea.name}</span>
                        <span className={`font-pixel text-xs ${RARITY_TEXT_CLASS[idea.rarity]}`}>
                          {idea.base_points}
                        </span>
                      </div>
                      <p className="mt-1 text-parchment-300">{idea.short_def}</p>
                      <p className="mt-1 italic text-logic-200">{idea.subtle_tip}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <textarea
              id="argument-box"
              ref={textareaRef}
              rows={3}
              maxLength={1200}
              disabled={isJudging || isEnded}
              value={draft}
              onChange={(e) => onDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  if (!isJudging && !isEnded && draft.trim().length >= 3) {
                    onSubmitArgument();
                  }
                }
              }}
              placeholder="Twist their words, stack contradictory excuses, slip in a Motte-and-Bailey or Kettle Logic... (Ctrl/Cmd + Enter to deliver!)"
              className="mt-2 w-full resize-none rounded border border-mahogany-600 bg-velvet-950 p-2.5 text-sm text-parchment-100 placeholder:text-parchment-300/60 focus:border-brass-300 focus:outline-none disabled:opacity-60"
            />

            {submitError && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded border border-crimson-500 bg-crimson-600/20 px-3 py-2 text-xs text-crimson-300">
                <span>{submitError}</span>
                <button
                  type="button"
                  onClick={onSubmitArgument}
                  className="rounded border border-crimson-300 bg-crimson-600 px-2.5 py-1 font-pixel text-xs text-parchment-100 hover:bg-crimson-500"
                >
                  RETRY
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-parchment-300">
                Shortcut: Ctrl+Enter / Cmd+Enter • Timer auto-pauses while judging
              </span>
              <div className="flex items-center gap-2">
                {isJudging && (
                  <button
                    type="button"
                    onClick={onCancelSubmission}
                    className="rounded border border-crimson-500 bg-velvet-900 px-3 py-2.5 font-pixel text-xs text-crimson-300 hover:bg-crimson-600/20"
                  >
                    CANCEL
                  </button>
                )}
                <button
                  type="button"
                  disabled={isJudging || isEnded || draft.trim().length < 3}
                  onClick={onSubmitArgument}
                  className="rounded border-2 border-brass-300 bg-brass-500 px-5 py-2.5 font-pixel text-xs text-velvet-950 shadow-lg transition hover:bg-brass-400 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isJudging ? 'DELIBERATING...' : 'OBJECTION! HURL FALLACY'}
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right Sidebar: Judge Verdict Breakdown & Turn Log */}
        <aside className="flex min-h-0 flex-col gap-2.5 lg:col-span-4 lg:overflow-y-auto lg:pr-1">
          <section className="shrink-0 rounded border-2 border-mahogany-700 bg-velvet-900 p-3.5 shadow-lg">
            <h2 className="font-pixel text-xs text-brass-300">JUDGE VERDICT</h2>

            {!snapshot.last_breakdown ? (
              <p className="mt-3 text-sm text-parchment-300">
                Deliver your first fallacious rebuttal to see the Judge&apos;s scoring breakdown,
                combo multiplier, and stealth rating here.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {snapshot.last_breakdown.genuine_logic_penalty ? (
                  <div className="rounded border-2 border-crimson-500 bg-crimson-600/20 p-3">
                    <div className="font-pixel text-xs text-crimson-500">
                      GENUINE LOGIC DETECTED! 0 PTS (-5s)
                    </div>
                    <p className="mt-1.5 text-sm text-parchment-100">
                      &ldquo;{snapshot.last_breakdown.judge_quip}&rdquo;
                    </p>
                  </div>
                ) : (
                  <div className="rounded border border-brass-500/80 bg-mahogany-950 p-3">
                    <div className="flex items-baseline justify-between">
                      <span className="font-pixel text-lg text-rarity-mythic">
                        +{snapshot.last_breakdown.total_points} PTS
                      </span>
                      <div className="flex gap-2 font-pixel text-xs">
                        {snapshot.last_breakdown.combo_count >= 2 && (
                          <span className="text-rarity-uncommon">
                            x{snapshot.last_breakdown.combo_multiplier.toFixed(2)} COMBO
                          </span>
                        )}
                        {snapshot.last_breakdown.stealth_bonus_triggered && (
                          <span className="text-logic-400">STEALTH!</span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs italic text-parchment-200">
                      &ldquo;{snapshot.last_breakdown.judge_quip}&rdquo;
                    </p>
                  </div>
                )}

                {snapshot.last_breakdown.items.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-parchment-300">
                      Click any badge to inspect the math:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {snapshot.last_breakdown.items.map((item) => {
                        const active = selectedBadge?.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              soundManager.playUiTick();
                              setSelectedBadge(active ? null : item);
                            }}
                            className={`rounded border px-2.5 py-1.5 text-left transition ${
                              RARITY_BADGE_CLASS[item.rarity]
                            } ${active ? 'ring-2 ring-brass-300' : 'hover:border-brass-300'}`}
                          >
                            <div className="flex items-center gap-1.5 font-pixel text-xs">
                              <span>{item.name}</span>
                              <span>+{item.subtotal_points}</span>
                            </div>
                            <div className="mt-0.5 text-xs text-parchment-200">
                              {RARITY_LABEL[item.rarity]} • Clever {item.cleverness}/10
                              {item.is_new_unlock ? ' • NEW!' : ''}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {selectedBadge && (
                      <div className="rounded border border-brass-400 bg-velvet-950 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-brass-300">{selectedBadge.name}</span>
                          <span className={RARITY_TEXT_CLASS[selectedBadge.rarity]}>
                            {RARITY_LABEL[selectedBadge.rarity]}
                          </span>
                        </div>
                        {selectedBadge.quote && (
                          <p className="mt-1.5 italic text-parchment-200">
                            &ldquo;{selectedBadge.quote}&rdquo;
                          </p>
                        )}
                        <p className="mt-1.5 text-parchment-100">{selectedBadge.explanation}</p>
                        <div className="mt-2 border-t border-velvet-700 pt-2 font-mono text-base text-logic-200">
                          {selectedBadge.base_points} base × {selectedBadge.decay_multiplier}x repeat
                          × {selectedBadge.cleverness_multiplier}x clever
                          {selectedBadge.is_stealth
                            ? ` × ${selectedBadge.stealth_multiplier}x stealth`
                            : ''}
                          {selectedBadge.counted_for_combo && snapshot.last_breakdown.combo_count >= 2
                            ? ` × ${snapshot.last_breakdown.combo_multiplier}x combo`
                            : ''}{' '}
                          ={' '}
                          <span className="text-rarity-mythic">
                            +{selectedBadge.subtotal_points} pts
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Compact Turn History */}
          <section className="flex-1 rounded border border-velvet-700 bg-velvet-900 p-4">
            <h2 className="font-pixel text-xs text-parchment-300">COURT TRANSCRIPT</h2>
            {snapshot.history.length === 0 ? (
              <p className="mt-2 text-xs text-parchment-300">No turns logged yet.</p>
            ) : (
              <div className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1">
                {[...snapshot.history].reverse().map((turn) => (
                  <div
                    key={turn.turn_index}
                    className="rounded border border-velvet-700 bg-velvet-950 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-brass-400">Turn {turn.turn_index}</span>
                      <span
                        className={
                          turn.breakdown.total_points > 0
                            ? 'text-rarity-mythic'
                            : 'text-crimson-500'
                        }
                      >
                        +{turn.breakdown.total_points} pts
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-parchment-200">{turn.player_argument}</p>
                    {turn.breakdown.items.length > 0 && (
                      <div className="mt-1 text-logic-200">
                        {turn.breakdown.items.map((i) => i.name).join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* Victory / Defeat Overlay */}
      {isEnded && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-velvet-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={snapshot.phase === 'victory' ? 'Debate Victory' : 'Debate Defeat'}
        >
          <div className="w-full max-w-lg rounded border-2 border-brass-400 bg-mahogany-950 p-6 shadow-2xl">
            <div className="text-center">
              <div
                className={`font-pixel text-base ${
                  snapshot.phase === 'victory' ? 'text-rarity-mythic' : 'text-crimson-500'
                }`}
              >
                {snapshot.phase === 'victory'
                  ? 'DEBATE WON BY PURE SOPHISTRY!'
                  : 'OUT OF TIME — LOGIC WINS'}
              </div>
              <p className="mt-3 text-sm italic text-parchment-200">
                &ldquo;{snapshot.current_opponent_text}&rdquo;
              </p>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded border border-mahogany-700 bg-velvet-950 p-3 text-center">
              <div>
                <div className="text-xs text-parchment-300">FINAL SCORE</div>
                <div className="mt-1 font-pixel text-sm text-rarity-mythic">{snapshot.score}</div>
              </div>
              <div>
                <div className="text-xs text-parchment-300">TARGET</div>
                <div className="mt-1 font-pixel text-sm text-parchment-100">
                  {snapshot.target_score}
                </div>
              </div>
              <div>
                <div className="text-xs text-parchment-300">TURNS</div>
                <div className="mt-1 font-pixel text-sm text-logic-400">
                  {snapshot.history.length}
                </div>
              </div>
            </div>

            {newUnlocksThisMatch.length > 0 && (
              <div className="mt-4 rounded border border-rarity-uncommon/60 bg-velvet-950 p-3">
                <div className="font-pixel text-xs text-rarity-uncommon">
                  NEW GRIMOIRE UNLOCKS ({newUnlocksThisMatch.length})
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {newUnlocksThisMatch.map((u) => (
                    <span
                      key={u.id}
                      className={`rounded border px-2 py-0.5 text-xs ${RARITY_BADGE_CLASS[u.rarity]}`}
                    >
                      {u.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {snapshot.phase === 'victory' && nextStoryOpponent && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiTick();
                    onNextStoryOpponent(nextStoryOpponent.id);
                  }}
                  className="rounded border-2 border-rarity-mythic bg-brass-500 px-4 py-2.5 font-pixel text-xs text-velvet-950 hover:bg-brass-400"
                >
                  NEXT: {nextStoryOpponent.name.toUpperCase()}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiTick();
                  onRematch();
                }}
                className="rounded border border-brass-400 bg-velvet-900 px-4 py-2.5 font-pixel text-xs text-brass-300 hover:bg-mahogany-800"
              >
                REMATCH
              </button>
              {snapshot.mode === 'free_play' && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiTick();
                    onNewRandomFreePlay();
                  }}
                  className="rounded border border-logic-400 bg-velvet-900 px-4 py-2.5 font-pixel text-xs text-logic-400 hover:bg-velvet-800"
                >
                  NEW RANDOM TOPIC
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiTick();
                  onReturnToMenu();
                }}
                className="rounded border border-velvet-700 bg-velvet-950 px-4 py-2.5 font-pixel text-xs text-parchment-200 hover:border-brass-400"
              >
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
