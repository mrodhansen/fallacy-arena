import { useEffect, useMemo, useRef, useState } from 'react';
import type { FallacyArenaWasm } from '../wasm-pkg/fallacy_wasm';
import type { FallacyEntry, MatchStateSnapshot } from '../schemas';
import { StageCanvas } from './StageCanvas';
import { CharacterPortrait } from './CharacterPortrait';
import { soundManager } from '../audio';
import { assetUrl } from '../assetUrl';

interface DebateArenaViewProps {
  wasm: FallacyArenaWasm;
  snapshot: MatchStateSnapshot;
  fallacies: FallacyEntry[];
  muted: boolean;
  submitError: string | null;
  draft: string;
  overlayBlocking: boolean;
  onDraftChange: (value: string) => void;
  onSnapshotSync: (next: MatchStateSnapshot) => void;
  onSubmitArgument: () => void;
  onCancelSubmission: () => void;
  onOpenGrimoire: (fallacyId?: string | null) => void;
  onOpenRecord: () => void;
  onToggleMute: () => void;
  onReturnToMenu: () => void;
}

const UNDISCOVERED_TACTIC_HINTS: readonly [string, ...string[]] = [
  'Attack your opponent’s taste, character, or motives instead of answering their point.',
  'Predict a wild chain reaction where agreeing with them ends in total disaster.',
  'Exaggerate their mild claim into an absurd extreme, then knock that down instead.',
  'Force a fake all-or-nothing choice between two ridiculous extremes.',
  'Cite an irrelevant celebrity, ancient tradition, or claim that everyone already agrees with you.',
  'Pivot dramatically to a sentimental story that ignores the actual question.',
  'Accuse your opponent of hypocrisy instead of defending your own position.',
  'Stack two excuses that completely contradict each other and act confident about both.',
];

export function DebateArenaView({
  wasm,
  snapshot,
  fallacies,
  muted,
  submitError,
  draft,
  overlayBlocking,
  onDraftChange,
  onSnapshotSync,
  onSubmitArgument,
  onCancelSubmission,
  onOpenGrimoire,
  onOpenRecord,
  onToggleMute,
  onReturnToMenu,
}: DebateArenaViewProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [hintOpen, setHintOpen] = useState(false);
  const [hintOffset, setHintOffset] = useState(0);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Auto-focus legal stationery textarea on desktop only (avoid popping up virtual keyboard / scrolling past question on mobile)
  useEffect(() => {
    if (isDesktop && snapshot.phase === 'active' && !overlayBlocking && !pauseMenuOpen) {
      textareaRef.current?.focus();
    }
  }, [isDesktop, snapshot.phase, snapshot.round_index, overlayBlocking, pauseMenuOpen]);

  // Reset hint when round advances
  useEffect(() => {
    setHintOpen(false);
    setHintOffset(0);
  }, [snapshot.round_index]);

  const unlockedSet = useMemo(
    () => new Set(snapshot.progress.unlocked_fallacies),
    [snapshot.progress.unlocked_fallacies],
  );

  const activeHint = useMemo<
    | { status: 'discovered'; fallacy: FallacyEntry; prompt: string }
    | { status: 'undiscovered'; prompt: string }
    | null
  >(() => {
    // Offset 0 prefers the authored contextual hint for this exact Story round!
    if (hintOffset === 0 && snapshot.round_hint_fallacy_id && snapshot.round_hint_prompt) {
      const entry = fallacies.find((f) => f.id === snapshot.round_hint_fallacy_id);
      if (entry) {
        if (unlockedSet.has(entry.id)) {
          return {
            status: 'discovered',
            fallacy: entry,
            prompt: snapshot.round_hint_prompt,
          };
        }
        return {
          status: 'undiscovered',
          prompt: snapshot.round_hint_prompt,
        };
      }
    }
    const used = new Set(
      snapshot.history.flatMap((t) => t.breakdown.items.map((i) => i.id)),
    );
    const pool = fallacies.filter((f) => !used.has(f.id));
    const list = pool.length > 0 ? pool : fallacies;
    const picked = list[(snapshot.round_index * 5 + hintOffset * 11) % list.length];
    if (!picked) return null;
    if (unlockedSet.has(picked.id)) {
      return {
        status: 'discovered',
        fallacy: picked,
        prompt: picked.subtle_tip,
      };
    }
    const fallbackPrompt =
      UNDISCOVERED_TACTIC_HINTS[
        (snapshot.round_index * 3 + hintOffset) % UNDISCOVERED_TACTIC_HINTS.length
      ] ?? UNDISCOVERED_TACTIC_HINTS[0];
    return {
      status: 'undiscovered',
      prompt: fallbackPrompt,
    };
  }, [
    fallacies,
    unlockedSet,
    snapshot.round_hint_fallacy_id,
    snapshot.round_hint_prompt,
    snapshot.history,
    snapshot.round_index,
    hintOffset,
  ]);

  const scorePct = Math.min(
    100,
    Math.max(0, Math.round((snapshot.score / Math.max(1, snapshot.target_score)) * 100)),
  );
  const isJudging = snapshot.phase === 'judging';
  const isEnded = snapshot.phase === 'victory' || snapshot.phase === 'defeat';
  const isPlayerClaimOpening =
    snapshot.mode === 'story' &&
    snapshot.round_lead === 'player' &&
    snapshot.exchange_in_round === 1;
  const isInRoundBackAndForth =
    snapshot.mode === 'story' && snapshot.exchange_in_round > 1;
  const lastTurn = snapshot.history[snapshot.history.length - 1] ?? null;

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-velvet-950 text-paper-100 lg:h-dvh lg:overflow-hidden">
      {/* Desktop full-bleed theatrical courtroom backdrop with wide curtains framing OUTSIDE the podiums */}
      {isDesktop && (
        <div className="pointer-events-none fixed inset-0 z-0 flex items-start justify-center overflow-hidden">
          <div className="relative flex h-full w-full max-w-7xl justify-center">
            <StageCanvas
              wasm={wasm}
              onSnapshotSync={onSnapshotSync}
              className="h-auto max-h-arena w-auto max-w-4xl object-contain"
            />
            <img
              src={assetUrl('ui/curtain_wings.png')}
              alt=""
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-auto max-h-arena w-full object-fill pixelated"
            />
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-velvet-950 via-velvet-950/90 to-transparent" />
          </div>
        </div>
      )}

      {/* Main Single-Column Vertical Reading Flow */}
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-1 flex-col gap-3 px-3 pb-3 pt-2.5 sm:px-5 lg:h-dvh lg:justify-between lg:gap-0 lg:pb-2">
        {/* TOP FLOATING DIEGETIC HUD: Score | Hanging Question Proclamation | Pocket Watch */}
        <header className="grid shrink-0 grid-cols-12 items-start gap-2 sm:gap-3">
          {/* Left: Mechanical Score Counter */}
          <div className="col-span-5 sm:col-span-3">
            <div className="rounded border border-brass-500/70 bg-velvet-950/90 px-3 py-1.5 shadow-lg">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-bold leading-none text-spotlight-300 sm:text-3xl">
                  {snapshot.score.toLocaleString()}
                </span>
                <span className="font-mono text-lg leading-none text-paper-300">
                  / {snapshot.target_score.toLocaleString()}
                </span>
              </div>
              <svg
                viewBox="0 0 100 6"
                preserveAspectRatio="none"
                className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-velvet-800"
                aria-label={`Score ${snapshot.score} of ${snapshot.target_score}`}
              >
                <rect x="0" y="0" width={scorePct} height="6" className="fill-spotlight-300" />
              </svg>
            </div>

            {lastTurn && (
              <button
                type="button"
                onClick={() => {
                  soundManager.playUiTick();
                  onOpenRecord();
                }}
                className="mt-1 inline-flex items-center gap-1.5 rounded border border-brass-500/60 bg-velvet-950/90 px-2.5 py-0.5 text-xs font-semibold text-spotlight-300 hover:border-brass-300 hover:bg-mahogany-950"
              >
                <span>
                  Last turn{' '}
                  {lastTurn.breakdown.genuine_logic_penalty
                    ? '0 (logic penalty)'
                    : `+${lastTurn.breakdown.total_points}`}
                </span>
                <span aria-hidden="true">▸</span>
              </button>
            )}
          </div>

          {/* Center: Hanging Proclamation — THE DEBATE QUESTION */}
          <div className="order-3 col-span-12 sm:order-2 sm:col-span-6">
            <div className="rounded border-2 border-paper-400 bg-paper-100/95 px-4 py-2 text-center text-ink-950 shadow-2xl">
              <h1 className="font-serif text-lg font-bold leading-snug text-ink-950 sm:text-2xl">
                {snapshot.question}
              </h1>
            </div>
          </div>

          {/* Right: Structured Round & Exchange Counter + Quiet Menu */}
          <div className="order-2 col-span-7 flex min-w-0 items-center justify-end gap-2 sm:order-3 sm:col-span-3">
            <div className="min-w-0 rounded border border-brass-500/70 bg-velvet-950/90 px-2.5 py-1.5 text-right shadow-lg sm:px-3">
              {snapshot.mode === 'story' ? (
                <>
                  <div className="font-pixel text-xs text-spotlight-300">
                    ROUND {snapshot.round_number}/{snapshot.total_rounds}
                  </div>
                  <div className="mt-0.5 text-xs leading-tight text-paper-300">
                    Exchange {snapshot.exchange_in_round}/{snapshot.exchanges_per_round} ·{' '}
                    {snapshot.round_lead === 'player' ? 'Your Claim' : 'Opponent Point'}
                  </div>
                </>
              ) : (
                <>
                  <div className="font-pixel text-xs text-spotlight-300">
                    TURN {snapshot.round_index + 1}
                  </div>
                  <div className="mt-0.5 text-xs text-paper-300">Open Back-and-Forth</div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                soundManager.playUiTick();
                setPauseMenuOpen((v) => !v);
              }}
              aria-label="Court menu"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-brass-500/70 bg-velvet-950/90 font-pixel text-sm text-paper-100 shadow hover:border-brass-300"
            >
              ☰
            </button>
          </div>
        </header>

        {/* Mobile/Tablet in-flow Stage (zero dead gap, single StageCanvas instance!) */}
        {!isDesktop && (
          <div className="relative overflow-hidden rounded border border-brass-500/60 bg-velvet-950">
            <StageCanvas wasm={wasm} onSnapshotSync={onSnapshotSync} className="w-full" />
            {isJudging && (
              <div className="absolute inset-0 flex items-center justify-center bg-velvet-950/50">
                <div className="animate-pulse rounded border border-brass-400 bg-velvet-950/95 px-4 py-2">
                  <span className="font-serif text-sm italic text-spotlight-300">
                    The judge is deliberating…
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Desktop Open Theatrical Courtroom Breathing Space (shows both debaters unobstructed!) */}
        {isDesktop && (
          <div className="relative flex min-h-40 flex-1 items-center justify-center">
            {isJudging && (
              <div className="animate-pulse rounded border border-brass-400 bg-velvet-950/95 px-4 py-2 text-center shadow-xl">
                <span className="font-serif text-base italic text-spotlight-300">
                  The judge is deliberating…
                </span>
              </div>
            )}
          </div>
        )}

        {/* Lower Performance Stack: RPG Character Dialogue Window + Foreground Walnut Lawyer's Desk */}
        <div
          className={`mx-auto flex w-full max-w-4xl shrink-0 flex-col gap-2 ${
            isEnded ? 'pointer-events-none invisible' : ''
          }`}
        >
          {/* WIDE CHARACTER DIALOGUE WINDOW — ZERO INTERNAL SCROLLBAR */}
          <section
            aria-label="Opponent argument"
            className="relative mt-2 rounded-md border-2 border-brass-500/80 bg-velvet-950/95 px-4 py-3 shadow-2xl sm:px-5 sm:py-3.5 lg:mt-0"
          >
            <div className="absolute -top-3.5 left-4 rounded border border-brass-400 bg-mahogany-900 px-3 py-0.5 font-pixel text-xs text-spotlight-300 shadow">
              {snapshot.opponent_name.toUpperCase()}
            </div>

            <div className="mt-1 flex items-center gap-3.5 sm:gap-4">
              <div className="hidden shrink-0 rounded border border-mahogany-700 bg-velvet-900 p-1 sm:block">
                <CharacterPortrait
                  spriteId={snapshot.opponent_sprite_id}
                  pose={snapshot.opponent_pose}
                  alt={snapshot.opponent_name}
                  sizeClass="h-20 w-20"
                />
              </div>

              <p className="font-sans text-base font-medium leading-snug text-paper-100 sm:text-xl">
                &ldquo;{snapshot.current_opponent_text}&rdquo;
              </p>
            </div>
          </section>

          {/* FOREGROUND WALNUT LAWYER'S DESK + CREAM LEGAL STATIONERY */}
          <section className="relative overflow-hidden rounded-t-lg border-2 border-b-0 border-mahogany-600 bg-mahogany-950 px-3 pb-3 pt-2.5 shadow-2xl sm:px-6 sm:pb-3.5">
            <img
              src={assetUrl('ui/lawyer_desk.png')}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 pixelated"
            />

            <div className="relative z-10">
              {/* Crystal-clear Player Position Prompt */}
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-spotlight-300">
                  {isPlayerClaimOpening ? (
                    <>
                      <span className="font-pixel text-xs text-logic-200">
                        ROUND {snapshot.round_number} · STAKE YOUR CLAIM ·{' '}
                      </span>
                      {snapshot.player_position}
                    </>
                  ) : isInRoundBackAndForth ? (
                    <>
                      <span className="font-pixel text-xs text-paper-200">
                        BACK-AND-FORTH ({snapshot.exchange_in_round}/{snapshot.exchanges_per_round})
                        ·{' '}
                      </span>
                      Rebut {snapshot.opponent_name} (retreat to a safe motte, shift goalposts, or
                      stack fallacies)
                    </>
                  ) : (
                    <>
                      <span className="font-pixel text-xs text-paper-200">YOUR TURN · </span>
                      {snapshot.player_position}
                    </>
                  )}
                </div>
                {draft.length >= 900 && (
                  <span className="text-xs font-semibold text-paper-200">
                    {draft.length} / 1200
                  </span>
                )}
              </div>

              {/* Contextual Single Hint Slip */}
              {hintOpen && activeHint && (
                <div className="mb-2 rounded border border-paper-400 bg-paper-200 px-3.5 py-2 text-ink-950 shadow-lg">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-wax-700">
                      {activeHint.status === 'discovered'
                        ? `Try ${activeHint.fallacy.name} (${activeHint.fallacy.base_points} pts)`
                        : 'Courtroom Hint · Undiscovered Fallacy'}
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playUiTick();
                          setHintOffset((n) => n + 1);
                        }}
                        className="font-semibold text-ink-800 underline hover:text-wax-700"
                      >
                        Another hint
                      </button>
                      {activeHint.status === 'discovered' && (
                        <button
                          type="button"
                          onClick={() => {
                            soundManager.playUiTick();
                            onOpenGrimoire(activeHint.fallacy.id);
                          }}
                          className="font-semibold text-ink-800 underline hover:text-wax-700"
                        >
                          View in Law Book
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setHintOpen(false)}
                        className="font-bold text-ink-600 hover:text-ink-950"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-800">{activeHint.prompt}</p>
                </div>
              )}

              {/* Warm Sheet of Legal Stationery */}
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
                placeholder="Make your argument…"
                className="w-full resize-none rounded border-2 border-paper-400 bg-paper-100 px-3.5 py-2 font-sans text-base text-ink-950 shadow-inner placeholder:text-ink-600 focus:border-wax-500 focus:outline-none disabled:opacity-65 sm:text-lg"
              />

              {submitError && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-wax-400 bg-wax-700/90 px-3 py-1.5 text-xs text-paper-100">
                  <span>{submitError}</span>
                  <button
                    type="button"
                    onClick={onSubmitArgument}
                    className="rounded border border-paper-200 bg-paper-100 px-2.5 py-0.5 font-bold text-ink-950 hover:bg-paper-200"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Tactile Desk Controls */}
              <div className="mt-2.5 flex flex-col-reverse gap-2 sm:mt-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiTick();
                      setHintOpen((v) => !v);
                    }}
                    className="flex-1 rounded border border-paper-400/70 bg-velvet-950/90 px-3 py-2 text-xs font-semibold text-paper-100 hover:border-spotlight-300 sm:flex-none"
                  >
                    {hintOpen ? 'Hide Hint' : 'Get a Hint'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playUiTick();
                      onOpenGrimoire(null);
                    }}
                    className="flex-1 rounded border border-paper-400/70 bg-velvet-950/90 px-3 py-2 text-xs font-semibold text-spotlight-300 hover:border-spotlight-300 sm:flex-none"
                  >
                    Law Book ({snapshot.progress.unlocked_fallacies.length}/{fallacies.length})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {isJudging && (
                    <button
                      type="button"
                      onClick={onCancelSubmission}
                      className="rounded border border-paper-300 bg-velvet-950/90 px-3 py-2.5 text-xs font-semibold text-paper-200 hover:border-wax-400 sm:py-2"
                    >
                      Cancel
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isJudging || isEnded || draft.trim().length < 3}
                    onClick={onSubmitArgument}
                    className="w-full rounded border-2 border-brass-300 bg-wax-500 px-6 py-2.5 font-pixel text-xs text-paper-100 shadow-xl transition hover:-translate-y-0.5 hover:bg-wax-400 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                  >
                    {isJudging
                      ? 'JUDGING…'
                      : isPlayerClaimOpening
                        ? 'STAKE CLAIM!'
                        : 'OBJECTION!'}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Compact Pause / Utility Dropdown Menu */}
      {pauseMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex h-dvh items-start justify-end overflow-y-auto bg-velvet-950/60 p-4 pt-16"
          onClick={() => setPauseMenuOpen(false)}
        >
          <div
            className="w-56 space-y-1.5 rounded border-2 border-brass-500 bg-velvet-950 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-velvet-700 pb-2 text-xs text-paper-300">
              {snapshot.venue} · Turn {snapshot.round_index + 1}
            </div>
            <button
              type="button"
              onClick={() => {
                setPauseMenuOpen(false);
                onOpenRecord();
              }}
              className="w-full rounded px-3 py-2 text-left text-sm font-medium text-paper-100 hover:bg-mahogany-900"
            >
              Court Record ({snapshot.history.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setPauseMenuOpen(false);
                onOpenGrimoire(null);
              }}
              className="w-full rounded px-3 py-2 text-left text-sm font-medium text-paper-100 hover:bg-mahogany-900"
            >
              Open Law Book
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="w-full rounded px-3 py-2 text-left text-sm font-medium text-paper-100 hover:bg-mahogany-900"
            >
              Sound: {muted ? 'Off' : 'On'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPauseMenuOpen(false);
                onReturnToMenu();
              }}
              className="w-full rounded px-3 py-2 text-left text-sm font-semibold text-wax-400 hover:bg-wax-700/30"
            >
              Leave Court
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
