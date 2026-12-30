import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { TexturePass } from "three/examples/jsm/postprocessing/TexturePass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import type { Look } from "./looks";

const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

/** Reflections come from a dim studio: two softboxes and a strip in an otherwise black room. */
const studio = (r: THREE.WebGLRenderer) => {
  const s = new THREE.Scene(); s.background = new THREE.Color("#030303");
  const box = (x: number, y: number, z: number, w: number, h: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  box(5, 6, 2, 3, 3, 5); box(-7, 2, 1, 0.8, 7, 2.5); box(1, 3, 8, 6, 1, 0.7);
  const p = new THREE.PMREMGenerator(r); const t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
};

/**
 * Film-style accumulation: draw the shot many times, each with the lens, the lights and the sky nudged,
 * and average the results. That gives true soft shadows, ambient occlusion and depth of field.
 * One sample is the same picture a game would draw live, with harder edges.
 */
export const renderLook = async (canvas: HTMLCanvasElement, L: Look, samples: number, w: number, h: number) => { await makeRenderer(canvas, L, samples, w, h)(0); };
/** Set a scene up once, then call the result for every frame after moving things. `t` only reseeds the film grain. */
export const makeRenderer = (canvas: HTMLCanvasElement, L: Look, samples: number, w: number, h: number, quick = false) => {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  r.setPixelRatio(1); r.setSize(w, h, false);
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NoToneMapping;
  L.scene.environment = studio(r); L.scene.environmentIntensity = 0.12;
  const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat };
  const one = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: true }), sum = new THREE.WebGLRenderTarget(w, h, { ...opt, type: THREE.FloatType, depthBuffer: false });
  const add = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { t: { value: one.texture }, k: { value: 1 / samples } }, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
    vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: "uniform sampler2D t;uniform float k;varying vec2 u;void main(){gl_FragColor=vec4(min(texture2D(t,u).rgb,vec3(12.))*k,1.);}",
  }));
  r.getContext().getExtension("EXT_float_blend");
  const comp = new EffectComposer(r, new THREE.WebGLRenderTarget(w, h, opt));
  comp.addPass(new TexturePass(sum.texture));
  comp.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), L.bloom, 0.7, 0.85));
  comp.addPass(new OutputPass());
  const grade = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, sat: { value: L.saturation }, tint: { value: L.tint }, sh: { value: L.shadowTint }, red: { value: L.keepRed }, grain: { value: L.grain }, vig: { value: L.vignette }, t: { value: 0 }, res: { value: [w, h] } },
    vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `uniform sampler2D tDiffuse;uniform float sat,red,grain,vig,t;uniform vec3 tint,sh;uniform vec2 res;varying vec2 u;
      float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){vec3 c=texture2D(tDiffuse,u).rgb;float l=dot(c,vec3(.2126,.7152,.0722));
      float keep=red*smoothstep(.25,.6,(c.r-max(c.g,c.b))/max(c.r,.02))*smoothstep(.02,.08,c.r);
      c=mix(vec3(l),c,mix(sat,1.15,keep));c=c*tint+sh*(1.-l);
      vec2 d=(u-.5)*vec2(.95,1.05);c*=1.-vig*smoothstep(.12,.52,dot(d,d)*1.35);
      vec2 p=floor(u*res*(1080./res.x)/1.6)+t;float n=(h(p)+h(p+17.3)-1.);c+=n*grain*(.35+.9*sqrt(max(l,0.))*(1.-l));
      gl_FragColor=vec4(c,1.);}`,
  }));
  comp.addPass(grade);
  return async (t: number) => {
  r.setRenderTarget(sum); r.setClearColor(0, 0); r.clear();
  const eye = L.camera.position.clone(), fd = eye.distanceTo(L.focus);
  const dir = L.target.clone().sub(eye).normalize(), right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, dir);
  const plane = eye.clone().addScaledVector(dir, fd);
  r.autoClear = false; r.toneMapping = THREE.NoToneMapping;
  for (let i = 0; i < samples; i++) {
    const a = halton(i + 1, 2), b = halton(i + 1, 3), c = halton(i + 1, 5), d = halton(i + 1, 7);
    const rad = Math.sqrt(c) * L.aperture, th = d * Math.PI * 2;
    L.camera.position.copy(eye).addScaledVector(right, Math.cos(th) * rad).addScaledVector(up, Math.sin(th) * rad);
    L.camera.lookAt(plane);
    L.camera.setViewOffset(w, h, a - 0.5, b - 0.5, w, h);
    L.areas.forEach(({ light, at, size }, j) => {
      // quick (video): every shadow is redrawn on the first pass, then the lights take turns
      if (quick) { light.shadow.autoUpdate = false; if (i > 0 && (i + j) % 3) return; light.shadow.needsUpdate = true; }
      const u = halton(i * 3 + j + 1, 11), s = Math.acos(1 - 2 * halton(i * 3 + j + 1, 13)), q = u * Math.PI * 2;
      light.position.set(at.x + size * Math.sin(s) * Math.cos(q), at.y + size * Math.cos(s), at.z + size * Math.sin(s) * Math.sin(q));
    });
    if (quick) { L.dome.shadow.autoUpdate = false; L.dome.shadow.needsUpdate = i % 2 === 0; }
    if (!quick || i % 2 === 0) {
    const y = L.domeUp + (1 - L.domeUp) * a, xz = Math.sqrt(1 - y * y), az = b * Math.PI * 2;
    L.dome.position.set(Math.cos(az) * xz * 32, y * 32, Math.sin(az) * xz * 32);
    }
    r.setRenderTarget(one); r.clear(); r.render(L.scene, L.camera);
    r.setRenderTarget(sum); add.render(r);
    r.getContext().finish();
    if (i % 4 === 3) await new Promise((k) => setTimeout(k, 0));
  }
  L.camera.position.copy(eye);
  r.setRenderTarget(null); r.autoClear = true;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = L.exposure * 1.3;
  grade.uniforms.t.value = t; comp.render();
  r.getContext().finish();
  };
};

