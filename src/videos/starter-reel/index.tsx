import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FPS, HEIGHT, SAFE_ZONE_H, SAFE_ZONE_V, WIDTH } from "../../constants";
import { ShotFrame, DuskSky, Sun, Skyline, Stars, FONT } from "../../shared/what-if-engine";

export const STARTER_REEL_DURATION = 4 * FPS; // 4s starter template (120 frames @ 30fps)

/**
 * Minimal brand-free starter template composition so Remotion Studio opens
 * cleanly on a fresh workspace and demonstrates the 10% Instagram safe zones.
 * Add your own compositions under `src/videos/<slug>/` and register them in `src/Root.tsx`.
 */
export const StarterReel: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cardIn = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  const subIn = spring({
    frame,
    fps,
    delay: 14,
    config: { damping: 16, stiffness: 110 },
  });

  const riseY = interpolate(cardIn, [0, 1], [36, 0]);
  const safeW = WIDTH - SAFE_ZONE_H * 2;
  const safeH = HEIGHT - SAFE_ZONE_V * 2;

  return (
    <AbsoluteFill style={{ backgroundColor: "#120E26" }}>
      <ShotFrame>
        <DuskSky id="starterSky" horizonY={740} />
        <Stars seed={7} x0={520} y0={0} w={880} h={420} t={frame} n={28} o={0.55} />
        <Sun x={960} y={700} r={88} t={frame} />
        <Skyline y={840} seed={11} color="#1D1338" h={150} />
        <rect x={-400} y={836} width={2720} height={360} fill="#120C26" />
      </ShotFrame>

      {/* Safe-zone centered SVG card demonstrating compliant >= 48px primary & 36px helper typography */}
      <svg
        width={WIDTH}
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        style={{ position: "absolute", inset: 0, display: "block" }}
      >
        <rect
          x={SAFE_ZONE_H}
          y={SAFE_ZONE_V}
          width={safeW}
          height={safeH}
          rx={32}
          fill="none"
          stroke="rgba(255, 255, 255, 0.14)"
          strokeWidth={2}
          strokeDasharray="12 12"
        />

        <g transform={`translate(${WIDTH / 2} ${HEIGHT / 2 - 40 + riseY})`} opacity={cardIn}>
          <rect
            x={-370}
            y={-110}
            width={740}
            height={220}
            rx={32}
            fill="rgba(11, 8, 22, 0.86)"
            stroke="#FF8A3D"
            strokeWidth={4}
          />
          <text
            x={0}
            y={-14}
            textAnchor="middle"
            fontFamily={FONT.title}
            fontWeight={800}
            fontSize={58}
            fill="#F6EFE3"
          >
            INSTAGRAM REEL
          </text>
          <text
            x={0}
            y={54}
            textAnchor="middle"
            fontFamily={FONT.ui}
            fontSize={36}
            fill="#FFE27A"
            opacity={subIn}
          >
            1080 x 1920 · 30 FPS
          </text>
        </g>
      </svg>
    </AbsoluteFill>
  );
};
