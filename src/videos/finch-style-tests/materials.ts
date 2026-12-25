import * as THREE from "three";

/** Procedural surface textures. Everything is seeded, so every render is identical. */
const hash = (x: number, y: number, s: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
/** Tileable value noise with period p. */
const vnoise = (x: number, y: number, p: number, py: number, s: number) => {
  const xi = Math.floor(x), yi = Math.floor(y);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi);
  const h = (a: number, b: number) => hash(((a % p) + p) % p, ((b % py) + py) % py, s);
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (u: number, v: number, px: number, py: number, oct: number, s: number) => {
  let a = 0.5, r = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    r += a * vnoise(u * px, v * py, px, py, s + i);
    n += a; a *= 0.5; px *= 2; py *= 2;
  }
  return r / n;
};

const bake = (size: number, fn: (u: number, v: number) => number, repeat: [number, number]) => {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const g = Math.max(0, Math.min(255, fn(x / size, y / size) * 255));
      data.set([g, g, g, 255], (y * size + x) * 4);
    }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

const std = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o);

export const wood = (color: string, repeat: [number, number], rough = 0.42) => {
  const grain = (u: number, v: number) => {
    const w = fbm(u, v, 3, 2, 3, 1);
    const ring = 0.5 + 0.5 * Math.sin((v * 16 + w * 5) * Math.PI * 2);
    const fibre = fbm(u, v, 6, 180, 3, 9);
    return 0.42 + ring * 0.22 + fibre * 0.36;
  };
  return std({
    color, roughness: rough,
    map: bake(1024, grain, repeat),
    bumpMap: bake(512, (u, v) => fbm(u, v, 6, 180, 3, 9), repeat), bumpScale: 1.1,
    roughnessMap: bake(512, (u, v) => 0.6 + 0.4 * fbm(u, v, 5, 5, 5, 4), repeat),
    clearcoat: 0.25, clearcoatRoughness: 0.35,
  });
};
export const concrete = (color: string, repeat: [number, number]) =>
  std({
    color, roughness: 0.92,
    map: bake(1024, (u, v) => {
      const streak = fbm(u, v, 40, 3, 4, 7);
      const seam = Math.min(Math.abs(u - 0.5), u, 1 - u) < 0.004 || Math.min(v, 1 - v) < 0.004 ? 0.45 : 1;
      return (0.5 + 0.3 * fbm(u, v, 5, 5, 6, 2) + 0.22 * streak) * seam;
    }, repeat),
    bumpMap: bake(1024, (u, v) => {
      const pit = fbm(u, v, 60, 60, 2, 11) > 0.76 ? 0 : 0.5;
      const seam = Math.min(Math.abs(u - 0.5), u, 1 - u) < 0.005 || Math.min(v, 1 - v) < 0.005 ? 0 : 0.35;
      return pit + seam + 0.15 * fbm(u, v, 30, 30, 4, 3);
    }, repeat), bumpScale: 3,
  });
export const cloth = (color: string, r = 7, sheen = 0.35) =>
  std({
    color, roughness: 0.88, sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#fff"), 0.25),
    bumpMap: bake(512, (u, v) => {
      const a = Math.sin((u + v) * Math.PI * 2 * 64) * 0.5 + 0.5;
      return 0.4 * a + 0.6 * fbm(u, v, 48, 48, 3, 5);
    }, [r, r]), bumpScale: 0.7,
  });
export const leather = (color: string, rough = 0.4) =>
  std({
    color, roughness: rough, clearcoat: 0.2, clearcoatRoughness: 0.45,
    bumpMap: bake(512, (u, v) => {
      const n = fbm(u, v, 36, 36, 3, 21);
      return 1 - Math.pow(Math.abs(n - 0.5) * 2, 0.5) * 0.9;
    }, [2, 2]), bumpScale: 1.3,
  });
export const porcelain = (color: string) => {
  const c = document.createElement("canvas");
  c.width = c.height = 2048;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, 2048, 2048);
  // grime gathers in soft clouds, then one long branching crack over the left eye
  for (let i = 0; i < 1400; i++) {
    const x = hash(i, 1, 3) * 2048, y = hash(i, 2, 3) * 2048, r = 10 + hash(i, 3, 3) * 90;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(96,72,48,0.045)"); gr.addColorStop(1, "rgba(96,72,48,0)");
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const crack = (x: number, y: number, a: number, len: number, w: number, seed: number) => {
    for (let i = 0; i < len; i++) {
      const nx = x + Math.cos(a) * 15, ny = y + Math.sin(a) * 15;
      g.strokeStyle = "rgba(28,16,10,0.9)"; g.lineWidth = Math.max(0.8, w * (1 - i / len));
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      a += (hash(i, seed, 8) - 0.5) * 0.95; x = nx; y = ny;
      if (w > 2 && hash(i, seed, 5) > 0.8) crack(x, y, a + (hash(i, seed, 6) > 0.5 ? 0.9 : -0.9), len * 0.35, w * 0.5, seed + i + 1);
    }
  };
  crack(1420, 1830, -1.75, 46, 6, 4);
  crack(620, 420, 0.7, 20, 3.4, 13);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return std({ color, map, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.16 });
};
export const paper = (color: string) => {
  const c = document.createElement("canvas");
  c.width = 1448; c.height = 2048;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 700; i++) {
    const x = hash(i, 1, 2) * c.width, y = hash(i, 2, 2) * c.height, r = 20 + hash(i, 3, 2) * 200;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(120,84,40,0.05)"); gr.addColorStop(1, "rgba(120,84,40,0)");
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = "#17120e"; g.textAlign = "center";
  g.font = "700 104px Georgia, 'Liberation Serif', serif"; g.fillText("CONTRACT OF WISH", 724, 230);
  g.fillRect(180, 270, 1088, 4); g.fillRect(180, 282, 1088, 1.5);
  g.textAlign = "left"; g.font = "31px Georgia, 'Liberation Serif', serif";
  const words = "the Wisher hereby surrenders any claim to the outcome as granted whether foreseen or otherwise and accepts that the Office may interpret each word in its narrowest or its cruellest sense without notice nor appeal until the wish be spent".split(" ");
  let k = 0;
  for (let l = 0; l < 29; l++) {
    if (l % 8 === 7) continue;
    let x = l % 8 === 0 ? 230 : 180;
    while (x < 1200) {
      const w = words[k++ % words.length] + " ";
      const m = g.measureText(w).width;
      if (x + m > 1280) break;
      g.fillText(w, x, 360 + l * 47); x += m;
    }
  }
  g.fillRect(180, 1850, 620, 3); g.font = "italic 34px Georgia, 'Liberation Serif', serif"; g.fillText("Signed", 180, 1900);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  return std({ color, map, roughness: 0.95, side: THREE.DoubleSide, bumpMap: bake(512, (u, v) => fbm(u, v, 14, 14, 6, 31), [2, 2]), bumpScale: 1.2 });
};
export const metal = (color: string, rough = 0.28) =>
  std({ color, metalness: 1, roughness: rough, roughnessMap: bake(256, (u, v) => 0.55 + 0.45 * fbm(u, v, 8, 8, 5, 41), [1, 1]) });
export const lacquer = (color: string) => std({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
export const matte = (color: string, rough = 0.8) => std({ color, roughness: rough });
export const glow = (color: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
export const seeded = hash;
