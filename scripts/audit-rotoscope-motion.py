#!/usr/bin/env python3
"""
Audit motion fidelity between locked-camera 3D reference frames and redrawn
watercolor frames to catch collapsed/frozen poses or teleporting limbs BEFORE
final assembly.

What it produces:
1. Console report comparing consecutive-frame motion inside the active 3D motion
   bounding box (ROI): flags any step where the 3D reference moved significantly
   but the watercolor frames stayed frozen, or where a single step jumps abruptly
   (teleporting hands/limbs).
2. A zoomed side-by-side visual comparison strip (`--out-strip`) showing the
   cropped moving ROI (3D reference on top, watercolor frame directly below) for
   every frame in chronological order so visual inspection is unmistakable.

Usage:
  python3 scripts/audit-rotoscope-motion.py \
    --manifest work/rotoscope/shot1/manifest.json \
    --ref-dir work/rotoscope/shot1/raw_ref \
    --gen-dir work/rotoscope/shot1/sliced \
    --out-strip out/MyReel_shot1_motion_qa.png
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import List, Tuple

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat


def load_rgb(path: Path, size: Tuple[int, int] | None = None) -> Image.Image:
    im = Image.open(path).convert("RGB")
    if size is not None and im.size != size:
        im = im.resize(size, Image.Resampling.LANCZOS)
    return im


def find_ref_file(ref_dir: Path, source_frame: int, local_idx: int) -> Path:
    candidates = [
        ref_dir / f"f_{source_frame:04d}.png",
        ref_dir / f"frame_{source_frame:04d}.png",
        ref_dir / f"{source_frame:04d}.png",
        ref_dir / f"f_{local_idx:04d}.png",
        ref_dir / f"frame_{local_idx + 1:02d}.png",
        ref_dir / f"frame_{local_idx + 1:04d}.png",
    ]
    for c in candidates:
        if c.exists():
            return c
    raise FileNotFoundError(
        f"Could not locate 3D reference frame for source_frame={source_frame} in {ref_dir}"
    )


def compute_active_roi(ref_imgs: List[Image.Image]) -> Tuple[int, int, int, int]:
    """Find bounding box covering where consecutive 3D reference frames move (fade-immune)."""
    w, h = ref_imgs[0].size
    accum = Image.new("L", (w, h), 0)
    for a, b in zip(ref_imgs[:-1], ref_imgs[1:]):
        diff = ImageChops.difference(a, b).convert("L")
        # Ignore global crossfade/fade-out frames where >40% of the entire screen shifts at once
        if ImageStat.Stat(diff).mean[0] > 10.0 and ImageStat.Stat(diff).median[0] > 6.0:
            continue
        accum = ImageChops.lighter(accum, diff)

    # Threshold out tiny compression noise
    mask = accum.point(lambda p: 255 if p >= 18 else 0)
    bbox = mask.getbbox()
    if bbox is None:
        return (int(w * 0.15), int(h * 0.35), int(w * 0.85), int(h * 0.75))

    x0, y0, x1, y1 = bbox
    pad_x = max(40, int((x1 - x0) * 0.12))
    pad_y = max(40, int((y1 - y0) * 0.18))
    x0 = max(0, x0 - pad_x)
    y0 = max(0, y0 - pad_y)
    x1 = min(w, x1 + pad_x)
    y1 = min(h, y1 + pad_y)
    return (x0, y0, x1, y1)


def edge_diff_score(a: Image.Image, b: Image.Image) -> float:
    """Measure structural line/silhouette movement inside ROI (invariant to mild wash boil)."""
    ea = a.convert("L").filter(ImageFilter.FIND_EDGES)
    eb = b.convert("L").filter(ImageFilter.FIND_EDGES)
    d = ImageChops.difference(ea, eb)
    return float(ImageStat.Stat(d).mean[0])


def rgb_diff_score(a: Image.Image, b: Image.Image) -> float:
    d = ImageChops.difference(a, b)
    return float(sum(ImageStat.Stat(d).mean) / 3.0)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Audit motion continuity between 3D reference frames and watercolor frames."
    )
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--ref-dir", required=True, type=Path)
    parser.add_argument("--gen-dir", required=True, type=Path)
    parser.add_argument("--out-strip", required=True, type=Path)
    args = parser.parse_args()

    data = json.loads(args.manifest.read_text(encoding="utf-8"))
    start_frame = int(data["start_frame"])
    items = sorted(data["frames"], key=lambda x: int(x["source_frame"]))

    ref_imgs: List[Image.Image] = []
    gen_imgs: List[Image.Image] = []
    src_frames: List[int] = []

    for idx, item in enumerate(items):
        sf = int(item["source_frame"])
        src_frames.append(sf)
        rf = find_ref_file(args.ref_dir, sf, sf - start_frame)
        gp = Path(item["file"])
        if not gp.is_absolute():
            gp = args.gen_dir / gp
        r_im = load_rgb(rf)
        g_im = load_rgb(gp, size=r_im.size)
        ref_imgs.append(r_im)
        gen_imgs.append(g_im)

    roi = compute_active_roi(ref_imgs)
    x0, y0, x1, y1 = roi
    roi_w, roi_h = x1 - x0, y1 - y0
    print(f"Active 3D motion ROI: ({x0}, {y0}) -> ({x1}, {y1}) [{roi_w}x{roi_h}]")

    ref_crops = [im.crop(roi) for im in ref_imgs]
    gen_crops = [im.crop(roi) for im in gen_imgs]

    ref_steps = [rgb_diff_score(a, b) for a, b in zip(ref_crops[:-1], ref_crops[1:])]
    gen_steps = [edge_diff_score(a, b) for a, b in zip(gen_crops[:-1], gen_crops[1:])]

    max_ref = max(ref_steps) if ref_steps else 1.0
    max_gen = max(gen_steps) if gen_steps else 1.0
    med_gen = sorted(gen_steps)[len(gen_steps) // 2] if gen_steps else 1.0

    print("\nStep-by-step ROI motion audit:")
    print(f"{'Step':<16} {'3D_diff':>8} {'WC_edge':>8} {'Status'}")
    print("-" * 56)

    warnings = 0
    for i in range(len(ref_steps)):
        f0, f1 = src_frames[i], src_frames[i + 1]
        r_val = ref_steps[i]
        g_val = gen_steps[i]
        r_norm = r_val / max(max_ref, 1e-6)
        g_norm = g_val / max(max_gen, 1e-6)

        status = "OK"
        if r_norm >= 0.45 and g_val < med_gen * 0.75:
            status = "WARN: 3D moved strongly, watercolor looks FROZEN/COLLAPSED"
            warnings += 1
        elif g_val > max(med_gen * 2.2, 1e-6) and r_norm < 0.65:
            status = "WARN: Abrupt watercolor JUMP/TELEPORT vs gradual 3D motion"
            warnings += 1
        elif g_norm >= 0.95 and r_norm < 0.70 and len(gen_steps) >= 4:
            status = "WARN: Peak watercolor jump does not match peak 3D motion"
            warnings += 1

        print(f"f{f0}->f{f1:<6} {r_val:8.2f} {g_val:8.2f}  {status}")

    # Build zoomed ROI visual QA strip (top row = 3D ref, bottom row = watercolor)
    tile_w = 240
    tile_h = max(120, int(round(tile_w * (roi_h / max(roi_w, 1)))))
    pad = 8
    label_h = 26
    cols = min(len(ref_crops), 10)
    rows_of_pairs = (len(ref_crops) + cols - 1) // cols

    pair_h = label_h + tile_h * 2 + pad * 2
    canvas_w = pad + cols * (tile_w + pad)
    canvas_h = 44 + pad + rows_of_pairs * (pair_h + pad)

    strip = Image.new("RGB", (canvas_w, canvas_h), (22, 22, 26))
    draw = ImageDraw.Draw(strip)
    draw.text(
        (pad, 12),
        f"Zoomed Active-Motion ROI QA (Top: 3D Ref | Bottom: Watercolor)  Warnings: {warnings}",
        fill=(242, 240, 232),
    )

    for idx, (rc, gc) in enumerate(zip(ref_crops, gen_crops)):
        row = idx // cols
        col = idx % cols
        x = pad + col * (tile_w + pad)
        y = 44 + pad + row * (pair_h + pad)
        draw.text((x + 4, y + 4), f"#{idx + 1:02d} f={src_frames[idx]}", fill=(235, 220, 185))
        strip.paste(rc.resize((tile_w, tile_h), Image.Resampling.LANCZOS), (x, y + label_h))
        strip.paste(gc.resize((tile_w, tile_h), Image.Resampling.LANCZOS), (x, y + label_h + tile_h + pad))

    args.out_strip.parent.mkdir(parents=True, exist_ok=True)
    strip.save(args.out_strip)
    print(f"\nSaved zoomed motion QA strip -> {args.out_strip} (warnings={warnings})")


if __name__ == "__main__":
    main()
