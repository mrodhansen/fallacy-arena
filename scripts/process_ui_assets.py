#!/usr/bin/env python3
"""
Process Astra 6.3's Nano Banana UI assets & consistent 4-frame chest-up bust portraits:
- Chroma-key #FF00FF magenta cleanly with edge despill
- Snap onto crisp 16-bit pixel grids
- Build consistent chest-up 384x96 (4 x 96x96) bust portraits for all 8 characters from assets_raw/
"""

from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path("/Users/mrodhansen/projects/fallacy-arena")
RAW_DIR = ROOT / "assets_raw"
OUT_UI = ROOT / "web" / "public" / "ui"
OUT_PORTRAITS = OUT_UI / "portraits"

OUT_UI.mkdir(parents=True, exist_ok=True)
OUT_PORTRAITS.mkdir(parents=True, exist_ok=True)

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


def is_magenta_bg(r, g, b, strict=False):
    if r > 165 and b > 165 and g < 115 and (r - g) > 75 and (b - g) > 75:
        return True
    if not strict:
        if r > 135 and b > 135 and g < 135 and (r - g) > 40 and (b - g) > 40 and abs(r - b) < 75:
            return True
    return False


def chroma_key(img: Image.Image, clear_interior: bool = True) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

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

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_magenta_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    if clear_interior:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and is_magenta_bg(r, g, b, strict=True):
                    px[x, y] = (0, 0, 0, 0)

    for _ in range(2):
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
                elif (r + b) > 2 * g + 55 and abs(r - b) < 85:
                    nr = min(r, max(g + 10, int(r * 0.52)))
                    nb = min(b, max(g + 10, int(b * 0.52)))
                    to_despill.append((x, y, (nr, g, nb, 255)))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
        for x, y, col in to_despill:
            px[x, y] = col

    return rgba


def snap_rgba(rgba: Image.Image, target_w: int, target_h: int, colors: int = 64) -> Image.Image:
    rgb_small = rgba.convert("RGB").resize((target_w, target_h), Image.Resampling.BOX)
    rgb_q = rgb_small.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    alpha_small = rgba.split()[3].resize((target_w, target_h), Image.Resampling.BOX)
    alpha_hard = alpha_small.point(lambda v: 255 if v >= 128 else 0)
    out = Image.new("RGBA", (target_w, target_h))
    out.paste(rgb_q, (0, 0))
    out.putalpha(alpha_hard)
    return out


def process_logo():
    src = RAW_DIR / "logo_fallacy_arena.jpg"
    if not src.exists():
        print("[warn] Missing logo_fallacy_arena.jpg")
        return
    keyed = chroma_key(Image.open(src))
    bbox = keyed.getbbox()
    if bbox:
        keyed = keyed.crop(bbox)
    cw, ch = keyed.size
    scale = min(384.0 / cw, 128.0 / ch)
    tw, th = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    out = snap_rgba(keyed, tw, th, colors=64)
    out.save(OUT_UI / "logo_fallacy_arena.png", optimize=True)
    print(f"[ui] Saved logo_fallacy_arena.png ({tw}x{th})")


def process_curtains():
    src = RAW_DIR / "curtain_wings.jpg"
    if not src.exists():
        print("[warn] Missing curtain_wings.jpg")
        return
    keyed = chroma_key(Image.open(src))
    out = snap_rgba(keyed, 640, 360, colors=96)
    out.save(OUT_UI / "curtain_wings.png", optimize=True)
    print("[ui] Saved curtain_wings.png (640x360)")


def process_desk():
    src = RAW_DIR / "lawyer_desk.jpg"
    if not src.exists():
        print("[warn] Missing lawyer_desk.jpg")
        return
    keyed = chroma_key(Image.open(src))
    bbox = keyed.getbbox()
    if bbox:
        # Keep full width, crop transparent magenta sky above the desk edge
        keyed = keyed.crop((0, bbox[1], keyed.size[0], keyed.size[1]))
    cw, ch = keyed.size
    target_w = 640
    target_h = max(64, min(180, int(round(ch * (target_w / cw)))))
    out = snap_rgba(keyed, target_w, target_h, colors=64)
    out.save(OUT_UI / "lawyer_desk.png", optimize=True)
    print(f"[ui] Saved lawyer_desk.png ({target_w}x{target_h})")


def process_props():
    src = RAW_DIR / "ui_props.jpg"
    if not src.exists():
        print("[warn] Missing ui_props.jpg")
        return
    img = Image.open(src).convert("RGBA")
    w, h = img.size
    hw, hh = w // 2, h // 2
    specs = [
        ("proclamation_banner.png", (0, 0, hw, hh), (320, 72)),
        ("objection_button.png", (hw, 0, w, hh), (144, 48)),
        ("pocket_watch.png", (0, hh, hw, h), (56, 56)),
        ("wax_seal.png", (hw, hh, w, h), (64, 64)),
    ]
    for filename, box, (max_w, max_h) in specs:
        quad = img.crop(box)
        keyed = chroma_key(quad)
        bbox = keyed.getbbox()
        if bbox:
            keyed = keyed.crop(bbox)
        cw, ch = keyed.size
        scale = min(max_w / cw, max_h / ch)
        tw, th = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
        out = snap_rgba(keyed, tw, th, colors=48)
        out.save(OUT_UI / filename, optimize=True)
        print(f"[ui] Saved {filename} ({tw}x{th})")


def build_bust_portraits():
    """
    Create consistent chest-up 96x96 bust portraits (4 frames = 384x96 strip) for every character
    so faces occupy ~55-65% of the portrait box consistently across Barnaby, Brenda, Evelyn, etc.
    """
    # Barnaby's raw sheet is already waist-up (taller crop); full-body sheets need tighter upper-torso crop
    crop_ratio_by_char = {
        "barnaby": 0.72,
        "player": 0.46,
        "brenda": 0.46,
        "chadwick": 0.46,
        "rex": 0.48,
        "evelyn": 0.48,
        "aristotle_ix": 0.48,
        "oracle": 0.54,
    }
    size = 96
    for name in CHARACTERS:
        src = RAW_DIR / f"{name}.jpg"
        if not src.exists():
            print(f"[warn] Missing {src}")
            continue
        img = Image.open(src).convert("RGBA")
        w, h = img.size
        hw, hh = w // 2, h // 2
        quads = [
            img.crop((0, 0, hw, hh)),
            img.crop((hw, 0, w, hh)),
            img.crop((0, hh, hw, h)),
            img.crop((hw, hh, w, h)),
        ]
        strip = Image.new("RGBA", (size * 4, size), (0, 0, 0, 0))
        ratio = crop_ratio_by_char.get(name, 0.50)

        for i, quad in enumerate(quads):
            keyed = chroma_key(quad)
            bbox = keyed.getbbox()
            if not bbox:
                continue
            x0, y0, x1, y1 = bbox
            bw = x1 - x0
            bh = y1 - y0
            # Frame 3 (defeated) can crouch/kneel so allow a slightly taller crop for frame 3
            frame_ratio = min(0.85, ratio * 1.25) if i == 3 else ratio
            bust_h = max(16, int(round(bh * frame_ratio)))
            bust_y1 = min(quad.size[1], y0 + bust_h)

            # Find horizontal centroid of upper head/shoulders region so face is dead-center!
            upper = keyed.crop((x0, y0, x1, bust_y1))
            ub = upper.getbbox()
            if ub:
                ux0, uy0, ux1, uy1 = ub
                cx = x0 + (ux0 + ux1) // 2
            else:
                cx = (x0 + x1) // 2

            # Square viewport slightly taller than bust_h so head never clips at top
            side = max(bust_h, int(round(bw * 0.65)))
            pad_top = int(round(side * 0.08))
            crop_x0 = cx - side // 2
            crop_y0 = y0 - pad_top
            crop_x1 = crop_x0 + side
            crop_y1 = crop_y0 + side

            # Safely paste into a transparent square canvas so out-of-bounds edges stay transparent
            sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            src_x0 = max(0, crop_x0)
            src_y0 = max(0, crop_y0)
            src_x1 = min(quad.size[0], crop_x1)
            src_y1 = min(quad.size[1], crop_y1)
            if src_x1 > src_x0 and src_y1 > src_y0:
                piece = keyed.crop((src_x0, src_y0, src_x1, src_y1))
                sq.paste(piece, (src_x0 - crop_x0, src_y0 - crop_y0), piece)

            bust = snap_rgba(sq, size, size, colors=48)
            strip.paste(bust, (i * size, 0), bust)

        out_path = OUT_PORTRAITS / f"{name}.png"
        strip.save(out_path, optimize=True)
        print(f"[portrait] Saved {out_path.name} ({strip.size[0]}x{strip.size[1]})")


def main():
    process_logo()
    process_curtains()
    process_desk()
    process_props()
    build_bust_portraits()
    print("[ui-pipeline] Complete!")


if __name__ == "__main__":
    main()
