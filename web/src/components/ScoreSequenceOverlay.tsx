import { useEffect, useRef, useState } from 'react';
import type { TurnScoreBreakdown } from '../schemas';
import { RARITY_BADGE_CLASS, RARITY_LABEL } from '../rarityStyles';

interface ScoreSequenceOverlayProps {
  breakdown: TurnScoreBreakdown | null;
  opponentName: string;
  opponentReaction: string | null;
  onDone: () => void;
  onInspectDetails: () => void;
}

export function ScoreSequenceOverlay({
  breakdown,
  opponentName,
  opponentReaction,
  onDone,
  onInspectDetails,
}: ScoreSequenceOverlayProps) {
  const [revealedCount, setRevealedCount] = useState(0);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!breakdown) return;
    setRevealedCount(0);

    const timers: number[] = [];
    const itemCount = breakdown.items.length;
    for (let i = 0; i < itemCount; i += 1) {
      timers.push(window.setTimeout(() => setRevealedCount(i + 1), 130 * (i + 1)));
    }
    const autoCloseDelay = itemCount > 0 ? Math.min(2600, 1200 + itemCount * 300) : 1900;
    timers.push(window.setTimeout(() => onDoneRef.current(), autoCloseDelay));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        onDoneRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      for (const id of timers) window.clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [breakdown]);

  if (!breakdown) return null;

  const isPenalty = breakdown.genuine_logic_penalty;
  const isZero = !isPenalty && breakdown.total_points === 0;

  return (
    <div
      className="fixed inset-0 z-40 flex h-dvh items-center justify-center bg-velvet-950/75 p-3 backdrop-blur-sm sm:p-4"
      role="status"
      aria-live="polite"
      onClick={onDone}
    >
      <div
        className="flex max-h-full w-full max-w-xl flex-col gap-3 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        {opponentReaction && (
          <div className="mx-auto inline-block max-w-md shrink-0 animate-banner-drop rounded-lg border-2 border-paper-400 bg-paper-100 px-4 py-2 text-ink-950 shadow-xl">
            <span className="text-xs font-bold uppercase tracking-wider text-wax-500">
              {opponentName}:{' '}
            </span>
            <span className="font-serif text-sm font-bold italic sm:text-base">
              &ldquo;{opponentReaction}&rdquo;
            </span>
          </div>
        )}

        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {isPenalty ? (
            <div className="animate-stamp-pop rounded border-4 border-wax-400 bg-velvet-950/95 px-5 py-4 shadow-2xl sm:px-6 sm:py-5">
              <div className="font-pixel text-sm text-wax-400 sm:text-lg">
                UNFORTUNATELY CORRECT
              </div>
              <div className="mt-2 font-pixel text-xs text-crimson-300 sm:text-sm">
                0 PTS • SOUND LOGIC PENALTY
              </div>
              <p className="mt-2 text-sm text-paper-200">&ldquo;{breakdown.judge_quip}&rdquo;</p>
            </div>
          ) : isZero ? (
            <div className="animate-stamp-pop rounded border-4 border-paper-400 bg-velvet-950/95 px-5 py-4 shadow-2xl sm:px-6 sm:py-5">
              <div className="font-pixel text-sm text-paper-200 sm:text-base">
                TOO REASONABLE • +0
              </div>
              <p className="mt-2 text-sm text-paper-200">&ldquo;{breakdown.judge_quip}&rdquo;</p>
              <p className="mt-1.5 text-xs text-spotlight-300">
                Bold setup! On their pushback, retreat to a safe motte, shift the goalposts, or
                chain two fallacies.
              </p>
            </div>
          ) : (
            <div className="rounded border-2 border-brass-400 bg-velvet-950/95 px-4 py-4 shadow-2xl sm:px-5">
              <div className="flex flex-wrap justify-center gap-2">
                {breakdown.items.slice(0, Math.max(1, revealedCount)).map((item) => (
                  <div
                    key={item.id}
                    className={`rounded border-2 px-2.5 py-1.5 shadow-lg sm:px-3 ${RARITY_BADGE_CLASS[item.rarity]}`}
                  >
                    <div className="font-pixel text-xs">
                      {item.name.toUpperCase()} +{item.subtotal_points}
                    </div>
                    <div className="mt-0.5 text-xs text-paper-200">
                      {RARITY_LABEL[item.rarity]}
                      {item.is_stealth ? ' • STEALTH ×1.15' : ''}
                      {item.is_new_unlock ? ' • NEW!' : ''}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3.5 flex flex-wrap items-baseline justify-center gap-2.5 sm:mt-4 sm:gap-3">
                {breakdown.combo_count >= 2 && (
                  <span className="font-pixel text-xs text-rarity-uncommon">
                    {breakdown.combo_count}x COMBO (×{breakdown.combo_multiplier.toFixed(2)})
                  </span>
                )}
                <span className="font-pixel text-xl text-spotlight-300 sm:text-2xl">
                  +{breakdown.total_points} PTS
                </span>
              </div>

              <p className="mt-2 text-sm italic text-paper-200">
                &ldquo;{breakdown.judge_quip}&rdquo;
              </p>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onInspectDetails}
            className="rounded border border-brass-400 bg-velvet-950/90 px-3 py-2 text-xs font-semibold text-brass-300 hover:bg-mahogany-900"
          >
            Inspect Score Math
          </button>
          <button
            type="button"
            onClick={onDone}
            className="rounded border border-paper-300 bg-paper-100 px-4 py-2 text-xs font-bold text-ink-950 hover:bg-paper-200"
          >
            Continue<span className="hidden sm:inline"> (Space)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
