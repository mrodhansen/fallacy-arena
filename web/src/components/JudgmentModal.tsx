import type { MatchStateSnapshot, ScoredFallacy, StoryOpponent } from '../schemas';
import { RARITY_BADGE_CLASS } from '../rarityStyles';
import { assetUrl } from '../assetUrl';
import { CharacterPortrait } from './CharacterPortrait';

interface JudgmentModalProps {
  open: boolean;
  snapshot: MatchStateSnapshot;
  nextStoryOpponent: StoryOpponent | null;
  newUnlocks: ScoredFallacy[];
  onNextStoryOpponent: (nextId: string) => void;
  onRematch: () => void;
  onNewRandomFreePlay: () => void;
  onOpenRecord: () => void;
  onReturnToMenu: () => void;
}

export function JudgmentModal({
  open,
  snapshot,
  nextStoryOpponent,
  newUnlocks,
  onNextStoryOpponent,
  onRematch,
  onNewRandomFreePlay,
  onOpenRecord,
  onReturnToMenu,
}: JudgmentModalProps) {
  if (!open || (snapshot.phase !== 'victory' && snapshot.phase !== 'defeat')) return null;

  const isVictory = snapshot.phase === 'victory';
  const totalFallacies = snapshot.history.reduce((acc, t) => acc + t.breakdown.items.length, 0);
  const bestTurn = [...snapshot.history].sort(
    (a, b) => b.breakdown.total_points - a.breakdown.total_points,
  )[0];
  const pointsShort = Math.max(0, snapshot.target_score - snapshot.score);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-velvet-950/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Case Dismissed Victory' : 'Final Round Concluded'}
    >
      <div className="relative w-full max-w-xl animate-banner-drop rounded border-2 border-paper-400 bg-paper-100 p-6 text-ink-950 shadow-2xl sm:p-8">
        <img
          src={assetUrl('ui/wax_seal.png')}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 -rotate-6 pixelated drop-shadow-lg"
        />

        <div className="flex items-center gap-4">
          <div className="rounded border border-paper-300 bg-velvet-950 p-2">
            <CharacterPortrait
              spriteId={snapshot.opponent_sprite_id}
              pose={isVictory ? 'fainted' : 'argue'}
              alt={snapshot.opponent_name}
              sizeClass="h-20 w-20"
            />
          </div>
          <div>
            <div
              className={`font-pixel text-xs ${isVictory ? 'text-wax-500' : 'text-crimson-600'}`}
            >
              {isVictory ? 'CASE DISMISSED' : 'FINAL ROUND CONCLUDED'}
            </div>
            <h2 className="mt-1 font-serif text-2xl font-bold text-ink-950">
              {isVictory
                ? `${snapshot.opponent_name} Has Been Defeated`
                : `${snapshot.opponent_name} Held the Floor`}
            </h2>
            <p className="mt-1 text-sm italic text-ink-600">
              &ldquo;{snapshot.current_opponent_text}&rdquo;
            </p>
          </div>
        </div>

        <div className="mt-5 rounded border border-paper-300 bg-paper-200/75 p-4 text-center">
          <div className="font-mono text-4xl font-bold text-ink-950">
            {snapshot.score.toLocaleString()}{' '}
            <span className="text-2xl text-ink-600">/ {snapshot.target_score.toLocaleString()}</span>
          </div>
          <div className="mt-1 text-sm text-ink-800">
            {isVictory
              ? `${totalFallacies} fallacies landed · ${newUnlocks.length} new Law Book discoveries`
              : `Finished all ${snapshot.total_rounds} rounds ${pointsShort.toLocaleString()} points short. Try chaining multiple fallacies or baiting a multi-turn retreat!`}
          </div>
        </div>

        {isVictory && bestTurn && bestTurn.breakdown.total_points > 0 && (
          <div className="mt-4 rounded border border-paper-300 bg-paper-200/40 px-4 py-3 text-sm">
            <div className="text-xs font-bold uppercase tracking-wider text-ink-600">
              Best Argument (+{bestTurn.breakdown.total_points} pts)
            </div>
            <p className="mt-1 italic text-ink-950">&ldquo;{bestTurn.player_argument}&rdquo;</p>
          </div>
        )}

        {newUnlocks.length > 0 && (
          <div className="mt-4">
            <div className="text-xs font-bold uppercase tracking-wider text-ink-600">
              New Discoveries
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {newUnlocks.map((u) => (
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

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {isVictory && nextStoryOpponent && (
            <button
              type="button"
              onClick={() => onNextStoryOpponent(nextStoryOpponent.id)}
              className="rounded border-2 border-brass-400 bg-wax-500 px-5 py-2.5 font-pixel text-xs text-paper-100 shadow-lg hover:bg-wax-400"
            >
              NEXT CASE: {nextStoryOpponent.name.toUpperCase()}
            </button>
          )}
          <button
            type="button"
            onClick={onRematch}
            className="rounded border-2 border-ink-800 bg-ink-950 px-4 py-2.5 font-pixel text-xs text-paper-100 hover:bg-ink-800"
          >
            {isVictory ? 'PLAY AGAIN' : 'RETRY'}
          </button>
          {snapshot.mode === 'free_play' && (
            <button
              type="button"
              onClick={onNewRandomFreePlay}
              className="rounded border border-paper-400 bg-paper-200 px-4 py-2.5 text-xs font-bold text-ink-950 hover:bg-paper-300"
            >
              New Random Topic
            </button>
          )}
          <button
            type="button"
            onClick={onOpenRecord}
            className="rounded border border-paper-400 px-3 py-2.5 text-xs font-semibold text-ink-800 hover:bg-paper-200"
          >
            Review Debate
          </button>
          <button
            type="button"
            onClick={onReturnToMenu}
            className="rounded border border-paper-400 px-3 py-2.5 text-xs font-semibold text-ink-800 hover:bg-paper-200"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
