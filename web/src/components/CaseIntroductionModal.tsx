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
      className="fixed inset-0 z-50 flex items-center justify-center bg-velvet-950/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Case Brief"
    >
      <div className="relative w-full max-w-2xl animate-banner-drop rounded border-2 border-paper-400 bg-paper-100 p-6 text-ink-950 shadow-2xl sm:p-8">
        <img
          src={assetUrl('ui/wax_seal.png')}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rotate-6 pixelated drop-shadow-lg"
        />

        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex flex-col items-center rounded border border-paper-300 bg-velvet-950 p-3 shadow-inner">
            <CharacterPortrait
              spriteId={opponentSpriteId}
              pose="argue"
              alt={opponentName}
              sizeClass="h-28 w-28"
            />
            <span className="mt-1 font-pixel text-xs text-brass-300">{opponentTitle}</span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="font-pixel text-xs tracking-wider text-wax-500">{caseNumberLabel}</div>
            <h2 className="mt-1 font-serif text-2xl font-bold text-ink-950">{opponentName}</h2>
            <p className="text-sm text-ink-600">{venue}</p>

            <div className="mt-4 border-y border-paper-300 py-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-600">
                The Debate Question
              </div>
              <p className="mt-1 font-serif text-xl font-bold leading-snug text-ink-950 sm:text-2xl">
                {question}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded border border-paper-300 bg-paper-200/80 p-3">
            <div className="text-xs font-bold uppercase tracking-wider text-wax-700">
              Their Position
            </div>
            <p className="mt-1 text-sm font-medium text-ink-950">{opponentPosition}</p>
          </div>
          <div className="rounded border border-brass-500 bg-spotlight-100/70 p-3">
            <div className="text-xs font-bold uppercase tracking-wider text-ink-800">
              Your Position
            </div>
            <p className="mt-1 text-sm font-semibold text-ink-950">{playerPosition}</p>
          </div>
        </div>

        {showFirstMatchGuide && (
          <div className="mt-4 rounded border border-paper-400 bg-velvet-950 px-4 py-3 text-paper-100">
            <div className="text-sm font-bold text-spotlight-300">
              Your job is to argue badly.
            </div>
            <p className="mt-1 text-xs leading-relaxed text-paper-200">
              Insult your opponent, invent absurd consequences, or twist their words. The Judge
              rewards logical fallacies and penalizes sensible logic!
            </p>
            <p className="mt-1.5 text-xs italic text-logic-200">
              Example: &ldquo;Only someone who hates joy would say that!&rdquo;
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-2xl font-bold text-ink-800">
            Goal: {targetScore.toLocaleString()} pts
            {roundsCount && exchangesPerRound
              ? ` · ${roundsCount} Rounds (${exchangesPerRound}x back-and-forth)`
              : ' · No time limit'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded border border-paper-400 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-paper-200"
            >
              Back
            </button>
            <button
              type="button"
              onClick={onBegin}
              className="rounded border-2 border-brass-400 bg-wax-500 px-6 py-2.5 font-pixel text-xs text-paper-100 shadow-lg transition hover:-translate-y-0.5 hover:bg-wax-400 active:translate-y-0"
            >
              BEGIN DEBATE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
