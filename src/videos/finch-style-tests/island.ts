import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as SDF from "../../shared/scale-zoom/sdfMesh";
import { cloth, glow, leather, matte, metal, seeded } from "./materials";
import { solid } from "./models";
import { base, beam, dust, place, spot, type Look } from "./looks";

const { smin, smax } = SDF;
type V3 = [number, number, number];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const cap = (x: number, y: number, z: number, a: V3, b: V3, r1: number, r2: number) => SDF.sdTaperedCapsule(x, y, z, ...a, ...b, r1, r2);
const ell = (x: number, y: number, z: number, c: V3, r: V3) => SDF.sdEllipsoid(x, y, z, ...c, ...r);
const c01 = (t: number) => Math.max(0, Math.min(1, t));

const n3 = (x: number, y: number, z: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), w = f(y - yi), q = f(z - zi);
  const h = (a: number, b: number, c: number) => seeded(xi + a, yi + b, zi + c + 40);
  const m = (a: number, b: number, t: number) => a + (b - a) * t;
  return m(m(m(h(0, 0, 0), h(1, 0, 0), u), m(h(0, 1, 0), h(1, 1, 0), u), w), m(m(h(0, 0, 1), h(1, 0, 1), u), m(h(0, 1, 1), h(1, 1, 1), u), w), q);
};
const fbm3 = (x: number, y: number, z: number) => n3(x, y, z) * 0.55 + n3(x * 2.1, y * 2.1, z * 2.1) * 0.3 + n3(x * 4.3, y * 4.3, z * 4.3) * 0.15;
/** Weathered stone: flat chipped plates (Worley cells) with worn seams, then grit. */
const erode = (x: number, y: number, z: number, k: number, f = 3.1) => {
  const X = x * f + 0.5 * n3(x * 3, y * 3, z * 3), Y = y * f * 1.25, Z = z * f;
  const xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z);
  let a = 9, b = 9, id = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let q = -1; q < 2; q++) {
    const cx = xi + i, cy = yi + j, cz = zi + q, s = cz * 7 + 3;
    const d = Math.hypot(cx + seeded(cx, cy, s) - X, cy + seeded(cx, cy, s + 1) - Y, cz + seeded(cx, cy, s + 2) - Z);
    if (d < a) { b = a; a = d; id = seeded(cx, cy, s + 4); } else if (d < b) b = d;
  }
  const seam = c01(1 - (b - a) / 0.13);
  return k * (0.75 * seam * seam + 0.55 * (id - 0.5) * (1 - seam) + 0.55 * (n3(x * 9, y * 9, z * 9) - 0.5));
};

const net = (min: V3, max: V3, cell: number, sdf: SDF.SdfFn) =>
  SDF.buildSurfaceNetsGeometry({ boundsMin: min, boundsMax: max, dims: max.map((m, i) => Math.ceil((m - min[i]) / cell)) as V3, sdf, smoothPasses: 1 });

const rockMat = () => {
  const m = leather("#ffffff", 0.93); m.vertexColors = true; m.clearcoat = 0; m.bumpScale = 2.2; return m;
};
/** Paint moss where rain would land, bare stone where it would not. */
const mossPaint = (g: THREE.BufferGeometry, f: number, bias = 0, stone = "#4e5350", moss = "#48701c") => {
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  const s = new THREE.Color(stone), m = new THREE.Color(moss), o = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = fbm3(p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
    const t = c01((n.getY(i) * 0.75 + k * 1.5 - 0.8 + bias) * 2.4);
    o.copy(s).multiplyScalar(0.45 + k * 1.1).lerp(m.clone().multiplyScalar(0.5 + k), t);
    c.set([o.r, o.g, o.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
};
/** Real tufts standing on the mossy parts, so the edge of the silhouette goes fuzzy. */
const tufts = (g: THREE.BufferGeometry, count: number, size: number, f: number, bias = 0, seed = 1) => {
  const p = g.attributes.position, n = g.attributes.normal;
  const blade = new THREE.ConeGeometry(0.16, 1, 3, 1); blade.translate(0, 0.42, 0);
  const mesh = new THREE.InstancedMesh(blade, matte("#ffffff", 0.95), count);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = v(0, 1, 0), N = v(0, 0, 0), P = v(0, 0, 0), S = v(0, 0, 0), C = new THREE.Color();
  let k = 0;
  for (let i = 0; i < count * 9 && k < count; i++) {
    const j = Math.floor(seeded(i, seed, 71) * p.count);
    P.fromBufferAttribute(p, j); N.fromBufferAttribute(n, j);
    const t = N.y * 0.75 + fbm3(P.x * f, P.y * f, P.z * f) * 1.5 - 0.8 + bias;
    if (t < 0.12) continue;
    N.x += (seeded(i, 2, seed) - 0.5) * 1.3; N.z += (seeded(i, 3, seed) - 0.5) * 1.3; N.y += 0.1; N.normalize();
    Q.setFromUnitVectors(up, N);
    const s = size * (0.5 + seeded(i, 4, seed) * 1.1) * Math.min(1, 0.45 + t);
    mesh.setMatrixAt(k, M.compose(P, Q, S.set(s, s, s)));
    mesh.setColorAt(k++, C.setHSL(0.2 + seeded(i, 5, seed) * 0.09, 0.55, 0.1 + seeded(i, 6, seed) * 0.17));
  }
  mesh.count = k; mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

/** The giant: a macaque carved from island rock, half asleep under a thousand years of moss. */
const giantHead = (ember: string, k: number) => {
  const g = new THREE.Group();
  const sdf: SDF.SdfFn = (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y, z, [0, 0.34, -0.22], [0.8, 0.7, 0.84]);
    d = smin(d, ell(x, y, z, [0, -0.6, 0.3], [0.56, 0.4, 0.66]), 0.26);
    d = smin(d, ell(x, y, z, [0, -0.36, 0.74], [0.5, 0.36, 0.56]), 0.14); // long muzzle
    d = smin(d, cap(ax, y, z, [0.74, 0.1, 0.1], [0.68, -0.62, 0.0], 0.24, 0.27), 0.14); // cheek ruff
    d = smin(d, cap(ax, y, z, [0.06, 0.29, 0.74], [0.62, 0.4, 0.42], 0.17, 0.15), 0.08); // heavy brow
    d = smin(d, cap(x, y, z, [0, 0.12, 0.8], [0, -0.1, 1.2], 0.085, 0.1), 0.12);
    d = smin(d, ell(ax, y, z, [0.96, 0.12, -0.12], [0.14, 0.3, 0.22]), 0.08);
    d = smax(d, -ell(ax, y, z, [0.96, 0.12, 0.05], [0.07, 0.18, 0.14]), 0.05);
    d = smax(d, -ell(ax, y, z, [0.28, 0.09, 0.84], [0.15, 0.085 + (ax - 0.28) * 0.1, 0.3]), 0.05);
    d = smax(d, -cap(ax, y, z, [0.055, -0.14, 1.36], [0.13, -0.1, 1.2], 0.045, 0.05), 0.03);
    const lip = -0.47 - 0.42 * x * x + 0.02 * Math.sin(x * 9);
    d = smax(d, -Math.max(Math.abs(y - lip) - 0.022, ax - 0.5, 0.45 - z, -(d + 0.11)), 0.035);
    // age lines
    d += 0.013 * Math.sin(y * 34 + ax * 9) * c01(1 - Math.abs(y - 0.68) * 3.2) * c01(z * 2);
    return d + erode(x, y, z, 0.075);
  };
  const geo = mossPaint(net([-1.25, -1.3, -1.2], [1.25, 1.3, 1.5], 0.024, sdf), 2.3, -0.02);
  g.add(solid(geo, rockMat()), tufts(geo, 24000, 0.055, 2.3, -0.06));
  for (const s of [-1, 1]) {
    g.add(place(new THREE.Mesh(new THREE.SphereGeometry(0.066, 32, 24), glow(ember, k)), v(s * 0.275, 0.085, 0.64)));
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: "#120100" }));
    pupil.scale.set(0.018, 0.046, 0.014); pupil.position.set(s * 0.27, 0.085, 0.703); g.add(pupil);
  }
  return g;
};
const giantBody = () => {
  const sdf: SDF.SdfFn = (x, y, z) => {
    let d = ell(x, y, z, [0, -1.5, -1.25], [2.0, 1.45, 1.2]);
    d = smin(d, ell(Math.abs(x), y, z, [1.75, -0.95, -0.9], [0.85, 0.85, 0.85]), 0.4);
    d = smin(d, cap(x, y, z, [1.85, -1.1, -0.6], [1.6, -2.15, 0.85], 0.62, 0.46), 0.25);
    d = smin(d, cap(x, y, z, [1.6, -2.15, 0.85], [0.78, -2.1, 1.75], 0.45, 0.3), 0.2);
    d = smin(d, cap(x, y, z, [-1.85, -1.1, -0.6], [-1.75, -2.6, 0.7], 0.62, 0.5), 0.25);
    return d + erode(x, y, z, 0.15, 1.7);
  };
  const g = new THREE.Group(), geo = mossPaint(net([-3, -2.9, -2.7], [3, 0.3, 2.3], 0.058, sdf), 1.7, 0.05);
  g.add(solid(geo, rockMat()), tufts(geo, 20000, 0.085, 1.7, 0, 2));
  return g;
};
/** The paw. Wrist at 0, fingers to +Z, palm up. */
const paw = () => {
  const fx = [-0.42, -0.14, 0.14, 0.41], ln = [0.74, 0.9, 0.86, 0.66];
  const J = fx.map((x, i) => {
    const pts: V3[] = [[x, 0, 0.92]]; let a = 0.05;
    [0.4, 0.36, 0.28].forEach((f, q) => { const p = pts[q], l = ln[i] * f; pts.push([p[0] + x * 0.3 * l, p[1] + Math.sin(a) * l, p[2] + Math.cos(a) * l]); a += 0.36 + 0.07 * i; });
    return pts;
  });
  const sdf: SDF.SdfFn = (x, y, z) => {
    let d = SDF.sdRoundBox(x, y, z, 0, 0, 0.5, 0.36, 0.04, 0.34, 0.17);
    d = smin(d, cap(x, y, z, [0, 0, -0.7], [0, 0, 0.1], 0.36, 0.28), 0.22);
    let f = 9;
    J.forEach((p) => { [0, 1, 2].forEach((q) => { f = Math.min(f, cap(x, y, z, p[q], p[q + 1], 0.165 - q * 0.03, 0.118 - q * 0.02)); }); });
    d = smin(d, f, 0.07);
    J.forEach((p) => { [1, 2].forEach((q) => { d = smin(d, ell(x, y, z, p[q], [0.155 - q * 0.016, 0.145 - q * 0.016, 0.13 - q * 0.012]), 0.03); }); });
    d = smin(d, smin(cap(x, y, z, [-0.4, 0.02, 0.25], [-0.78, 0.12, 0.55], 0.2, 0.15), cap(x, y, z, [-0.78, 0.12, 0.55], [-0.86, 0.36, 0.8], 0.145, 0.11), 0.05), 0.12);
    d = smax(d, -ell(x, y, z, [0, 0.36, 0.52], [0.36, 0.24, 0.36]), 0.14);
    d = smax(d, -cap(x, y, z, [-0.3, 0.17, 0.62], [0.36, 0.17, 0.78], 0.028, 0.02), 0.04);
    d = smax(d, -cap(x, y, z, [-0.2, 0.17, 0.2], [0.02, 0.15, 0.8], 0.026, 0.02), 0.04);
    return d + erode(x, y, z, 0.05, 5);
  };
  const g = new THREE.Group(), geo = mossPaint(net([-1.15, -0.4, -0.95], [0.85, 1.0, 2.0], 0.02, sdf), 3, -0.1);
  const claw = matte("#1a1310", 0.4); claw.clearcoat = 0.5;
  [...J.map((p) => [p[2], p[3]]), [[-0.78, 0.12, 0.55], [-0.86, 0.36, 0.8]] as V3[]].forEach(([a, b]) => {
    const A = v(...a), B = v(...b), dir = B.clone().sub(A).normalize(), q: V3[] = [0, 0.09, 0.17, 0.235].map((t) => { const e = B.clone().addScaledVector(dir, 0.02 + t); return [e.x, e.y + t * t * 1.5, e.z - t * t * 2.2]; });
    g.add(solid(net(q[0].map((m) => m - 0.2) as V3, q[0].map((m) => m + 0.32) as V3, 0.014, (x, y, z) => smin(smin(cap(x, y, z, q[0], q[1], 0.074, 0.058), cap(x, y, z, q[1], q[2], 0.058, 0.034), 0.02), cap(x, y, z, q[2], q[3], 0.034, 0.008), 0.02)), claw));
  });
  g.add(solid(geo, rockMat()), tufts(geo, 13000, 0.042, 3, -0.12, 3));
  return g;
};

/** Adventurer: hood down, pack and bedroll, lantern held out in the left hand. One unit tall, facing -Z. */
const adventurer = (cloak: string, lift: number) => {
  const g = new THREE.Group();
  const co = cloth(cloak, 3, 0.7), lea = leather("#3a2113", 0.6), tr = cloth("#1c1a17", 3), skin = matte("#9c6b4c", 0.55), hair = leather("#1b100a", 0.6), brass = metal("#b98a45", 0.35);
  const elbow: V3 = [-0.22, 0.62 + lift * 0.05, -0.06], wrist: V3 = [-0.27, 0.6 + lift * 0.2, -0.22];
  g.add(solid(net([-0.36, 0.3, -0.32], [0.3, 0.88, 0.26], 0.0085, (x, y, z) => {
    let d = SDF.sdOvalCapsule(x, y, z, 0, 0.74, 0, 0, 0.4, 0.02, 0.092, 0.15, 0.78);
    d = smin(d, cap(x, y, z, [-0.1, 0.765, 0], [0.1, 0.765, 0], 0.046, 0.046), 0.05);
    d += 0.007 * Math.sin(Math.atan2(x, z) * 9 + y * 6) * Math.max(0, 0.68 - y) * 3.4;
    d = Math.max(d, 0.34 + 0.015 * Math.sin(Math.atan2(x, z) * 5) - y);
    d = smin(d, smin(cap(x, y, z, [-0.125, 0.755, 0], elbow, 0.045, 0.037), cap(x, y, z, elbow, wrist, 0.036, 0.03), 0.01), 0.02);
    d = smin(d, smin(cap(x, y, z, [0.125, 0.755, 0], [0.175, 0.58, 0.03], 0.045, 0.037), cap(x, y, z, [0.175, 0.58, 0.03], [0.17, 0.45, -0.05], 0.036, 0.03), 0.01), 0.02);
    // hood bunched on the shoulders
    return smin(d, ell(x, y, z, [0, 0.8, 0.055], [0.1, 0.05, 0.075]), 0.03);
  }), co));
  for (const s of [-1, 1]) {
    const f = s * 0.085;
    g.add(solid(net([-0.15, 0.0, -0.22], [0.15, 0.46, 0.22], 0.01, (x, y, z) => cap(x, y, z, [s * 0.05, 0.42, 0], [s * 0.062, 0.18, f * 0.7 - 0.012], 0.055, 0.044)), tr));
    g.add(solid(net([-0.15, -0.02, -0.26], [0.15, 0.26, 0.22], 0.009, (x, y, z) => smax(smin(cap(x, y, z, [s * 0.062, 0.21, f * 0.75], [s * 0.064, 0.05, f], 0.05, 0.04), cap(x, y, z, [s * 0.064, 0.03, f + 0.01], [s * 0.068, 0.028, f - 0.075], 0.036, 0.034), 0.03), -y, 0.008)), lea));
  }
  const ball = (m: THREE.Material, s: V3, p: V3) => { const o = solid(new THREE.SphereGeometry(1, 28, 20), m); o.scale.set(...s); o.position.set(...p); g.add(o); };
  ball(skin, [0.06, 0.078, 0.07], [0, 0.915, -0.012]);
  ball(skin, [0.026, 0.026, 0.028], [wrist[0], wrist[1], wrist[2] - 0.015]); ball(skin, [0.024, 0.034, 0.028], [0.169, 0.425, -0.06]);
  g.add(solid(net([-0.12, 0.8, -0.12], [0.12, 1.04, 0.15], 0.006, (x, y, z) => {
    let d = ell(x, y, z, [0, 0.936, 0.008], [0.073, 0.078, 0.079]);
    d = smax(d, -(y - 0.87 + (z - 0.02) * 0.3), 0.01);
    d = smin(d, ell(x, y, z, [0, 0.95, 0.09], [0.034, 0.034, 0.034]), 0.015);
    return d + 0.003 * Math.sin(x * 190 + Math.sin(y * 50) * 2);
  }), hair));
  g.add(solid(net([-0.13, 0.45, 0.04], [0.13, 0.8, 0.28], 0.008, (x, y, z) => {
    let d = SDF.sdRoundBox(x, y, z, 0, 0.6, 0.15, 0.06, 0.085, 0.025, 0.034);
    d = smin(d, SDF.sdRoundBox(x, y, z, 0, 0.57, 0.205, 0.038, 0.035, 0.006, 0.018), 0.01);
    return smax(d, -Math.max(Math.abs(Math.abs(x) - 0.045) - 0.005, 0.18 - z), 0.004);
  }), lea));
  const roll = solid(new THREE.CapsuleGeometry(0.036, 0.19, 10, 24), cloth("#8d7a55", 3)); roll.rotation.z = Math.PI / 2; roll.position.set(0, 0.755, 0.135); g.add(roll);
  // lantern
  const L = new THREE.Group();
  [[0, 0.032, 0.012], [0.105, 0.03, 0.01], [0.122, 0.016, 0.022]].forEach(([y, r, h]) => L.add(place(solid(new THREE.CylinderGeometry(r * 0.85, r, h, 20), brass), v(0, y, 0))));
  for (let i = 0; i < 4; i++) L.add(place(solid(new THREE.CylinderGeometry(0.0022, 0.0022, 0.1, 6), brass), v(Math.cos(i * 1.57 + 0.6) * 0.027, 0.053, Math.sin(i * 1.57 + 0.6) * 0.027)));
  L.children.forEach((o) => { o.castShadow = false; });
  const fl = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), glow("#ffa040", 7)); fl.scale.set(0.017, 0.035, 0.017); fl.position.y = 0.045; L.add(fl);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.002, 8, 24), brass); ring.position.y = 0.147; L.add(ring);
  L.position.set(wrist[0], wrist[1] - 0.18, wrist[2] - 0.015); g.add(L);
  g.userData.lamp = v(L.position.x, L.position.y + 0.05, L.position.z);
  return g;
};

const pathX = (z: number) => 0.45 * Math.sin(z * 0.45 + 0.6);
const groundY = (x: number, z: number) => {
  const off = Math.abs(x - pathX(z));
  return 0.75 * c01((off - 0.8) / 2.6) * (0.5 + fbm3(x * 0.5, 0, z * 0.5)) + 0.09 * (fbm3(x * 2, 3, z * 2) - 0.5);
};
const frondGeo = (len: number, pairs: number) => {
  const pos: number[] = [], at = (t: number) => v(0, Math.sin(t * 2.1) * len * 0.42, t * len * 0.9);
  for (let i = 0; i < pairs; i++) {
    const t = (i + 1) / (pairs + 1), p = at(t), q = at(t + 0.55 / pairs), w = len * 0.3 * Math.sin(Math.PI * Math.pow(t, 0.7)) + 0.01;
    for (const s of [-1, 1]) {
      const tip = v(s * w, p.y - w * 0.28, p.z + w * 0.45);
      pos.push(p.x, p.y, p.z, tip.x, tip.y, tip.z, q.x, q.y, q.z);
    }
    const a = at(t), b = at(t + 1 / (pairs + 1)), r = 0.006 * len;
    pos.push(-r, a.y, a.z, r, a.y, a.z, 0, b.y, b.z);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
};
const fern = () => mergeGeometries(Array.from({ length: 9 }, (_, i) => { const g = frondGeo(0.8 + 0.35 * seeded(i, 1, 6), 17); g.rotateY((i / 9) * 6.283 + seeded(i, 2, 6) * 0.5); return g; }))!;
const fogCard = (color: string, w: number, h: number, o: number, seed: number) => {
  const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d")!;
  for (let i = 0; i < 46; i++) {
    const x = 90 + seeded(i, 1, seed) * 332, y = 170 + seeded(i, 2, seed) * 190, r = 40 + seeded(i, 3, seed) * 90;
    const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "rgba(255,255,255,.13)"); q.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = q; g.fillRect(0, 0, 512, 512);
  }
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color, transparent: true, opacity: o, depthWrite: false, fog: false }));
};

const jungle = (scene: THREE.Scene, blooms: string, eyes: string) => {
  const gg = new THREE.PlaneGeometry(30, 34, 260, 300); gg.rotateX(-Math.PI / 2); gg.translate(0, 0, -7);
  const p = gg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i)));
  gg.computeVertexNormals();
  const col = new Float32Array(p.count * 3), mud = new THREE.Color("#2b1d13"), ms = new THREE.Color("#34491a"), o = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), k = fbm3(x * 1.8, 1, z * 1.8);
    o.copy(mud).lerp(ms, c01((Math.abs(x - pathX(z)) - 0.32 + (k - 0.5) * 1.1) * 3)).multiplyScalar(0.5 + k); col.set([o.r, o.g, o.b], i * 3);
  }
  gg.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(solid(gg, rockMat()));
  // ferns crowd the path but leave it open
  const N = 330, F = new THREE.InstancedMesh(fern(), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75, side: THREE.DoubleSide }), N);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const z = 5.4 - seeded(i, 2, 14) * 19, s = seeded(i, 1, 14) > 0.5 ? 1 : -1, x = pathX(z) + s * ((z > 0.5 ? 1.75 : 1.3) + Math.pow(seeded(i, 3, 14), 1.3) * 5.5), k = 0.55 + seeded(i, 4, 14) * 0.75;
    F.setMatrixAt(i, M.compose(v(x, groundY(x, z) - 0.03, z), Q.setFromEuler(E.set((seeded(i, 6, 14) - 0.5) * 0.4, seeded(i, 5, 14) * 6.28, 0)), v(k, k, k)));
    F.setColorAt(i, C.setHSL(0.26 + seeded(i, 7, 14) * 0.07, 0.55, 0.13 + seeded(i, 8, 14) * 0.15));
  }
  F.castShadow = F.receiveShadow = true; scene.add(F);
  // red flowers are the island's warning colour
  const petal = mergeGeometries(Array.from({ length: 6 }, (_, i) => { const g = new THREE.SphereGeometry(1, 10, 8); g.scale(0.018, 0.007, 0.045); g.translate(0, 0, 0.04); g.rotateX(-0.55); g.rotateY(i * 1.047); return g; }))!;
  const B = new THREE.InstancedMesh(petal, matte(blooms, 0.5), 170);
  for (let i = 0; i < 170; i++) {
    const cl = Math.floor(i / 9), z = 4.6 - seeded(cl, 2, 23) * 9 + (seeded(i, 1, 23) - 0.5) * 0.9, s = seeded(cl, 3, 23) > 0.45 ? 1 : -1, x = pathX(z) + s * (0.85 + seeded(cl, 4, 23) * 1.1) + (seeded(i, 2, 24) - 0.5) * 0.7, k = 0.8 + seeded(i, 5, 23) * 1.1;
    B.setMatrixAt(i, M.compose(v(x, groundY(x, z) + 0.06 + seeded(i, 6, 23) * 0.2, z), Q.setFromEuler(E.set((seeded(i, 7, 23) - 0.5), seeded(i, 8, 23) * 6, (seeded(i, 9, 23) - 0.5))), v(k, k, k)));
  }
  B.castShadow = B.receiveShadow = true; scene.add(B);
  // trees with buttress roots
  ([[-3.0, -1.4, 0.62], [3.3, -2.4, 0.7], [-4.4, -5.5, 0.9], [4.7, -7, 0.95], [-2.6, 2.4, 0.4], [-5.8, -10.5, 1.1], [5.9, -12, 1.1], [-3.2, -13.5, 0.7], [3.4, -14.5, 0.75], [1.2, -16, 0.6], [-1.0, -17, 0.55]] as V3[]).forEach(([x, z, r], i) => {
    const g = new THREE.CylinderGeometry(1, 1, 24, 72, 170, true), q = g.attributes.position;
    for (let j = 0; j < q.count; j++) {
      const y = q.getY(j) + 12, a = Math.atan2(q.getZ(j), q.getX(j));
      const root = Math.exp(-y * 1.1) * (0.9 + 1.5 * Math.pow(Math.abs(Math.sin(a * 2.5 + i)), 5));
      const R = r * (1 + root + 0.14 * Math.sin(a * 5 + y * 0.7 + i) + 0.4 * (fbm3(Math.cos(a) * 2 + i, y * 0.8, Math.sin(a) * 2) - 0.5) - y * 0.012);
      q.setXYZ(j, Math.cos(a) * R + 0.35 * Math.sin(y * 0.22 + i * 2), y - 0.3, Math.sin(a) * R);
    }
    g.computeVertexNormals();
    const t = new THREE.Group(); t.add(solid(mossPaint(g, 1.4, 0.32, "#3b2a1e", "#3a5219"), rockMat()));
    if (i < 5) t.add(tufts(g, 3500, 0.09, 1.4, 0.3, 30 + i));
    scene.add(place(t, v(x, groundY(x, z), z)));
  });
  const vine = matte("#27330f", 0.9);
  for (let i = 0; i < 15; i++) {
    const x0 = -4.5 + seeded(i, 1, 33) * 4.5, x1 = x0 + 2 + seeded(i, 2, 33) * 4, z = -3 - seeded(i, 3, 33) * 9, y = 10.6 + seeded(i, 4, 33) * 3, sag = 1 + seeded(i, 5, 33) * 2;
    scene.add(solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(x0, y, z), v((x0 * 2 + x1) / 3, y - sag * 0.85, z), v((x0 + x1 * 2) / 3, y - sag, z), v(x1, y + 0.4, z)]), 40, 0.022 + seeded(i, 6, 33) * 0.03, 6), vine));
  }
  // creatures: pairs of eyes, and stilt-legged things standing in the mist
  ([[-2.05, 1.1, -0.5, 0.034], [2.3, 0.95, -0.7, 0.03], [-1.75, 0.72, 1.7, 0.02], [2.75, 3.1, -3.2, 0.04], [-3.1, 4.3, -3.2, 0.04], [1.9, 0.6, 2.0, 0.016]] as const).forEach(([x, y, z, r], i) => {
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), glow(eyes, 3)); e.scale.y = 0.6; scene.add(place(e, v(x + s * r * 2, y + s * 0.01 * ((i % 3) - 1), z))); }
  });
};
const stalker = () => solid(net([-0.8, -0.05, -0.8], [0.8, 2.9, 1.1], 0.03, (x, y, z) => {
  let d = ell(x, y, z, [0, 1.75, 0], [0.24, 0.24, 0.48]);
  d = smin(d, cap(x, y, z, [0, 1.85, 0.35], [0, 2.5, 0.42], 0.1, 0.05), 0.12);
  d = smin(d, cap(x, y, z, [0, 2.52, 0.4], [0, 2.38, 1.0], 0.1, 0.015), 0.05);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    d = smin(d, cap(x, y, z, [sx * 0.15, 1.7, sz * 0.3], [sx * 0.42, 1.25 + sz * 0.1, sz * 0.5], 0.07, 0.032), 0.05);
    d = Math.min(d, cap(x, y, z, [sx * 0.42, 1.25 + sz * 0.1, sz * 0.5], [sx * 0.34, 0, sz * 0.42], 0.033, 0.018));
  }
  return d;
}), matte("#120a08"));

/** 5. THE PAW: crimson dusk in a drowned jungle. The giant has already put its hand out. */
export const islandGiant = (): Look => {
  const b = base("#2b1512", 0.04, 48, v(-0.15, 1.75, 7.6), v(0.05, 3.2, -3), "#7fb5a4", 0.85);
  const { scene } = b;
  jungle(scene, "#d0121a", "#ff5a1e");
  scene.add(place(giantHead("#ff2606", 2.3), v(0, 5.0, -6.2), [0.2, -0.05, 0.05], 2.0), place(giantBody(), v(0, 4.7, -6.6), [0, 0, 0], 2.0));
  scene.add(place(paw(), v(0.95, 1.0, -1.9), [0.34, -0.3, 0], 1.6));
  const a = adventurer("#8c1218", 1);
  scene.add(place(a, v(-0.2, groundY(-0.2, 1.9) + 0.01, 1.9), [0, -0.3, 0], 1.12)); a.updateMatrixWorld();
  const lamp = a.localToWorld((a.userData.lamp as THREE.Vector3).clone());
  scene.add(place(stalker(), v(-3.0, 0.3, -9.5), [0, 0.8, 0], 2.2), place(stalker(), v(3.3, 0.4, -10.5), [0, -0.9, 0], 2.5));
  scene.add(place(fogCard("#d0492a", 24, 17, 0.75, 1), v(0, 5.5, -18.5)), place(fogCard("#a03a24", 20, 8, 0.6, 6), v(0, 2.6, -11.5)), place(fogCard("#5f5a48", 13, 4.0, 0.5, 2), v(0.5, 0.7, -4.4)), place(fogCard("#4e5242", 10, 2.0, 0.35, 3), v(-1.2, 0.35, 0.4)));
  scene.add(dust(110, v(0, 2.8, -2), v(6, 6, 6), "#ffb070", 0.006));
  return {
    ...b, focus: v(0, 1.6, 1.0), aperture: 0.025, domeUp: 0.35,
    areas: [
      spot(scene, "#ff9a48", 44, lamp, v(0.8, 1.7, -3), 1.25, 0.05, 1, 1024),
      spot(scene, "#ff9a48", 8, lamp.clone().add(v(0, 0.5, -0.1)), v(lamp.x + 0.2, 0, lamp.z - 0.3), 1.1, 0.05, 1, 1024),
      spot(scene, "#ff4a26", 1900, v(4, 14, -13), v(0, 3.5, -5.5), 0.7, 0.9, 0.9),
      spot(scene, "#ffc08a", 470, v(-0.9, 5.2, 4.6), v(0.1, 4.7, -5), 0.26, 0.5, 1, 1024),
      spot(scene, "#a8d8b0", 700, v(-1.5, 13, 5), v(0, 1, -2), 0.6, 1.2, 1),
    ],
    exposure: 1.1, bloom: 0.14, saturation: 1.02, tint: [1.02, 1, 0.97], shadowTint: [0.003, 0.006, 0.006], keepRed: 0, grain: 0.035, vignette: 0.4,
  };
};
/** 6. FACE TO FACE: night. One lantern, standing in the palm. */
export const islandPalm = (): Look => {
  const b = base("#050a09", 0.05, 44, v(-0.75, 3.1, 7.0), v(0.05, 3.15, -1), "#4f8a7c", 0.8);
  const { scene } = b;
  jungle(scene, "#d0121a", "#ff5a1e");
  scene.add(place(giantHead("#ff2004", 2.6), v(0.1, 3.85, -2.7), [0.3, -0.1, -0.06], 1.52), place(giantBody(), v(0.1, 3.7, -3.1), [0, 0, 0], 1.55));
  scene.add(place(paw(), v(0.75, 0.95, 0.25), [-0.08, -0.35, 0.04], 1.3));
  const a = adventurer("#8c1218", 1.5);
  scene.add(place(a, v(0.36, 1.27, 1.0), [0, -0.05, 0], 0.98)); a.updateMatrixWorld();
  const lamp = a.localToWorld((a.userData.lamp as THREE.Vector3).clone());
  scene.add(place(fogCard("#28423a", 12, 5, 0.5, 4), v(0, 1.2, -5.5)), place(fogCard("#35261c", 8, 2.6, 0.45, 5), v(0.3, 0.5, 0.2)), dust(120, v(0, 3, 0.6), v(5, 5, 4), "#ffb070", 0.006));
  return {
    ...b, focus: v(0.2, 2.6, 0.3), aperture: 0.035, domeUp: 0.25,
    areas: [
      spot(scene, "#ff9440", 46, lamp, v(0.1, 3.7, -2.4), 1.2, 0.06, 1),
      spot(scene, "#ff9440", 7, lamp.clone().add(v(-0.05, 0.4, 0.1)), v(0.4, 0.8, 1.1), 1.1, 0.05, 1, 1024),
      spot(scene, "#ff2a18", 420, v(4.2, 8, -8), v(0, 3.4, -2.8), 0.6, 0.7, 0.9, 1024),
      spot(scene, "#5fc4b4", 330, v(-5.5, 9.5, -4.5), v(0, 3.2, -2.6), 0.6, 0.7, 0.9, 1024),
    ],
    exposure: 1.08, bloom: 0.16, saturation: 1, tint: [1.02, 1, 0.98], shadowTint: [0.002, 0.006, 0.006], keepRed: 0, grain: 0.04, vignette: 0.45,
  };
};
