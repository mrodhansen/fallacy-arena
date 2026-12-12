import { useEffect } from 'react';
import { CharacterPortrait } from './CharacterPortrait';
import { assetUrl } from '../assetUrl';

interface CaseIntroductionModalProps {
  open: boolean;
  caseNumberLabel: string;
  opponentName: string;
  opponentTitle: string;
  opponentSpriteId: string;
  venue: string;
  question: string;
  opponentPosition: string;
  playerPosition: string;
  targetScore: number;
  roundsCount?: number;
  exchangesPerRound?: number;
  showFirstMatchGuide: boolean;
  onBegin: () => void;
  onCancel: () => void;
}

export function CaseIntroductionModal({
  open,
  caseNumberLabel,
  opponentName,
  opponentTitle,
  opponentSpriteId,
  venue,
  question,
  opponentPosition,
  playerPosition,
  targetScore,
  roundsCount,
  exchangesPerRound,
  showFirstMatchGuide,
  onBegin,
  onCancel,
}: CaseIntroductionModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onBegin();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onBegin, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex h-dvh items-center justify-center bg-velvet-950/85 p-2.5 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Case Brief"
    >
      <div className="relative flex max-h-full w-full max-w-2xl animate-banner-drop flex-col overflow-hidden rounded border-2 border-paper-400 bg-paper-100 text-ink-950 shadow-2xl">
        <img
          src={assetUrl('ui/wax_seal.png')}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-2 z-10 h-11 w-11 rotate-6 pixelated drop-shadow-lg sm:right-3 sm:top-3 sm:h-14 sm:w-14"
        />

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <div className="flex items-center gap-3 pr-11 sm:gap-5 sm:pr-14">
            <div className="flex shrink-0 flex-col items-center rounded border border-paper-300 bg-velvet-950 p-2 shadow-inner sm:p-3">
              <CharacterPortrait
                spriteId={opponentSpriteId}
                pose="argue"
                alt={opponentName}
                sizeClass="h-16 w-16 sm:h-28 sm:w-28"
              />
              <span className="mt-1 hidden text-center font-pixel text-xs text-brass-300 sm:block">
                {opponentTitle}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="font-pixel text-xs tracking-wider text-wax-500">
                {caseNumberLabel}
              </div>
              <h2 className="mt-0.5 font-serif text-xl font-bold text-ink-950 sm:mt-1 sm:text-2xl">
                {opponentName}
              </h2>
              <p className="text-xs text-ink-600 sm:text-sm">{venue}</p>
            </div>
          </div>

          <div className="mt-3.5 border-y border-paper-300 py-2.5 sm:mt-4 sm:py-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-600">
              The Debate Question
            </div>
            <p className="mt-1 font-serif text-lg font-bold leading-snug text-ink-950 sm:text-2xl">
              {question}
            </p>
          </div>

          <div className="mt-3.5 grid gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-3">
            <div className="rounded border border-paper-300 bg-paper-200/80 p-2.5 sm:p-3">
              <div className="text-xs font-bold uppercase tracking-wider text-wax-700">
                Their Position
              </div>
              <p className="mt-1 text-xs font-medium text-ink-950 sm:text-sm">{opponentPosition}</p>
            </div>
            <div className="rounded border border-brass-500 bg-spotlight-100/70 p-2.5 sm:p-3">
              <div className="text-xs font-bold uppercase tracking-wider text-ink-800">
                Your Position
              </div>
              <p className="mt-1 text-xs font-semibold text-ink-950 sm:text-sm">{playerPosition}</p>
            </div>
          </div>

          {showFirstMatchGuide && (
            <div className="mt-3.5 rounded border border-paper-400 bg-velvet-950 px-3.5 py-2.5 text-paper-100 sm:mt-4 sm:px-4 sm:py-3">
              <div className="text-xs font-bold text-spotlight-300 sm:text-sm">
                Your job is to argue badly.
              </div>
              <p className="mt-1 text-xs leading-relaxed text-paper-200">
                Insult your opponent, invent absurd consequences, or twist their words. The Judge
                rewards logical fallacies and penalizes sensible logic!
              </p>
              <p className="mt-1 text-xs italic text-logic-200 sm:mt-1.5">
                Example: &ldquo;Only someone who hates joy would say that!&rdquo;
              </p>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 border-t-2 border-paper-300 bg-paper-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-4">
          <div className="font-mono text-lg font-bold leading-tight text-ink-800 sm:text-2xl">
            Goal: {targetScore.toLocaleString()} pts
            {roundsCount && exchangesPerRound
              ? ` · ${roundsCount} Rounds (${exchangesPerRound}x back-and-forth)`
              : ' · No time limit'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded border border-paper-400 bg-paper-100 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-paper-300"
            >
              Back
            </button>
            <button
              type="button"
              onClick={onBegin}
              className="flex-1 rounded border-2 border-brass-400 bg-wax-500 px-5 py-2.5 font-pixel text-xs text-paper-100 shadow-lg transition hover:-translate-y-0.5 hover:bg-wax-400 active:translate-y-0 sm:flex-none sm:px-6"
            >
              BEGIN DEBATE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
