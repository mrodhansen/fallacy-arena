import { useEffect, useRef } from 'react';
import type { FallacyArenaWasm } from '../wasm-pkg/fallacy_wasm';
import { MatchStateSnapshotSchema, parseJsonBoundary, type MatchStateSnapshot } from '../schemas';
import { soundManager } from '../audio';

interface StageCanvasProps {
  wasm: FallacyArenaWasm;
  onSnapshotSync: (next: MatchStateSnapshot) => void;
  className?: string;
}

export function StageCanvas({ wasm, onSnapshotSync, className = '' }: StageCanvasProps) {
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
    <canvas
      ref={canvasRef}
      width={640}
      height={360}
      className={`block aspect-video pixelated bg-velvet-950 ${className}`}
    />
  );
}
