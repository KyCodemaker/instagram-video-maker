# Manim 9:16 Reel Patterns & Reference Templates

Concrete templates and coordinate rules for authoring phone-readable Manim animations that composite cleanly into Remotion.

---

## 1. Portrait 9:16 Layout Cheat Sheet (`frame_width=9.0`, `frame_height=16.0`)

Because `1.0 Manim unit = 120 px` at `1080×1920`:

```text
  y = +8.00  ┌────────────────────────────────────┐  0 px   (top edge)
  y = +6.40  │  ┌──────────────────────────────┐  │  192 px (SAFE_Y_MAX)
             │  │   TOP KARAOKE CAPTIONS ZONE  │  │
  y = +5.15  │  ├──────────────────────────────┤  │  342 px (CAPTION_SAFE_Y_MAX)
             │  │                              │  │
  y = +3.80  │  │   Hero Title / Formula       │  │  ~504 px
             │  │                              │  │
  y = -0.30  │  │   Main Graph / Geometry /    │  │  ~996 px (STAGE_CENTER ~ -0.525)
             │  │   Animated Mechanism         │  │
             │  │                              │  │
  y = -4.80  │  │   Live Readout / Payoff Eq   │  │  ~1536 px
  y = -6.20  │  └──────────────────────────────┘  │  1704 px (CONTENT_Y_MIN)
  y = -8.00  └────────────────────────────────────┘  1920 px (bottom edge)
             x=-4.5  x=-3.6          x=+3.6  x=+4.5
             0px     108px           972px   1080px
```

---

## 2. Template A — Voiceover-Synced 2D `ReelScene` (`src/videos/<slug>/manim/scene.py`)

```python
import numpy as np
from manim import *
from manim_kit import ReelScene, load_voiceover_meta


class MainScene(ReelScene):
    palette_name = "slate"

    def construct(self):
        vo = load_voiceover_meta("my-slug")

        # Beat 1: Hook graph + dynamic tracker
        axes = self.make_safe_axes(x_range=(-3, 3, 1), y_range=(-1.5, 1.5, 0.5), x_length=6.4, y_length=5.2)
        axes.move_to([0, 0.2, 0])

        k = ValueTracker(1.0)
        wave = always_redraw(
            lambda: axes.plot(
                lambda x: np.sin(k.get_value() * x),
                color=self.palette["primary"],
                stroke_width=6,
            )
        )
        eq = self.make_eq(r"y = \sin(kx)", font_size=68, color=self.palette["accent"])
        eq.move_to([0, -4.2, 0])

        self.play(Create(axes), run_time=0.7)
        self.add(wave)
        self.play(Write(eq), run_time=0.8)
        self.play(k.animate.set_value(3.5), run_time=1.8, rate_func=smooth)
        self.wait_until(vo.line_start("s2_turn"))

        # Beat 2: Smooth equation morph
        eq2 = self.make_eq(r"y = \sin(kx) + \tfrac{1}{3}\sin(3kx)", font_size=60, color=self.palette["success"])
        eq2.move_to([0, -4.2, 0])
        self.play(TransformMatchingTex(eq, eq2), run_time=1.0)
        self.wait_until(vo.duration)
```

---

## 3. Template B — 3D Manim Surface (`ReelThreeDScene`)

```python
import numpy as np
from manim import *
from manim_kit import ReelThreeDScene


class SurfaceScene(ReelThreeDScene):
    palette_name = "indigo"

    def construct(self):
        self.set_camera_orientation(phi=68 * DEGREES, theta=-45 * DEGREES, zoom=0.75)

        axes = ThreeDAxes(x_range=(-3, 3, 1), y_range=(-3, 3, 1), z_range=(-2, 2, 1), x_length=5.2, y_length=5.2, z_length=4.0)
        surface = Surface(
            lambda u, v: axes.c2p(u, v, np.sin(u) * np.cos(v)),
            u_range=[-2.6, 2.6],
            v_range=[-2.6, 2.6],
            resolution=(24, 24),
            fill_opacity=0.85,
            checkerboard_colors=[self.palette["primary"], self.palette["secondary"]],
        )

        # Fixed-in-frame 2D title stays crisp below the top caption zone
        eq = self.make_eq(r"z = \sin(x)\cos(y)", font_size=64, color=self.palette["accent"])
        eq.move_to([0, -5.0, 0])
        self.add_fixed_in_frame_mobjects(eq)

        self.play(Create(axes), Create(surface), Write(eq), run_time=1.6)
        self.begin_ambient_camera_rotation(rate=0.35)
        self.wait(3.0)
        self.stop_ambient_camera_rotation()
```

---

## 4. Template C — Transparent Overlay on Top of Remotion 2D/3D

Render with `--transparent`:

```bash
python3 scripts/render-manim.py src/videos/<slug>/manim/overlay.py FormulaOverlay --slug <slug> --transparent
```

In `src/videos/<slug>/index.tsx`:

```tsx
<AbsoluteFill>
  {/* Underlying Remotion 2D SVG or 3D Stage3D world */}
  <MyBackgroundScene />

  {/* Alpha-composited Manim MathTex / vector overlay */}
  <ManimClip src="manim/my-slug/FormulaOverlay.webm" />

  {/* Top captions stay crisp above everything */}
  <KaraokeCaptions captions={captions} placement="top" fontSize={48} />
</AbsoluteFill>
```

---

## 5. Template D — Full Remotion Wrapper (`src/videos/<slug>/index.tsx`)

```tsx
import React, { useCallback, useEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, interpolate, staticFile, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";
import type { Caption } from "@remotion/captions";
import { KaraokeCaptions } from "../../shared/components/KaraokeCaptions";
import { ManimClip } from "../../shared/components/ManimClip";

export const MY_MANIM_REEL_DURATION = 900; // match public/manim/<slug>/MainScene.meta.json durationInFrames

export interface MyManimReelProps {
  includeMusic?: boolean;
}

export const MyManimReel: React.FC<MyManimReelProps> = ({ includeMusic = true }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [handle] = useState(() => delayRender("Loading captions"));

  const loadCaptions = useCallback(async () => {
    try {
      const res = await fetch(staticFile("voiceover/my-slug.captions.json"));
      setCaptions((await res.json()) as Caption[]);
      continueRender(handle);
    } catch (err) {
      cancelRender(err);
    }
  }, [handle]);

  useEffect(() => {
    loadCaptions();
  }, [loadCaptions]);

  const fadeStart = Math.max(0, durationInFrames - 2 * fps);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B1020" }}>
      <Audio src={staticFile("voiceover/my-slug.mp3")} volume={0.92} />
      <Audio src={staticFile("sfx/my-slug-sfx.mp3")} volume={0.42} />
      {includeMusic ? (
        <Audio
          src={staticFile("trending_music/Massobeats_Rose_Water.mp3")}
          trimBefore={0}
          volume={(f) =>
            interpolate(f, [0, fadeStart, durationInFrames - 1], [0.28, 0.28, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            })
          }
        />
      ) : null}

      <ManimClip src="manim/my-slug/MainScene.mp4" />
      <KaraokeCaptions captions={captions} placement="top" fontSize={48} />
    </AbsoluteFill>
  );
};
```

---

## 6. Common Manim Pitfalls on Vertical Reels

1. **Landscape defaults (`16:9`) sneaking in**: Always render via `scripts/render-manim.py` (which injects `frame_width=9.0`, `frame_height=16.0`, `1080×1920 @ 30 fps`) instead of bare `manim -pql`.
2. **Equations clipping horizontally**: Wide LaTeX lines easily exceed `SAFE_WIDTH = 7.2`. Break multi-step derivations vertically across `VGroup(...).arrange(DOWN, buff=0.55)` and always pass through `self.make_eq(...)` or `self.fit_safe(...)`.
3. **Top caption collision**: Never place titles or top of graphs above `y = +5.15`. Run `--last-frame --safe-zones` and visually confirm via `Read` before rendering the full 30 fps MP4.
4. **Slow draft iteration**: Pass `--preview` (`540×960 @ 15 fps`) while iterating choreography, then run without `--preview` for the final `1080×1920 @ 30 fps` BT.709 render.
5. **Caching stale frames after editing helper modules**: Manim caches partial animations based on `construct()` bytecode; if you only edited an imported helper or voiceover JSON, pass `--disable-caching`.
