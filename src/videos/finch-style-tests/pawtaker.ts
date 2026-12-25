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

/** Finger bones of a dried paw. pose picks which fingers still move. */
const fingers = (pose: number) => [-0.12, -0.04, 0.045, 0.12].map((fx, i) => {
  const curl = pose === 0 ? 0.3 + 0.1 * i : pose === 1 ? 1.25 - 0.12 * i : i === 1 ? 0.05 : 1.45, l = [0.46, 0.56, 0.54, 0.42][i];
  const a: V3 = [fx, -0.52, 0.01], b: V3 = [fx * 1.45, -0.52 - Math.cos(curl * 0.5) * l * 0.5, 0.01 + Math.sin(curl * 0.5) * l * 0.5];
  return [a, b, [fx * 1.75, b[1] - Math.cos(curl * 1.5) * l * 0.5, b[2] + Math.sin(curl * 1.5) * l * 0.5] as V3];
});
/** Claws and the ragged fur cuff, kept apart so they can stay darker than the hide. */
const pawTrim = (pose: number) => {
  const parts: THREE.BufferGeometry[] = [], up = v(0, 1, 0);
  fingers(pose).forEach(([, b, c]) => { const d = v(...c).sub(v(...b)).normalize(); d.z -= 0.35; d.normalize(); const g = new THREE.ConeGeometry(0.027, 0.13, 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)); g.translate(c[0] + d.x * 0.055, c[1] + d.y * 0.055, c[2] + d.z * 0.055); parts.push(g); });
  for (let i = 0; i < 64; i++) { const a = i * 2.4, y = 0.06 - (i / 64) * 0.4, r = 0.085 + (i / 64) * 0.075, d = v(Math.sin(a) * 0.4, -1, Math.cos(a) * 0.32).normalize(), g = new THREE.ConeGeometry(0.018, 0.2 + 0.1 * seeded(i, 1, 44), 3); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)); g.translate(Math.sin(a) * r, y - 0.07, Math.cos(a) * r * 0.62); parts.push(g); }
  return mergeGeometries(parts)!;
};
const driedPaw = (pose: number) => net([-0.42, -1.3, -0.3], [0.45, 0.1, 0.55], 0.034, (x, y, z) => {
  let d = smin(ell(x, y, z, [0, -0.36, 0], [0.165, 0.25, 0.085]), cap(x, y, z, [0, 0.02, 0], [0, -0.22, 0], 0.1, 0.12), 0.1);
  fingers(pose).forEach(([a, b, c]) => {
    let f = Math.min(cap(x, y, z, a, b, 0.043, 0.03), cap(x, y, z, b, c, 0.032, 0.02));
    f = smin(f, ell(x, y, z, b, [0.042, 0.042, 0.042]), 0.02); // knuckles
    d = smin(d, f, 0.03);
  });
  d += 0.008 * Math.sin(y * 70) * c01(-y * 2 - 0.2); // withered creases
  return smin(d, cap(x, y, z, [0.16, -0.32, 0.02], [0.32, -0.52, 0.08], 0.045, 0.028), 0.04);
});
const apeSkull = () => {
  const g = net([-0.75, -0.95, -0.75], [0.75, 0.75, 0.95], 0.032, (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y, z, [0, 0.2, -0.12], [0.52, 0.46, 0.56]);
    d = smin(d, cap(ax, y, z, [0.05, 0.2, 0.42], [0.42, 0.22, 0.26], 0.09, 0.08), 0.08);
    d = smin(d, cap(ax, y, z, [0.44, 0.0, 0.18], [0.3, -0.28, 0.42], 0.075, 0.08), 0.08);
    d = smin(d, ell(x, y, z, [0, -0.34, 0.42], [0.27, 0.22, 0.3]), 0.14);
    d = smax(d, -ell(ax, y, z, [0.2, 0.03, 0.48], [0.135, 0.13, 0.24]), 0.04);
    d = smax(d, -ell(x, y, z, [0, -0.16, 0.66], [0.065, 0.1, 0.12]), 0.03);
    d = smax(d, -Math.max(Math.abs(Math.sin(x * 34)) * -0.06 + 0.012, Math.abs(y + 0.5) - 0.07, 0.3 - z), 0.02);
    return smin(d, cap(ax, y, z, [0.17, -0.44, 0.6], [0.18, -0.76, 0.64], 0.05, 0.012), 0.03) + 0.02 * (n3(x * 7, y * 7, z * 7) - 0.5);
  });
  return g;
};
const bone = () => { const m = leather("#b39a72", 0.72); m.bumpScale = 0.8; m.clearcoat = 0; return m; };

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
  const paws = [0, 1, 2].map(driedPaw), hide = leather("#4b3426", 0.8);
  for (let i = 0; i < 9; i++) g.add(place(solid(paws[i % 3], hide), v(Math.cos(i * 2.2) * 0.24, -0.72 - 0.05 * i, Math.sin(i * 2.2) * 0.26), [0.1, -i * 2.2 + 1.57, 0], 0.62));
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
  // iron body under the pelts
  g.add(solid(net([-3.4, -8.4, -2], [3.4, -0.9, 1.6], 0.085, torso), leather("#1a1412", 0.7)));
  const plate = new THREE.CapsuleGeometry(0.17, 0.2, 4, 10); plate.scale(1, 1, 0.24);
  const plates: Inst[] = [];
  for (let r = 0; r < 12; r++) for (let i = -9; i <= 9; i++) {
    const a = ((i + (r % 2) * 0.5) / 9) * 1.45, dir = v(-Math.sin(a), 0, -Math.cos(a)), y = -3.15 - r * 0.36, p = land(torso, v(Math.sin(a) * 5, y, Math.cos(a) * 5), dir);
    if (p) plates.push({ m: xf(p.addScaledVector(dir, -0.045), [-0.16, a, (seeded(i, r, 3) - 0.5) * 0.16], 1.06) });
  }
  g.add(many(plate, iron("#3e3a38", 0.42), plates));
  // pelts, then paw upon paw sewn over them
  const fur = net([-3.7, -4.1, -1.9], [3.7, -0.8, 1.7], 0.085, mantle);
  g.add(solid(fur, leather("#20140d", 0.95)));
  const p = fur.attributes.position, nn = fur.attributes.normal, hair = new THREE.ConeGeometry(0.02, 0.42, 3, 1); hair.translate(0, 0.17, 0);
  const strands: Inst[] = [], N = v(0, 0, 0), Q = new THREE.Quaternion();
  for (let i = 0; i < o.dense; i++) {
    const j = Math.floor(seeded(i, 1, 81) * p.count); N.fromBufferAttribute(nn, j); N.multiplyScalar(0.62); N.y -= 0.75; N.x += (seeded(i, 2, 81) - 0.5) * 0.7; N.z += (seeded(i, 3, 81) - 0.5) * 0.5; N.normalize();
    const s = 0.45 + seeded(i, 4, 81) * 0.6, t = seeded(i, 5, 81);
    strands.push({ m: new THREE.Matrix4().compose(v(p.getX(j), p.getY(j), p.getZ(j)), Q.setFromUnitVectors(v(0, 1, 0), N).clone(), v(s, s, s)), c: new THREE.Color().setHSL(0.055 + t * 0.025, 0.45, 0.035 + t * 0.085) });
  }
  g.add(many(hair, matte("#ffffff", 0.85), strands));
  const sets: Inst[][] = [[], [], []];
  for (let r = 0; r < 7; r++) for (let i = -12; i <= 12; i++) {
    const a = ((i + (r % 2) * 0.5) / 12) * 1.6, y = -1.5 - r * 0.38 - 0.2 * Math.abs(Math.sin(a));
    if (seeded(i, r, 17) < 0.05) continue;
    const anchor = v(Math.sin(a) * 2.5, y - 0.2, -0.3), from = v(Math.sin(a) * 4.6, y + 0.9, 0.4 + Math.cos(a) * 3.6), q = land(mantle, from, anchor.sub(from).normalize()); if (!q) continue;
    const k = seeded(i, r, 19), t = seeded(i, r, 23), e = 0.05;
    // hang each paw down the slope of the cloak, just proud of the fur
    const nrm = v(mantle(q.x + e, q.y, q.z) - mantle(q.x - e, q.y, q.z), mantle(q.x, q.y + e, q.z) - mantle(q.x, q.y - e, q.z), mantle(q.x, q.y, q.z + e) - mantle(q.x, q.y, q.z - e)).normalize();
    const up = v(0, 1, 0).addScaledVector(nrm, -nrm.y).normalize(), right = new THREE.Vector3().crossVectors(up, nrm);
    const basis = new THREE.Matrix4().makeBasis(right, up, nrm).setPosition(q.addScaledVector(nrm, 0.21)), s = 0.92 + t * 0.3;
    const col = new THREE.Color().setHSL(0.045 + t * 0.03, 0.4, 0.014 + 0.036 * seeded(i, r, 31) ** 1.5);
    sets[k > 0.82 ? 2 : k > 0.66 ? 1 : 0].push({ m: basis.multiply(xf(v(0, 0, 0), [-0.12 - t * 0.3, (t - 0.5) * 0.7, (seeded(i, r, 29) - 0.5) * 0.55], s)), c: col });
  }
  sets.forEach((l, i) => { const m = leather("#ffffff", 0.62); m.bumpScale = 1.8; g.add(many(driedPaw(i), m, l), many(pawTrim(i), matte("#0c0705", 0.5), l.map((e) => ({ m: e.m })))); });
  // helm: iron dome, spectacle guard, mail curtain, nothing inside but two embers
  const dome = (x: number, y: number, z: number) => ell(x, y, z, [0, 0.12, 0], [0.84, 1.0, 0.92]);
  g.add(solid(net([-1.15, -0.95, -1.15], [1.15, 1.45, 1.25], 0.024, (x, y, z) => {
    const ax = Math.abs(x), s = dome(x, y, z);
    let d = smax(s, -(y - 0.1 + (z < 0 ? 0.25 : 0)), 0.02);
    const shell = Math.abs(s - 0.03) - 0.055;
    d = Math.min(d, smax(shell, Math.max(Math.min(ax, Math.abs(z)) - 0.1, 0.1 - y), 0.03)); // cross bands
    d = Math.min(d, smax(shell - 0.02, Math.abs(y - 0.12) - 0.1, 0.03)); // brow band
    const px = ax - 0.31, py = (y + 0.1) * 1.15, rr = Math.hypot(px, py), zz = z - (0.86 - ax * ax * 0.42);
    d = smin(d, Math.hypot(rr - 0.235, zz) - 0.06, 0.03); // spectacles
    d = smin(d, SDF.sdRoundBox(x, y, z, 0, -0.18, 0.93, 0.055 + Math.max(0, -y) * 0.05, 0.36, 0.02, 0.03), 0.03);
    return d + 0.014 * (n3(x * 5, y * 5, z * 5) - 0.5);
  }), iron("#5a524c", 0.4)));
  g.add(solid(new THREE.SphereGeometry(0.72, 40, 30), new THREE.MeshBasicMaterial({ color: "#000000" })));
  const ring = new THREE.TorusGeometry(0.042, 0.0125, 5, 12), mail: Inst[] = [];
  for (let r = 0; r < 24; r++) for (let i = 0; i < 88; i++) {
    const a = ((i + (r % 2) * 0.5) / 88) * Math.PI * 2, y = -0.12 - r * 0.052, R = 0.86 + r * 0.013 + 0.03 * Math.sin(a * 9 + r * 0.1);
    if (Math.cos(a) > 0.45 && y > -0.42) continue;
    mail.push({ m: xf(v(Math.sin(a) * R * 0.95, y, Math.cos(a) * R), [r % 2 ? 0.5 : -0.5, a, 0], 1) });
  }
  g.add(many(ring, iron("#6b625a", 0.35), mail));
  const back = solid(new THREE.CylinderGeometry(0.8, 1.06, 1.05, 40, 1, true), new THREE.MeshBasicMaterial({ color: "#020101", side: THREE.DoubleSide })); back.position.y = -0.92; g.add(back);
  // embers: a white-hot core that falls away to red and spills onto the iron
  const ec = document.createElement("canvas"); ec.width = ec.height = 256; const ex = ec.getContext("2d")!, eg = ex.createRadialGradient(128, 128, 0, 128, 128, 128);
  ([[0, "#fff0b0"], [0.07, "#ffb040"], [0.15, "#ff4a0a"], [0.3, "#a01002"], [0.6, "#2a0200"], [1, "#000000"]] as const).forEach(([t, c]) => eg.addColorStop(t, c)); ex.fillStyle = eg; ex.fillRect(0, 0, 256, 256);
  const em = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ec), color: new THREE.Color(o.eye, o.eye, o.eye), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }); em.map!.colorSpace = THREE.SRGBColorSpace;
  for (const s of [-1, 1]) for (const [w, h, z] of [[0.62, 0.36, 0.8], [0.95, 0.75, 1.0]]) g.add(place(new THREE.Mesh(new THREE.PlaneGeometry(w, h), em), v(s * 0.3, -0.1, z), [0, 0, s * 0.24]));
  const sk = apeSkull(), bm = bone();
  g.add(place(solid(sk, bm), v(0, 0.62, 0.84), [-0.28, 0, 0], 0.42));
  for (const s of [-1, 1]) g.add(place(solid(sk, bm), v(s * 2.52, -1.72, 0.5), [0.1, s * 0.5, -s * 0.16], 0.86));
  // wish-candles: one burning for every wisher he still has
  const cg = new THREE.LatheGeometry([[0, 0], [1.25, 0], [1.05, 0.12], [0.98, 0.5], [1.08, 0.8], [0.95, 0.97], [0.6, 1], [0, 0.95]].map(([a, b]) => new THREE.Vector2(a, b)), 14);
  const fl = new THREE.LatheGeometry([[0, 0], [0.16, 0.1], [0.23, 0.3], [0.16, 0.65], [0, 1.2]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
  const wax: Inst[] = [], fire: Inst[] = [], stand = (q: THREE.Vector3, h: number, r: number) => { wax.push({ m: xf(q, [0, 0, 0], [r, h, r]) }); fire.push({ m: xf(q.clone().add(v(0, h, 0)), [0, 0, 0], r * 2.6) }); };
  for (let i = 0; i < 13; i++) { const a = 0.62 + (i / 12) * (Math.PI * 2 - 1.24), h = 0.32 + 0.42 * seeded(i, 1, 91); stand(v(Math.sin(a) * 0.93, 0.16, Math.cos(a) * 1.0), h, 0.062); }
  for (let i = 0; i < 34; i++) {
    const s = i % 2 ? 1 : -1, q = land(mantle, v(s * (1.15 + 2.0 * seeded(i, 2, 93)), 1.5, -0.95 + 1.0 * seeded(i, 3, 93)), v(0, -1, 0));
    if (q) stand(q.add(v(0, -0.06, 0)), 0.22 + 0.55 * seeded(i, 4, 93), 0.055 + 0.03 * seeded(i, 5, 93));
  }
  g.add(many(cg, new THREE.MeshPhysicalMaterial({ color: "#c9ae80", roughness: 0.55, emissive: "#a03408", emissiveIntensity: 0.4 }), wax), many(fl, glow("#ffa448", 5), fire, false));
  // axe and the fist round it
  const A = new THREE.Group(); const ax = axe(14, o.heat); ax.scale.setScalar(0.82); A.add(ax);
  const fist = net([-0.75, -0.62, -0.75], [0.75, 0.72, 0.75], 0.03, (x, y, z) => {
    let d = 9;
    [-0.42, -0.14, 0.14, 0.42].forEach((fy, i) => { const k = [0.13, 0.15, 0.155, 0.145][i]; d = smin(d, Math.hypot(Math.hypot(x, z) - 0.34, y - fy) - k, 0.03); });
    d = smin(d, SDF.sdRoundBox(x, y, z, 0.1, 0.0, -0.42, 0.24, 0.4, 0.06, 0.14), 0.12);
    return smin(d, cap(x, y, z, [-0.36, 0.36, -0.1], [0.06, 0.55, 0.42], 0.15, 0.11), 0.05);
  });
  A.add(place(solid(fist, leather("#1c1310", 0.5)), v(0, o.grip, 0)));
  for (let i = 0; i < 4; i++) A.add(place(solid(new THREE.BoxGeometry(0.34, 0.17, 0.05), iron("#5a524c", 0.4)), v(0, o.grip - 0.42 + i * 0.28, 0.5)));
  A.position.set(...o.axeAt); A.rotation.set(...o.axeRot); A.updateMatrix(); g.add(A);
  const hand = v(0, o.grip, -0.35).applyMatrix4(A.matrix), side = Math.sign(o.axeAt[0]) || 1;
  const sh: V3 = [side * 2.6, -2.7, -0.3], el: V3 = [side * 3.3, Math.min(hand.y - 0.5, -4.4), 0.5], wr: V3 = [hand.x, hand.y, hand.z];
  const armS: SDF.SdfFn = (x, y, z) => smin(cap(x, y, z, sh, el, 0.74, 0.6), cap(x, y, z, el, wr, 0.62, 0.36), 0.15) + 0.04 * (n3(x * 3, y * 3, z * 3) - 0.5);
  const lo = [0, 1, 2].map((i) => Math.min(sh[i], el[i], wr[i]) - 0.9) as V3, hi = [0, 1, 2].map((i) => Math.max(sh[i], el[i], wr[i]) + 0.9) as V3;
  g.add(solid(net(lo, hi, 0.07, armS), leather("#241812", 0.7)));
  for (let i = 0; i < 5; i++) { const t = 0.42 + i * 0.12, c = v(...el).lerp(v(...wr), t), r = solid(new THREE.CylinderGeometry(0.62 - t * 0.22, 0.65 - t * 0.22, 0.2, 28, 1), iron("#4c4541", 0.42)); r.position.copy(c); r.quaternion.setFromUnitVectors(v(0, 1, 0), v(...wr).sub(v(...el)).normalize()); g.add(r); }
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
  scene.add(place(giant({ axeAt: [-3.0, -0.75, 1.5], axeRot: [0, 0.35, 0.14], grip: -3.2, eye: 1.7, heat: 2.4, dense: 16000 }), at, [0.12, 0.05, 0], S));
  canopy(scene, [[-7.5, -15, 6.2], [-4.6, -17, 5.6], [-1.9, -19, 5.0], [1.2, -18, 4.6], [3.8, -17, 5.4], [6.6, -15, 6.4], [8.8, -18, 7], [-9.8, -19, 7.2], [-5.9, -21, 6.4], [0, -22, 5.8], [5.2, -21.5, 6.6], [-3.2, -13.4, 3.9], [2.9, -13.6, 3.8], [-6.0, -12, 4.2], [5.6, -11.5, 4.4]]);
  scene.add(place(longship(), v(1.95, 0.25, -5.2), [0.2, 0.62, 0.1], 0.92));
  scene.add(place(markStone(1, 2.4), v(-1.85, 0.15, -1.6), [0, 0.35, 0.09], 0.95), place(markStone(5, 2.4), v(-1.3, 0.1, -5.0), [0.05, 0.2, -0.12], 1.1));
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
  scene.add(place(giant({ axeAt: [-2.35, -2.45, 1.9], axeRot: [-0.05, -0.35, 0.16], grip: -3.4, eye: 1.7, heat: 2.4, dense: 26000 }), v(0.45, 4.35, -4.2), [0.3, -0.1, -0.05], 1.42));
  scene.add(place(markStone(2, 2.4), v(2.05, 0.2, -0.4), [0, -0.45, -0.1], 0.9));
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
