export type Point2D = readonly [number, number];

export type SvgArtStyle =
  | 'ink-watercolor'
  | 'charcoal-noir'
  | 'tv-cel'
  | 'retro-upa';

export const DEFAULT_SVG_ART_STYLE: SvgArtStyle = 'ink-watercolor';

/** Deterministic PRNG (Mulberry32) so renders are 100% frame-reproducible. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Optional stepped seed for subtle hand-drawn "line boil" (e.g. hold every 5 frames = 6 fps boil)
 * without chaotic 30 fps static buzz. Keep baseSeed constant for zero-boil crisp lines.
 */
export function getBoilSeed(
  baseSeed: number,
  frame: number,
  holdFrames = 5
): number {
  return baseSeed + Math.floor(frame / Math.max(1, holdFrames)) * 97;
}

/** Smooth 1D value noise in [-1, 1]. */
export function valueNoise1D(x: number, seed = 1337): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const h = (n: number) => {
    let v = Math.imul(n ^ seed, 0x27d4eb2d);
    v = Math.imul(v ^ (v >>> 15), 0x165667b1);
    return (((v ^ (v >>> 13)) >>> 0) / 4294967296) * 2 - 1;
  };
  return h(i) * (1 - u) + h(i + 1) * u;
}

export function fbm1D(x: number, seed = 1337): number {
  return (
    valueNoise1D(x, seed) * 0.65 +
    valueNoise1D(x * 2.17 + 13.7, seed + 101) * 0.25 +
    valueNoise1D(x * 4.73 + 31.1, seed + 211) * 0.1
  );
}

/** Quintic smootherstep for silky camera moves and keyframe pose interpolation. */
export function smootherstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** Linearly interpolate two equal-length point arrays (for silky 30 fps keyframe morphing). */
export function lerpPoints(
  a: readonly Point2D[],
  b: readonly Point2D[],
  t: number,
  ease = true
): [number, number][] {
  const u = ease ? smootherstep(t) : Math.max(0, Math.min(1, t));
  const n = Math.min(a.length, b.length);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    out.push([
      a[i][0] + (b[i][0] - a[i][0]) * u,
      a[i][1] + (b[i][1] - a[i][1]) * u,
    ]);
  }
  return out;
}

/** Interpolate across a sorted timeline of keyframed point arrays at any frame. */
export function sampleKeyframePoints(
  keyframes: ReadonlyArray<{ frame: number; points: readonly Point2D[] }>,
  frame: number,
  ease = true
): [number, number][] {
  if (keyframes.length === 0) return [];
  if (frame <= keyframes[0].frame) {
    return keyframes[0].points.map(([x, y]) => [x, y]);
  }
  const last = keyframes[keyframes.length - 1];
  if (frame >= last.frame) {
    return last.points.map(([x, y]) => [x, y]);
  }
  for (let i = 0; i < keyframes.length - 1; i++) {
    const k0 = keyframes[i];
    const k1 = keyframes[i + 1];
    if (frame >= k0.frame && frame <= k1.frame) {
      const span = Math.max(1, k1.frame - k0.frame);
      return lerpPoints(k0.points, k1.points, (frame - k0.frame) / span, ease);
    }
  }
  return last.points.map(([x, y]) => [x, y]);
}

/** Subdivide a polyline and apply organic hand-drawn wobble. */
export function wobblePolyline(
  pts: readonly Point2D[],
  {
    step = 12,
    amp = 2.2,
    freq = 0.08,
    seed = 1,
    closed = false,
  }: {
    step?: number;
    amp?: number;
    freq?: number;
    seed?: number;
    closed?: boolean;
  } = {}
): [number, number][] {
  const out: [number, number][] = [];
  const count = closed ? pts.length : pts.length - 1;
  let distAcc = 0;
  for (let i = 0; i < count; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % pts.length];
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    const nx = -dy / len;
    const ny = dx / len;
    const segs = Math.max(2, Math.ceil(len / step));
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const d = distAcc + t * len;
      const edgeFade =
        !closed && ((i === 0 && t < 0.2) || (i === count - 1 && t > 0.8))
          ? 0.5
          : 1.0;
      const n = fbm1D(d * freq, seed + i * 17) * amp * edgeFade;
      out.push([p0[0] + dx * t + nx * n, p0[1] + dy * t + ny * n]);
    }
    distAcc += len;
  }
  if (!closed && pts.length > 0) {
    const last = pts[pts.length - 1];
    out.push([last[0], last[1]]);
  }
  return out;
}

/** Convert points array into a smooth quadratic midpoint SVG path. */
export function pointsToSmoothPath(
  pts: readonly Point2D[],
  closed = false
): string {
  if (pts.length < 2) return '';
  const fmt = (n: number) => n.toFixed(1);
  if (pts.length === 2) {
    return `M ${fmt(pts[0][0])} ${fmt(pts[0][1])} L ${fmt(pts[1][0])} ${fmt(pts[1][1])}${closed ? ' Z' : ''}`;
  }
  if (closed) {
    const n = pts.length;
    const mid0x = (pts[n - 1][0] + pts[0][0]) / 2;
    const mid0y = (pts[n - 1][1] + pts[0][1]) / 2;
    let d = `M ${fmt(mid0x)} ${fmt(mid0y)}`;
    for (let i = 0; i < n; i++) {
      const cur = pts[i];
      const next = pts[(i + 1) % n];
      const mx = (cur[0] + next[0]) / 2;
      const my = (cur[1] + next[1]) / 2;
      d += ` Q ${fmt(cur[0])} ${fmt(cur[1])} ${fmt(mx)} ${fmt(my)}`;
    }
    return d + ' Z';
  }
  let d = `M ${fmt(pts[0][0])} ${fmt(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q ${fmt(pts[i][0])} ${fmt(pts[i][1])} ${fmt(mx)} ${fmt(my)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${fmt(last[0])} ${fmt(last[1])}`;
  return d;
}

/** Convert a polyline into a variable-width calligraphic ink ribbon path. */
export function inkRibbonPath(
  pts: readonly Point2D[],
  {
    baseWidth = 3.0,
    minFactor = 0.35,
    maxFactor = 1.45,
    taperEnds = true,
    seed = 7,
    closed = false,
  }: {
    baseWidth?: number;
    minFactor?: number;
    maxFactor?: number;
    taperEnds?: boolean;
    seed?: number;
    closed?: boolean;
  } = {}
): string {
  if (pts.length < 2) return '';
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[i === 0 ? (closed ? n - 1 : 0) : i - 1];
    const next = pts[i === n - 1 ? (closed ? 0 : n - 1) : i + 1];
    let dx = next[0] - prev[0];
    let dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const nx = -dy;
    const ny = dx;

    const u = i / Math.max(1, n - 1);
    const nibBias = 0.65 + 0.55 * Math.abs(dx * 0.6 + dy * 0.8);
    const organic = 0.5 + 0.5 * valueNoise1D(i * 0.35, seed);
    let w = baseWidth * (minFactor + (maxFactor - minFactor) * organic * nibBias);
    if (taperEnds && !closed) {
      const endTaper =
        Math.sin(Math.min(1, u * 5) * (Math.PI / 2)) *
        Math.sin(Math.min(1, (1 - u) * 5) * (Math.PI / 2));
      w *= 0.25 + 0.75 * endTaper;
    }
    const hw = w * 0.5;
    left.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw]);
    right.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw]);
  }
  const fmt = (v: number) => v.toFixed(1);
  let d = `M ${fmt(left[0][0])} ${fmt(left[0][1])}`;
  for (let i = 1; i < left.length; i++) {
    d += ` L ${fmt(left[i][0])} ${fmt(left[i][1])}`;
  }
  for (let i = right.length - 1; i >= 0; i--) {
    d += ` L ${fmt(right[i][0])} ${fmt(right[i][1])}`;
  }
  return d + ' Z';
}

/** Sample a cubic Bezier curve into evenly spaced parameter points. */
export function sampleCubic(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  steps = 12
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push([
      mt * mt * mt * p0[0] +
        3 * mt * mt * t * p1[0] +
        3 * mt * t * t * p2[0] +
        t * t * t * p3[0],
      mt * mt * mt * p0[1] +
        3 * mt * mt * t * p1[1] +
        3 * mt * t * t * p2[1] +
        t * t * t * p3[1],
    ]);
  }
  return pts;
}

/** Sample an ellipse or arc into points. */
export function sampleEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  steps = 24,
  startAngle = 0,
  endAngle = Math.PI * 2
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

/** Generate directional hand-drawn hatch stroke path string inside a bounding box. */
export function generateHatchPathD({
  x,
  y,
  w,
  h,
  angleDeg = -45,
  spacing = 10,
  wobbleAmp = 1.6,
  seed = 99,
  breakProb = 0.16,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  angleDeg?: number;
  spacing?: number;
  wobbleAmp?: number;
  seed?: number;
  breakProb?: number;
}): string {
  const rng = createRng(seed);
  const rad = (angleDeg * Math.PI) / 180;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const diag = Math.hypot(w, h) * 0.6;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const px = -sin;
  const py = cos;

  const paths: string[] = [];
  for (
    let offset = -diag;
    offset <= diag;
    offset += spacing * (0.85 + rng() * 0.3)
  ) {
    const ox = cx + px * offset;
    const oy = cy + py * offset;
    const sx = ox - cos * diag;
    const sy = oy - sin * diag;
    const ex = ox + cos * diag;
    const ey = oy + sin * diag;
    const steps = Math.max(6, Math.round((diag * 2) / 36));
    let seg: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const j = (rng() - 0.5) * wobbleAmp * 2;
      const pt: [number, number] = [
        sx + (ex - sx) * t + px * j,
        sy + (ey - sy) * t + py * j,
      ];
      if (i > 0 && i < steps && rng() < breakProb) {
        if (seg.length >= 2) paths.push(pointsToSmoothPath(seg, false));
        seg = [];
      } else {
        seg.push(pt);
      }
    }
    if (seg.length >= 2) paths.push(pointsToSmoothPath(seg, false));
  }
  return paths.join(' ');
}
