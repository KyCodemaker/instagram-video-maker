import React, { useMemo } from "react";
import * as THREE from "three";
import { mulberry32, smoothstep } from "./scaleMath";
import {
  fbm3,
  getBuildingFacadeTexture,
  getDenimTextures,
  getHumanSkinTextures,
  getIrisTexture,
  getKnitFabricTextures,
  getParkGroundTexture,
  getSoftShadowTexture,
} from "./proceduralTextures";
import {
  buildSurfaceNetsGeometry,
  sdEllipsoid,
  sdOvalCapsule,
  sdRoundBox,
  sdSphere,
  sdTaperedCapsule,
  smax,
  smin,
} from "./sdfMesh";

/**
 * =============================================================================
 * 1. SEAMLESS ORGANIC SDF HUMAN BODY, ARMS, JEANS & HAND (ZERO SPHERE JOINTS!)
 * =============================================================================
 * All parts are cached once at module level so frames 1..N render at 0ms build cost.
 *
 * Appealing stylized-realistic animated proportions (~1.76m tall, ~6.1 heads tall):
 *   - Feet grounded at y = 0.00
 *   - Legs & jeans: y = 0.075 .. 0.89
 *   - Trim athletic V-taper sweater torso: y = 0.865 .. 1.390
 *   - Crisp broad shoulders right below base of neck: y = 1.335 (only 5.5cm below collar!)
 *   - Neck: y = 1.385 .. 1.485
 *   - Larger, expressive animated head: center y = 1.595 (chin 1.46 -> hair crown 1.76)
 */

// Exact raised right wrist anchor in world coordinates (when handRaised = true)
const RAISED_WRIST_POS: [number, number, number] = [0.194, 1.258, 0.215];

/**
 * Analytical SDF for a 100% seamless, watertight, anatomical open 3D right hand:
 * - Local origin (0, 0, 0) sits right inside the knit wrist cuff.
 * - +Y points up toward fingertips, +Z faces the camera (front palm!), -X is thumb side.
 * - Trapezoidal metacarpal palm with thenar pad, hypothenar pad, central hollow & knuckle ridge.
 * - All 4 multi-phalanx fingers + opposable thumb are smooth-union (`smin`) blended directly into
 *   the palm so realistic interdigital webbing forms and fingers can NEVER detach!
 */
function evalOpenHandSdf(x: number, y: number, z: number): number {
  // 1. Oval anatomical wrist flowing smoothly out of the angled raised forearm cuff into the palm
  let d = sdOvalCapsule(x, y, z, 0.008, -0.036, -0.022, 0, 0.018, 0, 0.026, 0.031, 0.66);

  // 2. Sculpted trapezoidal/pentagonal palm (4 metacarpal beams fanning from wrist -> knuckle ridge!)
  const palmL = sdOvalCapsule(x, y, z, -0.020, 0.014, 0, -0.030, 0.078, 0, 0.016, 0.017, 0.54);
  const palmML = sdOvalCapsule(x, y, z, -0.007, 0.014, 0, -0.010, 0.083, 0, 0.017, 0.018, 0.54);
  const palmMR = sdOvalCapsule(x, y, z, 0.007, 0.014, 0, 0.011, 0.080, 0, 0.017, 0.0175, 0.54);
  const palmR = sdOvalCapsule(x, y, z, 0.020, 0.014, 0, 0.029, 0.072, 0, 0.0155, 0.0155, 0.54);
  let palm = smin(smin(palmL, palmML, 0.014), smin(palmMR, palmR, 0.014), 0.014);

  // Connect across the palm core so it forms a cohesive solid anatomical surface
  const palmSlab = sdRoundBox(x, y, z, 0.0, 0.047, 0.0, 0.028, 0.026, 0.004, 0.010);
  palm = smin(palm, palmSlab, 0.012);

  // Plump thenar thumb muscle mound (-X, +Z) & hypothenar heel pad (+X, +Z)
  const thenar = sdEllipsoid(x, y, z, -0.024, 0.036, 0.0065, 0.024, 0.027, 0.0145);
  const hypo = sdEllipsoid(x, y, z, 0.025, 0.039, 0.0045, 0.017, 0.029, 0.0125);
  palm = smin(palm, thenar, 0.013);
  palm = smin(palm, hypo, 0.012);

  // Subtle anatomical hollow in center of front palm (+Z)
  const hollow = sdSphere(x, y, z, 0.002, 0.050, 0.029, 0.017);
  palm = smax(palm, -hollow, 0.008);

  d = smin(d, palm, 0.014);

  // 3. Four multi-phalanx anatomical fingers rooted deep inside the knuckle arch with real skin webbing!
  const addFinger = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    r0: number,
    r1: number,
    r2: number,
    r3: number,
  ) => {
    const s1 = sdTaperedCapsule(x, y, z, p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], r0, r1);
    const s2 = sdTaperedCapsule(x, y, z, p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], r1, r2);
    const s3 = sdTaperedCapsule(x, y, z, p2[0], p2[1], p2[2], p3[0], p3[1], p3[2], r2, r3);
    const finger = smin(smin(s1, s2, 0.0035), s3, 0.003);
    // Smooth union with palm creates natural organic knuckle folds & interdigital webbing!
    d = smin(d, finger, 0.0072);
  };

  // Index finger
  addFinger(
    [-0.030, 0.072, 0.0],
    [-0.033, 0.111, 0.002],
    [-0.036, 0.137, 0.005],
    [-0.038, 0.156, 0.008],
    0.0096,
    0.0085,
    0.0074,
    0.0058,
  );
  // Middle finger
  addFinger(
    [-0.010, 0.077, 0.0],
    [-0.010, 0.120, 0.002],
    [-0.010, 0.148, 0.005],
    [-0.010, 0.168, 0.008],
    0.0099,
    0.0087,
    0.0076,
    0.0060,
  );
  // Ring finger
  addFinger(
    [0.011, 0.075, 0.0],
    [0.013, 0.114, 0.002],
    [0.015, 0.140, 0.005],
    [0.016, 0.159, 0.008],
    0.0094,
    0.0082,
    0.0072,
    0.0056,
  );
  // Pinky finger
  addFinger(
    [0.029, 0.067, 0.0],
    [0.034, 0.098, 0.002],
    [0.038, 0.119, 0.005],
    [0.041, 0.134, 0.008],
    0.0084,
    0.0072,
    0.0063,
    0.0050,
  );

  // 4. Opposable sculpted thumb emerging seamlessly from the thenar pad with natural thumb web (purlicue)
  const th0 = sdTaperedCapsule(x, y, z, -0.025, 0.026, 0.005, -0.049, 0.053, 0.011, 0.0145, 0.0114);
  const th1 = sdTaperedCapsule(x, y, z, -0.049, 0.053, 0.011, -0.068, 0.077, 0.016, 0.0112, 0.0097);
  const th2 = sdTaperedCapsule(x, y, z, -0.068, 0.077, 0.016, -0.080, 0.095, 0.019, 0.0096, 0.0075);
  const thumb = smin(smin(th0, th1, 0.004), th2, 0.0035);
  d = smin(d, thumb, 0.0115);

  return d;
}

/** Exact front Z surface coordinate at local palm center (x = 0, y = 0.050) computed directly from SDF! */
function solvePalmFrontZ(): number {
  let lo = 0.0;
  let hi = 0.04;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) * 0.5;
    if (evalOpenHandSdf(0, 0.050, mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

const PALM_LOCAL_FRONT_Z = solvePalmFrontZ();

/**
 * Exact deterministic world-space position of the front skin surface of Human3D's raised right palm.
 * Exported so Micro3DScene locks the 0-cut camera straight onto his REAL palm with pixel-perfect accuracy!
 */
export const RAISED_PALM_FRONT_WORLD: [number, number, number] = [
  RAISED_WRIST_POS[0],
  RAISED_WRIST_POS[1] + 0.050,
  RAISED_WRIST_POS[2] + PALM_LOCAL_FRONT_Z,
];

/**
 * Analytical SDF for a relaxed hanging hand (slightly curled fingers, zero detached parts).
 */
function evalRelaxedHandSdf(x: number, y: number, z: number): number {
  let d = sdOvalCapsule(x, y, z, 0, -0.025, 0, 0, 0.016, 0, 0.027, 0.031, 0.62);
  const palm = sdRoundBox(x, y, z, 0, 0.044, 0, 0.029, 0.027, 0.004, 0.0105);
  const thenar = sdEllipsoid(x, y, z, -0.021, 0.034, 0.006, 0.021, 0.025, 0.013);
  d = smin(d, smin(palm, thenar, 0.012), 0.014);

  const fSpecs: [number, number, number][] = [
    [-0.028, 0.072, 0.068],
    [-0.009, 0.076, 0.075],
    [0.010, 0.074, 0.070],
    [0.027, 0.067, 0.056],
  ];
  for (const [fx, fy, len] of fSpecs) {
    const s1 = sdTaperedCapsule(x, y, z, fx, fy, 0, fx, fy + len * 0.55, 0.012, 0.0092, 0.0078);
    const s2 = sdTaperedCapsule(x, y, z, fx, fy + len * 0.55, 0.012, fx, fy + len * 0.94, 0.030, 0.0078, 0.0056);
    d = smin(d, smin(s1, s2, 0.003), 0.007);
  }
  const th = sdTaperedCapsule(x, y, z, -0.024, 0.028, 0.006, -0.044, 0.066, 0.024, 0.012, 0.008);
  d = smin(d, th, 0.011);
  return d;
}

/**
 * Analytical SDF for the ENTIRE Knit Crewneck Sweater (Torso + Clavicle/Trapezius + Crisp High Shoulders + Both Arms):
 * - Shoulders sit cleanly at the TOP of the torso (y = 1.335), right beside the base of the neck (y = 1.39)!
 * - ZERO sphere joints at the shoulders or elbows — one single continuous sculpted mesh!
 */
function evalSweaterSdf(x: number, y: number, z: number, handRaised: boolean): number {
  // 1. Natural athletic V-taper torso (y = 0.875 hem -> y = 1.360 upper chest/clavicle)
  const lowerTorso = sdOvalCapsule(x, y, z, 0, 0.895, 0, 0, 1.09, 0, 0.146, 0.144, 0.67);
  const upperTorso = sdOvalCapsule(x, y, z, 0, 1.09, 0, 0, 1.292, 0.004, 0.144, 0.158, 0.66);
  // Natural gently-rounded shoulder/clavicle line RIGHT below the base of the neck (neither boxy pads nor drooping chest!)
  const clavicleL = sdOvalCapsule(x, y, z, -0.055, 1.338, -0.004, -0.168, 1.318, -0.004, 0.052, 0.048, 0.86);
  const clavicleR = sdOvalCapsule(x, y, z, 0.055, 1.338, -0.004, 0.168, 1.318, -0.004, 0.052, 0.048, 0.86);
  // Subtle natural chest fullness
  const chestPad = sdEllipsoid(x, y, z, 0, 1.242, 0.042, 0.138, 0.095, 0.070);
  // Smooth organic trapezius curve tapering cleanly into the crew neck collar at y = 1.388
  const traps = sdOvalCapsule(x, y, z, 0, 1.330, -0.005, 0, 1.390, -0.002, 0.118, 0.068, 0.78);

  let torso = smin(lowerTorso, upperTorso, 0.045);
  torso = smin(torso, smin(clavicleL, clavicleR, 0.03), 0.036);
  torso = smin(torso, chestPad, 0.042);
  torso = smin(torso, traps, 0.032);

  // Clean horizontal cut at sweater bottom hem (y = 0.872) & crew collar top (y = 1.392)
  torso = smax(torso, 0.872 - y, 0.012);
  torso = smax(torso, y - 1.394, 0.008);

  // 2. Left Arm (smooth relaxed natural hang from shoulder y=1.316 -> elbow -> wrist cuff)
  const lUpper = sdTaperedCapsule(x, y, z, -0.172, 1.314, -0.004, -0.198, 1.072, -0.014, 0.050, 0.042);
  const lFore = sdTaperedCapsule(x, y, z, -0.198, 1.072, -0.014, -0.196, 0.836, 0.022, 0.042, 0.033);
  let lArm = smin(lUpper, lFore, 0.024);
  lArm = smax(lArm, 0.832 - y, 0.006);

  // 3. Right Arm (either smoothly bent up to raised palm in Part 1, OR natural relaxed curve in Part 2!)
  let rArm: number;
  if (handRaised) {
    // High shoulder (+0.172, 1.314, -0.004) -> natural dropped/forward elbow -> raised forearm ending cleanly at wrist cuff!
    const rUpper = sdTaperedCapsule(x, y, z, 0.172, 1.314, -0.004, 0.244, 1.084, 0.046, 0.050, 0.042);
    const rFore = sdTaperedCapsule(
      x,
      y,
      z,
      0.244,
      1.084,
      0.046,
      RAISED_WRIST_POS[0] + 0.010,
      RAISED_WRIST_POS[1] - 0.032,
      RAISED_WRIST_POS[2] - 0.030,
      0.042,
      0.034,
    );
    rArm = smin(rUpper, rFore, 0.026);
    // Clean oblique cut perpendicular to forearm so sleeve ends crisply inside the knit cuff (zero clipping into palm!)
    const planeDist =
      (x - (RAISED_WRIST_POS[0] + 0.009)) * -0.235 +
      (y - (RAISED_WRIST_POS[1] - 0.028)) * 0.689 +
      (z - (RAISED_WRIST_POS[2] - 0.027)) * 0.685;
    rArm = smax(rArm, planeDist, 0.006);
  } else {
    const rUpper = sdTaperedCapsule(x, y, z, 0.172, 1.314, -0.004, 0.200, 1.070, -0.010, 0.050, 0.042);
    const rFore = sdTaperedCapsule(x, y, z, 0.200, 1.070, -0.010, 0.198, 0.836, 0.026, 0.042, 0.033);
    rArm = smin(rUpper, rFore, 0.024);
    rArm = smax(rArm, 0.832 - y, 0.006);
  }

  // Smooth organic merge of shoulders into torso (ZERO ball-joint seam!)
  let d = smin(torso, lArm, 0.034);
  d = smin(d, rArm, 0.034);

  // Subtle realistic knit cloth drape ripple on torso
  const fold = Math.sin(y * 36 + x * 12) * 0.0014;
  return d + fold;
}

/**
 * Analytical SDF for Seamless Tailored Indigo Jeans (Pelvis + Both Legs with Natural Proportions):
 * Grounded cleanly above sneaker ankles (y = 0.088 -> y = 0.89).
 */
function evalJeansSdf(x: number, y: number, z: number): number {
  const pelvis = sdOvalCapsule(x, y, z, 0, 0.815, -0.004, 0, 0.885, -0.004, 0.144, 0.139, 0.68);
  const hipL = sdEllipsoid(x, y, z, -0.072, 0.80, -0.004, 0.084, 0.105, 0.086);
  const hipR = sdEllipsoid(x, y, z, 0.072, 0.80, -0.004, 0.084, 0.105, 0.086);
  let base = smin(pelvis, smin(hipL, hipR, 0.03), 0.035);

  // Left leg (natural athletic taper: thigh -> knee -> calf -> ankle hem)
  const lThigh = sdTaperedCapsule(x, y, z, -0.086, 0.81, 0.0, -0.104, 0.475, 0.008, 0.079, 0.062);
  const lShin = sdTaperedCapsule(x, y, z, -0.104, 0.475, 0.008, -0.114, 0.095, -0.004, 0.062, 0.050);
  const lLeg = smin(lThigh, lShin, 0.02);

  // Right leg (subtle natural stance balance)
  const rThigh = sdTaperedCapsule(x, y, z, 0.086, 0.81, 0.0, 0.106, 0.475, 0.012, 0.079, 0.062);
  const rShin = sdTaperedCapsule(x, y, z, 0.106, 0.475, 0.012, 0.116, 0.095, 0.002, 0.062, 0.050);
  const rLeg = smin(rThigh, rShin, 0.02);

  let d = smin(base, lLeg, 0.028);
  d = smin(d, rLeg, 0.028);
  d = smax(d, 0.086 - y, 0.008);
  d = smax(d, y - 0.892, 0.008);
  return d;
}

/**
 * Larger, appealing stylized-realistic 64x48 vertex-sculpted human head mesh:
 * ~22% larger than strict real-world anatomy (height 0.268m, width 0.214m) so character reads
 * warmly, naturally, and appealingly in 3D animation!
 */
function buildSculptedHeadGeo(): THREE.SphereGeometry {
  const g = new THREE.SphereGeometry(1, 64, 48);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);

    // Friendly balanced cranial & jaw silhouette
    let sx = 1.0;
    if (y > 0.10) {
      sx = 1.0 + 0.04 * Math.sin(Math.min(1, (y - 0.10) / 0.78) * Math.PI);
    } else {
      const jawT = Math.min(1, (-y + 0.10) / 1.10);
      sx = 1.0 - 0.22 * Math.pow(jawT, 1.65);
    }
    const temple =
      Math.exp(-Math.pow((Math.abs(x) - 0.85) / 0.25, 2)) *
      Math.exp(-Math.pow((y - 0.20) / 0.26, 2)) *
      Math.exp(-Math.pow((z - 0.18) / 0.42, 2));
    sx -= 0.045 * temple;
    x *= sx;

    if (z < -0.15 && y > -0.15) {
      z -= 0.08 * Math.exp(-Math.pow((y - 0.20) / 0.55, 2)) * (-z - 0.15);
    }

    if (z > 0.05) {
      // Soft recessed eye orbits
      const eyeL = Math.exp(-(Math.pow((x + 0.34) / 0.22, 2) + Math.pow((y - 0.06) / 0.15, 2)));
      const eyeR = Math.exp(-(Math.pow((x - 0.34) / 0.22, 2) + Math.pow((y - 0.06) / 0.15, 2)));
      z -= 0.095 * (eyeL + eyeR);

      // Clean brow ridge
      const brow = Math.exp(-Math.pow((y - 0.23) / 0.09, 2)) * Math.exp(-Math.pow(x / 0.62, 2));
      z += 0.042 * brow;

      // Soft youthful cheekbones
      const cheekL = Math.exp(-(Math.pow((x + 0.52) / 0.27, 2) + Math.pow((y + 0.14) / 0.22, 2)));
      const cheekR = Math.exp(-(Math.pow((x - 0.52) / 0.27, 2) + Math.pow((y + 0.14) / 0.22, 2)));
      z += 0.072 * (cheekL + cheekR);

      // Clean sculpted nose
      const bridgeMask = y > -0.16 && y < 0.19 ? Math.sin(((y + 0.16) / 0.35) * Math.PI) : 0;
      const bridge = Math.exp(-Math.pow(x / 0.098, 2)) * bridgeMask;
      const noseTip = Math.exp(-(Math.pow(x / 0.12, 2) + Math.pow((y + 0.145) / 0.092, 2)));
      const alaeL = Math.exp(-(Math.pow((x + 0.128) / 0.072, 2) + Math.pow((y + 0.185) / 0.058, 2)));
      const alaeR = Math.exp(-(Math.pow((x - 0.128) / 0.072, 2) + Math.pow((y + 0.185) / 0.058, 2)));
      z += 0.115 * bridge + 0.15 * noseTip + 0.048 * (alaeL + alaeR);

      // Warm subtle smile muzzle + lips
      const muzzle = Math.exp(-(Math.pow(x / 0.36, 2) + Math.pow((y + 0.43) / 0.22, 2)));
      const lipCurveY = -0.44 + 0.24 * x * x; // gentle warm upward smile curve
      const upperLip = Math.exp(-(Math.pow(x / 0.23, 2) + Math.pow((y - (lipCurveY + 0.034)) / 0.032, 2)));
      const lowerLip = Math.exp(-(Math.pow(x / 0.20, 2) + Math.pow((y - (lipCurveY - 0.042)) / 0.036, 2)));
      const mouthPart = Math.exp(-(Math.pow(x / 0.22, 2) + Math.pow((y - lipCurveY) / 0.016, 2)));
      z += 0.048 * muzzle + 0.038 * upperLip + 0.036 * lowerLip - 0.028 * mouthPart;

      // Clean defined chin
      const chin = Math.exp(-(Math.pow(x / 0.27, 2) + Math.pow((y + 0.77) / 0.17, 2)));
      z += 0.095 * chin;
    }

    // Expressive animated head size (~21.4cm wide, ~26.8cm tall, ~22.6cm deep!)
    p.setXYZ(i, x * 0.107, y * 0.134, z * 0.113);
  }
  g.computeVertexNormals();
  return g;
}

/** Flowing sculpted layered hair strands fitted cleanly to the larger animated head. */
function buildFlowingHairLocks(): THREE.TubeGeometry[] {
  const s = 1.17; // scales cleanly to match enlarged head!
  const locks: [number, number, number][][] = [
    // Swept side-parted front quiff
    [[-0.048, 0.088, 0.056], [-0.010, 0.120, 0.072], [0.038, 0.114, 0.066], [0.078, 0.082, 0.034]],
    [[-0.066, 0.074, 0.048], [-0.022, 0.116, 0.064], [0.030, 0.124, 0.052], [0.080, 0.090, 0.018]],
    [[-0.032, 0.094, 0.064], [0.010, 0.118, 0.076], [0.054, 0.104, 0.058], [0.084, 0.064, 0.024]],
    [[-0.078, 0.060, 0.034], [-0.046, 0.104, 0.044], [0.004, 0.126, 0.028], [0.060, 0.108, -0.008]],
    // Crown locks
    [[-0.046, 0.110, 0.020], [-0.024, 0.128, -0.018], [-0.034, 0.102, -0.068], [-0.042, 0.042, -0.094]],
    [[0.0, 0.116, 0.028], [0.006, 0.130, -0.020], [0.004, 0.100, -0.076], [0.0, 0.036, -0.098]],
    [[0.044, 0.108, 0.022], [0.038, 0.126, -0.020], [0.042, 0.096, -0.070], [0.048, 0.038, -0.092]],
    // Temple & side tapered locks (snug around ears, zero gap!)
    [[-0.070, 0.084, 0.022], [-0.085, 0.052, 0.008], [-0.084, 0.012, 0.002]],
    [[-0.076, 0.072, -0.014], [-0.088, 0.036, -0.028], [-0.080, -0.008, -0.044]],
    [[0.070, 0.084, 0.022], [0.085, 0.052, 0.008], [0.084, 0.012, 0.002]],
    [[0.076, 0.072, -0.014], [0.088, 0.036, -0.028], [0.080, -0.008, -0.044]],
    // Back nape layers
    [[-0.066, 0.068, -0.044], [-0.068, 0.024, -0.076], [-0.054, -0.026, -0.082]],
    [[0.066, 0.068, -0.044], [0.068, 0.024, -0.076], [0.054, -0.026, -0.082]],
    [[-0.022, 0.082, -0.068], [-0.022, 0.026, -0.096], [-0.018, -0.030, -0.088]],
    [[0.022, 0.082, -0.068], [0.022, 0.026, -0.096], [0.018, -0.030, -0.088]],
  ];

  return locks.map((pts, idx) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x * s, y * s, z * s)));
    const r = (idx < 4 ? 0.022 : idx < 7 ? 0.023 : 0.017) * s;
    const g = new THREE.TubeGeometry(curve, 18, r, 10, false);
    const pos = g.attributes.position;
    const radial = 11;
    const tubular = 19;
    for (let ti = 0; ti < tubular; ti++) {
      const u = ti / (tubular - 1);
      const center = curve.getPointAt(u);
      const taper = Math.sin(u * Math.PI) * 0.72 + 0.28;
      for (let ri = 0; ri < radial; ri++) {
        const vi = ti * radial + ri;
        if (vi >= pos.count) continue;
        const vx = pos.getX(vi) - center.x;
        const vy = pos.getY(vi) - center.y;
        const vz = pos.getZ(vi) - center.z;
        pos.setXYZ(vi, center.x + vx * taper, center.y + vy * taper, center.z + vz * taper);
      }
    }
    g.computeVertexNormals();
    return g;
  });
}

// ---------- Module-Level Geometry Cache (Built ONCE per Browser Context!) ----------
interface HumanMeshBundle {
  sweaterRaised: THREE.BufferGeometry;
  sweaterRelaxed: THREE.BufferGeometry;
  jeans: THREE.BufferGeometry;
  openHand: THREE.BufferGeometry;
  relaxedHand: THREE.BufferGeometry;
  head: THREE.SphereGeometry;
  hairLocks: THREE.TubeGeometry[];
  crewNeck: THREE.TorusGeometry;
  shirtCollar: THREE.TorusGeometry;
  hemRib: THREE.TorusGeometry;
  beltGeo: THREE.TorusGeometry;
}

let humanBundleCache: HumanMeshBundle | null = null;
function getHumanMeshBundle(): HumanMeshBundle {
  if (humanBundleCache) return humanBundleCache;

  const sweaterUv = (x: number, y: number, z: number): [number, number] => {
    // Smooth continuous knit weave UVs across both torso and sleeves
    const ang = Math.atan2(x, z);
    return [ang / (Math.PI * 2) * 2.2 + x * 1.4, (y - 0.85) * 2.8 + z * 0.8];
  };

  const sweaterRaised = buildSurfaceNetsGeometry({
    boundsMin: [-0.30, 0.80, -0.16],
    boundsMax: [0.34, 1.43, 0.28],
    dims: [80, 80, 56],
    sdf: (x, y, z) => evalSweaterSdf(x, y, z, true),
    uvFn: sweaterUv,
    smoothPasses: 3,
  });

  const sweaterRelaxed = buildSurfaceNetsGeometry({
    boundsMin: [-0.30, 0.80, -0.16],
    boundsMax: [0.30, 1.43, 0.16],
    dims: [74, 80, 44],
    sdf: (x, y, z) => evalSweaterSdf(x, y, z, false),
    uvFn: sweaterUv,
    smoothPasses: 3,
  });

  const jeans = buildSurfaceNetsGeometry({
    boundsMin: [-0.22, 0.06, -0.14],
    boundsMax: [0.22, 0.92, 0.14],
    dims: [48, 76, 32],
    sdf: evalJeansSdf,
    uvFn: (x, y, z) => [Math.atan2(x, z) / (Math.PI * 2) * 2.0 + x * 2.2, y * 2.6],
    smoothPasses: 2,
  });

  // High-resolution (~2.5mm voxel) seamless sculpted open right hand!
  const openHand = buildSurfaceNetsGeometry({
    boundsMin: [-0.105, -0.056, -0.048],
    boundsMax: [0.062, 0.188, 0.042],
    dims: [58, 82, 34],
    sdf: evalOpenHandSdf,
    uvFn: (x, y) => [x * 7.5 + 0.5, y * 6.5 + 0.2],
    smoothPasses: 2,
  });

  const relaxedHand = buildSurfaceNetsGeometry({
    boundsMin: [-0.068, -0.040, -0.032],
    boundsMax: [0.056, 0.165, 0.056],
    dims: [38, 52, 28],
    sdf: evalRelaxedHandSdf,
    uvFn: (x, y) => [x * 7.5 + 0.5, y * 6.5 + 0.2],
    smoothPasses: 2,
  });

  const head = buildSculptedHeadGeo();
  const hairLocks = buildFlowingHairLocks();

  const crewNeck = new THREE.TorusGeometry(0.072, 0.016, 16, 48);
  crewNeck.rotateX(Math.PI / 2);
  crewNeck.scale(1.10, 1, 0.88);

  const shirtCollar = new THREE.TorusGeometry(0.064, 0.013, 14, 42);
  shirtCollar.rotateX(Math.PI / 2);
  shirtCollar.scale(1.06, 1, 0.88);

  const hemRib = new THREE.TorusGeometry(0.136, 0.016, 14, 56);
  hemRib.rotateX(Math.PI / 2);
  hemRib.scale(1.03, 1, 0.68);

  const beltGeo = new THREE.TorusGeometry(0.138, 0.014, 12, 56);
  beltGeo.rotateX(Math.PI / 2);
  beltGeo.scale(1.02, 1, 0.69);

  humanBundleCache = {
    sweaterRaised,
    sweaterRelaxed,
    jeans,
    openHand,
    relaxedHand,
    head,
    hairLocks,
    crewNeck,
    shirtCollar,
    hemRib,
    beltGeo,
  };
  return humanBundleCache;
}

/**
 * Seamless High-Craft Sculpted 3D Human (~1.76m tall, feet grounded at y = 0).
 * - Appealing 6.1-head animated proportions with crisp athletic shoulders right at base of neck!
 * - Zero ball-joints: torso, shoulders, upper arms, elbows & forearms form ONE continuous SDF knit sweater!
 * - Zero detached fingers or sphere palm: wrist, palm, thenar pad, thumb & all 4 fingers are ONE
 *   watertight organic SDF sculpted mesh with real skin webbing and phalanx knuckles!
 */
export const Human3D: React.FC<{
  frame: number;
  handRaised?: boolean;
}> = ({ frame, handRaised = false }) => {
  const t = frame / 30;
  const breath = handRaised ? 0 : Math.sin(t * 1.9) * 0.003;
  const blinkPhase = frame % 132;
  const blinkClosed = blinkPhase > 125 ? Math.sin(((blinkPhase - 125) / 7) * Math.PI) : 0;

  const skinTex = useMemo(() => getHumanSkinTextures(), []);
  const knitTex = useMemo(() => getKnitFabricTextures(), []);
  const denimTex = useMemo(() => getDenimTextures(), []);
  const irisTex = useMemo(() => getIrisTexture(), []);
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);
  const geos = useMemo(() => getHumanMeshBundle(), []);

  const hairColor = "#2A1E1B";
  const lipColor = "#C97D6E";
  const rootRotY = handRaised ? 0.0 : 0.06;

  return (
    <group position={[0, 0, 0]} rotation={[0, rootRotY, 0]}>
      {/* Soft Gaussian Ambient Occlusion Ground Contact Shadow (no harsh grey disc!) */}
      <mesh position={[0, 0.008, 0.02]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-76}>
        <planeGeometry args={[0.92, 0.68]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.85} depthWrite={false} />
      </mesh>

      {/* ---------- SEAMLESS TAILORED INDIGO DENIM JEANS (PELVIS + LEGS) ---------- */}
      <mesh geometry={geos.jeans} castShadow renderOrder={-22}>
        <meshStandardMaterial
          map={denimTex.albedo}
          bumpMap={denimTex.bump}
          bumpScale={0.0045}
          roughness={0.86}
        />
      </mesh>

      {/* Brown Leather Belt + Brushed Steel Buckle cleanly at waist */}
      <mesh geometry={geos.beltGeo} position={[0, 0.862, -0.002]} renderOrder={-19}>
        <meshStandardMaterial color="#4E2F1B" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.862, 0.098]} renderOrder={-18}>
        <boxGeometry args={[0.042, 0.026, 0.012]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.28} metalness={0.82} />
      </mesh>

      {/* Detailed Sculpted Sneakers grounded cleanly at y = 0 */}
      {[
        { x: -0.114, z: -0.004, rotY: 0.14 },
        { x: 0.116, z: 0.002, rotY: -0.15 },
      ].map((foot, fi) => (
        <group key={fi} position={[foot.x, 0.0, foot.z]} rotation={[0, foot.rotY, 0]}>
          {/* Denim ankle cuff */}
          <mesh position={[0, 0.092, 0]} renderOrder={-21}>
            <cylinderGeometry args={[0.052, 0.054, 0.032, 28]} />
            <meshStandardMaterial color="#1E293B" roughness={0.9} />
          </mesh>
          <group position={[0, 0.048, 0.042]}>
            {/* White vulcanized rubber outsole & midsole */}
            <mesh position={[0, -0.030, 0.004]} scale={[0.95, 0.28, 1.98]} renderOrder={-21}>
              <sphereGeometry args={[0.062, 28, 14]} />
              <meshStandardMaterial color="#F1F5F9" roughness={0.52} />
            </mesh>
            {/* Dark charcoal suede upper */}
            <mesh position={[0, -0.010, -0.004]} scale={[0.90, 0.54, 1.84]} renderOrder={-20}>
              <sphereGeometry args={[0.062, 28, 18]} />
              <meshStandardMaterial color="#273244" roughness={0.72} />
            </mesh>
            {/* Padded ankle collar */}
            <mesh position={[0, 0.014, -0.042]} scale={[0.92, 0.56, 0.92]} renderOrder={-20}>
              <cylinderGeometry args={[0.047, 0.053, 0.055, 24]} />
              <meshStandardMaterial color="#1E293B" roughness={0.78} />
            </mesh>
            {/* Crisp white laces */}
            {[0.005, 0.024, 0.042].map((lz, li) => (
              <mesh key={li} position={[0, 0.022 - li * 0.006, lz]} rotation={[0.3, 0, Math.PI / 2]} renderOrder={-19}>
                <capsuleGeometry args={[0.0038, 0.036, 4, 8]} />
                <meshStandardMaterial color="#F8FAFC" roughness={0.7} />
              </mesh>
            ))}
          </group>
        </group>
      ))}

      {/* ---------- SEAMLESS SCULPTED KNIT SWEATER (TORSO + HIGH SHOULDERS + BOTH SLEEVES!) ---------- */}
      <group position={[0, breath, 0]}>
        <mesh geometry={handRaised ? geos.sweaterRaised : geos.sweaterRelaxed} castShadow renderOrder={-20}>
          <meshStandardMaterial
            map={knitTex.albedo}
            bumpMap={knitTex.bump}
            bumpScale={0.005}
            roughness={0.86}
          />
        </mesh>

        {/* Ribbed Knit Hem Waistband */}
        <mesh geometry={geos.hemRib} position={[0, 0.876, -0.002]} renderOrder={-19}>
          <meshStandardMaterial map={knitTex.albedo} color="#94A3B8" roughness={0.9} />
        </mesh>

        {/* Sculpted Ribbed Crew Collar + Crisp White Oxford Shirt Collar */}
        <mesh geometry={geos.crewNeck} position={[0, 1.388, 0.002]} renderOrder={-19}>
          <meshStandardMaterial map={knitTex.albedo} color="#CBD5E1" roughness={0.88} />
        </mesh>
        <mesh geometry={geos.shirtCollar} position={[0, 1.408, 0.002]} renderOrder={-18}>
          <meshStandardMaterial color="#F1F5F9" roughness={0.68} />
        </mesh>

        {/* Left Wrist Ribbed Cuff + Seamless Relaxed Left Hand */}
        <mesh position={[-0.196, 0.840, 0.021]} rotation={[0.14, 0, -0.02]} renderOrder={-15}>
          <cylinderGeometry args={[0.036, 0.034, 0.036, 28]} />
          <meshStandardMaterial map={knitTex.albedo} color="#CBD5E1" roughness={0.88} />
        </mesh>
        <group position={[-0.195, 0.822, 0.024]} rotation={[0.12, Math.PI * 0.44, Math.PI]} scale={[-1, 1, 1]}>
          <mesh geometry={geos.relaxedHand} renderOrder={-14}>
            <meshPhysicalMaterial
              map={skinTex.albedo}
              bumpMap={skinTex.bump}
              bumpScale={0.0018}
              roughness={0.54}
              sheen={0.28}
              sheenColor="#FFB899"
            />
          </mesh>
        </group>

        {/* Right Wrist Cuff + Seamless Hero Open Hand (Part 1) OR Relaxed Right Hand (Part 2) */}
        {handRaised ? (
          <group position={RAISED_WRIST_POS}>
            {/* Ribbed sweater wrist cuff seated cleanly below skin wrist (aligned along exact forearm axis!) */}
            <mesh position={[0.012, -0.036, -0.035]} rotation={[0.76, 0, 0.28]} renderOrder={-15}>
              <cylinderGeometry args={[0.036, 0.037, 0.044, 32]} />
              <meshStandardMaterial map={knitTex.albedo} color="#CBD5E1" roughness={0.88} />
            </mesh>
            {/* HERO SINGLE-MESH SEAMLESS SCULPTED OPEN HAND (facing straight +Z for 0-cut zoom!) */}
            <mesh geometry={geos.openHand} renderOrder={-12}>
              <meshPhysicalMaterial
                map={skinTex.albedo}
                bumpMap={skinTex.bump}
                bumpScale={0.0024}
                roughness={0.53}
                clearcoat={0.09}
                clearcoatRoughness={0.48}
                sheen={0.30}
                sheenColor="#FFB899"
              />
            </mesh>
          </group>
        ) : (
          <>
            <mesh position={[0.198, 0.840, 0.025]} rotation={[0.14, 0, 0.02]} renderOrder={-15}>
              <cylinderGeometry args={[0.036, 0.034, 0.036, 28]} />
              <meshStandardMaterial map={knitTex.albedo} color="#CBD5E1" roughness={0.88} />
            </mesh>
            <group position={[0.197, 0.822, 0.028]} rotation={[0.12, -Math.PI * 0.44, Math.PI]}>
              <mesh geometry={geos.relaxedHand} renderOrder={-14}>
                <meshPhysicalMaterial
                  map={skinTex.albedo}
                  bumpMap={skinTex.bump}
                  bumpScale={0.0018}
                  roughness={0.54}
                  sheen={0.28}
                  sheenColor="#FFB899"
                />
              </mesh>
            </group>
          </>
        )}

        {/* ---------- NECK & LARGER, EXPRESSIVE ANIMATED 3D HEAD ---------- */}
        <group
          position={[0, 1.396, 0.002]}
          rotation={[handRaised ? 0.01 : -0.015, handRaised ? 0.04 : -0.03, handRaised ? 0 : 0.015]}
        >
          {/* Tapered anatomical neck (natural cozy proportion — never giraffe-long!) */}
          <mesh position={[0, 0.038, -0.004]} renderOrder={-16}>
            <cylinderGeometry args={[0.052, 0.062, 0.092, 32]} />
            <meshPhysicalMaterial
              map={skinTex.albedo}
              bumpMap={skinTex.bump}
              bumpScale={0.0018}
              roughness={0.56}
              sheen={0.28}
              sheenColor="#FFB899"
            />
          </mesh>

          {/* Sculpted 64x48 Enlarged Animated Head (snugly proportioned right over neck!) */}
          <group position={[0, 0.168, 0.008]}>
            <mesh geometry={geos.head} castShadow renderOrder={-15}>
              <meshPhysicalMaterial
                map={skinTex.albedo}
                bumpMap={skinTex.bump}
                bumpScale={0.0018}
                roughness={0.54}
                clearcoat={0.06}
                clearcoatRoughness={0.52}
                sheen={0.32}
                sheenColor="#FFA987"
              />
            </mesh>

            {/* Natural soft smile lip tint */}
            <mesh position={[0, -0.059, 0.101]} scale={[1.38, 0.34, 0.48]} renderOrder={-14}>
              <sphereGeometry args={[0.0175, 24, 14]} />
              <meshPhysicalMaterial color={lipColor} roughness={0.44} clearcoat={0.18} />
            </mesh>

            {/* Sculpted Ears (proportioned cleanly to larger head) */}
            {([-1, 1] as const).map((s) => (
              <group key={s} position={[s * 0.102, -0.005, -0.006]} rotation={[0, s * -0.18, s * -0.08]}>
                <mesh scale={[0.36, 1.0, 0.68]} renderOrder={-15}>
                  <sphereGeometry args={[0.028, 20, 16]} />
                  <meshPhysicalMaterial map={skinTex.albedo} roughness={0.58} sheen={0.3} sheenColor="#FFA987" />
                </mesh>
                <mesh position={[s * 0.003, 0, 0.004]} scale={[0.25, 0.72, 0.45]} renderOrder={-14}>
                  <sphereGeometry args={[0.021, 14, 12]} />
                  <meshStandardMaterial color="#C88E71" roughness={0.72} />
                </mesh>
              </group>
            ))}

            {/* Expressive Wide-Awake Eyes + Friendly Gently-Arched Eyebrows (NO sad drooping slant!) */}
            {([-1, 1] as const).map((s) => (
              <group key={s} position={[s * 0.037, 0.009, 0.092]}>
                {/* Eyeball Sclera */}
                <mesh renderOrder={-14}>
                  <sphereGeometry args={[0.019, 26, 20]} />
                  <meshPhysicalMaterial color="#F8FAFC" roughness={0.12} clearcoat={0.9} />
                </mesh>
                {/* Detailed Textured Radial Iris + Bright Catchlight */}
                <mesh position={[0, 0, 0.0185]} renderOrder={-13}>
                  <circleGeometry args={[0.0114, 28]} />
                  <meshStandardMaterial map={irisTex} roughness={0.14} metalness={0.05} />
                </mesh>
                {/* Upper Eyelid Hood */}
                <mesh
                  rotation={[-0.28 + blinkClosed * 1.48, 0, 0]}
                  scale={[1.05, 1.04, 1.05]}
                  renderOrder={-12}
                >
                  <sphereGeometry args={[0.0198, 24, 14, 0, Math.PI * 2, 0, 1.28]} />
                  <meshPhysicalMaterial map={skinTex.albedo} roughness={0.56} sheen={0.3} sheenColor="#FFB899" />
                </mesh>
                {/* Subtle Lower Eyelid Rim */}
                <mesh rotation={[Math.PI + 0.18, 0, 0]} scale={[1.04, 1.03, 1.04]} renderOrder={-12}>
                  <sphereGeometry args={[0.0195, 22, 10, 0, Math.PI * 2, 0, 0.76]} />
                  <meshPhysicalMaterial map={skinTex.albedo} roughness={0.56} sheen={0.3} sheenColor="#FFB899" />
                </mesh>
                {/* Crisp Upper Eyelash Rim */}
                <mesh
                  position={[0, 0.0102 - blinkClosed * 0.0095, 0.0165]}
                  rotation={[0, 0, Math.PI / 2 - s * 0.06]}
                  renderOrder={-11}
                >
                  <capsuleGeometry args={[0.0017, 0.020, 4, 8]} />
                  <meshStandardMaterial color="#181210" roughness={0.8} />
                </mesh>
                {/* Friendly Confident Gently-Lifted Eyebrow */}
                <mesh
                  position={[s * 0.001, 0.030, 0.0155]}
                  rotation={[0.06, s * 0.20, Math.PI / 2 + s * 0.05]}
                  scale={[0.92, 1, 0.56]}
                  renderOrder={-11}
                >
                  <capsuleGeometry args={[0.0048, 0.033, 6, 12]} />
                  <meshStandardMaterial color={hairColor} roughness={0.84} />
                </mesh>
              </group>
            ))}

            {/* Snug Layered Hair Cap + 15 Flowing Tapered 3D Hair Strands */}
            <mesh
              position={[0, 0.022, -0.014]}
              rotation={[-0.36, 0, 0]}
              scale={[1.01, 1.09, 1.04]}
              renderOrder={-14}
            >
              <sphereGeometry args={[0.114, 48, 24, 0, Math.PI * 2, 0, 1.56]} />
              <meshPhysicalMaterial color={hairColor} roughness={0.62} clearcoat={0.14} clearcoatRoughness={0.55} />
            </mesh>
            {geos.hairLocks.map((lg, li) => (
              <mesh key={li} geometry={lg} scale={[1.03, 1.0, 1.01]} castShadow renderOrder={-13}>
                <meshPhysicalMaterial
                  color={li % 3 === 0 ? "#362723" : hairColor}
                  roughness={0.58}
                  clearcoat={0.16}
                  clearcoatRoughness={0.5}
                />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
};

/**
 * Smooth High-Poly Organic Foliage Canopy (vertex-displaced SphereGeometry with 3D fBm leaf clusters).
 */
function buildOrganicCanopyGeo(seed: number): THREE.SphereGeometry {
  const g = new THREE.SphereGeometry(1, 24, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = fbm3(x * 2.4 + seed, y * 2.4 - seed * 0.7, z * 2.4 + seed * 0.4, 503, 3);
    const r = 0.84 + n * 0.34;
    p.setXYZ(i, x * r, y * r * 0.88, z * r);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Full Sunlit 3D Rectangular City Park Environment built around the human at 1:1 meter scale!
 * - Rectangular 90m x 90m urban park (cobblestone plaza, avenues, pond, trees, benches, lamps)
 *   surrounded seamlessly by wide sunlit paved streets & neighboring city blocks so zooming out
 *   NEVER reveals a floating green circle surrounded by void!
 */
export const CityPark3D: React.FC<{
  frame: number;
  skyOpacity?: number;
}> = ({ frame, skyOpacity = 1 }) => {
  const t = frame / 30;
  const groundTex = useMemo(() => getParkGroundTexture(), []);
  const buildingTex = useMemo(() => getBuildingFacadeTexture(), []);
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);

  const parkData = useMemo(() => {
    const rng = mulberry32(414141);

    const canopyGeos = [
      buildOrganicCanopyGeo(1.1),
      buildOrganicCanopyGeo(3.7),
      buildOrganicCanopyGeo(6.4),
      buildOrganicCanopyGeo(9.2),
    ];

    const trees: { x: number; z: number; h: number; r: number; col: string; colTop: string; gIdx: number }[] = [];
    const foliageCols = [
      ["#1D5E34", "#328A48"],
      ["#246B39", "#409B52"],
      ["#1A522F", "#2D7A42"],
      ["#2E733B", "#52A854"],
    ];
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      if (Math.sin(a) > 0.78 && Math.abs(Math.cos(a)) < 0.45 && i < 16) continue;
      const dist = i < 14 ? 8.2 + rng() * 6.5 : 16 + rng() * 21;
      const tx = Math.cos(a) * dist;
      const tz = Math.sin(a) * dist;
      // Keep the northeast reflecting pond clear of tree trunks!
      if (tx > 7 && tx < 29 && tz < -7 && tz > -29) continue;
      // Keep cardinal sandstone avenues clear
      if (Math.abs(tx) < 3.6 || Math.abs(tz) < 3.6) continue;
      const [col, colTop] = foliageCols[i % foliageCols.length];
      trees.push({
        x: tx,
        z: tz,
        h: 3.4 + rng() * 3.8,
        r: 1.65 + rng() * 1.35,
        col,
        colTop,
        gIdx: i % 4,
      });
    }

    // Surrounding sunlit city blocks outside the 90m x 90m park boundary (|x| or |z| > 52m)
    const skyline: { x: number; z: number; w: number; d: number; h: number; col: string }[] = [];
    const bCols = ["#8FA8C2", "#7C97B4", "#9FB5CA", "#6F8AA8", "#B2C4D4"];
    for (let gx = -3; gx <= 3; gx++) {
      for (let gz = -3; gz <= 3; gz++) {
        if (gx === 0 && gz === 0) continue; // park block!
        const cx = gx * 68;
        const cz = gz * 68;
        for (let k = 0; k < 2; k++) {
          const bx = cx + (rng() - 0.5) * 32;
          const bz = cz + (rng() - 0.5) * 32;
          if (Math.abs(bx) < 52 && Math.abs(bz) < 52) continue;
          skyline.push({
            x: bx,
            z: bz,
            w: 12 + rng() * 14,
            d: 12 + rng() * 14,
            h: 16 + rng() * 36,
            col: bCols[(Math.abs(gx * 5 + gz * 3 + k)) % bCols.length],
          });
        }
      }
    }

    const clouds = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2 + rng() * 0.3;
      const dist = 42 + rng() * 34;
      return {
        x: Math.cos(a) * dist,
        y: 18 + rng() * 14,
        z: Math.sin(a) * dist,
        sx: 5.5 + rng() * 6,
        sy: 1.8 + rng() * 1.4,
        sz: 3.8 + rng() * 4,
      };
    });

    return { canopyGeos, trees, skyline, clouds };
  }, []);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uOpacity: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            vPos = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          varying vec3 vPos;
          void main() {
            float h = clamp(vPos.y, 0.0, 1.0);
            vec3 horizon = vec3(0.82, 0.92, 0.99);
            vec3 midSky  = vec3(0.36, 0.68, 0.95);
            vec3 zenith  = vec3(0.14, 0.38, 0.76);
            vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.35, h));
            col = mix(col, zenith, smoothstep(0.30, 0.92, h));
            vec3 sunDir = normalize(vec3(-0.48, 0.42, -0.76));
            float sunDot = max(0.0, dot(vPos, sunDir));
            col += vec3(1.0, 0.92, 0.72) * pow(sunDot, 16.0) * 0.55;
            col += vec3(1.0, 0.98, 0.90) * pow(sunDot, 180.0) * 0.85;
            gl_FragColor = vec4(col, uOpacity);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  );

  skyMat.uniforms.uOpacity.value = skyOpacity;

  return (
    <group>
      {/* Sunlit Sky Dome */}
      {skyOpacity > 0.01 ? (
        <mesh material={skyMat} renderOrder={-100}>
          <sphereGeometry args={[280, 36, 28]} />
        </mesh>
      ) : null}

      {/* Fluffy Drifting 3D Park Sky Clouds */}
      {skyOpacity > 0.05 ? (
        <group>
          {parkData.clouds.map((cl, i) => (
            <group
              key={i}
              position={[cl.x + Math.sin(t * 0.12 + i) * 2.2, cl.y, cl.z]}
              scale={[cl.sx, cl.sy, cl.sz]}
            >
              <mesh renderOrder={-90}>
                <sphereGeometry args={[1, 18, 14]} />
                <meshStandardMaterial
                  color="#F8FAFC"
                  roughness={1}
                  transparent
                  opacity={0.86 * skyOpacity}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[0.7, -0.12, 0.15]} scale={[0.72, 0.75, 0.8]} renderOrder={-90}>
                <sphereGeometry args={[1, 16, 12]} />
                <meshStandardMaterial
                  color="#F1F5F9"
                  roughness={1}
                  transparent
                  opacity={0.82 * skyOpacity}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[-0.65, -0.15, -0.1]} scale={[0.78, 0.72, 0.82]} renderOrder={-90}>
                <sphereGeometry args={[1, 16, 12]} />
                <meshStandardMaterial
                  color="#F1F5F9"
                  roughness={1}
                  transparent
                  opacity={0.82 * skyOpacity}
                  depthWrite={false}
                />
              </mesh>
            </group>
          ))}
        </group>
      ) : null}

      {/* Surrounding Sunlit City Street Ground Plane (520m x 520m so horizon NEVER shows empty void!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} renderOrder={-85}>
        <planeGeometry args={[520, 520]} />
        <meshStandardMaterial color="#677380" roughness={0.94} />
      </mesh>

      {/* Sunlit Rectangular Textured City Park Ground (90m x 90m — matches CityBlocks3D center block!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow renderOrder={-80}>
        <planeGeometry args={[90, 90]} />
        <meshStandardMaterial map={groundTex} roughness={0.90} metalness={0.0} />
      </mesh>

      {/* Wooden Park Benches around the cobblestone plaza */}
      {[
        { x: -3.4, z: -2.5, ry: 0.65 },
        { x: 3.4, z: -2.6, ry: -0.68 },
        { x: -3.6, z: 2.4, ry: 2.45 },
      ].map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]} rotation={[0, b.ry, 0]}>
          <mesh position={[0, 0.44, 0]} renderOrder={-60}>
            <boxGeometry args={[1.45, 0.06, 0.44]} />
            <meshStandardMaterial color="#8B5A3C" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.76, -0.19]} rotation={[-0.18, 0, 0]} renderOrder={-60}>
            <boxGeometry args={[1.45, 0.36, 0.055]} />
            <meshStandardMaterial color="#7C4E33" roughness={0.82} />
          </mesh>
          {[-0.56, 0.56].map((lx) => (
            <mesh key={lx} position={[lx, 0.22, 0]} renderOrder={-60}>
              <boxGeometry args={[0.07, 0.44, 0.42]} />
              <meshStandardMaterial color="#1E293B" roughness={0.5} metalness={0.5} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Classic Victorian Park Lampposts */}
      {[
        [-4.5, -4.0],
        [4.5, -4.0],
        [-5.0, 4.4],
        [5.0, 4.4],
      ].map(([lx, lz], i) => (
        <group key={i} position={[lx, 0, lz]}>
          <mesh position={[0, 1.55, 0]} renderOrder={-60}>
            <cylinderGeometry args={[0.045, 0.075, 3.1, 14]} />
            <meshStandardMaterial color="#1E2B26" roughness={0.55} metalness={0.45} />
          </mesh>
          <mesh position={[0, 3.22, 0]} renderOrder={-60}>
            <sphereGeometry args={[0.18, 18, 14]} />
            <meshStandardMaterial
              color="#FFFBEB"
              emissive="#FDE68A"
              emissiveIntensity={0.65}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}

      {/* High-Poly Smooth Organic Foliage Park Trees */}
      {parkData.trees.map((tr, i) => {
        const sway = Math.sin(t * 1.1 + i * 1.3) * 0.025;
        const cGeo = parkData.canopyGeos[tr.gIdx];
        return (
          <group key={i} position={[tr.x, 0, tr.z]}>
            <mesh position={[0.4, 0.02, 0.3]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-75}>
              <planeGeometry args={[tr.r * 2.5, tr.r * 2.5]} />
              <meshBasicMaterial map={shadowTex} transparent opacity={0.65} depthWrite={false} />
            </mesh>
            <mesh position={[0, tr.h * 0.36, 0]} renderOrder={-65}>
              <cylinderGeometry args={[tr.r * 0.11, tr.r * 0.19, tr.h * 0.72, 14]} />
              <meshStandardMaterial color="#593B28" roughness={0.92} />
            </mesh>
            <group position={[0, tr.h * 0.76, 0]} rotation={[0, i * 1.1, sway]}>
              <mesh geometry={cGeo} scale={[tr.r, tr.r, tr.r]} renderOrder={-62}>
                <meshStandardMaterial color={tr.col} roughness={0.86} />
              </mesh>
              <mesh
                geometry={cGeo}
                position={[tr.r * 0.44, tr.r * 0.24, tr.r * 0.24]}
                scale={[tr.r * 0.74, tr.r * 0.74, tr.r * 0.74]}
                renderOrder={-61}
              >
                <meshStandardMaterial color={tr.colTop} roughness={0.84} />
              </mesh>
              <mesh
                geometry={cGeo}
                position={[-tr.r * 0.42, tr.r * 0.18, -tr.r * 0.22]}
                scale={[tr.r * 0.76, tr.r * 0.76, tr.r * 0.76]}
                renderOrder={-61}
              >
                <meshStandardMaterial color={tr.col} roughness={0.86} />
              </mesh>
              <mesh
                geometry={cGeo}
                position={[0, tr.r * 0.58, 0]}
                scale={[tr.r * 0.66, tr.r * 0.66, tr.r * 0.66]}
                renderOrder={-60}
              >
                <meshStandardMaterial color={tr.colTop} roughness={0.82} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* Surrounding Sunlit City Skyline Towers beyond the rectangular park perimeter */}
      {parkData.skyline.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2 - 0.1, b.z]} renderOrder={-72}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial map={buildingTex} color={b.col} roughness={0.38} metalness={0.28} />
        </mesh>
      ))}
    </group>
  );
};

/** Helper calculating sky opacity that stays bright in the park and dissolves cleanly as camera arcs overhead. */
export const parkSkyOpacity = (camLog: number): number =>
  1 - smoothstep(0.85, 1.40, camLog);
