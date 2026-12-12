import { useEffect, useState } from 'react';
import type { FallacyArenaWasm } from '../wasm-pkg/fallacy_wasm';
import type { AiPersona, FreePlayData, MatchStateSnapshot, StoryOpponent } from '../schemas';
import { loadPortraitDataUrl } from '../spriteLoader';
import { StageCanvas } from './StageCanvas';
import { soundManager } from '../audio';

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
  onStartStory: (opponentId: string) => void;
  onStartFreePlayPreset: (personaId: string, topic: string, openingSpiel: string) => void;
  onStartFreePlayCustom: (personaId: string, topic: string) => void;
  onOpenGrimoire: () => void;
  onOpenStudio: () => void;
  onToggleMute: () => void;
}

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
  onStartStory,
  onStartFreePlayPreset,
  onStartFreePlayCustom,
  onOpenGrimoire,
  onOpenStudio,
  onToggleMute,
}: ModeSelectViewProps) {
  const [tab, setTab] = useState<'story' | 'freeplay'>('story');
  const [portraits, setPortraits] = useState<Record<string, string>>({});

  // Free Play controls
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>(
    freeplay.personas[0]?.id ?? 'pundit',
  );
  const [selectedPackIdx, setSelectedPackIdx] = useState<number>(0);
  const [selectedTopicIdx, setSelectedTopicIdx] = useState<number>(0);
  const [customTopic, setCustomTopic] = useState<string>('');

  useEffect(() => {
    let active = true;
    const ids = [...opponents.map((o) => o.id), 'oracle', 'player'];
    void Promise.all(
      ids.map(async (id) => {
        try {
          const url = await loadPortraitDataUrl(id);
          return [id, url] as const;
        } catch {
          return [id, ''] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      const map: Record<string, string> = {};
      for (const [id, url] of entries) {
        if (url) map[id] = url;
      }
      setPortraits(map);
    });
    return () => {
      active = false;
    };
  }, [opponents]);

  const defeatedSet = new Set(snapshot.progress.defeated_opponents);
  const unlockedCount = snapshot.progress.unlocked_fallacies.length;
  const currentPack = freeplay.topic_packs[selectedPackIdx] ?? freeplay.topic_packs[0];
  const currentTopic = currentPack?.topics[selectedTopicIdx] ?? currentPack?.topics[0];

  const handleRollRandom = () => {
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

  const selectedPersona: AiPersona | undefined = freeplay.personas.find(
    (p) => p.id === selectedPersonaId,
  );

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded border-2 border-brass-500 bg-mahogany-950 px-5 py-4 shadow-xl">
        <div>
          <h1 className="font-pixel text-lg text-brass-300 sm:text-xl">FALLACY ARENA</h1>
          <p className="mt-1 font-mono text-xl text-parchment-200">
            Win debates by committing the most shameless, obscure, and cleverly disguised logical
            fallacies before the clock runs out.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundManager.playUiTick();
              onOpenGrimoire();
            }}
            className="rounded border-2 border-brass-400 bg-velvet-900 px-3 py-2 font-pixel text-xs text-brass-300 hover:bg-mahogany-800"
          >
            GRIMOIRE {unlockedCount}/{totalFallacies}
          </button>
          <button
            type="button"
            onClick={() => {
              soundManager.playUiTick();
              onOpenStudio();
            }}
            className="rounded border border-logic-400 bg-velvet-900 px-3 py-2 font-pixel text-xs text-logic-400 hover:bg-velvet-800"
          >
            STUDIO
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="rounded border border-velvet-700 bg-velvet-900 px-3 py-2 font-pixel text-xs text-parchment-200 hover:border-brass-400"
          >
            {muted ? 'SFX: OFF' : 'SFX: ON'}
          </button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <StageCanvas wasm={wasm} snapshot={snapshot} onSnapshotSync={onSnapshotSync} compact />
          <div className="rounded border border-mahogany-700 bg-velvet-900 p-4">
            <h2 className="font-pixel text-xs text-brass-300">HOW TO WIN COURT</h2>
            <ul className="mt-3 space-y-2 text-sm text-parchment-200">
              <li>
                <span className="font-bold text-rarity-mythic">1. Obscure Pays More:</span> Common
                fallacies like Ad Hominem score 100 pts; Arcane &amp; Mythic fallacies like Kettle
                Logic or Bulverism score up to 800 base pts.
              </li>
              <li>
                <span className="font-bold text-rarity-uncommon">2. Stack Combos:</span> Chain
                multiple distinct fallacies in one response for up to a 2.40x combo multiplier.
              </li>
              <li>
                <span className="font-bold text-logic-400">3. Be Clever &amp; Subtle:</span> Smoothly
                disguising your bad logic inside eloquent debate prose earns up to a 2.50x Stealth
                Multiplier!
              </li>
              <li>
                <span className="font-bold text-crimson-500">4. Avoid Real Logic:</span> Making a
                genuinely sound, fair point triggers a crowd groan, 0 pts, and a 5-second penalty.
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                soundManager.playUiTick();
                setTab('story');
              }}
              className={`rounded border-2 px-4 py-3 font-pixel text-xs transition ${
                tab === 'story'
                  ? 'border-brass-300 bg-brass-500 text-velvet-950 shadow-lg'
                  : 'border-mahogany-700 bg-velvet-900 text-parchment-200 hover:border-brass-500'
              }`}
            >
              STORY MODE (6 TIERS)
            </button>
            <button
              type="button"
              onClick={() => {
                soundManager.playUiTick();
                setTab('freeplay');
              }}
              className={`rounded border-2 px-4 py-3 font-pixel text-xs transition ${
                tab === 'freeplay'
                  ? 'border-logic-400 bg-logic-400 text-velvet-950 shadow-lg'
                  : 'border-mahogany-700 bg-velvet-900 text-parchment-200 hover:border-logic-400'
              }`}
            >
              FREE PLAY (LIVE AI)
            </button>
          </div>

          {tab === 'story' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {opponents.map((opp) => {
                const beaten = defeatedSet.has(opp.id);
                const best = snapshot.progress.best_scores[opp.id] ?? 0;
                const portrait = portraits[opp.id];
                return (
                  <button
                    key={opp.id}
                    type="button"
                    onClick={() => {
                      soundManager.playUiTick();
                      onStartStory(opp.id);
                    }}
                    className={`group flex flex-col justify-between rounded border-2 p-4 text-left transition ${
                      beaten
                        ? 'border-rarity-uncommon/80 bg-mahogany-950/90 hover:border-brass-300'
                        : 'border-mahogany-700 bg-velvet-900 hover:border-brass-400 hover:bg-mahogany-950/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-brass-500/60 bg-velvet-950">
                          {portrait ? (
                            <img
                              src={portrait}
                              alt={opp.name}
                              className="h-16 w-16 object-contain pixelated"
                            />
                          ) : (
                            <span className="font-pixel text-xs text-brass-400">T{opp.tier}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-pixel text-xs text-brass-400">
                              TIER {opp.tier} • {opp.title.toUpperCase()}
                            </span>
                            {beaten && (
                              <span className="rounded bg-rarity-uncommon/20 px-1.5 py-0.5 font-pixel text-xs text-rarity-uncommon">
                                BEATEN
                              </span>
                            )}
                          </div>
                          <h3 className="mt-1 truncate text-base font-bold text-parchment-100 group-hover:text-brass-200">
                            {opp.name}
                          </h3>
                          <p className="text-xs text-parchment-300">{opp.venue}</p>
                        </div>
                      </div>
                      <p className="mt-3 text-xs italic text-parchment-200">
                        &ldquo;{opp.topic}&rdquo;
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-velvet-700 pt-2 font-mono text-base text-brass-300">
                      <span>TARGET: {opp.target_score} PTS</span>
                      <span>
                        {opp.time_limit_secs}s{best > 0 ? ` • BEST ${best}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4 rounded border-2 border-velvet-700 bg-velvet-900 p-5">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-logic-400 bg-velvet-950">
                  {portraits.oracle ? (
                    <img
                      src={portraits.oracle}
                      alt="Dialectic Automaton"
                      className="h-16 w-16 object-contain pixelated"
                    />
                  ) : (
                    <span className="font-pixel text-xs text-logic-400">AI</span>
                  )}
                </div>
                <div>
                  <h2 className="font-pixel text-xs text-logic-400">
                    LIVE GEMINI AI DEBATE OPPONENT
                  </h2>
                  <p className="mt-1 text-sm text-parchment-200">
                    Pick a persona and a random topic — or invent any debate motion — and watch the
                    live large language model react to your terrible logic in real time.
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-2 font-pixel text-xs text-brass-300">1. CHOOSE AI DIFFICULTY</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {freeplay.personas.map((persona) => (
                    <button
                      key={persona.id}
                      type="button"
                      onClick={() => {
                        soundManager.playUiTick();
                        setSelectedPersonaId(persona.id);
                      }}
                      className={`rounded border p-2.5 text-left transition ${
                        selectedPersonaId === persona.id
                          ? 'border-logic-400 bg-velvet-800 text-parchment-100'
                          : 'border-velvet-700 bg-velvet-950 text-parchment-300 hover:border-brass-500'
                      }`}
                    >
                      <div className="font-pixel text-xs text-brass-300">
                        {persona.id.toUpperCase()}
                      </div>
                      <div className="mt-1 text-xs font-semibold text-parchment-100">
                        {persona.name}
                      </div>
                      <div className="mt-1 font-mono text-sm text-logic-200">
                        {persona.target_score} pts • {persona.time_limit_secs}s
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-pixel text-xs text-brass-300">
                    2. PICK A RANDOM TOPIC PACK OR WRITE YOUR OWN
                  </span>
                  <button
                    type="button"
                    onClick={handleRollRandom}
                    className="rounded border border-brass-400 bg-mahogany-900 px-3 py-1 font-pixel text-xs text-brass-200 hover:bg-mahogany-700"
                  >
                    ROLL RANDOM
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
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
                      className={`rounded border px-2.5 py-1 text-xs ${
                        selectedPackIdx === idx && !customTopic.trim()
                          ? 'border-brass-300 bg-brass-500 font-semibold text-velvet-950'
                          : 'border-velvet-700 bg-velvet-950 text-parchment-200 hover:border-brass-500'
                      }`}
                    >
                      {pack.pack_name}
                    </button>
                  ))}
                </div>

                {currentTopic && (
                  <div className="mt-3 rounded border border-mahogany-700 bg-velvet-950 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-brass-300">
                        {currentTopic.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentPack) return;
                          soundManager.playUiTick();
                          setSelectedTopicIdx((prev) => (prev + 1) % currentPack.topics.length);
                          setCustomTopic('');
                        }}
                        className="text-xs font-semibold text-logic-400 hover:underline"
                      >
                        Next topic
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs text-parchment-200">
                      &ldquo;{currentTopic.opponent_opening}&rdquo;
                    </p>
                    <p className="mt-1.5 text-xs text-parchment-300">
                      Hint: {currentTopic.suggested_angle}
                    </p>
                  </div>
                )}

                <div className="mt-3">
                  <label className="block text-xs font-semibold text-parchment-200">
                    Or type any custom debate motion (optional):
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    placeholder="e.g., Hot dogs are legally tacos and should be taxed as desserts"
                    className="mt-1 w-full rounded border border-mahogany-600 bg-velvet-950 px-3 py-2 text-sm text-parchment-100 placeholder:text-parchment-300/60 focus:border-logic-400 focus:outline-none"
                  />
                </div>
              </div>

              {openingError && (
                <div className="rounded border border-crimson-500 bg-crimson-600/20 px-3 py-2 text-xs text-crimson-300">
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
                    onStartFreePlayCustom(selectedPersona.id, custom);
                  } else if (currentTopic) {
                    onStartFreePlayPreset(
                      selectedPersona.id,
                      currentTopic.title,
                      currentTopic.opponent_opening,
                    );
                  }
                }}
                className="w-full rounded border-2 border-logic-400 bg-logic-400 px-4 py-3 font-pixel text-xs text-velvet-950 shadow-lg transition hover:bg-logic-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {openingBusy
                  ? 'SUMMONING LIVE AI OPPONENT...'
                  : customTopic.trim().length >= 3
                    ? `DEBATE CUSTOM TOPIC VS ${selectedPersona?.name.toUpperCase() ?? 'AI'}`
                    : `ENTER FREE PLAY VS ${selectedPersona?.name.toUpperCase() ?? 'AI'}`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
