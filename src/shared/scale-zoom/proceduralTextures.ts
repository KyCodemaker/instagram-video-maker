import * as THREE from "three";
import { mulberry32 } from "./scaleMath";

/**
 * Deterministic procedural Canvas textures for 3D planets, skin micro-topography,
 * city park, star airy-discs, realistic spiral/elliptical galaxy sprites, and CMB.
 * Cached lazily once per browser context so frame rendering is blazing fast.
 */

// ---------- Fast deterministic 3D value noise + fBm ----------
function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

export function fbm3(x: number, y: number, z: number, seed: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + o * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  return [c, ctx];
}

/**
 * Convert an offscreen CPU 2D Canvas into a pure CPU-backed THREE.DataTexture.
 * Avoids Chromium/ANGLE-EGL Canvas2D GPU mailbox texture aliasing across concurrent tabs!
 */
function finalizeTex(
  canvas: HTMLCanvasElement,
  opts?: { srgb?: boolean; repeat?: boolean; clamp?: boolean },
): THREE.Texture {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const tex = new THREE.DataTexture(
    new Uint8Array(img.data),
    canvas.width,
    canvas.height,
    THREE.RGBAFormat,
  );
  tex.flipY = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = opts?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts?.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else if (opts?.clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

// ---------- Shared Unified Planet-Earth North-Pole Coastline Biome Function ----------
// Natural organic continent, curving bays, peninsulas, jagged diagonal mountain range, and anti-aliased meandering river!
// Shared identically across Metropolis (10^3.95), Inner Coast Cap (10^4.8), Outer Coast Cap (10^5.6), and 3D Planet Earth (10^7.1)!
function smoothStep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Organic 2D continent elevation field around Earth's +Y pole: > 0 is land, <= 0 is ocean! */
function evalUnifiedLandField(nx: number, nz: number): number {
  // Natural sweeping diagonal coastline with deep bays, headlands & coastal islands (NEVER a straight vertical stripe!)
  const macro = fbm3(nx * 5.2 + 2.1, nz * 5.2 - 1.3, 0.8, 701, 5);
  const medium = fbm3(nx * 16.0 - 0.8, nz * 16.0 + 2.4, 1.9, 709, 4);
  const fine = fbm3(nx * 44.0 + 3.2, nz * 44.0 - 1.7, 2.7, 723, 3);
  // Curving peninsula/bay profile: West/North-West is lush continent, East/South-East opens into broad ocean bay!
  const curveShift = Math.sin(nz * 8.5 + 0.4) * 0.068 + nz * nz * 0.35 + nz * 0.16;
  const coastBias = 0.042 + curveShift - nx;
  return coastBias + (macro - 0.5) * 0.19 + (medium - 0.5) * 0.048 + (fine - 0.5) * 0.012;
}

function evalUnifiedRiverZ(nx: number): number {
  return 0.0032 + Math.sin(nx * 32.0 + 0.3) * 0.011 + Math.sin(nx * 78.0) * 0.0028 - nx * 0.20;
}

function sampleCoastPixelRGB(
  nx: number,
  nz: number,
  detailScale: number,
  pixelWidth: number,
): [number, number, number, number, number] {
  // Returns [r, g, b, bmp, rgh] with crisp smoothstep anti-aliasing (zero blocky stair-stepping!)
  const landVal = evalUnifiedLandField(nx, nz);
  const aa = Math.max(0.0005, pixelWidth * 1.4);
  const landMask = smoothStep01(-aa, aa, landVal);

  const nMacro = fbm3(nx * 12.0 + 1.3, nz * 12.0 - 0.6, 0.9, 715, 5);
  const nDetail = fbm3(nx * 42.0 * detailScale, nz * 42.0 * detailScale, 2.2, 719, 4);

  // Ocean color (deep sapphire -> vibrant turquoise shallow coastal shelf!)
  const seaDepth = Math.max(0, -landVal);
  const shelf = Math.exp(-seaDepth * 34.0);
  const midShelf = Math.exp(-seaDepth * 9.5);
  const seaR = 7 + shelf * 30 + midShelf * 8;
  const seaG = 35 + midShelf * 52 + shelf * 76;
  const seaB = 92 + midShelf * 62 + shelf * 58;

  // Land biomes: sandy beach -> lush emerald forest -> natural curving diagonal mountain range (not a straight stripe!)
  const beach = Math.exp(-Math.max(0, landVal) * 210.0);
  const urbanDist = Math.hypot(nx / 0.011, nz / 0.011);
  const urban = Math.exp(-urbanDist * urbanDist);

  // Organic curving alpine range sweeping diagonally NW -> SW inland (with natural breaks & foothills!)
  const mtnAxis = nx + 0.115 + Math.sin(nz * 10.5 - 0.5) * 0.055 - nz * 0.24;
  const mtnEnvelope =
    Math.exp(-Math.pow(mtnAxis / 0.058, 2)) *
    (0.35 + 0.65 * fbm3(nx * 9.5 + 4.0, nz * 9.5 - 2.1, 1.4, 731, 4));
  const ridgeNoise = 1 - Math.abs(fbm3(nx * 28.0 + 2.1, nz * 24.0 - 1.4, 3.1, 733, 4) * 2 - 1);
  const mtnElev = mtnEnvelope * (0.42 + 0.62 * ridgeNoise) + Math.max(0, nMacro - 0.56) * 0.36;

  let landR: number;
  let landG: number;
  let landB: number;
  let landBmp = 128;
  let landRgh = 212;

  if (mtnElev > 0.68) {
    const snow = Math.min(1, (mtnElev - 0.68) / 0.18);
    landR = 132 + snow * 94;
    landG = 124 + snow * 102;
    landB = 114 + snow * 116;
    landBmp = 238;
    landRgh = 220;
  } else if (mtnElev > 0.42) {
    const k = (mtnElev - 0.42) / 0.26;
    landR = 54 + k * 76 + nDetail * 16;
    landG = 98 + (1 - k) * 22 + k * 14 + nDetail * 14;
    landB = 50 + k * 44 + nDetail * 12;
    landBmp = 165 + k * 65;
    landRgh = 224;
  } else {
    const lush = nMacro * 0.62 + nDetail * 0.38;
    landR = 34 + lush * 46 + beach * 140;
    landG = 96 + lush * 48 + beach * 102;
    landB = 45 + lush * 24 + beach * 68;
    landBmp = 122 + lush * 44;
  }

  // Blend crisp sunlit organic urban satellite texture around (0,0) (authentic mottled blocks, zero graph-paper lines!)
  if (urban > 0.02) {
    const urbMacro = fbm3(nx * 460 + 1.1, nz * 460 - 0.7, 0.5, 409, 4);
    const urbFine = fbm3(nx * 1450 - 2.3, nz * 1450 + 1.7, 1.8, 419, 3);
    const parkPocket = urbMacro < 0.38 ? (0.38 - urbMacro) * 2.2 : 0;
    const uR = 122 + (urbMacro - 0.5) * 54 + (urbFine - 0.5) * 44 - parkPocket * 58;
    const uG = 128 + (urbMacro - 0.5) * 44 + (urbFine - 0.5) * 38 + parkPocket * 12;
    const uB = 126 + (urbMacro - 0.5) * 42 + (urbFine - 0.5) * 36 - parkPocket * 54;
    const uMix = urban * 0.78;
    landR = landR * (1 - uMix) + uR * uMix;
    landG = landG * (1 - uMix) + uG * uMix;
    landB = landB * (1 - uMix) + uB * uMix;
  }

  // Smooth anti-aliased meandering river flowing east into the coastal bay!
  const riverZ = evalUnifiedRiverZ(nx);
  const riverHalfW = 0.0018 + Math.max(0, (nx + 0.015) * 0.036);
  const distRiver = Math.abs(nz - riverZ);
  const riverMask =
    (1 - smoothStep01(riverHalfW - aa, riverHalfW + aa, distRiver)) *
    smoothStep01(-0.002, 0.004, landVal) *
    smoothStep01(-0.18, -0.08, nx);
  if (riverMask > 0.001) {
    landR = landR * (1 - riverMask) + 20 * riverMask;
    landG = landG * (1 - riverMask) + 108 * riverMask;
    landB = landB * (1 - riverMask) + 162 * riverMask;
    landRgh = landRgh * (1 - riverMask) + 60 * riverMask;
  }

  const r = seaR * (1 - landMask) + landR * landMask;
  const g = seaG * (1 - landMask) + landG * landMask;
  const b = seaB * (1 - landMask) + landB * landMask;
  const bmp = 100 * (1 - landMask) + landBmp * landMask;
  const rgh = 56 * (1 - landMask) + landRgh * landMask;
  return [
    Math.min(255, Math.max(0, Math.round(r))),
    Math.min(255, Math.max(0, Math.round(g))),
    Math.min(255, Math.max(0, Math.round(b))),
    Math.round(bmp),
    Math.round(rgh),
  ];
}

// ---------- 1. Seamless Spherical Earth (Albedo + Bump + Roughness + Clouds) ----------
// Matches exact Three.js SphereGeometry coordinates (vx = -cos(theta)*sin(phi), vy = cos(phi), vz = sin(theta)*sin(phi))
// AND seamlessly embeds our unified North-Pole coastline/continent/ocean right at the +Y pole!
export interface EarthTextures {
  albedo: THREE.Texture;
  bump: THREE.Texture;
  roughness: THREE.Texture;
  clouds: THREE.Texture;
}

let earthCache: EarthTextures | null = null;
export function getEarthTextures(): EarthTextures {
  if (earthCache) return earthCache;
  const w = 768;
  const h = 384;
  const [cAlb, ctxAlb] = makeCanvas(w, h);
  const [cBmp, ctxBmp] = makeCanvas(w, h);
  const [cRgh, ctxRgh] = makeCanvas(w, h);
  const [cCld, ctxCld] = makeCanvas(w, h);

  const imgAlb = ctxAlb.createImageData(w, h);
  const imgBmp = ctxBmp.createImageData(w, h);
  const imgRgh = ctxRgh.createImageData(w, h);
  const imgCld = ctxCld.createImageData(w, h);

  for (let py = 0; py < h; py++) {
    const v = py / (h - 1);
    const phi = v * Math.PI; // 0 = +Y north pole (facing camera!), pi = -Y south pole
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const latAbs = Math.abs(cosP);

    for (let px = 0; px < w; px++) {
      const u = px / w;
      const theta = u * Math.PI * 2;
      // EXACT Three.js SphereGeometry vertex direction for (u, v):
      const sx = -Math.cos(theta) * sinP;
      const sy = cosP;
      const sz = Math.sin(theta) * sinP;

      const idx = (py * w + px) * 4;

      // Global planetary continents (with Atlantic-style ocean east of our North-Pole coast!)
      const continentBase = fbm3(sx * 2.15 + 1.3, sy * 2.15 - 0.7, sz * 2.15 + 2.4, 42, 5);
      // Shape global land/ocean near the top hemisphere so it flows naturally out of our unified coastline:
      // West (-sx) favors rich emerald continent, East (+sx) favors deep blue ocean!
      const coastTransitionBias = sy > 0.25 ? (-sx * 0.26 + 0.04) * Math.min(1, (sy - 0.25) / 0.55) : 0;
      const elev = continentBase + coastTransitionBias;
      const moisture = fbm3(sx * 3.8 - 2.1, sy * 3.8 + 1.4, sz * 3.8, 108, 4);
      const mountain = fbm3(sx * 7.5 + 4.1, sy * 7.5, sz * 7.5 - 3.2, 211, 4);

      const seaLevel = 0.502;
      // Keep southern polar ice cap & high-latitude arctic islands clear of our temperate landing zone (+Y)
      const isIce = sy < -0.82 + (moisture - 0.5) * 0.08;

      let r = 0;
      let g = 0;
      let b = 0;
      let bmp = 110;
      let rgh = 70;

      if (isIce) {
        r = 232;
        g = 242;
        b = 250;
        bmp = 148;
        rgh = 190;
      } else if (elev < seaLevel) {
        const depth = Math.min(1, (seaLevel - elev) / 0.24);
        const shelf = Math.pow(1 - depth, 3.2);
        r = Math.round(7 + shelf * 26);
        g = Math.round(35 + (1 - depth) * 64 + shelf * 58);
        b = Math.round(92 + (1 - depth) * 76 + shelf * 46);
        bmp = 100;
        rgh = 58;
      } else {
        const hLand = Math.min(1, (elev - seaLevel) / 0.28);
        const mtn = hLand * 0.65 + mountain * 0.35;
        if (mtn > 0.74) {
          r = 224;
          g = 230;
          b = 236;
          bmp = 245;
          rgh = 215;
        } else if (mtn > 0.56) {
          r = 114;
          g = 98;
          b = 80;
          bmp = Math.round(175 + (mtn - 0.56) * 320);
          rgh = 225;
        } else if (moisture < 0.42 && latAbs < 0.52) {
          r = 196;
          g = 162;
          b = 106;
          bmp = 136;
          rgh = 230;
        } else {
          const lush = Math.min(1, moisture * 1.25);
          r = Math.round(32 + (1 - lush) * 54);
          g = Math.round(94 + lush * 48);
          b = Math.round(44 + (1 - lush) * 24);
          bmp = Math.round(125 + hLand * 95);
          rgh = 210;
        }
      }

      // Seamlessly blend the exact Unified North-Pole Coastline right into the camera-facing cap (phi < 0.52)
      // so the Coastline Cap (10^5.3) melts 100% invisibly into Planet Earth!
      if (phi < 0.52) {
        const capBlend = Math.max(0, Math.min(1, (0.52 - phi) / 0.24));
        const sCap = capBlend * capBlend * (3 - 2 * capBlend);
        const [cr, cg, cb, cbmp, crgh] = sampleCoastPixelRGB(sx, sz, 0.75, 0.004);
        r = Math.round(r * (1 - sCap) + cr * sCap);
        g = Math.round(g * (1 - sCap) + cg * sCap);
        b = Math.round(b * (1 - sCap) + cb * sCap);
        bmp = Math.round(bmp * (1 - sCap) + cbmp * sCap);
        rgh = Math.round(rgh * (1 - sCap) + crgh * sCap);
      }

      imgAlb.data[idx] = r;
      imgAlb.data[idx + 1] = g;
      imgAlb.data[idx + 2] = b;
      imgAlb.data[idx + 3] = 255;

      imgBmp.data[idx] = bmp;
      imgBmp.data[idx + 1] = bmp;
      imgBmp.data[idx + 2] = bmp;
      imgBmp.data[idx + 3] = 255;

      imgRgh.data[idx] = rgh;
      imgRgh.data[idx + 1] = rgh;
      imgRgh.data[idx + 2] = rgh;
      imgRgh.data[idx + 3] = 255;

      // Swirling cyclonic clouds (kept light right over the park/city pole so coastline stays crisp!)
      const swirl = fbm3(sx * 2.4, sy * 2.4, sz * 2.4, 505, 3) * 1.4;
      const cldRaw = fbm3(
        sx * 4.2 + Math.cos(swirl * 3.0) * 0.65,
        sy * 5.2,
        sz * 4.2 + Math.sin(swirl * 3.0) * 0.65,
        777,
        5,
      );
      const poleClear = Math.min(1, Math.max(0.18, (phi - 0.08) / 0.32));
      const cldA = Math.max(0, Math.min(1, (cldRaw - 0.515) / 0.22)) * poleClear;
      imgCld.data[idx] = 248;
      imgCld.data[idx + 1] = 251;
      imgCld.data[idx + 2] = 255;
      imgCld.data[idx + 3] = Math.round(Math.pow(cldA, 1.25) * 220);
    }
  }

  ctxAlb.putImageData(imgAlb, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  ctxRgh.putImageData(imgRgh, 0, 0);
  ctxCld.putImageData(imgCld, 0, 0);

  earthCache = {
    albedo: finalizeTex(cAlb, { srgb: true }),
    bump: finalizeTex(cBmp, { srgb: false }),
    roughness: finalizeTex(cRgh, { srgb: false }),
    clouds: finalizeTex(cCld, { srgb: true }),
  };
  return earthCache;
}

// ---------- 2. Cratered Lunar Surface ----------
let moonCache: THREE.Texture | null = null;
export function getMoonTexture(): THREE.Texture {
  if (moonCache) return moonCache;
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let py = 0; py < h; py++) {
    const phi = (py / (h - 1)) * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let px = 0; px < w; px++) {
      const th = (px / w) * Math.PI * 2;
      const sx = sinP * Math.cos(th);
      const sy = cosP;
      const sz = sinP * Math.sin(th);
      const maria = fbm3(sx * 2.2, sy * 2.2, sz * 2.2, 301, 4);
      const fine = fbm3(sx * 12, sy * 12, sz * 12, 309, 3);
      const v = Math.round(92 + (maria > 0.48 ? 64 : 18) + (fine - 0.5) * 58);
      const idx = (py * w + px) * 4;
      img.data[idx] = Math.min(245, Math.max(45, v));
      img.data[idx + 1] = Math.min(245, Math.max(45, v - 2));
      img.data[idx + 2] = Math.min(245, Math.max(45, v - 6));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Crisp impact craters with bright rims
  const rng = mulberry32(8881);
  for (let i = 0; i < 65; i++) {
    const cx = rng() * w;
    const cy = 24 + rng() * (h - 48);
    const cr = 3 + rng() * 16;
    const grd = ctx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr);
    grd.addColorStop(0, "rgba(62,64,72,0.55)");
    grd.addColorStop(0.76, "rgba(75,78,86,0.38)");
    grd.addColorStop(0.92, "rgba(225,228,235,0.45)");
    grd.addColorStop(1, "rgba(225,228,235,0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  moonCache = finalizeTex(c, { srgb: true });
  return moonCache;
}

// ---------- 3. Jupiter Banded Storm Atmosphere ----------
let jupCache: THREE.Texture | null = null;
export function getJupiterTexture(): THREE.Texture {
  if (jupCache) return jupCache;
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let py = 0; py < h; py++) {
    const v = py / h;
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const th = u * Math.PI * 2;
      const turb = fbm3(Math.cos(th) * 3.5, v * 8.0, Math.sin(th) * 3.5, 911, 4);
      const band = Math.sin((v * 14 + turb * 1.1) * Math.PI) * 0.5 + 0.5;
      const fine = fbm3(Math.cos(th) * 9, v * 22, Math.sin(th) * 9, 919, 3);
      let r = 175 + band * 62 + (fine - 0.5) * 26;
      let g = 122 + band * 80 + (fine - 0.5) * 24;
      let b = 82 + band * 76 + (fine - 0.5) * 22;
      // Great Red Spot
      const dx = (u - 0.38) * 1.0;
      const dy = (v - 0.62) * 2.2;
      const spot = Math.exp(-(dx * dx * 120 + dy * dy * 120));
      r = r * (1 - spot) + 214 * spot;
      g = g * (1 - spot) + 84 * spot;
      b = b * (1 - spot) + 52 * spot;
      const idx = (py * w + px) * 4;
      img.data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      img.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      img.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  jupCache = finalizeTex(c, { srgb: true });
  return jupCache;
}

// ---------- 4. Saturn Multi-Band Translucent Rings ----------
let satRingCache: THREE.Texture | null = null;
export function getSaturnRingTexture(): THREE.Texture {
  if (satRingCache) return satRingCache;
  const w = 512;
  const h = 32;
  const [c, ctx] = makeCanvas(w, h);
  for (let x = 0; x < w; x++) {
    const t = x / (w - 1); // 0 inner -> 1 outer
    let alpha = 0;
    if (t > 0.08 && t < 0.96) {
      const cassini = Math.exp(-Math.pow((t - 0.64) / 0.032, 2));
      const ripples = 0.55 + 0.45 * Math.sin(t * 95) * Math.cos(t * 37);
      alpha = (0.35 + 0.55 * ripples) * (1 - cassini * 0.92);
      if (t < 0.22) alpha *= (t - 0.08) / 0.14;
      if (t > 0.88) alpha *= (0.96 - t) / 0.08;
    }
    const warm = Math.round(218 + 26 * Math.sin(t * 28));
    const gCol = Math.round(196 + 22 * Math.cos(t * 42));
    const bCol = Math.round(154 + 28 * Math.sin(t * 19));
    ctx.fillStyle = `rgba(${warm},${gCol},${bCol},${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, h);
  }
  satRingCache = finalizeTex(c, { srgb: true, clamp: true });
  return satRingCache;
}

// ---------- 5. Dermatoglyphic Skin & Fingerprint Micro-Topography ----------
export interface SkinTextures {
  albedo: THREE.Texture;
  bump: THREE.Texture;
}
let skinCache: SkinTextures | null = null;
export function getSkinTextures(): SkinTextures {
  if (skinCache) return skinCache;
  const s = 512;
  const [cAlb, ctxAlb] = makeCanvas(s, s);
  const [cBmp, ctxBmp] = makeCanvas(s, s);
  const imgAlb = ctxAlb.createImageData(s, s);
  const imgBmp = ctxBmp.createImageData(s, s);

  for (let y = 0; y < s; y++) {
    const ny = (y / s - 0.5) * 2;
    for (let x = 0; x < s; x++) {
      const nx = (x / s - 0.5) * 2;
      const dist = Math.hypot(nx * 1.15, ny * 0.85);
      const warp = fbm3(nx * 2.4, ny * 2.4, 0.5, 444, 4) * 0.24;
      const ridgePhase = (dist + warp) * 44.0 + Math.atan2(ny, nx) * 0.4;
      const ridge = Math.sin(ridgePhase) * 0.5 + 0.5;
      const micro = fbm3(nx * 18, ny * 18, 1.2, 449, 3);
      // Sweat pores tucked along ridge crests
      const poreNoise = noise3(nx * 26, ny * 26, 2.7, 457);
      const pore = poreNoise > 0.87 && ridge > 0.65 ? (poreNoise - 0.87) * 6.5 : 0;

      const hVal = Math.max(0, Math.min(1, ridge * 0.78 + micro * 0.22 - pore * 0.75));
      const r = Math.round(168 + hVal * 62 - pore * 55);
      const g = Math.round(108 + hVal * 52 - pore * 45);
      const b = Math.round(82 + hVal * 44 - pore * 38);

      const idx = (y * s + x) * 4;
      imgAlb.data[idx] = Math.min(255, Math.max(40, r));
      imgAlb.data[idx + 1] = Math.min(255, Math.max(25, g));
      imgAlb.data[idx + 2] = Math.min(255, Math.max(20, b));
      imgAlb.data[idx + 3] = 255;

      const bv = Math.round(hVal * 255);
      imgBmp.data[idx] = bv;
      imgBmp.data[idx + 1] = bv;
      imgBmp.data[idx + 2] = bv;
      imgBmp.data[idx + 3] = 255;
    }
  }
  ctxAlb.putImageData(imgAlb, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  skinCache = {
    albedo: finalizeTex(cAlb, { srgb: true, clamp: true }),
    bump: finalizeTex(cBmp, { srgb: false, clamp: true }),
  };
  return skinCache;
}

// ---------- 6. Sunlit Rectangular Urban Park Ground (Grass + Cobblestone Plaza + Pond + Paths + Sidewalks) ----------
// Shared identically between CityPark3D (10^0) and CityBlocks3D's central park block (10^2.6)
// so zooming out keeps the park unmistakably recognizable as a detailed park (NEVER a flat green circle!).
let parkGroundCache: THREE.Texture | null = null;
export function getParkGroundTexture(): THREE.Texture {
  if (parkGroundCache) return parkGroundCache;
  const s = 1024;
  const [c, ctx] = makeCanvas(s, s);
  const cx = s / 2;
  const cy = s / 2;

  // Perimeter sunlit city sidewalk border around the rectangular urban park
  ctx.fillStyle = "#C9C2B4";
  ctx.fillRect(0, 0, s, s);
  // Subtle sidewalk paving joints around outer edge
  ctx.strokeStyle = "rgba(100, 96, 88, 0.25)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= s; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 42);
    ctx.moveTo(i, s - 42);
    ctx.lineTo(i, s);
    ctx.moveTo(0, i);
    ctx.lineTo(42, i);
    ctx.moveTo(s - 42, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }

  // Rich mottled sunlit emerald park lawn inset neatly inside stone curb
  const pad = 42;
  ctx.fillStyle = "#357D43";
  ctx.fillRect(pad, pad, s - pad * 2, s - pad * 2);
  ctx.strokeStyle = "#A39B8B";
  ctx.lineWidth = 8;
  ctx.strokeRect(pad, pad, s - pad * 2, s - pad * 2);

  const rng = mulberry32(6060);
  for (let i = 0; i < 4200; i++) {
    const x = pad + 6 + rng() * (s - pad * 2 - 12);
    const y = pad + 6 + rng() * (s - pad * 2 - 12);
    const r = 4 + rng() * 18;
    ctx.fillStyle =
      i % 3 === 0
        ? "rgba(74, 152, 78, 0.24)"
        : i % 3 === 1
          ? "rgba(35, 96, 50, 0.22)"
          : "rgba(116, 174, 82, 0.18)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Graceful blue-teal park reflecting pond in the northeast quadrant (super recognizable from aerial altitude!)
  ctx.save();
  ctx.translate(cx + 215, cy - 210);
  ctx.rotate(-0.35);
  const pondGrad = ctx.createRadialGradient(-18, -12, 10, 0, 0, 128);
  pondGrad.addColorStop(0, "#3898B8");
  pondGrad.addColorStop(0.65, "#1E6F92");
  pondGrad.addColorStop(1, "#175372");
  ctx.fillStyle = pondGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 126, 86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#C9BEA6";
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.restore();

  // Outer jogging loop walkway (rounded rectangle echoing Central Park!)
  ctx.strokeStyle = "#DDD1B8";
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.roundRect(128, 128, s - 256, s - 256, 120);
  ctx.stroke();

  // Four warm sandstone cardinal park avenues + subtle diagonal promenades
  ctx.strokeStyle = "#DFD3BC";
  ctx.lineWidth = 46;
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(s, cy);
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, s);
  ctx.stroke();

  // Crisp curb edges along footpaths
  ctx.strokeStyle = "#AFA590";
  ctx.lineWidth = 3;
  for (const off of [-23, 23]) {
    ctx.beginPath();
    ctx.moveTo(0, cy + off);
    ctx.lineTo(s, cy + off);
    ctx.moveTo(cx + off, 0);
    ctx.lineTo(cx + off, s);
    ctx.stroke();
  }

  // Central cobblestone plaza medallion right under the human's feet
  const plazaR = 122;
  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, plazaR);
  grad.addColorStop(0, "#F3ECE0");
  grad.addColorStop(0.72, "#E1D6C0");
  grad.addColorStop(1, "#BEB199");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, plazaR, 0, Math.PI * 2);
  ctx.fill();

  // Concentric cobblestone masonry joints
  ctx.strokeStyle = "rgba(110, 98, 82, 0.30)";
  ctx.lineWidth = 2;
  for (let rr = 22; rr <= plazaR; rr += 18) {
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
    const count = Math.round((2 * Math.PI * rr) / 18);
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (rr - 18), cy + Math.sin(a) * (rr - 18));
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      ctx.stroke();
    }
  }

  // Decorative flowerbeds near the plaza quadrants
  for (const [dx, dy] of [
    [-142, -142],
    [142, -142],
    [-142, 142],
    [142, 142],
  ]) {
    ctx.fillStyle = "#523B2B";
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 30, 0, Math.PI * 2);
    ctx.fill();
    for (let f = 0; f < 16; f++) {
      const a = (f / 16) * Math.PI * 2;
      const fr = 7 + (f % 3) * 7.5;
      ctx.fillStyle = f % 2 === 0 ? "#F59E0B" : "#F472B6";
      ctx.beginPath();
      ctx.arc(cx + dx + Math.cos(a) * fr, cy + dy + Math.sin(a) * fr, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  parkGroundCache = finalizeTex(c, { srgb: true, clamp: true });
  return parkGroundCache;
}

// ---------- 6b. Soft Radial Contact Shadow Texture (No Hard Grey Disc!) ----------
let softShadowCache: THREE.Texture | null = null;
export function getSoftShadowTexture(): THREE.Texture {
  if (softShadowCache) return softShadowCache;
  const s = 128;
  const [c, ctx] = makeCanvas(s, s);
  const mid = s / 2;
  const grd = ctx.createRadialGradient(mid, mid, 4, mid, mid, mid);
  grd.addColorStop(0.0, "rgba(15, 23, 30, 0.52)");
  grd.addColorStop(0.45, "rgba(15, 23, 30, 0.28)");
  grd.addColorStop(0.78, "rgba(15, 23, 30, 0.08)");
  grd.addColorStop(1.0, "rgba(15, 23, 30, 0.0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, s, s);
  softShadowCache = finalizeTex(c, { srgb: true, clamp: true });
  return softShadowCache;
}

// ---------- 6c. Full-Viewport Sunlit Aerial City Ground Texture (10^2.6 m) ----------
// Seamless rectangular city avenues, sunlit sidewalks, green neighborhood pockets, and the winding river!
let cityAerialCache: THREE.Texture | null = null;
export function getCityAerialTexture(): THREE.Texture {
  if (cityAerialCache) return cityAerialCache;
  const s = 1024;
  const [c, ctx] = makeCanvas(s, s);
  const rng = mulberry32(260260);

  // Sunlit warm-concrete urban base (matches daytime aerial photography — never black!)
  ctx.fillStyle = "#5F6B78";
  ctx.fillRect(0, 0, s, s);

  // Crisp rectangular city block grid
  const blockStep = 28;
  for (let gx = 0; gx < s; gx += blockStep) {
    for (let gy = 0; gy < s; gy += blockStep) {
      const dx = (gx + blockStep * 0.5 - s * 0.5) / (s * 0.5);
      const dy = (gy + blockStep * 0.5 - s * 0.5) / (s * 0.5);
      const dist = Math.hypot(dx, dy);
      // Outer neighborhoods blend organically with green tree-lined yards & small parks
      const isPocketPark = dist > 0.28 && rng() < 0.14 + dist * 0.18;
      if (isPocketPark) {
        ctx.fillStyle = rng() > 0.5 ? "#3E7A4B" : "#4A8752";
      } else {
        const shade = Math.round(118 + (rng() - 0.5) * 42 + (dist < 0.35 ? 16 : -6));
        ctx.fillStyle = `rgb(${shade + 4}, ${shade + 7}, ${shade + 12})`;
      }
      ctx.fillRect(gx + 3, gy + 3, blockStep - 6, blockStep - 6);

      // Rooftop mechanical/courtyard variation
      if (!isPocketPark && rng() > 0.35) {
        const rs = Math.round(92 + rng() * 58);
        ctx.fillStyle = `rgb(${rs + 6}, ${rs + 8}, ${rs + 10})`;
        ctx.fillRect(gx + 6, gy + 6, blockStep - 12, blockStep - 12);
      }
    }
  }

  // Main arterial avenues (sunlit asphalt with crisp light crosswalk/lane hints)
  ctx.strokeStyle = "#485461";
  ctx.lineWidth = 6;
  for (let i = 0; i <= s; i += blockStep * 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, s);
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }

  // Winding sunlit blue-teal river flowing west-to-east just south of downtown (z > 0 -> canvas y > s/2)
  // Coordinates aligned with Metropolis (10^3.95) & Coastline (10^5.3)!
  ctx.save();
  ctx.beginPath();
  for (let px = 0; px <= s; px += 8) {
    const u = (px / s - 0.5) * 2; // -1..1 across 14 units
    const ry = s * 0.5 + (0.24 - u * 0.12 + Math.sin(u * 2.8) * 0.045) * (s * 0.5);
    if (px === 0) ctx.moveTo(px, ry);
    else ctx.lineTo(px, ry);
  }
  ctx.lineCap = "round";
  ctx.strokeStyle = "#4A8258"; // lush green riverfront embankment
  ctx.lineWidth = 54;
  ctx.stroke();
  ctx.strokeStyle = "#1876A8"; // sunlit river channel
  ctx.lineWidth = 34;
  ctx.stroke();
  ctx.strokeStyle = "#2A94C4"; // lighter mid-channel sheen
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.restore();

  // Soft radial outer edge feather on CityAerialTexture so its outer rim blends invisibly into Metropolis3D!
  const imgData = ctx.getImageData(0, 0, s, s);
  for (let py = 0; py < s; py++) {
    const vy = (py / (s - 1) - 0.5) * 2;
    for (let px = 0; px < s; px++) {
      const vx = (px / (s - 1) - 0.5) * 2;
      const d = Math.max(Math.abs(vx), Math.abs(vy));
      if (d > 0.78) {
        const a = Math.max(0, Math.min(1, (1.0 - d) / 0.22));
        imgData.data[(py * s + px) * 4 + 3] = Math.round(a * a * (3 - 2 * a) * 255);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  cityAerialCache = finalizeTex(c, { srgb: true, clamp: true });
  return cityAerialCache;
}

// ---------- 6d. High-Res Satellite Metropolis Texture (10^3.95 m) ----------
// Photographic Google-Earth-style aerial metropolis (fine rectangular blocks, sunlit rooftops,
// tree-lined neighborhoods, green pocket parks, organic suburban sprawl, anti-aliased meandering river!)
// ZERO giant blurry tic-tac-toe bars, ZERO oversized green square!
let metroSatCache: THREE.Texture | null = null;
export function getMetropolisSatelliteTexture(): THREE.Texture {
  if (metroSatCache) return metroSatCache;
  const s = 1024;
  const [c, ctx] = makeCanvas(s, s);
  const img = ctx.createImageData(s, s);

  const halfSpan = 0.0115;
  const pxStep = (halfSpan * 2) / s;

  for (let py = 0; py < s; py++) {
    const vNorm = (py / (s - 1) - 0.5) * 2;
    const nz = vNorm * halfSpan;
    for (let px = 0; px < s; px++) {
      const uNorm = (px / (s - 1) - 0.5) * 2;
      const nx = uNorm * halfSpan;

      const [br, bg, bb] = sampleCoastPixelRGB(nx, nz, 3.4, pxStep);
      const landVal = evalUnifiedLandField(nx, nz);
      const riverZ = evalUnifiedRiverZ(nx);
      const riverHalfW = 0.0018 + Math.max(0, (nx + 0.015) * 0.036);
      const riverDist = Math.abs(nz - riverZ);
      const landClear =
        smoothStep01(0.0, 0.0014, landVal) *
        smoothStep01(riverHalfW, riverHalfW + 0.0006, riverDist);

      let r = br;
      let g = bg;
      let b = bb;

      if (landClear > 0.01) {
        const dist = Math.hypot(nx / 0.0044, nz / 0.0044);
        const urbanDensity = Math.exp(-dist * dist * 0.68);
        const suburbDensity = Math.exp(-dist * dist * 0.14);

        // Crisp fine-scale city blocks (~150-250m) + varied sunlit rooftop colors + neighborhood parks!
        const ix = Math.floor(nx * 5200);
        const iz = Math.floor(nz * 5200);
        const cellRand = hash3(ix, iz, 17, 395);
        const cellRand2 = hash3(ix, iz, 53, 401);
        const gx = Math.abs(((nx * 5200) % 1 + 1) % 1 - 0.5);
        const gz = Math.abs(((nz * 5200) % 1 + 1) % 1 - 0.5);
        const avX = Math.abs(((nx * 1300) % 1 + 1) % 1 - 0.5);
        const avZ = Math.abs(((nz * 1300) % 1 + 1) % 1 - 0.5);
        const isAvenue = avX < 0.032 || avZ < 0.032;
        const isStreet = isAvenue || gx < 0.085 || gz < 0.085;
        const isParkBlock = !isStreet && cellRand < 0.16 && dist > 0.12;

        const blockVar = (cellRand - 0.5) * 62 + (cellRand2 - 0.5) * 28;
        let cityR: number;
        let cityG: number;
        let cityB: number;
        if (isAvenue) {
          cityR = 92; cityG = 98; cityB = 106;
        } else if (isStreet) {
          cityR = 76; cityG = 84; cityB = 94;
        } else if (isParkBlock) {
          cityR = 46 + cellRand2 * 22;
          cityG = 104 + cellRand2 * 28;
          cityB = 54 + cellRand2 * 16;
        } else {
          // Realistic sunlit downtown & mid-rise concrete/glass/terracotta roofs
          cityR = 128 + blockVar + (cellRand2 > 0.78 ? 22 : 0);
          cityG = 132 + blockVar * 0.92 + (cellRand2 > 0.78 ? 10 : 4);
          cityB = 136 + blockVar * 0.85 + (cellRand2 < 0.3 ? 16 : 0);
        }

        // Leafy green residential suburbs around the urban core
        const subPatch = fbm3(nx * 1600, nz * 1600, 0.9, 411, 3);
        const subR = isStreet ? 96 : 68 + subPatch * 54;
        const subG = isStreet ? 104 : 108 + subPatch * 38;
        const subB = isStreet ? 102 : 66 + subPatch * 36;

        const subMix = Math.min(0.84, suburbDensity * 0.82) * landClear;
        r = r * (1 - subMix) + subR * subMix;
        g = g * (1 - subMix) + subG * subMix;
        b = b * (1 - subMix) + subB * subMix;

        const urbMix = Math.min(0.94, urbanDensity * 0.96) * landClear;
        r = r * (1 - urbMix) + cityR * urbMix;
        g = g * (1 - urbMix) + cityG * urbMix;
        b = b * (1 - urbMix) + cityB * urbMix;
      }

      const idx = (py * s + px) * 4;
      img.data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      img.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      img.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      const edgeDist = Math.hypot(uNorm, vNorm);
      const alpha = smoothStep01(1.0, 0.72, edgeDist);
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Tiny true-scale rectangular park right at exact downtown center (90m across -> ~5px!)
  const mid = s / 2;
  ctx.fillStyle = "#367E47";
  ctx.fillRect(mid - 3, mid - 3, 6, 6);
  ctx.fillStyle = "#E4D8C0";
  ctx.fillRect(mid - 1, mid - 1, 2, 2);

  metroSatCache = finalizeTex(c, { srgb: true, clamp: true });
  return metroSatCache;
}

// ---------- 7a. Ultra-Crisp Inner Coastline Cap Texture (Mounted on Earth's +Y Pole, phi = 0..0.058 rad!) ----------
// 4.8x sharper ground resolution than the outer coastline cap so 10^4.6..10^5.6 has ZERO blur or stair-stepping!
export const COAST_INNER_MAX_PHI = 0.058;
let innerCoastCache: THREE.Texture | null = null;
export function getInnerCoastlineTexture(): THREE.Texture {
  if (innerCoastCache) return innerCoastCache;
  const s = 768;
  const [c, ctx] = makeCanvas(s, s);
  const img = ctx.createImageData(s, s);
  const maxSin = Math.sin(COAST_INNER_MAX_PHI);
  const pxStep = (maxSin * 2) / s;

  for (let py = 0; py < s; py++) {
    const vNorm = (py / (s - 1) - 0.5) * 2;
    const nz = vNorm * maxSin;
    for (let px = 0; px < s; px++) {
      const uNorm = (px / (s - 1) - 0.5) * 2;
      const nx = uNorm * maxSin;

      const distNorm = Math.hypot(uNorm, vNorm);
      const edgeAlpha = smoothStep01(0.98, 0.70, distNorm);
      const [r, g, b] = sampleCoastPixelRGB(nx, nz, 2.1, pxStep);

      const idx = (py * s + px) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(edgeAlpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  innerCoastCache = finalizeTex(c, { srgb: true, clamp: true });
  return innerCoastCache;
}

// ---------- 7b. Outer Curved Coastline Cap Texture (Mounted Directly on Planet Earth's +Y Pole!) ----------
export const COAST_CAP_MAX_PHI = 0.28; // radians (~1,784 km ground radius on Earth!)
let coastCache: THREE.Texture | null = null;
export function getCoastlineTexture(): THREE.Texture {
  if (coastCache) return coastCache;
  const s = 1024;
  const [c, ctx] = makeCanvas(s, s);
  const img = ctx.createImageData(s, s);
  const maxSin = Math.sin(COAST_CAP_MAX_PHI);
  const pxStep = (maxSin * 2) / s;

  for (let py = 0; py < s; py++) {
    const vNorm = (py / (s - 1) - 0.5) * 2; // -1 (North/-Z) .. +1 (South/+Z)
    const nz = vNorm * maxSin;
    for (let px = 0; px < s; px++) {
      const uNorm = (px / (s - 1) - 0.5) * 2; // -1 (West/-X) .. +1 (East/+X)
      const nx = uNorm * maxSin;

      const distNorm = Math.hypot(uNorm, vNorm);
      const edgeAlpha = smoothStep01(0.98, 0.72, distNorm);
      const [r, g, b] = sampleCoastPixelRGB(nx, nz, 1.35, pxStep);

      const idx = (py * s + px) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(edgeAlpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  coastCache = finalizeTex(c, { srgb: true, clamp: true });
  return coastCache;
}

// ---------- 8. Crisp Gaussian Airy-Disc Star Sprite ----------
let starSpriteCache: THREE.Texture | null = null;
export function getStarSpriteTexture(): THREE.Texture {
  if (starSpriteCache) return starSpriteCache;
  const s = 64;
  const [c, ctx] = makeCanvas(s, s);
  const mid = s / 2;
  const grd = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.16, "rgba(255,255,255,0.92)");
  grd.addColorStop(0.42, "rgba(220,235,255,0.34)");
  grd.addColorStop(0.75, "rgba(180,210,255,0.06)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, s, s);
  starSpriteCache = finalizeTex(c, { srgb: true, clamp: true });
  return starSpriteCache;
}

// ---------- 9. Realistic Spiral & Elliptical Galaxy Sprites (for Virgo/Laniakea/Cosmic Web!) ----------
const galaxySpriteCache: Record<number, THREE.Texture> = {};
export function getGalaxySpriteTexture(variant: 0 | 1 | 2): THREE.Texture {
  if (galaxySpriteCache[variant]) return galaxySpriteCache[variant];
  const s = 128;
  const [c, ctx] = makeCanvas(s, s);
  const mid = s / 2;

  ctx.save();
  ctx.translate(mid, mid);
  if (variant === 0) {
    // Tilted blue-gold grand-design spiral galaxy
    ctx.rotate(-0.42);
    ctx.scale(1.0, 0.56);
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 56);
    halo.addColorStop(0, "rgba(255, 248, 220, 0.98)");
    halo.addColorStop(0.24, "rgba(255, 224, 156, 0.65)");
    halo.addColorStop(0.55, "rgba(116, 175, 255, 0.30)");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();

    // Two luminous spiral arms studded with knots
    for (let arm = 0; arm < 2; arm++) {
      const a0 = arm * Math.PI;
      for (let i = 0; i < 42; i++) {
        const u = i / 42;
        const r = 6 + u * 48;
        const th = a0 + u * 3.1;
        const x = Math.cos(th) * r;
        const y = Math.sin(th) * r;
        ctx.fillStyle =
          i % 7 === 0
            ? `rgba(244, 144, 210, ${(0.55 * (1 - u * 0.6)).toFixed(2)})`
            : `rgba(175, 215, 255, ${(0.62 * (1 - u * 0.65)).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, 2.2 + (1 - u) * 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (variant === 1) {
    // Edge-on barred golden-white lenticular/spiral galaxy
    ctx.rotate(0.28);
    ctx.scale(1.0, 0.28);
    const grd = ctx.createRadialGradient(0, 0, 1, 0, 0, 58);
    grd.addColorStop(0, "rgba(255, 255, 240, 1)");
    grd.addColorStop(0.22, "rgba(255, 220, 140, 0.8)");
    grd.addColorStop(0.55, "rgba(192, 160, 255, 0.34)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Giant golden elliptical galaxy (M87 / cluster core)
    ctx.scale(1.0, 0.78);
    const grd = ctx.createRadialGradient(0, 0, 1, 0, 0, 54);
    grd.addColorStop(0, "rgba(255, 252, 232, 1)");
    grd.addColorStop(0.26, "rgba(255, 214, 130, 0.72)");
    grd.addColorStop(0.58, "rgba(210, 145, 92, 0.24)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  galaxySpriteCache[variant] = finalizeTex(c, { srgb: true, clamp: true });
  return galaxySpriteCache[variant];
}

// ---------- 10. Soft Interstellar Nebula / Dust Cloud Puff ----------
let dustCache: THREE.Texture | null = null;
export function getDustCloudTexture(): THREE.Texture {
  if (dustCache) return dustCache;
  const s = 128;
  const [c, ctx] = makeCanvas(s, s);
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    const ny = (y / s - 0.5) * 2;
    for (let x = 0; x < s; x++) {
      const nx = (x / s - 0.5) * 2;
      const d = Math.hypot(nx, ny);
      const env = Math.max(0, 1 - d);
      const wisp = fbm3(nx * 3.1 + 1.2, ny * 3.1 - 0.8, 0.4, 839, 4);
      const a = Math.pow(env, 1.85) * (0.45 + 0.55 * wisp);
      const idx = (y * s + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = Math.round(Math.min(1, a) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  dustCache = finalizeTex(c, { srgb: true, clamp: true });
  return dustCache;
}

// ---------- 12. Architectural Glass Skyscraper Window-Grid Facade (Daytime Sunlit Glass!) ----------
let buildingTexCache: THREE.Texture | null = null;
export function getBuildingFacadeTexture(): THREE.Texture {
  if (buildingTexCache) return buildingTexCache;
  const w = 128;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  ctx.fillStyle = "#B8CCE0";
  ctx.fillRect(0, 0, w, h);
  const rng = mulberry32(8088);
  for (let row = 4; row < h - 4; row += 12) {
    for (let col = 4; col < w - 4; col += 10) {
      const lit = rng();
      ctx.fillStyle =
        lit > 0.68
          ? "rgba(235, 246, 255, 0.92)"
          : lit > 0.3
            ? "rgba(154, 196, 232, 0.85)"
            : "rgba(96, 132, 168, 0.82)";
      ctx.fillRect(col, row, 7, 8);
    }
  }
  buildingTexCache = finalizeTex(c, { srgb: true, repeat: true });
  return buildingTexCache;
}

// ---------- 13. Crisp Seamless Planar Fingerprint Micro-Ridges (Zero Equator Seam) ----------
let fpTexCache: { albedo: THREE.Texture; bump: THREE.Texture } | null = null;
export function getFingerprintTextures(): { albedo: THREE.Texture; bump: THREE.Texture } {
  if (fpTexCache) return fpTexCache;
  const s = 512;
  const [cAlb, ctxAlb] = makeCanvas(s, s);
  const [cBmp, ctxBmp] = makeCanvas(s, s);
  const imgAlb = ctxAlb.createImageData(s, s);
  const imgBmp = ctxBmp.createImageData(s, s);

  for (let y = 0; y < s; y++) {
    const ny = (y / s - 0.5) * 2;
    for (let x = 0; x < s; x++) {
      const nx = (x / s - 0.5) * 2;
      const dist = Math.hypot(nx * 1.15, ny * 0.88);
      const warp = fbm3(nx * 2.2, ny * 2.2, 0.5, 444, 4) * 0.2;
      const ridge = Math.sin((dist + warp) * 58.0) * 0.5 + 0.5;
      const micro = fbm3(nx * 16, ny * 16, 1.2, 449, 3);
      const poreNoise = noise3(nx * 24, ny * 24, 2.7, 457);
      const pore = poreNoise > 0.88 && ridge > 0.62 ? (poreNoise - 0.88) * 6.0 : 0;
      const hVal = Math.max(0, Math.min(1, ridge * 0.72 + micro * 0.28 - pore * 0.72));
      // Soft radial alpha edge so planar ridge disc blends smoothly with zero sharp border
      const edgeA = Math.max(0, Math.min(1, (0.98 - Math.hypot(nx, ny)) / 0.24));

      const idx = (y * s + x) * 4;
      imgAlb.data[idx] = Math.min(255, Math.max(40, Math.round(184 + hVal * 52 - pore * 48)));
      imgAlb.data[idx + 1] = Math.min(255, Math.max(25, Math.round(126 + hVal * 44 - pore * 40)));
      imgAlb.data[idx + 2] = Math.min(255, Math.max(20, Math.round(98 + hVal * 38 - pore * 34)));
      imgAlb.data[idx + 3] = Math.round(edgeA * 255);

      const bv = Math.round(hVal * 255);
      imgBmp.data[idx] = bv;
      imgBmp.data[idx + 1] = bv;
      imgBmp.data[idx + 2] = bv;
      imgBmp.data[idx + 3] = 255;
    }
  }
  ctxAlb.putImageData(imgAlb, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  fpTexCache = {
    albedo: finalizeTex(cAlb, { srgb: true, clamp: true }),
    bump: finalizeTex(cBmp, { srgb: false, clamp: true }),
  };
  return fpTexCache;
}

// ---------- 11. Planck-Satellite Cosmic Microwave Background Anisotropy Map ----------
let cmbCache: THREE.Texture | null = null;
export function getCmbTexture(): THREE.Texture {
  if (cmbCache) return cmbCache;
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  for (let py = 0; py < h; py++) {
    const phi = (py / (h - 1)) * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let px = 0; px < w; px++) {
      const th = (px / w) * Math.PI * 2;
      const sx = sinP * Math.cos(th);
      const sy = cosP;
      const sz = sinP * Math.sin(th);
      const v = fbm3(sx * 7.5, sy * 7.5, sz * 7.5, 1965, 5);
      // Authentic Planck color ramp: deep blue -> cyan -> pale cream -> amber -> crimson
      let r = 0;
      let g = 0;
      let b = 0;
      if (v < 0.42) {
        const k = v / 0.42;
        r = Math.round(14 + k * 28);
        g = Math.round(34 + k * 116);
        b = Math.round(128 + k * 96);
      } else if (v < 0.56) {
        const k = (v - 0.42) / 0.14;
        r = Math.round(42 + k * 195);
        g = Math.round(150 + k * 78);
        b = Math.round(224 - k * 54);
      } else {
        const k = Math.min(1, (v - 0.56) / 0.24);
        r = Math.round(237 + k * 16);
        g = Math.round(228 - k * 138);
        b = Math.round(170 - k * 135);
      }
      const idx = (py * w + px) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  cmbCache = finalizeTex(c, { srgb: true });
  return cmbCache;
}

// ---------- 12. High-Craft PBR Human Skin (Warm Subsurface Micro-Pores & Subtle Blush) ----------
let humanSkinCache: { albedo: THREE.Texture; bump: THREE.Texture } | null = null;
export function getHumanSkinTextures(): { albedo: THREE.Texture; bump: THREE.Texture } {
  if (humanSkinCache) return humanSkinCache;
  const s = 256;
  const [cAlb, ctxAlb] = makeCanvas(s, s);
  const [cBmp, ctxBmp] = makeCanvas(s, s);
  const imgAlb = ctxAlb.createImageData(s, s);
  const imgBmp = ctxBmp.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const v = y / s;
      // Seamless tileable 2D-to-torus 3D fBm for organic skin micro-variation
      const ax = Math.cos(u * Math.PI * 2);
      const ay = Math.sin(u * Math.PI * 2);
      const bx = Math.cos(v * Math.PI * 2);
      const by = Math.sin(v * Math.PI * 2);
      const macro = fbm3(ax * 1.8 + bx * 0.6, ay * 1.8 + by * 0.6, bx * 1.4 - by * 1.4, 701, 4);
      const micro = fbm3(ax * 9.5, ay * 9.5, bx * 9.5 + by * 4.2, 709, 3);
      const idx = (y * s + x) * 4;
      // Warm lifelike peach-sienna skin matching our 10^-2 fingerprint skin tone
      const warm = (macro - 0.5) * 14 + (micro - 0.5) * 8;
      imgAlb.data[idx] = Math.min(255, Math.max(0, Math.round(228 + warm)));
      imgAlb.data[idx + 1] = Math.min(255, Math.max(0, Math.round(176 + warm * 0.82)));
      imgAlb.data[idx + 2] = Math.min(255, Math.max(0, Math.round(145 + warm * 0.72)));
      imgAlb.data[idx + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.round(128 + (micro - 0.5) * 140)));
      imgBmp.data[idx] = bv;
      imgBmp.data[idx + 1] = bv;
      imgBmp.data[idx + 2] = bv;
      imgBmp.data[idx + 3] = 255;
    }
  }
  ctxAlb.putImageData(imgAlb, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  humanSkinCache = {
    albedo: finalizeTex(cAlb, { srgb: true, repeat: true }),
    bump: finalizeTex(cBmp, { srgb: false, repeat: true }),
  };
  return humanSkinCache;
}

// ---------- 13. Woven Heathered Knit Sweater Fabric (Albedo + Weave Bump) ----------
let knitCache: { albedo: THREE.Texture; bump: THREE.Texture } | null = null;
export function getKnitFabricTextures(): { albedo: THREE.Texture; bump: THREE.Texture } {
  if (knitCache) return knitCache;
  const s = 256;
  const [cAlb, ctxAlb] = makeCanvas(s, s);
  const [cBmp, ctxBmp] = makeCanvas(s, s);
  const imgAlb = ctxAlb.createImageData(s, s);
  const imgBmp = ctxBmp.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      // Realistic V-stitch knit wool/cotton grain
      const col = Math.sin((x / s) * Math.PI * 64);
      const row = Math.sin(((y + (x % 4) * 0.6) / s) * Math.PI * 48);
      const weave = 0.5 + 0.28 * col + 0.22 * row;
      const heather = fbm3((x / s) * 14, (y / s) * 14, 2.3, 811, 3);
      const idx = (y * s + x) * 4;
      // Rich heathered deep slate-navy sweater
      const h = (heather - 0.5) * 28 + (weave - 0.5) * 16;
      imgAlb.data[idx] = Math.min(255, Math.max(0, Math.round(46 + h)));
      imgAlb.data[idx + 1] = Math.min(255, Math.max(0, Math.round(72 + h * 1.05)));
      imgAlb.data[idx + 2] = Math.min(255, Math.max(0, Math.round(108 + h * 1.15)));
      imgAlb.data[idx + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.round(weave * 220 + heather * 35)));
      imgBmp.data[idx] = bv;
      imgBmp.data[idx + 1] = bv;
      imgBmp.data[idx + 2] = bv;
      imgBmp.data[idx + 3] = 255;
    }
  }
  ctxAlb.putImageData(imgAlb, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  const albedo = finalizeTex(cAlb, { srgb: true, repeat: true });
  const bump = finalizeTex(cBmp, { srgb: false, repeat: true });
  albedo.repeat.set(3, 3);
  bump.repeat.set(3, 3);
  knitCache = { albedo, bump };
  return knitCache;
}

// ---------- 14. Tailored Indigo Denim Twill Fabric (Albedo + Diagonal Twill Bump) ----------
let denimCache: { albedo: THREE.Texture; bump: THREE.Texture } | null = null;
export function getDenimTextures(): { albedo: THREE.Texture; bump: THREE.Texture } {
  if (denimCache) return denimCache;
  const s = 256;
  const [cAlb, ctxAlb] = makeCanvas(s, s);
  const [cBmp, ctxBmp] = makeCanvas(s, s);
  const imgAlb = ctxAlb.createImageData(s, s);
  const imgBmp = ctxBmp.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const twill = 0.5 + 0.5 * Math.sin(((x + y * 1.4) / s) * Math.PI * 84);
      const slub = fbm3((x / s) * 10, (y / s) * 24, 1.1, 823, 3);
      const idx = (y * s + x) * 4;
      const d = (slub - 0.5) * 22 + (twill - 0.5) * 14;
      imgAlb.data[idx] = Math.min(255, Math.max(0, Math.round(38 + d)));
      imgAlb.data[idx + 1] = Math.min(255, Math.max(0, Math.round(50 + d)));
      imgAlb.data[idx + 2] = Math.min(255, Math.max(0, Math.round(74 + d * 1.15)));
      imgAlb.data[idx + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.round(twill * 190 + slub * 60)));
      imgBmp.data[idx] = bv;
      imgBmp.data[idx + 1] = bv;
      imgBmp.data[idx + 2] = bv;
      imgBmp.data[idx + 3] = 255;
    }
  }
  ctxAlb.putImageData(imgAlb, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  const albedo = finalizeTex(cAlb, { srgb: true, repeat: true });
  const bump = finalizeTex(cBmp, { srgb: false, repeat: true });
  albedo.repeat.set(2, 4);
  bump.repeat.set(2, 4);
  denimCache = { albedo, bump };
  return denimCache;
}

// ---------- 15. Realistic Radial Human Eye Iris Texture ----------
let irisCache: THREE.Texture | null = null;
export function getIrisTexture(): THREE.Texture {
  if (irisCache) return irisCache;
  const s = 128;
  const [c, ctx] = makeCanvas(s, s);
  const cx = s / 2;
  const cy = s / 2;
  const R = s * 0.48;
  ctx.fillStyle = "#111A24";
  ctx.fillRect(0, 0, s, s);

  const grad = ctx.createRadialGradient(cx, cy, R * 0.25, cx, cy, R);
  grad.addColorStop(0.0, "#0A0D12");
  grad.addColorStop(0.32, "#0A0D12");
  grad.addColorStop(0.38, "#946A34"); // warm hazel inner ring
  grad.addColorStop(0.66, "#396985"); // rich steel-blue iris body
  grad.addColorStop(0.88, "#1F3E54");
  grad.addColorStop(1.0, "#0E1D2B"); // dark limbal ring
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris crypt fibers
  const rng = mulberry32(9091);
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 + (rng() - 0.5) * 0.04;
    const r0 = R * (0.36 + rng() * 0.12);
    const r1 = R * (0.78 + rng() * 0.14);
    ctx.strokeStyle = i % 3 === 0 ? "rgba(186, 224, 245, 0.32)" : "rgba(218, 178, 118, 0.24)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Crisp deep black pupil
  ctx.fillStyle = "#06080C";
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.34, 0, Math.PI * 2);
  ctx.fill();

  // Lifelike bright sunlit corneal catchlight dot (upper-left)
  ctx.fillStyle = "rgba(255, 252, 245, 0.94)";
  ctx.beginPath();
  ctx.arc(cx - R * 0.24, cy - R * 0.24, R * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.beginPath();
  ctx.arc(cx + R * 0.22, cy + R * 0.2, R * 0.055, 0, Math.PI * 2);
  ctx.fill();

  irisCache = finalizeTex(c, { srgb: true, clamp: true });
  return irisCache;
}
