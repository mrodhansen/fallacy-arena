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
  type AiPersona,
  type FallacyEntry,
  type FreePlayData,
  type MatchStateSnapshot,
  type ScoredFallacy,
  type StoryOpponent,
  type TurnScoreBreakdown,
} from './schemas';
import { loadImageRgba } from './spriteLoader';
import { ApiError, openCustomFreePlayTopic, submitArgumentToJudge } from './api';
import { soundManager } from './audio';
import { ModeSelectView } from './components/ModeSelectView';
import { DebateArenaView } from './components/DebateArenaView';
import { GrimoireDrawer } from './components/GrimoireDrawer';
import { StudioModal } from './components/StudioModal';
import { CaseIntroductionModal } from './components/CaseIntroductionModal';
import { ScoreSequenceOverlay } from './components/ScoreSequenceOverlay';
import { CourtRecordModal } from './components/CourtRecordModal';
import { JudgmentModal } from './components/JudgmentModal';

const PROGRESS_STORAGE_KEY = 'fallacy_arena_progress_v1';

interface BootState {
  wasm: FallacyArenaWasm;
  fallacies: FallacyEntry[];
  storyOpponents: StoryOpponent[];
  freeplay: FreePlayData;
}

interface PendingCaseIntro {
  kind: 'story' | 'freeplay';
  caseNumberLabel: string;
  opponentId: string;
  opponentName: string;
  opponentTitle: string;
  opponentSpriteId: string;
  venue: string;
  question: string;
  opponentPosition: string;
  playerPosition: string;
  targetScore: number;
  timeLimitSecs: number;
  showFirstMatchGuide: boolean;
  freeplayPayload?: {
    personaId: string;
    openingSpiel: string;
  };
}

export function App() {
  const [boot, setBoot] = useState<BootState | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<MatchStateSnapshot | null>(null);

  const [grimoireOpen, setGrimoireOpen] = useState(false);
  const [grimoireFocusId, setGrimoireFocusId] = useState<string | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [pendingIntro, setPendingIntro] = useState<PendingCaseIntro | null>(null);
  const [verdictBanner, setVerdictBanner] = useState<{
    breakdown: TurnScoreBreakdown;
    reaction: string | null;
  } | null>(null);

  const [muted, setMuted] = useState<boolean>(() => soundManager.isMuted());
  const [draft, setDraft] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [openingBusy, setOpeningBusy] = useState(false);
  const [openingError, setOpeningError] = useState<string | null>(null);

  const loadedOpponentSpriteRef = useRef<string>('');
  const judgeAbortRef = useRef<AbortController | null>(null);
  const lastFreePlayRef = useRef<{
    personaId: string;
    question: string;
    opponentPosition: string;
    playerPosition: string;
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

  // Sync WASM match clock pause whenever any overlay (intro, verdict stamps, grimoire, record, studio) is open!
  const anyOverlayPausesClock = Boolean(
    pendingIntro || verdictBanner || grimoireOpen || recordOpen || studioOpen,
  );
  useEffect(() => {
    if (!boot || !snapshot || snapshot.phase === 'menu') return;
    const nextSnap = parseJsonBoundary(
      boot.wasm.set_ui_paused(anyOverlayPausesClock),
      MatchStateSnapshotSchema,
    );
    setSnapshot(nextSnap);
  }, [boot, anyOverlayPausesClock, snapshot?.phase]);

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

  const handlePreviewOpponent = useCallback(
    (spriteId: string) => {
      if (!boot) return;
      void ensureOpponentSprite(boot.wasm, spriteId);
    },
    [boot, ensureOpponentSprite],
  );

  const launchStoryMatchNow = useCallback(
    async (opponentId: string) => {
      if (!boot) return;
      setSubmitError(null);
      setOpeningError(null);
      setVerdictBanner(null);
      setPendingIntro(null);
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

  const launchFreePlayNow = useCallback(
    async (params: {
      personaId: string;
      question: string;
      opponentPosition: string;
      playerPosition: string;
      openingSpiel: string;
    }) => {
      if (!boot) return;
      setSubmitError(null);
      setOpeningError(null);
      setVerdictBanner(null);
      setPendingIntro(null);
      setDraft('');
      try {
        await ensureOpponentSprite(boot.wasm, 'oracle');
        const nextJson = boot.wasm.start_freeplay_match(
          params.personaId,
          params.question,
          params.opponentPosition,
          params.playerPosition,
          params.openingSpiel,
        );
        const nextSnap = parseJsonBoundary(nextJson, MatchStateSnapshotSchema);
        lastFreePlayRef.current = params;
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

  const handleRequestStartStory = useCallback(
    (opp: StoryOpponent) => {
      const isFirstMatch = (snapshot?.progress.defeated_opponents.length ?? 0) === 0;
      setPendingIntro({
        kind: 'story',
        caseNumberLabel: `CASE NO. 0${opp.tier}`,
        opponentId: opp.id,
        opponentName: opp.name,
        opponentTitle: opp.title,
        opponentSpriteId: opp.id,
        venue: opp.venue,
        question: opp.question,
        opponentPosition: opp.opponent_position,
        playerPosition: opp.player_position,
        targetScore: opp.target_score,
        timeLimitSecs: opp.time_limit_secs,
        showFirstMatchGuide: isFirstMatch || opp.tier === 1,
      });
    },
    [snapshot?.progress.defeated_opponents.length],
  );

  const handleRequestStartFreePlayPreset = useCallback(
    (
      persona: AiPersona,
      question: string,
      opponentPosition: string,
      playerPosition: string,
      openingSpiel: string,
    ) => {
      setPendingIntro({
        kind: 'freeplay',
        caseNumberLabel: 'FREE PLAY DOCKET',
        opponentId: `freeplay_${persona.id}`,
        opponentName: persona.name,
        opponentTitle: persona.title,
        opponentSpriteId: 'oracle',
        venue: 'Dialectic Automaton Chamber',
        question,
        opponentPosition,
        playerPosition,
        targetScore: persona.target_score,
        timeLimitSecs: persona.time_limit_secs,
        showFirstMatchGuide: (snapshot?.progress.unlocked_fallacies.length ?? 0) === 0,
        freeplayPayload: {
          personaId: persona.id,
          openingSpiel,
        },
      });
    },
    [snapshot?.progress.unlocked_fallacies.length],
  );

  const handleRequestStartFreePlayCustom = useCallback(
    async (persona: AiPersona, customTopic: string) => {
      setOpeningBusy(true);
      setOpeningError(null);
      try {
        const opened = await openCustomFreePlayTopic({
          personaId: persona.id,
          topic: customTopic,
        });
        handleRequestStartFreePlayPreset(
          persona,
          opened.question,
          opened.opponent_position,
          opened.player_position,
          opened.opening_spiel,
        );
      } catch (err) {
        setOpeningError(
          err instanceof Error ? err.message : 'Could not summon AI opponent for custom topic.',
        );
      } finally {
        setOpeningBusy(false);
      }
    },
    [handleRequestStartFreePlayPreset],
  );

  const handleBeginPendingCase = useCallback(() => {
    if (!pendingIntro) return;
    if (pendingIntro.kind === 'story') {
      void launchStoryMatchNow(pendingIntro.opponentId);
    } else if (pendingIntro.freeplayPayload) {
      void launchFreePlayNow({
        personaId: pendingIntro.freeplayPayload.personaId,
        question: pendingIntro.question,
        opponentPosition: pendingIntro.opponentPosition,
        playerPosition: pendingIntro.playerPosition,
        openingSpiel: pendingIntro.freeplayPayload.openingSpiel,
      });
    }
  }, [pendingIntro, launchStoryMatchNow, launchFreePlayNow]);

  const handleReturnToMenu = useCallback(() => {
    judgeAbortRef.current?.abort();
    judgeAbortRef.current = null;
    setSubmitError(null);
    setVerdictBanner(null);
    setRecordOpen(false);
    setPendingIntro(null);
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
          topic: snapshot.question || snapshot.topic,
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
      setDraft('');
      setSnapshot(nextSnap);

      // Show theatrical stamp celebration when match continues (Victory/Defeat goes straight to JudgmentModal)
      if (nextSnap.phase === 'active' && nextSnap.last_breakdown) {
        boot.wasm.set_ui_paused(true);
        setVerdictBanner({
          breakdown: nextSnap.last_breakdown,
          reaction: nextSnap.opponent_reaction,
        });
      }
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
      void launchStoryMatchNow(snapshot.opponent_id);
      return;
    }
    const last = lastFreePlayRef.current;
    if (last) {
      void launchFreePlayNow(last);
    }
  }, [snapshot, launchStoryMatchNow, launchFreePlayNow]);

  const handleNewRandomFreePlay = useCallback(() => {
    if (!boot || !snapshot) return;
    const packs = boot.freeplay.topic_packs;
    const pack = packs[Math.floor(Math.random() * packs.length)];
    const topic = pack?.topics[Math.floor(Math.random() * pack.topics.length)];
    const personaId = snapshot.persona_id ?? 'pundit';
    if (topic) {
      const q = topic.title.endsWith('?') ? topic.title : `${topic.title}?`;
      void launchFreePlayNow({
        personaId,
        question: q,
        opponentPosition: `Defends: ${topic.title}`,
        playerPosition: 'Argue the opposite side using terrible logic.',
        openingSpiel: topic.opponent_opening,
      });
    }
  }, [boot, snapshot, launchFreePlayNow]);

  const unlockedSet = useMemo(
    () => new Set(snapshot?.progress.unlocked_fallacies ?? []),
    [snapshot?.progress.unlocked_fallacies],
  );

  const nextStoryOpponent = useMemo(() => {
    if (!boot || !snapshot || snapshot.mode !== 'story') return null;
    const idx = boot.storyOpponents.findIndex((o) => o.id === snapshot.opponent_id);
    if (idx < 0 || idx + 1 >= boot.storyOpponents.length) return null;
    return boot.storyOpponents[idx + 1] ?? null;
  }, [boot, snapshot]);

  const newUnlocksThisMatch = useMemo(() => {
    const list: ScoredFallacy[] = [];
    for (const turn of snapshot?.history ?? []) {
      for (const item of turn.breakdown.items) {
        if (item.is_new_unlock) list.push(item);
      }
    }
    return list;
  }, [snapshot?.history]);

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-velvet-950 p-6">
        <div className="max-w-md rounded border-2 border-wax-400 bg-paper-100 p-6 text-center text-ink-950">
          <h1 className="font-pixel text-sm text-wax-500">ENGINE BOOT FAILED</h1>
          <p className="mt-3 text-sm text-ink-800">{bootError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded border border-brass-400 bg-wax-500 px-4 py-2 font-pixel text-xs text-paper-100"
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
        <div className="text-center">
          <img
            src="/ui/logo_fallacy_arena.png"
            alt="FALLACY ARENA"
            className="mx-auto h-24 w-auto pixelated"
          />
          <p className="mt-3 font-serif text-base italic text-paper-200">
            Preparing the courtroom…
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-velvet-950 text-paper-100">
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
          onPreviewOpponent={handlePreviewOpponent}
          onRequestStartStory={handleRequestStartStory}
          onRequestStartFreePlayPreset={handleRequestStartFreePlayPreset}
          onRequestStartFreePlayCustom={(p, t) => void handleRequestStartFreePlayCustom(p, t)}
          onOpenGrimoire={() => {
            setGrimoireFocusId(null);
            setGrimoireOpen(true);
          }}
          onOpenStudio={() => setStudioOpen(true)}
          onToggleMute={handleToggleMute}
        />
      ) : (
        <DebateArenaView
          wasm={boot.wasm}
          snapshot={snapshot}
          fallacies={boot.fallacies}
          muted={muted}
          submitError={submitError}
          draft={draft}
          overlayBlocking={anyOverlayPausesClock}
          onDraftChange={setDraft}
          onSnapshotSync={setSnapshot}
          onSubmitArgument={() => void handleSubmitArgument()}
          onCancelSubmission={handleCancelSubmission}
          onOpenGrimoire={(fid) => {
            setGrimoireFocusId(fid ?? null);
            setGrimoireOpen(true);
          }}
          onOpenRecord={() => setRecordOpen(true)}
          onToggleMute={handleToggleMute}
          onReturnToMenu={handleReturnToMenu}
        />
      )}

      {pendingIntro && (
        <CaseIntroductionModal
          open
          caseNumberLabel={pendingIntro.caseNumberLabel}
          opponentName={pendingIntro.opponentName}
          opponentTitle={pendingIntro.opponentTitle}
          opponentSpriteId={pendingIntro.opponentSpriteId}
          venue={pendingIntro.venue}
          question={pendingIntro.question}
          opponentPosition={pendingIntro.opponentPosition}
          playerPosition={pendingIntro.playerPosition}
          targetScore={pendingIntro.targetScore}
          timeLimitSecs={pendingIntro.timeLimitSecs}
          showFirstMatchGuide={pendingIntro.showFirstMatchGuide}
          onBegin={handleBeginPendingCase}
          onCancel={() => setPendingIntro(null)}
        />
      )}

      <ScoreSequenceOverlay
        breakdown={verdictBanner?.breakdown ?? null}
        opponentName={snapshot.opponent_name}
        opponentReaction={verdictBanner?.reaction ?? null}
        onDone={() => setVerdictBanner(null)}
        onInspectDetails={() => {
          setVerdictBanner(null);
          setRecordOpen(true);
        }}
      />

      <CourtRecordModal
        open={recordOpen}
        opponentName={snapshot.opponent_name}
        question={snapshot.question || snapshot.topic}
        history={snapshot.history}
        onClose={() => setRecordOpen(false)}
      />

      <JudgmentModal
        snapshot={snapshot}
        nextStoryOpponent={nextStoryOpponent}
        newUnlocks={newUnlocksThisMatch}
        onNextStoryOpponent={(nextId) => {
          const opp = boot.storyOpponents.find((o) => o.id === nextId);
          if (opp) handleRequestStartStory(opp);
        }}
        onRematch={handleRematch}
        onNewRandomFreePlay={handleNewRandomFreePlay}
        onOpenRecord={() => setRecordOpen(true)}
        onReturnToMenu={handleReturnToMenu}
      />

      <GrimoireDrawer
        open={grimoireOpen}
        fallacies={boot.fallacies}
        unlockedIds={unlockedSet}
        initialFallacyId={grimoireFocusId}
        onClose={() => setGrimoireOpen(false)}
      />

      <StudioModal open={studioOpen} onClose={() => setStudioOpen(false)} />
    </main>
  );
}
