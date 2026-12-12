import { useEffect, useRef, useState } from 'react';
import { CharacterPortrait } from './CharacterPortrait';

interface DefeatSequenceOverlayProps {
  open: boolean;
  opponentName: string;
  opponentSpriteId: string;
  defeatQuote: string;
  finalScore: number;
  targetScore: number;
  onDone: () => void;
}

export function DefeatSequenceOverlay({
  open,
  opponentName,
  opponentSpriteId,
  defeatQuote,
  finalScore,
  targetScore,
  onDone,
}: DefeatSequenceOverlayProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [canSkip, setCanSkip] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!open) return;
    setCollapsed(false);
    setCanSkip(false);

    const skipGuardId = window.setTimeout(() => setCanSkip(true), 450);
    const collapseId = window.setTimeout(() => setCollapsed(true), 650);
    const doneId = window.setTimeout(() => onDoneRef.current(), 3400);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        onDoneRef.current();
      }
    };
    const attachKeyId = window.setTimeout(() => {
      window.addEventListener('keydown', onKey);
    }, 450);

    return () => {
      window.clearTimeout(skipGuardId);
      window.clearTimeout(collapseId);
      window.clearTimeout(doneId);
      window.clearTimeout(attachKeyId);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 flex max-h-dvh flex-col items-center justify-end bg-gradient-to-t from-velvet-950 via-velvet-950/90 to-transparent px-3 pb-4 pt-8 sm:px-4 sm:pb-6 sm:pt-16"
      role="status"
      aria-live="polite"
      onClick={() => {
        if (canSkip) onDone();
      }}
    >
      <div
        className="flex max-h-full w-full max-w-2xl animate-banner-drop flex-col overflow-hidden rounded-lg border-2 border-brass-400 bg-velvet-950/95 p-3.5 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-velvet-700 pb-2">
          <span className="font-pixel text-xs text-spotlight-300">
            KNOCKOUT! · OPPONENT DEFEATED
          </span>
          <span className="font-mono text-lg font-bold text-paper-200 sm:text-xl">
            {finalScore.toLocaleString()} / {targetScore.toLocaleString()} PTS
          </span>
        </div>

        <div className="mt-3 flex min-h-0 items-center gap-3 overflow-y-auto overscroll-contain sm:mt-3.5 sm:gap-4">
          <div
            className={`shrink-0 rounded border-2 p-1 transition sm:p-1.5 ${
              collapsed
                ? 'border-wax-500 bg-mahogany-950'
                : 'animate-pulse border-spotlight-300 bg-velvet-900'
            }`}
          >
            <CharacterPortrait
              spriteId={opponentSpriteId}
              pose={collapsed ? 'fainted' : 'react'}
              alt={`${opponentName} defeated`}
              sizeClass="h-16 w-16 sm:h-24 sm:w-24"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="font-pixel text-xs text-wax-400">{opponentName.toUpperCase()}</div>
            <p className="mt-1 font-serif text-base font-bold leading-snug text-paper-100 sm:mt-1.5 sm:text-xl">
              &ldquo;I&apos;ve been defeated! {defeatQuote}&rdquo;
            </p>
          </div>
        </div>

        <div className="mt-3 flex shrink-0 justify-end sm:mt-3.5">
          <button
            type="button"
            disabled={!canSkip}
            onClick={onDone}
            className="w-full rounded border border-brass-400 bg-paper-100 px-4 py-2 text-xs font-bold text-ink-950 hover:bg-paper-200 disabled:opacity-50 sm:w-auto sm:py-1.5"
          >
            View Verdict ▸
          </button>
        </div>
      </div>
    </div>
  );
}
