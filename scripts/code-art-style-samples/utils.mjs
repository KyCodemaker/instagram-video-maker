import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const W = 1080;
export const H = 1920;

function resolveChromeBin() {
  if (process.env.CHROME_BIN && fs.existsSync(process.env.CHROME_BIN)) {
    return process.env.CHROME_BIN;
  }
  const pwDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(pwDir)) {
    const dirs = fs.readdirSync(pwDir).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
    for (const d of dirs) {
      const cand = path.join(pwDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      if (fs.existsSync(cand)) return cand;
    }
  }
  for (const cand of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (fs.existsSync(cand)) return cand;
  }
  return 'chromium';
}

export const CHROME_BIN = resolveChromeBin();

// Deterministic PRNG (Mulberry32) so every generated artwork is 100% reproducible across frames
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 1D value noise for organic hand-drawn wobble
export function valueNoise1D(x, seed = 1337) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const h = (n) => {
    let v = Math.imul(n ^ seed, 0x27d4eb2d);
    v = Math.imul(v ^ (v >>> 15), 0x165667b1);
    return (((v ^ (v >>> 13)) >>> 0) / 4294967296) * 2 - 1;
  };
  return h(i) * (1 - u) + h(i + 1) * u;
}

export function fbm1D(x, seed = 1337) {
  return (
    valueNoise1D(x, seed) * 0.65 +
    valueNoise1D(x * 2.17 + 13.7, seed + 101) * 0.25 +
    valueNoise1D(x * 4.73 + 31.1, seed + 211) * 0.1
  );
}

// Subdivide a polyline and apply organic hand-drawn wobble
export function wobblePolyline(pts, { step = 12, amp = 2.4, freq = 0.08, seed = 1, closed = false } = {}) {
  const out = [];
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
      // Taper wobble slightly near endpoints if open
      const edgeFade = !closed && ((i === 0 && t < 0.2) || (i === count - 1 && t > 0.8)) ? 0.5 : 1.0;
      const n = fbm1D(d * freq, seed + i * 17) * amp * edgeFade;
      out.push([p0[0] + dx * t + nx * n, p0[1] + dy * t + ny * n]);
    }
    distAcc += len;
  }
  if (!closed) {
    const last = pts[pts.length - 1];
    out.push([last[0], last[1]]);
  }
  return out;
}

// Convert points array into smooth quadratic midpoint SVG path
export function pointsToSmoothPath(pts, closed = false) {
  if (pts.length < 2) return '';
  const fmt = (n) => n.toFixed(1);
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

// Convert a polyline into a variable-width calligraphic ink ribbon polygon (fountain-pen feel!)
export function inkRibbonPath(pts, {
  baseWidth = 3.2,
  minFactor = 0.35,
  maxFactor = 1.45,
  taperEnds = true,
  seed = 7,
  closed = false,
} = {}) {
  if (pts.length < 2) return '';
  const left = [];
  const right = [];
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
    // Calligraphic nib angle response + organic pressure variation
    const nibBias = 0.65 + 0.55 * Math.abs(dx * 0.6 + dy * 0.8);
    const organic = 0.5 + 0.5 * valueNoise1D(i * 0.35, seed);
    let w = baseWidth * (minFactor + (maxFactor - minFactor) * organic * nibBias);
    if (taperEnds && !closed) {
      const endTaper = Math.sin(Math.min(1, u * 5) * (Math.PI / 2)) *
                       Math.sin(Math.min(1, (1 - u) * 5) * (Math.PI / 2));
      w *= 0.25 + 0.75 * endTaper;
    }
    const hw = w * 0.5;
    left.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw]);
    right.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw]);
  }
  const fmt = (v) => v.toFixed(1);
  let d = `M ${fmt(left[0][0])} ${fmt(left[0][1])}`;
  for (let i = 1; i < left.length; i++) {
    d += ` L ${fmt(left[i][0])} ${fmt(left[i][1])}`;
  }
  for (let i = right.length - 1; i >= 0; i--) {
    d += ` L ${fmt(right[i][0])} ${fmt(right[i][1])}`;
  }
  return d + ' Z';
}

// Helper: sample cubic Bezier curve into points
export function sampleCubic(p0, p1, p2, p3, steps = 16) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0[0] +
      3 * mt * mt * t * p1[0] +
      3 * mt * t * t * p2[0] +
      t * t * t * p3[0];
    const y =
      mt * mt * mt * p0[1] +
      3 * mt * mt * t * p1[1] +
      3 * mt * t * t * p2[1] +
      t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

// Helper: sample ellipse into points
export function sampleEllipse(cx, cy, rx, ry, steps = 28, startAngle = 0, endAngle = Math.PI * 2) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

// Scissor-cut faceted polygon path (straight craft-cut segments with slight organic imprecision)
export function scissorCutPolygon(pts, { jitter = 2.5, subdivide = 28, seed = 42 } = {}) {
  const rng = createRng(seed);
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % pts.length];
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy);
    const segs = Math.max(1, Math.round(len / subdivide));
    const nx = len > 0 ? -dy / len : 0;
    const ny = len > 0 ? dx / len : 0;
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const offset = s === 0 ? (rng() - 0.5) * jitter * 0.6 : (rng() - 0.5) * jitter;
      out.push([p0[0] + dx * t + nx * offset, p0[1] + dy * t + ny * offset]);
    }
  }
  return (
    'M ' +
    out.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ') +
    ' Z'
  );
}

// Procedural directional hatching lines inside a bounding box (meant to be used inside a clipPath!)
export function generateHatchLines({
  x,
  y,
  w,
  h,
  angleDeg = -45,
  spacing = 8,
  wobbleAmp = 1.6,
  stroke = '#2b241d',
  strokeWidth = 1.4,
  opacity = 0.65,
  seed = 99,
  breakProb = 0.08,
} = {}) {
  const rng = createRng(seed);
  const rad = (angleDeg * Math.PI) / 180;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const diag = Math.hypot(w, h) * 0.6;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Perpendicular vector
  const px = -sin;
  const py = cos;

  const paths = [];
  for (let offset = -diag; offset <= diag; offset += spacing * (0.85 + rng() * 0.3)) {
    const ox = cx + px * offset;
    const oy = cy + py * offset;
    const startX = ox - cos * diag;
    const startY = oy - sin * diag;
    const endX = ox + cos * diag;
    const endY = oy + sin * diag;

    const steps = Math.max(6, Math.round((diag * 2) / 36));
    let seg = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const j = (rng() - 0.5) * wobbleAmp * 2;
      const pt = [
        startX + (endX - startX) * t + px * j,
        startY + (endY - startY) * t + py * j,
      ];
      if (i > 0 && i < steps && rng() < breakProb) {
        if (seg.length >= 2) {
          paths.push(pointsToSmoothPath(seg, false));
        }
        seg = [];
      } else {
        seg.push(pt);
      }
    }
    if (seg.length >= 2) {
      paths.push(pointsToSmoothPath(seg, false));
    }
  }
  return `<path d="${paths.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" opacity="${opacity}"/>`;
}

// Render an SVG string cleanly to a 1080x1920 PNG using headless Chromium
export function renderSvgToPng(svgContent, svgOutPath, pngOutPath) {
  fs.mkdirSync(path.dirname(svgOutPath), { recursive: true });
  fs.mkdirSync(path.dirname(pngOutPath), { recursive: true });
  fs.writeFileSync(svgOutPath, svgContent, 'utf8');

  const tmpHtml = svgOutPath.replace(/\.svg$/, '.render.html');
  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: transparent; }
  svg { display: block; width: ${W}px; height: ${H}px; }
</style>
</head>
<body>${svgContent}</body>
</html>`;
  fs.writeFileSync(tmpHtml, html, 'utf8');

  try {
    execFileSync(
      CHROME_BIN,
      [
        '--headless',
        '--no-sandbox',
        '--disable-gpu',
        '--hide-scrollbars',
        `--window-size=${W},${H}`,
        '--force-device-scale-factor=1',
        `--screenshot=${path.resolve(pngOutPath)}`,
        `file://${path.resolve(tmpHtml)}`,
      ],
      { stdio: 'pipe' }
    );
  } finally {
    if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
  }
}
