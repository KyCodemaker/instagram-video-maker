import * as THREE from "three";
import { cloth, concrete, glow, leather, lacquer, metal, paper, seeded, wood, matte } from "./materials";
import { candle, clerk, contract, hand, lathe, mask, pen, solid, suit } from "./models";

export type LookId = "lamplight" | "institution" | "candlelit" | "inkblot" | "pawtaker" | "pawtaker-close" | "bench";
/** A light whose position is jittered per sample, which is what gives real soft-edged shadows. */
export type AreaLight = { light: THREE.SpotLight; at: THREE.Vector3; size: number };
export type Look = {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; focus: THREE.Vector3; target: THREE.Vector3; aperture: number;
  areas: AreaLight[]; dome: THREE.DirectionalLight; domeUp: number;
  exposure: number; bloom: number; saturation: number; tint: [number, number, number]; shadowTint: [number, number, number]; keepRed: number; grain: number; vignette: number;
};
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const spot = (scene: THREE.Scene, color: string, power: number, at: THREE.Vector3, to: THREE.Vector3, angle: number, size: number, pen = 0.6, map = 2048): AreaLight => {
  const light = new THREE.SpotLight(color, power, 0, angle, pen, 2);
  light.position.copy(at); light.target.position.copy(to);
  light.castShadow = true; light.shadow.mapSize.set(map, map); light.shadow.bias = -0.00004; light.shadow.normalBias = 0.012;
  light.shadow.camera.near = Math.max(0.3, at.distanceTo(to) * 0.25); light.shadow.camera.far = 60;
  scene.add(light, light.target);
  return { light, at, size };
};
export const base = (bg: string, fog: number, fov: number, pos: THREE.Vector3, target: THREE.Vector3, dome: string, domeK: number) => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg); scene.fog = new THREE.FogExp2(bg, fog);
  const camera = new THREE.PerspectiveCamera(fov, 1080 / 1920, 0.05, 200);
  camera.position.copy(pos); camera.lookAt(target);
  const d = new THREE.DirectionalLight(dome, domeK);
  d.castShadow = true; d.shadow.mapSize.set(1024, 1024); d.shadow.bias = -0.0002; d.shadow.normalBias = 0.03;
  Object.assign(d.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
  scene.add(d, d.target);
  return { scene, camera, target, dome: d };
};
export const place = <T extends THREE.Object3D>(o: T, p: THREE.Vector3, r: [number, number, number] = [0, 0, 0], s = 1) => {
  o.position.copy(p); o.rotation.set(...r); o.scale.multiplyScalar(s); return o;
};
/** Light you can see in the air: a soft cone that fades with distance and toward its edges. */
export const beam = (from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, color: string, k: number) => {
  const len = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(r0, r1, len, 64, 1, true);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: k } },
    vertexShader: "varying vec3 n;varying vec3 e;varying float h;void main(){h=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-p.xyz);gl_Position=projectionMatrix*p;}",
    fragmentShader: "uniform vec3 c;uniform float k;varying vec3 n;varying vec3 e;varying float h;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),2.2);gl_FragColor=vec4(c*k*f*pow(h,1.6),1.);}",
  });
  const o = new THREE.Mesh(g, m);
  o.position.copy(from).lerp(to, 0.5);
  o.quaternion.setFromUnitVectors(v(0, 1, 0), from.clone().sub(to).normalize());
  return o;
};
export const dust = (n: number, c: THREE.Vector3, s: THREE.Vector3, color: string, size: number) => {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }), n);
  const t = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const r = size * (0.4 + seeded(i, 4, 1) * 1.2);
    t.makeScale(r, r, r).setPosition(c.x + (seeded(i, 1, 1) - 0.5) * s.x, c.y + (seeded(i, 2, 1) - 0.5) * s.y, c.z + (seeded(i, 3, 1) - 0.5) * s.z);
    m.setMatrixAt(i, t);
  }
  return m;
};

/** 1. LAMPLIGHT: 1940s-thriller realism. One hot lamp, walnut, brass, everything else falls to black. */
const lamplight = (): Look => {
  const b = base("#050403", 0.028, 47, v(-0.35, 1.25, 7.2), v(0, 3.55, -3), "#5f7fae", 0.16);
  const { scene } = b;
  const desk = solid(new THREE.BoxGeometry(22, 0.6, 13), wood("#6b3a1c", [2.2, 1.6]));
  scene.add(place(desk, v(0, -0.3, 1.4)));
  const finch = new THREE.Group();
  finch.add(place(mask(), v(0, -0.25, 0), [0.2, 0.06, -0.05]));
  finch.add(suit("#191a20", "#5a1015", [[-3.0, -4.7, 0.5], [3.0, -4.7, 0.5]], [[-1.95, -5.6, 2.75], [1.95, -5.6, 2.75]]));
  const glove = leather("#120e0d", 0.36);
  finch.add(place(hand([0.32, 0.28, 0.3, 0.36], glove), v(-1.72, -5.62, 3.25), [0.04, 0.36, 0], 1));
  const right = place(hand([0.5, 0.42, 0.4, 0.45], glove), v(1.72, -5.62, 3.25), [0.04, -0.36, 0]); right.scale.x = -1;
  finch.add(right);
  scene.add(place(finch, v(0, 6.42, -5), [0, 0, 0], 1.1));
  scene.add(place(contract(3.1), v(0.1, 0.01, 1.3), [-Math.PI / 2, 0, 0.05]));
  scene.add(place(clerk("#3c4a55", "#b5482a"), v(0.2, 0.05, 2.7), [0, 0.12, 0], 1.12));
  scene.add(place(pen(), v(1.55, 0.2, 0.1), [Math.PI / 2 - 0.03, 0, 0.35], 0.62));
  const brass = metal("#c2924a", 0.3);
  const stamp = new THREE.Group();
  stamp.add(lathe([[0, 0], [0.5, 0], [0.52, 0.06], [0.5, 0.2], [0.4, 0.26], [0.16, 0.36]], brass));
  stamp.add(lathe([[0.15, 0.34], [0.12, 0.6], [0.14, 0.9], [0.27, 1.12], [0.31, 1.36], [0.23, 1.58], [0, 1.66]], lacquer("#2a0d08")));
  scene.add(place(stamp, v(-2.0, 0, 1.0), [0, 0, 0], 0.95));
  // a wall of wish drawers
  const dw = new THREE.BoxGeometry(1.42, 0.92, 0.2), pull = new THREE.SphereGeometry(0.075, 16, 12), plate = new THREE.BoxGeometry(0.5, 0.22, 0.03);
  const n = 18 * 18, mw = wood("#5a321b", [1, 1], 0.5);
  const A = new THREE.InstancedMesh(dw, mw, n), B = new THREE.InstancedMesh(pull, brass, n), C = new THREE.InstancedMesh(plate, matte("#b9a985"), n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const x = ((i % 18) - 8.5) * 1.55, y = Math.floor(i / 18) * 1.05 - 0.5, open = seeded(i, 2, 5) > 0.93 ? 0.65 : 0;
    A.setMatrixAt(i, m.makeTranslation(x, y, open)); B.setMatrixAt(i, m.makeTranslation(x, y - 0.2, 0.16 + open)); C.setMatrixAt(i, m.makeTranslation(x, y + 0.12, 0.11 + open));
  }
  const wall = new THREE.Group(); wall.add(A, B, C); [A, B, C].forEach((o) => { o.castShadow = o.receiveShadow = true; });
  wall.add(place(solid(new THREE.BoxGeometry(30, 22, 0.2), matte("#0c0705")), v(0, 9, -0.2)));
  scene.add(place(wall, v(0, 0, -10.5)));
  scene.add(beam(v(1.2, 11.4, 0.2), v(0.2, 0, 0.6), 0.5, 5.2, "#ffb765", 0.05), dust(110, v(0, 4, -1.5), v(7, 8, 5), "#ffcf96", 0.006));
  return {
    ...b, focus: v(0.2, 2.6, -0.5), aperture: 0.045, domeUp: 0.2,
    areas: [
      spot(scene, "#ffae5e", 1150, v(1.2, 11.6, 0.4), v(0, 0, 0.2), 0.6, 0.45, 0.7),
      spot(scene, "#ffb066", 230, v(3.6, 7.6, 3.2), v(0, 6.2, -4.4), 0.32, 1.1, 0.9, 1024),
      spot(scene, "#7fa3d8", 420, v(-7, 9.5, -8.5), v(0, 5.4, -5), 0.6, 0.5, 0.9, 1024),
      spot(scene, "#ffa04d", 260, v(0, 10, -7.6), v(0, 5.5, -10.5), 0.95, 0.4, 1, 1024),
    ],
    exposure: 1.0, bloom: 0.22, saturation: 0.96, tint: [1.03, 1, 0.95], shadowTint: [0.004, 0.006, 0.012], keepRed: 0, grain: 0.045, vignette: 0.42,
  };
};

/** 2. INSTITUTION: cold dystopian realism. Raw concrete, tube light, one contract running down to the floor. */
const institution = (): Look => {
  const b = base("#0c1614", 0.03, 50, v(-0.9, 1.0, 8.2), v(0.1, 5.1, -10), "#9fd0c4", 0.24);
  const { scene } = b;
  const conc = concrete("#7f8a86", [1, 1]);
  const floorMat = concrete("#565f5c", [9, 14]); floorMat.roughness = 0.42; floorMat.bumpScale = 0.8;
  const floor = solid(new THREE.PlaneGeometry(40, 70), floorMat);
  scene.add(place(floor, v(0, 0, -14), [-Math.PI / 2, 0, 0]));
  const tube = glow("#d8fff0", 2.4);
  for (let i = 0; i < 7; i++) {
    const z = 1 - i * 5;
    for (const s of [-1, 1]) {
      const c = solid(new THREE.BoxGeometry(2, 30, 2.2), conc);
      scene.add(place(c, v(s * 5.6, 15, z)));
      if (i > 0) scene.add(place(new THREE.Mesh(new THREE.BoxGeometry(0.07, 9, 0.07), tube), v(s * 4.5, 8.5, z + 1.12)));
    }
    scene.add(place(solid(new THREE.BoxGeometry(14, 1.4, 1.2), conc), v(0, 19, z)));
  }
  scene.add(place(solid(new THREE.BoxGeometry(24, 30, 1), concrete("#66706c", [3, 4])), v(0, 15, -24)));
  scene.add(place(solid(new THREE.BoxGeometry(7.6, 5, 3), concrete("#59625f", [2, 1.4])), v(0, 2.5, -11.4)));
  scene.add(place(solid(new THREE.BoxGeometry(8, 0.24, 3.5), lacquer("#0b0d0d")), v(0, 5.1, -11.4)));
  const finch = new THREE.Group();
  finch.add(place(mask("#8f9792"), v(0, -0.25, 0), [0.26, 0, 0.03]));
  finch.add(suit("#20262a", "#0d3a34", [[-3.0, -4.0, 0.5], [3.0, -4.0, 0.5]], [[-1.5, -4.5, 2.1], [1.5, -4.5, 2.1]]));
  const glove = leather("#0f1212", 0.4);
  finch.add(place(hand([0.5, 0.45, 0.45, 0.5], glove), v(-1.2, -4.5, 2.4), [0.05, 1.0, 0]));
  const r = place(hand([0.4, 0.4, 0.45, 0.5], glove), v(1.2, -4.45, 2.4), [0.05, -1.0, 0]); r.scale.x = -1; finch.add(r);
  scene.add(place(finch, v(0, 11.3, -13.2), [0, 0, 0], 1.32));
  // the contract pours off the desk and along the floor
  const pts = [v(0, 5.26, -11), v(0, 5.28, -9.9), v(0, 5.1, -9.45), v(0, 3, -9.35), v(0, 0.7, -9.2), v(0.02, 0.22, -8.9), v(0.05, 0.09, -8.2), v(0.1, 0.06, -5), v(-0.05, 0.06, -2), v(0.05, 0.06, 1.4), v(0.1, 0.06, 4), v(0.1, 0.06, 8)];
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const N = 260, geo = new THREE.PlaneGeometry(1, 1, 8, N), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const c = curve.getPointAt(1 - (p.getY(i) + 0.5)), x = p.getX(i);
    p.setXYZ(i, c.x + x * 2.3, c.y + 0.012 * Math.sin(c.z * 3 + x * 6), c.z);
    uv.setXY(i, x + 0.5, 1 - (1 - (p.getY(i) + 0)) * 0);
    uv.setXY(i, x + 0.5, (Math.round(i / 9 - 0.5) / N) * -7.4);
  }
  geo.computeVertexNormals();
  const pm = paper("#dfe3d8"); pm.map!.wrapT = THREE.RepeatWrapping; pm.map!.needsUpdate = true;
  scene.add(solid(geo, pm));
  scene.add(place(clerk("#8b2f22", "#d8b14a", 0.1), v(0.02, 0.015, 2.6), [0, 0.06, 0], 1.2));
  scene.add(beam(v(0, 21, -9), v(0, 0, -7), 0.7, 5, "#c6fff0", 0.006), dust(90, v(0, 5, -5), v(9, 10, 10), "#d5fff2", 0.009));
  return {
    ...b, focus: v(0.1, 1, 1.5), aperture: 0.02, domeUp: 0.35,
    areas: [
      spot(scene, "#d3fff0", 900, v(0, 21, -8), v(0, 5, -11.5), 0.42, 0.9, 0.8),
      spot(scene, "#cffcf0", 520, v(1.5, 12, -3), v(0.1, 0, 1.6), 0.42, 0.7, 0.9, 1024),
      spot(scene, "#b9fbe6", 330, v(-4.2, 9, -5), v(5, 7, -14), 1.0, 1.2, 1, 1024),
      spot(scene, "#b9fbe6", 330, v(4.2, 9, -5), v(-5, 7, -14), 1.0, 1.2, 1, 1024),
    ],
    exposure: 0.95, bloom: 0.14, saturation: 0.82, tint: [0.95, 1.02, 0.99], shadowTint: [0.0, 0.009, 0.01], keepRed: 0, grain: 0.04, vignette: 0.34,
  };
};

/** 3. CANDLELIT: gothic romance. Oxblood velvet, wax, porcelain; the clerk stands in his palm. */
const candlelit = (): Look => {
  const b = base("#090203", 0.045, 42, v(0.15, 2.5, 7.6), v(0.05, 2.35, 0), "#7a4a58", 0.2);
  const { scene } = b;
  const velvet = cloth("#3d070d", 14, 1); velvet.sheenRoughness = 0.35; velvet.sheenColor = new THREE.Color("#c2303a"); velvet.side = THREE.DoubleSide;
  const cg = new THREE.PlaneGeometry(16, 13, 420, 40), cp = cg.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), y = cp.getY(i);
    cp.setZ(i, 0.38 * Math.sin(x * 5.2 + 0.5 * Math.sin(x * 1.7) + 0.07 * y) + 0.13 * Math.sin(x * 11.3 + y * 0.12) + 0.05 * Math.sin(x * 23));
  }
  cg.computeVertexNormals();
  scene.add(place(solid(cg, velvet), v(0, 3, -4.4)));
  const finch = new THREE.Group();
  finch.add(place(mask("#efe4d2"), v(0, 0, 0), [0.32, -0.12, 0.07]));
  finch.add(suit("#160c12", "#8a1420", [[-2.9, -4.7, 0.3], [2.9, -4.5, 1.2]], [[-2.2, -6.2, 1.8], [1.75, -4.2, 3.0]]));
  finch.children[0].position.y = -0.22;
  scene.add(place(finch, v(-0.12, 3.62, -1.9), [0, 0, 0], 0.86));
  const palm = place(hand([-0.1, -0.02, 0.08, 0.2], leather("#1a0e10", 0.34), 1.3, 1.25), v(1.72, 0.5, 1.5), [0, 0, 0], 1.25);
  palm.rotation.order = "YXZ"; palm.rotation.set(-0.02, -Math.PI / 2 - 0.1, Math.PI - 0.12);
  scene.add(palm);
  scene.add(place(clerk("#c9b79a", "#7f1220"), v(0.86, 0.7, 1.52), [0, 0.35, 0], 0.98));
  const table = solid(new THREE.BoxGeometry(14, 0.4, 7), wood("#2a100b", [2, 1], 0.3)); scene.add(place(table, v(0, -0.75, 1.5)));
  ([[-1.0, 2.3, 1.5, 0.15], [-0.66, 1.62, 2.1, 0.13], [-0.98, 1.4, 2.6, 0.15], [-1.42, 2.75, 0.4, 0.15], [1.5, 2.2, -0.6, 0.13]] as const).forEach(([x, h, z, r]) => scene.add(place(candle(h, r), v(x, -0.55, z))));
  scene.add(dust(60, v(0, 2.5, 0.6), v(5, 5, 3), "#ffb070", 0.005));
  return {
    ...b, focus: v(0.6, 1.1, 1.5), aperture: 0.05, domeUp: 0.1,
    areas: [
      spot(scene, "#ff9a48", 95, v(-0.85, 2.3, 2.9), v(0.4, 2.6, -1.2), 1.0, 0.22, 0.8),
      spot(scene, "#ff8f40", 32, v(2.1, 1.0, 3.3), v(0.5, 1.4, 0.8), 1.0, 0.2, 0.8, 1024),
      spot(scene, "#ff7a3a", 105, v(0, 8.6, -2.2), v(0, 2.5, -4.6), 0.9, 0.5, 1, 1024),
      spot(scene, "#ff6a50", 130, v(4.0, 6.0, -3.2), v(0, 3.2, -1.7), 0.6, 0.4, 0.9, 1024),
    ],
    exposure: 1.0, bloom: 0.09, saturation: 1.05, tint: [1.02, 0.98, 0.97], shadowTint: [0.01, 0.002, 0.005], keepRed: 0, grain: 0.04, vignette: 0.45,
  };
};

/** 4. INKBLOT: black-and-white crime photography where the only colour is the ink. */
const inkblot = (): Look => {
  const b = base("#050505", 0.012, 40, v(1.5, 5.6, 7.0), v(-0.05, 0.75, -0.55), "#ffffff", 0.2);
  const { scene } = b;
  scene.add(place(solid(new THREE.BoxGeometry(26, 0.6, 22), wood("#1c1c1c", [2.4, 2.2], 0.3)), v(0, -0.32, -2)));
  scene.add(place(contract(4.5, "#f1efe9"), v(0, 0, 0.1), [-Math.PI / 2, 0, -0.07]));
  const ink = new THREE.MeshPhysicalMaterial({ color: "#a30009", roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 });
  // ink pool: a heightfield blob with runs that reach for the clerk
  const blobs: [number, number, number][] = [[-0.75, -0.3, 0.62], [-0.35, 0.1, 0.42], [-1.15, 0.15, 0.36], [-0.1, 0.55, 0.24], [0.12, 0.92, 0.17], [0.3, 1.25, 0.13], [-1.25, 0.75, 0.15], [-1.3, 1.15, 0.12], [-0.6, 0.65, 0.2], [-0.55, 1.1, 0.12]];
  const ig = new THREE.PlaneGeometry(3.4, 3.4, 340, 340), ip = ig.attributes.position;
  for (let i = 0; i < ip.count; i++) {
    const x = ip.getX(i) - 0.5, z = -ip.getY(i) + 0.45;
    let f = 0; blobs.forEach(([a, c, r]) => { f += Math.exp(-(((x - a) ** 2 + (z - c) ** 2) / (r * r)) * 1.5); });
    f += 0.05 * Math.sin(x * 14 + z * 5) * Math.sin(z * 11);
    ip.setXYZ(i, x, Math.max(-0.06, Math.min(1, (f - 0.42) * 3.2)) * (f < 0.42 ? 2.4 : 0.05) + 0.062, z);
  }
  ig.computeVertexNormals(); scene.add(solid(ig, ink));
  for (let i = 0; i < 26; i++) {
    const a = seeded(i, 1, 9) * 6.28, d = 0.7 + seeded(i, 2, 9) * 1.3, r = 0.018 + 0.05 * seeded(i, 3, 9) ** 2;
    const o = solid(new THREE.SphereGeometry(r, 18, 12), ink); o.scale.y = 0.3;
    scene.add(place(o, v(-0.6 + Math.cos(a) * d, 0.05, 0.1 + Math.sin(a) * d)));
  }
  scene.add(place(pen("#0a0a0a", "#bdbdbd"), v(-0.72, 0.12, -0.2), [-0.35, 0, 1.02], 0.95));
  scene.add(place(clerk("#2b2b2b", "#a30009", 0.07), v(0.95, 0.045, 1.35), [0, 0.85, 0], 1.15));
  // Mr. Finch leans in above the frame: all we get is his shadow and his hands
  const finch = new THREE.Group();
  const glove = leather("#0d0d0d", 0.34);
  const L = place(hand([0.4, 0.35, 0.35, 0.42], glove), v(-1.75, 0.3, -4.5), [0.05, 0.3, 0], 1.3), R = place(hand([0.3, 0.3, 0.36, 0.42], glove), v(2.15, 0.3, -4.3), [0.05, -0.3, 0], 1.3); R.scale.x *= -1;
  finch.add(L, R);
  scene.add(finch);
  for (let i = 0; i < 16; i++) scene.add(place(solid(new THREE.BoxGeometry(9, 0.02, 0.36), matte("#111")), v(-9.6, 6.0 + i * 0.4, 2.2), [0, Math.PI / 2 + 0.15, 0]));
  return {
    ...b, focus: v(0.6, 0.6, 1.1), aperture: 0.06, domeUp: 0.3,
    areas: [
      spot(scene, "#ffffff", 3900, v(-15, 13.5, 3.6), v(0.2, 0, 0), 0.33, 0.12, 0.5, 4096),
      spot(scene, "#ffffff", 190, v(3.5, 7.5, -8), v(0, 0.4, 0), 0.6, 0.5, 0.9, 1024),
    ],
    exposure: 1.0, bloom: 0.15, saturation: 0, tint: [1, 1, 1], shadowTint: [0.003, 0.003, 0.004], keepRed: 1, grain: 0.075, vignette: 0.45,
  };
};
export const OFFICE_LOOKS = { lamplight, institution, candlelit, inkblot };
