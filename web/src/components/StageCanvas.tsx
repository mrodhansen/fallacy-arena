import { useEffect, useRef } from 'react';
import type { FallacyArenaWasm } from '../wasm-pkg/fallacy_wasm';
import { MatchStateSnapshotSchema, parseJsonBoundary, type MatchStateSnapshot } from '../schemas';
import { soundManager } from '../audio';

interface StageCanvasProps {
  wasm: FallacyArenaWasm;
  snapshot: MatchStateSnapshot;
  onSnapshotSync: (next: MatchStateSnapshot) => void;
  compact?: boolean;
}

export function StageCanvas({ wasm, snapshot, onSnapshotSync, compact = false }: StageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onSyncRef = useRef(onSnapshotSync);
  onSyncRef.current = onSnapshotSync;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let syncAccumMs = 0;

    const frame = (now: number) => {
      const dtMs = Math.max(1, Math.min(80, Math.round(now - lastTs)));
      lastTs = now;

      wasm.tick_and_render(dtMs, ctx);

      syncAccumMs += dtMs;
      if (syncAccumMs >= 100) {
        syncAccumMs = 0;
        const next = parseJsonBoundary(wasm.get_state_json(), MatchStateSnapshotSchema);
        if (next.pending_sfx.length > 0) {
          for (const sfx of next.pending_sfx) {
            void soundManager.play(sfx);
          }
        }
        onSyncRef.current(next);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [wasm]);

  return (
    <div className="relative flex justify-center overflow-hidden rounded border-2 border-brass-500 bg-velvet-950 shadow-2xl">
      <canvas
        ref={canvasRef}
        width={640}
        height={360}
        className={`block aspect-video pixelated bg-velvet-950 ${
          compact ? 'w-full' : 'h-full max-h-stage w-auto max-w-full'
        }`}
      />

      {!compact && snapshot.current_crowd_bark && snapshot.phase !== 'menu' && (
        <div className="pointer-events-none absolute inset-x-3 top-2 flex justify-center">
          <div className="rounded border border-brass-400 bg-velvet-950/90 px-3 py-1 text-center font-pixel text-xs text-brass-300 shadow-lg">
            {snapshot.current_crowd_bark}
          </div>
        </div>
      )}

      {!compact && snapshot.phase === 'judging' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-velvet-950/35">
          <div className="animate-pulse rounded border-2 border-brass-300 bg-mahogany-950/95 px-5 py-3 text-center shadow-2xl">
            <div className="font-pixel text-xs text-brass-300">THE JUDGE DELIBERATES...</div>
            <div className="mt-1 font-mono text-lg text-parchment-200">
              TIMER PAUSED — SCANNING 75 FALLACIES
            </div>
          </div>
        </div>
      )}

      {!compact && snapshot.phase === 'victory' && (
        <div className="pointer-events-none absolute inset-x-4 bottom-3 flex justify-center">
          <div className="rounded border-2 border-rarity-mythic bg-mahogany-950/95 px-5 py-2 text-center shadow-2xl">
            <span className="font-pixel text-sm text-rarity-mythic">
              OBJECTION SUSTAINED — YOU WIN!
            </span>
          </div>
        </div>
      )}

      {!compact && snapshot.phase === 'defeat' && (
        <div className="pointer-events-none absolute inset-x-4 bottom-3 flex justify-center">
          <div className="rounded border-2 border-crimson-500 bg-velvet-950/95 px-5 py-2 text-center shadow-2xl">
            <span className="font-pixel text-sm text-crimson-500">
              TIME EXPIRED — LOGIC PREVAILED!
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
