import { assetUrl } from './assetUrl';

export interface DecodedRgba {
  width: number;
  height: number;
  rgba: Uint8Array;
}

const decodedCache = new Map<string, Promise<DecodedRgba>>();
const bustFrameCache = new Map<string, Promise<string[]>>();

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite asset: ${url}`));
    img.src = url;
  });
}

export function loadImageRgba(url: string): Promise<DecodedRgba> {
  const cached = decodedCache.get(url);
  if (cached) return cached;

  const p = (async () => {
    const img = await loadHtmlImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('2D canvas context unavailable for sprite decoding');
    }
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return {
      width: canvas.width,
      height: canvas.height,
      rgba: new Uint8Array(data.data.buffer),
    };
  })();

  decodedCache.set(url, p);
  return p;
}

/**
 * Extract all 4 chest-up bust portrait frames (idle, argue, react/shocked, defeated)
 * from /ui/portraits/<spriteId>.png as crisp data URLs.
 */
export function loadBustPortraitFrames(spriteId: string): Promise<string[]> {
  const cached = bustFrameCache.get(spriteId);
  if (cached) return cached;

  const p = (async () => {
    const img = await loadHtmlImage(assetUrl(`ui/portraits/${spriteId}.png`));
    const frameW = Math.floor(img.naturalWidth / 4);
    const frameH = img.naturalHeight;
    const urls: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = frameW;
      canvas.height = frameH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('2D canvas context unavailable for portrait extraction');
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, i * frameW, 0, frameW, frameH, 0, 0, frameW, frameH);
      urls.push(canvas.toDataURL('image/png'));
    }
    return urls;
  })();

  bustFrameCache.set(spriteId, p);
  return p;
}
