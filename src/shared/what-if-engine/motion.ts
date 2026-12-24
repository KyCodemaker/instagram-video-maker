import { clamp, lerp, easeInOut } from './anim';
import { walkPose } from './rig';
import type { Limb, Pose } from './rig';

// Motion continuity helpers: how one movement hands over to the next without a snap, and how a walk keeps its feet
// planted. A single still never shows these bugs; scripts/motion-audit.mjs does.

/** Every numeric part of two poses mixed by k (0 = a, 1 = b); the face and hands swap at the halfway point. */
export const mixPose = (a: Pose, b: Pose, k: number): Pose => {
  const t = clamp(k);
  const L = (p: number, q: number) => lerp(p, q, t);
  const M = (p: Limb, q: Limb): Limb => ({ a: L(p.a, q.a), b: L(p.b, q.b) });
  return {
    ...(t < 0.5 ? a : b),
    x: L(a.x, b.x),
    y: L(a.y, b.y),
    scale: L(a.scale, b.scale),
    tilt: L(a.tilt, b.tilt),
    spin: L(a.spin, b.spin),
    headTilt: L(a.headTilt, b.headTilt),
    armL: M(a.armL, b.armL),
    armR: M(a.armR, b.armR),
    legL: M(a.legL, b.legL),
    legR: M(a.legR, b.legR),
    look: L(a.look, b.look),
    glasses: L(a.glasses, b.glasses),
    yaw: L(a.yaw, b.yaw),
    squash: L(a.squash, b.squash),
    sway: L(a.sway, b.sway),
  };
};

/**
 * Hand one motion over to the next without a snap: before t0 it is `from(t)`, after it the pose eases from `from(t0)`
 * into `to(t)` over `dur` frames. Use it wherever a walk cycle stops, a seated pose stands, a stand starts walking, a
 * forward walk reverses, or a character turns (yaw eases through the front view).
 */
export const handOff = (t: number, t0: number, from: (t: number) => Pose, to: (t: number) => Pose, dur = 8): Pose =>
  t < t0 ? from(t) : mixPose(from(t0), to(t), easeInOut(clamp((t - t0) / dur)));

/**
 * How far the hips travel per radian of the rig's walk cycle at scale 1 (a step is pi radians: the planted foot swings
 * from +28 to -28 degrees under 140 px of leg, about 132 px of travel). Driving the cycle from distance instead of
 * time keeps feet planted at any speed: a time-driven cycle on a slow move pedals in place and the feet skate.
 */
export const STRIDE_PER_RAD = 42;

/** A walk from x0 to x1 at progress u (0..1, ease it if you like): the leg phase follows the distance covered. */
export const walkAlong = (
  x0: number,
  x1: number,
  u: number,
  ground: number,
  scale: number,
  extra: Partial<Pose> = {},
  facing: 1 | -1 = x1 >= x0 ? 1 : -1,
  backwards = false,
): Pose => {
  const x = lerp(x0, x1, clamp(u));
  const phase = (Math.abs(x - x0) / (STRIDE_PER_RAD * scale)) * (backwards ? -1 : 1);
  return walkPose(x, phase, ground, scale, extra, facing);
};
