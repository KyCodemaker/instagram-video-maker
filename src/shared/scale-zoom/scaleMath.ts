/**
 * Pure logarithmic scale-zoom math for continuous single-shot Powers-of-Ten Reels.
 *
 * Key guarantee:
 *   During the zoom phase, camLog(frame) is STRICTLY LINEAR in frame, so every
 *   order of magnitude (10^k -> 10^(k±1)) takes the EXACT same number of frames.
 */

export const CX = 540;
export const CY = 960;
/** Screen pixel span that corresponds to 10^(camLog) meters (scale === 1). */
export const REF_PX = 540;

export interface ZoomTimelineConfig {
  /** Frame when steady logarithmic zoom starts (holds 10^0 before this). */
  zoomStartFrame: number;
  /** Exact frames per single power of 10 (e.g. 75 frames = 2.50s per decade). */
  framesPerDecade: number;
  /** Target exponent (-35 for Planck length, +27 for Observable Universe). */
  targetExp: number;
  /** Frame when the rapid return zoom back to 10^0 starts. */
  returnStartFrame: number;
  /** Frame when the rapid return zoom lands smoothly back at 10^0. */
  returnEndFrame: number;
}

export type ZoomPhase = "hold-start" | "steady-zoom" | "hold-target" | "rapid-return" | "hold-end";

export interface ZoomState {
  /** Current log10(meters) exponent at this frame. */
  exp: number;
  /** Current phase of the single continuous shot. */
  phase: ZoomPhase;
  /** Normalized progress 0..1 from 10^0 to targetExp. */
  progress: number;
  /** Normalized progress 0..1 within rapid return (0 before, 1 after). */
  returnProgress: number;
  /** Smooth 0..1 blend indicating rapid return is active (for motion streaks/HUD). */
  returnIntensity: number;
}

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const smoothstep = (a: number, b: number, x: number): number => {
  if (b === a) return x >= b ? 1 : 0;
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const easeInOutCubic = (t: number): number => {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

/**
 * Evaluate the exact camera log10 exponent at `frame`.
 * Strictly linear between `zoomStartFrame` and `zoomEndFrame`.
 */
export function evaluateZoomState(frame: number, cfg: ZoomTimelineConfig): ZoomState {
  const totalDecades = Math.abs(cfg.targetExp);
  const zoomDurationFrames = totalDecades * cfg.framesPerDecade;
  const zoomEndFrame = cfg.zoomStartFrame + zoomDurationFrames;
  const dir = Math.sign(cfg.targetExp) || 1;

  if (frame <= cfg.zoomStartFrame) {
    return {
      exp: 0,
      phase: "hold-start",
      progress: 0,
      returnProgress: 0,
      returnIntensity: 0,
    };
  }

  if (frame < zoomEndFrame) {
    const decadesElapsed = (frame - cfg.zoomStartFrame) / cfg.framesPerDecade;
    const exp = dir * decadesElapsed;
    return {
      exp,
      phase: "steady-zoom",
      progress: clamp01(decadesElapsed / totalDecades),
      returnProgress: 0,
      returnIntensity: 0,
    };
  }

  if (frame < cfg.returnStartFrame) {
    return {
      exp: cfg.targetExp,
      phase: "hold-target",
      progress: 1,
      returnProgress: 0,
      returnIntensity: 0,
    };
  }

  if (frame < cfg.returnEndFrame) {
    const rawU = (frame - cfg.returnStartFrame) / Math.max(1, cfg.returnEndFrame - cfg.returnStartFrame);
    const eased = easeInOutCubic(rawU);
    const exp = cfg.targetExp * (1 - eased);
    // Bell curve peaking mid-pullback for subtle speed lines & HUD feedback
    const intensity = Math.sin(clamp01(rawU) * Math.PI);
    return {
      exp,
      phase: "rapid-return",
      progress: 1 - eased,
      returnProgress: rawU,
      returnIntensity: intensity,
    };
  }

  return {
    exp: 0,
    phase: "hold-end",
    progress: 0,
    returnProgress: 1,
    returnIntensity: 0,
  };
}

export interface LayerScaleResult {
  visible: boolean;
  /** delta = objLog - camLog (0 when hero size = REF_PX) */
  delta: number;
  /** Linear SVG scale factor 10^delta */
  scale: number;
  /** Smoothly faded opacity in [0, 1] */
  opacity: number;
}

/**
 * Compute continuous SVG scale & smooth fade envelope for a landmark living at `objLog`.
 * Never mounts outside safe Chromium vector precision bounds (scale in ~[0.004, 100]).
 */
export function layerScale(
  objLog: number,
  camLog: number,
  opts?: {
    minDelta?: number;
    fadeInEnd?: number;
    fadeOutStart?: number;
    maxDelta?: number;
  },
): LayerScaleResult {
  const minDelta = opts?.minDelta ?? -2.25;
  const fadeInEnd = opts?.fadeInEnd ?? -1.35;
  const fadeOutStart = opts?.fadeOutStart ?? 0.85;
  const maxDelta = opts?.maxDelta ?? 1.85;

  const delta = objLog - camLog;
  if (delta <= minDelta || delta >= maxDelta) {
    return { visible: false, delta, scale: 1, opacity: 0 };
  }
  const fadeIn = smoothstep(minDelta, fadeInEnd, delta);
  const fadeOut = 1 - smoothstep(fadeOutStart, maxDelta, delta);
  const opacity = fadeIn * fadeOut;
  if (opacity <= 0.004) {
    return { visible: false, delta, scale: 1, opacity: 0 };
  }
  return {
    visible: true,
    delta,
    scale: Math.pow(10, delta),
    opacity,
  };
}

/** Hex color interpolation across log10 scale stops for unbroken ambient atmosphere. */
export interface PaletteStop {
  exp: number;
  top: string;
  mid: string;
  bot: string;
  accent: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function lerpHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

/** Stops must be sorted ascending by `exp` (e.g. -35 -> 0 or 0 -> +27). */
export function samplePalette(exp: number, stops: PaletteStop[]): Omit<PaletteStop, "exp"> {
  if (exp <= stops[0].exp) {
    const s = stops[0];
    return { top: s.top, mid: s.mid, bot: s.bot, accent: s.accent };
  }
  const last = stops[stops.length - 1];
  if (exp >= last.exp) {
    return { top: last.top, mid: last.mid, bot: last.bot, accent: last.accent };
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (exp >= a.exp && exp <= b.exp) {
      const t = smoothstep(a.exp, b.exp, exp);
      return {
        top: lerpHex(a.top, b.top, t),
        mid: lerpHex(a.mid, b.mid, t),
        bot: lerpHex(a.bot, b.bot, t),
        accent: lerpHex(a.accent, b.accent, t),
      };
    }
  }
  return { top: last.top, mid: last.mid, bot: last.bot, accent: last.accent };
}

/** Format human-readable metric / astronomical distance for the secondary 36px HUD line. */
export function formatHumanScale(exp: number): string {
  if (Math.abs(exp) < 0.08) return "1.0 m";
  if (exp < 0) {
    if (exp > -0.8) return `${(Math.pow(10, exp) * 100).toFixed(0)} cm`;
    if (exp > -2.5) return `${(Math.pow(10, exp) * 100).toFixed(1)} cm`;
    if (exp > -3.5) return `${(Math.pow(10, exp) * 1000).toFixed(1)} mm`;
    if (exp > -6.5) {
      const um = Math.pow(10, exp + 6);
      return um >= 10 ? `${um.toFixed(0)} um` : `${um.toFixed(1)} um`;
    }
    if (exp > -9.5) {
      const nm = Math.pow(10, exp + 9);
      return nm >= 10 ? `${nm.toFixed(0)} nm` : `${nm.toFixed(1)} nm`;
    }
    if (exp > -12.5) {
      const pm = Math.pow(10, exp + 12);
      return pm >= 10 ? `${pm.toFixed(0)} pm` : `${pm.toFixed(1)} pm`;
    }
    if (exp > -15.5) {
      const fm = Math.pow(10, exp + 15);
      return fm >= 10 ? `${fm.toFixed(0)} fm` : `${fm.toFixed(1)} fm`;
    }
    if (exp > -18.5) {
      const am = Math.pow(10, exp + 18);
      return am >= 10 ? `${am.toFixed(0)} am` : `${am.toFixed(1)} am`;
    }
    if (exp > -24.5) return "SUB-QUARK";
    if (exp > -31.5) return "QUANTUM";
    if (exp > -34.2) return "STRINGS";
    return "PLANCK";
  }

  // Positive exponents (Part 2: cosmic scales)
  if (exp < 2.8) {
    const m = Math.pow(10, exp);
    return m >= 10 ? `${m.toFixed(0)} m` : `${m.toFixed(1)} m`;
  }
  if (exp < 6.0) {
    const km = Math.pow(10, exp - 3);
    return km >= 10 ? `${km.toFixed(0)} km` : `${km.toFixed(1)} km`;
  }
  if (exp < 9.0) {
    const mkm = Math.pow(10, exp - 6);
    if (exp < 7.5) return `${Math.round(Math.pow(10, exp - 3)).toLocaleString("en-US")} km`;
    return `${mkm.toFixed(1)}M km`;
  }
  if (exp < 11.0) {
    const mkm = Math.pow(10, exp - 9);
    return `${mkm.toFixed(1)}B m`;
  }
  if (exp < 14.8) {
    const au = Math.pow(10, exp) / 1.496e11;
    return au >= 10 ? `${au.toFixed(0)} AU` : `${au.toFixed(1)} AU`;
  }
  const ly = Math.pow(10, exp) / 9.461e15;
  if (exp >= 26.88) return "93B LY";
  if (ly < 10) return `${ly.toFixed(1)} LY`;
  if (ly < 1000) return `${Math.round(ly)} LY`;
  if (ly < 1e6) return `${(ly / 1000).toFixed(0)}k LY`;
  if (ly < 1e9) return `${(ly / 1e6).toFixed(1)}M LY`;
  return `${(ly / 1e9).toFixed(0)}B LY`;
}

/** Deterministic PRNG for procedural stars, quantum dust, galaxies & filaments. */
export function mulberry32(seed: number): () => number {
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
 * Rigid hierarchical 3D logarithmic scale-chain node.
 * Nodes MUST be ordered strictly ascending by `log` (smallest -> largest).
 *
 * `offsetInParent` is the physical 3D position of node `i`'s origin inside node `i+1`'s
 * unit coordinate frame (at scale 10^parentLog).
 * Between `panStart` and `panEnd`, the camera smoothly pans from child `i` (u=0) to parent `i+1` (u=1).
 *
 * Guarantees:
 * - P[i] - P[i+1] === offsetInParent * 10^(parentLog - camLog) on EVERY frame (pixel-perfect rigid lock!).
 * - Zero float32 overflow across 62 orders of magnitude.
 * - Identical reversible path during rapid return zoom.
 */
export interface ScaleChainNode {
  id: string;
  log: number;
  /** Position of THIS node's origin inside the NEXT (larger) node's unit space */
  offsetInParent?: [number, number, number];
  /** camLog where camera begins panning from child (u=0) toward parent (u=1) */
  panStart?: number;
  /** camLog where camera finishes recentering on parent (u=1) */
  panEnd?: number;
}

export function computeScaleChainPositions(
  nodes: readonly ScaleChainNode[],
  camLog: number,
): Record<string, [number, number, number]> {
  const n = nodes.length;
  const out: [number, number, number][] = Array.from({ length: n }, () => [0, 0, 0]);

  for (let i = 0; i < n - 1; i++) {
    const off = nodes[i].offsetInParent;
    if (!off || (off[0] === 0 && off[1] === 0 && off[2] === 0)) continue;
    const parentLog = nodes[i + 1].log;
    const panStart = nodes[i].panStart ?? (nodes[i].log + parentLog) * 0.5 - 0.45;
    const panEnd = nodes[i].panEnd ?? parentLog - 0.05;
    const u = smoothstep(panStart, panEnd, camLog);
    const delta = parentLog - camLog;

    // Clamp exponent safety: distant unmounted layers never need > 10^4 world offset
    if (delta < -4.0 || delta > 4.0) continue;
    const scaleP = Math.pow(10, delta);

    if (u > 1e-6) {
      const dx = u * off[0] * scaleP;
      const dy = u * off[1] * scaleP;
      const dz = u * off[2] * scaleP;
      for (let k = 0; k <= i; k++) {
        out[k][0] += dx;
        out[k][1] += dy;
        out[k][2] += dz;
      }
    }
    if (u < 1 - 1e-6) {
      const inv = -(1 - u);
      const dx = inv * off[0] * scaleP;
      const dy = inv * off[1] * scaleP;
      const dz = inv * off[2] * scaleP;
      for (let k = i + 1; k < n; k++) {
        out[k][0] += dx;
        out[k][1] += dy;
        out[k][2] += dz;
      }
    }
  }

  const map: Record<string, [number, number, number]> = {};
  for (let i = 0; i < n; i++) {
    map[nodes[i].id] = out[i];
  }
  return map;
}
