---
name: manim-animation
description: Create 9:16 Instagram Reel animations using Manim Community Edition (equations, LaTeX MathTex, geometric proofs, coordinate graphs, vector fields, 3Blue1Brown-style explainers, algorithm visualizations, and 3D surfaces) synced to local voiceover metadata and composited in Remotion via ManimClip. Use whenever the user asks to animate with Manim, make a math/geometry/graph/equation/3Blue1Brown-style Reel, or overlay Manim diagrams on top of a Remotion 2D or 3D scene.
---

# Manim Animation Pipeline for 9:16 Instagram Reels (`1080×1920`, `30 fps`)

Produce crisp mathematical, geometric, scientific, and 3Blue1Brown-style animations in **Manim Community Edition** locked to this workspace's `1080×1920 @ 30 fps` Instagram Reel safe zones, voiceover beat timing, top `<KaraokeCaptions />`, SFX, music, and audit loop.

> **Companion Skills:**
> - **Creative direction, storytelling craft & post descriptions:** [instagram-reel-creator](../instagram-reel-creator/SKILL.md)
> - **Detailed templates & 9:16 coordinate cheat sheet:** [references/manim-reel-patterns.md](./references/manim-reel-patterns.md)

---

## 1. Environment Check & Render CLI (`scripts/render-manim.py`)

Verify the local Manim + LaTeX + FFmpeg toolchain before authoring:

```bash
python3 scripts/render-manim.py --check
```

`scripts/render-manim.py` automatically finds `manim` (`MANIM_BIN`, `PATH`, or `~/miniconda3/envs/manim/bin/manim`), puts `scripts/` on `PYTHONPATH` so scenes import `from manim_kit import ...`, locks portrait `frame_width=9.0, frame_height=16.0`, and writes Remotion-ready video + `.meta.json` into `public/manim/<slug>/`:

```bash
# Fast still frame with 10% safe-zone + top-caption debug overlay (inspect with Read!)
python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py MainScene --slug <slug> --last-frame --safe-zones

# Fast draft preview (540x960 @ 15 fps)
python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py MainScene --slug <slug> --preview

# Full production 9:16 BT.709 MP4 (1080x1920 @ 30 fps -> public/manim/<slug>/MainScene.mp4)
python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py MainScene --slug <slug>

# Transparent alpha overlay WebM (yuva420p -> public/manim/<slug>/OverlayScene.webm)
python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py OverlayScene --slug <slug> --transparent
```

---

## 2. Locked 9:16 Portrait Geometry (`scripts/manim_kit/`)

Always subclass **`ReelScene`**, **`ReelMovingCameraScene`**, or **`ReelThreeDScene`** from `manim_kit` instead of bare `Scene`. They enforce exact 1:1 parity with `src/constants.ts`:

| Region | Pixels (`1080×1920`) | Manim Units (`9.0×16.0`, `1 unit = 120 px`) | Constant (`manim_kit`) |
|---|---|---|---|
| Full frame | `x: 0..1080`, `y: 0..1920` | `x: [-4.5, +4.5]`, `y: [-8.0, +8.0]` | `FRAME_WIDTH`, `FRAME_HEIGHT` |
| 10% safe zone | `x: 108..972`, `y: 192..1728` | `x: [-3.6, +3.6]`, `y: [-6.4, +6.4]` | `SAFE_WIDTH = 7.2`, `SAFE_HEIGHT = 12.8` |
| Top `<KaraokeCaptions />` | `y: 192..330` | `y: [+5.25, +6.40]` | Keep visuals at `y <= CAPTION_SAFE_Y_MAX` (`+5.15`) |
| Usable visual stage | `y: 342..1704` | `y: [-6.20, +5.15]` | `CONTENT_Y_MIN`, `CONTENT_Y_MAX`, `STAGE_CENTER` |

### Safe Layout & Typography Helpers on `ReelScene`
- `self.make_title(text, font_size=48)` / `self.make_label(text, font_size=34)` / `self.make_eq(r"...", font_size=64)` — auto-clamped inside `SAFE_WIDTH` so no equation or label ever overflows the 10% margins.
- `self.make_safe_axes(x_range, y_range, x_length=6.2, y_length=5.6)` — portrait-proportioned coordinate axes sized inside `SAFE_WIDTH`.
- `self.fit_safe(mob)` / `self.clamp_to_safe(mob)` / `self.place_in_stage(mob, y=...)` — guarantee any diagram, matrix, or `VGroup` sits cleanly below the top caption zone and inside safe margins.
- **No useless top chapter pills**: leave `y = +5.25..+6.40` open for `<KaraokeCaptions placement="top" fontSize={48} />`.

---

## 3. Zero-Drift Voiceover Beat Sync

Generate voiceover **before** finalizing Manim animation timings so every visual transition locks to real spoken beats:

```python
from manim import *
from manim_kit import ReelScene, load_voiceover_meta

class MyMathReel(ReelScene):
    palette_name = "slate"  # "slate" | "indigo" | "chalkboard" | "paper"

    def construct(self):
        vo = load_voiceover_meta("my-slug")  # reads public/voiceover/my-slug.meta.json

        # Start beat 1 cleanly and hold until beat 2 begins (zero cumulative drift)
        self.play(Write(eq), run_time=1.0)
        self.wait_until(vo.line_start("s2_reveal"))

        # Time an animation directly to a specific spoken word or line end
        self.play_until(vo.word_time("infinity", after=vo.line_start("s2_reveal")), Transform(a, b))
        self.wait_until(vo.duration)
```

---

## 4. Compositing in Remotion (`<ManimClip />`)

Render Manim silently (`-an`) and let Remotion handle voiceover, SFX, ducked music, and captions via `src/shared/components/ManimClip.tsx`:

```tsx
import { AbsoluteFill } from "remotion";
import { Audio } from "@remotion/media";
import { ManimClip } from "../../shared/components/ManimClip";
import { KaraokeCaptions } from "../../shared/components/KaraokeCaptions";

// Full-frame opaque Manim Reel OR transparent .webm overlay over 2D SVG / 3D Stage3D:
<AbsoluteFill style={{ backgroundColor: "#0B1020" }}>
  <ManimClip src="manim/my-slug/MainScene.mp4" />
  <KaraokeCaptions captions={captions} placement="top" fontSize={48} />
  <Audio src={staticFile("voiceover/my-slug.mp3")} volume={0.92} />
  <Audio src={staticFile("sfx/my-slug-sfx.mp3")} volume={0.45} />
</AbsoluteFill>
```

Use `public/manim/<slug>/<SceneName>.meta.json`'s `durationInFrames` to match the Remotion composition length cleanly.

---

## 5. End-to-End Production & QA Workflow

```text
Task Progress:
- [ ] Step 1: Script story (obey instagram-reel-creator laws; zero em dashes; pure visual clarity on phones)
- [ ] Step 2: Generate voiceover (`scripts/generate-voiceover.py`) and verify `✅ Pronunciation Audit PASSED`
- [ ] Step 3: Author Manim scene in `src/videos/<slug>/manim/scene.py` subclassing `ReelScene` / `ReelThreeDScene`, synced via `load_voiceover_meta` + `wait_until`
- [ ] Step 4: Render `--last-frame --safe-zones` stills and `--preview` draft; inspect stills with `Read` to verify zero safe-zone spills, crisp LaTeX, and clean top-caption clearance
- [ ] Step 5: Render full `1080x1920 @ 30 fps` MP4 (or `--transparent` WebM overlay) via `scripts/render-manim.py` into `public/manim/<slug>/`
- [ ] Step 6: Wire `<ManimClip />`, `<KaraokeCaptions placement="top" fontSize={48} />`, voiceover, SFX stem, and ducked music in `src/videos/<slug>/index.tsx` and register in `src/Root.tsx` via `withLayoutProbe`
- [ ] Step 7: Run `audit-layout.py`, `audit-frames.mjs`, `audit-audio.mjs --pre`, render final MP4, inspect `contact-sheet.mjs` sheets with `Read`, run post-render `audit-audio.mjs`, and write `out/descriptions/<CompositionId>.txt`
```

---

## 6. Visual Craft Rules for Mobile Manim Reels

- **One focal visual at a time**: keep the portrait canvas breathable; clear or morph (`TransformMatchingTex`, `ReplacementTransform`, `FadeOut`) previous steps before introducing new graphs or equations instead of stacking dense walls of math.
- **Animate mechanisms continuously**: drive curves, vectors, Riemann sums, tangent lines, and geometric morphs with `ValueTracker` + `always_redraw` rather than flashing static slides of equations.
- **Never render equations tiny**: keep `MathTex` at `font_size >= 56` (prefer `64–84` for hero formulas) and `Text` at `font_size >= 34` secondary / `46+` primary so everything stays legible on a small phone.
- **Use `--transparent` overlays intentionally**: when pairing Manim math/geometry with a Remotion 2D SVG or Three.js 3D scene, pick high-contrast light strokes/fills and pass `--transparent` so the `.webm` alpha channel composites cleanly over the Remotion stage.
