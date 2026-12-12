#!/usr/bin/env python3
"""
Kevin Ngo / Starglade-inspired Nano Banana 3 Asset Pipeline for FALLACY ARENA:
1. Master Style Key -> 640x360 pixel-grid snapped stage_bg.png + unified 192-color palette
2. Stage Normal Map -> 640x360 tangent-space stage_normal.png for real-time 2D WASM lighting
3. Character 2x2 sheets -> border flood-fill magenta chroma-key + despill + 4x(96x96) pixel-grid strips
4. Painted Spectrogram 2x3 sheet -> 6 real .wav sound effects via log-frequency spectral synthesis!
"""

import colorsys
import json
import math
import os
import struct
import sys
import wave
from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path("/Users/mrodhansen/projects/fallacy-arena")
RAW_DIR = ROOT / "assets_raw"
OUT_SPRITES = ROOT / "web" / "public" / "sprites"
OUT_SFX = ROOT / "web" / "public" / "sfx"
OUT_SPECS = OUT_SFX / "spectrograms"

OUT_SPRITES.mkdir(parents=True, exist_ok=True)
OUT_SFX.mkdir(parents=True, exist_ok=True)
OUT_SPECS.mkdir(parents=True, exist_ok=True)

STAGE_W, STAGE_H = 640, 360
FRAME_SIZE = 96

CHARACTERS = [
    "player",
    "barnaby",
    "brenda",
    "chadwick",
    "rex",
    "evelyn",
    "aristotle_ix",
    "oracle",
]

SFX_GRID = [
    ("fallacy_hit", 0, 0, 0.70),
    ("gavel_slam", 0, 1, 0.60),
    ("combo_fanfare", 0, 2, 1.00),
    ("mythic_strike", 1, 0, 1.20),
    ("logic_boo", 1, 1, 1.05),
    ("victory_chime", 1, 2, 1.20),
]


def snap_stage_and_palette():
    src = RAW_DIR / "stage_bg.jpg"
    if not src.exists():
        src = RAW_DIR / "stage_bg.png"
    img = Image.open(src).convert("RGB")
    # Paint large, then snap cleanly to 640x360 pixel grid
    snapped = img.resize((STAGE_W, STAGE_H), Image.Resampling.BOX)
    # Extract cohesive 192-color master palette (one solid color per cell)
    quant = snapped.quantize(colors=192, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    palette_rgb = quant.convert("RGB")
    out_path = OUT_SPRITES / "stage_bg.png"
    palette_rgb.save(out_path, optimize=True)
    print(f"[stage] Saved {out_path} ({STAGE_W}x{STAGE_H}, 192-color unified palette)")
    return quant


def snap_normal_map():
    src = RAW_DIR / "stage_normal.jpg"
    if not src.exists():
        src = RAW_DIR / "stage_normal.png"
    img = Image.open(src).convert("RGB")
    snapped = img.resize((STAGE_W, STAGE_H), Image.Resampling.BILINEAR)
    px = snapped.load()
    # Renormalize every pixel to a valid tangent-space unit normal (z > 0)
    for y in range(STAGE_H):
        for x in range(STAGE_W):
            r, g, b = px[x, y]
            nx = (r / 255.0) * 2.0 - 1.0
            ny = (g / 255.0) * 2.0 - 1.0
            nz = max(0.25, (b / 255.0) * 2.0 - 1.0)
            mag = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            nx, ny, nz = nx / mag, ny / mag, nz / mag
            px[x, y] = (
                max(0, min(255, int((nx * 0.5 + 0.5) * 255))),
                max(0, min(255, int((ny * 0.5 + 0.5) * 255))),
                max(128, min(255, int((nz * 0.5 + 0.5) * 255))),
            )
    out_path = OUT_SPRITES / "stage_normal.png"
    snapped.save(out_path, optimize=True)
    print(f"[normal] Saved {out_path} ({STAGE_W}x{STAGE_H}, normalized tangent space)")


def is_magenta_bg(r, g, b, strict=False):
    # Pure magenta is (255, 0, 255). Handle JPEG compression & pink-magenta halos.
    if r > 165 and b > 165 and g < 115 and (r - g) > 75 and (b - g) > 75:
        return True
    if not strict:
        # Softer magenta-pink fringe connected to background
        if r > 140 and b > 140 and g < 135 and (r - g) > 45 and (b - g) > 45 and abs(r - b) < 70:
            return True
    return False


def chroma_key_quadrant(quad_img: Image.Image) -> Image.Image:
    rgba = quad_img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Sample the 4 corners to verify background color (fallback to magenta)
    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_magenta_bg(r, g, b):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if is_magenta_bg(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))

    # Flood-fill from border through all magenta background pixels
    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_magenta_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Also clear any isolated interior holes of strict pure magenta (e.g. between arm and torso)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and is_magenta_bg(r, g, b, strict=True):
                px[x, y] = (0, 0, 0, 0)

    # Despill 1-2px magenta fringe on edge pixels adjacent to transparency
    for _pass in range(2):
        to_clear = []
        to_despill = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                has_trans = (
                    px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or
                    px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0
                )
                if not has_trans:
                    continue
                if r > 130 and b > 130 and g < 125 and (r - g) > 35 and (b - g) > 35:
                    to_clear.append((x, y))
                elif (r + b) > 2 * g + 60 and abs(r - b) < 80:
                    # Clamp magenta spill toward neutral dark outline
                    nr = min(r, max(g + 12, int(r * 0.55)))
                    nb = min(b, max(g + 12, int(b * 0.55)))
                    to_despill.append((x, y, (nr, g, nb, 255)))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
        for x, y, col in to_despill:
            px[x, y] = col

    return rgba


def process_character_sheet(name: str):
    src = RAW_DIR / f"{name}.jpg"
    if not src.exists():
        src = RAW_DIR / f"{name}.png"
    if not src.exists():
        print(f"[warn] Missing raw sprite sheet for {name}: {src}")
        return

    img = Image.open(src).convert("RGBA")
    w, h = img.size
    hw, hh = w // 2, h // 2
    # Quadrants: TL=Idle(0), TR=Argue(1), BL=Shocked/Smug(2), BR=Defeated/Shocked(3)
    quads = [
        img.crop((0, 0, hw, hh)),
        img.crop((hw, 0, w, hh)),
        img.crop((0, hh, hw, h)),
        img.crop((hw, hh, w, h)),
    ]

    strip = Image.new("RGBA", (FRAME_SIZE * 4, FRAME_SIZE), (0, 0, 0, 0))
    for i, quad in enumerate(quads):
        keyed = chroma_key_quadrant(quad)
        bbox = keyed.getbbox()
        if not bbox:
            continue
        cropped = keyed.crop(bbox)
        cw, ch = cropped.size
        # Fit character cleanly into 88x90 area, bottom-aligned on pixel grid
        scale = min(88.0 / cw, 90.0 / ch)
        tw = max(1, int(round(cw * scale)))
        th = max(1, int(round(ch * scale)))

        # Crisp pixel-art downscale: RGB with BOX then alpha hard-thresholded for razor edges
        rgb_small = cropped.convert("RGB").resize((tw, th), Image.Resampling.BOX)
        # Quantize character frame to crisp 48 colors (true 16-bit sprite look, zero mush)
        rgb_q = rgb_small.quantize(colors=48, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
        alpha_small = cropped.split()[3].resize((tw, th), Image.Resampling.BOX)
        alpha_hard = alpha_small.point(lambda v: 255 if v >= 128 else 0)

        frame = Image.new("RGBA", (tw, th))
        frame.paste(rgb_q, (0, 0))
        frame.putalpha(alpha_hard)

        ox = i * FRAME_SIZE + (FRAME_SIZE - tw) // 2
        oy = FRAME_SIZE - th - 2
        strip.paste(frame, (ox, oy), frame)

    out_path = OUT_SPRITES / f"{name}.png"
    strip.save(out_path, optimize=True)
    print(f"[sprite] Saved {out_path} ({strip.size[0]}x{strip.size[1]}, 4 crisp frames)")


def spectrogram_to_wav(spec_img: Image.Image, out_wav: Path, duration_s: float, sr: int = 22050):
    """
    Convert a Nano Banana painted spectrogram image directly into a WAV sound effect!
    Time runs left -> right across columns; log-frequency runs 80 Hz (bottom) -> 10 kHz (top).
    Uses multi-band phase-coherent additive oscillator bank with smooth frame envelopes —
    pure Python stdlib + PIL, zero heavy dependencies, clean musical/punchy retro SFX!
    """
    # Downsample spectrogram to compact time x freq matrix
    n_bands = 72
    n_frames = max(32, int(duration_s * 60))
    gray = spec_img.convert("RGB").resize((n_frames, n_bands), Image.Resampling.BOX)
    px = gray.load()

    # Log-spaced frequencies from 85 Hz (bottom row) to 9500 Hz (top row)
    f_min, f_max = 85.0, 9500.0
    freqs = [
        f_min * ((f_max / f_min) ** ((n_bands - 1 - row) / (n_bands - 1)))
        for row in range(n_bands)
    ]

    # Extract normalized energy matrix (threshold black floor so background is pure silence)
    energy = [[0.0] * n_frames for _ in range(n_bands)]
    max_e = 0.0
    for row in range(n_bands):
        for col in range(n_frames):
            r, g, b = px[col, row]
            lum = (0.35 * r + 0.50 * g + 0.15 * b) / 255.0
            val = max(0.0, (lum - 0.10) / 0.90) ** 1.65
            energy[row][col] = val
            if val > max_e:
                max_e = val

    if max_e < 1e-4:
        max_e = 1.0

    # Keep top energetic bands per frame to avoid muddy broadband hiss while keeping sharp transients
    total_samples = int(sr * duration_s)
    samples = [0.0] * total_samples
    frame_len = total_samples / n_frames

    # Deterministic per-band initial phase (golden-ratio spread avoids harsh peak alignment)
    phases = [(i * 2.39996323) % (2.0 * math.pi) for i in range(n_bands)]
    twopi_over_sr = 2.0 * math.pi / sr

    for row in range(n_bands):
        row_e = energy[row]
        if max(row_e) < 0.04 * max_e:
            continue
        freq = freqs[row]
        # Slight perceptual weighting so lows & mids feel punchy and highs aren't piercing
        weight = 1.0 / (1.0 + (freq / 3200.0) ** 0.75)
        phase = phases[row]
        dphi = freq * twopi_over_sr
        for col in range(n_frames):
            e0 = row_e[col] / max_e
            e1 = (row_e[col + 1] / max_e) if (col + 1 < n_frames) else 0.0
            if e0 < 0.02 and e1 < 0.02:
                phase = (phase + dphi * frame_len) % (2.0 * math.pi)
                continue
            s0 = int(col * frame_len)
            s1 = min(total_samples, int((col + 1) * frame_len))
            span = max(1, s1 - s0)
            inv_span = 1.0 / span
            for idx in range(s0, s1):
                t = (idx - s0) * inv_span
                amp = (e0 + (e1 - e0) * t) * weight
                samples[idx] += amp * math.sin(phase)
                phase += dphi
            phase %= (2.0 * math.pi)

    # Apply smooth 6ms fade-in and 20ms fade-out, normalize to 0.85 peak
    fade_in = min(total_samples // 4, int(sr * 0.006))
    fade_out = min(total_samples // 3, int(sr * 0.025))
    for i in range(fade_in):
        samples[i] *= i / max(1, fade_in)
    for i in range(fade_out):
        samples[total_samples - 1 - i] *= i / max(1, fade_out)

    peak = max((abs(s) for s in samples), default=1.0) or 1.0
    gain = 0.82 / peak

    pcm = bytearray()
    for s in samples:
        v = max(-32767, min(32767, int(s * gain * 32767)))
        pcm.extend(struct.pack("<h", v))

    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(pcm))
    print(f"[sfx] Synthesized {out_wav.name} from Nano Banana spectrogram ({duration_s:.2f}s, {len(pcm)//2} samples)")


def process_spectrograms():
    src = RAW_DIR / "sfx_spectrograms.jpg"
    if not src.exists():
        src = RAW_DIR / "sfx_spectrograms.png"
    if not src.exists():
        print(f"[warn] Missing raw spectrogram sheet: {src}")
        return

    img = Image.open(src).convert("RGB")
    w, h = img.size
    cw, ch = w // 3, h // 2
    pad_x = int(cw * 0.04)
    pad_y = int(ch * 0.06)

    for name, row, col, dur in SFX_GRID:
        x0 = col * cw + pad_x
        y0 = row * ch + pad_y
        x1 = (col + 1) * cw - pad_x
        y1 = (row + 1) * ch - pad_y
        tile = img.crop((x0, y0, x1, y1))
        tile.resize((240, 120), Image.Resampling.BOX).save(OUT_SPECS / f"{name}.png", optimize=True)
        spectrogram_to_wav(tile, OUT_SFX / f"{name}.wav", dur)


def main():
    snap_stage_and_palette()
    snap_normal_map()
    for name in CHARACTERS:
        process_character_sheet(name)
    process_spectrograms()
    print("[pipeline] All Nano Banana assets processed cleanly!")


if __name__ == "__main__":
    main()
