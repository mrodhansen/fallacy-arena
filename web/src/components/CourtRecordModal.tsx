import { useEffect, useRef, useState } from 'react';
import type { TranscriptTurn } from '../schemas';
import { RARITY_BADGE_CLASS, RARITY_LABEL } from '../rarityStyles';

interface CourtRecordModalProps {
  open: boolean;
  opponentName: string;
  question: string;
  history: TranscriptTurn[];
  onClose: () => void;
}

export function CourtRecordModal({
  open,
  opponentName,
  question,
  history,
  onClose,
}: CourtRecordModalProps) {
  const [expandedTurn, setExpandedTurn] = useState<number | null>(null);
  const historyRef = useRef(history);
  historyRef.current = history;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const current = historyRef.current;
    setExpandedTurn(current[current.length - 1]?.turn_index ?? null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex h-dvh items-center justify-center bg-velvet-950/85 p-2.5 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Court Stenographer Record"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded border-2 border-paper-400 bg-paper-100 text-ink-950 shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b-2 border-paper-300 bg-paper-200 px-4 py-3 sm:items-center sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <div className="font-pixel text-xs text-wax-700">COURT STENOGRAPHER&apos;S RECORD</div>
            <h2 className="mt-1 font-serif text-base font-bold leading-snug text-ink-950 sm:text-lg">
              {question}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded border border-paper-400 bg-paper-100 px-3 py-1.5 font-pixel text-xs text-ink-950 hover:bg-paper-300"
          >
            CLOSE
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3.5 sm:space-y-4 sm:p-5">
          {history.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-600">
              No arguments have been entered into the record yet.
            </p>
          ) : (
            history.map((turn) => {
              const isExpanded = expandedTurn === turn.turn_index;
              return (
                <div
                  key={turn.turn_index}
                  className="rounded border border-paper-300 bg-paper-200/60 p-3.5 sm:p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-pixel text-xs text-ink-800">TURN {turn.turn_index}</span>
                    <button
                      type="button"
                      onClick={() => setExpandedTurn(isExpanded ? null : turn.turn_index)}
                      className="rounded border border-brass-500 bg-velvet-950 px-2.5 py-1 text-xs font-bold text-spotlight-300 hover:bg-mahogany-900"
                    >
                      {turn.breakdown.genuine_logic_penalty
                        ? '0 pts (sound logic penalty)'
                        : `+${turn.breakdown.total_points} pts · ${turn.breakdown.items.length} fallacies`}{' '}
                      {isExpanded ? '▾' : '▸'}
                    </button>
                  </div>

                  <div className="mt-2.5 space-y-2 text-sm">
                    <div>
                      <span className="font-bold text-wax-700">{opponentName}: </span>
                      <span className="text-ink-950">&ldquo;{turn.opponent_spiel}&rdquo;</span>
                    </div>
                    <div>
                      <span className="font-bold text-ink-800">You: </span>
                      <span className="text-ink-950">&ldquo;{turn.player_argument}&rdquo;</span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 space-y-2 border-t border-paper-300 pt-3">
                      <p className="text-xs italic text-ink-600">
                        Judge: &ldquo;{turn.breakdown.judge_quip}&rdquo;
                      </p>
                      {turn.breakdown.items.map((item) => (
                        <div
                          key={item.id}
                          className="rounded border border-velvet-700 bg-velvet-950 p-3 text-xs text-paper-100"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`rounded border px-2 py-0.5 font-pixel text-xs ${RARITY_BADGE_CLASS[item.rarity]}`}
                            >
                              {item.name} • {RARITY_LABEL[item.rarity]}
                            </span>
                            <span className="font-pixel text-xs text-spotlight-300">
                              +{item.subtotal_points} PTS
                            </span>
                          </div>
                          {item.quote && (
                            <p className="mt-1.5 italic text-paper-200">
                              &ldquo;{item.quote}&rdquo;
                            </p>
                          )}
                          <p className="mt-1 text-paper-100">{item.explanation}</p>
                          <div className="mt-1.5 font-mono text-base text-logic-200">
                            {item.base_points} base × {item.decay_multiplier}x repeat ×{' '}
                            {item.cleverness_multiplier}x clever ({item.cleverness}/10)
                            {item.is_stealth ? ` × ${item.stealth_multiplier}x stealth` : ''}
                            {item.counted_for_combo && turn.breakdown.combo_count >= 2
                              ? ` × ${turn.breakdown.combo_multiplier}x combo`
                              : ''}{' '}
                            = +{item.subtotal_points} pts
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
