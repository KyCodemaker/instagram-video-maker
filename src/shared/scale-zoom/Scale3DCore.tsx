import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { layerScale, mulberry32 } from "./scaleMath";
import { getStarSpriteTexture } from "./proceduralTextures";

/**
 * 3D Logarithmic Scale Wrapper:
 * Positions any 3D world centered at origin with scale = 10^(objLog - camLog)
 * and automatically fades every child Mesh/Points/Line/ShaderMaterial smoothly
 * by `opacity` so zero layers ever pop in or out!
 *
 * Strictly unmounts outside safe float32 precision bounds (scale in ~[0.004, 100]).
 */
export const Scale3DGroup: React.FC<{
  objLog: number;
  camLog: number;
  minDelta?: number;
  fadeInEnd?: number;
  fadeOutStart?: number;
  maxDelta?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  children: React.ReactNode;
}> = ({
  objLog,
  camLog,
  minDelta = -2.2,
  fadeInEnd = -1.2,
  fadeOutStart = 0.75,
  maxDelta = 1.65,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  children,
}) => {
  const ls = layerScale(objLog, camLog, {
    minDelta,
    fadeInEnd,
    fadeOutStart,
    maxDelta,
  });
  const groupRef = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    const g = groupRef.current;
    if (!g || !ls.visible) return;
    const op = ls.opacity;
    g.traverse((obj) => {
      const mObj = obj as THREE.Mesh;
      if (!mObj.material) return;
      const mats = Array.isArray(mObj.material) ? mObj.material : [mObj.material];
      for (const mat of mats) {
        if (!mat) continue;
        // Support custom ShaderMaterials with uOpacity uniform
        const sm = mat as THREE.ShaderMaterial;
        if (sm.uniforms && sm.uniforms.uOpacity) {
          if (mat.userData.__baseOp === undefined) {
            mat.userData.__baseOp = sm.uniforms.uOpacity.value;
          }
          sm.uniforms.uOpacity.value = mat.userData.__baseOp * op;
          continue;
        }
        // Standard / Physical / Basic / Points / Line materials
        if (mat.userData.__baseOp === undefined) {
          mat.userData.__baseOp = mat.opacity;
          mat.userData.__baseTrans = mat.transparent;
          mat.userData.__baseDepthWrite = mat.depthWrite;
        }
        const targetOp = mat.userData.__baseOp * op;
        mat.opacity = targetOp;
        const nextTrans = op < 0.995 || Boolean(mat.userData.__baseTrans);
        const nextDepthWrite = op >= 0.995 ? Boolean(mat.userData.__baseDepthWrite) : false;
        if (mat.transparent !== nextTrans || mat.depthWrite !== nextDepthWrite) {
          mat.transparent = nextTrans;
          mat.depthWrite = nextDepthWrite;
          mat.needsUpdate = true;
        }
      }
    });
  }, [ls.visible, ls.opacity]);

  if (!ls.visible) return null;

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={rotation}
      scale={[ls.scale, ls.scale, ls.scale]}
    >
      {children}
    </group>
  );
};

/**
 * 3D Volumetric Deep-Space Starfield Backdrop (1,800 crisp multi-colored airy-disc stars).
 */
export const Starfield3D: React.FC<{ opacity: number; frame: number; radius?: number }> = ({
  opacity,
  frame,
  radius = 85,
}) => {
  const sprite = useMemo(() => getStarSpriteTexture(), []);
  const geom = useMemo(() => {
    const rng = mulberry32(99001);
    const count = 1800;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [
      new THREE.Color("#FFFFFF"),
      new THREE.Color("#CFE8FF"),
      new THREE.Color("#FFF2CC"),
      new THREE.Color("#FFD7A8"),
      new THREE.Color("#B8D4FF"),
    ];
    for (let i = 0; i < count; i++) {
      // Uniform distribution on sphere shell
      const u = rng();
      const v = rng();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = radius * (0.72 + rng() * 0.45);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[Math.floor(rng() * palette.length)];
      const bright = 0.45 + Math.pow(rng(), 2) * 0.55;
      col[i * 3] = c.r * bright;
      col[i * 3 + 1] = c.g * bright;
      col[i * 3 + 2] = c.b * bright;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, [radius]);

  if (opacity <= 0.01) return null;

  return (
    <points geometry={geom} rotation={[0, frame * 0.00025, 0]}>
      <pointsMaterial
        map={sprite}
        size={1.25}
        sizeAttenuation
        vertexColors
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};
