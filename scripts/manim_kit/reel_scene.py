"""
9:16 Instagram Reel base scenes, safe-zone helpers, and voiceover beat sync for Manim.

Coordinate system locked 1:1 to Remotion's src/constants.ts:
  - Pixel canvas : 1080 x 1920 @ 30 fps
  - Manim frame  : frame_width = 9.0, frame_height = 16.0  (1.0 Manim unit = 120 px)
  - X range      : [-4.5, +4.5]  | 10% horizontal safe zone (108 px): [-3.6, +3.6] (width 7.2)
  - Y range      : [-8.0, +8.0]  | 10% vertical safe zone   (192 px): [-6.4, +6.4] (height 12.8)
  - Top captions : <KaraokeCaptions placement="top" fontSize={48} /> occupies y = 192..330 px
                   (Manim y = +6.4 down to +5.25), so main visuals stay at y <= +5.15.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Iterable

import numpy as np
from manim import (
    Axes,
    DashedVMobject,
    DOWN,
    LEFT,
    MathTex,
    Mobject,
    MovingCameraScene,
    ORIGIN,
    Rectangle,
    RIGHT,
    Scene,
    Tex,
    Text,
    ThreeDScene,
    UP,
    VGroup,
    config,
)

# ---------------------------------------------------------------------------
# Locked 9:16 Instagram Reel geometry constants (1.0 Manim unit = 120 px)
# ---------------------------------------------------------------------------
PIXEL_WIDTH = 1080
PIXEL_HEIGHT = 1920
FPS = 30

FRAME_WIDTH = 9.0
FRAME_HEIGHT = 16.0
PX_PER_UNIT = PIXEL_WIDTH / FRAME_WIDTH  # 120.0 px per Manim unit

SAFE_X_MIN = -3.6
SAFE_X_MAX = 3.6
SAFE_WIDTH = 7.2  # 864 px

SAFE_Y_MIN = -6.4
SAFE_Y_MAX = 6.4
SAFE_HEIGHT = 12.8  # 1536 px

# Reserve y = +5.25..+6.4 (208..330 px from top) for <KaraokeCaptions placement="top" />
CAPTION_SAFE_Y_MAX = 5.15
CONTENT_Y_MAX = CAPTION_SAFE_Y_MAX
CONTENT_Y_MIN = -6.20
CONTENT_HEIGHT = CONTENT_Y_MAX - CONTENT_Y_MIN  # 11.35 units (1362 px)
STAGE_CENTER = np.array([0.0, (CONTENT_Y_MAX + CONTENT_Y_MIN) / 2.0, 0.0])  # (0, -0.525, 0)

# Curated high-contrast mobile palettes
PALETTES: dict[str, dict[str, str]] = {
    "slate": {
        "bg": "#0B1020",
        "surface": "#151D36",
        "text": "#F8FAFC",
        "muted": "#94A3B8",
        "accent": "#FBBF24",
        "primary": "#38BDF8",
        "secondary": "#A78BFA",
        "success": "#34D399",
        "danger": "#F87171",
    },
    "indigo": {
        "bg": "#0E0C1E",
        "surface": "#1A1638",
        "text": "#F6EFE3",
        "muted": "#A5A1C2",
        "accent": "#FF8A3D",
        "primary": "#7FD4FF",
        "secondary": "#EC4899",
        "success": "#5BE08A",
        "danger": "#FF5A4A",
    },
    "chalkboard": {
        "bg": "#111A17",
        "surface": "#1A2924",
        "text": "#F4F6F0",
        "muted": "#9FB5AA",
        "accent": "#FCD34D",
        "primary": "#5EEAD4",
        "secondary": "#FDA4AF",
        "success": "#86EFAC",
        "danger": "#FCA5A5",
    },
    "paper": {
        "bg": "#FAF4E6",
        "surface": "#F1E7D2",
        "text": "#1E1915",
        "muted": "#5C534A",
        "accent": "#D97706",
        "primary": "#0369A1",
        "secondary": "#9333EA",
        "success": "#15803D",
        "danger": "#DC2626",
    },
}


def configure_portrait_config(
    *,
    pixel_width: int = PIXEL_WIDTH,
    pixel_height: int = PIXEL_HEIGHT,
    fps: int = FPS,
    background_color: str | None = None,
) -> None:
    """Apply locked 9:16 portrait dimensions to Manim's global config."""
    config.pixel_width = pixel_width
    config.pixel_height = pixel_height
    config.frame_rate = fps
    config.frame_width = FRAME_WIDTH
    config.frame_height = FRAME_HEIGHT
    if background_color is not None:
        config.background_color = background_color


# ---------------------------------------------------------------------------
# Voiceover metadata reader for zero-drift audio/animation sync
# ---------------------------------------------------------------------------
class VoiceoverMeta:
    """Typed helper around public/voiceover/<slug>.meta.json from generate-voiceover.py."""

    def __init__(self, data: dict[str, Any]):
        self.raw = data
        self.duration: float = float(data.get("durationInSeconds", 0.0))
        self.fps: int = int(data.get("fps", FPS))
        self.lines: list[dict[str, Any]] = list(data.get("lines", []))
        self.words: list[dict[str, Any]] = list(data.get("words", []))
        self._by_id: dict[str, dict[str, Any]] = {
            str(ln["id"]): ln for ln in self.lines if ln.get("id") is not None
        }

    def line(self, key: str | int) -> dict[str, Any]:
        if isinstance(key, int):
            return self.lines[key]
        if key in self._by_id:
            return self._by_id[key]
        raise KeyError(f"Voiceover line '{key}' not found. Available: {list(self._by_id.keys())}")

    def line_start(self, key: str | int) -> float:
        return float(self.line(key)["startSec"])

    def line_end(self, key: str | int) -> float:
        ln = self.line(key)
        return float(ln.get("sceneEndSec", ln["endSec"]))

    def line_speech_end(self, key: str | int) -> float:
        return float(self.line(key)["endSec"])

    def line_duration(self, key: str | int) -> float:
        return max(0.0, self.line_end(key) - self.line_start(key))

    def word_time(self, query: str, *, after: float = 0.0, end: bool = False) -> float:
        """Return start (or end) timestamp in seconds of the first matching spoken word at/after `after`."""
        q = query.strip().lower()
        for w in self.words:
            t0 = float(w.get("start", w.get("startSec", 0.0)))
            if t0 + 1e-4 < after:
                continue
            token = str(w.get("word", w.get("text", ""))).strip(".,!?;:\"' ").lower()
            if token == q:
                return float(w.get("end", w.get("endSec", t0))) if end else t0
        raise ValueError(f"Word '{query}' not found in voiceover metadata after {after:.2f}s")


def load_voiceover_meta(slug_or_path: str | Path) -> VoiceoverMeta:
    """Load public/voiceover/<slug>.meta.json (or an explicit path)."""
    p = Path(slug_or_path)
    if not p.exists():
        cand = Path("public/voiceover") / f"{slug_or_path}.meta.json"
        if cand.exists():
            p = cand
        else:
            raise FileNotFoundError(
                f"Voiceover meta not found at '{slug_or_path}' or '{cand}'. "
                "Generate it first with scripts/generate-voiceover.py."
            )
    return VoiceoverMeta(json.loads(p.read_text(encoding="utf-8")))


# ---------------------------------------------------------------------------
# Base Scene Mixin for 9:16 Instagram Reels
# ---------------------------------------------------------------------------
class ReelSceneMixin:
    """Shared safe-zone, typography, and voiceover-sync helpers for 9:16 Manim Reels."""

    palette_name: str = "slate"
    use_transparent_bg: bool = False

    def setup(self) -> None:
        super().setup()  # type: ignore[misc]
        self.palette = PALETTES.get(self.palette_name, PALETTES["slate"])
        if not config.transparent and not self.use_transparent_bg:
            self.camera.background_color = self.palette["bg"]  # type: ignore[attr-defined]
        if os.environ.get("MANIM_SAFE_ZONE_DEBUG") == "1":
            self.add_safe_zone_guides()

    def add_safe_zone_guides(self) -> VGroup:
        """Overlay 10% Instagram safe-zone box + top KaraokeCaptions zone for visual QA."""
        outer_safe = DashedVMobject(
            Rectangle(width=SAFE_WIDTH, height=SAFE_HEIGHT, color="#22C55E", stroke_width=2.0),
            num_dashes=48,
        )
        caption_box = Rectangle(
            width=SAFE_WIDTH,
            height=SAFE_Y_MAX - CAPTION_SAFE_Y_MAX,
            color="#F59E0B",
            stroke_width=2.0,
            fill_color="#F59E0B",
            fill_opacity=0.14,
        ).move_to([0.0, (SAFE_Y_MAX + CAPTION_SAFE_Y_MAX) / 2.0, 0.0])
        caption_lbl = Text("TOP CAPTIONS ZONE", font_size=22, color="#FDE68A").move_to(caption_box)
        guides = VGroup(outer_safe, caption_box, caption_lbl).set_z_index(1000)
        if hasattr(self, "add_fixed_in_frame_mobjects"):
            self.add_fixed_in_frame_mobjects(guides)  # type: ignore[attr-defined]
        else:
            self.add(guides)  # type: ignore[attr-defined]
        return guides

    @property
    def elapsed(self) -> float:
        """Exact elapsed scene time in seconds from Manim's renderer."""
        return float(self.renderer.time)  # type: ignore[attr-defined]

    def wait_until(self, target_sec: float) -> None:
        """Wait until the scene clock reaches `target_sec` (prevents drift vs voiceover)."""
        delta = target_sec - self.elapsed
        min_frame = 1.0 / max(1, int(config.frame_rate))
        if delta >= min_frame * 0.5:
            self.wait(delta)  # type: ignore[attr-defined]

    def play_until(
        self,
        target_end_sec: float,
        *animations: Any,
        min_run_time: float = 0.2,
        **kwargs: Any,
    ) -> None:
        """Play animations sized to finish cleanly at `target_end_sec`."""
        rt = max(min_run_time, target_end_sec - self.elapsed)
        self.play(*animations, run_time=rt, **kwargs)  # type: ignore[attr-defined]

    def fit_safe(
        self,
        mob: Mobject,
        *,
        max_width: float = SAFE_WIDTH - 0.3,
        max_height: float | None = CONTENT_HEIGHT - 0.4,
    ) -> Mobject:
        """Scale down `mob` only if it exceeds portrait safe-zone dimensions."""
        if mob.width > max_width and mob.width > 1e-6:
            mob.scale(max_width / mob.width)
        if max_height is not None and mob.height > max_height and mob.height > 1e-6:
            mob.scale(max_height / mob.height)
        return mob

    def clamp_to_safe(self, mob: Mobject, *, allow_caption_zone: bool = False) -> Mobject:
        """Nudge `mob` strictly inside horizontal and vertical safe zones."""
        top_limit = SAFE_Y_MAX if allow_caption_zone else CAPTION_SAFE_Y_MAX
        dx = 0.0
        dy = 0.0
        if mob.get_left()[0] < SAFE_X_MIN:
            dx = SAFE_X_MIN - mob.get_left()[0]
        elif mob.get_right()[0] > SAFE_X_MAX:
            dx = SAFE_X_MAX - mob.get_right()[0]
        if mob.get_top()[1] > top_limit:
            dy = top_limit - mob.get_top()[1]
        elif mob.get_bottom()[1] < CONTENT_Y_MIN:
            dy = CONTENT_Y_MIN - mob.get_bottom()[1]
        if dx or dy:
            mob.shift(RIGHT * dx + UP * dy)
        return mob

    def place_in_stage(
        self,
        mob: Mobject,
        *,
        y: float | None = None,
        max_width: float = SAFE_WIDTH - 0.3,
        max_height: float | None = CONTENT_HEIGHT - 0.4,
    ) -> Mobject:
        """Fit `mob` to safe width/height and center it on the portrait visual stage."""
        self.fit_safe(mob, max_width=max_width, max_height=max_height)
        target_y = float(STAGE_CENTER[1]) if y is None else y
        mob.move_to([0.0, target_y, 0.0])
        return self.clamp_to_safe(mob)

    def make_title(
        self,
        text: str,
        *,
        font_size: float = 48,
        color: str | None = None,
        weight: str = "BOLD",
        max_width: float = SAFE_WIDTH - 0.3,
    ) -> Text:
        """Create a mobile-readable primary title guaranteed to fit inside SAFE_WIDTH."""
        mob = Text(text, font_size=font_size, color=color or self.palette["text"], weight=weight)
        return self.fit_safe(mob, max_width=max_width, max_height=None)  # type: ignore[return-value]

    def make_label(
        self,
        text: str,
        *,
        font_size: float = 34,
        color: str | None = None,
        max_width: float = SAFE_WIDTH - 0.4,
    ) -> Text:
        """Create a secondary/helper label strictly smaller than primary text yet phone-legible."""
        mob = Text(text, font_size=font_size, color=color or self.palette["muted"])
        return self.fit_safe(mob, max_width=max_width, max_height=None)  # type: ignore[return-value]

    def make_eq(
        self,
        *tex_strings: str,
        font_size: float = 64,
        color: str | None = None,
        max_width: float = SAFE_WIDTH - 0.4,
        **kwargs: Any,
    ) -> MathTex:
        """Create a crisp LaTeX equation clamped inside SAFE_WIDTH."""
        mob = MathTex(*tex_strings, font_size=font_size, color=color or self.palette["text"], **kwargs)
        return self.fit_safe(mob, max_width=max_width, max_height=None)  # type: ignore[return-value]

    def make_tex(
        self,
        *tex_strings: str,
        font_size: float = 52,
        color: str | None = None,
        max_width: float = SAFE_WIDTH - 0.4,
        **kwargs: Any,
    ) -> Tex:
        """Create a LaTeX text/math block clamped inside SAFE_WIDTH."""
        mob = Tex(*tex_strings, font_size=font_size, color=color or self.palette["text"], **kwargs)
        return self.fit_safe(mob, max_width=max_width, max_height=None)  # type: ignore[return-value]

    def make_safe_axes(
        self,
        x_range: Iterable[float] = (-4, 4, 1),
        y_range: Iterable[float] = (-4, 4, 1),
        *,
        x_length: float = 6.2,
        y_length: float = 5.6,
        color: str | None = None,
        **kwargs: Any,
    ) -> Axes:
        """Create portrait-proportioned Axes guaranteed to sit cleanly inside SAFE_WIDTH."""
        axis_cfg = {"color": color or self.palette["muted"], "include_tip": True}
        user_cfg = kwargs.pop("axis_config", {})
        axis_cfg.update(user_cfg)
        return Axes(
            x_range=list(x_range),
            y_range=list(y_range),
            x_length=min(x_length, SAFE_WIDTH - 0.6),
            y_length=min(y_length, CONTENT_HEIGHT - 2.0),
            axis_config=axis_cfg,
            **kwargs,
        )


class ReelScene(ReelSceneMixin, Scene):
    """2D 9:16 portrait Manim Scene pre-aligned to Instagram Reel safe zones."""


class ReelMovingCameraScene(ReelSceneMixin, MovingCameraScene):
    """2D 9:16 portrait Manim MovingCameraScene with smooth zoom/pan + safe-zone helpers."""


class ReelThreeDScene(ReelSceneMixin, ThreeDScene):
    """3D 9:16 portrait Manim ThreeDScene with safe-zone helpers and voiceover sync."""
