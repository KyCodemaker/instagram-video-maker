import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as SDF from "../../shared/scale-zoom/sdfMesh";
import { cloth, glow, leather, matte, metal, seeded, wood } from "./materials";
import { solid } from "./models";
import { base, dust, place, spot, type Look } from "./looks";
import { fern, adventurer, c01, cap, ell, erode, fbm3, fogCard, groundY, jungle, mossPaint, n3, net, rockMat, stalker, tufts, v, type V3 } from "./island";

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
    const a = seeded(i, 1, seed + 50) * 6.283, y = -L - (furDown ? 0.1 : 0.01) + seeded(i, 2, seed + 50) * (L + (furDown ? 0.2 : 0.11)), r = 0.084 * (y < -L ? Math.sqrt(Math.max(0.02, 1 - ((y + L) / 0.13) ** 2)) : 1);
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
const wishLight = (folded: number[], seed: number, flame = false) => {
  const g = new THREE.Group(), p = monkeyPaw(folded, true, seed);
  g.add(solid(p.hide, hideMat()), solid(p.fur, furMat()));
  if (flame) p.tips.forEach(([x, y, z]) => g.add(place(new THREE.Mesh(FLAME(), glow("#ff9a3c", 4)), v(x, y + 0.025, z), [0, 0, 0], 0.17)));
  return g;
};

/** Mange: 0 in the bald patches, 1 in the middle of a tuft. */
const patch = (p: THREE.Vector3, f = 1) => c01((n3(p.x * 1.5 * f + 3, p.y * 1.5 * f, p.z * 1.5 * f) * 0.6 + n3(p.x * 4.1 * f, p.y * 4.1 * f + 7, p.z * 4.1 * f) * 0.4 - 0.4) * 5);
/** Hair that grows out of a surface: each strand is rooted on a mesh point, combed by `comb`, and sags under its own weight. Old hair: fine, long, grey. */
const grow = (geo: THREE.BufferGeometry, n: number, seed: number, w: number, comb: (p: THREE.Vector3, nrm: THREE.Vector3, r: number) => { dir: THREE.Vector3; len: number; sag?: number; tone?: number; wild?: number } | null) => {
  const lock = new THREE.ConeGeometry(w, 1, 3, 9), lp = lock.attributes.position; lock.translate(0, 0.49, 0);
  const P = geo.attributes.position, M = geo.attributes.normal, out: Inst[] = [], bend: number[] = [], down = v(0, -1, 0);
  for (let i = 0; i < n; i++) {
    const j = Math.floor(seeded(i, 1, seed) * P.count), p = new THREE.Vector3().fromBufferAttribute(P, j), nrm = new THREE.Vector3().fromBufferAttribute(M, j), h = comb(p, nrm, seeded(i, 2, seed)); if (!h) continue;
    const c = 3.5, wild = h.wild ?? 1, dir = h.dir.normalize().add(v(n3(p.x * c, p.y * c, p.z * c) - 0.5, n3(p.x * c + 9, p.y * c, p.z * c) - 0.5, n3(p.x * c, p.y * c + 9, p.z * c) - 0.5).multiplyScalar(0.45 * wild)).add(v(seeded(i, 3, seed) - 0.5, seeded(i, 4, seed) - 0.5, seeded(i, 5, seed) - 0.5).multiplyScalar(0.22 * wild)).normalize();
    const t = seeded(i, 6, seed) * 0.7 + 0.3 * n3(p.x * 3, p.y * 3, p.z * 3 + 5), l = h.len * (0.55 + 0.8 * seeded(i, 7, seed));
    const z = down.clone().addScaledVector(dir, -down.dot(dir)); if (z.lengthSq() < 1e-4) z.set(1, 0, 0); z.normalize();
    const x = new THREE.Vector3().crossVectors(dir, z);
    out.push({ m: new THREE.Matrix4().makeBasis(x, dir.clone().multiplyScalar(l), z).setPosition(p.addScaledVector(nrm, -0.01)), c: new THREE.Color().setHSL(0.09, 0.1, (0.035 + t * t * 0.3) * (h.tone ?? 1)) });
    bend.push(l * (h.sag ?? 0.4));
  }
  lock.setAttribute("aBend", new THREE.InstancedBufferAttribute(new Float32Array(bend), 1));
  for (let i = 0; i < lp.count; i++) lp.setX(i, lp.getX(i) * 1.1);
  const sagging = (m: THREE.Material) => { m.onBeforeCompile = (sh) => { sh.vertexShader = "attribute float aBend;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z += aBend * position.y * position.y;"); }; return m; };
  const o = many(lock, sagging(matte("#ffffff", 0.6)), out); o.customDepthMaterial = sagging(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); return o;
};

/** His head: a living monkey. Flat nose, broad short muzzle, close-set forward eyes; the only human things are the ears and front teeth. */
const monkeyHead = (eye: number, dense: number) => {
  const g = new THREE.Group();
  const lip = (ax: number) => -0.5 + 0.55 * ax * ax, gape = (ax: number) => 0.078 * Math.sqrt(c01(1 - (ax / 0.38) ** 2));
  const curl = (ax: number) => 1.05 + 0.3 * Math.exp(-(((ax - 0.2) / 0.08) ** 2)); // the lip catches on the fangs
  const mouth = (ax: number, y: number) => { const u = y - lip(ax); return u > 0 ? u - gape(ax) * curl(ax) : -u - gape(ax); };
  const ey = (x: number) => (x > 0 ? 0.118 : 0.14); // one eye sits a little low
  const sdf: SDF.SdfFn = (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y, z, [0, 0.22, -0.17], [0.66, 0.62, 0.76]);
    d = smin(d, ell(x, y, z, [0, 0.0, 0.26], [0.49, 0.56, 0.41]), 0.12);
    d = smin(d, cap(ax, y, z, [0.045, 0.218, 0.665], [0.44, 0.285, 0.42], 0.092, 0.098), 0.06); // brow set low and drawn in: he is working you out
    d = smin(d, ell(x, y, z, [0, -0.38, 0.45], [0.4, 0.36, 0.41]), 0.12); // short muzzle, barely past the brow
    d = smin(d, ell(x, y, z, [0, -0.77, 0.41], [0.33, 0.25, 0.41]), 0.12); // narrow jaw
    d = smax(d, -ell(ax, y, z, [0.5, -0.3, 0.5], [0.19, 0.27, 0.27]), 0.12); // starved cheeks
    d = smax(d, -ell(ax, y, z, [0.68, 0.36, 0.38], [0.15, 0.22, 0.24]), 0.12); // sunken temples
    d = smin(d, cap(ax, y, z, [0.24, -0.035, 0.6], [0.5, 0.05, 0.27], 0.066, 0.075), 0.07); // the bone of the cheek
    d = smin(d, cap(x, y, z, [0, 0.22, 0.62], [0, 0.0, 0.74], 0.07, 0.085), 0.07);
    d = smin(d, ell(ax, y, z, [0.09, -0.06, 0.85], [0.1, 0.07, 0.09]), 0.05); // flat, wide nose
    d = smax(d, -cap(ax, y, z, [0.05, -0.085, 0.98], [0.125, -0.05, 0.92], 0.036, 0.028), 0.02);
    d = smin(d, smax(ell(ax, y, z, [0.66, 0.1, -0.04], [0.085, 0.165, 0.13]), -ell(ax, y, z, [0.7, 0.1, 0.08], [0.045, 0.105, 0.085]), 0.03), 0.04); // ears
    // eyes: socket, then lids closed down to a slit
    const e = ey(x);
    d = smax(d, -ell(ax, y, z, [0.2, e, 0.78], [0.145, 0.12, 0.2]), 0.06);
    d = smin(d, smax(ell(ax, y, z, [0.2, e, 0.565], [0.115, 0.105, 0.105]), -ell(ax, y - 0.3 * (ax - 0.2), z, [0.2, e - 0.016, 0.7], [0.082, 0.029, 0.16]), 0.012), 0.03);
    // the grin, with a rolled lip round it
    const m = mouth(ax, y - 0.085 * x), front = c01((z - 0.42) * 6);
    d -= 0.014 * Math.exp(-(((m - 0.035) / 0.035) ** 2)) * front * c01((0.42 - ax) * 9);
    d = smax(d, -Math.max(m, 0.42 - z, ax - 0.38), 0.022);
    // creases: snarl beside the nose, bags under the eyes, brow furrows
    for (let k = 0; k < 4; k++) d += 0.013 * Math.exp(-(((y + 0.02 + k * 0.062 + (ax - 0.16) * 0.75) / 0.013) ** 2)) * c01((ax - 0.13) * 14) * c01((0.42 - ax) * 8) * c01((z - 0.55) * 6);
    for (let k = 0; k < 3; k++) d += 0.011 * Math.exp(-(((Math.hypot((ax - 0.2) * 0.85, y - e) - 0.125 - k * 0.036) / 0.01) ** 2)) * c01((e - 0.02 - y) * 16) * c01((z - 0.4) * 5);
    d += 0.016 * Math.exp(-(((ax - 0.042) / 0.013) ** 2)) * c01((y - 0.13) * 14) * c01((0.36 - y) * 10) * c01((z - 0.5) * 6); // two lines of thought between the brows
    d += 0.012 * Math.exp(-(((x + 0.3 + (y - 0.1) * 0.35) / 0.016) ** 2)) * c01((y + 0.3) * 6) * c01((0.5 - y) * 6) * c01((z - 0.3) * 4); // an old scar
    d += 0.01 * Math.exp(-(((Math.sin((Math.atan2(y - e, ax - 0.2)) * 16) - 0.85) / 0.25) ** 2)) * c01((ax - 0.3) * 12) * c01((0.5 - ax) * 10) * c01(1 - Math.abs(y - e) * 6); // crow's feet
    d += 0.009 * Math.sin((ax * 0.55 + y) * 58 + 3 * n3(x * 5, y * 5, z * 5)) * c01((ax - 0.27) * 9) * c01((-0.1 - y) * 6) * c01((z - 0.1) * 4); // slack cheeks
    d = smax(d, -ell(x, y, z, [0.74, 0.22, 0.0], [0.07, 0.06, 0.2]), 0.012); // a piece of ear, lost to someone
    return d + 0.016 * (n3(x * 9, y * 9, z * 9) - 0.5) + 0.009 * (n3(x * 30, y * 30, z * 30) - 0.5);
  };
  /** 0 on bare skin, 1 where the coat is full. */
  const coat = (x: number, y: number, z: number) => {
    const ax = Math.abs(x); if (ax > 0.62 && Math.abs(y - 0.1) < 0.26 && z > -0.2) return 0;
    if (z < 0.05) return 1;
    return c01((Math.hypot(x / 0.47, (y + 0.2) / (y > -0.2 ? 0.5 : 0.56)) - 0.96 + 0.16 * (n3(x * 9, y * 9, z * 9) - 0.5)) * (y > 0.2 ? 9 : 4));
  };
  const geo = net([-1.05, -1.12, -1.05], [1.05, 1.12, 1.12], 0.0165, sdf), p = geo.attributes.position, c = new Float32Array(p.count * 3), o = new THREE.Color();
  const skin = new THREE.Color("#2b211e"), pale = new THREE.Color("#4f3a32"), raw = new THREE.Color("#4a0f0c"), dark = new THREE.Color("#0d0605"), root = new THREE.Color("#140c08");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(x), k = n3(x * 7, y * 7, z * 7), ed = Math.hypot((ax - 0.2) / 0.17, (y - 0.13) / 0.13), m = mouth(ax, y - 0.085 * x);
    o.copy(skin).lerp(pale, c01((z - 0.5) * 3) * c01((-0.08 - y) * 5) * (0.35 + 0.6 * k));
    o.lerp(dark, c01(1.75 - ed) * 0.8 * c01(z * 3)).lerp(raw, c01(1 - Math.abs(ed - 0.55) * 3) * 0.7 * c01(z * 3)).lerp(raw, c01(1.3 - Math.hypot(x / 0.17, (y + 0.03) / 0.16)) * c01((z - 0.7) * 6) * 0.6).lerp(raw, c01(1 - Math.abs(m - 0.02) / 0.05) * c01((z - 0.5) * 5) * c01((0.41 - ax) * 9) * 0.7);
    o.lerp(dark, Math.max(c01(-m * 40 - 0.1) * c01((z - 0.3) * 6) * c01((0.4 - ax) * 20), c01(1.25 - Math.hypot((ax - 0.075) / 0.05, (y + 0.07) / 0.035)) * c01((z - 0.75) * 9)));
    o.lerp(root, coat(x, y, z) * 0.4).lerp(pale, c01((n3(x * 13 + 4, y * 13, z * 13) - 0.66) * 7) * 0.45 * c01((y - 0.2) * 5)).multiplyScalar(0.6 + 0.75 * k); c.set([o.r, o.g, o.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3)); const m = leather("#ffffff", 0.68); m.vertexColors = true; m.clearcoat = 0; m.bumpScale = 1.3; g.add(solid(geo, m));
  // eyes: wet and black, a small ember for an iris
  const wet = matte("#050202", 0.12); wet.clearcoat = 1;
  const ec = document.createElement("canvas"); ec.width = ec.height = 256; const ex = ec.getContext("2d")!, eg = ex.createRadialGradient(128, 128, 0, 128, 128, 128);
  ([[0, "#000000"], [0.1, "#000000"], [0.16, "#ffc860"], [0.27, "#ff5a10"], [0.4, "#a01503"], [0.52, "#1c0200"], [0.75, "#070000"], [1, "#000000"]] as const).forEach(([t, k]) => eg.addColorStop(t, k)); ex.fillStyle = eg; ex.fillRect(0, 0, 256, 256);
  const em = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ec), color: new THREE.Color(eye, eye, eye), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }); em.depthTest = true; em.map!.colorSpace = THREE.SRGBColorSpace;
  for (const s of [-1, 1]) {
    g.add(place(solid(new THREE.SphereGeometry(0.088, 32, 24), wet), v(s * 0.2, ey(s), 0.565)));
    g.add(place(new THREE.Mesh(new THREE.PlaneGeometry(0.135, 0.125), em), v(s * 0.196 + 0.008, ey(s) - 0.022, 0.66)));
  }
  // gums, then a person's front teeth between an ape's fangs
  const ivory = matte("#ffffff", 0.45), gum = matte("#4a1512", 0.35); ivory.vertexColors = true; ivory.clearcoat = 0.3; gum.clearcoat = 0.6;
  const at = (t: number, dy: number, r = 1): THREE.Vector3 => { const x = 0.335 * r * Math.sin(t); return v(x, lip(Math.abs(x)) + 0.085 * x + dy, 0.425 + 0.405 * r * Math.cos(t)); };
  for (const up of [1, -1]) {
    g.add(solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => { const t = -1.15 + (i / 14) * 2.3; return at(t, up > 0 ? gape(0.335 * Math.abs(Math.sin(t))) * curl(0.335 * Math.abs(Math.sin(t))) - 0.012 : -gape(0.335 * Math.abs(Math.sin(t))) - 0.035, 0.93); })), 60, 0.03, 10), gum));
    for (let i = -5; i <= 5; i++) {
      const t = i * 0.205, fang = Math.abs(i) === 3, r = seeded(i + 7, up + 2, 7), q = at(t, 0), hgt = gape(Math.abs(q.x)), w = fang ? 0.034 : Math.abs(i) < 2 ? 0.039 : 0.032, l = fang ? (up > 0 ? 0.23 : 0.13) : hgt * (up > 0 ? 1.16 : 0.92) * (0.8 + 0.3 * seeded(i + 7, up + 2, 9));
      const T = net([-0.07, -0.42, -0.07], [0.07, 0.05, 0.07], 0.009, (x, y, z) => 0.004 * (n3(x * 45 + i * 7, y * 30, z * 45) - 0.5) + (fang ? smin(cap(x, y, z, [0, 0.01, 0], [0, -l * 0.5, 0.018], w, w * 0.8), cap(x, y, z, [0, -l * 0.5, 0.018], [0, -l, 0.0], w * 0.8, 0.007), 0.01) : SDF.sdRoundBox(x, y, z, 0, -l / 2 + 0.01, 0, w * (0.62 + 1.1 * y), l / 2, 0.006, 0.016)));
      const tp = T.attributes.position, tc = new Float32Array(tp.count * 3); for (let k = 0; k < tp.count; k++) { const f = c01(-tp.getY(k) / l), n = n3(tp.getX(k) * 40 + i * 5, tp.getY(k) * 14, up * 3 + 9); o.set("#24150b").lerp(pale, c01(f * 1.7) * 0.5).lerp(new THREE.Color("#85714c"), c01(f * 2.2 - 0.25) * (0.45 + 0.55 * n)); tc.set([o.r, o.g, o.b], k * 3); }
      T.setAttribute("color", new THREE.BufferAttribute(tc, 3));
      g.add(place(solid(T, ivory), q.add(v(0, up > 0 ? hgt * curl(Math.abs(q.x)) - 0.005 : -hgt - 0.012, fang ? 0.035 : 0)), [up > 0 ? 0.04 : -0.04, up > 0 ? t : -t, (up > 0 ? 0 : Math.PI) + (r - 0.5) * 0.2], 0.92 + 0.14 * r));
    }
  }
  // an old animal's coat: tufts and bare patches, uneven everywhere. Nothing grows on the brow.
  g.add(grow(geo, Math.round(dense * 0.75), 211, 0.0052, (q, n, r) => {
    const ax = Math.abs(q.x), k = coat(q.x, q.y, q.z); if (k < 0.3 || (q.z > 0.02 && q.y > -0.12 && q.y < 0.4)) return null;
    const m = patch(q, q.y > 0.3 ? 2.3 : 1.7), chin = q.y < -0.55 && q.z > 0;
    const top = q.y > 0.3; if (r > (chin ? 0.1 + 0.4 * m : top ? 0.02 + 0.5 * m * m : 0.06 + 0.94 * m)) return null;
    const f = q.y > 0.3 ? v(q.x * 0.8, 0.05, -1) : v(q.x * 0.5, -1, chin ? 0.25 : -0.45); f.addScaledVector(n, -f.dot(n)).normalize().addScaledVector(n, top ? 0.1 : 0.28);
    return { dir: f, len: top ? 0.12 + 0.26 * m : chin ? 0.12 + 0.42 * m * (0.4 + r) : 0.18 + 0.36 * m, sag: 0.35, tone: 0.75 + 0.5 * m, wild: top ? 0.8 : 1.3 };
  }));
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
  const mantle: SDF.SdfFn = (x, y, z) => {
    const ax = Math.abs(x);
    let d = smin(ell(x, y, z, [0, -3.2, -0.65], [1.38, 1.7, 0.78]), SDF.sdOvalCapsule(x, y, z, 0, -4.6, -0.7, 0, -9, -0.6, 0.72, 1.1, 0.7), 0.35);
    d = smin(d, cap(x, y, z, [0, -0.5, -0.72], [0, -1.9, -0.6], 0.46, 0.56), 0.35); // neck
    d = smin(d, cap(ax, y, z, [0.3, -1.62, -0.75], [2.15, -2.0, -0.6], 0.44, 0.42), 0.3); // hunched shoulders
    d = smin(d, ell(ax, y, z, [2.35, -2.35, -0.55], [0.56, 0.72, 0.56]), 0.18);
    d = smin(d, ell(ax, y, z, [0.74, -2.65, -0.1], [0.68, 0.42, 0.26]), 0.2); // wasted chest
    d = smin(d, cap(ax, y, z, [0.14, -2.12, 0.1], [1.75, -1.86, -0.2], 0.06, 0.07), 0.16); // collarbones
    d = smin(d, cap(ax, y, z, [0.42, -0.95, -0.38], [0.15, -2.05, 0.06], 0.085, 0.07), 0.12); // cords of the neck
    const side = c01((2.85 + 0.2 * ax + y) * -3) * c01((y + 5.2) * 2) * c01((z + 0.7) * 2);
    d -= 0.13 * Math.pow(Math.max(0, Math.sin((y - 0.32 * ax) * 11.5)), 1.5) * side * c01((ax - 0.12) * 5); // ribs
    d += 0.05 * Math.exp(-((x / 0.09) ** 2)) * c01((-2.2 - y) * 3) * c01((y + 4.6) * 2) * c01(z * 3); // breastbone
    return d + 0.045 * (n3(x * 3, y * 3, z * 3) - 0.5) + 0.018 * (n3(x * 11, y * 11, z * 11) - 0.5);
  };
  const weather = (geo: THREE.BufferGeometry) => { // the same old skin as his face
    const p = geo.attributes.position, c = new Float32Array(p.count * 3), o = new THREE.Color(), a = new THREE.Color("#2b211e"), b = new THREE.Color("#4f3a32");
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = n3(x * 3, y * 3, z * 3); o.copy(a).lerp(b, 0.7 * k + 0.4 * c01((n3(x * 6 + 4, y * 6, z * 6) - 0.66) * 7)).multiplyScalar(0.55 + 0.75 * n3(x * 9, y * 9, z * 9)); c.set([o.r, o.g, o.b], i * 3); }
    geo.setAttribute("color", new THREE.BufferAttribute(c, 3)); const m = leather("#ffffff", 0.68); m.vertexColors = true; m.clearcoat = 0; m.bumpScale = 1.6; return solid(geo, m);
  };
  /** Fur thick on the shoulders, neck and outer arm, worn away on the chest, and never even. */
  const mangy = (geo: THREE.BufferGeometry, n: number, seed: number, cover: (p: THREE.Vector3) => number) => grow(geo, n, seed, 0.0085, (q, nn, r) => {
    const m = patch(q, 0.8), w = cover(q), keep = c01(m * (0.25 + w) + (w - 0.55) * 0.9); if (r > keep) return null;
    const f = v(q.x * 0.22, -1, 0.05); f.addScaledVector(nn, -f.dot(nn)).normalize().addScaledVector(nn, 0.38);
    return { dir: f, len: 0.14 + 0.5 * keep * (0.45 + 0.55 * w), sag: 0.35, tone: 0.45 + 0.5 * m, wild: 1.5 };
  });
  const hull = net([-3.2, -8.4, -2], [3.2, -0.1, 0.9], 0.052, mantle);
  g.add(weather(hull), mangy(hull, Math.round(o.dense * 1.3), 81, (q) => Math.max(c01((Math.abs(q.x) - 1.15) * 1.1) * c01((q.y + 4.2) * 1.2), c01((-0.35 - q.z) * 1.6), 0.7 * c01((-1.75 - q.y) * -4) * c01((Math.abs(q.x) - 0.3) * 4))));
  const kinds = [monkeyPaw([3], false, 1), monkeyPaw([0, 1], false, 2), monkeyPaw([0, 1, 2], false, 3)], sets: Inst[][] = [[], [], []];
  const cord: THREE.BufferGeometry[] = [];
  /** Trophies on a rope: it runs shoulder to shoulder, sags, and every paw hangs straight down from it. */
  const string = (w: number, y0: number, sag: number, at: number[], size: number, id: number) => {
    const pts = Array.from({ length: 41 }, (_, i) => { const t = -1 + i / 20, y = y0 - sag * Math.pow(1 - t * t, 1.15), q = land(mantle, v(t * w, y, 4), v(0, 0, -1)); return q ? q.add(v(0, 0, 0.09)) : v(t * w, y, -0.3); });
    for (let i = 1; i < 40; i++) pts[i].z = Math.max(pts[i].z, (pts[i - 1].z + pts[i + 1].z) / 2);
    const over = (x: number, z: number) => { const q = land(mantle, v(x, 1, z), v(0, -1, 0)); return q ? q.add(v(0, 0.05, 0)) : v(x, y0, z); }; // up and over the shoulders
    pts.splice(0, 2, over(-w * 0.93, -0.95), over(-w * 0.96, -0.5)); pts.splice(-2, 2, over(w * 0.96, -0.5), over(w * 0.93, -0.95));
    const line = new THREE.CatmullRomCurve3(pts);
    for (let k = 0; k < 3; k++) cord.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 220 }, (_, i) => { const u = i / 219, a = u * 95 + k * 2.094; return line.getPoint(u).add(v(0, Math.cos(a) * 0.03, Math.sin(a) * 0.03)); })), 440, 0.032, 6));
    at.forEach((t, i) => {
      const q = line.getPoint((t + 1) / 2), s = size * (0.9 + 0.22 * seeded(i, id, 23)), kind = (i * 2 + id) % 3, yaw = Math.atan2(q.x * 0.35, 1.2) + (seeded(i, id, 24) - 0.5) * 0.5;
      let lean = 0.05; for (let h = 0.3; h < 1.1; h += 0.1) { const b = land(mantle, v(q.x, q.y - h * s, 4), v(0, 0, -1)); if (b) lean = Math.max(lean, Math.atan2(b.z + 0.17 * s - q.z - 0.06, h * s)); } // it rests on his skin, never inside it
      const m = xf(q.clone().add(v(0, -0.22 * s, 0.08)), [-Math.min(0.75, lean), yaw, Math.PI + (seeded(i, id, 29) - 0.5) * 0.3], s);
      sets[kind].push({ m });
      for (let k = 0; k < 5; k++) { const T = new THREE.TorusGeometry(0.1, 0.013, 7, 24); T.rotateX(Math.PI / 2 + 0.22 * (k % 2 ? 1 : -1)); T.translate(0, -0.15 + k * 0.021, 0); T.applyMatrix4(m); cord.push(T); }
      const L = new THREE.TorusGeometry(0.085, 0.016, 7, 24); L.rotateY(Math.PI / 2); L.translate(q.x, q.y, q.z); cord.push(L);
    });
  };
  string(2.0, -1.6, 0.75, [-0.8, -0.56, -0.32, 0.3, 0.54, 0.78], 1.3, 1);
  string(2.3, -1.95, 1.75, [-0.62, -0.4, -0.13, 0.13, 0.4, 0.62], 1.4, 2);
  const hm = hideMat(), fm = furMat(); hm.color.set("#a3928c"); fm.color.set("#75604e"); sets.forEach((l, i) => g.add(many(kinds[i].hide, hm, l), many(kinds[i].fur, fm, l)));
  g.add(solid(mergeGeometries(cord)!, cloth("#5b4d3a", 3, 0.9)));
  const F = monkeyHead(o.eye, Math.round(o.dense * 0.75)); F.scale.setScalar(1.2); F.rotation.set(0.1, 0, -0.03); F.position.set(0, -0.42, 0.3); g.add(F);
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
  const sh: V3 = [side * 2.4, -2.45, -0.55], el: V3 = [side * 3.3, Math.min(hand.y - 0.5, -4.4), 0.5], wr: V3 = [hand.x, hand.y, hand.z];
  const armS: SDF.SdfFn = (x, y, z) => smin(cap(x, y, z, sh, el, 0.47, 0.34), cap(x, y, z, el, wr, 0.36, 0.25), 0.1) + 0.04 * (n3(x * 3, y * 3, z * 3) - 0.5);
  const lo = [0, 1, 2].map((i) => Math.min(sh[i], el[i], wr[i]) - 0.9) as V3, hi = [0, 1, 2].map((i) => Math.max(sh[i], el[i], wr[i]) + 0.9) as V3;
  const armG = net(lo, hi, 0.055, armS); g.add(weather(armG), mangy(armG, Math.round(o.dense * 0.45), 91, () => 0.75));
  const off: V3[] = [[-side * 2.4, -2.45, -0.55], [-side * 2.95, -4.7, -0.5], [-side * 2.6, -7.2, 0.4]], offG = net([-side * 2.7 - 1.1, -7.8, -1.4], [-side * 2.7 + 1.1, -1.8, 1.1], 0.06, (x, y, z) => smin(cap(x, y, z, off[0], off[1], 0.47, 0.34), cap(x, y, z, off[1], off[2], 0.36, 0.25), 0.1) + 0.04 * (n3(x * 3, y * 3, z * 3) - 0.5));
  g.add(weather(offG), mangy(offG, Math.round(o.dense * 0.45), 97, () => 0.75));
  for (let i = 0; i < 5; i++) { const t = 0.42 + i * 0.12, c = v(...el).lerp(v(...wr), t), r = solid(new THREE.CylinderGeometry(0.41 - t * 0.12, 0.42 - t * 0.12, 0.1, 28, 1), leather("#4a2c1a", 0.7)); r.position.copy(c); r.quaternion.setFromUnitVectors(v(0, 1, 0), v(...wr).sub(v(...el)).normalize()); g.add(r); }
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
  sg.setIndex(idx); sg.computeVertexNormals(); const sail = cloth("#565c55", 5, 0.5); sail.side = THREE.DoubleSide; g.add(solid(sg, sail));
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
};
const hero = (scene: THREE.Scene, at: THREE.Vector3, yaw: number, s: number, lift: number) => {
  const a = adventurer("#3b3524", lift); scene.add(place(a, at, [0, yaw, 0], s)); a.updateMatrixWorld();
  return a.localToWorld((a.userData.lamp as THREE.Vector3).clone());
};

const MIST = "#9fb2b0";
/** Overcast noon: light comes from the whole sky, and the damp ground gives a little green back. */
const overcast = (scene: THREE.Scene, k: number) => scene.add(new THREE.HemisphereLight("#cfe0e4", "#33433a", k));
/** Rainforest seen from far off: rounded crowns, each darker underneath, a few giants standing clear of the roof. */
const rainforest = (scene: THREE.Scene, hills: { c: V3; r: V3; n: number }[]) => {
  const crown = new THREE.IcosahedronGeometry(1, 14), p = crown.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const q = v(p.getX(i), p.getY(i), p.getZ(i)), k = 0.66 + 0.45 * n3(q.x * 2.6 + 5, q.y * 2.6 + 5, q.z * 2.6 + 5) + 0.2 * n3(q.x * 7 + 9, q.y * 7 + 9, q.z * 7 + 9) + 0.26 * n3(q.x * 17 + 20, q.y * 17 + 20, q.z * 17 + 20);
    p.setXYZ(i, q.x * k, q.y * k * 0.66, q.z * k); const s = (0.16 + 0.84 * c01(q.y * 0.6 + 0.45)) * (0.5 + 0.8 * c01((k - 0.8) * 2)); col.set([s, s, s], i * 3);
  }
  crown.setAttribute("color", new THREE.BufferAttribute(col, 3)); crown.computeVertexNormals();
  const C: Inst[] = [], T: Inst[] = [], tone = (a: number) => new THREE.Color().setHSL(0.31 + 0.09 * seeded(a, 1, 301), 0.3, 0.075 + 0.085 * seeded(a, 2, 301));
  let id = 0;
  hills.forEach(({ c, r, n }) => {
    scene.add(place(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2).scale(r[0], r[1], r[2]), matte("#1a2a20", 1)), v(...c)));
    for (let i = 0; i < n; i++, id++) {
      const a = seeded(id, 3, 302) * 6.283, d = Math.sqrt(seeded(id, 4, 302)), x = Math.cos(a) * d, z = Math.sin(a) * d, y = Math.sqrt(1 - d * d), at = v(c[0] + x * r[0], c[1] + y * r[1], c[2] + z * r[2]), s = 1.5 + 1.5 * seeded(id, 5, 302);
      const tall = seeded(id, 6, 302) > 0.95 && y > 0.3;
      if (tall) { const h = 2.2 + 2.4 * seeded(id, 7, 302); T.push({ m: xf(at.clone().add(v(0, h / 2, 0)), [0, 0, (seeded(id, 8, 302) - 0.5) * 0.12], [0.16, h, 0.16]) }); for (let k = 0; k < 7; k++) C.push({ m: xf(at.clone().add(v((seeded(id, k, 303) - 0.5) * 2.6, h + (seeded(id, k, 304) - 0.4) * 2.4, (seeded(id, k, 305) - 0.5) * 2.4)), [k, k * 2, 0], s * (0.38 + 0.3 * seeded(id, k, 306))), c: tone(id * 5 + k) }); }
      C.push({ m: xf(at.add(v(0, s * 0.25, 0)), [(seeded(id, 9, 302) - 0.5) * 0.4, a * 3, 0], s), c: tone(id * 5 + 4) });
    }
  });
  const lm = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.95 });
  scene.add(many(crown, lm, C), many(new THREE.CylinderGeometry(0.7, 1.2, 1, 8), matte("#6d6f63", 0.95), T));
};
/** Sea stack: a finger of mossy rock. */
const stack = (seed: number, w: number, h: number) => {
  const geo = mossPaint(net([-w * 1.6, -1, -w * 1.6], [w * 1.6, h + 1, w * 1.6], w / 13, (x, y, z) => smax(Math.hypot(x + 0.25 * w * Math.sin(y * 0.5 + seed), z) - w * (1.05 - 0.35 * c01(y / h) + 0.4 * (fbm3(x / w + seed, y * 0.35, z / w) - 0.5)), y - h - 0.5 * w * (n3(x / w * 2, seed, z / w * 2) - 0.5), 0.3) + 0.16 * w * (n3(x * 2.2 / w, y * 1.3 / w, z * 2.2 / w) - 0.5)), 0.6 / w, 0.0, "#4c5654", "#37502c");
  return solid(geo, rockMat());
};

/** 5. THE ISLAND: fog, forest, dead ships. It takes a moment to notice that one of the hills has eyes. */
export const pawtaker = (): Look => {
  const b = base(MIST, 0.0088, 42, v(0.4, 10.6, 20), v(0.2, 10.2, -40), "#dbe8ea", 1.5);
  const { scene } = b; overcast(scene, 1.5);
  // the sea
  const sea = new THREE.PlaneGeometry(170, 150, 340, 300); sea.rotateX(-Math.PI / 2); sea.translate(0, 0, -60);
  const sp = sea.attributes.position; for (let i = 0; i < sp.count; i++) sp.setY(i, 0.3 * (n3(sp.getX(i) * 0.9, 1, sp.getZ(i) * 1.7) - 0.5) + 0.14 * (n3(sp.getX(i) * 2.2, 4, sp.getZ(i) * 3) - 0.5)); sea.computeVertexNormals();
  const wm = matte("#3d5553", 0.32); wm.clearcoat = 0.5; scene.add(solid(sea, wm));
  // the wrecks
  scene.add(place(longship(), v(4.6, -0.55, -13), [0.22, 0.75, 0.1], 1.15), place(longship(), v(-5.6, -0.9, -25), [-0.3, -0.5, -0.12], 1.25), place(longship(), v(7.8, -0.4, -37), [0.12, 2.5, 0.16], 1.3), place(longship(), v(-1.2, -0.7, -44), [0.25, 0.25, -0.08], 1.3));
  // forest in folds, each paler than the last
  rainforest(scene, [{ c: [-17, -1, -50], r: [13, 9, 9], n: 330 }, { c: [18, -1, -56], r: [13, 11, 10], n: 360 }, { c: [1, -1.5, -66], r: [22, 8.5, 9], n: 460 }, { c: [-24, -1, -84], r: [20, 21, 12], n: 420 }, { c: [27, -1, -92], r: [19, 25, 12], n: 420 }]);
  scene.add(place(stack(3, 2.1, 13), v(-8.6, -0.5, -39)), place(stack(8, 1.5, 9), v(-11.6, -0.5, -34)), place(stack(5, 1.7, 8), v(11.5, -0.5, -45)));
  // him
  const S = 4.3, at = v(2.6, 30, -82);
  scene.add(place(giant({ axeAt: [-3.0, -0.75, 1.5], axeRot: [0, 0.35, 0.14], grip: -3.2, eye: 2.6, heat: 0.12, dense: 22000 }), at, [0.12, -0.08, 0.04], S));
  // the ledge we stand on
  const ledge: SDF.SdfFn = (x, y, z) => SDF.sdRoundBox(x + 0.6 * Math.sin(z * 0.4), y, z, -1.3, 4.6, 12, 2.0 + 0.09 * z, 2.0, 7.6, 0.6) + erode(x, y, z, 0.22, 0.75) + 0.16 * (n3(x * 1.1, y * 1.1, z * 1.1) - 0.5);
  const lg = mossPaint(net([-6.5, 2.0, 3.0], [4.5, 7.9, 19], 0.085, ledge), 0.9, 0.12, "#565f5c", "#3c5527");
  const grass = tufts(lg, 26000, 0.075, 0.9, 0.12, 71); (grass.material as THREE.MeshStandardMaterial).color.set("#7f9a90"); scene.add(solid(lg, rockMat()), grass);
  const top = (x: number, z: number) => land(ledge, v(x, 9, z), v(0, -1, 0)) ?? v(x, 6.8, z);
  const fl: Inst[] = []; for (let i = 0; i < 46; i++) { const z = 5 + seeded(i, 1, 311) * 10, s = seeded(i, 2, 311) > 0.42 ? -1 : 1, x = -1.1 + s * (1.15 + seeded(i, 3, 311) * 1.7), q = land(ledge, v(x, 9, z), v(0, -1, 0)); if (q && q.y > 5.6) fl.push({ m: xf(q, [(seeded(i, 4, 311) - 0.5) * 0.4, seeded(i, 5, 311) * 6, 0], 0.6 + 0.6 * seeded(i, 6, 311)), c: new THREE.Color().setHSL(0.3 + 0.06 * seeded(i, 7, 311), 0.35, 0.1 + 0.1 * seeded(i, 8, 311)) }); }
  scene.add(many(fern(), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75, side: THREE.DoubleSide }), fl));
  hero(scene, top(-0.9, 6.2).add(v(0, -0.02, 0)), -0.15, 1.25, 0.6);
  birds(scene, v(-4, 21, -50), v(16, 7, 8), 22, 0.55);
  const card = (c: string, w: number, h: number, o: number, id: number, x: number, y: number, z: number) => scene.add(place(fogCard(c, w, h, o, id), v(x, y, z)));
  card("#b4c4c2", 90, 26, 0.75, 1, 4, 8, -72); card("#a9bbb9", 80, 15, 0.8, 2, -6, 4.5, -58); card("#adbfbd", 60, 9, 0.7, 3, 6, 2.6, -40); card("#a9bab8", 44, 6, 0.55, 6, -4, 1.4, -19); card("#b9c8c6", 120, 30, 0.2, 5, -10, 24, -76);
  return {
    ...b, focus: v(0, 9, -12), aperture: 0.02, domeUp: 0.45,
    areas: [spot(scene, "#dcebee", 5200, at.clone().add(v(-12, 32, 20)), at.clone().add(v(0, -6, 0)), 0.6, 6, 1, 1024)],
    exposure: 0.98, bloom: 0.05, saturation: 0.92, tint: [0.97, 1.01, 1.02], shadowTint: [0.004, 0.012, 0.014], keepRed: 0.5, grain: 0.03, vignette: 0.24,
  };
};
/** 6. The mist thins, and he is already here. */
export const pawtakerClose = (): Look => {
  const b = base(MIST, 0.04, 44, v(-0.6, 2.0, 7.4), v(0.05, 2.95, -1), "#dbe8ea", 1.35);
  const { scene } = b; overcast(scene, 1.0);
  jungle(scene, "#b9c6bf", "#9fb2b0", 0, false);
  scene.add(place(giant({ axeAt: [-3.3, -2.2, 0.8], axeRot: [-0.05, 2.7, 0.1], grip: -3.4, eye: 2.4, heat: 0.12, dense: 38000 }), v(0.35, 5.2, -4.3), [0.22, -0.1, 0.09], 1.42));
  hero(scene, v(0.6, groundY(0.6, 0.0) + 0.01, 0.0), 0.1, 1.15, 0.9);
  canopy(scene, [[-6.4, -13, 9], [-3.9, -16, 10.5], [5.2, -14, 9.5], [7.6, -12, 8.5], [2.4, -18, 11], [-8.5, -17, 11], [-5, -12, 5], [4.4, -12, 5.2], [-2.8, -13, 5.6], [2.5, -13, 5.4], [7, -11, 5], [-7.5, -11, 5.2], [0, -14, 6]]);
  scene.add(place(fogCard("#b2c3c1", 22, 12, 0.7, 4), v(0, 4.5, -9)), place(fogCard("#a9bbb8", 11, 1.9, 0.55, 5), v(0.2, 0.35, -0.9)), place(fogCard("#b2c3c1", 7, 1.8, 0.35, 3), v(-2.2, 0.9, 0.6)), place(fogCard("#b2c3c1", 7, 1.5, 0.3, 7), v(3.0, 0.7, -0.4)));
  return {
    ...b, focus: v(0.2, 3.4, -1.6), aperture: 0.025, domeUp: 0.4,
    areas: [
      spot(scene, "#dcebee", 620, v(-3.5, 11, 1.5), v(0.3, 3.6, -3.6), 0.6, 1.6, 1),
      spot(scene, "#cfe0e2", 260, v(5, 7, 3), v(1.6, 2.2, -2.6), 0.4, 1.4, 1, 1024),
      spot(scene, "#9fc0c4", 260, v(6, 9, -8), v(0.3, 3.6, -4), 0.6, 1.2, 1, 1024),
    ],
    exposure: 0.98, bloom: 0.07, saturation: 0.92, tint: [0.97, 1.01, 1.02], shadowTint: [0.004, 0.012, 0.014], keepRed: 0.5, grain: 0.035, vignette: 0.3,
  };
};

/** Workbench: the head and the paws in plain light, for sculpting. */
export const bench = (): Look => {
  const b = base("#3a3532", 0.0, 30, v(0, 0.1, 8), v(0, 0, 0), "#ffffff", 1.2), { scene } = b;
  scene.add(place(monkeyHead(2.4, 20000), v(0, 1.05, 0), [0.1, -0.35, 0], 0.95));
  [[], [0, 1], [0, 1, 2]].forEach((f, i) => { const p = monkeyPaw(f, true, i + 1), g = new THREE.Group(); g.add(solid(p.hide, hideMat()), solid(p.fur, furMat())); scene.add(place(g, v((i - 1) * 0.82, -1.35, 1.2), [0, i === 2 ? 0.5 : -0.1, 0], 1.05)); });
  return { ...b, focus: v(0, 0, 0.5), aperture: 0, domeUp: 0.1, areas: [spot(scene, "#ffd9b0", 520, v(-4, 5, 6), v(0, 0, 0), 0.5, 0.5), spot(scene, "#ff5a30", 300, v(5, 3, -4), v(0, 0, 0), 0.6, 0.5)], exposure: 1, bloom: 0, saturation: 1, tint: [1, 1, 1], shadowTint: [0, 0, 0], keepRed: 0, grain: 0, vignette: 0 };
};
