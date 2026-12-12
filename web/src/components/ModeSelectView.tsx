import { useEffect, useState } from 'react';
import type { FallacyArenaWasm } from '../wasm-pkg/fallacy_wasm';
import type { AiPersona, FreePlayData, MatchStateSnapshot, StoryOpponent } from '../schemas';
import { StageCanvas } from './StageCanvas';
import { CharacterPortrait } from './CharacterPortrait';
import { soundManager } from '../audio';
import { assetUrl } from '../assetUrl';

interface ModeSelectViewProps {
  wasm: FallacyArenaWasm;
  snapshot: MatchStateSnapshot;
  opponents: StoryOpponent[];
  freeplay: FreePlayData;
  totalFallacies: number;
  muted: boolean;
  openingBusy: boolean;
  openingError: string | null;
  onSnapshotSync: (next: MatchStateSnapshot) => void;
  onPreviewOpponent: (spriteId: string) => void;
  onRequestStartStory: (opponent: StoryOpponent) => void;
  onRequestStartFreePlayPreset: (
    persona: AiPersona,
    question: string,
    opponentPosition: string,
    playerPosition: string,
    openingSpiel: string,
  ) => void;
  onRequestStartFreePlayCustom: (persona: AiPersona, customTopic: string) => void;
  onOpenGrimoire: () => void;
  onOpenStudio: () => void;
  onToggleMute: () => void;
}

const SHORT_NAME: Record<string, string> = {
  barnaby: 'Barnaby',
  brenda: 'Brenda',
  chadwick: 'Chadwick',
  rex: 'Rex',
  evelyn: 'Dean Evelyn',
  aristotle_ix: 'Aristotle IX',
};

export function ModeSelectView({
  wasm,
  snapshot,
  opponents,
  freeplay,
  totalFallacies,
  muted,
  openingBusy,
  openingError,
  onSnapshotSync,
  onPreviewOpponent,
  onRequestStartStory,
  onRequestStartFreePlayPreset,
  onRequestStartFreePlayCustom,
  onOpenGrimoire,
  onOpenStudio,
  onToggleMute,
}: ModeSelectViewProps) {
  const defeatedSet = new Set(snapshot.progress.defeated_opponents);
  const firstUndefeated = opponents.find((o) => !defeatedSet.has(o.id)) ?? opponents[0];

  const [modeTab, setModeTab] = useState<'story' | 'freeplay'>('story');
  const [selectedOppId, setSelectedOppId] = useState<string>(firstUndefeated?.id ?? 'barnaby');
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>(
    freeplay.personas[1]?.id ?? freeplay.personas[0]?.id ?? 'pundit',
  );
  const [selectedPackIdx, setSelectedPackIdx] = useState<number>(0);
  const [selectedTopicIdx, setSelectedTopicIdx] = useState<number>(0);
  const [customTopic, setCustomTopic] = useState<string>('');
  const [showTopicPicker, setShowTopicPicker] = useState<boolean>(false);

  const selectedOpponent =
    opponents.find((o) => o.id === selectedOppId) ?? opponents[0] ?? null;
  const selectedPersona =
    freeplay.personas.find((p) => p.id === selectedPersonaId) ?? freeplay.personas[0] ?? null;
  const currentPack = freeplay.topic_packs[selectedPackIdx] ?? freeplay.topic_packs[0];
  const currentTopic = currentPack?.topics[selectedTopicIdx] ?? currentPack?.topics[0];

  // Live-swap the challenger standing at the right podium in the WASM courtroom!
  useEffect(() => {
    if (modeTab === 'freeplay') {
      onPreviewOpponent('oracle');
    } else if (selectedOpponent) {
      onPreviewOpponent(selectedOpponent.id);
    }
  }, [modeTab, selectedOpponent, onPreviewOpponent]);

  const handleRollRandomTopic = () => {
    soundManager.playUiTick();
    if (freeplay.topic_packs.length === 0) return;
    const packIdx = Math.floor(Math.random() * freeplay.topic_packs.length);
    const pack = freeplay.topic_packs[packIdx];
    if (!pack || pack.topics.length === 0) return;
    const topicIdx = Math.floor(Math.random() * pack.topics.length);
    setSelectedPackIdx(packIdx);
    setSelectedTopicIdx(topicIdx);
    setCustomTopic('');
  };

  const unlockedCount = snapshot.progress.unlocked_fallacies.length;
  const selectedBest = selectedOpponent
    ? (snapshot.progress.best_scores[selectedOpponent.id] ?? 0)
    : 0;

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-velvet-950 text-paper-100">
      {/* Full-bleed live courtroom backdrop with Nano Banana theater curtains */}
      <div className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden">
        <div className="relative h-full w-full max-w-7xl">
          <StageCanvas
            wasm={wasm}
            onSnapshotSync={onSnapshotSync}
            className="h-full w-full object-cover opacity-55"
          />
          <img
            src={assetUrl('ui/curtain_wings.png')}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover pixelated"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-velvet-950/75 via-velvet-950/35 to-velvet-950/95" />
        </div>
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-6xl flex-col justify-between px-3.5 py-3 sm:px-6 sm:py-5">
        {/* Quiet top-right brass utility icons */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-end sm:gap-2">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiTick();
              onOpenGrimoire();
            }}
            className="rounded border border-brass-500/70 bg-velvet-950/85 px-2.5 py-1.5 text-xs font-semibold text-spotlight-300 shadow hover:border-brass-300 hover:bg-mahogany-950 sm:px-3"
          >
            Law Book · {unlockedCount}/{totalFallacies}
          </button>
          <button
            type="button"
            onClick={() => {
              soundManager.playUiTick();
              onOpenStudio();
            }}
            className="rounded border border-velvet-700 bg-velvet-950/85 px-2.5 py-1.5 text-xs font-semibold text-paper-200 hover:border-brass-400 sm:px-3"
          >
            Art &amp; Audio
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="rounded border border-velvet-700 bg-velvet-950/85 px-2.5 py-1.5 text-xs font-semibold text-paper-200 hover:border-brass-400 sm:px-3"
          >
            {muted ? 'Sound Off' : 'Sound On'}
          </button>
        </div>

        {/* Center Hanging Logo & Mode Switch */}
        <div className="mt-2 flex flex-col items-center text-center sm:mt-0">
          <img
            src={assetUrl('ui/logo_fallacy_arena.png')}
            alt="FALLACY ARENA"
            className="h-20 w-auto pixelated drop-shadow-2xl sm:h-28"
          />
          <p className="mt-1 font-serif text-sm italic text-paper-200 sm:mt-1.5 sm:text-lg">
            Win debates by making spectacularly bad arguments.
          </p>

          <div className="mt-3 inline-flex rounded border border-brass-500/80 bg-velvet-950/90 p-1 shadow-lg sm:mt-4">
            <button
              type="button"
              onClick={() => {
                soundManager.playUiTick();
                setModeTab('story');
              }}
              className={`rounded px-5 py-1.5 font-pixel text-xs transition ${
                modeTab === 'story'
                  ? 'bg-wax-500 text-paper-100 shadow'
                  : 'text-paper-300 hover:text-paper-100'
              }`}
            >
              STORY
            </button>
            <button
              type="button"
              onClick={() => {
                soundManager.playUiTick();
                setModeTab('freeplay');
              }}
              className={`rounded px-5 py-1.5 font-pixel text-xs transition ${
                modeTab === 'freeplay'
                  ? 'bg-brass-500 text-ink-950 shadow'
                  : 'text-paper-300 hover:text-paper-100'
              }`}
            >
              FREE PLAY
            </button>
          </div>
        </div>

        {/* Centerpiece: Spotlighted Challenger + Clean Case Summary */}
        {modeTab === 'story' && selectedOpponent ? (
          <div className="my-3 grid items-center gap-4 sm:my-5 sm:gap-6 md:grid-cols-12">
            <div className="flex flex-col items-center justify-center md:col-span-5">
              <div className="relative">
                <CharacterPortrait
                  spriteId={selectedOpponent.id}
                  pose="argue"
                  alt={selectedOpponent.name}
                  sizeClass="h-32 w-32 sm:h-52 sm:w-52 drop-shadow-2xl"
                />
                {defeatedSet.has(selectedOpponent.id) && (
                  <img
                    src={assetUrl('ui/wax_seal.png')}
                    alt="Defeated"
                    className="absolute -right-2 bottom-2 h-12 w-12 rotate-12 pixelated drop-shadow-lg sm:h-14 sm:w-14"
                  />
                )}
              </div>
            </div>

            <div className="rounded-lg border border-brass-500/40 bg-velvet-950/80 p-4 backdrop-blur-xs sm:p-6 md:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-pixel text-xs text-wax-400">
                  CASE 0{selectedOpponent.tier}
                </span>
                <span className="text-xs text-paper-300">·</span>
                <span className="text-xs text-paper-300 sm:text-sm">{selectedOpponent.venue}</span>
                {defeatedSet.has(selectedOpponent.id) && (
                  <span className="ml-auto rounded bg-wax-500/25 px-2 py-0.5 font-pixel text-xs text-spotlight-300">
                    DEFEATED
                  </span>
                )}
              </div>

              <h2 className="mt-1 font-serif text-2xl font-bold text-paper-100 sm:text-3xl">
                {selectedOpponent.name}
              </h2>

              <p className="mt-2 font-serif text-lg font-semibold text-spotlight-300 sm:mt-3 sm:text-xl">
                &ldquo;{selectedOpponent.question}&rdquo;
              </p>

              <p className="mt-2 text-xs text-paper-200 sm:text-sm">
                <span className="font-semibold text-paper-100">Your side: </span>
                {selectedOpponent.player_position}
              </p>

              <div className="mt-3.5 flex flex-col gap-3 border-t border-velvet-700 pt-3.5 sm:mt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:pt-4">
                <div className="font-mono text-xl leading-tight text-paper-200 sm:text-2xl">
                  Goal: {selectedOpponent.target_score.toLocaleString()} pts ·{' '}
                  {selectedOpponent.rounds.length} Rounds ({selectedOpponent.exchanges_per_round}x
                  back-and-forth)
                  {selectedBest > 0 ? ` · Best ${selectedBest.toLocaleString()}` : ''}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundManager.playUiTick();
                    onRequestStartStory(selectedOpponent);
                  }}
                  className="w-full rounded border-2 border-brass-300 bg-wax-500 px-6 py-3 font-pixel text-xs text-paper-100 shadow-xl transition hover:-translate-y-0.5 hover:bg-wax-400 active:translate-y-0 sm:w-auto"
                >
                  ENTER COURT
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Free Play Setup in the same un-cluttered theatrical stage composition */
          <div className="my-3 grid items-center gap-4 sm:my-5 sm:gap-6 md:grid-cols-12">
            <div className="flex flex-col items-center justify-center md:col-span-5">
              <CharacterPortrait
                spriteId="oracle"
                pose="argue"
                alt="The Dialectic Automaton"
                sizeClass="h-32 w-32 sm:h-52 sm:w-52 drop-shadow-2xl"
              />
              <span className="mt-1 font-pixel text-xs text-logic-400">LIVE GEMINI AI</span>
            </div>

            <div className="space-y-4 rounded-lg border border-brass-500/40 bg-velvet-950/85 p-4 backdrop-blur-xs sm:p-6 md:col-span-7">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-spotlight-300">
                  1. Opponent Personality
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {freeplay.personas.map((persona) => (
                    <button
                      key={persona.id}
                      type="button"
                      onClick={() => {
                        soundManager.playUiTick();
                        setSelectedPersonaId(persona.id);
                      }}
                      className={`rounded border px-2.5 py-2 text-left transition ${
                        selectedPersonaId === persona.id
                          ? 'border-spotlight-300 bg-mahogany-900 text-paper-100'
                          : 'border-velvet-700 bg-velvet-900/70 text-paper-300 hover:border-brass-500'
                      }`}
                    >
                      <div className="text-xs font-bold text-paper-100">{persona.title}</div>
                      <div className="mt-0.5 font-mono text-base text-spotlight-300">
                        {persona.target_score.toLocaleString()} pts
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-spotlight-300">
                    2. Debate Question
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTopicPicker((v) => !v)}
                      className="text-xs font-semibold text-paper-200 underline hover:text-spotlight-300"
                    >
                      {showTopicPicker ? 'Hide Packs' : 'Browse Packs'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRollRandomTopic}
                      className="rounded border border-brass-400 bg-mahogany-900 px-3 py-1 text-xs font-bold text-spotlight-300 hover:bg-mahogany-800"
                    >
                      Roll Random
                    </button>
                  </div>
                </div>

                {showTopicPicker && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {freeplay.topic_packs.map((pack, idx) => (
                      <button
                        key={pack.pack_id}
                        type="button"
                        onClick={() => {
                          soundManager.playUiTick();
                          setSelectedPackIdx(idx);
                          setSelectedTopicIdx(0);
                          setCustomTopic('');
                        }}
                        className={`rounded border px-2 py-0.5 text-xs ${
                          selectedPackIdx === idx && !customTopic.trim()
                            ? 'border-spotlight-300 bg-spotlight-300 font-bold text-ink-950'
                            : 'border-velvet-700 bg-velvet-900 text-paper-200 hover:border-brass-400'
                        }`}
                      >
                        {pack.pack_name}
                      </button>
                    ))}
                  </div>
                )}

                {currentTopic && !customTopic.trim() && (
                  <div className="mt-2 rounded border border-paper-400/50 bg-paper-100/10 px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-serif text-lg font-bold text-paper-100">
                        {currentTopic.title}
                      </div>
                      <span
                        className={`rounded border px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                          currentTopic.stance_side === 'right'
                            ? 'border-wax-400 bg-wax-700/40 text-paper-100'
                            : 'border-logic-400 bg-velvet-800 text-logic-200'
                        }`}
                      >
                        AI: {currentTopic.stance_side === 'right' ? 'Right-leaning' : 'Left-leaning'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-paper-300">
                      &ldquo;{currentTopic.opponent_opening}&rdquo;
                    </p>
                  </div>
                )}

                <input
                  type="text"
                  maxLength={200}
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="Or type any custom debate topic of your own..."
                  className="mt-2 w-full rounded border border-paper-400 bg-paper-100 px-3 py-2 text-sm text-ink-950 placeholder:text-ink-600 focus:border-wax-500 focus:outline-none"
                />
              </div>

              {openingError && (
                <div className="rounded border border-wax-400 bg-wax-700/40 px-3 py-2 text-xs text-paper-100">
                  {openingError}
                </div>
              )}

              <button
                type="button"
                disabled={openingBusy || !selectedPersona}
                onClick={() => {
                  if (!selectedPersona) return;
                  soundManager.playUiTick();
                  const custom = customTopic.trim();
                  if (custom.length >= 3) {
                    onRequestStartFreePlayCustom(selectedPersona, custom);
                  } else if (currentTopic) {
                    const q = currentTopic.title.endsWith('?')
                      ? currentTopic.title
                      : `${currentTopic.title}?`;
                    onRequestStartFreePlayPreset(
                      selectedPersona,
                      q,
                      currentTopic.opponent_position,
                      currentTopic.player_position,
                      currentTopic.opponent_opening,
                    );
                  }
                }}
                className="w-full rounded border-2 border-brass-300 bg-wax-500 px-6 py-3 font-pixel text-xs text-paper-100 shadow-xl transition hover:-translate-y-0.5 hover:bg-wax-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {openingBusy ? 'SUMMONING LIVE AI...' : 'ENTER COURT'}
              </button>
            </div>
          </div>
        )}

        {/* Bottom Horizontal 6-Bust Challenger Lineup (Story Mode) */}
        {modeTab === 'story' ? (
          <div className="flex justify-center">
            <div className="grid w-full max-w-4xl grid-cols-3 gap-2.5 sm:grid-cols-6">
              {opponents.map((opp) => {
                const isSelected = opp.id === selectedOppId;
                const beaten = defeatedSet.has(opp.id);
                return (
                  <button
                    key={opp.id}
                    type="button"
                    onClick={() => {
                      soundManager.playUiTick();
                      setSelectedOppId(opp.id);
                    }}
                    className={`group relative flex flex-col items-center rounded border-2 p-2 transition ${
                      isSelected
                        ? '-translate-y-1.5 border-spotlight-300 bg-mahogany-900/95 shadow-2xl'
                        : 'border-velvet-700/80 bg-velvet-950/85 hover:-translate-y-0.5 hover:border-brass-500'
                    }`}
                  >
                    <CharacterPortrait
                      spriteId={opp.id}
                      pose={isSelected ? 'argue' : 'idle'}
                      alt={opp.name}
                      sizeClass="h-16 w-16 sm:h-20 sm:w-20"
                    />
                    <span
                      className={`mt-1 w-full truncate text-center text-xs font-semibold ${
                        isSelected ? 'text-spotlight-300' : 'text-paper-200'
                      }`}
                    >
                      {SHORT_NAME[opp.id] ?? opp.name.split(' ')[0]}
                    </span>
                    <span className="font-mono text-sm text-paper-300">Case 0{opp.tier}</span>
                    {beaten && (
                      <img
                        src={assetUrl('ui/wax_seal.png')}
                        alt="Defeated"
                        className="absolute -right-1.5 -top-1.5 h-7 w-7 rotate-12 pixelated"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="pb-2 text-center text-xs text-paper-300">
            Powered live by Gemini 4 Hydrogen — every rebuttal reacts directly to your bad logic.
          </div>
        )}
      </div>
    </div>
  );
}
