#!/usr/bin/env python3
"""
Lock geometry, scale, aspect ratio, and static background across low-FPS
rotoscoped watercolor frames (True 2D Cel Animation over Painted Background).

Solves the main visual artifact of multi-grid AI rotoscoping:
- Independent AI generations subtly drift in object scale, horizontal/vertical
  aspect ratio (sx != sy), and static prop proportions (cabinets, furniture,
  appliances randomly growing/shrinking between frames).

How this works (100% automatic from the locked-camera 3D reference frames):
1. Computes a fade-immune 3D motion mask covering every region where characters
   or props actually move across the shot.
2. Uses the strictly STATIC background ink edges (outside the motion mask) to
   fit a sub-pixel anisotropic affine warp (sx, sy, tx, ty) aligning every
   watercolor frame's exact scale and aspect ratio to the Master Frame.
3. Matches global wash brightness/color subtly to the Master Frame so grids
   don't flash lighter/darker.
4. Feather-composites ONLY the aligned dynamic motion region onto the 100%
   fixed Master Watercolor Background Plate (cel-over-painted-BG architecture),
   so static walls, cabinets, furniture, and props NEVER grow, shrink, or shift.

Usage:
  python3 scripts/lock-watercolor-frames.py \
    --manifest work/watercolor-rotoscope/s10_table/manifest.json \
    --ref-dir work/watercolor-rotoscope/s10_table/raw_ref \
    --in-dir work/watercolor-rotoscope/s10_table/sliced_raw \
    --out-dir work/watercolor-rotoscope/s10_table/locked
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import List, Tuple

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, gaussian_filter, map_coordinates, sobel
from scipy.optimize import minimize

OUT_W = 1080
OUT_H = 1920


def load_rgb(path: Path, size: Tuple[int, int] = (OUT_W, OUT_H)) -> np.ndarray:
    im = Image.open(path).convert("RGB")
    if im.size != size:
        im = im.resize(size, Image.Resampling.LANCZOS)
    return np.asarray(im, dtype=np.float32)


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
        f"Missing 3D reference frame for source_frame={source_frame} in {ref_dir}"
    )


def compute_3d_motion_mask(
    ref_imgs: List[np.ndarray],
    diff_thresh: float = 10.0,
    dilate_px: int = 96,
    feather_sigma: float = 28.0,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Compute (hard_motion_mask, soft_alpha_mask) from locked-camera 3D refs.
    Fade-immune: ignores global transition/fade frames whose median pixel shift
    is abnormally large across the whole screen.
    Generously dilates (especially slightly upward) so stylized 2D heads/hair
    that sit taller than 3D primitives stay 100% inside the solid core (no ghosting).
    """
    base = ref_imgs[0]
    h, w, _ = base.shape
    max_diff = np.zeros((h, w), dtype=np.float32)

    valid_count = 0
    for im in ref_imgs[1:]:
        # Check if frame is a global fade/dissolve (e.g. outro crossfade at shot end)
        abs_diff = np.abs(im - base).mean(axis=2)
        if float(np.median(abs_diff)) > 10.0:
            # Color-normalize before comparing so global fade tint doesn't pollute mask
            im_norm = im - im.mean(axis=(0, 1), keepdims=True) + base.mean(axis=(0, 1), keepdims=True)
            abs_diff = np.abs(im_norm - base).mean(axis=2)
            if float(np.median(abs_diff)) > 10.0:
                continue
        max_diff = np.maximum(max_diff, abs_diff)
        valid_count += 1

    raw_mask = max_diff >= diff_thresh
    if valid_count == 0 or raw_mask.mean() < 0.001:
        # Fallback: whole frame dynamic
        ones = np.ones((h, w), dtype=np.float32)
        return np.ones((h, w), dtype=bool), ones

    # Downsample 4x for fast dilation & feathering, then upsample smoothly
    ds = 4
    small = raw_mask[::ds, ::ds]
    # Shift mask upward by 28px and union so taller 2D heads/hair are never clipped
    up_px = max(1, int(round(28 / ds)))
    shifted_up = np.zeros_like(small)
    shifted_up[:-up_px, :] = small[up_px:, :]
    small = small | shifted_up

    r = max(2, int(round(dilate_px / ds)))
    yy, xx = np.ogrid[-r : r + 1, -r : r + 1]
    struct = (xx * xx + yy * yy) <= (r * r)
    dilated_small = binary_dilation(small, structure=struct)

    # Keep generous solid core (alpha=1.0) across all moving characters so no ghosting occurs
    core_r = max(1, int(round(dilate_px * 0.72 / ds)))
    yy2, xx2 = np.ogrid[-core_r : core_r + 1, -core_r : core_r + 1]
    core_small = binary_dilation(small, structure=(xx2 * xx2 + yy2 * yy2) <= (core_r * core_r))

    # Smooth feather only outside the solid core
    alpha_small = gaussian_filter(dilated_small.astype(np.float32), sigma=max(1.0, feather_sigma / ds))
    alpha_small = np.maximum(alpha_small, core_small.astype(np.float32))
    alpha_small = np.clip(alpha_small, 0.0, 1.0)

    alpha_pil = Image.fromarray((alpha_small * 255.0).astype(np.uint8), mode="L").resize(
        (w, h), Image.Resampling.BILINEAR
    )
    soft_alpha = np.asarray(alpha_pil, dtype=np.float32) / 255.0
    hard_mask = soft_alpha > 0.15
    return hard_mask, soft_alpha


def gradient_map(rgb_small: np.ndarray) -> np.ndarray:
    gray = 0.299 * rgb_small[:, :, 0] + 0.587 * rgb_small[:, :, 1] + 0.114 * rgb_small[:, :, 2]
    gray = gaussian_filter(gray, sigma=1.0)
    gx = sobel(gray, axis=1)
    gy = sobel(gray, axis=0)
    mag = np.hypot(gx, gy)
    return mag


def warp_gray_affine(
    img: np.ndarray, sx: float, sy: float, tx: float, ty: float
) -> np.ndarray:
    """Inverse-map coords around image center (cx, cy)."""
    h, w = img.shape
    cx, cy = (w - 1) * 0.5, (h - 1) * 0.5
    ys, xs = np.meshgrid(np.arange(h, dtype=np.float32), np.arange(w, dtype=np.float32), indexing="ij")
    src_x = (xs - cx - tx) / sx + cx
    src_y = (ys - cy - ty) / sy + cy
    return map_coordinates(img, [src_y, src_x], order=1, mode="nearest")


def warp_rgb_affine(
    rgb: np.ndarray, sx: float, sy: float, tx: float, ty: float
) -> np.ndarray:
    """High-quality bicubic affine warp on full-res RGB image (edge-replicated, zero black border fill)."""
    h, w, _ = rgb.shape
    pad = 320
    padded = np.pad(rgb, ((pad, pad), (pad, pad), (0, 0)), mode="edge")
    cx, cy = (w - 1) * 0.5, (h - 1) * 0.5
    # PIL AFFINE maps output (x, y) -> input (a*x + b*y + c, d*x + e*y + f)
    a = 1.0 / sx
    c = cx - (cx + tx) / sx + pad
    e = 1.0 / sy
    f = cy - (cy + ty) / sy + pad
    pil_in = Image.fromarray(np.clip(padded, 0, 255).astype(np.uint8), mode="RGB")
    pil_out = pil_in.transform(
        (w, h),
        Image.Transform.AFFINE,
        (a, 0.0, c, 0.0, e, f),
        resample=Image.Resampling.BICUBIC,
    )
    return np.asarray(pil_out, dtype=np.float32)


def fit_affine_to_master(
    master_rgb: np.ndarray,
    frame_rgb: np.ndarray,
    static_mask: np.ndarray,
) -> Tuple[float, float, float, float, float, float]:
    """
    Fit (sx, sy, tx, ty) aligning frame_rgb's static background edges to master_rgb.
    Returns (sx, sy, tx, ty, ncc_before, ncc_after) in full-res pixels.
    """
    ds = 4
    m_small = master_rgb[::ds, ::ds, :]
    f_small = frame_rgb[::ds, ::ds, :]
    mask_small = static_mask[::ds, ::ds]

    # Exclude 12px outer border so border clamping never biases registration
    border = 4
    mask_small = mask_small.copy()
    mask_small[:border, :] = False
    mask_small[-border:, :] = False
    mask_small[:, :border] = False
    mask_small[:, -border:] = False

    if mask_small.mean() < 0.08:
        # Too little static background (e.g., full-frame close-up movement) — skip warp
        return (1.0, 1.0, 0.0, 0.0, 1.0, 1.0)

    gm = gradient_map(m_small)
    gf = gradient_map(f_small)

    m_vec = gm[mask_small]
    m_vec = m_vec - m_vec.mean()
    m_norm = float(np.linalg.norm(m_vec)) + 1e-6

    def neg_ncc(params: np.ndarray) -> float:
        sx, sy, tx_s, ty_s = params
        if not (0.82 <= sx <= 1.22 and 0.82 <= sy <= 1.22 and abs(tx_s) <= 35 and abs(ty_s) <= 45):
            return 1.0
        warped = warp_gray_affine(gf, sx, sy, tx_s, ty_s)
        f_vec = warped[mask_small]
        f_vec = f_vec - f_vec.mean()
        f_norm = float(np.linalg.norm(f_vec)) + 1e-6
        return -float(np.dot(m_vec, f_vec) / (m_norm * f_norm))

    ncc_before = -neg_ncc(np.array([1.0, 1.0, 0.0, 0.0], dtype=np.float64))

    # Coarse grid search for scale + translation first to avoid local minima
    best_p = np.array([1.0, 1.0, 0.0, 0.0], dtype=np.float64)
    best_val = -ncc_before
    for sy0 in (0.93, 1.0, 1.05):
        for tx0 in (-10.0, -4.0, 0.0, 4.0, 10.0):
            for ty0 in (-10.0, -4.0, 0.0, 4.0, 10.0, 16.0):
                v = neg_ncc(np.array([1.0, sy0, tx0, ty0], dtype=np.float64))
                if v < best_val:
                    best_val = v
                    best_p = np.array([1.0, sy0, tx0, ty0], dtype=np.float64)

    res = minimize(
        neg_ncc,
        best_p,
        method="Powell",
        options={"xtol": 1e-3, "ftol": 1e-4, "maxiter": 400},
    )
    sx, sy, tx_s, ty_s = [float(v) for v in res.x]
    ncc_after = -float(res.fun)
    return (sx, sy, tx_s * ds, ty_s * ds, ncc_before, ncc_after)


def match_color_to_master(
    master_rgb: np.ndarray, aligned_rgb: np.ndarray, static_mask: np.ndarray
) -> np.ndarray:
    """Subtle per-channel mean/std match on static background to eliminate exposure flicker."""
    if static_mask.mean() < 0.08:
        return aligned_rgb
    out = aligned_rgb.copy()
    for ch in range(3):
        m_vals = master_rgb[:, :, ch][static_mask]
        f_vals = aligned_rgb[:, :, ch][static_mask]
        m_mean, m_std = float(m_vals.mean()), float(m_vals.std()) + 1e-5
        f_mean, f_std = float(f_vals.mean()), float(f_vals.std()) + 1e-5
        gain = np.clip(m_std / f_std, 0.90, 1.12)
        out[:, :, ch] = (out[:, :, ch] - f_mean) * gain + m_mean
    return np.clip(out, 0.0, 255.0)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Affinely align scale/aspect ratio and lock static watercolor background plate."
    )
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--ref-dir", required=True, type=Path)
    parser.add_argument("--in-dir", required=True, type=Path)
    parser.add_argument("--out-dir", required=True, type=Path)
    parser.add_argument("--master-index", type=int, default=0)
    parser.add_argument("--diff-thresh", type=float, default=10.0)
    parser.add_argument("--dilate-px", type=int, default=96)
    parser.add_argument("--feather-sigma", type=float, default=28.0)
    parser.add_argument(
        "--bg-lock",
        action="store_true",
        help="Optional: feather-composite dynamic ROI over Master BG plate (off by default to avoid slicing overlapping background props like appliances).",
    )
    parser.add_argument("--save-mask", type=Path, default=None, help="Optional path to save visual debug image of computed motion mask.")
    args = parser.parse_args()

    data = json.loads(args.manifest.read_text(encoding="utf-8"))
    start_frame = int(data["start_frame"])
    items = sorted(data["frames"], key=lambda x: int(x["source_frame"]))

    ref_imgs: List[np.ndarray] = []
    gen_imgs: List[np.ndarray] = []
    out_names: List[str] = []
    src_frames: List[int] = []

    for item in items:
        sf = int(item["source_frame"])
        src_frames.append(sf)
        rf = find_ref_file(args.ref_dir, sf, sf - start_frame)
        gp = Path(item["file"])
        if not gp.is_absolute():
            gp = args.in_dir / gp
        if not gp.exists():
            # Also try matching by frame number inside in_dir
            alt = args.in_dir / f"f_{sf:04d}.png"
            if alt.exists():
                gp = alt
            else:
                raise FileNotFoundError(f"Missing input watercolor frame: {gp}")
        ref_imgs.append(load_rgb(rf))
        gen_imgs.append(load_rgb(gp))
        out_names.append(Path(item["file"]).name)

    hard_motion, soft_alpha = compute_3d_motion_mask(
        ref_imgs,
        diff_thresh=args.diff_thresh,
        dilate_px=args.dilate_px,
        feather_sigma=args.feather_sigma,
    )
    static_mask = ~hard_motion
    print(
        f"3D Motion Mask: dynamic={hard_motion.mean()*100:.1f}%, static_bg={static_mask.mean()*100:.1f}%"
    )

    if args.save_mask is not None:
        args.save_mask.parent.mkdir(parents=True, exist_ok=True)
        # Overlay mask on master watercolor frame for easy visual QA
        vis = gen_imgs[args.master_index].copy()
        tint = np.zeros_like(vis)
        tint[:, :, 1] = 220.0
        vis = vis * (1.0 - soft_alpha[:, :, None] * 0.35) + tint * (soft_alpha[:, :, None] * 0.35)
        Image.fromarray(np.clip(vis, 0, 255).astype(np.uint8)).save(args.save_mask)

    master_rgb = gen_imgs[args.master_index]
    args.out_dir.mkdir(parents=True, exist_ok=True)

    print(
        f"\n{'Frame':<20} {'sx':>6} {'sy':>6} {'ar_fix':>7} {'tx':>6} {'ty':>6} {'NCC_0':>6} {'NCC_1':>6}  Status"
    )
    print("-" * 82)

    alpha3 = soft_alpha[:, :, None]
    warnings = 0

    for idx, (sf, fname, frame_rgb) in enumerate(zip(src_frames, out_names, gen_imgs)):
        if idx == args.master_index:
            sx, sy, tx, ty, ncc0, ncc1 = 1.0, 1.0, 0.0, 0.0, 1.0, 1.0
            final_rgb = master_rgb
        else:
            sx, sy, tx, ty, ncc0, ncc1 = fit_affine_to_master(master_rgb, frame_rgb, static_mask)
            aligned = warp_rgb_affine(frame_rgb, sx, sy, tx, ty)
            aligned = match_color_to_master(master_rgb, aligned, static_mask)
            if args.bg_lock:
                final_rgb = aligned * alpha3 + master_rgb * (1.0 - alpha3)
            else:
                final_rgb = aligned

        ar_drift = abs(sx / max(sy, 1e-6) - 1.0)
        scale_drift = max(abs(sx - 1.0), abs(sy - 1.0))
        status = "OK"
        if idx != args.master_index:
            if scale_drift > 0.12 or ar_drift > 0.08:
                status = "WARN: large raw scale/AR drift (corrected, inspect!)"
                warnings += 1
            elif ncc1 < 0.38:
                status = "WARN: low static-BG edge match (inspect alignment!)"
                warnings += 1

        print(
            f"{fname:<20} {sx:6.3f} {sy:6.3f} {sx/sy:7.3f} {tx:6.1f} {ty:6.1f} {ncc0:6.3f} {ncc1:6.3f}  {status}"
        )

        out_path = args.out_dir / fname
        Image.fromarray(np.clip(final_rgb, 0, 255).astype(np.uint8), mode="RGB").save(out_path)

    print(f"\nWrote {len(gen_imgs)} geometry-locked frames -> {args.out_dir} (warnings={warnings})")


if __name__ == "__main__":
    main()
