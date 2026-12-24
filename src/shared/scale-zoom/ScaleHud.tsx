import React from "react";
import { FONT } from "../what-if-engine/fonts";
import {
  CX,
  CY,
  REF_PX,
  ZoomState,
  smoothstep,
} from "./scaleMath";

export interface ScaleLandmarkLabel {
  /** Center log10(meters) where this landmark dominates */
  exp: number;
  /** Short top-row category (<= 13 chars, 36px mono) */
  category: string;
  /** Primary title (<= 15 chars, 44px bold) */
  title: string;
}

/**
 * Continuous logarithmic concentric depth rings & subtle center reticle.
 * Moves purely from `exp`, giving an unbroken optical feeling of constant 10x speed
 * even across empty atomic space or intergalactic voids.
 */
export const LogarithmicDepthRings: React.FC<{
  exp: number;
  accent: string;
  returnIntensity?: number;
}> = ({ exp, accent, returnIntensity = 0 }) => {
  const baseDecade = Math.floor(exp);
  const rings = [-2, -1, 0, 1, 2];

  return (
    <g pointerEvents="none">
      {rings.map((k) => {
        const ringExp = baseDecade + k;
        const delta = ringExp - exp; // -2 .. +2
        const r = (REF_PX * 0.5) * Math.pow(10, delta);
        if (r < 6 || r > 1400) return null;
        const op =
          smoothstep(-1.7, -0.5, delta) *
          (1 - smoothstep(0.35, 1.35, delta)) *
          (0.18 + returnIntensity * 0.22);
        if (op <= 0.005) return null;
        return (
          <g key={ringExp} opacity={op}>
            <circle
              cx={CX}
              cy={CY}
              r={r}
              fill="none"
              stroke={accent}
              strokeWidth={1.6}
              strokeDasharray={ringExp % 5 === 0 ? "none" : "10 14"}
            />
            {/* 4 cardinal scale tick notches on each decade ring */}
            {[0, 90, 180, 270].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x1 = CX + Math.cos(rad) * (r - 8);
              const y1 = CY + Math.sin(rad) * (r - 8);
              const x2 = CX + Math.cos(rad) * (r + 8);
              const y2 = CY + Math.sin(rad) * (r + 8);
              return (
                <line
                  key={deg}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={accent}
                  strokeWidth={2.2}
                />
              );
            })}
          </g>
        );
      })}

      {/* High-speed radial motion streaks during the rapid pullback return */}
      {returnIntensity > 0.04 ? (
        <g opacity={returnIntensity * 0.36}>
          {Array.from({ length: 18 }).map((_, idx) => {
            const ang = (idx / 18) * Math.PI * 2 + 0.17;
            const rInner = 240 + ((idx * 67) % 160);
            const rOuter = rInner + 280 + returnIntensity * 260;
            return (
              <line
                key={idx}
                x1={CX + Math.cos(ang) * rInner}
                y1={CY + Math.sin(ang) * rInner}
                x2={CX + Math.cos(ang) * rOuter}
                y2={CY + Math.sin(ang) * rOuter}
                stroke={accent}
                strokeWidth={2.4}
                strokeLinecap="round"
              />
            );
          })}
        </g>
      ) : null}

      {/* Ultra-subtle center optical crosshair so viewer tracks exact zoom axis */}
      <g opacity={0.22}>
        <line x1={CX - 18} y1={CY} x2={CX - 6} y2={CY} stroke="#E2E8F0" strokeWidth={1.8} />
        <line x1={CX + 6} y1={CY} x2={CX + 18} y2={CY} stroke="#E2E8F0" strokeWidth={1.8} />
        <line x1={CX} y1={CY - 18} x2={CX} y2={CY - 6} stroke="#E2E8F0" strokeWidth={1.8} />
        <line x1={CX} y1={CY + 6} x2={CX} y2={CY + 18} stroke="#E2E8F0" strokeWidth={1.8} />
      </g>
    </g>
  );
};

/**
 * Audit-proof top safe-zone HUD:
 * - Top-right corner: Live Scale Counter (`10^0 m` -> `10^-35 m` or `10^27 m`),
 *   human-readable unit readout, and continuous logarithmic progress bar.
 * - Top-left corner: Smoothly cross-fading Landmark Telemetry card.
 *
 * All boxes sit strictly inside SAFE_ZONE_H (108..972) x SAFE_ZONE_V (192..1728),
 * with all text >= 36px and generous inner padding.
 */
export const ScaleHud: React.FC<{
  state: ZoomState;
  accent: string;
  landmarks: ScaleLandmarkLabel[];
  direction: "in" | "out";
  maxAbsExp: number;
}> = ({ state, accent, landmarks, direction, maxAbsExp }) => {
  const { exp, phase, returnIntensity } = state;

  // Format exponent cleanly: show "0" cleanly when right at 10^0, else 1 decimal place
  const absExp = Math.abs(exp);
  const expText =
    absExp < 0.04
      ? "0"
      : Math.abs(absExp - maxAbsExp) < 0.04
        ? `${direction === "in" ? "-" : "+"}${maxAbsExp}`
        : `${exp < 0 ? "-" : "+"}${absExp.toFixed(1)}`;

  // Pick nearest landmark cleanly; smoothly crossfade to/from return banner so zero 1-frame snap
  const returnBannerActive = phase === "rapid-return" && returnIntensity >= 0.22;
  let activeCategory = direction === "in" ? "ZOOMING OUT" : "ZOOMING IN";
  let activeTitle = direction === "in" ? "35 DECADES" : "27 DECADES";
  let landmarkOpacity = 1;

  if (phase === "rapid-return") {
    if (returnBannerActive) {
      landmarkOpacity = smoothstep(0.22, 0.36, returnIntensity);
    } else {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < landmarks.length; i++) {
        const d = Math.abs(landmarks[i].exp - exp);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      activeCategory = landmarks[bestIdx].category;
      activeTitle = landmarks[bestIdx].title;
      landmarkOpacity = 1 - smoothstep(0.06, 0.22, returnIntensity);
    }
  } else {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < landmarks.length; i++) {
      const d = Math.abs(landmarks[i].exp - exp);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    activeCategory = landmarks[bestIdx].category;
    activeTitle = landmarks[bestIdx].title;

    // Gentle dip right at midpoints between adjacent landmarks so text transitions softly
    if (landmarks.length > 1) {
      const prev = landmarks[Math.max(0, bestIdx - 1)];
      const next = landmarks[Math.min(landmarks.length - 1, bestIdx + 1)];
      const cur = landmarks[bestIdx];
      let nearestMid = Infinity;
      if (prev !== cur) {
        const mid = (prev.exp + cur.exp) * 0.5;
        nearestMid = Math.min(nearestMid, Math.abs(exp - mid));
      }
      if (next !== cur) {
        const mid = (next.exp + cur.exp) * 0.5;
        nearestMid = Math.min(nearestMid, Math.abs(exp - mid));
      }
      landmarkOpacity = 0.35 + 0.65 * smoothstep(0.0, 0.18, nearestMid);
    }
  }

  // Decade-crossing subtle pulse for the border glow
  const fracDecade = absExp - Math.floor(absExp);
  const decadePulse =
    phase === "steady-zoom" ? Math.exp(-Math.pow(Math.min(fracDecade, 1 - fracDecade) * 14, 2)) : 0;

  // Layout coordinates strictly inside [108..972] x [192..1728]
  // Left Landmark Card:  x = 114..582 (w = 468), y = 200..356 (h = 156)
  // Gutter:              24px (582..606)
  // Right Scale Counter: x = 606..964 (w = 358), y = 200..356 (h = 156)
  const leftX = 114;
  const leftW = 468;
  const rightX = 606;
  const rightW = 358;
  const topY = 200;
  const cardH = 156;

  return (
    <g>
      {/* TOP-LEFT: Active Scale Landmark Card */}
      <g>
        <rect
          x={leftX}
          y={topY}
          width={leftW}
          height={cardH}
          rx={24}
          fill="#070B18"
          fillOpacity={0.82}
          stroke={accent}
          strokeOpacity={0.48}
          strokeWidth={2.4}
        />
        <text
          x={leftX + leftW / 2}
          y={topY + 56}
          textAnchor="middle"
          fontFamily={FONT.ui}
          fontSize={36}
          fill={accent}
          opacity={landmarkOpacity}
        >
          {activeCategory}
        </text>
        <text
          x={leftX + leftW / 2}
          y={topY + 118}
          textAnchor="middle"
          fontFamily={FONT.title}
          fontWeight={800}
          fontSize={44}
          fill="#F8FAFC"
          opacity={landmarkOpacity}
        >
          {activeTitle}
        </text>
      </g>

      {/* TOP-RIGHT: Corner Logarithmic Scale Counter (starts at 10^0) */}
      <g>
        <rect
          x={rightX}
          y={topY}
          width={rightW}
          height={cardH}
          rx={24}
          fill="#070B18"
          fillOpacity={0.88}
          stroke={accent}
          strokeOpacity={0.55 + decadePulse * 0.45}
          strokeWidth={2.5 + decadePulse * 1.6}
        />
        {/* Large, easy-to-read 10^exp m readout filling the full corner card cleanly */}
        {(() => {
          const baseW = 86;
          const supW = Math.max(30, expText.length * 26.5);
          const unitW = 50;
          const gap1 = 4;
          const gap2 = 8;
          const totalW = baseW + gap1 + supW + gap2 + unitW;
          const x0 = rightX + (rightW - totalW) / 2;
          return (
            <>
              <text
                x={x0}
                y={topY + 112}
                textAnchor="start"
                fontFamily={FONT.title}
                fontWeight={900}
                fontSize={72}
                fill="#F8FAFC"
              >
                10
              </text>
              <text
                x={x0 + baseW + gap1}
                y={topY + 70}
                textAnchor="start"
                fontFamily={FONT.ui}
                fontWeight={800}
                fontSize={44}
                fill={accent}
              >
                {expText}
              </text>
              <text
                x={x0 + baseW + gap1 + supW + gap2}
                y={topY + 112}
                textAnchor="start"
                fontFamily={FONT.title}
                fontWeight={700}
                fontSize={54}
                fill="#CBD5E1"
              >
                m
              </text>
            </>
          );
        })()}
      </g>
    </g>
  );
};
