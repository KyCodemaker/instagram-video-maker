import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as SDF from "../../shared/scale-zoom/sdfMesh";
import { cloth, glow, leather, matte, metal, seeded, wood } from "./materials";
import { solid } from "./models";
import { base, dust, place, spot, type Look } from "./looks";
import { adventurer, c01, cap, ell, erode, fbm3, fogCard, groundY, jungle, mossPaint, n3, net, rockMat, stalker, tufts, v, type V3 } from "./island";

const { smin, smax } = SDF;
type Inst = { m: THREE.Matrix4; c?: THREE.Color };
const many = (g: THREE.BufferGeometry, mat: THREE.Material, list: Inst[], shadow = true) => {
  const o = new THREE.InstancedMesh(g, mat, list.length);
  list.forEach((e, i) => { o.setMatrixAt(i, e.m); if (e.c) o.setColorAt(i, e.c); });
  o.castShadow = o.receiveShadow = shadow; return o;
};
const xf = (p: THREE.Vector3, r: V3, s: number | V3, order: THREE.EulerOrder = "YXZ") =>
  new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, order)), typeof s === "number" ? v(s, s, s) : v(...s));
const iron = (color = "#4a4440", rough = 0.5) => { const m = metal(color, rough); m.metalness = 0.82; m.bumpMap = leather("#000").bumpMap; m.bumpScale = 1.6; return m; };
/** Walk a ray in until it touches the surface, so things can be sewn onto it. */
const land = (sdf: SDF.SdfFn, from: THREE.Vector3, dir: THREE.Vector3) => {
  const p = from.clone();
  for (let i = 0; i < 70; i++) { const d = sdf(p.x, p.y, p.z); if (d < 0.004) return p; p.addScaledVector(dir, d * 0.8); }
  return null;
};

type Paw = { hide: THREE.BufferGeometry; fur: THREE.BufferGeometry; tips: V3[] };
/**
 * A monkey's paw. Wrist at 0, fingers up +Y, palm to +Z, furred forearm below.
 * What makes it a monkey and not a person: a long narrow palm with fat pads, a stub of a thumb set low,
 * bare black skin, and thick fur that runs down the arm and over the back of the hand.
 */
const monkeyPaw = (folded: number[], furDown: boolean, seed: number): Paw => {
  const L = furDown ? 0.42 : 0.2;
  const F = [-0.132, -0.045, 0.045, 0.128].map((x, i) => {
    const l = [0.45, 0.53, 0.52, 0.42][i], c = folded.includes(i), p: V3[] = [[x, 0.45 - Math.abs(x) * 0.25, 0.012]];
    let a = c ? 1.15 : 0.02 + 0.05 * i;
    [0.42, 0.33, 0.25].forEach((f, k) => { const q = p[k], m = l * f * (c ? 0.92 : 1); p.push([q[0] + x * (c ? -0.05 : 0.42) * m, q[1] + Math.cos(a) * m, q[2] + Math.sin(a) * m]); a += c ? 1.25 : 0.5 + 0.09 * ((i + seed) % 3); });
    return p;
  });
  const sdf: SDF.SdfFn = (x, y, z) => {
    let d = smin(ell(x, y, z, [0, 0.27, 0], [0.175, 0.26, 0.062]), ell(x, y, z, [0, 0.41, 0], [0.18, 0.1, 0.055]), 0.05);
    d = smin(d, SDF.sdOvalCapsule(x, y, z, 0, -L, -0.01, 0, 0.08, 0, 0.088, 0.088, 0.8), 0.07);
    F.forEach(([b]) => { d = smin(d, ell(x, y, z, [b[0], 0.395, 0.05], [0.043, 0.05, 0.036]), 0.022); });
    d = smin(d, ell(x, y, z, [0.095, 0.17, 0.052], [0.062, 0.12, 0.045]), 0.03);
    d = smin(d, ell(x, y, z, [-0.092, 0.17, 0.046], [0.05, 0.13, 0.04]), 0.03);
    d = smax(d, -cap(x, y, z, [-0.14, 0.32, 0.085], [0.12, 0.285, 0.085], 0.014, 0.014), 0.025);
    d = smax(d, -cap(x, y, z, [0.0, 0.08, 0.08], [0.02, 0.31, 0.085], 0.012, 0.016), 0.025);
    F.forEach((p) => {
      let f = Math.min(cap(x, y, z, p[0], p[1], 0.047, 0.041), cap(x, y, z, p[1], p[2], 0.04, 0.036), cap(x, y, z, p[2], p[3], 0.036, 0.033));
      f = smin(f, ell(x, y, z, p[1], [0.049, 0.045, 0.047]), 0.012); f = smin(f, ell(x, y, z, p[2], [0.043, 0.04, 0.042]), 0.012);
      d = smin(d, smin(f, ell(x, y, z, p[3], [0.038, 0.036, 0.036]), 0.012), 0.016);
    });
    const th = smin(cap(x, y, z, [0.12, 0.07, 0.03], [0.215, 0.14, 0.07], 0.046, 0.038), cap(x, y, z, [0.215, 0.14, 0.07], [0.225, 0.215, 0.11], 0.037, 0.029), 0.015);
    d = smin(d, th, 0.03);
    return d + 0.0028 * Math.sin(y * 150 + Math.sin(x * 40) * 1.5) * c01(1 - Math.abs(z) * 3) + 0.006 * (n3(x * 22, y * 22, z * 22) - 0.5);
  };
  const up = v(0, 1, 0), root = new THREE.Color("#241d15"), tipC = new THREE.Color("#a2957a"), parts: THREE.BufferGeometry[] = [];
  const strand = (p: THREE.Vector3, d: THREE.Vector3, l: number, r: number, k: number) => {
    const g = new THREE.ConeGeometry(r, l, 3, 2), c = new Float32Array(g.attributes.position.count * 3), q = g.attributes.position; g.translate(0, l * 0.45, 0);
    for (let i = 0; i < q.count; i++) { const t = c01(q.getY(i) / l), o = root.clone().lerp(tipC, t * k); c.set([o.r, o.g, o.b], i * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); g.translate(p.x, p.y, p.z); parts.push(g);
  };
  const flow = furDown ? -1 : 1;
  for (let i = 0; i < 1100; i++) {
    const a = seeded(i, 1, seed + 50) * 6.283, y = -L - 0.1 + seeded(i, 2, seed + 50) * (L + 0.2), r = 0.084 * (y < -L ? Math.sqrt(Math.max(0.02, 1 - ((y + L) / 0.13) ** 2)) : 1);
    strand(v(Math.sin(a) * r, y, Math.cos(a) * r * 0.8), v(Math.sin(a) * 0.4 + (seeded(i, 5, seed) - 0.5) * 0.7, flow, Math.cos(a) * 0.55 + (seeded(i, 6, seed) - 0.5) * 0.5), 0.055 + 0.065 * seeded(i, 3, seed + 50), 0.0075, 0.35 + 0.65 * seeded(i, 4, seed + 50));
  }
  for (let i = 0; i < 620; i++) { // over the back of the hand, fringing its edges
    const u = (seeded(i, 1, seed + 60) - 0.5) * 2, y = seeded(i, 2, seed + 60) * 0.47;
    strand(v(u * 0.165, y, -0.05 * Math.sqrt(Math.max(0, 1 - u * u)) - 0.004), v(u * 0.85, 0.9, -0.55), 0.06 + 0.07 * seeded(i, 3, seed + 60), 0.008, 0.35 + 0.6 * seeded(i, 4, seed + 60));
  }
  F.forEach((p, i) => { // fur creeps down the back of each finger, then a hooked nail
    for (let k = 0; k < 90; k++) {
      const t = seeded(k, i, seed + 70), q = t < 0.6 ? 0 : 1, f = q ? (t - 0.6) / 0.4 : t / 0.6, A = v(...p[q]), B = v(...p[q + 1]), d = B.clone().sub(A).normalize(), n = new THREE.Vector3().crossVectors(d, v(1, 0, 0)).normalize(), w = (seeded(k, i, seed + 71) - 0.5) * 2;
      if (n.z > 0) n.negate();
      const at = A.lerp(B, f * (q ? 0.6 : 1)).addScaledVector(n, 0.034 * Math.sqrt(1 - w * w)).add(v(w * 0.04, 0, 0));
      strand(at, d.clone().add(v(w * 0.55, 0, 0)).addScaledVector(n, 0.35), 0.05 + 0.05 * seeded(k, i, seed + 72), 0.007, 0.3 + 0.6 * seeded(k, i, seed + 73));
    }
    const d = v(...p[3]).sub(v(...p[2])).normalize(); strand(v(...p[3]).addScaledVector(d, 0.012), d.add(v(0, 0, 0.45)), 0.085, 0.024, 0.0);
  });
  const hide = net([-0.32, -0.48, -0.16], [0.34, 1.05, 0.5], 0.0165, sdf), hp = hide.attributes.position, hn = hide.attributes.normal, hc = new Float32Array(hp.count * 3);
  const black = new THREE.Color("#241a18"), pad = new THREE.Color("#7a574a"), o = new THREE.Color();
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), k = n3(x * 14, y * 14, z * 14);
    o.copy(black).lerp(pad, c01((z - 0.052) * 26) * c01(hn.getZ(i) * 1.6 - 0.35) * (0.35 + 0.65 * k)).multiplyScalar((0.65 + 0.7 * k) * (y < -0.05 ? 0.3 : 1)); hc.set([o.r, o.g, o.b], i * 3);
  }
  hide.setAttribute("color", new THREE.BufferAttribute(hc, 3));
  const fur = mergeGeometries(parts)!; [hide, fur].forEach((g) => { g.scale(0.84, 1, 1); g.computeVertexNormals(); });
  return { hide, fur, tips: F.filter((_, i) => !folded.includes(i)).map((p) => [p[3][0] * 0.84, p[3][1], p[3][2]] as V3) };
};
const hideMat = () => { const m = leather("#ffffff", 0.48); m.vertexColors = true; m.bumpScale = 1.2; return m; };
const furMat = () => { const m = matte("#ffffff", 0.8); m.vertexColors = true; return m; };
const FLAME = () => new THREE.LatheGeometry([[0, 0], [0.16, 0.1], [0.23, 0.3], [0.16, 0.65], [0, 1.2]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
/** The wish-light: every finger still standing is a wish left, and burns. Spent wishes stay folded. */
const wishLight = (folded: number[], seed: number) => {
  const g = new THREE.Group(), p = monkeyPaw(folded, true, seed);
  g.add(solid(p.hide, hideMat()), solid(p.fur, furMat()));
  p.tips.forEach(([x, y, z]) => g.add(place(new THREE.Mesh(FLAME(), glow("#ff9a3c", 4)), v(x, y + 0.025, z), [0, 0, 0], 0.17)));
  return g;
};

/** The mask: a baboon's face, cut off, dried and stitched on. Almost a man's. */
const maskFace = () => {
  const g = new THREE.Group();
  const lipY = (ax: number, z: number) => -0.5 + 0.16 * c01((ax - 0.12) * 2.4) - (z - 0.9) * 0.16;
  const sdf: SDF.SdfFn = (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y, z, [0, 0.32, -0.12], [0.72, 0.76, 0.8]);
    d = smin(d, cap(ax, y, z, [0.04, 0.3, 0.68], [0.5, 0.33, 0.44], 0.125, 0.12), 0.1); // one hard shelf of brow
    d = smin(d, cap(x, y, z, [0, 0.0, 0.52], [0, -0.33, 1.12], 0.29, 0.25), 0.16); // the long muzzle
    d = smin(d, cap(ax, y, z, [0.135, 0.1, 0.78], [0.175, -0.2, 1.24], 0.085, 0.1), 0.06); // ridges down each side of the nose
    d = smin(d, cap(x, y, z, [0, 0.16, 0.74], [0, -0.2, 1.36], 0.07, 0.1), 0.06);
    d = smin(d, ell(x, y, z, [0, -0.235, 1.37], [0.15, 0.09, 0.09]), 0.05);
    d = smin(d, cap(ax, y, z, [0.5, 0.06, 0.4], [0.36, -0.1, 0.66], 0.1, 0.09), 0.1); // cheekbones, too human
    d = smin(d, cap(x, y, z, [0, -0.62, 0.3], [0, -0.79, 0.98], 0.32, 0.2), 0.12); // slack jaw
    d = smax(d, -ell(ax, y, z, [0.5, -0.32, 0.72], [0.17, 0.26, 0.3]), 0.12); // starved cheeks
    d = smax(d, -ell(ax, y, z, [0.205, 0.135, 0.86], [0.112, 0.074 - (ax - 0.2) * 0.12, 0.24]), 0.035);
    d = smax(d, -cap(ax, y, z, [0.052, -0.26, 1.5], [0.095, -0.2, 1.36], 0.034, 0.028), 0.025);
    d = smax(d, -Math.max(Math.abs(y - lipY(ax, z) + 0.035) - 0.082 * c01(1.15 - ax * 2.2), 0.5 - z, ax - 0.46), 0.03); // the grin
    for (let k = 0; k < 4; k++) d += 0.011 * Math.exp(-(((y - 0.0 + k * 0.085 - (ax - 0.2) * 0.55) / 0.016) ** 2)) * c01((ax - 0.13) * 14) * c01((0.36 - ax) * 9) * c01((z - 0.7) * 5); // furrows
    d += 0.012 * Math.sin(y * 44 + 3 * Math.sin(x * 5)) * c01((y - 0.42) * 6) * c01((0.8 - y) * 5) * c01(z * 3);
    d = smax(d, -(Math.hypot(x - 0.035 * Math.sin(y * 11), z - 0.78 + (y - 0.35) ** 2 * 0.6) - 0.02 + (y < 0.4 || y > 1 ? 1 : 0)), 0.02);
    return d + 0.02 * (n3(x * 9, y * 9, z * 9) - 0.5) + 0.01 * (n3(x * 26, y * 26, z * 26) - 0.5);
  };
  const geo = SDF.buildSurfaceNetsGeometry({ boundsMin: [-0.95, -1.15, -0.95], boundsMax: [0.95, 1.15, 1.6], dims: [103, 125, 138], sdf, smoothPasses: 1, uvFn: (x, y, z, nx, ny) => (Math.abs(nx) > 0.6 ? [z * 2, y * 2] : Math.abs(ny) > 0.7 ? [x * 2, z * 2] : [x * 2, y * 2]) }), p = geo.attributes.position, c = new Float32Array(p.count * 3);
  const ash = new THREE.Color("#4d4442"), blood = new THREE.Color("#5a0f0c"), pale = new THREE.Color("#8b7a70"), dark = new THREE.Color("#120b0a"), o = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(x), k = n3(x * 6, y * 6, z * 6), inMouth = c01(1 - Math.abs(y - lipY(ax, z) + 0.035) / 0.1) * c01((z - 0.55) * 4);
    o.copy(ash).lerp(pale, c01((ax - 0.1) * 9) * c01((0.34 - ax) * 8) * c01((z - 0.7) * 4) * 0.8);
    o.lerp(blood, c01(1.25 - ax * 8.5 + (k - 0.5)) * c01((z - 0.72) * 5) * c01((y + 0.42) * 6) * 0.9).lerp(blood, c01((Math.abs(y + 0.44) < 0.16 ? 0.4 : 0) * c01((z - 0.8) * 3)));
    o.lerp(dark, Math.max(inMouth * 0.92, c01(1.5 - Math.hypot((ax - 0.205) / 0.16, (y - 0.13) / 0.12)) * 0.85)).multiplyScalar(0.55 + 0.8 * k); c.set([o.r, o.g, o.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3)); const m = leather("#ffffff", 0.52); m.vertexColors = true; m.bumpScale = 1.4; g.add(solid(geo, m));
  // teeth: a person's front teeth between a baboon's fangs
  const ivory = matte("#6f5a3a", 0.5); ivory.clearcoat = 0.25;
  const arc = (t: number, up: number): V3 => { const x = t * 0.235, z = 1.26 - 1.9 * x * x - 0.05 * (up < 0 ? 2.6 : 0); return [x, lipY(Math.abs(x), z) + (up > 0 ? 0.03 : -0.105), z]; };
  for (const up of [1, -1]) for (let i = -3; i <= 3; i++) {
    const q = arc(i / 3.6, up), w = Math.abs(i) < 2 ? 0.029 : 0.024;
    const t = solid(net([-0.06, -0.08, -0.05], [0.06, 0.08, 0.05], 0.007, (x, y, z) => SDF.sdRoundBox(x, y, z, 0, 0, 0, w * 0.6, 0.032, 0.006, 0.014)), ivory);
    g.add(place(t, v(...q), [0, -i * 0.13, (seeded(i + 5, up + 2, 7) - 0.5) * 0.34], 0.82 + 0.3 * seeded(i + 5, up + 2, 8)));
  }
  for (const s of [-1, 1]) for (const [y0, l, z, x] of [[0.05, 0.36, 1.12, 0.222], [-0.12, -0.2, 1.06, 0.2]]) {
    const y = lipY(x, z) + y0; g.add(solid(net([s * x - 0.09, y - 0.42, z - 0.12], [s * x + 0.09, y + 0.28, z + 0.16], 0.0095, (X, Y, Z) => smin(cap(X, Y, Z, [s * x, y, z], [s * (x + 0.012), y - l * 0.55, z + 0.035], 0.037, 0.025), cap(X, Y, Z, [s * (x + 0.012), y - l * 0.55, z + 0.035], [s * (x + 0.005), y - l, z + 0.0], 0.025, 0.004), 0.01)), ivory));
  }
  // thread: up the brow and out from the corners of the mouth
  const thread = matte("#0a0605", 0.7), touch = (x: number, y: number) => land(sdf, v(x, y, 2), v(0, 0, -1));
  const stitch = (x: number, y: number, dx: number, dy: number) => { const a = touch(x - dx, y - dy), b = touch(x + dx, y + dy), m0 = touch(x, y); if (a && b && m0) g.add(solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m0.add(v(0, 0, 0.022)), b]), 10, 0.0095, 6), thread)); };
  for (let i = 0; i < 7; i++) stitch(0.035 * Math.sin((0.46 + i * 0.075) * 11), 0.46 + i * 0.075, 0.062, 0.018 * (i % 2 ? 1 : -1));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) stitch(s * (0.36 + i * 0.05), -0.33 + i * 0.075, 0.02, 0.05);
  return g;
};

/** Invented wish-marks: rings, ticks and claw cuts. Deliberately not real runes. */
const mark = (id: number, w: number) => {
  const parts: THREE.BufferGeometry[] = [], bar = (x0: number, y0: number, x1: number, y1: number) => {
    const l = Math.hypot(x1 - x0, y1 - y0), g = new THREE.BoxGeometry(l + w, w, w * 0.6); g.rotateZ(Math.atan2(y1 - y0, x1 - x0)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); parts.push(g);
  };
  const ring = (r: number, a: number) => { const g = new THREE.TorusGeometry(r, w * 0.5, 6, 40, a); g.rotateZ(id * 1.3); parts.push(g); };
  if (id % 3 !== 1) ring(0.34, 4.4);
  const cut = (x: number, l: number) => { bar(x - 0.05, l, x + 0.02, 0); bar(x + 0.02, 0, x - 0.03, -l); };
  if (id % 3 === 0) { cut(-0.13, 0.2); cut(0.02, 0.26); cut(0.17, 0.19); }
  if (id % 3 === 1) { cut(-0.2, 0.3); cut(-0.02, 0.42); cut(0.16, 0.33); }
  if (id % 3 === 2) [0, 1, 2, 3, 4].forEach((q) => { const a = q * 0.62 + 0.3; bar(Math.cos(a) * 0.12, Math.sin(a) * 0.12, Math.cos(a) * 0.27, Math.sin(a) * 0.27); });
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
};

/** The axe. Haft along Y with the head's eye at 0; the blade faces +X. */
const axe = (haft: number, heat: number) => {
  const g = new THREE.Group(), out = new THREE.Shape();
  out.moveTo(-0.34, 0.34); out.lineTo(0.42, 0.3); out.quadraticCurveTo(1.2, 0.42, 1.95, 1.35); out.quadraticCurveTo(2.62, -0.2, 2.0, -2.15); out.quadraticCurveTo(1.55, -0.95, 0.5, -0.36); out.lineTo(-0.34, -0.34); out.closePath();
  const P = out.getPoints(14);
  const poly = (x: number, y: number) => {
    let d = 1e9, s = 1;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const ex = P[j].x - P[i].x, ey = P[j].y - P[i].y, wx = x - P[i].x, wy = y - P[i].y, t = c01((wx * ex + wy * ey) / Math.max(1e-9, ex * ex + ey * ey));
      d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
      const a = y >= P[i].y, b = y < P[j].y, c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s;
    }
    return s * Math.sqrt(d);
  };
  const th = (x: number) => 0.24 - 0.17 * c01(x / 1.0) - 0.055 * c01((x - 1.5) / 0.8);
  g.add(solid(net([-0.5, -2.3, -0.34], [2.6, 1.5, 0.34], 0.034, (x, y, z) => {
    const e = poly(x, y), nick = 0.07 * Math.max(0, n3(y * 5, 2, 1) - 0.62) * 4;
    return smax(e + nick, Math.abs(z) - th(x) * (0.35 + 0.65 * c01(-e * 4)), 0.03) + 0.012 * (n3(x * 6, y * 6, z * 6) - 0.5);
  }), iron("#6a625c", 0.42)));
  const hot = glow("#ff2606", heat);
  for (let i = 0; i < 9; i++) { const t = i / 8, x = 1.62 + 0.32 * Math.sin(t * 2.6) - 0.02 * i, y = 0.85 - t * 2.25; [1, -1].forEach((f) => g.add(place(new THREE.Mesh(mark(i, 0.045), hot), v(x, y, f * (th(x) + 0.004)), [0, 0, -0.1], 0.3))); }
  const h = solid(new THREE.CylinderGeometry(0.17, 0.2, haft, 28, 40), wood("#4a2a17", [1, 5], 0.6)); h.position.y = -haft / 2 + 0.75; g.add(h);
  for (let i = 0; i < 7; i++) g.add(place(solid(new THREE.CylinderGeometry(0.235, 0.235, 0.2, 28), iron()), v(0, -1.1 - i * haft * 0.13, 0)));
  const charm = monkeyPaw([0, 1], false, 9), cm = hideMat(), cf = furMat();
  for (let i = 0; i < 3; i++) for (const [gg, mm] of [[charm.hide, cm], [charm.fur, cf]] as const) g.add(place(solid(gg, mm), v(Math.cos(i * 1.5) * 0.3, -1.35 - 0.12 * i, 0.12 + Math.sin(i * 1.5) * 0.22), [0, 0.4 - i * 0.5, Math.PI + 0.12 * (i - 1)], 0.95));
  return g;
};

/** Everything he wears is measured in head units, with the helm at 0. */
const giant = (o: { axeAt: V3; axeRot: V3; grip: number; eye: number; heat: number; dense: number }) => {
  const g = new THREE.Group();
  const torso: SDF.SdfFn = (x, y, z) => {
    let d = SDF.sdOvalCapsule(x, y, z, 0, -3.1, -0.3, 0, -8, -0.3, 1.75, 1.7, 0.72);
    return smin(d, cap(Math.abs(x), y, z, [0.4, -1.75, -0.4], [2.2, -2.35, -0.35], 0.72, 0.85), 0.5);
  };
  const mantle: SDF.SdfFn = (x, y, z) => {
    let d = torso(x, y, z) - 0.17;
    d = smin(d, ell(Math.abs(x), y, z, [2.35, -2.45, -0.3], [1.0, 0.95, 1.0]), 0.35);
    return smax(d, -(y + 3.5 + 0.3 * Math.sin(x * 3.1)), 0.15) + 0.06 * (n3(x * 2, y * 2, z * 2) - 0.5);
  };
  // hide body under the pelts: fur and leather only
  g.add(solid(net([-3.4, -8.4, -2], [3.4, -0.9, 1.6], 0.085, torso), leather("#1a1412", 0.7)));
  // pelts, then paw upon paw sewn over them
  const fur = net([-3.7, -4.1, -1.9], [3.7, -0.8, 1.7], 0.085, mantle);
  g.add(solid(fur, leather("#20140d", 0.95)));
  const p = fur.attributes.position, nn = fur.attributes.normal, hair = new THREE.ConeGeometry(0.02, 0.42, 3, 1); hair.translate(0, 0.17, 0);
  const strands: Inst[] = [], N = v(0, 0, 0), Q = new THREE.Quaternion();
  for (let i = 0; i < o.dense; i++) {
    const j = Math.floor(seeded(i, 1, 81) * p.count); N.fromBufferAttribute(nn, j); N.multiplyScalar(0.62); N.y -= 0.75; N.x += (seeded(i, 2, 81) - 0.5) * 0.7; N.z += (seeded(i, 3, 81) - 0.5) * 0.5; N.normalize();
    const s = 0.6 + seeded(i, 4, 81) * 0.85, t = seeded(i, 5, 81);
    strands.push({ m: new THREE.Matrix4().compose(v(p.getX(j), p.getY(j), p.getZ(j)), Q.setFromUnitVectors(v(0, 1, 0), N).clone(), v(s, s, s)), c: new THREE.Color().setHSL(0.075 + t * 0.03, 0.36, 0.03 + t * t * 0.13) });
  }
  g.add(many(hair, matte("#ffffff", 0.85), strands));
  const kinds = [monkeyPaw([3], false, 1), monkeyPaw([0, 1], false, 2), monkeyPaw([0, 1, 2], false, 3)], sets: Inst[][] = [[], [], []];
  const cord: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 4; r++) for (let i = -4; i <= 4; i++) {
    const a = ((i + (r % 2) * 0.5) / 4) * 1.3, y = -1.45 - r * 1.02 - 0.12 * Math.abs(Math.sin(a)); if (r % 2 && i === 4) continue;
    const anchor = v(Math.sin(a) * 2.4, y - 0.2, -0.3), from = v(Math.sin(a) * 4.4, y + 0.7, 0.4 + Math.cos(a) * 3.6), q = land(mantle, from, anchor.sub(from).normalize()); if (!q) continue;
    const e = 0.06, nrm = v(mantle(q.x + e, q.y, q.z) - mantle(q.x - e, q.y, q.z), mantle(q.x, q.y + e, q.z) - mantle(q.x, q.y - e, q.z), mantle(q.x, q.y, q.z + e) - mantle(q.x, q.y, q.z - e)).normalize();
    nrm.y *= 0.45; nrm.normalize();
    const up = v(0, 1, 0).addScaledVector(nrm, -nrm.y).normalize(), right = new THREE.Vector3().crossVectors(up, nrm), t = seeded(i + 9, r, 23), s = 1.62 + t * 0.24;
    const m = new THREE.Matrix4().makeBasis(right, up, nrm).setPosition(q.addScaledVector(nrm, 0.3 + (3 - r) * 0.1)).multiply(xf(v(0, 0, 0), [0.08, (t - 0.5) * 0.5, Math.PI + (seeded(i + 9, r, 29) - 0.5) * 0.4], s));
    const kind = (i + 9 + r * 2) % 3; sets[kind].push({ m });
    for (let w = 0; w < 3; w++) { const T = new THREE.TorusGeometry(0.108, 0.011, 7, 28); T.rotateX(Math.PI / 2 + 0.1 * (w % 2 ? 1 : -1)); T.scale(1, 1, 0.86); T.translate(0, -0.13 + w * 0.024, 0); T.applyMatrix4(m); cord.push(T); }
  }
  const hm = hideMat(), fm = furMat(); hm.color.set("#a3928c"); fm.color.set("#75604e"); sets.forEach((l, i) => g.add(many(kinds[i].hide, hm, l), many(kinds[i].fur, fm, l)));
  g.add(solid(mergeGeometries(cord)!, cloth("#4a0a0c", 2, 0.75)));
  // the baboon-face mask in its own mane, two small embers behind it
  const F = new THREE.Group(); F.add(maskFace());
  const ec = document.createElement("canvas"); ec.width = ec.height = 256; const ex = ec.getContext("2d")!, eg = ex.createRadialGradient(128, 128, 0, 128, 128, 128);
  ([[0, "#fff0b0"], [0.09, "#ffb040"], [0.2, "#ff4a0a"], [0.36, "#8a0e02"], [0.62, "#1c0200"], [1, "#000000"]] as const).forEach(([t, c]) => eg.addColorStop(t, c)); ex.fillStyle = eg; ex.fillRect(0, 0, 256, 256);
  const em = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ec), color: new THREE.Color(o.eye, o.eye, o.eye), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }); em.map!.colorSpace = THREE.SRGBColorSpace;
  for (const s of [-1, 1]) F.add(place(new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.17), em), v(s * 0.2, 0.125, 0.8)));
  const lock = new THREE.ConeGeometry(0.0145, 1, 3, 5), lp = lock.attributes.position; lock.translate(0, 0.47, 0);
  for (let i = 0; i < lp.count; i++) lp.setZ(i, lp.getZ(i) - lp.getY(i) ** 2 * 0.22);
  lock.computeVertexNormals();
  const mane: Inst[] = [], dn = v(0, 0, 0);
  for (let i = 0; i < Math.round(o.dense * 1.1); i++) {
    const a = seeded(i, 1, 131) * 6.283, k = seeded(i, 2, 131), low = c01(-Math.cos(a)), R = 0.66 + 0.2 * k, z = 0.36 - k * 1.1;
    dn.set(Math.sin(a) * (0.75 + 0.25 * k), Math.max(-0.2, Math.cos(a)) * 0.45 - 0.62, -0.05 - k * 0.8 - 0.5 * c01(Math.cos(a))).add(v((seeded(i, 3, 131) - 0.5) * 0.4, (seeded(i, 4, 131) - 0.5) * 0.4, 0)).normalize();
    const l = (0.4 + 0.45 * seeded(i, 5, 131)) * (0.6 + 0.75 * Math.abs(Math.sin(a)) + 0.35 * low), t = seeded(i, 6, 131);
    mane.push({ m: new THREE.Matrix4().compose(v(Math.sin(a) * R, 0.16 + Math.cos(a) * (R + 0.1) - low * 0.22, z), new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), dn), v(1, l, 1)), c: new THREE.Color().setHSL(0.085 + t * 0.025, 0.26, 0.025 + t * t * 0.17) });
  }
  F.add(many(lock, matte("#ffffff", 0.75), mane)); F.add(solid(net([-1.2, -1.5, -1.5], [1.2, 1.2, 0.6], 0.05, (x, y, z) => smin(ell(x, y, z, [0, 0.1, -0.5], [0.86, 0.85, 0.75]), ell(x, y, z, [0, -0.75, -0.35], [0.7, 0.6, 0.55]), 0.2)), matte("#0d0805", 0.95)));
  const ruff: Inst[] = [];
  for (let i = 0; i < 2600; i++) {
    const a = seeded(i, 1, 151) * 6.283, k = seeded(i, 2, 151), top = c01(Math.cos(a)), t = seeded(i, 6, 151);
    const at = v(Math.sin(a) * (0.6 + 0.12 * k), 0.12 + Math.cos(a) * (0.68 + 0.1 * k) - 0.2 * c01(-Math.cos(a)), 0.3 - k * 0.35 + 0.12 * c01(-Math.cos(a)));
    dn.set(Math.sin(a) * 0.8, 0.5 * top - 0.55 * (1 - top), 0.1 - 0.75 * top).add(v((seeded(i, 3, 151) - 0.5) * 0.5, (seeded(i, 4, 151) - 0.5) * 0.4, 0.15 * seeded(i, 5, 151))).normalize();
    ruff.push({ m: new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), dn), v(0.9, 0.26 + 0.24 * seeded(i, 7, 151), 0.9)), c: new THREE.Color().setHSL(0.085, 0.22, 0.03 + t * t * 0.2) });
  }
  for (let i = 0; i < 1500; i++) { // the mane creeps over the crown, swept back
    const x = (seeded(i, 1, 171) - 0.5) * 1.3, z = 0.32 - seeded(i, 2, 171) * 0.9, h = 1 - (x / 0.74) ** 2 - ((z + 0.12) / 0.82) ** 2, t = seeded(i, 3, 171); if (h <= 0.02) continue;
    dn.set(x * 0.7 + (seeded(i, 4, 171) - 0.5) * 0.4, 0.42, -0.75).normalize();
    ruff.push({ m: new THREE.Matrix4().compose(v(x, 0.3 + 0.76 * Math.sqrt(h), z), new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), dn), v(0.9, 0.2 + 0.24 * seeded(i, 5, 171), 0.9)), c: new THREE.Color().setHSL(0.085, 0.22, 0.03 + t * t * 0.2) });
  }
  F.add(many(lock, matte("#ffffff", 0.75), ruff)); F.scale.setScalar(1.12); g.add(F);
  // wish-lights stand along both shoulders
  const lit = [wishLight([], 11), wishLight([0], 12), wishLight([0, 1], 13), wishLight([0, 1, 2], 14)];
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1, k = Math.floor(i / 2) / 5, q = land(mantle, v(s * (1.3 + 1.75 * k), 1.5, -0.25 - 0.5 * seeded(i, 3, 93)), v(0, -1, 0)); if (!q) continue;
    g.add(place(lit[(i * 3 + (i >> 2)) % 4].clone(), q.add(v(0, 0.3, 0)), [0.05, -s * 0.12 + (seeded(i, 4, 93) - 0.5) * 0.7, -s * (0.03 + 0.12 * k)], 1.0 + 0.3 * seeded(i, 5, 93)));
  }
  // axe and the fist round it
  const A = new THREE.Group(); const ax = axe(14, o.heat); ax.scale.setScalar(0.82); A.add(ax);
  const fist = net([-0.75, -0.62, -0.75], [0.75, 0.72, 0.75], 0.03, (x, y, z) => {
    let d = 9;
    [-0.42, -0.14, 0.14, 0.42].forEach((fy, i) => { const k = [0.13, 0.15, 0.155, 0.145][i]; d = smin(d, Math.hypot(Math.hypot(x, z) - 0.34, y - fy) - k, 0.03); });
    d = smin(d, SDF.sdRoundBox(x, y, z, 0.1, 0.0, -0.42, 0.24, 0.4, 0.06, 0.14), 0.12);
    return smin(d, cap(x, y, z, [-0.36, 0.36, -0.1], [0.06, 0.55, 0.42], 0.15, 0.11), 0.05);
  });
  A.add(place(solid(fist, leather("#1c1310", 0.5)), v(0, o.grip, 0)));
  A.position.set(...o.axeAt); A.rotation.set(...o.axeRot); A.updateMatrix(); g.add(A);
  const hand = v(0, o.grip, -0.35).applyMatrix4(A.matrix), side = Math.sign(o.axeAt[0]) || 1;
  const sh: V3 = [side * 2.6, -2.7, -0.3], el: V3 = [side * 3.3, Math.min(hand.y - 0.5, -4.4), 0.5], wr: V3 = [hand.x, hand.y, hand.z];
  const armS: SDF.SdfFn = (x, y, z) => smin(cap(x, y, z, sh, el, 0.74, 0.6), cap(x, y, z, el, wr, 0.62, 0.36), 0.15) + 0.04 * (n3(x * 3, y * 3, z * 3) - 0.5);
  const lo = [0, 1, 2].map((i) => Math.min(sh[i], el[i], wr[i]) - 0.9) as V3, hi = [0, 1, 2].map((i) => Math.max(sh[i], el[i], wr[i]) + 0.9) as V3;
  g.add(solid(net(lo, hi, 0.07, armS), leather("#241812", 0.7)));
  for (let i = 0; i < 5; i++) { const t = 0.42 + i * 0.12, c = v(...el).lerp(v(...wr), t), r = solid(new THREE.CylinderGeometry(0.6 - t * 0.22, 0.62 - t * 0.22, 0.1, 28, 1), leather("#4a2c1a", 0.7)); r.position.copy(c); r.quaternion.setFromUnitVectors(v(0, 1, 0), v(...wr).sub(v(...el)).normalize()); g.add(r); }
  return g;
};

/** Clinker-built longship, long dead: missing strakes, bare ribs, a rag of red sail. */
const longship = () => {
  const g = new THREE.Group(), L = 4.2;
  const at = (u: number, t: number, o = 0) => { const w = 1.05 * (1 - Math.pow(Math.abs(u), 2.4)) + 0.03 + o, k = 0.85 * Math.pow(Math.abs(u), 4), s = 0.95 + 1.35 * Math.pow(Math.abs(u), 3); return v(u * L, k + (s - k) * (1 - Math.cos(t * 1.5)) , w * Math.pow(Math.sin(t * 1.5), 0.75)); };
  const pos: number[] = [], col: number[] = [];
  for (const side of [-1, 1]) for (let k = 0; k < 8; k++) for (let i = 0; i < 90; i++) {
    const u0 = -1 + i / 45, u1 = u0 + 1 / 45, um = u0;
    if (n3(um * 3.2 + side * 9, k * 0.9, 3) > 0.61 - 0.028 * k) continue;
    const a = at(u0, k / 8, 0.0), b = at(u1, k / 8, 0.0), c = at(u0, (k + 1.12) / 8, 0.035), d = at(u1, (k + 1.12) / 8, 0.035); [a, b, c, d].forEach((q) => { q.z *= side; });
    const tri = side > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d], m = fbm3(u0 * 5, k * 0.7, side), cc = new THREE.Color("#3d281a").multiplyScalar(0.55 + 0.7 * n3(u0 * 3, k * 5, 1)).lerp(new THREE.Color("#3c5a1a"), c01((m - 0.5) * 5));
    tri.forEach((q) => { pos.push(q.x, q.y, q.z); col.push(cc.r, cc.g, cc.b); });
  }
  const h = new THREE.BufferGeometry(); h.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); h.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); h.computeVertexNormals();
  h.setAttribute("uv", new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 2), 2));
  const hm = wood("#ffffff", [0.6, 1.5], 0.85); hm.vertexColors = true; hm.side = THREE.DoubleSide; hm.clearcoat = 0; g.add(solid(h, hm));
  const rib = wood("#3a2517", [1, 1], 0.85);
  for (let i = -7; i <= 7; i++) { const u = i / 8, c = new THREE.CatmullRomCurve3([1.16, 0.8, 0.45, 0.12].map((t) => at(u, t, -0.05)).concat([0.12, 0.45, 0.8, 1.12].map((t) => { const q = at(u, t, -0.05); q.z *= -1; return q; }))); g.add(solid(new THREE.TubeGeometry(c, 40, 0.045, 7), rib)); }
  // stem posts, one ending in a coil
  const coil = Array.from({ length: 26 }, (_, i) => { const t = i / 25, a = -0.6 + t * 7.5, r = 0.52 * (1 - t * 0.85); return v(L + 0.42 - Math.cos(a) * r * 0.9, 3.55 + Math.sin(a) * r, 0); });
  g.add(solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(L * 0.9, 0.5, 0), v(L * 1.0, 1.4, 0), v(L * 1.03, 2.5, 0), ...coil]), 130, 0.095, 10), rib));
  g.add(solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(-L * 0.9, 0.5, 0), v(-L, 1.5, 0), v(-L * 1.05, 2.5, 0)]), 30, 0.09, 8), rib));
  g.add(place(solid(new THREE.CylinderGeometry(0.075, 0.1, 4.6, 16), rib), v(0, 2.2, 0), [0.05, 0, 0.16]), place(solid(new THREE.CylinderGeometry(0.045, 0.045, 3.4, 12), rib), v(-0.5, 4.0, 0), [1.25, 0, 0.2]));
  const sg = new THREE.PlaneGeometry(3.0, 2.3, 70, 50), sp = sg.attributes.position, idx: number[] = [], si = sg.index!;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i), q = c01(0.5 - y / 2.3); sp.setXYZ(i, -0.55 + 0.35 * Math.sin(q * 2.6) + 0.1 * Math.sin(x * 7) * q, 3.95 + (y - 1.15) - x * 0.3, x * (1 - q * 0.25)); }
  for (let i = 0; i < si.count; i += 3) { const a = si.getX(i), x = (a % 71) / 71, y = Math.floor(a / 71) / 50; if (n3(x * 6, y * 5, 8) + y * 0.42 < 0.78) idx.push(a, si.getX(i + 1), si.getX(i + 2)); }
  sg.setIndex(idx); sg.computeVertexNormals(); const sail = cloth("#7c1015", 5, 0.5); sail.side = THREE.DoubleSide; g.add(solid(sg, sail));
  return g;
};
const markStone = (id: number, heat: number) => {
  const g = new THREE.Group(), geo = mossPaint(net([-0.7, -0.2, -0.4], [0.7, 2.5, 0.4], 0.034, (x, y, z) => smax(SDF.sdRoundBox(x + 0.08 * Math.sin(y * 1.4 + id), y, z, 0, 0.95, 0, 0.36 - y * 0.05, 1.15, 0.06, 0.1), y - 2.05 - x * 0.35, 0.1) + erode(x, y, z, 0.06, 1.6)), 2.1, -0.1);
  g.add(solid(geo, rockMat()), tufts(geo, 2600, 0.07, 2.1, -0.1, 50 + id));
  const hot = glow("#ff2606", heat); [1.55, 1.02, 0.5].forEach((y, i) => g.add(place(new THREE.Mesh(mark(id + i, 0.04), hot), v(-0.08 * Math.sin(y * 1.4 + id), y, 0.19), [0, 0, 0], 0.5)));
  return g;
};
/** Round-crowned forest trees: only here so the eye can measure him. */
const canopy = (scene: THREE.Scene, spots: V3[]) => {
  const crown = new THREE.IcosahedronGeometry(1, 20), p = crown.attributes.position;
  for (let i = 0; i < p.count; i++) { const q = v(p.getX(i), p.getY(i), p.getZ(i)), k = 0.7 + 0.55 * fbm3(q.x * 2.4 + 5, q.y * 2.4, q.z * 2.4) + 0.16 * n3(q.x * 9, q.y * 9, q.z * 9) + 0.2 * n3(q.x * 23, q.y * 23, q.z * 23); p.setXYZ(i, q.x * k, q.y * k * 0.72, q.z * k); }
  crown.computeVertexNormals();
  const C: Inst[] = [], T: Inst[] = [];
  spots.forEach(([x, z, h], i) => {
    T.push({ m: xf(v(x, h / 2 - 0.3, z), [0, 0, (seeded(i, 1, 61) - 0.5) * 0.12], [h * 0.035, h, h * 0.035]) });
    for (let k = 0; k < 4; k++) C.push({ m: xf(v(x + (seeded(i, k, 62) - 0.5) * h * 0.35, h * (0.8 + 0.12 * k), z + (seeded(i, k, 63) - 0.5) * h * 0.3), [0, seeded(i, k, 64) * 6, 0], h * (0.24 + 0.1 * seeded(i, k, 65))), c: new THREE.Color().setHSL(0.27 + 0.06 * seeded(i, k, 66), 0.42, 0.05 + 0.06 * seeded(i, k, 67)) });
  });
  scene.add(many(crown, new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, flatShading: true }), C), many(new THREE.CylinderGeometry(0.7, 1.2, 1, 10), matte("#1a110c", 0.95), T));
};
const birds = (scene: THREE.Scene, c: THREE.Vector3, s: THREE.Vector3, n: number, k: number) => {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.12, 0.5, 0.22, 0, 0.5, 0.22, 0, 0.45, 0.22, -0.12, 1, 0.08, -0.12, 0, 0, 0.12, -0.5, 0.22, 0, 0, 0, -0.12, -0.5, 0.22, 0, -1, 0.08, -0.12, -0.45, 0.22, -0.12], 3));
  scene.add(many(g, new THREE.MeshBasicMaterial({ color: "#080404", side: THREE.DoubleSide }), Array.from({ length: n }, (_, i) => ({ m: xf(v(c.x + (seeded(i, 1, 77) - 0.5) * s.x, c.y + (seeded(i, 2, 77) - 0.5) * s.y, c.z + (seeded(i, 3, 77) - 0.5) * s.z), [0.3, seeded(i, 4, 77) * 6, (seeded(i, 5, 77) - 0.5)], k * (0.6 + seeded(i, 6, 77))) })), false));
};
const torch = (scene: THREE.Scene, at: THREE.Vector3, h: number, yaw: number, s: number, folded: number[]) => {
  const g = new THREE.Group(), post = solid(new THREE.CylinderGeometry(0.075, 0.1, h, 14), wood("#4a2f1c", [1, 2], 0.85)); post.position.y = h / 2; g.add(post);
  const red = cloth("#8a0f14", 2, 0.6); for (let i = 0; i < 6; i++) g.add(place(solid(new THREE.TorusGeometry(0.115, 0.016, 8, 30), red), v(0, h - 0.02 + i * 0.032, 0), [Math.PI / 2 + 0.12 * (i % 2 ? 1 : -1), 0, 0]));
  g.add(place(wishLight(folded, 21), v(0, h + 0.36 * s, 0), [0, 0, 0], s)); scene.add(place(g, at, [0.02, yaw, 0.05]));
  const k = new THREE.SpotLight("#ffb070", 26, 0, 0.32, 0.8, 2); k.position.copy(at).add(v(0.9, h + 1.9, 3.2)); k.target.position.copy(at).add(v(0, h + 0.6, 0)); scene.add(k, k.target);
};
const hero = (scene: THREE.Scene, at: THREE.Vector3, yaw: number, s: number, lift: number) => {
  const a = adventurer("#3b3524", lift); scene.add(place(a, at, [0, yaw, 0], s)); a.updateMatrixWorld();
  return a.localToWorld((a.userData.lamp as THREE.Vector3).clone());
};

/** 5. THE PAW-TAKER, from the shore: the cliff at the end of the valley is him. */
export const pawtaker = (): Look => {
  const b = base("#2a100c", 0.0185, 48, v(-0.2, 1.5, 7.6), v(0.05, 3.95, -3), "#79a79a", 0.6);
  const { scene } = b;
  jungle(scene, "#d0121a", "#ff5a1e", 0, false);
  const S = 2.55, at = v(0.3, 16.6, -27);
  scene.add(place(giant({ axeAt: [-3.0, -0.75, 1.5], axeRot: [0, 0.35, 0.14], grip: -3.2, eye: 2.4, heat: 2.4, dense: 16000 }), at, [0.12, 0.05, 0], S));
  canopy(scene, [[-7.5, -15, 6.2], [-4.6, -17, 5.6], [-1.9, -19, 5.0], [1.2, -18, 4.6], [3.8, -17, 5.4], [6.6, -15, 6.4], [8.8, -18, 7], [-9.8, -19, 7.2], [-5.9, -21, 6.4], [0, -22, 5.8], [5.2, -21.5, 6.6], [-3.2, -13.4, 3.9], [2.9, -13.6, 3.8], [-6.0, -12, 4.2], [5.6, -11.5, 4.4]]);
  scene.add(place(longship(), v(1.95, 0.25, -5.2), [0.2, 0.62, 0.1], 0.92));
  scene.add(place(markStone(1, 2.4), v(-1.85, 0.15, -1.6), [0, 0.35, 0.09], 0.95), place(markStone(5, 2.4), v(-1.3, 0.1, -5.0), [0.05, 0.2, -0.12], 1.1));
  torch(scene, v(-1.12, 0.12, 1.2), 0.75, 0.25, 1.0, [0, 1]);
  const lamp = hero(scene, v(0.1, groundY(0.1, -0.3) + 0.01, -0.3), -0.12, 1.2, 1);
  birds(scene, v(1.5, 15, -20), v(12, 7, 5), 26, 0.34);
  scene.add(place(fogCard("#c23c22", 62, 40, 0.8, 1), v(0, 13, -36)), place(fogCard("#8a3524", 40, 9, 0.5, 6), v(0, 3.6, -23.5)), place(fogCard("#6b3a2a", 24, 5, 0.7, 2), v(0.5, 1.6, -11)), place(fogCard("#4e4a3a", 11, 2.2, 0.35, 3), v(-1, 0.4, -2)));
  scene.add(dust(90, v(0, 2.8, -2), v(6, 6, 6), "#ffb070", 0.006));
  const w = (x: number, y: number, z: number) => v(x, y, z).multiplyScalar(S).add(at);
  return {
    ...b, focus: v(0, 1.6, 0.5), aperture: 0.014, domeUp: 0.35,
    areas: [
      spot(scene, "#ff9a48", 40, lamp, v(0.6, 1.2, -3), 1.25, 0.05, 1, 1024),
      spot(scene, "#ff9a48", 8, lamp.clone().add(v(0, 0.5, -0.1)), v(lamp.x + 0.2, 0, lamp.z - 0.3), 1.1, 0.05, 1, 1024),
      spot(scene, "#ff4a22", 21000, v(13, 30, -44), v(0, 12, -27), 0.62, 2, 0.9),
      spot(scene, "#ff9440", 2600, w(0.5, 2.6, 4.2), w(0, -1.6, 0.4), 0.85, 1.4, 1),
      spot(scene, "#8fc7b0", 520, v(-3, 13, 4), v(0, 0, -4), 0.6, 1.2, 1, 1024),
      spot(scene, "#ffb27a", 4800, v(-13, 14, -6), v(-2, 9, -27), 0.42, 1.5, 1, 1024),
    ],
    exposure: 1.1, bloom: 0.16, saturation: 1.02, tint: [1.02, 1, 0.97], shadowTint: [0.003, 0.006, 0.006], keepRed: 0, grain: 0.035, vignette: 0.38,
  };
};
/** 6. He bends down to see who lit a lantern. */
export const pawtakerClose = (): Look => {
  const b = base("#120605", 0.032, 44, v(-0.6, 2.0, 7.4), v(0.05, 2.95, -1), "#5a8a80", 0.5);
  const { scene } = b;
  jungle(scene, "#d0121a", "#ff5a1e", 0, false);
  scene.add(place(giant({ axeAt: [-2.2, -2.2, 1.9], axeRot: [-0.05, -0.35, 0.16], grip: -3.4, eye: 2.4, heat: 2.4, dense: 26000 }), v(0.4, 4.3, -4.2), [0.24, -0.1, -0.05], 1.42));
  torch(scene, v(-1.0, 0.08, 1.6), 0.6, 0.2, 1.0, [0]);
  const lamp = hero(scene, v(0.6, groundY(0.6, 0.0) + 0.01, 0.0), 0.1, 1.15, 1.4);
  scene.add(place(fogCard("#7a2414", 20, 12, 0.7, 4), v(0, 4, -9)), place(fogCard("#3a2a20", 9, 2.4, 0.4, 5), v(0.3, 0.5, 0.0)), dust(130, v(0, 3, -0.6), v(5, 5, 4), "#ffb070", 0.006), place(stalker(), v(3.2, 0.2, -7), [0, -0.8, 0], 1.6));
  return {
    ...b, focus: v(0.2, 2.8, 0.2), aperture: 0.03, domeUp: 0.25,
    areas: [
      spot(scene, "#ff9440", 60, lamp, v(0.2, 3.2, -3), 1.2, 0.06, 1),
      spot(scene, "#ff9440", 8, lamp.clone().add(v(-0.05, 0.4, 0.1)), v(0.55, 0, -0.2), 1.1, 0.05, 1, 1024),
      spot(scene, "#ff3818", 900, v(5, 9, -9), v(0.3, 3.2, -4), 0.6, 0.7, 0.9, 1024),
      spot(scene, "#ff9a48", 250, v(1.6, 7.6, -0.2), v(0.3, 2.8, -3.8), 0.75, 0.6, 1),
      spot(scene, "#6fc0ae", 330, v(-6, 9, -3), v(0, 3, -3.6), 0.6, 0.7, 0.9, 1024),
    ],
    exposure: 1.1, bloom: 0.16, saturation: 1, tint: [1.02, 1, 0.98], shadowTint: [0.002, 0.006, 0.006], keepRed: 0, grain: 0.04, vignette: 0.42,
  };
};

/** Workbench: the mask and the paws in plain light, for sculpting. */
export const bench = (): Look => {
  const b = base("#3a3532", 0.0, 30, v(0, 0.1, 8), v(0, 0, 0), "#ffffff", 1.2), { scene } = b;
  scene.add(place(maskFace(), v(0, 1.05, 0), [0.1, -0.35, 0], 0.95));
  [[], [0, 1], [0, 1, 2]].forEach((f, i) => { const p = monkeyPaw(f, true, i + 1), g = new THREE.Group(); g.add(solid(p.hide, hideMat()), solid(p.fur, furMat())); scene.add(place(g, v((i - 1) * 0.82, -1.35, 0), [0, i === 2 ? 0.5 : -0.1, 0], 1.05)); });
  return { ...b, focus: v(0, 0, 0.5), aperture: 0, domeUp: 0.1, areas: [spot(scene, "#ffd9b0", 520, v(-4, 5, 6), v(0, 0, 0), 0.5, 0.5), spot(scene, "#ff5a30", 300, v(5, 3, -4), v(0, 0, 0), 0.6, 0.5)], exposure: 1, bloom: 0, saturation: 1, tint: [1, 1, 1], shadowTint: [0, 0, 0], keepRed: 0, grain: 0, vignette: 0 };
};
