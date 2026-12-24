import React from "react";
import { AbsoluteFill, staticFile, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import { HEIGHT, WIDTH } from "../../constants";

export interface ManimClipProps {
  /** Path relative to `public/` (e.g. "manim/my-reel/MainScene.mp4" or ".webm" for transparent overlays) */
  src: string;
  /** Optional trim start in frames (at composition fps) */
  trimBefore?: number;
  /** Optional trim end in frames (at composition fps) */
  trimAfter?: number;
  /** Playback speed multiplier (default 1) */
  playbackRate?: number;
  /** Loop clip if shorter than enclosing Sequence */
  loop?: boolean;
  /** Overall opacity (default 1) */
  opacity?: number;
  /** Object fit mode (default "cover" for full-frame 9:16 Manim renders) */
  fit?: "cover" | "contain";
  /** Extra CSS styles on the <Video> element */
  style?: React.CSSProperties;
}

/**
 * Drop-in Remotion wrapper for Manim Community Edition videos rendered via
 * `python3 scripts/render-manim.py` into `public/manim/<slug>/<SceneName>.{mp4,webm}`.
 *
 * Uses `@remotion/media`'s muted `<Video />` so Manim's visual track composites cleanly
 * with Remotion voiceover (`public/voiceover/`), SFX (`public/sfx/`), ducked music
 * (`public/trending_music/`), and top `<KaraokeCaptions placement="top" fontSize={48} />`.
 */
export const ManimClip: React.FC<ManimClipProps> = ({
  src,
  trimBefore,
  trimAfter,
  playbackRate = 1,
  loop = false,
  opacity = 1,
  fit = "cover",
  style,
}) => {
  const { width, height } = useVideoConfig();

  return (
    <AbsoluteFill style={{ opacity, pointerEvents: "none" }}>
      <Video
        muted
        src={staticFile(src)}
        trimBefore={trimBefore}
        trimAfter={trimAfter}
        playbackRate={playbackRate}
        loop={loop}
        style={{
          width: width || WIDTH,
          height: height || HEIGHT,
          objectFit: fit,
          display: "block",
          ...style,
        }}
      />
    </AbsoluteFill>
  );
};
