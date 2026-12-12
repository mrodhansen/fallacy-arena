import { useEffect, useState } from 'react';
import { loadBustPortraitFrames } from '../spriteLoader';
import type { SpritePose } from '../schemas';

const POSE_TO_FRAME: Record<SpritePose, number> = {
  idle: 0,
  argue: 1,
  react: 2,
  fainted: 3,
};

interface CharacterPortraitProps {
  spriteId: string;
  pose?: SpritePose;
  alt: string;
  sizeClass?: string;
}

export function CharacterPortrait({
  spriteId,
  pose = 'idle',
  alt,
  sizeClass = 'h-20 w-20',
}: CharacterPortraitProps) {
  const [frames, setFrames] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    void loadBustPortraitFrames(spriteId)
      .then((list) => {
        if (active) setFrames(list);
      })
      .catch(() => {
        if (active) setFrames(null);
      });
    return () => {
      active = false;
    };
  }, [spriteId]);

  const src = frames?.[POSE_TO_FRAME[pose]] ?? frames?.[0] ?? null;

  if (!src) {
    return (
      <div
        className={`${sizeClass} flex shrink-0 items-center justify-center rounded bg-velvet-900 font-pixel text-xs text-brass-400`}
        aria-label={alt}
      >
        ...
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={`${sizeClass} shrink-0 object-contain pixelated`}
    />
  );
}
