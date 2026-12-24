#!/usr/bin/env python3
"""
Static (source-code) SVG Text-in-Box & Em-Dash Auditor for Remotion Reels: the fast first pass.

This reads the TSX, not the render, so it only sees literal sizes. It catches:
1. Literal text / <CountUp> spilling outside or crowding the border of its enclosing literal-width <rect>
   (e.g. "2.7 QUADRILLION JOULES" inside a 390px rect, or "MAX LOAD · 10 MINUTES" in a narrow box).
2. Em dashes (—) in any non-comment TSX string/text.
3. Optional `--crop-boxes <still.png> <out_crop.png>` mode to produce a 2x-magnified composite crop
   of the top HUD banner + center diagram boxes so the `Read` vision tool can inspect box borders at close range.

It does NOT check the 9:16 safe zone, text-on-text overlap, text hidden under shapes, or anything computed at runtime
(camera zoom, animated positions, dynamic widths). Those are measured on the real render, every few frames, by
`node scripts/audit-frames.mjs <CompositionId>`; run both. Passing this script alone is not a layout pass.

Usage:
  python3 scripts/audit-layout.py src/videos/<slug>/scenes/<Scene>.tsx
  python3 scripts/audit-layout.py --crop-boxes /tmp/shot.png /tmp/shot_zoom.png
"""

import argparse
import re
import sys
from pathlib import Path

UNZOOMED_SCREEN_W = 607.5
UNZOOMED_SAFE_W = 486.0
MIN_BOX_PADDING = 28.0  # Minimum total horizontal padding (14px left + 14px right) inside a <rect>


def strip_comments(src: str) -> str:
    """Replace // and /* ... */ comments with spaces while preserving line numbers."""
    def repl_block(m: re.Match) -> str:
        return "".join("\n" if c == "\n" else " " for c in m.group(0))

    no_block = re.sub(r"/\*.*?\*/", repl_block, src, flags=re.DOTALL)
    lines = []
    for line in no_block.splitlines():
        s = line.lstrip()
        if s.startswith("//"):
            lines.append("")
        else:
            lines.append(re.sub(r"//.*$", "", line))
    return "\n".join(lines)


def estimate_text_width(text: str, font_size: float, letter_spacing: float = 0.0, is_mono: bool = True) -> float:
    """
    Estimate rendered SVG text width in viewBox units.
    JetBrains Mono (FONT.ui) has ~0.62 em advance width; Fredoka 800 (FONT.title) has ~0.64 em on uppercase.
    """
    clean = re.sub(r"\$\{[^}]+\}", "88,888", text)
    # a JSX expression ({value}, {String(n)}) is runtime text: estimate it as two characters here and leave the real
    # measurement to scripts/audit-frames.mjs, which reads the rendered geometry
    clean = re.sub(r"\{[^{}]*\}", "88", clean)
    n = len(clean)
    if n == 0:
        return 0.0
    char_factor = 0.62 if is_mono else 0.64
    return n * (font_size * char_factor + letter_spacing)


def audit_file(path: Path) -> list[str]:
    raw_src = path.read_text(encoding="utf-8")
    src = strip_comments(raw_src)
    errors: list[str] = []

    # 1. Check for em dashes (—) in non-comment code/JSX
    for line_no, line in enumerate(src.splitlines(), start=1):
        if "—" in line:
            errors.append(f"{path}:{line_no}: Forbidden em dash ('—') found in on-screen text: {line.strip()}")

    # 2. Check custom <g> blocks containing a <rect> and <text> / <CountUp> siblings
    # Match innermost <g>...</g> blocks that contain a <rect> and at least one <text> or <CountUp>
    pattern_inner_g = re.compile(r"<g\b[^>]*>((?:(?!</?g\b).)*?)</g>", re.DOTALL)
    for g_match in pattern_inner_g.finditer(src):
        body = g_match.group(1)
        rect_matches = list(re.finditer(r"<rect\b([^>]*?)/?>", body, re.DOTALL))
        if not rect_matches:
            continue
        best_rect = None
        best_area = -1.0
        for rm in rect_matches:
            rattrs = rm.group(1)
            rw_m = re.search(r"\bwidth=\{\s*([0-9.]+)\s*\}", rattrs)
            rh_m = re.search(r"\bheight=\{\s*([0-9.]+)\s*\}", rattrs)
            rx_m = re.search(r"\bx=\{\s*(-?[0-9.]+)\s*\}", rattrs)
            if not rw_m:
                continue
            rw = float(rw_m.group(1))
            rh = float(rh_m.group(1)) if rh_m else 60.0
            rx = float(rx_m.group(1)) if rx_m else -rw / 2.0
            if rw * rh > best_area:
                best_area = rw * rh
                best_rect = (rw, rx)
        if not best_rect:
            continue
        rect_w, rect_x = best_rect
        rect_left = rect_x
        rect_right = rect_x + rect_w

        # Check all <text> elements inside this <g>
        for tm in re.finditer(r"<text\b([^>]*)>(.*?)</text>", body, re.DOTALL):
            t_attrs = tm.group(1)
            t_content = " ".join(tm.group(2).strip().split())
            t_line = src[: g_match.start() + tm.start()].count("\n") + 1

            fs_m = re.search(r"\bfontSize=\{\s*([0-9.]+)\s*\}", t_attrs)
            ls_m = re.search(r"\bletterSpacing=\{\s*([0-9.]+)\s*\}", t_attrs)
            tx_m = re.search(r"\bx=\{\s*(-?[0-9.]+)\s*\}", t_attrs)
            is_title = "FONT.title" in t_attrs

            fs = float(fs_m.group(1)) if fs_m else 28.0
            ls = float(ls_m.group(1)) if ls_m else 0.0
            tx = float(tx_m.group(1)) if tx_m else 0.0

            tw = estimate_text_width(t_content, fs, ls, is_mono=not is_title)
            text_left = tx - tw / 2.0
            text_right = tx + tw / 2.0

            if text_left < rect_left + MIN_BOX_PADDING / 2 or text_right > rect_right - MIN_BOX_PADDING / 2:
                errors.append(
                    f"{path}:{t_line}: <text> \"{t_content}\" (est. width ~{tw:.0f}px at fontSize={fs:.0f}, "
                    f"x={tx:.0f} -> [{text_left:.0f}..{text_right:.0f}]) overflows or crowds <rect> "
                    f"(width={rect_w:.0f}, [{rect_left:.0f}..{rect_right:.0f}]). "
                    f"Use <HudCard /> / <SchBox />, widen <rect>, or reduce fontSize."
                )

        # Check all <CountUp /> elements inside this <g>
        for cm in re.finditer(r"<CountUp\b([^>]*?)/?>", body, re.DOTALL):
            c_attrs = cm.group(1)
            c_line = src[: g_match.start() + cm.start()].count("\n") + 1

            to_m = re.search(r"\bto=\{\s*([0-9.]+)\s*\}", c_attrs)
            sz_m = re.search(r"\bsize=\{\s*([0-9.]+)\s*\}", c_attrs)
            mw_m = re.search(r"\bmaxWidth=\{\s*([0-9.]+)\s*\}", c_attrs)
            sx_m = re.search(r'\bsuffix="([^"]*)"', c_attrs)
            cx_m = re.search(r"\bx=\{\s*(-?[0-9.]+)\s*\}", c_attrs)

            to_val = float(to_m.group(1)) if to_m else 100.0
            sz = float(sz_m.group(1)) if sz_m else 48.0
            max_w = float(mw_m.group(1)) if mw_m else 336.0
            suffix = sx_m.group(1) if sx_m else ""
            cx = float(cx_m.group(1)) if cx_m else 0.0

            num_str = f"{to_val:,.1f}" if "." in (to_m.group(1) if to_m else "") else f"{int(to_val):,}"
            full_str = f"{num_str}{suffix}"
            raw_cw = estimate_text_width(full_str, sz, 0.0, is_mono=True)
            cw = min(raw_cw, max_w)
            c_left = cx - cw / 2.0
            c_right = cx + cw / 2.0

            if c_left < rect_left + MIN_BOX_PADDING / 2 or c_right > rect_right - MIN_BOX_PADDING / 2:
                errors.append(
                    f"{path}:{c_line}: <CountUp> max string \"{full_str}\" (width ~{cw:.0f}px, "
                    f"x={cx:.0f} -> [{c_left:.0f}..{c_right:.0f}]) overflows or crowds <rect> "
                    f"(width={rect_w:.0f}, [{rect_left:.0f}..{rect_right:.0f}]). "
                    f"Pass maxWidth={{rectWidth - 40}} or widen <rect>."
                )

        # 3. Check for dangling suspension lines (<line y1={0} y2={>0}>) paired with a <rect y={<0}> in the same <g>
        # (e.g. a balance scale pan where strings hang down into empty air while the box floats above the beam)
        line_tags = list(re.finditer(r"<line\b([^>]*?)/?>", body, re.DOTALL))
        down_lines = 0
        for lm in line_tags:
            lattrs = lm.group(1)
            y1_m = re.search(r"\by1=\{\s*(-?[0-9.]+)\s*\}", lattrs)
            y2_m = re.search(r"\by2=\{\s*(-?[0-9.]+)\s*\}", lattrs)
            if y1_m and y2_m and float(y1_m.group(1)) == 0.0 and float(y2_m.group(1)) > 20.0:
                down_lines += 1
        if down_lines >= 2:
            for rm in rect_matches:
                rattrs = rm.group(1)
                ry_m = re.search(r"\by=\{\s*(-?[0-9.]+)\s*\}", rattrs)
                rh_m = re.search(r"\bheight=\{\s*([0-9.]+)\s*\}", rattrs)
                if ry_m and rh_m and (float(ry_m.group(1)) + float(rh_m.group(1))) <= 0.0:
                    r_line = src[: g_match.start() + rm.start()].count("\n") + 1
                    errors.append(
                        f"{path}:{r_line}: Disconnected suspension geometry: <line> chains hang downward (y2 > 0) "
                        f"while <rect> sits above the pivot (y={ry_m.group(1)}). Attach a visible scale pan at the bottom "
                        f"of the chains and place the weight/card at y > 0."
                    )

    return errors


def crop_boxes(in_png: Path, out_png: Path):
    """
    Create a 2x zoomed visual inspection strip showing the Top HUD Pill region
    and the Center Diagram/Box region so Read can inspect box borders at high resolution.
    """
    from PIL import Image

    img = Image.open(in_png).convert("RGB")
    w, h = img.size
    # Top HUD region: x=100..980, y=100..380
    top_crop = img.crop((80, 90, w - 80, 410))
    # Center Diagram/Box region: x=80..1000, y=420..1380
    mid_crop = img.crop((80, 420, w - 80, 1380))

    canvas = Image.new("RGB", (w - 160, top_crop.height + 16 + mid_crop.height), (15, 23, 42))
    canvas.paste(top_crop, (0, 0))
    canvas.paste(mid_crop, (0, top_crop.height + 16))
    canvas.save(out_png)
    print(f"Saved zoomed box-inspection crop: {out_png}")


def main():
    parser = argparse.ArgumentParser(description="Audit Remotion scene TSX for text-in-box overflow and 9:16 safe zones")
    parser.add_argument("files", nargs="*", help="Scene TSX file(s) to audit")
    parser.add_argument("--crop-boxes", nargs=2, metavar=("IN_PNG", "OUT_PNG"), help="Generate zoomed box crop from still PNG")
    args = parser.parse_args()

    if args.crop_boxes:
        crop_boxes(Path(args.crop_boxes[0]), Path(args.crop_boxes[1]))
        return

    if not args.files:
        parser.print_help()
        sys.exit(1)

    all_errors: list[str] = []
    for f in args.files:
        p = Path(f)
        if not p.exists():
            print(f"File not found: {p}", file=sys.stderr)
            sys.exit(1)
        all_errors.extend(audit_file(p))

    if all_errors:
        print(f"❌ Layout Audit FAILED with {len(all_errors)} issue(s):")
        for err in all_errors:
            print(f"  - {err}")
        sys.exit(2)
    else:
        print(f"✅ Layout Audit PASSED ({len(args.files)} file(s) checked: zero text-box overflows, zero em dashes).")


if __name__ == "__main__":
    main()
