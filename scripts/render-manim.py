#!/usr/bin/env python3
"""
Render a 9:16 Instagram Reel Manim scene (1080x1920 @ 30 fps) cleanly into
public/manim/<slug>/<SceneName>.mp4 (or transparent .webm overlay) with
universal BT.709 yuv420p encoding and exact Remotion metadata JSON.

Usage:
  python3 scripts/render-manim.py --check
  python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py MyScene --slug <slug>
  python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py MyScene --slug <slug> --preview
  python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py MyScene --slug <slug> --transparent
  python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py MyScene --slug <slug> --last-frame --safe-zones
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = REPO_ROOT / "scripts"


def display_path(p: Path) -> str:
    return str(p.relative_to(REPO_ROOT)) if p.is_relative_to(REPO_ROOT) else str(p)


def find_manim_bin() -> str | None:
    """Locate the Manim CLI binary across MANIM_BIN, PATH, and standard conda/venv locations."""
    candidates = [
        os.environ.get("MANIM_BIN", ""),
        shutil.which("manim") or "",
        str(Path.home() / "miniconda3/envs/manim/bin/manim"),
        str(Path.home() / "anaconda3/envs/manim/bin/manim"),
        str(REPO_ROOT / ".venv/bin/manim"),
    ]
    for cand in candidates:
        if cand and Path(cand).is_file() and os.access(cand, os.X_OK):
            return cand
    return None


def find_ffmpeg_bin() -> str | None:
    return shutil.which("ffmpeg") or (
        str(Path.home() / ".local/bin/ffmpeg")
        if (Path.home() / ".local/bin/ffmpeg").is_file()
        else None
    )


def find_ffprobe_bin() -> str | None:
    return shutil.which("ffprobe") or (
        str(Path.home() / ".local/bin/ffprobe")
        if (Path.home() / ".local/bin/ffprobe").is_file()
        else None
    )


def check_environment() -> int:
    manim_bin = find_manim_bin()
    ffmpeg_bin = find_ffmpeg_bin()
    pdflatex = shutil.which("pdflatex")
    dvisvgm = shutil.which("dvisvgm")

    print("=== Manim Environment Check ===")
    if manim_bin:
        ver = subprocess.check_output([manim_bin, "--version"], text=True).strip()
        print(f"  [OK] manim    : {ver} ({manim_bin})")
    else:
        print("  [MISSING] manim: install with `conda create -y -n manim --override-channels -c conda-forge python=3.12 manim`")

    print(f"  [{'OK' if ffmpeg_bin else 'MISSING'}] ffmpeg   : {ffmpeg_bin or 'not found'}")
    print(f"  [{'OK' if pdflatex else 'WARN'}] pdflatex : {pdflatex or 'not found (required for MathTex/Tex)'}")
    print(f"  [{'OK' if dvisvgm else 'WARN'}] dvisvgm  : {dvisvgm or 'not found (required for MathTex/Tex)'}")

    return 0 if (manim_bin and ffmpeg_bin) else 1


def probe_video(path: Path, ffprobe_bin: str) -> dict:
    raw = subprocess.check_output(
        [
            ffprobe_bin,
            "-v",
            "error",
            "-show_entries",
            "format=duration,size:stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,nb_frames",
            "-of",
            "json",
            str(path),
        ],
        text=True,
    )
    info = json.loads(raw)
    vstream = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), {})
    dur = float(info.get("format", {}).get("duration", 0.0))
    rate = vstream.get("r_frame_rate", "30/1")
    num, den = (rate.split("/") + ["1"])[:2]
    fps = float(num) / float(den) if float(den) else 30.0
    nb_frames = int(vstream["nb_frames"]) if str(vstream.get("nb_frames", "")).isdigit() else round(dur * fps)
    return {
        "width": int(vstream.get("width", 1080)),
        "height": int(vstream.get("height", 1920)),
        "fps": round(fps, 3),
        "codec": vstream.get("codec_name", ""),
        "pixFmt": vstream.get("pix_fmt", ""),
        "durationSec": round(dur, 3),
        "durationInFrames": nb_frames,
        "sizeBytes": int(info.get("format", {}).get("size", 0)),
    }


def main() -> int:
    ap = argparse.ArgumentParser(
        description="Render a 9:16 portrait Manim scene for Remotion compositing."
    )
    ap.add_argument("scene_file", nargs="?", help="Path to Python file containing the Manim Scene")
    ap.add_argument("scene_name", nargs="?", help="Scene class name inside scene_file")
    ap.add_argument("--slug", help="Output folder slug under public/manim/<slug>/ (defaults to scene_file stem)")
    ap.add_argument("--out", help="Optional explicit output file path (overrides public/manim/<slug>/<SceneName>.mp4)")
    ap.add_argument("--preview", action="store_true", help="Fast 540x960 @ 15 fps draft render")
    ap.add_argument("--fps", type=int, default=None, help="Override frame rate (default 30, or 15 in --preview)")
    ap.add_argument("--transparent", action="store_true", help="Render with alpha channel as VP9 WebM (yuva420p) for overlaying in Remotion")
    ap.add_argument("--last-frame", action="store_true", help="Render only the last frame PNG to out/manim-stills/ for quick visual inspection")
    ap.add_argument("--safe-zones", action="store_true", help="Draw Instagram 10% safe-zone + top-caption debug guides on ReelScene")
    ap.add_argument("--renderer", choices=["cairo", "opengl"], default="cairo", help="Manim renderer backend (default: cairo)")
    ap.add_argument("--disable-caching", action="store_true", help="Pass --disable_caching to Manim")
    ap.add_argument("--check", action="store_true", help="Verify local Manim, FFmpeg, and LaTeX installation")
    args = ap.parse_args()

    if args.check:
        return check_environment()

    if not args.scene_file or not args.scene_name:
        ap.error("scene_file and scene_name are required unless --check is passed")

    manim_bin = find_manim_bin()
    if not manim_bin:
        print(
            "Error: `manim` binary not found.\n"
            "Install it with: conda create -y -n manim --override-channels -c conda-forge python=3.12 manim\n"
            "Or set MANIM_BIN=/path/to/manim.",
            file=sys.stderr,
        )
        return 1

    ffmpeg_bin = find_ffmpeg_bin()
    ffprobe_bin = find_ffprobe_bin()
    if not ffmpeg_bin or not ffprobe_bin:
        print("Error: ffmpeg/ffprobe not found on PATH.", file=sys.stderr)
        return 1

    scene_path = Path(args.scene_file).resolve()
    if not scene_path.exists():
        print(f"Error: Scene file not found: {scene_path}", file=sys.stderr)
        return 1

    slug = args.slug or scene_path.stem.replace("_", "-")
    width, height = (540, 960) if args.preview else (1080, 1920)
    fps = args.fps if args.fps is not None else (15 if args.preview else 30)

    # Write a per-run manim.cfg locking exact 9:16 portrait frame_width=9.0, frame_height=16.0
    with tempfile.TemporaryDirectory(prefix="manim_reel_") as tmp_str:
        tmp_dir = Path(tmp_str)
        media_dir = REPO_ROOT / "media"
        cfg_path = tmp_dir / "manim.cfg"
        cfg_path.write_text(
            "\n".join(
                [
                    "[CLI]",
                    f"pixel_width = {width}",
                    f"pixel_height = {height}",
                    f"frame_rate = {fps}",
                    "frame_width = 9.0",
                    "frame_height = 16.0",
                    f"renderer = {args.renderer}",
                    f"media_dir = {media_dir}",
                    "",
                ]
            ),
            encoding="utf-8",
        )

        raw_ext = "png" if args.last_frame else ("mov" if args.transparent else "mp4")
        raw_out = tmp_dir / f"{args.scene_name}.{raw_ext}"

        cmd = [
            manim_bin,
            "render",
            "--config_file",
            str(cfg_path),
            "--resolution",
            f"{width},{height}",
            "--fps",
            str(fps),
            "--output_file",
            str(raw_out),
        ]
        if args.transparent:
            cmd.extend(["--transparent", "--format", "mov"])
        if args.last_frame:
            cmd.append("-s")
        if args.disable_caching:
            cmd.append("--disable_caching")
        cmd.extend([str(scene_path), args.scene_name])

        env = os.environ.copy()
        py_entries = [str(SCRIPTS_DIR), str(REPO_ROOT)]
        if env.get("PYTHONPATH"):
            py_entries.append(env["PYTHONPATH"])
        env["PYTHONPATH"] = os.pathsep.join(py_entries)
        if args.safe_zones:
            env["MANIM_SAFE_ZONE_DEBUG"] = "1"

        # Ensure the manim conda env's bin dir (pango/cairo/ffmpeg) is ahead in PATH for Manim
        manim_bin_dir = str(Path(manim_bin).parent)
        env["PATH"] = f"{manim_bin_dir}{os.pathsep}{env.get('PATH', '')}"

        print(f"Rendering Manim scene {args.scene_name} ({width}x{height} @ {fps} fps, {raw_ext})...")
        subprocess.run(cmd, env=env, check=True)

        # Manim may append version/format suffix or place inside media_dir if exact path differs
        produced = raw_out
        if not produced.exists():
            matches = sorted(
                list(tmp_dir.glob(f"{args.scene_name}*.{raw_ext}"))
                + list(media_dir.rglob(f"{args.scene_name}*.{raw_ext}")),
                key=lambda p: p.stat().st_mtime,
                reverse=True,
            )
            if not matches:
                print(f"Error: Could not locate rendered output for {args.scene_name}", file=sys.stderr)
                return 1
            produced = matches[0]

        if args.last_frame:
            final_out = (
                Path(args.out).resolve()
                if args.out
                else REPO_ROOT / "out/manim-stills" / f"{slug}_{args.scene_name}.png"
            )
            final_out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(produced, final_out)
            print(f"Saved still frame -> {display_path(final_out)}")
            return 0

        final_ext = "webm" if args.transparent else "mp4"
        final_out = (
            Path(args.out).resolve()
            if args.out
            else REPO_ROOT / "public/manim" / slug / f"{args.scene_name}.{final_ext}"
        )
        final_out.parent.mkdir(parents=True, exist_ok=True)

        if args.transparent:
            # Ensure Remotion/Chromium-friendly VP9 with alpha (yuva420p)
            subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-v",
                    "warning",
                    "-i",
                    str(produced),
                    "-c:v",
                    "libvpx-vp9",
                    "-pix_fmt",
                    "yuva420p",
                    "-crf",
                    "24",
                    "-b:v",
                    "0",
                    "-auto-alt-ref",
                    "0",
                    "-an",
                    str(final_out),
                ],
                check=True,
            )
        else:
            # Universal BT.709 TV-range yuv420p with 2s GOP & faststart for clean Remotion <Video /> seeking
            subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-v",
                    "warning",
                    "-i",
                    str(produced),
                    "-vf",
                    "scale=out_range=tv:out_color_matrix=bt709,format=yuv420p",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "medium",
                    "-crf",
                    "16",
                    "-profile:v",
                    "high",
                    "-level:v",
                    "4.0",
                    "-g",
                    str(fps * 2),
                    "-keyint_min",
                    str(fps),
                    "-bf",
                    "2",
                    "-color_range",
                    "tv",
                    "-colorspace",
                    "bt709",
                    "-color_primaries",
                    "bt709",
                    "-color_trc",
                    "bt709",
                    "-an",
                    "-movflags",
                    "+faststart",
                    str(final_out),
                ],
                check=True,
            )

    meta = probe_video(final_out, ffprobe_bin)
    meta.update(
        {
            "slug": slug,
            "sceneFile": str(scene_path.relative_to(REPO_ROOT))
            if scene_path.is_relative_to(REPO_ROOT)
            else str(scene_path),
            "sceneName": args.scene_name,
            "transparent": bool(args.transparent),
            "preview": bool(args.preview),
        }
    )
    meta_path = final_out.with_suffix(".meta.json")
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")

    rel_public = (
        str(final_out.relative_to(REPO_ROOT / "public"))
        if final_out.is_relative_to(REPO_ROOT / "public")
        else str(final_out)
    )
    print(f"\nManim render ready: {display_path(final_out)}")
    print(
        f"  {meta['width']}x{meta['height']} @ {meta['fps']} fps | "
        f"{meta['durationSec']:.2f}s ({meta['durationInFrames']} frames) | "
        f"{meta['codec']} ({meta['pixFmt']})"
    )
    print(f"  Metadata : {display_path(meta_path)}")
    print(f"  Remotion : <ManimClip src=\"{rel_public}\" />")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
