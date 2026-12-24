/**
 * Reusable Storybook Ink & Watercolor ("Ernest & Celestine") SVG Art Engine
 * for 12 fps frame-by-frame hand-drawn animated films (1080x1920).
 *
 * Includes:
 * - Math & easing helpers + phoneme viseme keyframe interpolator (interpolateVisemes)
 * - Exact 3D perspective camera projection (makeCam) matching Three.js PerspectiveCamera
 * - Organic 2D arm IK & unified bent sleeves (solveNaturalArm2D, renderUnifiedBentArm, renderSeamlessOverlaySleeve)
 * - Articulated carpal-joint hands & split-layer grip overlays (computeHandBasis, renderStorybookHand, renderGripFrontFingers, renderPinchThumbOverlay)
 * - Luminous watercolor paper-knockout & calligraphic ink helpers (makeArtHelpers, wrapStorybookSvg)
 * - Atmospheric fire & steam helpers (renderCurlingSteam, candleFlickerValue, renderLitWaxCrown, renderCandleFlame)
 */
import {
  W,
  H,
  CHROME_BIN,
  wobblePolyline,
  pointsToSmoothPath,
  inkRibbonPath,
  sampleCubic,
  sampleEllipse,
} from '../code-art-style-samples/utils.mjs';

export { W, H, CHROME_BIN, wobblePolyline, pointsToSmoothPath, inkRibbonPath, sampleCubic, sampleEllipse };

export const INK = '#2E231C';

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
export function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
export function smootherstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
export function lerp2(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}
export function lerp3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
export function deterministicBlink(frame30, seedOffset = 0) {
  const period = 112;
  const f = (frame30 + seedOffset) % period;
  if (f < 4) return smoothstep(0, 4, f);
  if (f < 9) return 1 - smoothstep(4, 9, f);
  return 0;
}
export function dialogueMouth(frame, startF, endF, seed) {
  if (frame < startF || frame > endF) return 0;
  const env = smoothstep(startF, startF + 4, frame) * (1 - smoothstep(endF - 4, endF, frame));
  const syl = 0.5 + 0.5 * Math.sin(frame * 0.95 + seed) * Math.cos(frame * 0.43 + seed * 1.7);
  return clamp01(env * (0.22 + 0.72 * syl));
}


/**
 * Smooth Hermite interpolation over an articulated phoneme viseme keyframe table:
 *   keyframes = [[tSec, open, width, round, teeth], ...]
 * Returns { open, width, round, teeth } at tSec (seconds relative to line start).
 */
export function interpolateVisemes(tSec, keyframes, rest = { open: 0, width: 0.78, round: 0, teeth: 0 }) {
  if (!keyframes || keyframes.length === 0) return rest;
  if (tSec <= keyframes[0][0] || tSec >= keyframes[keyframes.length - 1][0]) {
    return rest;
  }
  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (tSec >= a[0] && tSec <= b[0]) {
      const u = clamp01((tSec - a[0]) / Math.max(1e-5, b[0] - a[0]));
      const e = u * u * (3 - 2 * u);
      return {
        open: lerp(a[1], b[1], e),
        width: lerp(a[2], b[2], e),
        round: lerp(a[3], b[3], e),
        teeth: lerp(a[4], b[4], e),
      };
    }
  }
  return rest;
}

// ---------------------------------------------------------------------------
// Exact 3D Perspective Camera Projection (matches Three.js PerspectiveCamera)
// ---------------------------------------------------------------------------
function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function norm3(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function makeCam(pos, look, fovDeg) {
  const fwd = norm3(sub3(look, pos));
  const right = norm3(cross3(fwd, [0, 1, 0]));
  const up = cross3(right, fwd);
  const f = H / 2 / Math.tan((fovDeg * Math.PI) / 360);
  function project(x, y, z) {
    const d = [x - pos[0], y - pos[1], z - pos[2]];
    const cz = dot3(d, fwd);
    const zSafe = Math.max(0.08, cz);
    const cx = dot3(d, right);
    const cy = dot3(d, up);
    return [W / 2 + (cx / zSafe) * f, H / 2 - (cy / zSafe) * f, cz];
  }
  function P(x, y, z) {
    const p = project(x, y, z);
    return [p[0], p[1]];
  }
  function scaleAt(x, y, z) {
    const d = [x - pos[0], y - pos[1], z - pos[2]];
    return f / Math.max(0.22, dot3(d, fwd));
  }
  return { pos, look, fovDeg, fwd, right, up, f, project, P, scaleAt };
}


// ---------------------------------------------------------------------------
// Organic 2D Limb IK & Curved Segment Builders
// Supports explicit fixed bendSide (+1 = (-uy, ux), -1 = (+uy, -ux)) for ZERO pole flips!
// ---------------------------------------------------------------------------
export function solveNaturalArm2D(shoulder, wrist, L1Raw, L2Raw, bendSideOrBias = [0, 1]) {
  const dx = wrist[0] - shoulder[0];
  const dy = wrist[1] - shoulder[1];
  const rawD = Math.hypot(dx, dy) || 1;

  // Natural 3D foreshortening when explicit bendSide is used: prevents stiff chicken-wing elbows & overly long arms when reaching toward camera
  const isFixedSide = typeof bendSideOrBias === 'number';
  const nomReach = L1Raw + L2Raw;
  const ratio = rawD / nomReach;
  const foreshorten = isFixedSide && ratio < 0.86
    ? lerp(0.68, 1.0, clamp01((ratio - 0.18) / 0.68))
    : 1.0;
  const L1 = L1Raw * foreshorten;
  const L2 = L2Raw * foreshorten;

  const maxReach = (L1 + L2) * 0.985;
  const minReach = Math.max(18, Math.abs(L1 - L2) + 10);
  const d = Math.max(minReach, Math.min(maxReach, rawD));
  const ux = dx / rawD;
  const uy = dy / rawD;
  const endPt = rawD > maxReach ? [shoulder[0] + ux * maxReach, shoulder[1] + uy * maxReach] : wrist;

  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const mx = shoulder[0] + ux * a;
  const my = shoulder[1] + uy * a;

  const e1 = [mx - uy * h, my + ux * h];
  const e2 = [mx + uy * h, my - ux * h];
  if (isFixedSide) {
    return { elbow: bendSideOrBias >= 0 ? e1 : e2, wrist: endPt };
  }
  const s1 = (e1[0] - mx) * bendSideOrBias[0] + (e1[1] - my) * bendSideOrBias[1];
  const s2 = (e2[0] - mx) * bendSideOrBias[0] + (e2[1] - my) * bendSideOrBias[1];
  return { elbow: s1 >= s2 ? e1 : e2, wrist: endPt };
}

/**
 * Solves 2D arm IK so that a distal hand contact point (palm center, pinch tips,
 * or pointing fingertip — located `anchorDist` pixels beyond `wrist` along the hand's
 * forward axis) lands accurately on `targetPt` instead of placing the WRIST on `targetPt`!
 */
export function solveArmForHandTarget(
  shoulder,
  targetPt,
  L1Raw,
  L2Raw,
  bendSideOrBias = +1,
  anchorDist = 0,
  wristAngle = 0
) {
  let arm = solveNaturalArm2D(shoulder, targetPt, L1Raw, L2Raw, bendSideOrBias);
  if (Math.abs(anchorDist) < 0.5) return arm;
  const cA = Math.cos(wristAngle);
  const sA = Math.sin(wristAngle);
  for (let iter = 0; iter < 3; iter++) {
    const dx = arm.wrist[0] - arm.elbow[0];
    const dy = arm.wrist[1] - arm.elbow[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const hux = ux * cA - uy * sA;
    const huy = ux * sA + uy * cA;
    const wristTarget = [targetPt[0] - hux * anchorDist, targetPt[1] - huy * anchorDist];
    arm = solveNaturalArm2D(shoulder, wristTarget, L1Raw, L2Raw, bendSideOrBias);
  }
  const fdx = arm.wrist[0] - arm.elbow[0];
  const fdy = arm.wrist[1] - arm.elbow[1];
  const flen = Math.hypot(fdx, fdy) || 1;
  return { ...arm, u2: [fdx / flen, fdy / flen] };
}

export function buildOrganicSegment(p0, p1, r0, r1, bulge = 0.08, roundStart = 0.25) {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const a0 = [p0[0] + nx * r0, p0[1] + ny * r0];
  const b0 = [p0[0] - nx * r0, p0[1] - ny * r0];
  const a1 = [p1[0] + nx * r1, p1[1] + ny * r1];
  const b1 = [p1[0] - nx * r1, p1[1] - ny * r1];

  const rMid = (r0 + r1) * 0.5 * (1 + bulge);
  const cap0 = sampleCubic(
    b0,
    [p0[0] - ux * r0 * roundStart - nx * r0 * 0.72, p0[1] - uy * r0 * roundStart - ny * r0 * 0.72],
    [p0[0] - ux * r0 * roundStart + nx * r0 * 0.72, p0[1] - uy * r0 * roundStart + ny * r0 * 0.72],
    a0,
    5
  );
  const sideA = sampleCubic(
    a0,
    [p0[0] + dx * 0.35 + nx * rMid * 1.02, p0[1] + dy * 0.35 + ny * rMid * 1.02],
    [p0[0] + dx * 0.7 + nx * ((rMid + r1) * 0.5), p0[1] + dy * 0.7 + ny * ((rMid + r1) * 0.5)],
    a1,
    7
  );
  const sideB = sampleCubic(
    b1,
    [p0[0] + dx * 0.7 - nx * ((rMid + r1) * 0.5), p0[1] + dy * 0.7 - ny * ((rMid + r1) * 0.5)],
    [p0[0] + dx * 0.35 - nx * rMid * 1.02, p0[1] + dy * 0.35 - ny * rMid * 1.02],
    b0,
    7
  );
  return { poly: [...cap0, ...sideA.slice(1), ...sideB.slice(0, -1)], sideA, sideB, a0, b0, a1, b1 };
}

// ---------------------------------------------------------------------------
// Unified Continuous Bent-Sleeve Geometry (ONE seamless polygon from shoulder -> elbow -> wrist!)
// Eliminates elbow V-gaps, double-wash overlaps, and bright white joint patches across ALL scenes!
// ---------------------------------------------------------------------------
export function buildUnifiedBentSleeve(p0, p1, p2, r0, r1, r2, { roundStart = 0.32 } = {}) {
  const dx1 = p1[0] - p0[0];
  const dy1 = p1[1] - p0[1];
  const L1 = Math.hypot(dx1, dy1) || 1;
  const u1 = [dx1 / L1, dy1 / L1];
  const n1 = [-u1[1], u1[0]];

  const dx2 = p2[0] - p1[0];
  const dy2 = p2[1] - p1[1];
  const L2 = Math.hypot(dx2, dy2) || 1;
  const u2 = [dx2 / L2, dy2 / L2];
  const n2 = [-u2[1], u2[0]];

  const dot = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
  const cross = u1[0] * u2[1] - u1[1] * u2[0];
  const bendAngle = Math.acos(dot);

  function buildSide(sign) {
    const s0 = [p0[0] + sign * n1[0] * r0, p0[1] + sign * n1[1] * r0];
    const s2 = [p2[0] + sign * n2[0] * r2, p2[1] + sign * n2[1] * r2];
    const e1 = [p1[0] + sign * n1[0] * r1, p1[1] + sign * n1[1] * r1];
    const e2 = [p1[0] + sign * n2[0] * r1, p1[1] + sign * n2[1] * r1];
    const rawTurn = cross * sign;
    const turn = Math.abs(rawTurn) <= 0.04 && bendAngle > 1.5 ? (cross >= 0 ? 1 : -1) * sign * 0.2 : rawTurn;

    if (turn < -0.04) {
      // OUTER (convex) side of elbow: generous beveled circular-arc cubic Bézier wrap for soft natural cloth/limb bend!
      const bevel = Math.min(L1 * 0.28, L2 * 0.28, r1 * 0.56 * Math.sin(bendAngle * 0.5));
      const e1Start = [e1[0] - u1[0] * bevel, e1[1] - u1[1] * bevel];
      const e2End = [e2[0] + u2[0] * bevel, e2[1] + u2[1] * bevel];
      const arcK = Math.min(1.25, (4 / 3) * Math.tan(Math.min(bendAngle, 2.55) * 0.25)) * (r1 + bevel * 0.72);
      const up = sampleCubic(s0, lerp2(s0, e1Start, 0.36), lerp2(s0, e1Start, 0.76), e1Start, 5);
      const arc = sampleCubic(
        e1Start,
        [e1Start[0] + u1[0] * arcK, e1Start[1] + u1[1] * arcK],
        [e2End[0] - u2[0] * arcK, e2End[1] - u2[1] * arcK],
        e2End,
        8
      );
      const fore = sampleCubic(e2End, lerp2(e2End, s2, 0.28), lerp2(e2End, s2, 0.72), s2, 5);
      return { pts: [...up, ...arc.slice(1), ...fore.slice(1)], s0, s2, crease: null };
    }

    if (turn > 0.04) {
      // INNER (concave crook) side of elbow: exact clamped line-line intersection + soft micro-fillet + delicate fold tick!
      const d1x = e1[0] - s0[0];
      const d1y = e1[1] - s0[1];
      const d2x = s2[0] - e2[0];
      const d2y = s2[1] - e2[1];
      const denom = d1x * d2y - d1y * d2x;
      let crook;
      if (Math.abs(denom) > 1e-3) {
        const t1 = ((e2[0] - s0[0]) * d2y - (e2[1] - s0[1]) * d2x) / denom;
        const t2 = ((e2[0] - s0[0]) * d1y - (e2[1] - s0[1]) * d1x) / denom;
        const t1c = Math.max(0.32, Math.min(0.98, t1));
        const pOn1 = [s0[0] + t1c * d1x, s0[1] + t1c * d1y];
        if (t2 >= 0.0 && t2 <= 0.76 && t1 >= 0.25 && t1 <= 1.05) {
          crook = pOn1;
        } else {
          const t2c = Math.max(0.05, Math.min(0.68, t2));
          const pOn2 = [e2[0] + t2c * d2x, e2[1] + t2c * d2y];
          crook = lerp2(pOn1, pOn2, 0.5);
        }
      } else {
        crook = lerp2(e1, e2, 0.5);
      }
      const inA = lerp2(crook, s0, 0.09);
      const inB = lerp2(crook, s2, 0.09);
      const up = sampleCubic(s0, lerp2(s0, inA, 0.42), lerp2(s0, inA, 0.78), inA, 4);
      const fillet = sampleCubic(inA, lerp2(inA, crook, 0.65), lerp2(inB, crook, 0.65), inB, 4);
      const fore = sampleCubic(inB, lerp2(inB, s2, 0.24), lerp2(inB, s2, 0.68), s2, 4);
      const crease =
        bendAngle > 0.36
          ? [crook, lerp2(crook, p1, Math.min(0.46, 0.18 + bendAngle * 0.13))]
          : null;
      return { pts: [...up, ...fillet.slice(1), ...fore.slice(1)], s0, s2, crease };
    }

    // Nearly straight arm: smooth continuous taper through elbow
    const mid = lerp2(e1, e2, 0.5);
    const up = sampleCubic(s0, lerp2(s0, mid, 0.42), lerp2(s0, mid, 0.78), mid, 5);
    const fore = sampleCubic(mid, lerp2(mid, s2, 0.26), lerp2(mid, s2, 0.72), s2, 5);
    return { pts: [...up, ...fore.slice(1)], s0, s2, crease: null };
  }

  const sideA = buildSide(+1);
  const sideB = buildSide(-1);

  const cap0 = sampleCubic(
    sideB.s0,
    [p0[0] - u1[0] * r0 * roundStart - n1[0] * r0 * 0.72, p0[1] - u1[1] * r0 * roundStart - n1[1] * r0 * 0.72],
    [p0[0] - u1[0] * r0 * roundStart + n1[0] * r0 * 0.72, p0[1] - u1[1] * r0 * roundStart + n1[1] * r0 * 0.72],
    sideA.s0,
    5
  );
  const cuffMid = [p2[0] + u2[0] * (r2 * 0.18), p2[1] + u2[1] * (r2 * 0.18)];
  const cuffPts = [sideA.s2, cuffMid, sideB.s2];

  const poly = [
    ...cap0,
    ...sideA.pts.slice(1),
    cuffMid,
    ...[...sideB.pts].reverse(),
  ];

  return {
    poly,
    sideA: sideA.pts,
    sideB: sideB.pts,
    cuffPts,
    crease: sideA.crease || sideB.crease,
    u1,
    u2,
  };
}

function renderCuffLipOverWrist(art, geo, rWr, fill1, fill2, seed, { cuffColor = null } = {}) {
  if (cuffColor) return '';
  const { paperKnockout, wetWash, inkStroke } = art;
  const u2 = geo.u2;
  const d = rWr * 0.44;
  const lipPoly = [
    [geo.cuffPts[0][0] - u2[0] * d, geo.cuffPts[0][1] - u2[1] * d],
    geo.cuffPts[0],
    geo.cuffPts[1],
    geo.cuffPts[2],
    [geo.cuffPts[2][0] - u2[0] * d, geo.cuffPts[2][1] - u2[1] * d],
  ];
  return `
    ${paperKnockout(lipPoly, { fill: fill1, opacity: 0.98, amp: 0.35, seed: seed + 18 })}
    ${wetWash(lipPoly, fill1, fill2, { opacity: 0.88, amp: 1.0, seed: seed + 19 })}
    ${inkStroke(geo.cuffPts, { width: 2.25, amp: 0.85, opacity: 0.86, seed: seed + 4 })}
  `;
}

function renderWristWatch(art, wrist, dirU, rWr, seedBase) {
  const { paperKnockout, washShape, inkStroke } = art;
  const len = Math.hypot(dirU[0], dirU[1]) || 1;
  const ux = dirU[0] / len;
  const uy = dirU[1] / len;
  const wx = wrist[0] - ux * rWr * 0.48;
  const wy = wrist[1] - uy * rWr * 0.48;
  const wnx = -uy;
  const wny = ux;
  const wr = rWr * 0.72;
  const dialPts = sampleEllipse(wx, wy, wr, wr, 14);
  return `<g>
    ${inkStroke([[wx + wnx * rWr * 1.12, wy + wny * rWr * 1.12], [wx - wnx * rWr * 1.12, wy - wny * rWr * 1.12]], { width: Math.max(5.5, rWr * 0.35), amp: 0.7, color: '#4B3525', seed: seedBase + 15 })}
    ${paperKnockout(dialPts, { seed: seedBase + 151 })}
    ${washShape(dialPts, '#FFFBF0', { opacity: 0.94, amp: 0.8, seed: seedBase + 152 })}
    ${inkStroke(dialPts, { width: 2.3, color: '#B68B35', amp: 0.7, seed: seedBase + 153, closed: true })}
    ${inkStroke(dialPts, { width: 1.2, opacity: 0.78, amp: 0.7, seed: seedBase + 154, closed: true })}
    ${inkStroke([[wx, wy], [wx + wr * 0.35, wy - wr * 0.48]], { width: 1.5, amp: 0.3, seed: seedBase + 155 })}
    ${inkStroke([[wx, wy], [wx + wr * 0.52, wy + wr * 0.12]], { width: 1.2, amp: 0.3, seed: seedBase + 156 })}
  </g>`;
}

export function renderUnifiedBentArm(
  art,
  shoulder,
  elbow,
  wrist,
  {
    rSh,
    rElb,
    rWr,
    fill1 = '#FCF8EF',
    fill2 = '#EAE2CF',
    skin1 = '#F8DBBC',
    skin2 = '#E8BA92',
    seed = 500,
    showWatch = false,
    openWave = false,
    thumbSide = -1,
    gripLines = 1,
    handPose = null,
    gripAmt = null,
    wristAngle = 0,
    handDirU = null,
    handScale = 1.0,
    bareWrist = false,
    hideHand = false,
    blendShoulder = false,
    strokeWidth = 2.65,
    rimHighlight = null,
    cuffColor = null,
  } = {}
) {
  const { paperKnockout, wetWash, washShape, inkStroke } = art;
  const geo = buildUnifiedBentSleeve(shoulder, elbow, wrist, rSh, rElb, rWr);
  const sideAStroke = blendShoulder ? geo.sideA.slice(1) : geo.sideA;
  const sideBStroke = blendShoulder ? geo.sideB.slice(1) : geo.sideB;
  const handR = rWr * 1.06 * handScale;
  const wristHalfW = bareWrist ? rWr : rWr * 0.84;
  const handXml = !hideHand
    ? renderStorybookHand(art, wrist, handDirU || geo.u2, handR, skin1, skin2, seed + 30, {
        gripLines,
        showWatch: false,
        openWave,
        thumbSide,
        pose: handPose,
        gripAmt,
        wristAngle,
        bareWrist,
        wristHalfW,
      })
    : '';
  const watchXml = !hideHand && showWatch ? renderWristWatch(art, wrist, geo.u2, rWr * 0.92, seed + 30) : '';
  // Subtle painterly rim highlight along upper sleeve edge (matching style_01 dark fabrics)
  const rimXml = rimHighlight
    ? (() => {
        const topEdge = geo.sideA[0][1] + geo.sideA[geo.sideA.length - 1][1] <= geo.sideB[0][1] + geo.sideB[geo.sideB.length - 1][1]
          ? geo.sideA
          : geo.sideB;
        const inset = topEdge.map((p, i) => {
          const opp = topEdge === geo.sideA ? geo.sideB[Math.min(i, geo.sideB.length - 1)] : geo.sideA[Math.min(i, geo.sideA.length - 1)];
          return lerp2(p, opp, 0.28);
        });
        return washShape([...topEdge, ...inset.reverse()], rimHighlight, {
          opacity: 0.34,
          amp: 2.0,
          seed: seed + 17,
          filter: 'url(#wcSoft)',
        });
      })()
    : '';
  // Peeking crisp white shirt cuff under dark suit jacket sleeve!
  const peekCuffXml = cuffColor
    ? (() => {
        const u2 = geo.u2;
        const n2 = [-u2[1], u2[0]];
        const cLen = rWr * 0.52;
        const cPoly = [
          [wrist[0] - u2[0] * (cLen * 0.35) + n2[0] * rWr * 0.94, wrist[1] - u2[1] * (cLen * 0.35) + n2[1] * rWr * 0.94],
          [wrist[0] + u2[0] * (cLen * 0.65) + n2[0] * rWr * 0.86, wrist[1] + u2[1] * (cLen * 0.65) + n2[1] * rWr * 0.86],
          [wrist[0] + u2[0] * (cLen * 0.65) - n2[0] * rWr * 0.86, wrist[1] + u2[1] * (cLen * 0.65) - n2[1] * rWr * 0.86],
          [wrist[0] - u2[0] * (cLen * 0.35) - n2[0] * rWr * 0.94, wrist[1] - u2[1] * (cLen * 0.35) - n2[1] * rWr * 0.94],
        ];
        return `
          ${paperKnockout(cPoly, { seed: seed + 22 })}
          ${washShape(cPoly, cuffColor, { opacity: 0.94, amp: 1.2, seed: seed + 23 })}
          ${inkStroke(cPoly, { width: 2.1, amp: 1.0, seed: seed + 24, closed: true })}
        `;
      })()
    : '';
  // Secondary elbow fabric fold tick (matching style_01_ink_watercolor.mjs!)
  const crease2 = geo.crease
    ? [
        [geo.crease[0][0] + geo.u2[0] * (rElb * 0.55), geo.crease[0][1] + geo.u2[1] * (rElb * 0.55)],
        [geo.crease[1][0] + geo.u2[0] * (rElb * 0.45), geo.crease[1][1] + geo.u2[1] * (rElb * 0.45)],
      ]
    : null;
  // Cuff seam line slightly back from wrist edge
  const cuffBack = [
    [geo.cuffPts[0][0] - geo.u2[0] * (rWr * 0.68), geo.cuffPts[0][1] - geo.u2[1] * (rWr * 0.68)],
    [geo.cuffPts[2][0] - geo.u2[0] * (rWr * 0.68), geo.cuffPts[2][1] - geo.u2[1] * (rWr * 0.68)],
  ];
  return `
    <g>
      ${paperKnockout(geo.poly, { seed: seed - 2 })}
      ${wetWash(geo.poly, fill1, fill2, { opacity: 0.88, amp: 2.1, seed })}
      ${rimXml}
      ${inkStroke(sideAStroke, { width: strokeWidth, amp: 1.45, seed: seed + 1, boilHero: true })}
      ${inkStroke(sideBStroke, { width: strokeWidth, amp: 1.45, seed: seed + 2, boilHero: true })}
      ${!cuffColor ? inkStroke(cuffBack, { width: 1.7, amp: 0.9, opacity: 0.52, seed: seed + 3 }) : ''}
      ${geo.crease ? inkStroke(geo.crease, { width: 1.65, amp: 0.8, opacity: 0.55, seed: seed + 5 }) : ''}
      ${crease2 ? inkStroke(crease2, { width: 1.4, amp: 0.8, opacity: 0.44, seed: seed + 6 }) : ''}
      <!-- Articulated hand emerging naturally FROM INSIDE sleeve cuff via true wrist joint! -->
      ${handXml}
      ${!bareWrist ? renderCuffLipOverWrist(art, geo, rWr, fill1, fill2, seed, { cuffColor }) : ''}
      ${peekCuffXml}
      ${watchXml}
    </g>
  `;
}

// ---------------------------------------------------------------------------
// Seamless Shoulder-Dome Overlay Sleeve (for arms layered over torso or table!)
// Flows continuously from the torso collar-shoulder slope -> rounded deltoid dome -> unified bent sleeve
// with paper-knockout watercolor translucency + single unbroken outer ink contour (ZERO shoulder seams!)
// ---------------------------------------------------------------------------
export function renderSeamlessOverlaySleeve(
  art,
  neckPt,
  shoulder,
  armpitPt,
  elbow,
  wrist,
  side, // -1 = screen-left arm, +1 = screen-right arm
  dSc,
  {
    rSh = 0.044 * dSc,
    rElb = 0.040 * dSc,
    rWr = 0.029 * dSc,
    fill1 = '#FCF8EF',
    fill2 = '#EAE2CF',
    skin1 = '#F8DBBC',
    skin2 = '#E8BA92',
    seed = 500,
    showWatch = false,
    openWave = false,
    thumbSide = -1,
    gripLines = 1,
    handPose = null,
    gripAmt = null,
    wristAngle = 0,
    handDirU = null,
    handScale = 1.0,
    bareWrist = false,
    hideHand = false,
    customHandXml = null,
    strokeWidth = 2.65,
    rimHighlight = null,
    cuffColor = null,
    compactInner = false,
  } = {}
) {
  const { paperKnockout, wetWash, washShape, inkStroke } = art;
  const geo = buildUnifiedBentSleeve(shoulder, elbow, wrist, rSh, rElb, rWr);
  const outer = side < 0 ? geo.sideA : geo.sideB;
  const inner = side < 0 ? geo.sideB : geo.sideA;

  const shSlopeStart = lerp2(neckPt, shoulder, 0.34);
  const outJoin = outer[2] || outer[1];
  const inJoin = inner[2] || inner[1];

  const domeCurve = sampleCubic(
    shSlopeStart,
    [shoulder[0] - side * 0.012 * dSc, shoulder[1] - 0.052 * dSc],
    [shoulder[0] + side * 0.048 * dSc, shoulder[1] - 0.028 * dSc],
    outJoin,
    7
  );
  const innerAnchor = compactInner
    ? [shoulder[0] - side * 0.014 * dSc, shoulder[1] + 0.046 * dSc]
    : armpitPt;
  const innerCurve = sampleCubic(
    inJoin,
    lerp2(inJoin, innerAnchor, 0.45),
    lerp2(inJoin, innerAnchor, 0.82),
    innerAnchor,
    4
  );
  const chestAnchor = compactInner ? lerp2(shSlopeStart, shoulder, 0.65) : lerp2(shSlopeStart, armpitPt, 0.48);

  const sleevePoly = [
    ...domeCurve,
    ...outer.slice(3),
    geo.cuffPts[1],
    ...[...inner].reverse().slice(0, -2),
    ...innerCurve.slice(1),
    chestAnchor,
  ];

  const outerStrokePts = [...domeCurve.slice(1), ...outer.slice(3)];
  const innerStrokePts = [...[...innerCurve].reverse(), ...inner.slice(3)];

  const handR = rWr * 1.06 * handScale;
  const wristHalfW = bareWrist ? rWr : rWr * 0.84;
  const handXml =
    customHandXml != null
      ? customHandXml
      : !hideHand
        ? renderStorybookHand(art, wrist, handDirU || geo.u2, handR, skin1, skin2, seed + 30, {
            gripLines,
            showWatch: false,
            openWave,
            thumbSide,
            pose: handPose,
            gripAmt,
            wristAngle,
            bareWrist,
            wristHalfW,
          })
        : '';
  const watchXml = (!hideHand || customHandXml != null) && showWatch ? renderWristWatch(art, wrist, geo.u2, rWr * 0.92, seed + 30) : '';

  const peekCuffXml = cuffColor
    ? (() => {
        const u2 = geo.u2;
        const n2 = [-u2[1], u2[0]];
        const cLen = rWr * 0.50;
        const cPoly = [
          [wrist[0] - u2[0] * (cLen * 0.3) + n2[0] * rWr * 0.92, wrist[1] - u2[1] * (cLen * 0.3) + n2[1] * rWr * 0.92],
          [wrist[0] + u2[0] * (cLen * 0.65) + n2[0] * rWr * 0.85, wrist[1] + u2[1] * (cLen * 0.65) + n2[1] * rWr * 0.85],
          [wrist[0] + u2[0] * (cLen * 0.65) - n2[0] * rWr * 0.85, wrist[1] + u2[1] * (cLen * 0.65) - n2[1] * rWr * 0.85],
          [wrist[0] - u2[0] * (cLen * 0.3) - n2[0] * rWr * 0.92, wrist[1] - u2[1] * (cLen * 0.3) - n2[1] * rWr * 0.92],
        ];
        return `
          ${paperKnockout(cPoly, { seed: seed + 22 })}
          ${washShape(cPoly, cuffColor, { opacity: 0.94, amp: 1.2, seed: seed + 23 })}
          ${inkStroke(cPoly, { width: 2.1, amp: 1.0, seed: seed + 24, closed: true })}
        `;
      })()
    : '';

  const cuffBack = [
    [geo.cuffPts[0][0] - geo.u2[0] * (rWr * 0.65), geo.cuffPts[0][1] - geo.u2[1] * (rWr * 0.65)],
    [geo.cuffPts[2][0] - geo.u2[0] * (rWr * 0.65), geo.cuffPts[2][1] - geo.u2[1] * (rWr * 0.65)],
  ];

  const rimXml = rimHighlight
    ? washShape(
        [...outer.slice(1), ...outer.slice(1).reverse().map((p) => lerp2(p, elbow, 0.32))],
        rimHighlight,
        { opacity: 0.32, amp: 2.2, seed: seed + 17, filter: 'url(#wcSoft)' }
      )
    : '';

  return `
    <g>
      ${paperKnockout(sleevePoly, { seed: seed - 2 })}
      ${wetWash(sleevePoly, fill1, fill2, { opacity: 0.88, amp: 2.0, seed })}
      ${rimXml}
      ${inkStroke(outerStrokePts, { width: strokeWidth, amp: 1.45, seed: seed + 1, boilHero: true })}
      ${inkStroke(innerStrokePts, { width: strokeWidth, amp: 1.45, seed: seed + 2, boilHero: true })}
      ${!cuffColor ? inkStroke(cuffBack, { width: 1.65, amp: 0.9, opacity: 0.50, seed: seed + 3 }) : ''}
      ${geo.crease ? inkStroke(geo.crease, { width: 1.65, amp: 0.8, opacity: 0.55, seed: seed + 5 }) : ''}
      ${handXml}
      ${!bareWrist ? renderCuffLipOverWrist(art, geo, rWr, fill1, fill2, seed, { cuffColor }) : ''}
      ${peekCuffXml}
      ${watchXml}
    </g>
  `;
}

// ---------------------------------------------------------------------------
// Core Storybook Watercolor + Calligraphic Ink Helpers (Exact style_01 Parity!)
// ---------------------------------------------------------------------------
export function makeArtHelpers(frame12) {
  const boil = frame12 * 97;

  // Warm cream watercolor-paper knockout (blocks behind-layer bleed-through while keeping
  // translucent wetWash pigment luminous and uneven — NEVER kills watercolor like flat solid fills!)
  function paperKnockout(pts, { fill = '#FAF4E6', amp = 1.6, seed = 10, opacity = 1.0 } = {}) {
    const wPts = wobblePolyline(pts, { step: 18, amp, freq: 0.045, seed, closed: true });
    const d = pointsToSmoothPath(wPts, true);
    return `<path d="${d}" fill="${fill}" fill-opacity="${opacity}" />`;
  }

  function washShape(
    pts,
    fill,
    {
      opacity = 0.74,
      edgeColor = null,
      edgeOpacity = null,
      amp = 4.4,
      seed = 10,
      filter = 'url(#wcWash)',
      bleedX = 0,
      bleedY = 0,
    } = {}
  ) {
    const shifted = pts.map(([x, y]) => [x + bleedX, y + bleedY]);
    const wPts = wobblePolyline(shifted, { step: 16, amp, freq: 0.045, seed, closed: true });
    const d = pointsToSmoothPath(wPts, true);
    const edge = edgeColor || fill;
    // Soft blurred glazes (wcSoft) melt into surrounding wash without a hard drying ring!
    const effEdgeOp = edgeOpacity !== null ? edgeOpacity : filter === 'url(#wcSoft)' ? 0 : 0.26;
    const strokeAttr = effEdgeOp > 0.005 ? ` stroke="${edge}" stroke-width="5" stroke-opacity="${effEdgeOp}"` : '';
    return `<g filter="${filter}"><path d="${d}" fill="${fill}" fill-opacity="${opacity}"${strokeAttr} /></g>`;
  }

  function wetWash(pts, color1, color2, opts = {}) {
    const s = opts.seed ?? 100;
    // Gently preserve authentic watercolor paper translucency even when callers pass high opacity
    const rawOp = opts.opacity ?? 0.82;
    const op = opts.exactOpacity ? rawOp : Math.min(rawOp, 0.90);
    const amp = Math.max(opts.amp ?? 4.2, 1.8);
    const bx = opts.bleedX ?? 2.0;
    const by = opts.bleedY ?? 2.0;
    const ko = opts.paperBase ? paperKnockout(pts, { fill: opts.paperFill || '#FAF4E6', amp: Math.min(2.0, amp * 0.5), seed: s - 3 }) : '';
    const base = washShape(pts, color1, {
      opacity: op,
      amp,
      seed: s,
      bleedX: bx,
      bleedY: by,
      edgeOpacity: opts.edgeOpacity ?? 0.28,
    });
    const over = washShape(pts, color2 || color1, {
      opacity: op * 0.55,
      amp: amp * 1.35,
      seed: s + 77,
      bleedX: bx - 4.0,
      bleedY: by + 3.0,
      edgeOpacity: 0.14,
      filter: 'url(#wcSoft)',
    });
    return ko + base + over;
  }

  function inkStroke(
    pts,
    {
      width = 2.75,
      amp = 1.85,
      seed = 7,
      closed = false,
      color = INK,
      opacity = 0.92,
      taper = true,
      doubleLine = false,
      boilHero = false,
    } = {}
  ) {
    // Keep hero boil gentle & organic (subtle breathing life without frantic jitter!)
    const s = boilHero ? seed + boil : seed;
    const effAmp = boilHero ? Math.min(amp, 1.45) : amp;
    const wPts = wobblePolyline(pts, { step: 10, amp: effAmp, freq: 0.075, seed: s, closed });
    const ribbon = inkRibbonPath(wPts, {
      baseWidth: width,
      minFactor: 0.38,
      maxFactor: 1.42,
      taperEnds: taper && !closed,
      seed: s + 13,
      closed,
    });
    let out = `<path d="${ribbon}" fill="${color}" fill-opacity="${opacity}" />`;
    if (doubleLine) {
      const wPts2 = wobblePolyline(pts, { step: 14, amp: effAmp * 1.4, freq: 0.06, seed: s + 99, closed });
      const d2 = pointsToSmoothPath(wPts2, closed);
      out += `<path d="${d2}" fill="none" stroke="${color}" stroke-width="${(width * 0.35).toFixed(1)}" stroke-opacity="${(opacity * 0.42).toFixed(2)}" stroke-linecap="round" />`;
    }
    return out;
  }

  function inkBox(x, y, w, h, width = 2.6, seedBase = 10, opacity = 0.92, ov = 4) {
    return [
      inkStroke([[x - ov, y], [x + w + ov, y]], { width, seed: seedBase + 1, amp: 1.8, opacity }),
      inkStroke([[x + w, y - ov], [x + w, y + h + ov]], { width, seed: seedBase + 2, amp: 1.8, opacity }),
      inkStroke([[x + w + ov, y + h], [x - ov, y + h]], { width, seed: seedBase + 3, amp: 1.8, opacity }),
      inkStroke([[x, y + h + ov], [x, y - ov]], { width, seed: seedBase + 4, amp: 1.8, opacity }),
    ].join('');
  }

  function inkQuad(pts, width = 2.6, seedBase = 10, opacity = 0.92, ov = 4) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      const dx = p1[0] - p0[0];
      const dy = p1[1] - p0[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      out.push(
        inkStroke(
          [
            [p0[0] - ux * ov, p0[1] - uy * ov],
            [p1[0] + ux * ov, p1[1] + uy * ov],
          ],
          { width, amp: 1.75, seed: seedBase + i * 19, opacity }
        )
      );
    }
    return out.join('');
  }

  function hatchLines(x0, y0, x1, y1, count = 8, seed = 200, opacity = 0.18, angle = 0.25) {
    const out = [];
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const px = lerp(x0, x1, u);
      const py = lerp(y0, y1, u);
      const len = 30 + ((i * 37) % 28);
      out.push(
        inkStroke(
          [
            [px - dx * len * 0.5, py - dy * len * 0.5],
            [px + dx * len * 0.5, py + dy * len * 0.5],
          ],
          { width: 1.35, amp: 1.1, seed: seed + i * 11, opacity }
        )
      );
    }
    return out.join('');
  }

  return { boil, paperKnockout, washShape, wetWash, inkStroke, inkBox, inkQuad, hatchLines };
}

// ---------------------------------------------------------------------------
// Master SVG Wrapper with Cold-Press Paper Grain & Luminous Storybook Lighting
// ---------------------------------------------------------------------------
export function wrapStorybookSvg(bodyXml, { mood = 'afternoon', extraDefs = '', warmGlowOverlay = '' } = {}) {
  const palettes = {
    afternoon: {
      bg: '#FAF4E6',
      wall0: '#FBF6E9',
      wall1: '#F6EEDB',
      wall2: '#EFE4CA',
      tint: null,
      tintOp: 0,
    },
    golden: {
      bg: '#FAF3E3',
      wall0: '#FCF5E5',
      wall1: '#F6EAD2',
      wall2: '#EDE0C2',
      tint: '#F5C470',
      tintOp: 0.03,
    },
    candleDusk: {
      bg: '#F8F0DF',
      wall0: '#FAF3E4',
      wall1: '#F3E7D0',
      wall2: '#E9D9BB',
      tint: '#5C6C8C',
      tintOp: 0.035,
    },
    blueHour: {
      bg: '#F5EFE3',
      wall0: '#F7F2E6',
      wall1: '#EEE6D6',
      wall2: '#E4D9C4',
      tint: '#485D82',
      tintOp: 0.055,
    },
    hallwayWarm: {
      bg: '#FAF4E5',
      wall0: '#FCF6E8',
      wall1: '#F5E9D3',
      wall2: '#ECDCBE',
      tint: '#F5C36E',
      tintOp: 0.03,
    },
    finaleGlow: {
      // Exact luminous paper from 01_storybook_ink_watercolor.png!
      bg: '#FAF4E6',
      wall0: '#FBF6E9',
      wall1: '#F6EEDB',
      wall2: '#EFE4CA',
      tint: null,
      tintOp: 0,
    },
  };
  const pal = palettes[mood] || palettes.afternoon;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="wallPaperGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${pal.wall0}" />
      <stop offset="62%" stop-color="${pal.wall1}" />
      <stop offset="100%" stop-color="${pal.wall2}" />
    </linearGradient>

    <radialGradient id="candleGlowOuter" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF4BE" stop-opacity="0.72" />
      <stop offset="35%" stop-color="#F8CE70" stop-opacity="0.34" />
      <stop offset="72%" stop-color="#F0BC62" stop-opacity="0.10" />
      <stop offset="100%" stop-color="#F0BC62" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="candleHaloGrad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF4BE" stop-opacity="0.72" />
      <stop offset="40%" stop-color="#F8CE70" stop-opacity="0.34" />
      <stop offset="76%" stop-color="#F0BC62" stop-opacity="0.10" />
      <stop offset="100%" stop-color="#F0BC62" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="candleCoreGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFF9D6" stop-opacity="0.62" />
      <stop offset="32%" stop-color="#FCD36B" stop-opacity="0.32" />
      <stop offset="68%" stop-color="#F59E0B" stop-opacity="0.10" />
      <stop offset="100%" stop-color="#F59E0B" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="candleFlameOuterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#F97316" />
      <stop offset="22%" stop-color="#FB923C" />
      <stop offset="52%" stop-color="#FBBF24" />
      <stop offset="84%" stop-color="#FDE047" />
      <stop offset="100%" stop-color="#F59E0B" />
    </linearGradient>

    <linearGradient id="candleFlameMidGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FCD34D" />
      <stop offset="32%" stop-color="#FDE047" />
      <stop offset="76%" stop-color="#FEF08A" />
      <stop offset="100%" stop-color="#FEF9C3" />
    </linearGradient>

    <linearGradient id="candleFlameCoreGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FEF9C3" />
      <stop offset="42%" stop-color="#FFFDF2" />
      <stop offset="100%" stop-color="#FFFFFF" />
    </linearGradient>

    <radialGradient id="candleBlueBaseGrad" cx="50%" cy="72%" r="54%">
      <stop offset="0%" stop-color="#2563EB" stop-opacity="0.48" />
      <stop offset="54%" stop-color="#3B82F6" stop-opacity="0.42" />
      <stop offset="84%" stop-color="#60A5FA" stop-opacity="0.18" />
      <stop offset="100%" stop-color="#93C5FD" stop-opacity="0" />
    </radialGradient>

    <linearGradient id="waxSubsurfaceGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFE696" stop-opacity="0.72" />
      <stop offset="45%" stop-color="#FDE28A" stop-opacity="0.34" />
      <stop offset="100%" stop-color="#FFF8DC" stop-opacity="0" />
    </linearGradient>

    <filter id="flameHeatBlur" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="2.8" />
    </filter>

    <filter id="wcWash" x="-8%" y="-8%" width="116%" height="116%">
      <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="4" seed="7" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" result="disp" />
      <feGaussianBlur in="disp" stdDeviation="0.6" />
    </filter>

    <filter id="wcSoft" x="-12%" y="-12%" width="124%" height="124%">
      <feTurbulence type="fractalNoise" baseFrequency="0.016" numOctaves="3" seed="19" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="11" xChannelSelector="R" yChannelSelector="G" result="disp" />
      <feGaussianBlur in="disp" stdDeviation="3.2" />
    </filter>

    <filter id="paperGrain" x="0%" y="0%" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="4" seed="42" result="grain" />
      <feDiffuseLighting in="grain" lighting-color="#FFFDF6" surfaceScale="1.25" result="lit">
        <feDistantLight azimuth="45" elevation="62" />
      </feDiffuseLighting>
      <feColorMatrix type="saturate" values="0.15" />
    </filter>
    ${extraDefs}
  </defs>

  <rect width="${W}" height="${H}" fill="${pal.bg}" />
  ${bodyXml}
  ${warmGlowOverlay}
  ${pal.tint ? `<rect width="${W}" height="${H}" fill="${pal.tint}" opacity="${pal.tintOp}" style="mix-blend-mode: multiply;" pointer-events="none" />` : ''}
  <rect width="${W}" height="${H}" filter="url(#paperGrain)" opacity="0.22" style="mix-blend-mode: multiply;" pointer-events="none" />
</svg>`;
}


// ---------------------------------------------------------------------------
// Shared Expressive Articulated Storybook Hand Engine ("Ernest & Celestine")
// Supports poses: 'relaxed', 'open', 'wave', 'grip', 'gripBack', 'pinch', 'point', 'flat', 'claw'
// Plus continuous gripAmt (0..1), wristAngle rotation, seamless bareWrist flow,
// and 3-layer finger-wrap / thumb-pinch overlays so hands genuinely grip props!
// ---------------------------------------------------------------------------
export function computeHandBasis(wrist, dirU, handR, { thumbSide = -1, wristAngle = 0, wristHalfW = null } = {}) {
  const len = Math.hypot(dirU[0], dirU[1]) || 1;
  const fux = dirU[0] / len;
  const fuy = dirU[1] / len;
  const fnx = -fuy;
  const fny = fux;

  // Clamp wrist bend safely to anatomical human flexion/deviation range
  const ang = Math.max(-1.05, Math.min(1.05, wristAngle));
  const cA = Math.cos(ang);
  const sA = Math.sin(ang);
  const ux = fux * cA - fuy * sA;
  const uy = fux * sA + fuy * cA;
  const nx = -uy;
  const ny = ux;
  const ts = thumbSide >= 0 ? 1 : -1;

  // True carpal wrist joint: base edges stay 100% locked to forearm/cuff while palm pivots smoothly!
  const wR = wristHalfW ?? handR * 0.76;
  const pivotShift = wR * (0.18 + Math.abs(ang) * 0.42);
  const pivot = [wrist[0] + fux * pivotShift, wrist[1] + fuy * pivotShift];
  const wThumb = [wrist[0] + fnx * (ts * wR), wrist[1] + fny * (ts * wR)];
  const wPinky = [wrist[0] - fnx * (ts * wR), wrist[1] - fny * (ts * wR)];

  const H = (along, across) => [
    pivot[0] + ux * (along * handR) + nx * (ts * across * handR),
    pivot[1] + uy * (along * handR) + ny * (ts * across * handR),
  ];
  return { u: [ux, uy], n: [nx, ny], fu: [fux, fuy], fn: [fnx, fny], ts, wR, pivot, wThumb, wPinky, ang, H };
}

function buildRoundedFinger(H, baseA, tip, baseB, { widthBias = 0.38, samples = 4 } = {}) {
  const mA = lerp2(baseA, tip, 0.56);
  const mB = lerp2(baseB, tip, 0.56);
  const dAB = [baseB[0] - baseA[0], baseB[1] - baseA[1]];
  // Broad, plump, softly rounded storybook fingertip cushion (NEVER sharp pointy triangles!)
  const tipL = [tip[0] - dAB[0] * widthBias, tip[1] - dAB[1] * widthBias];
  const tipR = [tip[0] + dAB[0] * widthBias, tip[1] + dAB[1] * widthBias];
  const pA = H(baseA[0], baseA[1]);
  const pMA = H(mA[0], mA[1]);
  const pTL = H(tipL[0], tipL[1]);
  const pT = H(tip[0], tip[1]);
  const pTR = H(tipR[0], tipR[1]);
  const pMB = H(mB[0], mB[1]);
  const pB = H(baseB[0], baseB[1]);
  return [
    ...sampleCubic(pA, pMA, pTL, pT, samples),
    ...sampleCubic(pT, pTR, pMB, pB, samples).slice(1),
  ];
}

function buildWristJointBridge(startPt, endPt, startTan, endTan, maxHandle, samples = 4) {
  const d = Math.hypot(endPt[0] - startPt[0], endPt[1] - startPt[1]) || 1;
  const k = Math.min(d * 0.42, maxHandle);
  return sampleCubic(
    startPt,
    [startPt[0] + startTan[0] * k, startPt[1] + startTan[1] * k],
    [endPt[0] - endTan[0] * k, endPt[1] - endTan[1] * k],
    endPt,
    samples
  );
}

export function renderStorybookHand(
  art,
  wrist,
  dirU,
  rWr,
  skin1,
  skin2,
  seedBase,
  {
    gripLines = 1,
    showWatch = false,
    openWave = false,
    thumbSide = -1,
    pose = null,
    gripAmt = null,
    wristAngle = 0,
    bareWrist = false,
    wristHalfW = null,
  } = {}
) {
  const { paperKnockout, wetWash, washShape, inkStroke } = art;
  const basis = computeHandBasis(wrist, dirU, rWr, { thumbSide, wristAngle, wristHalfW });
  const { u, fu, ts, wR, wThumb, wPinky, ang, H } = basis;

  // Resolve effective pose cleanly (backwards-compatible with openWave & gripLines!)
  let effPose = pose;
  if (!effPose) {
    if (openWave) effPose = 'wave';
    else if (gripAmt !== null && gripAmt > 0.05) effPose = 'grip';
    else effPose = 'relaxed';
  }
  const gAmt = gripAmt !== null ? clamp01(gripAmt) : effPose === 'grip' || effPose === 'gripBack' ? 1.0 : 0.0;
  const wBackDepth = bareWrist ? wR * 0.28 : wR * 0.46;
  const wBackThumb = [wThumb[0] - fu[0] * wBackDepth, wThumb[1] - fu[1] * wBackDepth];
  const wBackPinky = [wPinky[0] - fu[0] * wBackDepth, wPinky[1] - fu[1] * wBackDepth];
  const strokeW = Math.max(1.65, Math.min(2.45, rWr * 0.095));
  const detailW = Math.max(1.15, Math.min(1.60, rWr * 0.062));
  const negU = [-u[0], -u[1]];
  const negFu = [-fu[0], -fu[1]];

  // Smooth anatomical wrist joint entry/exit curves (100% locked & tangent-continuous with forearm/cuff!)
  const palmThumbAnchor = H(0.34, 0.86);
  const palmPinkyAnchor = H(0.36, -0.84);
  const wristInThumb = buildWristJointBridge(wThumb, palmThumbAnchor, fu, u, rWr * 0.42, 4);
  const wristOutPinky = buildWristJointBridge(palmPinkyAnchor, wPinky, negU, negFu, rWr * 0.42, 4);

  // Delicate anatomical wrist-bend fold crease on concave side whenever wrist bends!
  let wristCreaseXml = '';
  if (Math.abs(ang) > 0.22) {
    const bendSign = ang * ts > 0 ? -1 : +1; // concave side of wrist bend
    const cStart = bendSign > 0 ? lerp2(wThumb, palmThumbAnchor, 0.45) : lerp2(wPinky, palmPinkyAnchor, 0.45);
    const cEnd = lerp2(cStart, H(0.24, 0), 0.56);
    wristCreaseXml = inkStroke([cStart, cEnd], { width: detailW * 0.92, opacity: 0.46, amp: 0.35, seed: seedBase + 14 });
  }

  let outlinePts = [];
  let innerDetailsXml = '';
  let frontOverlayXml = '';
  let palmShadePts = null;

  if (effPose === 'wave' || effPose === 'open') {
    const spread = effPose === 'wave' ? 1.0 : 0.78;
    const pThumbTip = H(1.30, 1.56 + 0.38 * spread);
    const pThumbWeb = H(1.22, 0.98 + 0.08 * spread);

    const f1 = buildRoundedFinger(H, [1.22, 0.98 + 0.08 * spread], [2.72, 0.76 + 0.22 * spread], [1.60, 0.44 + 0.05 * spread], { widthBias: 0.38 });
    const f2 = buildRoundedFinger(H, [1.60, 0.44 + 0.05 * spread], [2.94, 0.16 + 0.05 * spread], [1.62, -0.10], { widthBias: 0.38 });
    const f3 = buildRoundedFinger(H, [1.62, -0.10], [2.68, -0.38 - 0.08 * spread], [1.48, -0.60 - 0.04 * spread], { widthBias: 0.38 });
    const f4 = buildRoundedFinger(H, [1.48, -0.60 - 0.04 * spread], [2.20, -0.90 - 0.14 * spread], [1.14, -1.04 - 0.04 * spread], { widthBias: 0.40 });

    const thumbSeg = [
      ...wristInThumb,
      ...sampleCubic(palmThumbAnchor, H(0.68, 1.38 + 0.28 * spread), H(1.06, 1.66 + 0.38 * spread), pThumbTip, 5).slice(1),
      ...sampleCubic(pThumbTip, H(1.50, 1.42 + 0.24 * spread), H(1.36, 1.16 + 0.10 * spread), pThumbWeb, 4).slice(1),
    ];
    const ulnarSeg = [
      ...sampleCubic(H(1.14, -1.04 - 0.04 * spread), H(0.84, -1.06), H(0.58, -0.96), palmPinkyAnchor, 4),
      ...wristOutPinky.slice(1),
    ];
    outlinePts = [...thumbSeg, ...f1.slice(1), ...f2.slice(1), ...f3.slice(1), ...f4.slice(1), ...ulnarSeg.slice(1)];
    palmShadePts = [H(0.45, 0.56), H(1.36, 0.62), H(1.32, -0.64), H(0.42, -0.58)];
    innerDetailsXml = `
      ${inkStroke([H(0.90, 0.62), H(1.12, 0.06), H(1.06, -0.56)], { width: detailW * 0.9, opacity: 0.36, amp: 0.5, seed: seedBase + 16 })}
      ${inkStroke([H(0.44, 0.66), H(0.78, 0.80), H(1.08, 0.72)], { width: detailW * 0.85, opacity: 0.34, amp: 0.45, seed: seedBase + 17 })}
    `;
  } else if (effPose === 'point') {
    const thumbSeg = [
      ...wristInThumb,
      ...sampleCubic(palmThumbAnchor, H(0.72, 1.24), H(1.18, 1.38), H(1.44, 1.18), 5).slice(1),
      ...sampleCubic(H(1.44, 1.18), H(1.62, 1.04), H(1.54, 0.84), H(1.32, 0.78), 4).slice(1),
    ];
    const indexF = buildRoundedFinger(H, [1.32, 0.78], [2.90, 0.44], [1.64, 0.14], { widthBias: 0.38, samples: 5 });
    const midCurl = buildRoundedFinger(H, [1.64, 0.14], [1.96, -0.14], [1.54, -0.40], { widthBias: 0.42, samples: 4 });
    const ringCurl = buildRoundedFinger(H, [1.54, -0.40], [1.72, -0.62], [1.34, -0.82], { widthBias: 0.42, samples: 4 });
    const pinkyCurl = buildRoundedFinger(H, [1.34, -0.82], [1.44, -0.96], [0.98, -1.04], { widthBias: 0.42, samples: 3 });
    const ulnarSeg = [
      ...sampleCubic(H(0.98, -1.04), H(0.76, -1.02), H(0.54, -0.94), palmPinkyAnchor, 3),
      ...wristOutPinky.slice(1),
    ];
    outlinePts = [...thumbSeg, ...indexF.slice(1), ...midCurl.slice(1), ...ringCurl.slice(1), ...pinkyCurl.slice(1), ...ulnarSeg.slice(1)];
    palmShadePts = [H(0.96, 0.08), H(1.68, 0.06), H(1.48, -0.86), H(0.84, -0.82)];
    innerDetailsXml = `
      ${inkStroke([H(1.22, 0.18), H(1.64, 0.14)], { width: detailW, opacity: 0.56, amp: 0.45, seed: seedBase + 16 })}
      ${inkStroke([H(1.16, -0.34), H(1.52, -0.40)], { width: detailW, opacity: 0.54, amp: 0.45, seed: seedBase + 17 })}
      ${inkStroke([H(1.06, -0.74), H(1.34, -0.82)], { width: detailW, opacity: 0.50, amp: 0.45, seed: seedBase + 18 })}
      ${inkStroke([H(0.62, 0.72), H(1.14, 0.66)], { width: detailW * 0.9, opacity: 0.42, amp: 0.45, seed: seedBase + 19 })}
    `;
  } else if (effPose === 'pinch' || effPose === 'pinchBack') {
    // Delicate storybook O-pinch: index finger arcs smoothly to meet opposing thumb pad; 3 supporting fingers curl behind!
    // When effPose === 'pinchBack' (3-layer pinch with renderPinchThumbOverlay in front), omit the back-layer thumb so ZERO double-thumb edges ever appear!
    const radialPinchEdge =
      effPose === 'pinchBack'
        ? [
            ...wristInThumb,
            ...sampleCubic(palmThumbAnchor, H(0.95, 0.86), H(1.62, 0.78), H(2.24, 0.56), 5).slice(1),
          ]
        : [
            ...wristInThumb,
            ...sampleCubic(palmThumbAnchor, H(0.84, 1.32), H(1.56, 1.44), H(2.24, 0.56), 6).slice(1),
          ];
    const indexTip = buildRoundedFinger(H, [2.24, 0.56], [2.46, 0.22], [1.72, -0.10], { widthBias: 0.36, samples: 4 });
    const midCurl = buildRoundedFinger(H, [1.72, -0.10], [2.04, -0.36], [1.56, -0.56], { widthBias: 0.42, samples: 4 });
    const ringCurl = buildRoundedFinger(H, [1.56, -0.56], [1.76, -0.74], [1.32, -0.88], { widthBias: 0.42, samples: 3 });
    const pinkyCurl = buildRoundedFinger(H, [1.32, -0.88], [1.46, -1.00], [0.96, -1.04], { widthBias: 0.42, samples: 3 });
    const ulnarSeg = [
      ...sampleCubic(H(0.96, -1.04), H(0.74, -1.00), H(0.54, -0.92), palmPinkyAnchor, 3),
      ...wristOutPinky.slice(1),
    ];
    outlinePts = [...radialPinchEdge, ...indexTip.slice(1), ...midCurl.slice(1), ...ringCurl.slice(1), ...pinkyCurl.slice(1), ...ulnarSeg.slice(1)];
    palmShadePts = [H(0.80, 0.46), H(1.74, 0.20), H(1.50, -0.80), H(0.72, -0.72)];
    const thumbPinchCrease = sampleCubic(H(0.84, 0.72), H(1.32, 0.92), H(1.88, 0.78), H(2.20, 0.44), 5);
    innerDetailsXml = `
      ${effPose === 'pinch' ? inkStroke(thumbPinchCrease, { width: detailW * 1.1, opacity: 0.72, amp: 0.45, seed: seedBase + 16 }) : ''}
      ${inkStroke([H(1.38, -0.04), H(1.76, -0.12)], { width: detailW, opacity: 0.54, amp: 0.4, seed: seedBase + 17 })}
      ${inkStroke([H(1.22, -0.48), H(1.58, -0.56)], { width: detailW, opacity: 0.52, amp: 0.4, seed: seedBase + 18 })}
      ${inkStroke([H(1.06, -0.80), H(1.34, -0.88)], { width: detailW, opacity: 0.48, amp: 0.4, seed: seedBase + 19 })}
    `;
  } else if (effPose === 'claw') {
    // Arched chef's guiding claw hand: curved dorsal knuckles pressing down with tucked rounded fingertips!
    const thumbTuck = [
      ...wristInThumb,
      ...sampleCubic(palmThumbAnchor, H(0.68, 1.08), H(1.06, 1.14), H(1.36, 0.92), 5).slice(1),
    ];
    const k1 = buildRoundedFinger(H, [1.36, 0.92], [2.14, 0.64], [1.94, 0.28], { widthBias: 0.44, samples: 4 });
    const k2 = buildRoundedFinger(H, [1.94, 0.28], [2.22, 0.04], [1.90, -0.26], { widthBias: 0.44, samples: 4 });
    const k3 = buildRoundedFinger(H, [1.90, -0.26], [2.04, -0.52], [1.64, -0.76], { widthBias: 0.44, samples: 4 });
    const k4 = buildRoundedFinger(H, [1.64, -0.76], [1.72, -0.96], [1.10, -1.04], { widthBias: 0.44, samples: 3 });
    const ulnarSeg = [
      ...sampleCubic(H(1.10, -1.04), H(0.84, -1.02), H(0.58, -0.94), palmPinkyAnchor, 3),
      ...wristOutPinky.slice(1),
    ];
    outlinePts = [...thumbTuck, ...k1.slice(1), ...k2.slice(1), ...k3.slice(1), ...k4.slice(1), ...ulnarSeg.slice(1)];
    palmShadePts = [H(1.40, 0.80), H(2.10, 0.56), H(1.86, -0.82), H(1.26, -0.80)];
    innerDetailsXml = `
      ${inkStroke([H(1.42, 0.34), H(1.94, 0.28)], { width: detailW, opacity: 0.58, amp: 0.4, seed: seedBase + 16 })}
      ${inkStroke([H(1.38, -0.18), H(1.90, -0.26)], { width: detailW, opacity: 0.56, amp: 0.4, seed: seedBase + 17 })}
      ${inkStroke([H(1.24, -0.66), H(1.64, -0.76)], { width: detailW, opacity: 0.52, amp: 0.4, seed: seedBase + 18 })}
    `;
  } else if (effPose === 'flat') {
    // Graceful extended/resting hand (steadying shirt, cradling plate/photo, patting coat, clasping!)
    const thumbSeg = [
      ...wristInThumb,
      ...sampleCubic(palmThumbAnchor, H(0.74, 1.24), H(1.16, 1.38), H(1.46, 1.22), 5).slice(1),
      ...sampleCubic(H(1.46, 1.22), H(1.60, 1.06), H(1.46, 0.90), H(1.28, 0.84), 4).slice(1),
    ];
    const f1 = buildRoundedFinger(H, [1.28, 0.84], [2.58, 0.58], [1.72, 0.28], { widthBias: 0.40, samples: 4 });
    const f2 = buildRoundedFinger(H, [1.72, 0.28], [2.72, 0.08], [1.70, -0.18], { widthBias: 0.40, samples: 4 });
    const f3 = buildRoundedFinger(H, [1.70, -0.18], [2.48, -0.38], [1.54, -0.60], { widthBias: 0.40, samples: 4 });
    const f4 = buildRoundedFinger(H, [1.54, -0.60], [2.10, -0.78], [1.12, -1.00], { widthBias: 0.42, samples: 3 });
    const ulnarSeg = [
      ...sampleCubic(H(1.12, -1.00), H(0.84, -1.00), H(0.58, -0.92), palmPinkyAnchor, 3),
      ...wristOutPinky.slice(1),
    ];
    outlinePts = [...thumbSeg, ...f1.slice(1), ...f2.slice(1), ...f3.slice(1), ...f4.slice(1), ...ulnarSeg.slice(1)];
    palmShadePts = [H(0.60, 0.48), H(1.64, 0.44), H(1.52, -0.64), H(0.54, -0.58)];
    innerDetailsXml = `
      ${inkStroke([H(1.40, 0.32), H(1.88, 0.26)], { width: detailW, opacity: 0.54, amp: 0.4, seed: seedBase + 16 })}
      ${inkStroke([H(1.38, -0.16), H(1.86, -0.18)], { width: detailW, opacity: 0.54, amp: 0.4, seed: seedBase + 17 })}
      ${inkStroke([H(1.26, -0.56), H(1.68, -0.60)], { width: detailW, opacity: 0.48, amp: 0.4, seed: seedBase + 18 })}
    `;
  } else if (effPose === 'gripBack') {
    // CLEAN FINGERLESS PALM / BACK-OF-HAND CUSHION BEHIND A 3-LAYER GRIPPED HANDLE!
    // Smoothly retracts from open reaching fingers (g=0) -> compact rounded palm cushion (g=1) so ZERO double-fingers ever poke out behind renderGripFrontFingers!
    const g = gAmt;
    if (g < 0.25) {
      const pThumbTip = H(1.26, 1.48);
      const pThumbWeb = H(1.20, 0.94);
      const thumbSeg = [
        ...wristInThumb,
        ...sampleCubic(palmThumbAnchor, H(0.68, 1.32), H(1.04, 1.54), pThumbTip, 5).slice(1),
        ...sampleCubic(pThumbTip, H(1.44, 1.34), H(1.32, 1.10), pThumbWeb, 4).slice(1),
      ];
      const f1 = buildRoundedFinger(H, [1.20, 0.94], [2.46, 0.70], [1.58, 0.38], { widthBias: 0.40 });
      const f2 = buildRoundedFinger(H, [1.58, 0.38], [2.62, 0.14], [1.60, -0.12], { widthBias: 0.40 });
      const f3 = buildRoundedFinger(H, [1.60, -0.12], [2.40, -0.36], [1.46, -0.58], { widthBias: 0.40 });
      const f4 = buildRoundedFinger(H, [1.46, -0.58], [2.02, -0.82], [1.10, -1.02], { widthBias: 0.42 });
      const ulnarSeg = [
        ...sampleCubic(H(1.10, -1.02), H(0.82, -1.00), H(0.56, -0.92), palmPinkyAnchor, 3),
        ...wristOutPinky.slice(1),
      ];
      outlinePts = [...thumbSeg, ...f1.slice(1), ...f2.slice(1), ...f3.slice(1), ...f4.slice(1), ...ulnarSeg.slice(1)];
      palmShadePts = [H(0.50, 0.50), H(1.38, 0.50), H(1.30, -0.60), H(0.46, -0.56)];
    } else {
      const tClose = smoothstep(0.25, 0.65, g);
      const pDepth = lerp(1.88, 1.52, tClose);
      const pHalfW = lerp(1.02, 0.96, tClose);
      const backDome = [
        ...wristInThumb,
        ...sampleCubic(palmThumbAnchor, H(0.76, pHalfW * 1.06), H(1.24, pHalfW * 1.02), H(pDepth * 0.92, pHalfW * 0.64), 5).slice(1),
        ...sampleCubic(H(pDepth * 0.92, pHalfW * 0.64), H(pDepth * 1.05, pHalfW * 0.24), H(pDepth * 1.05, -pHalfW * 0.26), H(pDepth * 0.88, -pHalfW * 0.68), 6).slice(1),
        ...sampleCubic(H(pDepth * 0.88, -pHalfW * 0.68), H(1.18, -pHalfW * 1.00), H(0.74, -pHalfW * 0.96), palmPinkyAnchor, 5).slice(1),
        ...wristOutPinky.slice(1),
      ];
      outlinePts = backDome;
      palmShadePts = [H(0.56, 0.62), H(pDepth * 0.86, 0.52), H(pDepth * 0.82, -0.58), H(0.52, -0.56)];
    }
  } else if (effPose === 'grip') {
    // Cohesive single-layer curled grip (plate rim, coat collar, processor lid) with broad rounded finger pads & ONE continuous opposing thumb riding cleanly along the top edge (ZERO knuckle bump poking above thumb!)
    const g = gAmt;
    const radialBaseU = lerp(1.14, 1.06, g);
    const radialBaseV = lerp(0.82, 0.62, g);
    // Smooth radial palm edge tucked cleanly inside the single thumb's upper silhouette
    const radialPalmSeg = [
      ...wristInThumb,
      ...sampleCubic(palmThumbAnchor, H(0.66, lerp(0.88, 0.76, g)), H(0.92, lerp(0.86, 0.68, g)), H(radialBaseU, radialBaseV), 4).slice(1),
    ];
    const f1 = buildRoundedFinger(H, [radialBaseU, radialBaseV], [lerp(2.44, 1.88, g), lerp(0.58, 0.44, g)], [lerp(1.60, 1.52, g), lerp(0.28, 0.22, g)], { widthBias: 0.40, samples: 4 });
    const f2 = buildRoundedFinger(H, [lerp(1.60, 1.52, g), lerp(0.28, 0.22, g)], [lerp(2.64, 1.98, g), lerp(0.08, -0.02, g)], [lerp(1.62, 1.54, g), lerp(-0.18, -0.24, g)], { widthBias: 0.42, samples: 4 });
    const f3 = buildRoundedFinger(H, [lerp(1.62, 1.54, g), lerp(-0.18, -0.24, g)], [lerp(2.44, 1.88, g), lerp(-0.40, -0.46, g)], [lerp(1.48, 1.42, g), lerp(-0.62, -0.66, g)], { widthBias: 0.42, samples: 4 });
    const f4 = buildRoundedFinger(H, [lerp(1.48, 1.42, g), lerp(-0.62, -0.66, g)], [lerp(2.06, 1.66, g), lerp(-0.80, -0.84, g)], [lerp(1.10, 1.04, g), lerp(-1.02, -1.04, g)], { widthBias: 0.44, samples: 3 });
    const ulnarSeg = [
      ...sampleCubic(H(lerp(1.10, 1.04, g), lerp(-1.02, -1.04, g)), H(0.82, -1.02), H(0.58, -0.94), palmPinkyAnchor, 3),
      ...wristOutPinky.slice(1),
    ];
    outlinePts = [...radialPalmSeg, ...f1.slice(1), ...f2.slice(1), ...f3.slice(1), ...f4.slice(1), ...ulnarSeg.slice(1)];
    palmShadePts = [H(1.12, 0.62), H(lerp(2.02, 1.82, g), 0.46), H(lerp(1.86, 1.64, g), -0.84), H(1.06, -0.82)];
    innerDetailsXml = `
      ${inkStroke([H(lerp(1.36, 1.18, g), lerp(0.28, 0.22, g)), H(lerp(1.84, 1.78, g), lerp(0.26, 0.20, g))], { width: detailW, opacity: 0.60, amp: 0.4, seed: seedBase + 16 })}
      ${inkStroke([H(lerp(1.38, 1.18, g), lerp(-0.18, -0.24, g)), H(lerp(1.86, 1.82, g), lerp(-0.18, -0.24, g))], { width: detailW, opacity: 0.60, amp: 0.4, seed: seedBase + 17 })}
      ${inkStroke([H(lerp(1.24, 1.12, g), lerp(-0.60, -0.64, g)), H(lerp(1.68, 1.66, g), lerp(-0.62, -0.66, g))], { width: detailW, opacity: 0.56, amp: 0.4, seed: seedBase + 18 })}
    `;
    // ONE AND ONLY anatomical thumb riding smoothly along the top radial edge from open (g=0) -> across top of grip (g=1)!
    const tipU = lerp(1.28, 1.68, g);
    const tipV = lerp(1.38, 0.56, g);
    const tipTop = H(tipU - lerp(0.06, 0.05, g), tipV + lerp(0.11, 0.15, g));
    const tipApex = H(tipU + 0.05, tipV);
    const tipBot = H(tipU - lerp(0.02, 0.08, g), tipV - lerp(0.13, 0.15, g));
    const innerEnd = H(lerp(1.08, 0.84, g), lerp(0.80, 0.56, g));
    const tOuter = [
      ...sampleCubic(palmThumbAnchor, H(lerp(0.68, 0.88, g), lerp(1.26, 1.16, g)), H(lerp(1.02, 1.38, g), lerp(1.44, 0.98, g)), tipTop, 5),
      ...sampleCubic(tipTop, H(tipU + 0.04, tipV + lerp(0.08, 0.11, g)), tipApex, tipBot, 4).slice(1),
    ];
    const tInner = sampleCubic(
      tipBot,
      H(lerp(1.34, 1.46, g), lerp(1.12, 0.34, g)),
      H(lerp(1.20, 1.14, g), lerp(0.92, 0.44, g)),
      innerEnd,
      4
    );
    const tContour = [...tOuter, ...tInner.slice(1)];
    const tFillPoly = [...tContour, H(0.54, 0.62)];
    frontOverlayXml = `
      ${paperKnockout(tFillPoly, { fill: skin1, opacity: 0.97, amp: 0.25, seed: seedBase + 25 })}
      ${wetWash(tFillPoly, skin1, skin2, { opacity: 0.94, amp: 0.78, seed: seedBase + 26 })}
      ${inkStroke(tContour, { width: Math.max(1.5, strokeW * 0.92), amp: 0.58, seed: seedBase + 27, closed: false, boilHero: true })}
    `;
  } else {
    // 'relaxed': graceful, warm, plump 5-finger storybook hand!
    const thumbSeg = [
      ...wristInThumb,
      ...sampleCubic(palmThumbAnchor, H(0.66, 1.28), H(0.98, 1.50), H(1.22, 1.46), 5).slice(1),
      ...sampleCubic(H(1.22, 1.46), H(1.40, 1.34), H(1.30, 1.06), H(1.14, 0.90), 4).slice(1),
    ];
    const f1 = buildRoundedFinger(H, [1.14, 0.90], [2.52, 0.66], [1.60, 0.34], { widthBias: 0.40, samples: 4 });
    const f2 = buildRoundedFinger(H, [1.60, 0.34], [2.70, 0.14], [1.62, -0.14], { widthBias: 0.40, samples: 4 });
    const f3 = buildRoundedFinger(H, [1.62, -0.14], [2.48, -0.34], [1.48, -0.58], { widthBias: 0.40, samples: 4 });
    const f4 = buildRoundedFinger(H, [1.48, -0.58], [2.08, -0.78], [1.10, -1.00], { widthBias: 0.42, samples: 3 });
    const ulnarSeg = [
      ...sampleCubic(H(1.10, -1.00), H(0.82, -1.00), H(0.56, -0.92), palmPinkyAnchor, 3),
      ...wristOutPinky.slice(1),
    ];
    outlinePts = [...thumbSeg, ...f1.slice(1), ...f2.slice(1), ...f3.slice(1), ...f4.slice(1), ...ulnarSeg.slice(1)];
    palmShadePts = [H(0.55, 0.48), H(1.52, 0.46), H(1.44, -0.62), H(0.52, -0.58)];
    innerDetailsXml = `
      ${inkStroke([H(1.32, 0.36), H(1.72, 0.32)], { width: detailW, opacity: 0.50, amp: 0.4, seed: seedBase + 16 })}
      ${inkStroke([H(1.34, -0.12), H(1.74, -0.14)], { width: detailW, opacity: 0.50, amp: 0.4, seed: seedBase + 17 })}
      ${inkStroke([H(1.22, -0.54), H(1.58, -0.58)], { width: detailW, opacity: 0.44, amp: 0.4, seed: seedBase + 18 })}
      ${inkStroke([H(0.46, 0.62), H(0.86, 0.74), H(1.10, 0.68)], { width: detailW * 0.85, opacity: 0.34, amp: 0.4, seed: seedBase + 19 })}
    `;
  }

  // Fill polygon tucks smoothly back into the forearm/cuff along the TRUE forearm direction (ZERO step or gap!)
  const fillPoly = [wBackThumb, ...outlinePts, wBackPinky];
  // For bare forearms, keep paperKnockout past the wrist seam so a pale cream band NEVER cuts across bare skin!
  const knockPoly = bareWrist
    ? [H(0.22, 0.76), ...outlinePts.slice(3, -3), H(0.22, -0.74)]
    : fillPoly;
  const watchXml = showWatch ? renderWristWatch(art, wrist, fu, wR * 1.05, seedBase) : '';

  return `
    <g>
      ${paperKnockout(knockPoly, { amp: 0.55, seed: seedBase + 9 })}
      ${wetWash(fillPoly, skin1, skin2, { opacity: 0.92, amp: 1.15, seed: seedBase + 10 })}
      ${palmShadePts ? washShape(palmShadePts, skin2, { opacity: 0.28, amp: 1.4, seed: seedBase + 11, filter: 'url(#wcSoft)' }) : ''}
      ${inkStroke(outlinePts, { width: strokeW, amp: 0.80, seed: seedBase + 12, closed: false, boilHero: true })}
      ${wristCreaseXml}
      ${innerDetailsXml}
      ${frontOverlayXml}
      ${watchXml}
    </g>
  `;
}

/**
 * 3-Layer Cohesive Anatomical Gripped-Handle Front Finger Wrap!
 * Draws ONE unified, softly rounded curled-finger cluster hugging tightly around a handle
 * (shared dividing creases + smooth knuckle arch + broad soft finger pads — NEVER detached pointy capsules!)
 * plus an optional seamlessly connected opposing thumb ('alongHandle' or 'acrossTop').
 */
export function renderGripFrontFingers(
  art,
  gripCenter,
  handleAxisU,
  fingerDirN,
  handR,
  skin1,
  skin2,
  seedBase,
  {
    gripAmt = 1.0,
    fingerCount = 4,
    spanScale = 1.84,
    wrapLen = 0.98,
    indexSideSign = -1,
    showThumb = false,
    thumbSideSign = -1,
    thumbOppSign = -1,
    thumbMode = 'acrossTop', // 'acrossTop' | 'alongHandle'
    thumbAlongSign = null,
  } = {}
) {
  const g = clamp01(gripAmt);
  if (g < 0.08) return '';
  const { paperKnockout, wetWash, washShape, inkStroke } = art;
  const hLen = Math.hypot(handleAxisU[0], handleAxisU[1]) || 1;
  const ux = handleAxisU[0] / hLen;
  const uy = handleAxisU[1] / hLen;
  const nLen = Math.hypot(fingerDirN[0], fingerDirN[1]) || 1;
  const nx = fingerDirN[0] / nLen;
  const ny = fingerDirN[1] / nLen;

  const G = (along, normal) => [
    gripCenter[0] + ux * along + nx * normal,
    gripCenter[1] + uy * along + ny * normal,
  ];

  const totalSpan = handR * spanScale;
  const halfSpan = totalSpan * 0.5;
  const fW = totalSpan / fingerCount;
  const baseLen = handR * wrapLen * lerp(0.58, 1.0, g);
  const backD = baseLen * 0.44;
  const strokeW = Math.max(1.55, Math.min(2.25, handR * 0.088));

  const rawProfile =
    fingerCount === 4
      ? [0.97, 1.04, 0.98, 0.85]
      : fingerCount === 3
        ? [0.98, 1.04, 0.92]
        : Array.from({ length: fingerCount }, () => 1.0);
  const profile = indexSideSign < 0 ? rawProfile : [...rawProfile].reverse();

  // Build ONE cohesive continuous outer silhouette:
  // 1. Gently arched dorsal knuckle ridge across the back (-backD)
  const knuckleTop = sampleCubic(
    G(-halfSpan * 0.96, -backD * 0.72),
    G(-halfSpan * 0.45, -backD * 1.10),
    G(halfSpan * 0.45, -backD * 1.10),
    G(halfSpan * 0.96, -backD * 0.72),
    8
  );

  // 2. Right outer edge curving softly down into the last finger pad
  const lastPadD = baseLen * 0.56 * profile[fingerCount - 1];
  const rightSide = sampleCubic(
    G(halfSpan * 0.96, -backD * 0.72),
    G(halfSpan * 1.04, -backD * 0.10),
    G(halfSpan * 1.03, lastPadD * 0.62),
    G(halfSpan - fW * 0.22, lastPadD),
    4
  );

  // 3. Soft, broad, gently cushioned fingertip pads across all fingers (going right -> left)
  const tipsEdge = [];
  const creasesXml = [];
  for (let i = fingerCount - 1; i >= 0; i--) {
    const xL = -halfSpan + i * fW;
    const xR = xL + fW;
    const xMid = (xL + xR) * 0.5;
    const padD = baseLen * 0.56 * profile[i];

    // Broad softly rounded finger cushion (NO pointy V apex!)
    const padStart = G(xR - fW * 0.22, padD);
    const padEnd = G(xL + fW * 0.22, padD);
    const padCurve = sampleCubic(
      padStart,
      G(xMid + fW * 0.18, padD + baseLen * 0.045),
      G(xMid - fW * 0.18, padD + baseLen * 0.045),
      padEnd,
      4
    );
    if (tipsEdge.length === 0) tipsEdge.push(...padCurve);
    else tipsEdge.push(...padCurve.slice(1));

    if (i > 0) {
      const nextPadD = baseLen * 0.56 * profile[i - 1];
      const cleftD = Math.min(padD, nextPadD) - baseLen * 0.14;
      const cleftPt = G(xL, cleftD);
      // Gentle U-notch between adjacent snugly packed fingers
      const notchIn = sampleCubic(padEnd, G(xL + fW * 0.05, padD - baseLen * 0.02), G(xL + fW * 0.02, cleftD + baseLen * 0.05), cleftPt, 3);
      const notchOut = sampleCubic(cleftPt, G(xL - fW * 0.02, cleftD + baseLen * 0.05), G(xL - fW * 0.05, nextPadD - baseLen * 0.02), G(xL - fW * 0.22, nextPadD), 3);
      tipsEdge.push(...notchIn.slice(1), ...notchOut.slice(1));

      // Delicate tapered dividing crease running 70% back toward knuckle ridge!
      const creaseEnd = G(xL, -backD * 0.54);
      const creaseMid = G(xL + (i - fingerCount * 0.5) * 0.8, lerp(cleftD, -backD * 0.54, 0.52));
      creasesXml.push(
        inkStroke([cleftPt, creaseMid, creaseEnd], {
          width: Math.max(1.2, strokeW * 0.76),
          opacity: 0.78,
          amp: 0.35,
          seed: seedBase + 10 + i * 5,
        })
      );
    }
  }

  // 4. Left outer edge curving softly back up to knuckle ridge
  const firstPadD = baseLen * 0.56 * profile[0];
  const leftSide = sampleCubic(
    G(-halfSpan + fW * 0.22, firstPadD),
    G(-halfSpan * 1.03, firstPadD * 0.62),
    G(-halfSpan * 1.04, -backD * 0.10),
    G(-halfSpan * 0.96, -backD * 0.72),
    4
  );

  const clusterPoly = [...knuckleTop, ...rightSide.slice(1), ...tipsEdge.slice(1), ...leftSide.slice(1)];
  const undersideShade = [
    G(-halfSpan * 0.88, baseLen * 0.14),
    G(halfSpan * 0.88, baseLen * 0.14),
    G(halfSpan * 0.84, baseLen * 0.52),
    G(-halfSpan * 0.84, baseLen * 0.52),
  ];

  let thumbXml = '';
  if (showThumb && g > 0.28) {
    const tW = handR * 0.36;
    if (thumbMode === 'alongHandle') {
      // Natural chef's-grip thumb pressing smoothly forward along the top spine of the handle!
      const alongDir = thumbAlongSign ?? -thumbSideSign;
      const tRoot = G(thumbSideSign * halfSpan * 0.76, thumbOppSign * backD * 0.95);
      const tMid = G(thumbSideSign * halfSpan * 0.76 + alongDir * (totalSpan * 0.42), thumbOppSign * backD * 1.04);
      const tTip = G(thumbSideSign * halfSpan * 0.76 + alongDir * (totalSpan * 0.86), thumbOppSign * backD * 0.36);
      const tOutA = [tRoot[0] + nx * (thumbOppSign * tW * 0.95), tRoot[1] + ny * (thumbOppSign * tW * 0.95)];
      const tInA = [tRoot[0] - nx * (thumbOppSign * tW * 0.75), tRoot[1] - ny * (thumbOppSign * tW * 0.75)];
      const tPoly = [
        tOutA,
        ...sampleCubic(
          tOutA,
          [tMid[0] + nx * (thumbOppSign * tW * 0.98), tMid[1] + ny * (thumbOppSign * tW * 0.98)],
          [tTip[0] - ux * (alongDir * tW * 0.35) + nx * (thumbOppSign * tW * 0.88), tTip[1] - uy * (alongDir * tW * 0.35) + ny * (thumbOppSign * tW * 0.88)],
          [tTip[0] + ux * (alongDir * tW * 0.35), tTip[1] + uy * (alongDir * tW * 0.35)],
          5
        ).slice(1),
        ...sampleCubic(
          [tTip[0] + ux * (alongDir * tW * 0.35), tTip[1] + uy * (alongDir * tW * 0.35)],
          [tTip[0] - ux * (alongDir * tW * 0.30) - nx * (thumbOppSign * tW * 0.82), tTip[1] - uy * (alongDir * tW * 0.30) - ny * (thumbOppSign * tW * 0.82)],
          [tMid[0] - nx * (thumbOppSign * tW * 0.78), tMid[1] - ny * (thumbOppSign * tW * 0.78)],
          tInA,
          5
        ).slice(1),
      ];
      thumbXml = `
        <g>
          ${paperKnockout(tPoly, { fill: skin1, opacity: 0.97, amp: 0.25, seed: seedBase + 40 })}
          ${wetWash(tPoly, skin1, skin2, { opacity: 0.94, amp: 0.75, seed: seedBase + 41 })}
          ${inkStroke(tPoly, { width: strokeW, amp: 0.5, seed: seedBase + 42, closed: false, boilHero: true })}
        </g>
      `;
    } else {
      // Natural cylinder/power-grip thumb curving cleanly from index/wrist side across the top edge of the handle!
      const tRoot = G(thumbSideSign * halfSpan * 0.88, thumbOppSign * backD * 0.92);
      const tTip = G(thumbSideSign * halfSpan * 0.06, thumbOppSign * backD * 0.16);
      const tDx = tTip[0] - tRoot[0];
      const tDy = tTip[1] - tRoot[1];
      const tL = Math.hypot(tDx, tDy) || 1;
      const tUx = tDx / tL;
      const tUy = tDy / tL;
      const tNx = -tUy;
      const tNy = tUx;
      const tPoly = [
        [tRoot[0] + tNx * tW * 1.05, tRoot[1] + tNy * tW * 1.05],
        ...sampleCubic(
          [tRoot[0] + tNx * tW * 1.05, tRoot[1] + tNy * tW * 1.05],
          [tRoot[0] + tDx * 0.52 + tNx * tW * 1.02, tRoot[1] + tDy * 0.52 + tNy * tW * 1.02],
          [tTip[0] - tUx * tW * 0.22 + tNx * tW * 0.88, tTip[1] - tUy * tW * 0.22 + tNy * tW * 0.88],
          [tTip[0] + tUx * tW * 0.36, tTip[1] + tUy * tW * 0.36],
          4
        ).slice(1),
        ...sampleCubic(
          [tTip[0] + tUx * tW * 0.36, tTip[1] + tUy * tW * 0.36],
          [tTip[0] - tUx * tW * 0.22 - tNx * tW * 0.88, tTip[1] - tUy * tW * 0.22 - tNy * tW * 0.88],
          [tRoot[0] + tDx * 0.52 - tNx * tW * 1.00, tRoot[1] + tDy * 0.52 - tNy * tW * 1.00],
          [tRoot[0] - tNx * tW * 1.00, tRoot[1] - tNy * tW * 1.00],
          4
        ).slice(1),
      ];
      thumbXml = `
        <g>
          ${paperKnockout(tPoly, { fill: skin1, opacity: 0.97, amp: 0.25, seed: seedBase + 40 })}
          ${wetWash(tPoly, skin1, skin2, { opacity: 0.94, amp: 0.75, seed: seedBase + 41 })}
          ${inkStroke(tPoly, { width: strokeW, amp: 0.5, seed: seedBase + 42, closed: false, boilHero: true })}
        </g>
      `;
    }
  }

  return `
    <g opacity="${smoothstep(0.08, 0.30, g).toFixed(2)}">
      ${paperKnockout(clusterPoly, { fill: skin1, opacity: 0.97, amp: 0.25, seed: seedBase })}
      ${wetWash(clusterPoly, skin1, skin2, { opacity: 0.94, amp: 0.85, seed: seedBase + 1 })}
      ${washShape(undersideShade, skin2, { opacity: 0.24, amp: 1.0, seed: seedBase + 2, filter: 'url(#wcSoft)' })}
      ${inkStroke(clusterPoly, { width: strokeW, amp: 0.62, seed: seedBase + 3, closed: true, boilHero: true })}
      ${creasesXml.join('')}
      ${thumbXml}
    </g>
  `;
}

/**
 * Draws ONLY the front-layered pinching thumb over a small held prop
 * (wooden matchstick, brass deadbolt thumb-turn, padlock shackle)
 * using the exact same carpal wrist-joint basis as renderStorybookHand!
 */
export function renderPinchThumbOverlay(
  art,
  wrist,
  dirU,
  handR,
  skin1,
  skin2,
  seedBase,
  { thumbSide = -1, wristAngle = 0, wristHalfW = null } = {}
) {
  const { paperKnockout, wetWash, inkStroke } = art;
  const { H } = computeHandBasis(wrist, dirU, handR, { thumbSide, wristAngle, wristHalfW });
  const strokeW = Math.max(1.5, Math.min(2.2, handR * 0.092));
  const thumbPoly = [
    ...sampleCubic(H(0.34, 0.86), H(0.84, 1.32), H(1.56, 1.44), H(2.24, 0.56), 6),
    ...sampleCubic(H(2.24, 0.56), H(2.36, 0.34), H(2.08, 0.14), H(1.78, 0.32), 4).slice(1),
    ...sampleCubic(H(1.78, 0.32), H(1.28, 0.56), H(0.76, 0.64), H(0.34, 0.86), 5).slice(1),
  ];
  return `
    <g>
      ${paperKnockout(thumbPoly, { fill: skin1, opacity: 0.97, amp: 0.3, seed: seedBase })}
      ${wetWash(thumbPoly, skin1, skin2, { opacity: 0.95, amp: 0.80, seed: seedBase + 1 })}
      ${inkStroke(thumbPoly.slice(0, -4), { width: strokeW, amp: 0.60, seed: seedBase + 2, closed: false, boilHero: true })}
    </g>
  `;
}

export function renderCurlingSteam(art, basePt, f30, strength, count = 5, risePx = 220, seedBase = 940) {
  if (strength <= 0.02) return '';
  const { boil, washShape, inkStroke } = art;
  const puffs = [];
  for (let k = 0; k < count; k++) {
    const cyc = ((f30 * 0.022 + k * (1 / count)) % 1 + 1) % 1;
    const sx = basePt[0] + (k - (count - 1) * 0.5) * 20 + Math.sin(cyc * 5.2 + k * 1.7) * 22;
    const sy = basePt[1] - cyc * risePx;
    const rad = 20 + cyc * 38;
    const op = (strength * Math.sin(cyc * Math.PI) * 0.72).toFixed(2);
    const curlPts = sampleCubic([sx - 7, sy + 30], [sx - 24, sy + 10], [sx + 24, sy - 14], [sx + 6, sy - 38], 7);
    puffs.push(
      `<g opacity="${op}">
        ${washShape(sampleEllipse(sx, sy, rad * 1.2, rad * 0.86, 12), '#FFFDF8', { opacity: 0.78, amp: 5, seed: seedBase + k * 13 + boil, filter: 'url(#wcSoft)' })}
        ${inkStroke(curlPts, { width: 1.5, amp: 1.1, color: '#786C5E', opacity: 0.42, seed: seedBase + 40 + k * 17 + boil })}
      </g>`
    );
  }
  return `<g>${puffs.join('')}</g>`;
}

// ---------------------------------------------------------------------------
// Organic Hand-Animated Storybook Candle Fire (12 fps Richard Williams S-Curve Wave)
// ---------------------------------------------------------------------------
export function candleFlickerValue(f30, seed = 600) {
  const t = f30 / 30;
  const ph1 = t * (3.6 + (seed % 7) * 0.12) + seed * 1.37;
  const ph2 = t * (7.2 + (seed % 5) * 0.18) + seed * 2.91;
  const draftSwell = Math.pow(0.5 + 0.5 * Math.sin(t * 2.15 + seed * 0.93), 2.6);
  // Returns smooth luminance multiplier around 0.90 .. 1.14
  return 0.96 + 0.055 * Math.sin(ph1 + 0.5) + 0.035 * Math.sin(ph2 - 0.4) + 0.10 * draftSwell;
}

/**
 * Translucent warm subsurface wax glow + subtle melted concave top rim on lit taper candles.
 */
export function renderLitWaxCrown(art, waxTopPt, waxHalfW, f30, seed = 600, intensity = 1) {
  const k = clamp01(intensity);
  if (k <= 0.01) return '';
  const { inkStroke } = art;
  const [wx, wy] = waxTopPt;
  const lum = candleFlickerValue(f30, seed);
  const glowH = Math.max(14, waxHalfW * 1.65) * (0.94 + 0.08 * lum);
  const rimRy = Math.max(2.2, waxHalfW * 0.22);
  const topW = Math.max(4, waxHalfW - 0.8);
  return `
    <g opacity="${k.toFixed(2)}">
      <!-- Warm honey-ivory subsurface glow inside upper candle wax -->
      <rect x="${(wx - topW).toFixed(1)}" y="${(wy - 0.5).toFixed(1)}" width="${(topW * 2).toFixed(1)}" height="${glowH.toFixed(1)}" rx="2" fill="url(#waxSubsurfaceGrad)" opacity="${Math.min(0.95, 0.78 * lum).toFixed(2)}" />
      <!-- Subtle melted concave wax pool rim at top of taper -->
      <ellipse cx="${wx.toFixed(1)}" cy="${(wy + 0.4).toFixed(1)}" rx="${(topW * 0.96).toFixed(1)}" ry="${rimRy.toFixed(1)}" fill="#FFF6CF" fill-opacity="0.88" />
      <ellipse cx="${wx.toFixed(1)}" cy="${(wy + 0.5).toFixed(1)}" rx="${(topW * 0.58).toFixed(1)}" ry="${(rimRy * 0.58).toFixed(1)}" fill="#FCD36B" fill-opacity="0.52" />
      ${inkStroke(sampleEllipse(wx, wy + 0.4, topW * 0.96, rimRy, 12, 0, Math.PI), { width: 1.15, color: '#9A6F38', opacity: 0.44, amp: 0.35, seed: seed + 91 })}
    </g>
  `;
}

function buildCandleFlameCurve(bx, by, h, w, dx1, dx2, dx3, asym) {
  const cupDip = Math.max(3.0, h * 0.095);
  const wL = Math.max(1.2, w * (1 - asym));
  const wR = Math.max(1.2, w * (1 + asym));
  const m1x = bx + dx1;
  const m1y = by - h * 0.28;
  const B = [bx, by + cupDip];
  const BL = [m1x - wL, m1y];
  const BR = [m1x + wR, m1y];
  const T = [bx + dx3, by - h];

  const bL_c1 = [bx - wL * 0.66, by + cupDip];
  const bL_c2 = [BL[0] - wL * 0.04, by - h * 0.07];
  const uL_c1 = [BL[0] + (dx2 - dx1) * 0.22 + wL * 0.04, m1y - h * 0.22];
  const uL_c2 = [bx + dx2 - w * 0.30, by - h * 0.72];

  const uR_c1 = [bx + dx2 + w * 0.30, by - h * 0.72];
  const uR_c2 = [BR[0] + (dx2 - dx1) * 0.22 - wR * 0.04, m1y - h * 0.22];
  const bR_c1 = [BR[0] + wR * 0.04, by - h * 0.07];
  const bR_c2 = [bx + wR * 0.66, by + cupDip];

  const pt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const d =
    `M ${pt(B)} ` +
    `C ${pt(bL_c1)} ${pt(bL_c2)} ${pt(BL)} ` +
    `C ${pt(uL_c1)} ${pt(uL_c2)} ${pt(T)} ` +
    `C ${pt(uR_c1)} ${pt(uR_c2)} ${pt(BR)} ` +
    `C ${pt(bR_c1)} ${pt(bR_c2)} ${pt(B)} Z`;

  const outlinePts = [
    ...sampleCubic(B, bL_c1, bL_c2, BL, 4),
    ...sampleCubic(BL, uL_c1, uL_c2, T, 6).slice(1),
    ...sampleCubic(T, uR_c1, uR_c2, BR, 6).slice(1),
    ...sampleCubic(BR, bR_c1, bR_c2, B, 4).slice(1),
  ];

  return { d, outlinePts, tip: T, belly: [m1x, m1y] };
}

export function renderCandleFlame(
  art,
  basePt,
  f30,
  scale = 1,
  seed = 600,
  {
    showWatercolorHalo = true,
    leanX = 0,
    agitation = 0,
    ignitionAge = 99,
    isMatch = false,
    flare = 0,
    blowOut = 0,
    drawWick = false,
    waxTopPt = null,
  } = {}
) {
  if (scale <= 0.01) return '';
  const { washShape, inkStroke } = art;
  const [bx, by] = basePt;
  const t = f30 / 30;

  // 1. Smooth organic ignition envelope (catch spark -> upward bloom overshoot -> serene settle!)
  let heightEnv = 1;
  let widthEnv = 1;
  let ignitionAgitation = 0;
  let ignitionSpark = 0;
  if (ignitionAge < 0.50) {
    const catchT = clamp01(ignitionAge / 0.45);
    if (catchT <= 0.001) return '';
    const overshoot = Math.sin(clamp01((catchT - 0.10) / 0.78) * Math.PI);
    heightEnv = smoothstep(0.0, 0.28, catchT) * (1 + 0.26 * overshoot);
    widthEnv = smoothstep(0.0, 0.22, catchT) * (1 + 0.16 * Math.sin(catchT * Math.PI));
    ignitionAgitation = (1 - smoothstep(0.18, 0.95, catchT)) * 0.85;
    ignitionSpark = (1 - smoothstep(0.04, 0.36, catchT)) * smoothstep(0.0, 0.06, catchT);
  }

  // 2. Multi-harmonic 12 fps Richard Williams upward-traveling fire wave (base -> belly -> waist -> tip phase lag!)
  const ph1 = t * (4.3 + (seed % 7) * 0.14) + seed * 1.37;
  const ph2 = t * (8.4 + (seed % 5) * 0.22) + seed * 2.91;
  const ph3 = t * (12.6 + (seed % 3) * 0.35) + seed * 4.13;
  const roomDraft = Math.sin(t * 1.85 + 0.8) * 0.55 + Math.sin(t * 0.78 + 2.1) * 0.45;
  const draftSwell = Math.pow(0.5 + 0.5 * Math.sin(t * 2.35 + seed * 0.93), 2.3);

  const waveAt = (lag) =>
    0.44 * Math.sin(ph1 - lag * 0.62) +
    0.40 * Math.sin(ph2 - lag * 1.32) +
    0.18 * Math.sin(ph3 - lag * 2.05);

  const ag = 1 + agitation * 1.15 + ignitionAgitation * 0.95 + flare * 0.85 + blowOut * 1.45;
  const swayScale = scale * (isMatch ? 11.2 : 10.6) * ag;

  // Blow-out pushes the flame strongly sideways while keeping its base LOCKED to the wick/match head!
  const effLeanX = leanX - blowOut * 28 * scale;

  const dx1 = effLeanX * 0.22 + roomDraft * 1.3 * scale + waveAt(0.20) * swayScale * 0.28;
  const dx2 = effLeanX * 0.66 + roomDraft * 2.9 * scale + waveAt(1.30) * swayScale * 0.82;
  const dx3 =
    effLeanX * 1.18 +
    roomDraft * 4.6 * scale +
    waveAt(2.55) * swayScale * 1.48 +
    Math.sin(ph3 - 2.8) * 2.8 * scale * ag;

  // Volume-conserving squash & stretch (taller flame pulls slightly sleeker; shorter flame plumps slightly!)
  const hBase = (isMatch ? 44 : 53) * scale;
  const wBase = (isMatch ? 12.2 : 13.0) * scale;
  const stretch =
    (0.91 +
      0.095 * Math.sin(ph1 + 0.6) +
      0.075 * Math.sin(ph2 - 0.5) +
      0.19 * draftSwell +
      flare * 0.32 +
      blowOut * 0.14) *
    heightEnv;
  const plump =
    (1 / Math.sqrt(Math.max(0.62, stretch))) *
    (1 + 0.055 * Math.cos(ph2 + 0.3) + flare * 0.16) *
    widthEnv *
    (1 - blowOut * 0.42);

  // Bend height down smoothly along a circular arc when strongly deflected by breath/motion
  const bendDist = Math.abs(effLeanX) + Math.abs(dx3) * 0.32;
  const arcDrop = Math.min(0.46, (bendDist / Math.max(18, hBase)) * 0.38);
  const h = Math.max(4, hBase * stretch * (1 - arcDrop));
  const w = Math.max(1.8, wBase * plump);

  // Aerodynamic asymmetry: windward wall pulls slightly sleek, leeward belly swells gently
  const asym = Math.max(-0.22, Math.min(0.22, waveAt(0.55) * 0.17 * ag + effLeanX / Math.max(40, hBase * 2.6)));

  const lum = (0.94 + 0.065 * Math.sin(ph1 + 0.5) + 0.045 * Math.sin(ph2 - 0.4) + 0.12 * draftSwell + flare * 0.35) *
    clamp01(heightEnv) *
    (1 - blowOut * 0.40);

  // 3. Nested organic flame layers (luminous tangerine outer rim -> tall radiant gold heart -> incandescent core -> subtle blue base!)
  const outer = buildCandleFlameCurve(bx, by, h, w, dx1, dx2, dx3, asym);

  // Tall golden heart rises almost all the way to the dancing tip, leaving a slender glowing orange-amber rim!
  const midDx1 = dx1 * 0.90 + waveAt(0.45) * swayScale * 0.07;
  const midDx2 = dx2 * 0.88 + waveAt(1.50) * swayScale * 0.10;
  const midDx3 = dx3 * 0.85 + waveAt(2.70) * swayScale * 0.12;
  const mid = buildCandleFlameCurve(bx, by - h * 0.035, h * 0.86, w * 0.80, midDx1, midDx2, midDx3, asym * 0.74);

  // Incandescent warm-white core sits snugly in the lower-mid heart
  const core = buildCandleFlameCurve(
    bx + dx1 * 0.16,
    by - h * 0.09,
    h * 0.56,
    w * 0.52,
    dx1 * 0.64,
    dx2 * 0.56,
    dx3 * 0.48,
    asym * 0.48
  );

  // Translucent sapphire-blue combustion base cupping the lower belly around the wick
  const blueBase = buildCandleFlameCurve(
    bx,
    by + Math.max(0.5, h * 0.015),
    h * 0.24,
    w * 0.86,
    dx1 * 0.38,
    dx1 * 0.22,
    dx1 * 0.14,
    asym * 0.3
  );

  // 4. Luminous breathing glow halos (smooth radial falloff — ZERO blotchy opaque ring washing out roses!)
  const haloCx = bx + dx1 * 0.55 + dx2 * 0.15;
  const haloCy = by - h * 0.38;
  const outerHaloR = (isMatch ? 115 : 158) * scale * (0.94 + 0.09 * lum);
  const coreHaloR = (isMatch ? 54 : 68) * scale * (0.94 + 0.08 * lum);
  const wcHaloR = (isMatch ? 72 : 92) * scale * (0.95 + 0.07 * lum);

  // 5. Optional curved charred cotton wick + molten glowing ember tip emerging cleanly from wax top!
  let wickXml = '';
  if (drawWick) {
    const [wx0, wy0] = waxTopPt || [bx, by + 7 * scale];
    const wickLean = -Math.sign(dx1 || 1) * Math.min(2.2 * scale, Math.abs(dx1) * 0.25 + 1.2 * scale);
    const wickTip = [bx + wickLean * 0.65, by - h * 0.11];
    const wickPts = sampleCubic(
      [wx0, wy0 + 0.5],
      [wx0 + wickLean * 0.15, lerp(wy0, wickTip[1], 0.42)],
      [bx + wickLean * 0.55, lerp(wy0, wickTip[1], 0.78)],
      wickTip,
      6
    );
    const emberR = Math.max(1.4, 2.0 * scale);
    wickXml = `
      ${inkStroke(wickPts, { width: Math.max(1.5, 1.85 * scale), color: '#2B1F18', opacity: 0.92, amp: 0.25, seed: seed + 61 })}
      <circle cx="${wickTip[0].toFixed(1)}" cy="${wickTip[1].toFixed(1)}" r="${(emberR * 1.45).toFixed(1)}" fill="#F97316" fill-opacity="0.72" />
      <circle cx="${wickTip[0].toFixed(1)}" cy="${wickTip[1].toFixed(1)}" r="${(emberR * 0.78).toFixed(1)}" fill="#FEF08A" fill-opacity="0.96" />
    `;
  }

  // 6. Sculpted detached golden-amber flame wisp / catch spark ONLY during genuine bursts (strike, ignition catch, blow-out!)
  let wispXml = '';
  if (blowOut > 0.28 || flare > 0.18 || ignitionSpark > 0.12) {
    const burst = Math.max(blowOut, flare, ignitionSpark);
    const dirX = blowOut > 0.28 ? -1 : Math.sign(dx3 || 1);
    const wispDist = (8 + burst * 18) * scale;
    const wX = outer.tip[0] + dirX * wispDist * (blowOut > 0.28 ? 0.95 : 0.35) + Math.sin(ph3) * 2.5 * scale;
    const wY = outer.tip[1] - (4 + (1 - blowOut * 0.6) * 12 * burst) * scale;
    const wR = Math.max(1.8, (4.2 - burst * 1.4) * scale);
    const wH = Math.max(4.5, (11.5 - burst * 3.5) * scale);
    const wCurve = buildCandleFlameCurve(wX, wY + wH * 0.45, wH, wR, dirX * 1.5 * scale, dirX * 3.2 * scale, dirX * 4.5 * scale, 0);
    const wOp = Math.min(0.88, burst * 0.92);
    wispXml = `
      <g opacity="${wOp.toFixed(2)}">
        <path d="${wCurve.d}" fill="#F97316" fill-opacity="0.82" />
        <ellipse cx="${wX.toFixed(1)}" cy="${(wY + wH * 0.12).toFixed(1)}" rx="${(wR * 0.56).toFixed(1)}" ry="${(wH * 0.24).toFixed(1)}" fill="#FEF08A" />
      </g>
    `;
    if (flare > 0.20 || ignitionSpark > 0.18) {
      // 2 tiny golden ignition sparks rising off the sulfur/wick catch!
      const spA = Math.max(flare, ignitionSpark);
      const s1x = bx - 9 * scale - spA * 10 * scale;
      const s1y = by - h * 0.85 - spA * 14 * scale;
      const s2x = bx + 8 * scale + spA * 11 * scale;
      const s2y = by - h * 0.68 - spA * 18 * scale;
      wispXml += `
        <circle cx="${s1x.toFixed(1)}" cy="${s1y.toFixed(1)}" r="${(2.1 * scale).toFixed(1)}" fill="#FDE047" fill-opacity="${(0.85 * spA).toFixed(2)}" />
        <circle cx="${s2x.toFixed(1)}" cy="${s2y.toFixed(1)}" r="${(1.7 * scale).toFixed(1)}" fill="#FB923C" fill-opacity="${(0.80 * spA).toFixed(2)}" />
      `;
    }
  }

  // Delicate warm golden-amber hand-inked storybook contour (luminous & airy — NEVER a dark cage!)
  const contourW = Math.max(0.75, Math.min(1.15, 0.90 * scale));
  const haloOpacity = clamp01(0.82 * lum);

  return `
    <g>
      <!-- 1. Luminous breathing candlelight aura (smooth radial falloff + delicate translucent watercolor bloom) -->
      <circle cx="${haloCx.toFixed(1)}" cy="${haloCy.toFixed(1)}" r="${outerHaloR.toFixed(1)}" fill="url(#candleGlowOuter)" opacity="${haloOpacity.toFixed(2)}" />
      ${showWatercolorHalo ? washShape(sampleEllipse(haloCx, haloCy + 4 * scale, wcHaloR, wcHaloR * 0.96, 18), '#F7C968', { opacity: (0.17 * lum).toFixed(2), amp: 7.5, seed: seed + 1, filter: 'url(#wcSoft)' }) : ''}
      <circle cx="${haloCx.toFixed(1)}" cy="${(by - h * 0.34).toFixed(1)}" r="${coreHaloR.toFixed(1)}" fill="url(#candleCoreGlow)" opacity="${Math.min(0.95, 0.85 * lum).toFixed(2)}" />

      <!-- 2. Tight fiery orange-amber heat bloom hugging the curved flame body -->
      <path d="${outer.d}" fill="#FB923C" fill-opacity="${(0.38 * clamp01(lum)).toFixed(2)}" filter="url(#flameHeatBlur)" />

      <!-- 3. Organic hand-animated curved flame layers (amber-orange rim -> tall golden heart -> incandescent core) -->
      <path d="${outer.d}" fill="url(#candleFlameOuterGrad)" fill-opacity="0.96" />
      <path d="${mid.d}" fill="url(#candleFlameMidGrad)" fill-opacity="0.95" />
      <path d="${core.d}" fill="url(#candleFlameCoreGrad)" fill-opacity="0.94" />

      <!-- 4. Translucent sapphire-blue combustion cup at base + curved charred wick & ember -->
      <path d="${blueBase.d}" fill="url(#candleBlueBaseGrad)" fill-opacity="${isMatch ? (0.30 * (1 - flare * 0.7)).toFixed(2) : '0.58'}" />
      ${wickXml}

      <!-- 5. Delicate warm amber hand-inked storybook flame contour + optional burst wisp -->
      ${inkStroke(outer.outlinePts, { width: contourW, color: '#B45309', opacity: 0.28, amp: 0.50, seed: seed + 7, closed: true, boilHero: true })}
      ${wispXml}
    </g>
  `;
}
