import React from 'react';
import { clamp, backOut, easeOut } from './anim';
import { C } from './rig';
import { FONT } from './fonts';

// What goes on top of a shot. The genre keeps text off the picture: one title card, small UI readouts in a mono
// face (a timer, a label, a chip), a few marks. No comic speech bubbles, no "HA HA", no captions of the voice.
// One look for every readout: a dark translucent pill, cream text, orange for the live value.

export const UI = {
  pill: '#0B0816',
  text: '#F6EFE3',
  live: '#FF8A3D',
  good: '#5BE08A',
  bad: '#FF5A4A',
};

/**
 * Measure and auto-fit a single line of SVG text so it never exceeds `maxW` viewBox units.
 * JetBrains Mono (FONT.ui) has ~0.62em advance width; Fredoka 800 (FONT.title) has ~0.64em on uppercase.
 */
export const fitText = (
  text: string,
  maxW: number,
  baseFontSize: number,
  baseLetterSpacing = 0,
  isMono = true,
) => {
  const n = Math.max(1, text.length);
  const charFactor = isMono ? 0.62 : 0.64;
  const rawW = n * (baseFontSize * charFactor + baseLetterSpacing);
  if (rawW <= maxW) {
    return { fontSize: baseFontSize, letterSpacing: baseLetterSpacing, width: rawW };
  }
  const scale = maxW / rawW;
  const fontSize = Math.max(14, Math.floor(baseFontSize * scale));
  const letterSpacing = Math.max(0.4, Number((baseLetterSpacing * scale).toFixed(2)));
  const width = n * (fontSize * charFactor + letterSpacing);
  return { fontSize, letterSpacing, width };
};

/** A four-point sparkle that blooms and fades over 18 frames from t = 0 (a glint, a win). */
export const Sparkle: React.FC<{ x: number; y: number; t: number; s?: number }> = ({ x, y, t, s = 1 }) => {
  if (t <= 0 || t > 18) return null;
  const k = Math.sin((t / 18) * Math.PI);
  return <path transform={`translate(${x} ${y}) scale(${k * s}) rotate(${t * 6})`} d="M 0 -40 Q 6 -6 40 0 Q 6 6 0 40 Q -6 6 -40 0 Q -6 -6 0 -40 Z" fill="#FFE27A" />;
};

/** A short answer or value as a small label (a sum's answer, a price, "0 CALLS"), with an optional mark drawn inside on the right after markT. */
export const Tag: React.FC<{ x: number; y: number; t: number; text: string; mark?: 'x' | 'check'; markT?: number; w?: number }> = ({ x, y, t, text, mark, markT = 8, w = 148 }) => {
  if (t < 0) return null;
  const s = backOut(clamp(t / 6));
  const m = clamp((t - markT) / 4);
  const maxTextW = mark ? 330 : 395;
  const { fontSize, letterSpacing, width: textW } = fitText(text, maxTextW, 28, 1.5, true);
  const boxW = Math.min(476, Math.max(w, Math.ceil(textW + (mark ? 124 : 72))));
  const textX = mark ? -22 : 0;
  const markCx = boxW / 2 - 42;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-boxW / 2} y={-36} width={boxW} height={72} rx={36} fill={UI.pill} opacity={0.9} />
      <rect x={-boxW / 2} y={-36} width={boxW} height={72} rx={36} fill="none" stroke={mark === 'check' ? UI.good : mark === 'x' ? UI.bad : UI.text} strokeWidth={3} opacity={0.9} />
      <text x={textX} y={10} textAnchor="middle" fontFamily={FONT.ui} fontSize={fontSize} fill={UI.text} letterSpacing={letterSpacing}>
        {text}
      </text>
      {mark && m > 0 ? (
        <g transform={`translate(${markCx} 0)`}>
          <circle r={20} fill={mark === 'x' ? '#FF5A4A24' : '#5BE08A24'} stroke={mark === 'x' ? UI.bad : UI.good} strokeWidth={2.5} opacity={m} />
          {mark === 'x' ? (
            <path d="M -8 -8 L 8 8 M 8 -8 L -8 8" stroke={UI.bad} strokeWidth={4.5} strokeLinecap="round" strokeDasharray={40} strokeDashoffset={40 * (1 - m)} />
          ) : (
            <path d="M -9 1 L -2 8 L 10 -7" stroke={UI.good} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={40} strokeDashoffset={40 * (1 - m)} />
          )}
        </g>
      ) : null}
    </g>
  );
};

/** A chip in the corner naming the power while it runs (REWIND, COPY, PAUSED...), with an icon that blinks. */
export const HudChip: React.FC<{ x?: number; y?: number; f: number; label: string; icon?: 'rewind' | 'pause' | 'copy' | 'paste' | 'dot' | 'skip' }> = ({ x = 96, y = 112, f, label, icon = 'dot' }) => {
  const blink = Math.floor(f / 5) % 2 ? 1 : 0.5;
  const w = 168 + label.length * 27;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-30} y={-46} width={w} height={92} rx={46} fill={UI.pill} opacity={0.55} />
      <g transform="translate(26 0)" opacity={blink}>
        {icon === 'rewind' ? <path d="M 0 -24 L -26 0 L 0 24 Z M 30 -24 L 4 0 L 30 24 Z" fill="#FFB15A" /> : null}
        {icon === 'pause' ? <path d="M -12 -22 L -2 -22 L -2 22 L -12 22 Z M 8 -22 L 18 -22 L 18 22 L 8 22 Z" fill="#FFB15A" /> : null}
        {icon === 'copy' || icon === 'paste' ? (
          <g fill="none" stroke="#FFB15A" strokeWidth={5} strokeLinejoin="round">
            <rect x={-14} y={-22} width={26} height={32} rx={4} />
            <rect x={-2} y={-10} width={26} height={32} rx={4} fill={icon === 'paste' ? '#FFB15A' : 'none'} />
          </g>
        ) : null}
        {icon === 'dot' ? <circle r={12} fill="#FF4A4A" /> : null}
        {icon === 'skip' ? <path d="M -24 -22 L -2 0 L -24 22 Z M -2 -22 L 20 0 L -2 22 Z M 22 -22 L 30 -22 L 30 22 L 22 22 Z" fill="#FFB15A" /> : null}
      </g>
      <text x={80} y={16} fontFamily={FONT.ui} fontSize={44} fill={UI.text} letterSpacing={6}>
        {label}
      </text>
    </g>
  );
};

/** A round dial with a readout: a stopwatch counting, a countdown, a battery. `p` is how full the ring is (0..1). */
export const Dial: React.FC<{ x?: number; y?: number; p: number; readout: string; r?: number; size?: number }> = ({ x = 1720, y = 140, p, readout, r = 84, size = 40 }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill={UI.pill} opacity={0.55} />
    <circle r={r} fill="none" stroke={UI.text} strokeWidth={5} opacity={0.85} />
    <circle r={r} fill="none" stroke={UI.live} strokeWidth={9} strokeDasharray={2 * Math.PI * r} strokeDashoffset={2 * Math.PI * r * (1 - clamp(p))} transform="rotate(-90)" />
    <rect x={-14} y={-r - 28} width={28} height={18} rx={4} fill={UI.text} opacity={0.85} />
    <text y={size * 0.35} textAnchor="middle" fontFamily={FONT.ui} fontSize={size} fill={UI.live}>
      {readout}
    </text>
  </g>
);

/**
 * A horizontal gauge with a label: how much is left, how fast, how strong. `p` 0..1; it turns red past `danger`.
 * Automatically fits `label` inside the gauge width `w` so the label never spills past the right border of the box.
 */
export const Gauge: React.FC<{ x: number; y: number; w?: number; p: number; label: string; danger?: number }> = ({ x, y, w = 360, p, label, danger = 0.8 }) => {
  const { fontSize, letterSpacing, width: lblW } = fitText(label, w - 8, 25, 2.5, true);
  const barW = Math.max(w, Math.ceil(lblW + 8));
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-24} y={-58} width={barW + 48} height={110} rx={22} fill={UI.pill} opacity={0.78} stroke="#2A3950" strokeWidth={2.5} />
      <text x={barW / 2} y={-18} textAnchor="middle" fontFamily={FONT.ui} fontSize={fontSize} fill={UI.text} letterSpacing={letterSpacing} opacity={0.92}>
        {label}
      </text>
      <rect x={0} y={0} width={barW} height={26} rx={13} fill="#ffffff" opacity={0.14} />
      <rect x={0} y={0} width={barW * clamp(p)} height={26} rx={13} fill={p > danger ? UI.bad : UI.live} />
    </g>
  );
};

/** A label that pops up and drifts off ("x10", "+1", "56"), from t = 0 over 24 frames. */
export const FloatLabel: React.FC<{ x: number; y: number; t: number; text: string; color?: string; size?: number }> = ({ x, y, t, text, color = '#FFE27A', size = 72 }) => {
  if (t < 0 || t > 24) return null;
  const s = backOut(clamp(t / 6));
  return (
    <text x={x} y={y - easeOut(t / 24) * 60} textAnchor="middle" fontFamily={FONT.title} fontWeight={800} fontSize={size * s} fill={color} opacity={clamp((24 - t) / 8)} stroke="#1A1230" strokeWidth={6} paintOrder="stroke">
      {text}
    </text>
  );
};

/** Concentric rings opening out from a point (focus, a realisation, a power switching on), from t = 0 over 18 frames. */
export const FocusRings: React.FC<{ x: number; y: number; t: number; r0?: number; color?: string }> = ({ x, y, t, r0 = 60, color = '#FFE7B3' }) =>
  t > 0 && t < 18 ? (
    <g>
      {[0, 1, 2].map((i) => {
        const r = r0 + (t - i * 4) * 26;
        return r > r0 ? <circle key={i} cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth={6} opacity={clamp(1 - (t - i * 4) / 14)} /> : null;
      })}
    </g>
  ) : null;

/** Stars circling a dazed head, from t = 0. */
export const DizzyStars: React.FC<{ x: number; y: number; t: number; rx?: number; ry?: number }> = ({ x, y, t, rx = 110, ry = 50 }) =>
  t < 0 ? null : (
    <g>
      {[0, 1, 2].map((i) => {
        const a = t / 4 + (i * Math.PI * 2) / 3;
        return (
          <path
            key={i}
            transform={`translate(${x + Math.cos(a) * rx} ${y + Math.sin(a) * ry}) scale(0.5)`}
            d="M 0 -40 L 10 -12 L 40 -12 L 16 6 L 25 36 L 0 18 L -25 36 L -16 6 L -40 -12 L -10 -12 Z"
            fill="#FFE27A"
            stroke={C.ink}
            strokeWidth={5}
          />
        );
      })}
    </g>
  );

/**
 * A selection box: dashed "marching ants" that draw round a target from t = 0, with corner handles, then hold.
 * For powers that pick a thing out of the world (copy, scan, target, freeze one object).
 */
export const Marquee: React.FC<{ x: number; y: number; w: number; h: number; t: number; color?: string; label?: string }> = ({ x, y, w, h, t, color = '#7FD4FF', label }) => {
  if (t < 0) return null;
  const draw = easeOut(clamp(t / 7));
  const per = 2 * (w + h);
  const ants = (t * 2) % 24;
  const lblW = label ? Math.ceil(label.length * 20 + 36) : 0;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={color} opacity={0.08 * draw} />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#0B0816" strokeWidth={9} opacity={0.5 * draw} strokeDasharray={`${per * draw} ${per}`} />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={color} strokeWidth={5} strokeDasharray={draw < 1 ? `${per * draw} ${per}` : '14 10'} strokeDashoffset={draw < 1 ? 0 : -ants} />
      {draw >= 1
        ? [
            [x, y],
            [x + w, y],
            [x, y + h],
            [x + w, y + h],
          ].map(([hx, hy], i) => <rect key={i} x={hx - 9} y={hy - 9} width={18} height={18} rx={3} fill="#F6EFE3" stroke={color} strokeWidth={4} />)
        : null}
      {label && draw >= 1 ? (
        <g transform={`translate(${x} ${y - 22})`}>
          <rect x={0} y={-34} width={lblW} height={44} rx={10} fill={color} />
          <text x={lblW / 2} y={-3} textAnchor="middle" fontFamily={FONT.ui} fontSize={28} fill="#0B0816">
            {label}
          </text>
        </g>
      ) : null}
    </g>
  );
};

/**
 * Something appearing out of nowhere (a pasted copy, a summoned object): before t = 0 nothing, then it pops in about
 * (x, y) with an overshoot, glowing in the power's colour, and a ring opens out from it. Wrap the thing in it.
 */
export const PasteIn: React.FC<{ x: number; y: number; t: number; children: React.ReactNode; color?: string; ring?: number }> = ({ x, y, t, children, color = '#7FD4FF', ring = 90 }) => {
  if (t < 0) return null;
  const s = backOut(clamp(t / 7));
  const glow = 1 - clamp(t / 14);
  return (
    <g>
      {t < 16 ? <circle cx={x} cy={y} r={ring * (0.6 + easeOut(t / 16) * 1.6)} fill="none" stroke={color} strokeWidth={6} opacity={1 - t / 16} /> : null}
      <g transform={`translate(${x} ${y}) scale(${0.55 + 0.45 * s}) translate(${-x} ${-y})`} style={glow > 0 ? { filter: `drop-shadow(0 0 ${4 + 16 * glow}px ${color}) brightness(${1 + 0.5 * glow})` } : undefined}>
        {children}
      </g>
    </g>
  );
};

/**
 * A small notice that pops in and out (COPIED, SAVED, +1), centred at x, y, from t = 0 for `hold` frames.
 * Automatically scales font size and pill width so text never collides with the left dot or spills past the border.
 */
export const Toast: React.FC<{ x: number; y: number; t: number; text: string; hold?: number; color?: string }> = ({ x, y, t, text, hold = 26, color = UI.live }) => {
  if (t < 0 || t > hold + 7) return null;
  // the exit eases out of rest (smoothstep) so its first frame doesn't jump
  const out = clamp((t - hold) / 7);
  const s = t < hold ? backOut(clamp(t / 6)) : 1 - out * out * (3 - 2 * out);
  const { fontSize, letterSpacing, width: textW } = fitText(text, 388, 25, 2.2, true);
  const w = Math.min(476, Math.max(210, Math.ceil(textW + 84)));
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-w / 2} y={-30} width={w} height={60} rx={30} fill={UI.pill} opacity={0.9} stroke={color} strokeWidth={2.5} />
      <circle cx={-w / 2 + 28} cy={0} r={8} fill={color} />
      <text x={14} y={9} textAnchor="middle" fontFamily={FONT.ui} fontSize={fontSize} fill={UI.text} letterSpacing={letterSpacing}>
        {text}
      </text>
    </g>
  );
};

/**
 * A 2-line un-zoomed 9:16 HUD Banner Card (for direct deposit counters, scoreboards, and final comment prompts).
 * Automatically measures both lines and fits their font sizes & box width (max 476 SVG units = 9:16 safe zone)
 * so text never spills outside the border.
 */
export const HudCard: React.FC<{
  x?: number;
  y?: number;
  t: number;
  eyebrow: string;
  title: string;
  stroke?: string;
  eyebrowColor?: string;
  titleColor?: string;
  minW?: number;
}> = ({
  x = 960,
  y = 132,
  t,
  eyebrow,
  title,
  stroke = '#FF8A3D',
  eyebrowColor = '#FFE27A',
  titleColor = '#FFFFFF',
  minW = 360,
}) => {
  if (t < 0) return null;
  const s = backOut(clamp(t / 8));
  const maxInnerW = 420; // leaves 28px padding on each side inside max 476px safe box
  const topFit = fitText(eyebrow, maxInnerW, 21, 2, true);
  const botFit = fitText(title, maxInnerW, 36, 0, false);
  const boxW = Math.min(476, Math.max(minW, Math.ceil(Math.max(topFit.width, botFit.width) + 56)));
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect
        x={-boxW / 2}
        y={-54}
        width={boxW}
        height={108}
        rx={26}
        fill={UI.pill}
        opacity={0.92}
        stroke={stroke}
        strokeWidth={4}
      />
      <text
        x={0}
        y={-12}
        textAnchor="middle"
        fontFamily={FONT.ui}
        fontSize={topFit.fontSize}
        fill={eyebrowColor}
        letterSpacing={topFit.letterSpacing}
      >
        {eyebrow}
      </text>
      <text
        x={0}
        y={32}
        textAnchor="middle"
        fontFamily={FONT.title}
        fontWeight={800}
        fontSize={botFit.fontSize}
        fill={titleColor}
      >
        {title}
      </text>
    </g>
  );
};

type HudCardProps = Omit<React.ComponentProps<typeof HudCard>, 't'>;

/**
 * Swap one HudCard for another without a one-frame pop or a muddle of both: the old card shrinks away over 5 frames,
 * then the new one springs in. Never replace a card by conditionally rendering a second one (that pops). `aIn` is when
 * the first card popped in.
 */
export const HudSwap: React.FC<{ t: number; at: number; a: HudCardProps; b: HudCardProps; aIn?: number }> = ({ t, at, a, b, aIn = 0 }) => {
  if (t < at) return <HudCard {...a} t={t - aIn} />;
  const k = clamp((t - at) / 5);
  const kk = k * k * k;
  const y = a.y ?? 132;
  return (
    <>
      {kk < 1 ? (
        <g transform={`translate(960 ${y}) scale(${1 - 0.4 * kk}) translate(-960 ${-y})`} opacity={1 - kk}>
          <HudCard {...a} t={99} />
        </g>
      ) : null}
      <HudCard {...b} t={t - at - 5} />
    </>
  );
};

/**
 * A self-sizing numbered option pill for "Pick One (3, 2, 1)" scenes (e.g. "[1] LEFT DOOR", "[2] LANTERN MOTH").
 * Fits cleanly side-by-side inside the 9:16 safe zone (x = 835 & 1085 for 2 options, or stacked/staggered for 3)
 * and glows/pulses when `selected={true}`.
 */
export const ChoiceBadge: React.FC<{
  x: number;
  y: number;
  t: number;
  num: number | string;
  label: string;
  color?: string;
  selected?: boolean;
  maxW?: number;
}> = ({
  x,
  y,
  t,
  num,
  label,
  color = '#FF8A3D',
  selected = false,
  maxW = 228,
}) => {
  if (t < 0) return null;
  const s = backOut(clamp(t / 7)) * (selected ? 1 + 0.05 * Math.sin(t * 0.35) : 1);
  const innerTextMax = Math.max(88, maxW - 78);
  const { fontSize, letterSpacing, width: textW } = fitText(label, innerTextMax, 22, 1.4, true);
  const boxW = Math.min(maxW, Math.max(144, Math.ceil(textW + 78)));
  const chipX = -boxW / 2 + 27;
  const textX = 16;
  return (
    <g
      transform={`translate(${x} ${y}) scale(${s})`}
      style={selected ? { filter: `drop-shadow(0 0 16px ${color})` } : undefined}
    >
      <rect
        x={-boxW / 2}
        y={-28}
        width={boxW}
        height={56}
        rx={28}
        fill={UI.pill}
        opacity={0.94}
        stroke={color}
        strokeWidth={selected ? 4.5 : 3}
      />
      <circle cx={chipX} cy={0} r={19} fill={color} />
      <text
        x={chipX}
        y={8}
        textAnchor="middle"
        fontFamily={FONT.title}
        fontWeight={800}
        fontSize={23}
        fill="#0B0816"
      >
        {String(num)}
      </text>
      <text
        x={textX}
        y={8}
        textAnchor="middle"
        fontFamily={FONT.ui}
        fontSize={fontSize}
        fill={selected ? '#FFE27A' : UI.text}
        letterSpacing={letterSpacing}
      >
        {label}
      </text>
    </g>
  );
};

/**
 * Animated "3, 2, 1" countdown badge ring for "Pick One" and timed survival hooks.
 * Counts down once per `framesPerStep` (default 30 frames = 1.0s per number at 30 fps) starting at `startFrame`.
 */
export const CountdownRing: React.FC<{
  x?: number;
  y?: number;
  t: number;
  startFrame?: number;
  framesPerStep?: number;
  steps?: number;
  color?: string;
}> = ({
  x = 960,
  y = 245,
  t,
  startFrame = 0,
  framesPerStep = 30,
  steps = 3,
  color = '#FF8A3D',
}) => {
  const local = t - startFrame;
  const totalFrames = steps * framesPerStep;
  if (local < 0 || local > totalFrames + 8) return null;
  const stepIdx = Math.min(steps - 1, Math.floor(Math.max(0, local) / framesPerStep));
  const num = steps - stepIdx;
  const stepLocal = local - stepIdx * framesPerStep;
  const pop = local <= totalFrames ? backOut(clamp(stepLocal / 6)) : 1 - clamp((local - totalFrames) / 8);
  const progress = clamp(1 - local / totalFrames);
  const r = 52;
  const circ = 2 * Math.PI * r;
  return (
    <g transform={`translate(${x} ${y}) scale(${pop})`}>
      <circle r={r + 8} fill={UI.pill} opacity={0.92} />
      <circle r={r} fill="none" stroke="#2A3950" strokeWidth={7} />
      <circle
        r={r}
        fill="none"
        stroke={num === 1 ? UI.bad : color}
        strokeWidth={8}
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={circ * (1 - progress)}
        transform="rotate(-90)"
      />
      <text
        x={0}
        y={21}
        textAnchor="middle"
        fontFamily={FONT.title}
        fontWeight={800}
        fontSize={62}
        fill="#FFFFFF"
      >
        {String(num)}
      </text>
    </g>
  );
};

/** VHS-style tape lines and a moving bright band, for a power that bends time (rewind, fast-forward). Full frame. */
export const TapeLines: React.FC<{ f: number }> = ({ f }) => {
  const band = 1080 - ((f * 53) % 1400) + 160;
  return (
    <g>
      <defs>
        <pattern id="tapeScan" width="4" height="6" patternUnits="userSpaceOnUse" y={(f * 3) % 6}>
          <rect width="4" height="2" fill="#000" opacity="0.22" />
        </pattern>
      </defs>
      <rect width="1920" height="1080" fill="url(#tapeScan)" />
      <rect x={0} y={band} width={1920} height={26} fill="#FFFFFF" opacity={0.1} />
    </g>
  );
};

/**
 * The title card: a small first line and a big second line, as the genre does it ("WHAT IF YOU COULD" /
 * "COPY AND PASTE ANYTHING?"). Each line pops on (line 1 at t = 2, line 2 at t = 5). `accent` is one word in line 2
 * that pulses at accentT. Put it over a wide establishing shot, upper third.
 */
export const TitleCard: React.FC<{ t: number; lines: [string, string]; accent?: string; accentT?: number; y?: number; size?: number }> = ({ t, lines, accent, accentT = 34, y = 175, size = 128 }) => {
  const pop = (d: number) => backOut(clamp((t - d) / 9));
  const pulse = t >= accentT && t < accentT + 12 ? 1 + 0.14 * Math.sin(((t - accentT) / 12) * Math.PI) : 1;
  const words = lines[1].split(' ');
  return (
    <g>
      <g transform={`translate(960 ${y}) scale(${pop(2)})`}>
        <text textAnchor="middle" fontFamily={FONT.title} fontWeight={600} fontSize={size / 2} letterSpacing={4} fill="#F6EFE3" stroke="#1A1230" strokeWidth={8} paintOrder="stroke">
          {lines[0]}
        </text>
      </g>
      <g transform={`translate(960 ${y + size - 3}) scale(${pop(5)})`}>
        <text textAnchor="middle" fontFamily={FONT.title} fontWeight={700} fontSize={size} fill={C.orange} stroke="#1A1230" strokeWidth={12} paintOrder="stroke" style={{ filter: 'drop-shadow(0 0 22px rgba(255,138,61,0.55))' }}>
          {words.map((w, i) => (
            <tspan key={i} style={w.replace(/[^\w]/g, '') === accent ? { fontSize: size * pulse } : undefined} fill={w.replace(/[^\w]/g, '') === accent ? '#FFE27A' : undefined}>
              {(i ? ' ' : '') + w}
            </tspan>
          ))}
        </text>
      </g>
    </g>
  );
};
