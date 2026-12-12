import { assetUrl } from './assetUrl';

export type SfxName =
  | 'fallacy_hit'
  | 'gavel_slam'
  | 'combo_fanfare'
  | 'mythic_strike'
  | 'logic_boo'
  | 'victory_chime';

export const ALL_SFX: ReadonlyArray<{
  id: SfxName;
  label: string;
  description: string;
  wavUrl: string;
  spectrogramUrl: string;
}> = [
  {
    id: 'fallacy_hit',
    label: 'Fallacy Zap',
    description: 'Vertical lightning strike into twin descending harmonic ribbons.',
    wavUrl: assetUrl('sfx/fallacy_hit.wav'),
    spectrogramUrl: assetUrl('sfx/spectrograms/fallacy_hit.png'),
  },
  {
    id: 'gavel_slam',
    label: 'Gavel Slam',
    description: 'Full-spectrum crack tapering into a heavy low-frequency wood thump.',
    wavUrl: assetUrl('sfx/gavel_slam.wav'),
    spectrogramUrl: assetUrl('sfx/spectrograms/gavel_slam.png'),
  },
  {
    id: 'combo_fanfare',
    label: 'Combo Fanfare',
    description: 'Three rising stepped harmonic ribbon stacks.',
    wavUrl: assetUrl('sfx/combo_fanfare.wav'),
    spectrogramUrl: assetUrl('sfx/spectrograms/combo_fanfare.png'),
  },
  {
    id: 'mythic_strike',
    label: 'Mythic Strike',
    description: 'Sub-bass rumble ignited with high crystalline star sparks.',
    wavUrl: assetUrl('sfx/mythic_strike.wav'),
    spectrogramUrl: assetUrl('sfx/spectrograms/mythic_strike.png'),
  },
  {
    id: 'logic_boo',
    label: 'Genuine Logic Boo',
    description: 'Sad drooping downward trombone ledges.',
    wavUrl: assetUrl('sfx/logic_boo.wav'),
    spectrogramUrl: assetUrl('sfx/spectrograms/logic_boo.png'),
  },
  {
    id: 'victory_chime',
    label: 'Victory Chime',
    description: 'Four staggered ascending chord bars sustaining together.',
    wavUrl: assetUrl('sfx/victory_chime.wav'),
    spectrogramUrl: assetUrl('sfx/spectrograms/victory_chime.png'),
  },
];

const MUTE_KEY = 'fallacy_arena_muted_v1';

class SoundManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private muted: boolean;

  constructor() {
    this.muted = typeof window !== 'undefined' && window.localStorage.getItem(MUTE_KEY) === '1';
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private async loadBuffer(name: string): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(name);
    if (existing) return existing;
    const inflight = this.loading.get(name);
    if (inflight) return inflight;

    const entry = ALL_SFX.find((s) => s.id === name);
    if (!entry) return null;

    const promise = (async () => {
      const ctx = this.ensureContext();
      if (!ctx) return null;
      try {
        const res = await fetch(entry.wavUrl);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(name, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(name);
      }
    })();

    this.loading.set(name, promise);
    return promise;
  }

  public preloadAll(): void {
    for (const item of ALL_SFX) {
      void this.loadBuffer(item.id);
    }
  }

  public async play(name: string): Promise<void> {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const buf = await this.loadBuffer(name);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = 0.55;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  public playUiTick(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.035);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.045);
  }
}

export const soundManager = new SoundManager();
