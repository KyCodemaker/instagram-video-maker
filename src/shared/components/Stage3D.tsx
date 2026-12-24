import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";

export interface Stage3DProps {
  background?: string;
  cameraOrbitSpeed?: number;
  cameraDistance?: number;
  cameraHeight?: number;
  fov?: number;
  keyLightColor?: string;
  fillLightColor?: string;
  rimLightColor?: string;
  showParticles?: boolean;
  showFloor?: boolean;
  floorColor?: string;
  children: React.ReactNode;
}

const DeterministicParticles: React.FC<{ count?: number; color?: string }> = ({
  count = 60,
  color = "#fde68a",
}) => {
  const frame = useCurrentFrame();

  const seeds = useMemo(() => {
    return Array.from({ length: count }).map((_, i) => {
      const r1 = Math.sin(i * 12.9898) * 43758.5453;
      const r2 = Math.sin(i * 78.233) * 43758.5453;
      const r3 = Math.sin(i * 39.425) * 43758.5453;
      const f1 = r1 - Math.floor(r1);
      const f2 = r2 - Math.floor(r2);
      const f3 = r3 - Math.floor(r3);
      return {
        x: (f1 - 0.5) * 9,
        y: (f2 - 0.5) * 14,
        z: (f3 - 0.5) * 6 - 1.5,
        speed: 0.008 + f1 * 0.015,
        size: 0.03 + f2 * 0.045,
      };
    });
  }, [count]);

  return (
    <group>
      {seeds.map((p, i) => {
        const y = ((p.y + frame * p.speed + 7) % 14) - 7;
        return (
          <mesh key={i} position={[p.x, y, p.z]}>
            <sphereGeometry args={[p.size, 8, 8]} />
            <meshBasicMaterial color={color} transparent opacity={0.45} />
          </mesh>
        );
      })}
    </group>
  );
};

export const Stage3D: React.FC<Stage3DProps> = ({
  background = "linear-gradient(160deg, #0f172a 0%, #1e1b4b 50%, #311042 100%)",
  cameraOrbitSpeed = 0.004,
  cameraDistance = 6.5,
  cameraHeight = 0.8,
  fov = 36,
  keyLightColor = "#fff7ed",
  fillLightColor = "#38bdf8",
  rimLightColor = "#f43f5e",
  showParticles = true,
  showFloor = true,
  floorColor = "#0f172a",
  children,
}) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();

  const angle = Math.sin(frame * cameraOrbitSpeed) * 0.22;
  const pushIn = interpolate(
    frame,
    [0, durationInFrames],
    [cameraDistance, cameraDistance * 0.88],
    { extrapolateRight: "clamp" }
  );
  const camX = Math.sin(angle) * pushIn;
  const camZ = Math.cos(angle) * pushIn;

  return (
    <AbsoluteFill style={{ background }}>
      <ThreeCanvas
        width={width}
        height={height}
        camera={{
          position: [camX, cameraHeight, camZ],
          fov,
        }}
      >
        <ambientLight intensity={0.45} color={fillLightColor} />
        <directionalLight
          position={[5, 8, 6]}
          intensity={1.8}
          color={keyLightColor}
        />
        <directionalLight
          position={[-5, 3, -4]}
          intensity={0.9}
          color={rimLightColor}
        />
        <pointLight
          position={[0, -2, 3]}
          intensity={0.8}
          color={fillLightColor}
        />

        {showParticles && <DeterministicParticles />}

        {showFloor && (
          <mesh
            position={[0, -2.6, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[30, 30]} />
            <meshStandardMaterial
              color={floorColor}
              roughness={0.4}
              metalness={0.5}
            />
          </mesh>
        )}

        <group rotation={[0, -angle * 0.5, 0]}>{children}</group>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
