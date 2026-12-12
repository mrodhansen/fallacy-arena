import { useEffect } from 'react';
import { ALL_SFX, soundManager } from '../audio';
import { assetUrl } from '../assetUrl';

interface StudioModalProps {
  open: boolean;
  onClose: () => void;
}

export function StudioModal({ open, onClose }: StudioModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex h-dvh items-center justify-center bg-velvet-950/85 p-2.5 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nano Banana Studio"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded border-2 border-brass-500 bg-velvet-900 shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b-2 border-mahogany-700 bg-mahogany-950 px-4 py-3 sm:items-center sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-pixel text-xs text-brass-300 sm:text-sm">
              NANO BANANA CRAFT STUDIO
            </h2>
            <p className="mt-1 font-mono text-base leading-tight text-parchment-200 sm:text-lg">
              Style Key, 2D Normal-Map Lighting, Pixel-Grid Sprites &amp; Painted Sound Effects
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded border border-brass-500 bg-velvet-900 px-3 py-1.5 font-pixel text-xs text-parchment-100 hover:bg-mahogany-800"
          >
            CLOSE
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded border border-mahogany-700 bg-velvet-950 p-3">
              <div className="mb-2 font-pixel text-xs text-brass-400">STAGE ALBEDO (192-COLOR SNAP)</div>
              <img
                src={assetUrl('sprites/stage_bg.png')}
                alt="Pixel-grid snapped tribunal stage"
                className="w-full rounded border border-velvet-700 pixelated"
              />
            </div>
            <div className="rounded border border-mahogany-700 bg-velvet-950 p-3">
              <div className="mb-2 font-pixel text-xs text-logic-400">STAGE NORMAL MAP (WASM 2D LIT)</div>
              <img
                src={assetUrl('sprites/stage_normal.png')}
                alt="Tangent-space normal map used by WebAssembly lighting"
                className="w-full rounded border border-velvet-700 pixelated"
              />
            </div>
          </div>

          <div>
            <h3 className="font-pixel text-xs text-brass-300">
              PAINTED SPECTROGRAM SOUND EFFECTS (CLICK TO AUDITION)
            </h3>
            <p className="mt-1 text-xs text-parchment-300">
              Each sound effect started as a spectrogram image painted by Nano Banana on pure black,
              then synthesized directly from pixels into playable audio waveforms.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {ALL_SFX.map((sfx) => (
                <button
                  key={sfx.id}
                  type="button"
                  onClick={() => void soundManager.play(sfx.id)}
                  className="group rounded border border-velvet-700 bg-velvet-950 p-2.5 text-left transition hover:border-brass-400 hover:bg-mahogany-950"
                >
                  <img
                    src={sfx.spectrogramUrl}
                    alt={`${sfx.label} spectrogram`}
                    className="h-20 w-full rounded border border-velvet-800 object-cover"
                  />
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-pixel text-xs text-brass-300 group-hover:text-brass-200">
                      {sfx.label}
                    </span>
                    <span className="font-mono text-base text-logic-400">PLAY</span>
                  </div>
                  <p className="mt-1 text-xs text-parchment-300">{sfx.description}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
