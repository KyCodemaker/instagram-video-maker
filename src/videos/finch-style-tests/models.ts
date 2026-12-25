import * as THREE from "three";
import * as SDF from "../../shared/scale-zoom/sdfMesh";
import { cloth, leather, metal, lacquer, porcelain, matte, paper, glow } from "./materials";

const { smin, smax } = SDF;
type V3 = [number, number, number];
const cap = (x: number, y: number, z: number, a: V3, b: V3, r1: number, r2: number) =>
  SDF.sdTaperedCapsule(x, y, z, ...a, ...b, r1, r2);
const ell = (x: number, y: number, z: number, c: V3, r: V3) => SDF.sdEllipsoid(x, y, z, ...c, ...r);

const sculpt = (min: V3, max: V3, cell: number, sdf: SDF.SdfFn, mat: THREE.Material, uvFn?: SDF.SurfaceNetsOptions["uvFn"]) => {
  const dims = max.map((m, i) => Math.ceil((m - min[i]) / cell)) as V3;
  return solid(SDF.buildSurfaceNetsGeometry({ boundsMin: min, boundsMax: max, dims, sdf, uvFn, smoothPasses: 1 }), mat);
};
export const solid = (g: THREE.BufferGeometry, m: THREE.Material) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = o.receiveShadow = true;
  return o;
};
export const lathe = (pts: [number, number][], m: THREE.Material, seg = 72) =>
  solid(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m);

/** Mr. Finch's face: a cracked porcelain mask with a small beak and no mouth. Head units, centred on 0. */
export const mask = (tint = "#e9e2d4") => {
  const g = new THREE.Group();
  const face: SDF.SdfFn = (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y, z, [0, 0.12, 0], [0.8, 1.02, 0.86]);
    d = smin(d, cap(x, y, z, [0, -0.45, 0.3], [0, -0.98, 0.42], 0.44, 0.2), 0.35);
    d = smin(d, ell(ax, y, z, [0.42, -0.14, 0.58], [0.2, 0.13, 0.17]), 0.25); // cheekbones
    d = smin(d, cap(ax, y, z, [0.12, 0.4, 0.8], [0.52, 0.5, 0.6], 0.075, 0.05), 0.16); // brow
    d = smin(d, cap(x, y, z, [0, 0.3, 0.8], [0, -0.05, 1.1], 0.1, 0.13), 0.16); // beak
    d = smin(d, cap(x, y, z, [0, -0.05, 1.1], [0, -0.38, 1.22], 0.12, 0.022), 0.08);
    d = smax(d, -ell(ax, y, z, [0.33, 0.2, 0.86], [0.2, 0.115 - (ax - 0.33) * 0.12, 0.3]), 0.05); // eyes
    return smax(d, -z - 0.02, 0.03);
  };
  g.add(sculpt([-1, -1.35, -0.15], [1, 1.3, 1.4], 0.018, face, porcelain(tint), (x, y) => [x * 0.45 + 0.5, y * 0.4 + 0.5]));
  const dark = matte("#020202", 0.25);
  for (const s of [-1, 1]) {
    const e = solid(new THREE.SphereGeometry(1, 32, 24), dark);
    e.scale.set(0.22, 0.17, 0.12); e.position.set(s * 0.33, 0.2, 0.55); g.add(e);
  }
  const skull = sculpt([-1.05, -1.7, -1.15], [1.05, 1.35, 0.5], 0.035, (x, y, z) => {
    let d = ell(x, y, z, [0, 0.18, -0.12], [0.86, 1.05, 0.93]);
    d = smin(d, cap(x, y, z, [0, -0.5, -0.15], [0, -1.7, -0.2], 0.46, 0.5), 0.3);
    return smax(d, z - 0.16, 0.05);
  }, leather("#0b0a0b", 0.5));
  g.add(skull);
  return g;
};

/** Shoulders, suit and tie, measured in head units with the head at 0. */
export const suit = (color: string, tieColor: string, elbows: [V3, V3], wrists: [V3, V3]) => {
  const g = new THREE.Group();
  const c01 = (t: number) => Math.max(0, Math.min(1, t));
  const V = (x: number, y: number) => Math.abs(x) - 0.6 * Math.pow(c01((y + 4.25) / 2.5), 1.15); // jacket opening
  const body = (x: number, y: number, z: number) => {
    let d = SDF.sdOvalCapsule(x, y, z, 0, -3.0, -0.2, 0, -7, -0.2, 1.62, 1.45, 0.66);
    for (const s of [-1, 1]) d = smin(d, cap(x, y, z, [s * 0.35, -1.95, -0.28], [s * 1.95, -2.32, -0.28], 0.4, 0.46), 0.5);
    return d;
  };
  const wool = cloth(color, 5);
  const planar: SDF.SurfaceNetsOptions["uvFn"] = (x, y, z) => [x * 0.3 + z * 0.2, y * 0.3 + z * 0.2];
  const jacket: SDF.SdfFn = (x, y, z) => {
    let d = body(x, y, z);
    if (z > 0) d = smax(d, -V(x, y), 0.02);
    [0, 1].forEach((i) => {
      const s = i ? 1 : -1;
      d = smin(d, cap(x, y, z, [s * 2.02, -2.42, -0.28], elbows[i], 0.5, 0.42), 0.16);
      d = smin(d, cap(x, y, z, elbows[i], wrists[i], 0.43, 0.32), 0.1);
    });
    const out = c01((Math.abs(x) - 1.2) * 1.5); // creases gather on the sleeves
    return d + (0.01 + 0.022 * out) * Math.sin(y * 5.5 + x * 3 + Math.sin(z * 4) * 1.4) * Math.sin(x * 2.3 - z * 3 + y);
  };
  const all = [...elbows, ...wrists];
  const lo = [0, 1, 2].map((a) => Math.min(...all.map((p) => p[a] - 0.6), [-2.75, -7, -1.7][a])) as V3;
  const hi = [0, 1, 2].map((a) => Math.max(...all.map((p) => p[a] + 0.6), [2.75, -1.3, 1.2][a])) as V3;
  g.add(sculpt(lo, hi, 0.055, jacket, wool, planar));
  // lapels: a separate folded layer with a notch
  const lapel = cloth(new THREE.Color(color).multiplyScalar(0.62).getStyle(), 5, 0.9);
  g.add(sculpt([-1.4, -4.4, -0.2], [1.4, -1.6, 1.4], 0.026, (x, y, z) => {
    const inner = V(x, y), w = 0.62 * c01((y + 4.3) / 1.7);
    const notch = 0.09 - Math.abs(y + 2.62 + (Math.abs(x) - 0.9) * 0.35) - Math.max(0, 0.86 - Math.abs(x)) * 0.5;
    return smax(Math.abs(body(x, y, z) - 0.045) - 0.04, Math.max(-inner - 0.03, inner - w, y + 1.95, -4.2 - y, notch), 0.03);
  }, lapel, planar));
  const shirt = cloth("#bdb7aa", 9, 0.1);
  g.add(sculpt([-1, -4.6, 0], [1, -1.5, 1.3], 0.04, (x, y, z) => Math.max(body(x, y, z) + 0.06, Math.abs(x) - 0.92, -z + 0.05), shirt));
  // standing collar with two folded points
  const band = lathe([[0.56, -0.2], [0.6, -0.18], [0.55, 0.24], [0.52, 0.25], [0.5, 0.2]], shirt);
  band.position.set(0, -1.68, -0.18); band.rotation.x = 0.16; g.add(band);
  g.add(sculpt([-0.7, -2.4, -0.3], [0.7, -1.3, 0.9], 0.02, (x, y, z) => {
    const ax = Math.abs(x);
    const cone = Math.abs(Math.hypot(x, z + 0.16) - (0.56 - (y + 1.45) * 0.3)) - 0.022;
    return smax(cone, Math.max(y + 1.44 + ax * 0.12, -(y + 1.72 + 0.42 * c01(1 - Math.abs(ax - 0.26) / 0.26)), 0.05 - ax + (y + 1.45) * -0.22, -z - 0.1), 0.012);
  }, shirt));
  const silk = cloth(tieColor, 10, 0.8); silk.roughness = 0.55;
  g.add(sculpt([-0.4, -4.4, 0], [0.4, -1.4, 1.4], 0.022, (x, y, z) => {
    const w = 0.12 + Math.max(0, -y - 1.9) * 0.085;
    const blade = smax(Math.abs(body(x, y, z) - 0.0) - 0.075, Math.max(Math.abs(x) - w, V(x, y) + 0.02, y + 1.85, -y - 4.2), 0.05);
    const knot = SDF.sdRoundBox(x * (1 + (y + 1.8) * -0.55), y, z, 0, -1.8, 0.47, 0.1, 0.1, 0.06, 0.055);
    return smin(blade, knot, 0.05);
  }, silk));
  for (const y of [-4.5, -5.15]) {
    const btn = solid(new THREE.SphereGeometry(1, 24, 16), lacquer("#050505"));
    btn.scale.set(0.085, 0.085, 0.03); btn.position.set(0.12, y, 0.86); g.add(btn);
  }
  return g;
};

/** A gloved hand. Wrist at 0, fingers toward +Z, back of the hand up, thumb on +X. */
export const hand = (curl: number[], mat: THREE.Material, spread = 1, thumbOut = 1) => {
  const g = new THREE.Group();
  const fx = [0.31, 0.1, -0.11, -0.3], len = [0.86, 0.96, 0.9, 0.7];
  const joints = fx.map((x, i) => {
    const pts: V3[] = [[x, 0, 0.86 - Math.abs(x) * 0.2]];
    let a = curl[i] * 0.35;
    const side = (x + 0.0) * 0.32 * spread;
    [0.42, 0.33, 0.25].forEach((f) => {
      const p = pts[pts.length - 1], l = len[i] * f;
      pts.push([p[0] + side * l, p[1] - Math.sin(a) * l, p[2] + Math.cos(a) * l]);
      a += curl[i] * 0.75;
    });
    return pts;
  });
  const t0: V3 = [0.32, -0.08, 0.28], t1: V3 = [0.62 * thumbOut, -0.16, 0.66], t2: V3 = [0.72 * thumbOut, -0.24, 1.04];
  const sdf: SDF.SdfFn = (x, y, z) => {
    let d = SDF.sdRoundBox(x, y, z, 0, 0, 0.5, 0.24, 0.02, 0.27, 0.16);
    d = smin(d, cap(x, y, z, [0, 0, -0.5], [0, 0, 0.2], 0.25, 0.24), 0.2);
    let f = 9;
    joints.forEach((p) => {
      let q = cap(x, y, z, p[0], p[1], 0.13, 0.118);
      q = smin(q, cap(x, y, z, p[1], p[2], 0.12, 0.105), 0.03);
      q = smin(q, cap(x, y, z, p[2], p[3], 0.106, 0.085), 0.03);
      f = Math.min(f, q);
      d = smin(d, ell(x, y, z, [p[0][0], 0.09, p[0][2]], [0.1, 0.07, 0.11]), 0.08);
    });
    d = smin(d, f, 0.09);
    const th = smin(cap(x, y, z, t0, t1, 0.17, 0.13), cap(x, y, z, t1, t2, 0.13, 0.095), 0.04);
    return smin(d, th, 0.12);
  };
  g.add(sculpt([-0.8, -1.2, -0.65], [1.05, 0.45, 2.1], 0.024, sdf, mat, (x, y, z) => [x * 0.8, z * 0.8 + y * 0.5]));
  const cuff = lathe([[0.3, -0.62], [0.37, -0.6], [0.36, -0.28], [0.31, -0.27], [0.29, -0.4]], cloth("#cfc9bd", 6, 0.1));
  cuff.rotation.x = Math.PI / 2; g.add(cuff);
  return g;
};

/** The clerk: one unit tall, feet at 0, facing -Z (away from the camera) by default. */
export const clerk = (coat: string, scarf: string, step = 0.05) => {
  const g = new THREE.Group();
  const c = cloth(coat, 3, 0.5), trouser = cloth("#15151a", 3), hair = leather("#17100c", 0.55), skin = matte("#a9785b", 0.55), shoe = lacquer("#0b0908");
  g.add(sculpt([-0.3, 0.24, -0.25], [0.3, 0.88, 0.25], 0.0085, (x, y, z) => {
    let d = SDF.sdOvalCapsule(x, y, z, 0, 0.74, 0, 0, 0.36, 0.01, 0.092, 0.135, 0.72);
    d = smin(d, cap(x, y, z, [-0.095, 0.765, 0], [0.095, 0.765, 0], 0.045, 0.045), 0.05);
    d = smax(d, 0.3 - y, 0.01);
    d += 0.006 * Math.sin(Math.atan2(x, z) * 7) * Math.max(0, 0.62 - y) * 3;
    for (const s of [-1, 1]) {
      d = smin(d, cap(x, y, z, [s * 0.125, 0.755, 0], [s * 0.168, 0.575, 0.018], 0.044, 0.037), 0.02);
      d = smin(d, cap(x, y, z, [s * 0.168, 0.575, 0.018], [s * 0.162, 0.42, -0.03], 0.037, 0.031), 0.012);
    }
    return Math.max(d, 0.3 - y);
  }, c));
  for (const s of [-1, 1]) {
    const f = s * step;
    g.add(sculpt([-0.14, 0.02, -0.2], [0.14, 0.4, 0.2], 0.009, (x, y, z) => cap(x, y, z, [s * 0.05, 0.38, 0], [s * 0.058, 0.05, f], 0.052, 0.036), trouser));
    const b = solid(new THREE.SphereGeometry(1, 24, 16), shoe);
    b.scale.set(0.036, 0.032, 0.075); b.position.set(s * 0.06, 0.03, f - 0.028); g.add(b);
    const h = solid(new THREE.SphereGeometry(1, 20, 16), skin);
    h.scale.set(0.024, 0.038, 0.028); h.position.set(s * 0.161, 0.39, -0.035); g.add(h);
  }
  const head = solid(new THREE.SphereGeometry(1, 40, 32), skin);
  head.scale.set(0.062, 0.08, 0.072); head.position.set(0, 0.91, -0.006); g.add(head);
  for (const s of [-1, 1]) {
    const e = solid(new THREE.SphereGeometry(1, 16, 12), skin);
    e.scale.set(0.012, 0.02, 0.014); e.position.set(s * 0.064, 0.9, 0); g.add(e);
  }
  g.add(sculpt([-0.12, 0.8, -0.12], [0.12, 1.04, 0.13], 0.006, (x, y, z) => {
    let d = ell(x, y, z, [0, 0.932, 0.012], [0.074, 0.078, 0.08]);
    d = smax(d, -(y - 0.862 + (z - 0.02) * 0.25), 0.01);
    return d + 0.0028 * Math.sin(x * 210 + Math.sin(y * 50) * 2);
  }, hair));
  const sc = solid(new THREE.TorusGeometry(0.062, 0.027, 20, 48), cloth(scarf, 3, 0.8));
  sc.rotation.x = Math.PI / 2 + 0.12; sc.scale.set(1.08, 0.95, 1.1); sc.position.set(0, 0.822, 0.002); g.add(sc);
  g.add(sculpt([-0.02, 0.5, 0.03], [0.12, 0.84, 0.16], 0.006, (x, y, z) => SDF.sdRoundBox(x, y, z, 0.045 + (0.8 - y) * 0.08, 0.67, 0.108 + (0.8 - y) * 0.06, 0.02, 0.13, 0.002, 0.009), sc.material));
  return g;
};

/** Fountain pen, tip at the origin, body up +Y. */
export const pen = (body = "#0a0a0c", trim = "#c79a4b") => {
  const g = new THREE.Group();
  const gold = metal(trim, 0.22);
  const nib = new THREE.Shape();
  nib.moveTo(0, 0); nib.bezierCurveTo(0.05, 0.25, 0.17, 0.42, 0.16, 0.68); nib.lineTo(0.1, 0.95); nib.lineTo(-0.1, 0.95); nib.lineTo(-0.16, 0.68); nib.bezierCurveTo(-0.17, 0.42, -0.05, 0.25, 0, 0);
  const hole = new THREE.Path(); hole.absarc(0, 0.56, 0.032, 0, Math.PI * 2); nib.holes.push(hole);
  const slit = new THREE.Path(); slit.moveTo(-0.004, 0.06); slit.lineTo(0.004, 0.06); slit.lineTo(0.005, 0.52); slit.lineTo(-0.005, 0.52); nib.holes.push(slit);
  const ng = new THREE.ExtrudeGeometry(nib, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 3, curveSegments: 30 });
  const p = ng.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) ** 2 * 3.2);
  ng.computeVertexNormals(); g.add(solid(ng, gold));
  const lac = lacquer(body);
  g.add(lathe([[0, 0.45], [0.05, 0.5], [0.1, 0.82], [0.13, 0.9], [0.16, 1.0], [0.17, 1.5], [0.2, 1.72]], lac));
  g.add(lathe([[0.2, 1.7], [0.228, 1.72], [0.228, 1.8], [0.21, 1.82]], gold));
  g.add(lathe([[0.21, 1.8], [0.235, 1.95], [0.255, 3], [0.25, 4.6], [0.22, 5.4], [0.12, 5.7], [0, 5.74]], lac));
  return g;
};

/** The contract: a sheet with a slight natural curl. */
export const contract = (w: number, tint = "#e8dcc2") => {
  const h = w * 1.414;
  const geo = new THREE.PlaneGeometry(w, h, 60, 80);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / w + 0.5, v = p.getY(i) / h + 0.5;
    p.setZ(i, w * (0.012 + 0.06 * Math.pow(Math.max(0, u - 0.72) / 0.28, 2) * Math.pow(v, 2) + 0.05 * Math.pow(Math.max(0, 0.16 - v) / 0.16, 2) * (1 - u) + 0.004 * Math.sin(u * 7 + v * 4)));
  }
  geo.computeVertexNormals();
  const m = solid(geo, paper(tint)); m.rotation.x = -Math.PI / 2;
  return m;
};

export const candle = (h: number, r: number) => {
  const g = new THREE.Group();
  const wax = new THREE.MeshPhysicalMaterial({ color: "#d9c39a", roughness: 0.5, emissive: "#7a2c08", emissiveIntensity: 0.35, clearcoat: 0.3 });
  g.add(sculpt([-r * 1.6, 0, -r * 1.6], [r * 1.6, h + r, r * 1.6], r / 9, (x, y, z) => {
    let d = SDF.sdRoundBox(Math.hypot(x, z), y, 0, 0, h / 2, 0, r * 0.88, h / 2 - r * 0.1, 1, r * 0.1);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + h, l = h * (0.25 + 0.5 * Math.abs(Math.sin(i * 5.1 + h * 3)));
      d = smin(d, cap(x, y, z, [Math.cos(a) * r, h - r * 0.1, Math.sin(a) * r], [Math.cos(a) * r * 1.02, h - l, Math.sin(a) * r * 1.02], r * 0.1, r * 0.17), r * 0.15);
    }
    return smax(d, -ell(x, y, z, [0, h + r * 0.1, 0], [r * 0.75, r * 0.4, r * 0.75]), r * 0.1);
  }, wax));
  const flame = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.16, 0.1], [0.23, 0.3], [0.18, 0.62], [0.07, 1.0], [0, 1.25]].map(([a, b]) => new THREE.Vector2(a * r * 1.5, b * r * 1.9)), 24), glow("#ffb257", 5));
  flame.position.y = h - r * 0.05; g.add(flame);
  return g;
};
