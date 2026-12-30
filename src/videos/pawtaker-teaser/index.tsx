import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/google-fonts/IMFellEnglish";
import { FPS, HEIGHT, SAFE_ZONE_H, SAFE_ZONE_V, WIDTH } from "../../constants";
import { groundY, n3 } from "../finch-style-tests/island";
import { pawtakerClose, WIND } from "../finch-style-tests/pawtaker";
import { makeRenderer } from "../finch-style-tests/render";

/**
 * Eight seconds in four shots: the walk in the dark, the candles, his eyes dropping, and what he is looking at.
 * Then he blows the candles out, asks the viewer, and shuts his eyes, which is where the first frame starts: it loops.
 * Sound: python3 src/videos/pawtaker-teaser/sound.py (its times mirror the ones in here).
 */
export const TEASER_FRAMES = 240;
const CUT = [0, 60, 114, 142, TEASER_FRAMES];
export type TeaserProps = { samples: number; scale: number };
const font = loadFont("normal", { weights: ["400"], subsets: ["latin"] }).fontFamily;

const ease = (f: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (f - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const vec = (a: number[], b: number[], t: number) => new THREE.Vector3(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t));

const build = (canvas: HTMLCanvasElement, samples: number, scale: number) => {
  const L = pawtakerClose(true), { scene, camera } = L;
  const get = <T extends THREE.Object3D>(n: string) => scene.getObjectByName(n) as T;
  const all = (n: string) => { const o: THREE.Mesh[] = []; scene.traverse((x) => { if (x.name === n) o.push(x as THREE.Mesh); }); return o; };
  scene.updateMatrixWorld(true);
  const hero = get("hero"), him = get("giant"), neck = get("neck"), lantern = get("lantern"), torch = get<THREE.SpotLight>("torchlight");
  const back = (get<THREE.Mesh>("fogBack").material as THREE.MeshBasicMaterial), motes = get<THREE.Mesh>("motes"), moteMat = motes.material as THREE.MeshBasicMaterial;
  all("critter").forEach((o) => { o.visible = false; }); get("lurker").visible = false; // his are the only eyes
  const irises = all("iris").map((o) => ({ o, at: o.position.clone() })), iris = irises[0].o.material as THREE.MeshBasicMaterial;
  // candles catch from the hero outward: the near paw first, then up along his shoulders
  const flames = all("flame").map((o) => ({ o, s: o.scale.x, w: o.getWorldPosition(new THREE.Vector3()) }));
  const start = new THREE.Vector3(-1, 1, 1.6);
  flames.sort((a, b) => a.w.distanceTo(start) - b.w.distanceTo(start));
  const power = L.areas.map((a) => a.light.intensity), bg = (scene.background as THREE.Color).clone(), dome = L.dome.intensity, torchK = torch.intensity;
  const home = him.position.clone(), lean = him.rotation.x, lampLocal = (hero.userData.lamp as THREE.Vector3).clone();
  // for speed: drop the hair on his back, which no shot sees, and let a third of the rest cast the shadows
  (all("hair") as unknown as THREE.InstancedMesh[]).forEach((o) => {
    const cut = o.parent === him ? -1.45 : -0.8;
    const m = new THREE.Matrix4(), c = new THREE.Color(), p = new THREE.Vector3(), keep: number[] = [];
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); if (p.setFromMatrixPosition(m).z > cut) keep.push(i); }
    keep.sort((a, b) => ((a * 7919) % 10007) - ((b * 7919) % 10007));
    const M = keep.map((i) => { o.getMatrixAt(i, m); return m.clone(); }), C = keep.map((i) => { o.getColorAt(i, c); return c.clone(); });
    M.forEach((x, i) => { o.setMatrixAt(i, x); o.setColorAt(i, C[i]); }); o.count = M.length;
    const full = M.length, some = Math.round(full / 3); o.onBeforeShadow = () => { o.count = some; }; o.onAfterShadow = () => { o.count = full; };
  });
  // the lantern is a hand's width from his sleeve: roll off the highlights on him so cloth still reads as cloth
  const seen = new Set<THREE.Material>();
  hero.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (!m || seen.has(m) || m instanceof THREE.MeshBasicMaterial) return; seen.add(m);
    m.onBeforeCompile = (p) => { p.fragmentShader = p.fragmentShader.replace("#include <opaque_fragment>", "float hot = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); outgoingLight /= 1.0 + 3.2 * hot;\n#include <opaque_fragment>"); };
    m.customProgramCacheKey = () => "rolloff";
  });
  const marks = all("axemark").map((o) => o.material as THREE.MeshBasicMaterial)[0], markC = marks.color.clone();
  const draw = makeRenderer(canvas, L, samples, Math.round(WIDTH * scale), Math.round(HEIGHT * scale), true);

  return async (f: number) => {
    const s = f / FPS, shot = CUT.findIndex((_, i) => f < CUT[i + 1]);
    WIND.amt.value = 0.1; WIND.t.value = s * 1.4;
    // hero: steps are tied to the distance covered, so his feet never skate
    const u = Math.min(1, f / 50), go = u < 0.75 ? u : 0.75 + 0.25 * (1 - (1 - (u - 0.75) / 0.25) ** 2) * 0.5 + 0.25 * ((u - 0.75) / 0.25) * 0.5;
    const D = 1.9, z = D * (1 - go), x = 0.6 - 0.25 * (1 - go), ph = (D * go / 0.95) * Math.PI * 2, wk = 1 - ease(f, 42, 53);
    for (const [n, k] of [["L", 0], ["R", Math.PI]] as const) {
      const r = n === "L" ? -1 : 1, lift = Math.max(0, Math.cos(ph + k)), swing = 0.5 * Math.sin(ph + k) + 0.3 * lift * lift + r * 0.2;
      get(`hip${n}`).rotation.x = swing * wk; get(`knee${n}`).rotation.x = -(0.08 + 1.15 * lift) * wk;
    }
    // the free arm swings against the leg on its own side; the elbow folds on the way forward
    const sw = Math.sin(ph); get("armR").rotation.set((0.42 * sw + 0.05) * wk, 0, 0.05 * wk); get("foreR").rotation.x = (0.15 + 0.3 * Math.max(0, sw)) * wk;
    // his hips sink as his legs spread, so the planted foot stays on the ground
    const sink = 0.483 * (1 - Math.cos(0.5 * Math.sin(ph))) * wk;
    const breath = Math.sin(s * 3.1);
    hero.position.set(x, groundY(x, z) + 0.01 - sink + 0.003 * breath, z);
    hero.rotation.set(-0.07 * wk + 0.035 * ease(f, 62, 90), mix(-0.13, 0.1, ease(f, 36, 56)) + 0.09 * Math.sin(ph) * wk, 0.03 * Math.cos(ph) * wk);
    lantern.rotation.set(0.16 * Math.sin(ph * 2) * wk + 0.03 * Math.sin(s * 4), 0, 0.14 * Math.sin(ph) * wk + 0.04 * Math.sin(s * 3.3));
    (hero.userData.wave as (w: number) => void)(s * 5.5);
    hero.updateMatrixWorld(true); const lamp = hero.localToWorld(lampLocal.clone());
    // him
    const drop = ease(f, 129, 138) * (1 - ease(f, 164, 169)), bend = ease(f, 60, 116);
    him.position.set(home.x, home.y + mix(0.5, 0, bend) + 0.025 * Math.sin(s * 1.7), home.z - mix(0.5, 0, bend)); him.rotation.x = lean;
    neck.rotation.set(mix(-0.1, 0, bend) + 0.13 * drop - 0.05 * ease(f, 168, 175) * (1 - ease(f, 175, 180)) + 0.07 * ease(f, 175, 180) * (1 - ease(f, 184, 200)) + 0.012 * Math.sin(s * 1.7), 0.03 * Math.sin(s * 0.9) - 0.05 * drop, mix(0.05, -0.02, bend) - 0.1 * ease(f, 128, 144));
    const open = ease(f, 3, 9) * (1 - ease(f, 232, 238)) * (1 - 0.96 * Math.max(0, 1 - Math.abs(f - 125) / 3)) * (1 - 0.35 * drop);
    irises.forEach(({ o, at }) => { o.position.set(at.x - 0.022 * drop, at.y - 0.026 * drop, at.z); o.scale.set(1, Math.max(0.02, open), 1); o.visible = open > 0.03; });
    iris.color.setScalar(2.4 * mix(1.5, 1, ease(f, 60, 100) * (1 - ease(f, 177, 184))));
    // flames
    let lit = 0;
    flames.forEach(({ o, s: k }, i) => {
      const t0 = 63 + 42 * Math.pow(i / flames.length, 0.8), a = (f - t0) / 7, up = a <= 0 ? 0 : a >= 1 ? 1 : 1 + 2.7 * (a - 1) ** 3 + 1.7 * (a - 1) ** 2, fl = 1 + 0.36 * (n3(s * 5.5 + i * 7.3, i * 3.1, 1) - 0.5);
      const t1 = 177 + 5 * n3(i * 4.7, 3, 8), out = 1 - ease(f, t1, t1 + 5), blown = ease(f, 175, 179); // his breath
      o.visible = up * out > 0.01; o.scale.set(k * up * out * (1.06 - 0.06 * fl), k * up * fl * (0.3 + 0.7 * out), k * up * out); o.rotation.set(0.9 * blown, 0, 0.35 * (n3(s * 3.5, i * 5.7, 4) - 0.5)); lit += (Math.min(1, Math.max(0, a)) * out) / flames.length;
    });
    marks.color.copy(markC).multiplyScalar(lit * lit);
    const wob = (1 - 0.55 * ease(f, 177, 180) * (1 - ease(f, 182, 194))) * (1 + 0.16 * (n3(s * 6, 2, 9) - 0.5)), glowUp = lit * (1 + 0.1 * (n3(s * 5, 7, 3) - 0.5));
    const P = [mix(0.035, 1, lit) * wob, wob * mix(1.25, 1, lit), mix(0.03, 1, lit), glowUp, mix(0.1, 1, lit)];
    L.areas.forEach((a, i) => { a.light.intensity = power[i] * P[i]; });
    L.areas[0].at.copy(lamp); L.areas[1].at.copy(lamp).add(new THREE.Vector3(-0.05, 0.4, 0.1)); L.areas[1].light.target.position.set(x - 0.05, 0, z - 0.2);
    L.dome.intensity = dome * mix(0.2, 1, lit); torch.intensity = torchK * ease(f, 63, 72) * (1 - ease(f, 178, 184)) * wob; scene.environmentIntensity = mix(0.03, 0.12, lit);
    back.opacity = 0.7 * mix(0.03, 1, lit); moteMat.opacity = 0.55 * mix(0.12, 1, lit); motes.position.set(0.06 * Math.sin(s * 0.8), s * 0.09, 0);
    const c = bg.clone().multiplyScalar(mix(0.12, 1, lit)); (scene.background as THREE.Color).copy(c); (scene.fog as THREE.FogExp2).color.copy(c);
    // camera: one slow push inside each shot
    const t = (f - CUT[shot]) / (CUT[shot + 1] - CUT[shot]), hand = (k: number) => 0.012 * (n3(s * 0.9 + k, k * 4, 2) - 0.5);
    const cam = [[[-0.45, 1.5, 7.3], [-0.4, 1.55, 6.8], [0.1, 2.35, -1], [0.1, 2.45, -1]], [[-0.7, 1.9, 7.5], [-0.55, 2.05, 6.7], [0.05, 2.95, -1], [0.08, 3.0, -1]], [[0.15, 2.75, 3.1], [0.12, 2.8, 2.6], [0.36, 3.98, -3], [0.36, 3.95, -3]], [[-1.0, 1.95, 6.3], [-0.9, 1.95, 5.8], [0.3, 3.22, -3], [0.3, 3.22, -3]]][shot];
    camera.position.copy(vec(cam[0], cam[1], t)).add(new THREE.Vector3(hand(1), hand(2), 0)); L.target.copy(vec(cam[2], cam[3], t)); camera.lookAt(L.target);
    L.focus.copy(shot === 0 ? new THREE.Vector3(x, 1, z - 0.6) : shot === 1 ? new THREE.Vector3(0.2, 2.8, -1.4) : new THREE.Vector3(0.2, 3.4, -2.3)); L.aperture = shot === 2 ? 0.014 : 0.02;
    await draw(((f * 37) % 101) * 3.7);
  };
};

export const PawtakerTeaser: React.FC<TeaserProps> = ({ samples, scale }) => {
  const f = useCurrentFrame(), canvas = useRef<HTMLCanvasElement>(null), scene = useRef<ReturnType<typeof build>>(undefined), queue = useRef(Promise.resolve());
  React.useLayoutEffect(() => {
    const h = delayRender(`Frame ${f}`, { timeoutInMilliseconds: 600000 });
    queue.current = queue.current.then(async () => { scene.current ??= build(canvas.current!, samples, scale); await scene.current(f); }).then(() => continueRender(h)).catch((e) => cancelRender(e));
  }, [f, samples, scale]);
  useEffect(() => () => { scene.current = undefined; }, []);
  const fade = (a: number, b: number) => interpolate(f, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const row: React.CSSProperties = { position: "absolute", top: SAFE_ZONE_V + 16, left: SAFE_ZONE_H, right: SAFE_ZONE_H, display: "flex", justifyContent: "center", gap: "0.27em", fontFamily: font, lineHeight: 1.15, whiteSpace: "nowrap", color: "rgba(240,228,206,.9)", textShadow: "0 2px 14px rgba(0,0,0,.9)" };
  const hot: React.CSSProperties = { color: "#ffb060", textShadow: "0 0 28px rgba(255,130,50,.7)" };
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <canvas ref={canvas} style={{ width: WIDTH, height: HEIGHT }} />
      {f >= 145 && f < 180 && (
        <div style={{ ...row, fontSize: 84, opacity: 1 - fade(175, 180) }}>
          <span style={{ opacity: fade(145, 151) }}>He</span><span style={{ opacity: fade(149, 155) }}>wants</span><span style={{ ...hot, opacity: fade(157, 163) }}>yours.</span>
        </div>
      )}
      {f >= 184 && (
        <div style={{ ...row, fontSize: 76, opacity: fade(184, 191) }}>
          <span>What</span><span>would</span><span>you</span><span style={hot}>wish</span><span>for?</span>
        </div>
      )}
      <Audio src={staticFile("sfx/pawtaker-teaser.wav")} />
    </AbsoluteFill>
  );
};
