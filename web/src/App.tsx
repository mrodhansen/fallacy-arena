import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import initWasm, { FallacyArenaWasm } from './wasm-pkg/fallacy_wasm';
import {
  FallacyEntrySchema,
  FreePlayDataSchema,
  MatchStateSnapshotSchema,
  ProgressSnapshotSchema,
  StoryOpponentSchema,
  parseJsonBoundary,
  type FallacyEntry,
  type FreePlayData,
  type MatchStateSnapshot,
  type StoryOpponent,
} from './schemas';
import { loadImageRgba } from './spriteLoader';
import { ApiError, openCustomFreePlayTopic, submitArgumentToJudge } from './api';
import { soundManager } from './audio';
import { ModeSelectView } from './components/ModeSelectView';
import { DebateArenaView } from './components/DebateArenaView';
import { GrimoireDrawer } from './components/GrimoireDrawer';
import { StudioModal } from './components/StudioModal';

const PROGRESS_STORAGE_KEY = 'fallacy_arena_progress_v1';

interface BootState {
  wasm: FallacyArenaWasm;
  fallacies: FallacyEntry[];
  storyOpponents: StoryOpponent[];
  freeplay: FreePlayData;
}

export function App() {
  const [boot, setBoot] = useState<BootState | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<MatchStateSnapshot | null>(null);
  const [grimoireOpen, setGrimoireOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => soundManager.isMuted());
  const [draft, setDraft] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [openingBusy, setOpeningBusy] = useState(false);
  const [openingError, setOpeningError] = useState<string | null>(null);

  const loadedOpponentSpriteRef = useRef<string>('');
  const judgeAbortRef = useRef<AbortController | null>(null);
  const lastFreePlayOpeningRef = useRef<{
    personaId: string;
    topic: string;
    openingSpiel: string;
  } | null>(null);

  const persistProgress = useCallback((wasm: FallacyArenaWasm) => {
    try {
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, wasm.export_progress_json());
    } catch {
      // Ignore storage quota issues in private browsing
    }
  }, []);

  const ensureOpponentSprite = useCallback(
    async (wasm: FallacyArenaWasm, spriteId: string) => {
      if (loadedOpponentSpriteRef.current === spriteId) return;
      const strip = await loadImageRgba(`/sprites/${spriteId}.png`);
      wasm.load_character_strip(false, strip.width, strip.height, strip.rgba);
      loadedOpponentSpriteRef.current = spriteId;
    },
    [],
  );

  // Boot WASM module + stage albedo + stage normal map + player sprite + persisted progress
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await initWasm();
        const wasm = new FallacyArenaWasm();

        const fallacies = parseJsonBoundary(
          wasm.get_fallacies_json(),
          z.array(FallacyEntrySchema),
        );
        const storyOpponents = parseJsonBoundary(
          wasm.get_story_opponents_json(),
          z.array(StoryOpponentSchema),
        );
        const freeplay = parseJsonBoundary(wasm.get_freeplay_data_json(), FreePlayDataSchema);

        const saved = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
        if (saved) {
          try {
            const parsed = parseJsonBoundary(saved, ProgressSnapshotSchema);
            wasm.import_progress_json(JSON.stringify(parsed));
          } catch {
            window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
          }
        }

        const [bg, normal, playerStrip, barnabyStrip] = await Promise.all([
          loadImageRgba('/sprites/stage_bg.png'),
          loadImageRgba('/sprites/stage_normal.png'),
          loadImageRgba('/sprites/player.png'),
          loadImageRgba('/sprites/barnaby.png'),
        ]);

        if (cancelled) return;
        wasm.load_stage_assets(bg.rgba, normal.rgba);
        wasm.load_character_strip(true, playerStrip.width, playerStrip.height, playerStrip.rgba);
        wasm.load_character_strip(false, barnabyStrip.width, barnabyStrip.height, barnabyStrip.rgba);
        loadedOpponentSpriteRef.current = 'barnaby';

        const initialSnap = parseJsonBoundary(wasm.get_state_json(), MatchStateSnapshotSchema);
        setBoot({ wasm, fallacies, storyOpponents, freeplay });
        setSnapshot(initialSnap);
        soundManager.preloadAll();
      } catch (err) {
        if (!cancelled) {
          setBootError(
            err instanceof Error
              ? err.message
              : 'Failed to initialize WebAssembly game engine.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      judgeAbortRef.current?.abort();
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !soundManager.isMuted();
    soundManager.setMuted(next);
    setMuted(next);
    if (!next) soundManager.playUiTick();
  }, []);

  const handleStartStory = useCallback(
    async (opponentId: string) => {
      if (!boot) return;
      setSubmitError(null);
      setOpeningError(null);
      setDraft('');
      try {
        await ensureOpponentSprite(boot.wasm, opponentId);
        const nextJson = boot.wasm.start_story_match(opponentId);
        const nextSnap = parseJsonBoundary(nextJson, MatchStateSnapshotSchema);
        for (const sfx of nextSnap.pending_sfx) {
          void soundManager.play(sfx);
        }
        setSnapshot(nextSnap);
      } catch (err) {
        setOpeningError(err instanceof Error ? err.message : 'Failed to start story match.');
      }
    },
    [boot, ensureOpponentSprite],
  );

  const handleStartFreePlayPreset = useCallback(
    async (personaId: string, topic: string, openingSpiel: string) => {
      if (!boot) return;
      setSubmitError(null);
      setOpeningError(null);
      setDraft('');
      try {
        await ensureOpponentSprite(boot.wasm, 'oracle');
        const nextJson = boot.wasm.start_freeplay_match(personaId, topic, openingSpiel);
        const nextSnap = parseJsonBoundary(nextJson, MatchStateSnapshotSchema);
        lastFreePlayOpeningRef.current = { personaId, topic, openingSpiel };
        for (const sfx of nextSnap.pending_sfx) {
          void soundManager.play(sfx);
        }
        setSnapshot(nextSnap);
      } catch (err) {
        setOpeningError(err instanceof Error ? err.message : 'Failed to start Free Play match.');
      }
    },
    [boot, ensureOpponentSprite],
  );

  const handleStartFreePlayCustom = useCallback(
    async (personaId: string, topic: string) => {
      if (!boot) return;
      setOpeningBusy(true);
      setOpeningError(null);
      try {
        const openingSpiel = await openCustomFreePlayTopic({ personaId, topic });
        await handleStartFreePlayPreset(personaId, topic, openingSpiel);
      } catch (err) {
        setOpeningError(
          err instanceof Error ? err.message : 'Could not summon AI opponent for custom topic.',
        );
      } finally {
        setOpeningBusy(false);
      }
    },
    [boot, handleStartFreePlayPreset],
  );

  const handleReturnToMenu = useCallback(() => {
    judgeAbortRef.current?.abort();
    judgeAbortRef.current = null;
    setSubmitError(null);
    if (!boot) return;
    const nextSnap = parseJsonBoundary(boot.wasm.return_to_menu(), MatchStateSnapshotSchema);
    setSnapshot(nextSnap);
  }, [boot]);

  const handleCancelSubmission = useCallback(() => {
    judgeAbortRef.current?.abort();
    judgeAbortRef.current = null;
    if (!boot) return;
    const nextSnap = parseJsonBoundary(boot.wasm.cancel_judging(), MatchStateSnapshotSchema);
    setSnapshot(nextSnap);
    setSubmitError('Submission cancelled. Your argument draft is still intact.');
  }, [boot]);

  const handleSubmitArgument = useCallback(async () => {
    if (!boot || !snapshot) return;
    const trimmed = draft.trim();
    if (trimmed.length < 3 || snapshot.phase !== 'active') return;

    setSubmitError(null);
    const judgingSnap = parseJsonBoundary(boot.wasm.begin_judging(), MatchStateSnapshotSchema);
    setSnapshot(judgingSnap);

    const abortController = new AbortController();
    judgeAbortRef.current = abortController;

    try {
      const verdict = await submitArgumentToJudge(
        {
          mode: snapshot.mode === 'story' ? 'story' : 'freeplay',
          topic: snapshot.topic,
          opponentArgument: snapshot.current_opponent_text,
          playerArgument: trimmed,
          personaId: snapshot.persona_id ?? undefined,
          history: snapshot.history.map((h) => ({
            opponent: h.opponent_spiel,
            player: h.player_argument,
          })),
        },
        abortController.signal,
      );

      const nextJson = boot.wasm.apply_verdict_json(trimmed, JSON.stringify(verdict));
      const nextSnap = parseJsonBoundary(nextJson, MatchStateSnapshotSchema);
      for (const sfx of nextSnap.pending_sfx) {
        void soundManager.play(sfx);
      }
      persistProgress(boot.wasm);
      // Only clear the player's draft AFTER judging succeeded!
      setDraft('');
      setSnapshot(nextSnap);
    } catch (err) {
      const restored = parseJsonBoundary(boot.wasm.cancel_judging(), MatchStateSnapshotSchema);
      setSnapshot(restored);
      if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to score your argument. Your draft was preserved—please retry.');
      }
    } finally {
      if (judgeAbortRef.current === abortController) {
        judgeAbortRef.current = null;
      }
    }
  }, [boot, snapshot, draft, persistProgress]);

  const handleRematch = useCallback(() => {
    if (!snapshot) return;
    if (snapshot.mode === 'story') {
      void handleStartStory(snapshot.opponent_id);
      return;
    }
    const last = lastFreePlayOpeningRef.current;
    if (last) {
      void handleStartFreePlayPreset(last.personaId, last.topic, last.openingSpiel);
    }
  }, [snapshot, handleStartStory, handleStartFreePlayPreset]);

  const handleNewRandomFreePlay = useCallback(() => {
    if (!boot || !snapshot) return;
    const packs = boot.freeplay.topic_packs;
    const pack = packs[Math.floor(Math.random() * packs.length)];
    const topic = pack?.topics[Math.floor(Math.random() * pack.topics.length)];
    const personaId = snapshot.persona_id ?? 'pundit';
    if (topic) {
      void handleStartFreePlayPreset(personaId, topic.title, topic.opponent_opening);
    }
  }, [boot, snapshot, handleStartFreePlayPreset]);

  const unlockedSet = useMemo(
    () => new Set(snapshot?.progress.unlocked_fallacies ?? []),
    [snapshot?.progress.unlocked_fallacies],
  );

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-velvet-950 p-6">
        <div className="max-w-md rounded border-2 border-crimson-500 bg-mahogany-950 p-6 text-center">
          <h1 className="font-pixel text-sm text-crimson-500">ENGINE BOOT FAILED</h1>
          <p className="mt-3 text-sm text-parchment-200">{bootError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded border border-brass-400 bg-brass-500 px-4 py-2 font-pixel text-xs text-velvet-950"
          >
            RELOAD
          </button>
        </div>
      </div>
    );
  }

  if (!boot || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-velvet-950 p-6">
        <div className="rounded border-2 border-brass-500 bg-mahogany-950 px-6 py-5 text-center shadow-2xl">
          <div className="font-pixel text-sm text-brass-300">FALLACY ARENA</div>
          <p className="mt-2 font-mono text-xl text-parchment-200">
            Loading WebAssembly Tribunal &amp; Nano Banana Sprites...
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-velvet-950 text-parchment-100">
      {snapshot.phase === 'menu' ? (
        <ModeSelectView
          wasm={boot.wasm}
          snapshot={snapshot}
          opponents={boot.storyOpponents}
          freeplay={boot.freeplay}
          totalFallacies={boot.fallacies.length}
          muted={muted}
          openingBusy={openingBusy}
          openingError={openingError}
          onSnapshotSync={setSnapshot}
          onStartStory={(id) => void handleStartStory(id)}
          onStartFreePlayPreset={(p, t, o) => void handleStartFreePlayPreset(p, t, o)}
          onStartFreePlayCustom={(p, t) => void handleStartFreePlayCustom(p, t)}
          onOpenGrimoire={() => setGrimoireOpen(true)}
          onOpenStudio={() => setStudioOpen(true)}
          onToggleMute={handleToggleMute}
        />
      ) : (
        <DebateArenaView
          wasm={boot.wasm}
          snapshot={snapshot}
          fallacies={boot.fallacies}
          storyOpponents={boot.storyOpponents}
          muted={muted}
          submitError={submitError}
          draft={draft}
          onDraftChange={setDraft}
          onSnapshotSync={setSnapshot}
          onSubmitArgument={() => void handleSubmitArgument()}
          onCancelSubmission={handleCancelSubmission}
          onOpenGrimoire={() => setGrimoireOpen(true)}
          onToggleMute={handleToggleMute}
          onReturnToMenu={handleReturnToMenu}
          onRematch={handleRematch}
          onNextStoryOpponent={(nextId) => void handleStartStory(nextId)}
          onNewRandomFreePlay={handleNewRandomFreePlay}
        />
      )}

      <GrimoireDrawer
        open={grimoireOpen}
        fallacies={boot.fallacies}
        unlockedIds={unlockedSet}
        onClose={() => setGrimoireOpen(false)}
      />

      <StudioModal open={studioOpen} onClose={() => setStudioOpen(false)} />
    </main>
  );
}
