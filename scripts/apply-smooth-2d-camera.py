#!/usr/bin/env python3
"""
Apply silky-smooth 30 fps 2D camera motion (zoom/pan) over low-FPS locked-camera
rotoscoped frames and mux the matching audio slice from the source video.

Why this exists:
- Image models lock camera framing across panels inside a 2x2 grid.
- Rendering the 3D base with `{"rotoscopeBase": true}` freezes the camera per shot
  so the AI produces rock-steady backgrounds and consistent character sizes.
- This script then applies true 30 fps sub-pixel smooth zoom/pan (via float affine
  resampling, avoiding FFmpeg zoompan integer jitter) over the drawn frames.

Usage:
  python3 scripts/apply-smooth-2d-camera.py \
    --manifest work/rotoscope/shot1/manifest.json \
    --frames-dir work/rotoscope/shot1/sliced \
    --camera-plan work/rotoscope/shot1/camera-plan.json \
    --audio-source out/MyReel.mp4 \
    --output out/MyReel_shot1.mp4

Manifest format (JSON):
  {
    "fps": 30,
    "start_frame": 2500,
    "end_frame": 2760,
    "frames": [
      {"source_frame": 2505, "file": "frame_01.png"},
      {"source_frame": 2515, "file": "frame_02.png"},
      ...
    ]
  }
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import argparse
import json
import math
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PIL import Image

OUT_W = 1080
OUT_H = 1920


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def smootherstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 == edge0:
        return 1.0 if x >= edge1 else 0.0
    t = clamp01((x - edge0) / (edge1 - edge0))
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def eval_camera_plan(
    frame: int, segments: List[Dict[str, float]]
) -> Tuple[float, float, float]:
    """Evaluate a custom JSON camera plan for any video."""
    for seg in segments:
        s = float(seg["start_frame"])
        e = float(seg["end_frame"])
        if frame < e or seg is segments[-1]:
            t = smootherstep(s, max(s + 1.0, e - 5.0), frame)
            z = lerp(float(seg.get("zoom_start", 1.03)), float(seg.get("zoom_end", 1.03)), t)
            cx = lerp(float(seg.get("cx_start", 0.50)), float(seg.get("cx_end", 0.50)), t)
            cy = lerp(float(seg.get("cy_start", 0.50)), float(seg.get("cy_end", 0.50)), t)
            return (z, cx, cy)
    return (1.03, 0.50, 0.50)


def render_zoomed_frame(
    img: Image.Image, zoom: float, cx_norm: float, cy_norm: float
) -> bytes:
    """Sub-pixel smooth float affine crop/zoom to OUT_W x OUT_H."""
    src_w, src_h = img.size
    crop_w = src_w / zoom
    crop_h = src_h / zoom

    x0 = cx_norm * src_w - crop_w * 0.5
    y0 = cy_norm * src_h - crop_h * 0.5

    # Clamp inside image bounds so no black edges ever appear
    x0 = max(0.0, min(src_w - crop_w, x0))
    y0 = max(0.0, min(src_h - crop_h, y0))

    sx = crop_w / OUT_W
    sy = crop_h / OUT_H

    out = img.transform(
        (OUT_W, OUT_H),
        Image.Transform.AFFINE,
        (sx, 0.0, x0, 0.0, sy, y0),
        resample=Image.Resampling.BICUBIC,
    )
    return out.tobytes()


def pick_drawn_frame(
    global_frame: int, entries: List[Tuple[int, Path]]
) -> Path:
    """Hold the latest drawn keyframe whose source_frame <= global_frame (or first)."""
    chosen = entries[0][1]
    for src_f, path in entries:
        if src_f <= global_frame:
            chosen = path
        else:
            break
    return chosen


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Apply smooth 30fps 2D camera motion over locked-camera watercolor frames."
    )
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--frames-dir", required=True, type=Path)
    parser.add_argument("--audio-source", required=False, type=Path, default=None)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--workers", type=int, default=8, help="Parallel threads for PIL affine zoom.")
    parser.add_argument(
        "--camera-plan",
        type=Path,
        default=None,
        help="Optional JSON file with custom 2D camera segments ([{start_frame, end_frame, zoom_start, zoom_end, cx_start, cx_end, cy_start, cy_end}]). Defaults to gentle centered min-zoom framing.",
    )
    parser.add_argument(
        "--min-zoom",
        type=float,
        default=1.03,
        help="Minimum zoom floor (default 1.03) to cleanly crop tiny affine-alignment border clamps.",
    )
    parser.add_argument(
        "--disable-zoom",
        action="store_true",
        help="Output static 1.0x framing (useful for debugging).",
    )
    args = parser.parse_args()

    camera_segments = None
    if args.camera_plan is not None:
        raw_plan = json.loads(args.camera_plan.read_text(encoding="utf-8"))
        camera_segments = raw_plan["segments"] if isinstance(raw_plan, dict) else raw_plan

    data = json.loads(args.manifest.read_text(encoding="utf-8"))
    fps = int(data.get("fps", 30))
    start_frame = int(data["start_frame"])
    end_frame = int(data["end_frame"])

    entries: List[Tuple[int, Path]] = []
    for item in data["frames"]:
        src_f = int(item["source_frame"])
        p = Path(item["file"])
        if not p.is_absolute():
            p = args.frames_dir / p
        if not p.exists():
            raise FileNotFoundError(f"Missing drawn frame: {p}")
        entries.append((src_f, p))
    entries.sort(key=lambda x: x[0])

    # Preload unique drawn frames in RGB
    cache: Dict[Path, Image.Image] = {}
    for _, p in entries:
        if p not in cache:
            cache[p] = Image.open(p).convert("RGB")

    start_sec = start_frame / fps
    dur_sec = (end_frame - start_frame) / fps
    args.output.parent.mkdir(parents=True, exist_ok=True)

    # Always encode rawvideo pipe -> video-only first (zero dual-input pipe deadlock!), then mux audio if provided.
    video_only = args.output.with_suffix(".video_tmp.mp4") if args.audio_source else args.output

    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "warning",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{OUT_W}x{OUT_H}",
        "-r",
        str(fps),
        "-i",
        "pipe:0",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "17",
        "-pix_fmt",
        "yuv420p",
        str(video_only),
    ]

    def _render_one(f: int) -> bytes:
        path = pick_drawn_frame(f, entries)
        img = cache[path]
        if args.disable_zoom:
            zoom, cx, cy = 1.0, 0.5, 0.5
        elif camera_segments is not None:
            zoom, cx, cy = eval_camera_plan(f, camera_segments)
            zoom = max(zoom, args.min_zoom)
        else:
            t_prog = smootherstep(start_frame, max(start_frame + 1, end_frame - 1), f)
            zoom, cx, cy = lerp(args.min_zoom, args.min_zoom + 0.08, t_prog), 0.5, 0.5
        return render_zoomed_frame(img, zoom, cx, cy)

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    total = end_frame - start_frame
    chunk_size = 64
    try:
        with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            for c0 in range(start_frame, end_frame, chunk_size):
                c1 = min(end_frame, c0 + chunk_size)
                frames_bytes = list(pool.map(_render_one, range(c0, c1)))
                for fb in frames_bytes:
                    proc.stdin.write(fb)
                done = c1 - start_frame
                if done % 320 < chunk_size or done == total:
                    print(f"  zoomed {done}/{total} frames...", flush=True)
    finally:
        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg exited with code {ret}")

    if args.audio_source is not None:
        mux_cmd = [
            "ffmpeg",
            "-y",
            "-loglevel",
            "warning",
            "-i",
            str(video_only),
            "-ss",
            f"{start_sec:.6f}",
            "-t",
            f"{dur_sec:.6f}",
            "-i",
            str(args.audio_source),
            "-map",
            "0:v:0",
            "-map",
            "1:a:0?",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-shortest",
            str(args.output),
        ]
        subprocess.run(mux_cmd, check=True)
        video_only.unlink(missing_ok=True)

    print(
        f"Rendered {end_frame - start_frame} frames ({dur_sec:.2f}s @ {fps}fps) -> {args.output}"
    )


if __name__ == "__main__":
    main()
