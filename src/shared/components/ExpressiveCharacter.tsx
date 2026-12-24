import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { Caption } from "@remotion/captions";

export type CharacterExpression =
  | "normal"
  | "shocked"
  | "smug"
  | "angry"
  | "happy"
  | "spiral"
  | "deadpan"
  | "side-eye";

export type CharacterPose =
  | "idle"
  | "point-up"
  | "shrug"
  | "panic"
  | "facepalm"
  | "cheer"
  | "thinking";

export type CharacterHat =
  | "none"
  | "cap"
  | "crown"
  | "chef"
  | "glasses";

export interface ExpressiveCharacterProps {
  /** Facial expression preset */
  expression?: CharacterExpression;
  /** Arm/body pose preset */
  pose?: CharacterPose;
  /** Optional hat or accessory */
  hat?: CharacterHat;
  /** Torso shirt color */
  shirtColor?: string;
  /** Secondary stripe or accent color */
  accentColor?: string;
  /** Scale multiplier (1.0 = ~380px tall) */
  scale?: number;
  /** Flip horizontally */
  flipX?: boolean;
  /** Optional Caption[] array to automatically lip-sync the mouth when speaking! */
  captions?: Caption[];
  /** Or explicit boolean/number (0..1) for mouth openness */
  speakingOpen?: number;
  /** Gaze direction [-1..1, -1..1] */
  lookAt?: [number, number];
}

const INK = "#1e1b24";
const HEAD_FILL = "#f8f4ec";
const HEAD_SHADOW = "#e2dbd0";

export const ExpressiveCharacter: React.FC<ExpressiveCharacterProps> = ({
  expression = "normal",
  pose = "idle",
  hat = "none",
  shirtColor = "#f97316",
  accentColor = "#fbbf24",
  scale = 1,
  flipX = false,
  captions,
  speakingOpen,
  lookAt = [0, 0],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const timeMs = timeSec * 1000;

  // Deterministic natural blink every ~2.6 seconds (4 frames duration)
  const blinkCycle = frame % 78;
  const isBlinking = blinkCycle >= 72 && blinkCycle <= 75;

  // Lip-sync calculation from captions or explicit speakingOpen prop
  let mouthOpen = speakingOpen ?? 0;
  if (speakingOpen === undefined && captions && captions.length > 0) {
    const activeToken = captions.find(
      (c) => timeMs >= c.startMs && timeMs <= c.endMs
    );
    if (activeToken) {
      // Syllabic jaw bounce at ~8 Hz while speaking a word
      mouthOpen = 0.35 + 0.65 * Math.abs(Math.sin(timeSec * Math.PI * 8.5));
    }
  }

  // Subtle idle breathing / bobbing
  const breathY =
    pose === "panic"
      ? Math.sin(frame * 0.8) * 6
      : Math.sin(frame * 0.12) * 3;
  const bodyTilt =
    pose === "panic"
      ? Math.sin(frame * 0.6) * 5
      : pose === "shrug"
        ? -3
        : 0;

  // Arm endpoints in SVG space (torso shoulders at (-44, 155) and (44, 155))
  const getArmPath = (side: -1 | 1): string => {
    const sx = side * 44;
    const sy = 155;
    if (pose === "panic") {
      const wave = Math.sin(frame * 0.7 + side) * 18;
      return `M ${sx} ${sy} Q ${side * 85} ${105 + wave} ${side * 72} ${55 + wave}`;
    }
    if (pose === "cheer") {
      return `M ${sx} ${sy} Q ${side * 80} 110 ${side * 68} 62`;
    }
    if (pose === "shrug") {
      return `M ${sx} ${sy} L ${side * 74} 185 L ${side * 95} 145`;
    }
    if (pose === "point-up" && side === 1) {
      return `M ${sx} ${sy} Q 82 125 76 68`;
    }
    if (pose === "thinking" && side === 1) {
      return `M ${sx} ${sy} Q 75 170 22 128`;
    }
    if (pose === "facepalm" && side === 1) {
      return `M ${sx} ${sy} Q 80 130 12 92`;
    }
    // Default relaxed arm
    const sway = Math.sin(frame * 0.1 + side) * 3;
    return `M ${sx} ${sy} Q ${side * (66 + sway)} 195 ${side * (56 + sway)} 238`;
  };

  const lookX =
    expression === "side-eye" ? 9 : (lookAt[0] ?? 0) * 8;
  const lookY = (lookAt[1] ?? 0) * 6;

  return (
    <div
      style={{
        width: 280 * scale,
        height: 380 * scale,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        transform: `scaleX(${flipX ? -1 : 1})`,
      }}
    >
      <svg
        width={280 * scale}
        height={380 * scale}
        viewBox="-140 0 280 380"
        style={{ overflow: "visible" }}
      >
        {/* Ground contact shadow */}
        <ellipse
          cx={0}
          cy={348}
          rx={64}
          ry={12}
          fill="rgba(0, 0, 0, 0.26)"
        />

        <g transform={`translate(0, ${breathY}) rotate(${bodyTilt}, 0, 220)`}>
          {/* Legs */}
          <path
            d="M -22 250 L -26 338"
            stroke={INK}
            strokeWidth={12}
            strokeLinecap="round"
          />
          <path
            d="M 22 250 L 26 338"
            stroke={INK}
            strokeWidth={12}
            strokeLinecap="round"
          />
          {/* Shoes */}
          <ellipse cx={-34} cy={342} rx={18} ry={9} fill={INK} />
          <ellipse cx={34} cy={342} rx={18} ry={9} fill={INK} />

          {/* Back Arm (Left) */}
          <path
            d={getArmPath(-1)}
            fill="none"
            stroke={INK}
            strokeWidth={12}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Bean Torso */}
          <rect
            x={-48}
            y={142}
            width={96}
            height={116}
            rx={42}
            fill={shirtColor}
            stroke={INK}
            strokeWidth={7}
          />
          {/* Accent chest stripe */}
          <rect
            x={-42}
            y={184}
            width={84}
            height={18}
            rx={6}
            fill={accentColor}
          />
          {/* Re-stroke torso outline cleanly on top */}
          <rect
            x={-48}
            y={142}
            width={96}
            height={116}
            rx={42}
            fill="none"
            stroke={INK}
            strokeWidth={7}
          />

          {/* Head Group */}
          <g transform="translate(0, 86)">
            {/* Head base + crescent shadow */}
            <circle
              cx={0}
              cy={0}
              r={64}
              fill={HEAD_FILL}
              stroke={INK}
              strokeWidth={7}
            />
            <path
              d="M 30 -56 A 64 64 0 0 1 30 56 A 54 60 0 0 0 30 -56 Z"
              fill={HEAD_SHADOW}
            />
            <circle
              cx={0}
              cy={0}
              r={64}
              fill="none"
              stroke={INK}
              strokeWidth={7}
            />

            {/* Eyes */}
            {[-1, 1].map((side) => {
              const ex = side * 24;
              const ey = -6;

              if (expression === "happy") {
                return (
                  <path
                    key={side}
                    d={`M ${ex - 12} ${ey + 4} Q ${ex} ${ey - 12} ${ex + 12} ${ey + 4}`}
                    fill="none"
                    stroke={INK}
                    strokeWidth={6}
                    strokeLinecap="round"
                  />
                );
              }

              if (expression === "spiral") {
                const rot = frame * 10 * side;
                return (
                  <g
                    key={side}
                    transform={`translate(${ex}, ${ey}) rotate(${rot})`}
                  >
                    <circle
                      cx={0}
                      cy={0}
                      r={14}
                      fill="#ffffff"
                      stroke={INK}
                      strokeWidth={4}
                    />
                    <path
                      d="M 0 0 m -8 0 a 8 8 0 1 0 16 0 a 5 5 0 1 0 -10 0"
                      fill="none"
                      stroke={INK}
                      strokeWidth={3.5}
                    />
                  </g>
                );
              }

              const eyeRx = expression === "shocked" ? 16 : 13;
              const eyeRy = isBlinking
                ? 1.5
                : expression === "shocked"
                  ? 18
                  : expression === "deadpan" || expression === "smug"
                    ? 9
                    : 13;
              const pupilR = expression === "shocked" ? 4.5 : 6.5;

              return (
                <g key={side}>
                  <ellipse
                    cx={ex}
                    cy={ey}
                    rx={eyeRx}
                    ry={eyeRy}
                    fill="#ffffff"
                    stroke={INK}
                    strokeWidth={5}
                  />
                  {!isBlinking && (
                    <>
                      <circle
                        cx={ex + lookX}
                        cy={ey + lookY}
                        r={pupilR}
                        fill={INK}
                      />
                      <circle
                        cx={ex + lookX - 2}
                        cy={ey + lookY - 2}
                        r={2}
                        fill="#ffffff"
                      />
                    </>
                  )}
                  {(expression === "deadpan" || expression === "smug") &&
                    !isBlinking && (
                      <line
                        x1={ex - 14}
                        y1={ey - 6}
                        x2={ex + 14}
                        y2={ey - 6}
                        stroke={INK}
                        strokeWidth={5}
                        strokeLinecap="round"
                      />
                    )}
                </g>
              );
            })}

            {/* Eyebrows */}
            {[-1, 1].map((side) => {
              const bx = side * 24;
              const by =
                expression === "shocked"
                  ? -32
                  : expression === "angry"
                    ? -22
                    : -26;
              const tilt =
                expression === "angry"
                  ? side * -18
                  : expression === "smug" && side === 1
                    ? -14
                    : 0;
              return (
                <line
                  key={side}
                  x1={bx - 12}
                  y1={by}
                  x2={bx + 12}
                  y2={by}
                  stroke={INK}
                  strokeWidth={5.5}
                  strokeLinecap="round"
                  transform={`rotate(${tilt}, ${bx}, ${by})`}
                />
              );
            })}

            {/* Mouth (Lip-Synced or Expression-Driven) */}
            {mouthOpen > 0.08 ? (
              <ellipse
                cx={0}
                cy={26}
                rx={12 + mouthOpen * 8}
                ry={4 + mouthOpen * 14}
                fill="#5a1e28"
                stroke={INK}
                strokeWidth={5}
              />
            ) : expression === "shocked" ? (
              <ellipse
                cx={0}
                cy={26}
                rx={11}
                ry={14}
                fill="#5a1e28"
                stroke={INK}
                strokeWidth={5}
              />
            ) : expression === "angry" ? (
              <path
                d="M -16 32 Q 0 18 16 32"
                fill="none"
                stroke={INK}
                strokeWidth={5.5}
                strokeLinecap="round"
              />
            ) : expression === "deadpan" ? (
              <line
                x1={-15}
                y1={26}
                x2={15}
                y2={26}
                stroke={INK}
                strokeWidth={5.5}
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M -16 22 Q 0 36 16 22"
                fill="none"
                stroke={INK}
                strokeWidth={5.5}
                strokeLinecap="round"
              />
            )}

            {/* Optional Hats / Accessories */}
            {hat === "cap" && (
              <g transform="translate(0, -50)">
                <path
                  d="M -52 6 Q -48 -30 0 -30 Q 48 -30 52 6 Z"
                  fill={shirtColor}
                  stroke={INK}
                  strokeWidth={6}
                />
                <path
                  d="M 10 6 L 78 6 Q 72 -6 36 0 Z"
                  fill={accentColor}
                  stroke={INK}
                  strokeWidth={6}
                />
              </g>
            )}
            {hat === "crown" && (
              <path
                d="M -38 -52 L -28 -86 L -8 -64 L 0 -92 L 8 -64 L 28 -86 L 38 -52 Z"
                fill="#fbbf24"
                stroke={INK}
                strokeWidth={6}
                strokeLinejoin="round"
              />
            )}
            {hat === "chef" && (
              <g transform="translate(0, -56)">
                <path
                  d="M -38 8 L -38 -18 C -55 -28 -40 -58 -15 -50 C 0 -68 25 -62 32 -46 C 55 -48 52 -18 38 -18 L 38 8 Z"
                  fill="#ffffff"
                  stroke={INK}
                  strokeWidth={6}
                  strokeLinejoin="round"
                />
              </g>
            )}
            {hat === "glasses" && (
              <g>
                <rect
                  x={-44}
                  y={-20}
                  width={36}
                  height={24}
                  rx={6}
                  fill="rgba(15, 23, 42, 0.85)"
                  stroke={INK}
                  strokeWidth={5}
                />
                <rect
                  x={8}
                  y={-20}
                  width={36}
                  height={24}
                  rx={6}
                  fill="rgba(15, 23, 42, 0.85)"
                  stroke={INK}
                  strokeWidth={5}
                />
                <line
                  x1={-8}
                  y1={-10}
                  x2={8}
                  y2={-10}
                  stroke={INK}
                  strokeWidth={5}
                />
              </g>
            )}
          </g>

          {/* Front Arm (Right) */}
          <path
            d={getArmPath(1)}
            fill="none"
            stroke={INK}
            strokeWidth={12}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
};
