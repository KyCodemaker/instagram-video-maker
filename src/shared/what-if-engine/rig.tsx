import React from 'react';
import { lerp, easeInOut } from './anim';

// The cast, drawn entirely in code: one rig, and a costume (a Look) per character. Every character is built
// once here, so they look identical in every shot: that's the "drawn, not guessed" point. Original
// characters only: never a channel's own hero or anything that resembles a famous cartoon character.

export const C = {
  skin: '#F6EFE3',
  skinShade: '#E2D3BE',
  ink: '#1D2033',
  jacket: '#F2B33D',
  jacketShade: '#D4922A',
  shoe: '#2FB7A6',
  orange: '#FF8A3D',
  limb: '#EFE2CC',
};

/** A costume for the rig: the same body and animation, different colours and one optional extra piece. */
export type Look = {
  skin: string;
  skinShade: string;
  hand: string;
  jacket: string;
  jacketShade: string;
  accent: string;
  limb: string;
  pants?: string;
  line: string;
  shoe: string;
  face: string;
  hair: string;
  extra?: 'hood' | 'curls' | 'bunches' | 'bob' | 'suit' | 'glam' | 'tank';
};
export type CastName = 'pip' | 'pipHood' | 'pipInk' | 'mo' | 'sis' | 'mom' | 'suit';
export const LOOKS: Record<CastName, Look> = {
  // A: Pip as built (mustard jacket sleeves + dark navy trousers)
  pip: { skin: C.skin, skinShade: C.skinShade, hand: C.skin, jacket: C.jacket, jacketShade: C.jacketShade, accent: C.jacketShade, limb: C.jacket, pants: '#2B3044', line: C.ink, shoe: C.shoe, face: C.ink, hair: C.ink },
  // B: Pip in a dark hoodie with mustard drawstrings: the body goes dark and catches the rim light, the head stays the brightest thing
  pipHood: { skin: C.skin, skinShade: C.skinShade, hand: C.skin, jacket: '#2E2B3D', jacketShade: '#24212F', accent: C.jacket, limb: '#2E2B3D', pants: '#232030', line: '#121019', shoe: C.shoe, face: C.ink, hair: C.ink, extra: 'hood' },
  // C: a dark head with light features, the genre's high-contrast convention, in Pip's mustard
  pipInk: { skin: '#26232F', skinShade: '#1C1A24', hand: '#26232F', jacket: C.jacket, jacketShade: C.jacketShade, accent: C.jacketShade, limb: C.jacket, pants: '#26232F', line: '#121019', shoe: C.shoe, face: '#F6EFE3', hair: '#26232F' },
  // Mo, Pip's friend: a second recurring character with his own costume (curly hair, headphones round his neck)
  mo: { skin: '#C98E68', skinShade: '#B07A58', hand: '#C98E68', jacket: '#5E6E46', jacketShade: '#4C5A38', accent: '#E9C46A', limb: '#5E6E46', pants: '#3A3446', line: '#1A1622', shoe: '#D9534F', face: C.ink, hair: '#2A1C18', extra: 'curls' },
  // the formula's recurring cast (beats 5 and 6): Pip's little sister (draw her at about 0.7 of Pip's scale), his mum,
  // and the man in a suit who notices the power. All three are ours: plain shapes, no famous silhouettes.
  sis: { skin: C.skin, skinShade: C.skinShade, hand: C.skin, jacket: '#3E8C86', jacketShade: '#2F6E69', accent: '#F28C6A', limb: '#3E8C86', pants: '#3A3446', line: '#14121C', shoe: '#F28C6A', face: C.ink, hair: '#3A2620', extra: 'bunches' },
  mom: { skin: C.skin, skinShade: C.skinShade, hand: C.skin, jacket: '#8A5A6A', jacketShade: '#704858', accent: '#E9C46A', limb: '#8A5A6A', pants: '#3A3446', line: '#14121C', shoe: '#5A4A6A', face: C.ink, hair: '#5A3226', extra: 'bob' },
  suit: { skin: '#D9C6AE', skinShade: '#C2AE96', hand: '#D9C6AE', jacket: '#2B2F3A', jacketShade: '#20232C', accent: '#A8323E', limb: '#2B2F3A', pants: '#20232C', line: '#0E0F14', shoe: '#14151A', face: C.ink, hair: '#17141A', extra: 'suit' },
};

// ---------- the hero ----------
/** Mitten hands: open (a palm and a thumb) or pointing (a fist with the index finger out). */
export type HandKind = 'open' | 'point';
export type Expr = 'neutral' | 'happy' | 'smug' | 'shock' | 'worried' | 'oops' | 'cool' | 'dizzy' | 'tired' | 'angry';
export type Limb = { a: number; b: number }; // a: upper segment angle, b: bend of the lower segment (degrees)
export type Pose = {
  x: number;
  y: number; // hip point
  scale: number;
  facing: 1 | -1;
  tilt: number; // torso lean around the hips, degrees, + leans screen-right
  spin: number; // whole-body rotation around the chest (tumbles)
  headTilt: number;
  armL: Limb;
  armR: Limb;
  legL: Limb;
  legR: Limb;
  expr: Expr;
  blink: number; // 0 open, 1 shut
  look: number; // -1..1 eye offset
  glasses: number; // 0..1
  yaw: number; // -1 profile facing screen-left, 0 front, 1 profile facing screen-right
  squash: number; // + squashes (landing), - stretches (jump), about the feet
  handL: HandKind;
  handR: HandKind;
  sway: number; // secondary motion: how far loose things (the hood's drawstrings) swing, degrees-ish
  glint?: number; // 0..1 the eyes light up in the power's colour (set it after poseAt: it isn't interpolated)
  glintColor?: string;
};

export const basePose: Pose = {
  x: 960,
  y: 700,
  scale: 1,
  facing: 1,
  tilt: 0,
  spin: 0,
  headTilt: 0,
  armL: { a: 10, b: -8 },
  armR: { a: 10, b: -8 },
  legL: { a: 5, b: 0 },
  legR: { a: -5, b: 0 },
  expr: 'neutral',
  blink: 0,
  look: 0,
  glasses: 0,
  yaw: 0,
  squash: 0,
  handL: 'open',
  handR: 'open',
  sway: 0,
};

type Key = { f: number; p: Partial<Pose>; ease?: (t: number) => number };

const mixLimb = (a: Limb, b: Limb, t: number): Limb => ({ a: lerp(a.a, b.a, t), b: lerp(a.b, b.b, t) });

/** Interpolates every numeric part of a pose between keys; the face swaps (never morphs) at its key. */
export const poseAt = (f: number, keys: Key[], from: Pose = basePose): Pose => {
  // resolve each key into a full pose, carrying values forward
  const full: { f: number; p: Pose; ease?: (t: number) => number }[] = [];
  let cur = from;
  for (const k of keys) {
    cur = { ...cur, ...k.p };
    full.push({ f: k.f, p: cur, ease: k.ease });
  }
  if (f <= full[0].f) return full[0].p;
  for (let i = 0; i < full.length - 1; i++) {
    const A = full[i];
    const B = full[i + 1];
    if (f <= B.f) {
      const t = (B.ease ?? easeInOut)((f - A.f) / Math.max(1e-6, B.f - A.f));
      return {
        x: lerp(A.p.x, B.p.x, t),
        y: lerp(A.p.y, B.p.y, t),
        scale: lerp(A.p.scale, B.p.scale, t),
        facing: t < 0.5 ? A.p.facing : B.p.facing,
        tilt: lerp(A.p.tilt, B.p.tilt, t),
        spin: lerp(A.p.spin, B.p.spin, t),
        headTilt: lerp(A.p.headTilt, B.p.headTilt, t),
        armL: mixLimb(A.p.armL, B.p.armL, t),
        armR: mixLimb(A.p.armR, B.p.armR, t),
        legL: mixLimb(A.p.legL, B.p.legL, t),
        legR: mixLimb(A.p.legR, B.p.legR, t),
        expr: A.p.expr, // a face swaps when its own key lands, so hold the earlier one
        handL: A.p.handL,
        handR: A.p.handR,
        blink: lerp(A.p.blink, B.p.blink, t),
        look: lerp(A.p.look, B.p.look, t),
        glasses: lerp(A.p.glasses, B.p.glasses, t),
        yaw: lerp(A.p.yaw, B.p.yaw, t),
        squash: lerp(A.p.squash, B.p.squash, t),
        sway: lerp(A.p.sway, B.p.sway, t),
      };
    }
  }
  return full[full.length - 1].p;
};

// body measurements (local space: hips at 0,0, y down)
const UPPER_ARM = 62;
const FORE_ARM = 58;
const THIGH = 72;
const SHIN = 68;
const SHOULDER = { x: 40, y: -104 };
const HIP = { x: 17, y: 0 };
export const HEAD = { x: 0, y: -186, r: 58 };
export const LEG_LEN = THIGH + SHIN;

const rad = (d: number) => (d * Math.PI) / 180;
type P = { x: number; y: number };
const rot = (p: P, deg: number, c: P = { x: 0, y: 0 }): P => {
  const r = rad(deg);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * Math.cos(r) - dy * Math.sin(r), y: c.y + dx * Math.sin(r) + dy * Math.cos(r) };
};

/** Joint positions in local space (before the hip translate/scale), so scenes can attach props to hands. */
export const joints = (pose: Pose) => {
  const side = (s: 1 | -1, limb: Limb, root: P, l1: number, l2: number, isLeg: boolean) => {
    // arms swing outward (away from the body) on their own side; legs swing forward in the facing direction
    const dir = isLeg ? pose.facing : s;
    const d1 = { x: dir * Math.sin(rad(limb.a)), y: Math.cos(rad(limb.a)) };
    const mid = { x: root.x + d1.x * l1, y: root.y + d1.y * l1 };
    const a2 = limb.a + limb.b;
    const d2 = { x: dir * Math.sin(rad(a2)), y: Math.cos(rad(a2)) };
    return { root, mid, end: { x: mid.x + d2.x * l2, y: mid.y + d2.y * l2 } };
  };
  const torsoRot = (p: P) => rot(p, pose.tilt);
  const sp = limbSpread(pose.yaw);
  const shL = { x: -SHOULDER.x * sp + pose.yaw * 6, y: SHOULDER.y };
  const shR = { x: SHOULDER.x * sp + pose.yaw * 6, y: SHOULDER.y };
  const armL = side(-1, pose.armL, shL, UPPER_ARM, FORE_ARM, false);
  const armR = side(1, pose.armR, shR, UPPER_ARM, FORE_ARM, false);
  const legL = side(-1, pose.legL, { x: -HIP.x * sp, y: 0 }, THIGH, SHIN, true);
  const legR = side(1, pose.legR, { x: HIP.x * sp, y: 0 }, THIGH, SHIN, true);
  const r = (o: { root: P; mid: P; end: P }) => ({ root: torsoRot(o.root), mid: torsoRot(o.mid), end: torsoRot(o.end) });
  // Head orbits the collar socket (pose.yaw * 6, -116) when nodding so headTilt never drifts accessories off the skull
  const headCenter = {
    x: pose.yaw * 6 + 70 * Math.sin(rad(pose.headTilt)),
    y: -116 - 70 * Math.cos(rad(pose.headTilt)),
  };
  return { armL: r(armL), armR: r(armR), legL, legR, head: torsoRot(headCenter) };
};

/** How wide the body reads as it turns: full width face-on, about 60% in profile. */
export const turnWidth = (yaw: number) => 1 - 0.4 * Math.min(1, Math.abs(yaw));
/** Shoulders and hips close up in proportion to the torso width as the character turns. */
export const limbSpread = (yaw: number) => 1 - 0.45 * Math.min(1, Math.abs(yaw));

/** Face swaps happen through a blink: two frames shut either side of each change, as in the genre. */
export const faceAt = (f: number, keys: [number, Expr][]): { expr: Expr; blink: number } => {
  let expr = keys[0][1];
  let blink = 0;
  for (let i = 0; i < keys.length; i++) {
    const [k, e] = keys[i];
    if (f >= k) expr = e;
    if (i > 0 && f >= k - 2 && f < k + 1) blink = 1;
  }
  return { expr, blink };
};

/** A local point to world space, for attaching props (the mug in Pip's hand). */
export const toWorld = (pose: Pose, p: P): P => {
  const spun = rot(p, pose.spin, { x: 0, y: -90 });
  return { x: pose.x + spun.x * pose.scale, y: pose.y + spun.y * pose.scale };
};

/** Straight-arm reach: the right arm angle (local) that points the hand at a world target. */
export const reachAngle = (pose: Pose, target: P) => {
  const sh = toWorld(pose, rot({ x: SHOULDER.x * limbSpread(pose.yaw) + pose.yaw * 6, y: SHOULDER.y }, pose.tilt));
  const world = (Math.atan2(target.x - sh.x, target.y - sh.y) * 180) / Math.PI; // 0 = straight down
  return world - pose.tilt;
};

const Face: React.FC<{ expr: Expr; blink: number; look: number; glasses: number; yaw?: number; ink?: string; glint?: number; glintColor?: string; glam?: boolean }> = ({ expr, blink, look, glasses, yaw = 0, ink = C.ink, glint = 0, glintColor = '#8FF0FF', glam = false }) => {
  const ex = look * 7;
  const yw = Math.max(-1, Math.min(1, yaw));
  const ay = Math.abs(yw);
  const farSide = yw >= 0 ? 1 : -1; // far cheek wraps away from camera; near cheek stays slightly fuller
  const noseOp = Math.max(0, Math.min(1, (ay - 0.14) / 0.28));
  const noseDir = yw >= 0 ? 1 : -1;
  const eyeY = HEAD.y + 5;
  const px = (x: number) => (x === 0 || ay === 0 ? x : x * (x * yw > 0 ? 1 - 0.14 * ay : 1 + 0.06 * ay));
  // heavy lids: half shut when smug or cool, more than half when tired (with dark rings under the eyes)
  const lid = expr === 'smug' || expr === 'cool' ? 0.45 : expr === 'tired' ? 0.58 : expr === 'angry' ? 0.28 : 0;
  const open = Math.max(0.08, 1 - Math.max(blink, lid));
  const sideScales = (baseCx: number) => {
    const s = Math.sign(baseCx) || 1;
    const isFar = ay > 0 && s === farSide;
    const sX = isFar ? 1 - 0.2 * ay : 1 + 0.05 * ay;
    const sY = isFar ? 1 - 0.08 * ay : 1 + 0.03 * ay;
    return { s, sX, sY, sP: (sX + sY) * 0.5, cx: px(baseCx) };
  };
  const eye = (baseCx: number) => {
    const { s, sX, sY, sP, cx } = sideScales(baseCx);
    const lash = glam ? (
      <g stroke={ink} strokeWidth={4} strokeLinecap="round" fill="none">
        <path d={`M ${cx + s * 6 * sX} ${eyeY - 6 * sY} Q ${cx + s * 14 * sX} ${eyeY - 10 * sY} ${cx + s * 19 * sX} ${eyeY - 15 * sY}`} />
        <path d={`M ${cx + s * 7 * sX} ${eyeY - 1 * sY} Q ${cx + s * 14 * sX} ${eyeY - 4 * sY} ${cx + s * 18 * sX} ${eyeY - 8 * sY}`} />
      </g>
    ) : null;
    if (expr === 'happy')
      return (
        <g>
          {lash}
          <path d={`M ${cx - 12 * sX} ${eyeY + 3 * sY} Q ${cx} ${eyeY - 11 * sY} ${cx + 12 * sX} ${eyeY + 3 * sY}`} stroke={ink} strokeWidth={6.5} fill="none" strokeLinecap="round" />
        </g>
      );
    if (expr === 'oops') {
      const tip = cx + (baseCx > 0 ? -5 * sX : 5 * sX);
      const wing = cx + (baseCx > 0 ? 11 * sX : -11 * sX);
      return <path d={`M ${wing} ${eyeY - 7 * sY} L ${tip} ${eyeY} L ${wing} ${eyeY + 7 * sY}`} stroke={ink} strokeWidth={6.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
    }
    if (expr === 'dizzy') return <g stroke={ink} strokeWidth={5.5} strokeLinecap="round"><path d={`M ${cx - 8.5 * sX} ${eyeY - 8.5 * sY} L ${cx + 8.5 * sX} ${eyeY + 8.5 * sY} M ${cx + 8.5 * sX} ${eyeY - 8.5 * sY} L ${cx - 8.5 * sX} ${eyeY + 8.5 * sY}`} /></g>;
    // shut (a blink's middle frame, or asleep): the closed lid's curve, with the tired rings kept
    if (blink >= 0.95)
      return (
        <g>
          {lash}
          <path d={`M ${cx - 14 * sX} ${eyeY + 1} Q ${cx} ${eyeY + 9 * sY} ${cx + 14 * sX} ${eyeY + 1}`} stroke={ink} strokeWidth={5.5} fill="none" strokeLinecap="round" />
          {expr === 'tired' ? <path d={`M ${cx - 14 * sX} ${eyeY + 16 * sY} Q ${cx} ${eyeY + 24 * sY} ${cx + 14 * sX} ${eyeY + 16 * sY}`} stroke="#8C7AA6" strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.85} /> : null}
        </g>
      );
    const big = expr === 'shock';
    const rx = (big ? 11.5 : glam ? 9.4 : 8.6) * sX;
    const ry = (big ? 14.5 : glam ? 12.2 : 11.4) * open * sY;
    const ecx = cx + ex * sX;
    return (
      <g>
        {lash}
        <ellipse cx={ecx} cy={eyeY + (lid ? 3.5 * sY : 0)} rx={rx} ry={ry} fill={ink} />
        {(big || glam) && open > 0.45 ? <circle cx={ecx + 3.2 * sX} cy={eyeY - 3.8 * sY} r={3.2 * sP} fill="#fff" /> : null}
        {lid ? <path d={expr === 'tired' ? `M ${cx - 15 * sX} ${eyeY - 1} Q ${cx} ${eyeY - 6 * sY} ${cx + 15 * sX} ${eyeY - 1}` : `M ${cx - 14 * sX} ${eyeY - 5 * sY} L ${cx + 14 * sX} ${eyeY - 2 * sY}`} stroke={ink} strokeWidth={4.5} strokeLinecap="round" fill="none" /> : null}
        {expr === 'tired' ? <path d={`M ${cx - 14 * sX} ${eyeY + 16 * sY} Q ${cx} ${eyeY + 24 * sY} ${cx + 14 * sX} ${eyeY + 16 * sY}`} stroke="#8C7AA6" strokeWidth={4.8} fill="none" strokeLinecap="round" opacity={0.85} /> : null}
      </g>
    );
  };
  const browSeg = (_side: -1 | 1, d: string) => <path d={d} stroke={ink} strokeWidth={5} fill="none" strokeLinecap="round" />;
  const brows: Record<Expr, React.ReactNode> = {
    neutral: glam ? <g>{browSeg(-1, `M ${px(-33)} ${eyeY - 16} Q ${px(-23)} ${eyeY - 21} ${px(-12)} ${eyeY - 16}`)}{browSeg(1, `M ${px(12)} ${eyeY - 16} Q ${px(23)} ${eyeY - 21} ${px(33)} ${eyeY - 16}`)}</g> : null,
    happy: glam ? <g>{browSeg(-1, `M ${px(-33)} ${eyeY - 17} Q ${px(-23)} ${eyeY - 22} ${px(-12)} ${eyeY - 17}`)}{browSeg(1, `M ${px(12)} ${eyeY - 17} Q ${px(23)} ${eyeY - 22} ${px(33)} ${eyeY - 17}`)}</g> : null,
    smug: <g>{browSeg(-1, `M ${px(-35)} ${eyeY - 17} L ${px(-12)} ${eyeY - 16}`)}{browSeg(1, `M ${px(12)} ${eyeY - 20} L ${px(35)} ${eyeY - 24}`)}</g>,
    shock: <g>{browSeg(-1, `M ${px(-34)} ${eyeY - 20} Q ${px(-23)} ${eyeY - 27} ${px(-12)} ${eyeY - 20}`)}{browSeg(1, `M ${px(12)} ${eyeY - 20} Q ${px(23)} ${eyeY - 27} ${px(34)} ${eyeY - 20}`)}</g>,
    worried: <g>{browSeg(-1, `M ${px(-34)} ${eyeY - 14} L ${px(-12)} ${eyeY - 22}`)}{browSeg(1, `M ${px(12)} ${eyeY - 22} L ${px(34)} ${eyeY - 14}`)}</g>,
    oops: <g>{browSeg(-1, `M ${px(-34)} ${eyeY - 16} L ${px(-12)} ${eyeY - 13}`)}{browSeg(1, `M ${px(12)} ${eyeY - 13} L ${px(34)} ${eyeY - 16}`)}</g>,
    cool: null,
    dizzy: null,
    tired: <g>{browSeg(-1, `M ${px(-35)} ${eyeY - 14} Q ${px(-23)} ${eyeY - 19} ${px(-11)} ${eyeY - 16}`)}{browSeg(1, `M ${px(11)} ${eyeY - 16} Q ${px(23)} ${eyeY - 19} ${px(35)} ${eyeY - 14}`)}</g>,
    angry: <g>{browSeg(-1, `M ${px(-36)} ${eyeY - 24} L ${px(-10)} ${eyeY - 12}`)}{browSeg(1, `M ${px(10)} ${eyeY - 12} L ${px(36)} ${eyeY - 24}`)}</g>,
  };
  const mY = HEAD.y + 34;
  const lipCol = '#D92654';
  const shockML = px(-11.5);
  const shockMR = px(11.5);
  const oopsML = px(-20);
  const oopsMR = px(20);
  const mouth: Record<Expr, React.ReactNode> = {
    neutral: glam ? (
      <g>
        <path d={`M ${px(-15)} ${mY + 1} Q ${px(-6)} ${mY - 5} 0 ${mY - 1} Q ${px(6)} ${mY - 5} ${px(15)} ${mY + 1} Q 0 ${mY + 11} ${px(-15)} ${mY + 1} Z`} fill={lipCol} stroke={ink} strokeWidth={2.8} strokeLinejoin="round" />
        <path d={`M ${px(-12)} ${mY + 1} Q 0 ${mY + 4} ${px(12)} ${mY + 1}`} stroke={ink} strokeWidth={2.8} fill="none" strokeLinecap="round" />
      </g>
    ) : (
      <path d={`M ${px(-13)} ${mY} Q 0 ${mY + 5} ${px(13)} ${mY}`} stroke={ink} strokeWidth={5.5} fill="none" strokeLinecap="round" />
    ),
    happy: <path d={`M ${px(-21)} ${mY - 4} Q 0 ${mY + 21} ${px(21)} ${mY - 4} Z`} fill={glam ? lipCol : ink} stroke={glam ? ink : undefined} strokeWidth={glam ? 2.8 : undefined} />,
    smug: <path d={`M ${px(-15)} ${mY + 2} Q ${px(5)} ${mY + 9} ${px(20)} ${mY - 6}`} stroke={glam ? lipCol : ink} strokeWidth={6} fill="none" strokeLinecap="round" />,
    shock: <ellipse cx={(shockML + shockMR) * 0.5} cy={mY + 1} rx={(shockMR - shockML) * 0.5} ry={14.5} fill={ink} stroke={glam ? lipCol : undefined} strokeWidth={glam ? 3.8 : undefined} />,
    worried: <path d={`M ${px(-18)} ${mY + 3} Q ${px(-9)} ${mY - 5} 0 ${mY + 3} Q ${px(9)} ${mY + 11} ${px(18)} ${mY + 3}`} stroke={ink} strokeWidth={5.5} fill="none" strokeLinecap="round" />,
    oops: <g><rect x={oopsML} y={mY - 6} width={oopsMR - oopsML} height={18} rx={7} fill={ink} /><path d={`M ${px(-15)} ${mY + 3} L ${px(15)} ${mY + 3}`} stroke="#fff" strokeWidth={3.5} /></g>,
    cool: <path d={`M ${px(-15)} ${mY + 2} Q ${px(5)} ${mY + 9} ${px(20)} ${mY - 6}`} stroke={glam ? lipCol : ink} strokeWidth={6} fill="none" strokeLinecap="round" />,
    dizzy: <path d={`M ${px(-17)} ${mY + 3} Q ${px(-8.5)} ${mY - 5} 0 ${mY + 3} Q ${px(8.5)} ${mY + 11} ${px(17)} ${mY + 3}`} stroke={ink} strokeWidth={5.5} fill="none" strokeLinecap="round" />,
    tired: <path d={`M ${px(-14)} ${mY + 3} Q 0 ${mY - 2} ${px(14)} ${mY + 3}`} stroke={ink} strokeWidth={5.5} fill="none" strokeLinecap="round" />,
    angry: (
      <g>
        <path d={`M ${px(-20)} ${mY + 7} Q 0 ${mY - 8} ${px(20)} ${mY + 7} Z`} fill="#FFFFFF" stroke={glam ? lipCol : ink} strokeWidth={4.2} strokeLinejoin="round" />
        <line x1={px(-13)} y1={mY + 3} x2={px(13)} y2={mY + 3} stroke={ink} strokeWidth={2.8} />
      </g>
    ),
  };
  const blushL = sideScales(-33);
  const blushR = sideScales(33);
  const sweatVis = ay < 0.12 ? ay / 0.12 : 1;
  return (
    <g transform={`translate(${yw * 20} 0) scale(${1 - 0.3 * ay} 1)`}>
      {glam ? (
        <g opacity={0.28}>
          <ellipse cx={blushL.cx} cy={eyeY + 17} rx={11.5 * blushL.sX} ry={6.5 * blushL.sY} fill="#FF5C8A" />
          <ellipse cx={blushR.cx} cy={eyeY + 17} rx={11.5 * blushR.sX} ry={6.5 * blushR.sY} fill="#FF5C8A" />
        </g>
      ) : null}
      {eye(-23)}
      {eye(23)}
      {noseOp > 0.02 ? (
        <path
          d={`M ${noseDir * 1} ${eyeY + 3} Q ${noseDir * 12} ${eyeY + 11} ${noseDir * 1} ${eyeY + 17}`}
          stroke={ink}
          strokeWidth={4.2}
          strokeLinecap="round"
          fill="none"
          opacity={noseOp}
        />
      ) : null}
      {brows[expr]}
      {mouth[expr]}
      {(expr === 'shock' || expr === 'oops') && sweatVis > 0.02 ? (
        <path d={`M ${px(-noseDir * 44)} ${HEAD.y - 18} q 5 9 0 14 q -5 -5 0 -14 Z`} fill="#8FD3FF" opacity={sweatVis} />
      ) : null}
      {/* a subtle iris highlight when glint is explicitly requested by older scenes */}
      {glint > 0.01 && blink < 0.95
        ? [-23, 23].map((baseCx) => {
            const { cx, sX, sY, sP } = sideScales(baseCx);
            const ecx = cx + ex * sX;
            return (
              <g key={`gl${baseCx}`} opacity={Math.min(1, glint)}>
                <ellipse cx={ecx} cy={eyeY} rx={18 * sX} ry={18 * sY} fill={glintColor} opacity={0.2} />
                <ellipse cx={ecx} cy={eyeY} rx={12.5 * sX} ry={12.5 * sY} fill={glintColor} opacity={0.28} />
                <ellipse cx={ecx} cy={eyeY + (lid ? 3.5 * sY : 0)} rx={9 * sX} ry={Math.max(2.5, 11.8 * open * sY)} fill={glintColor} />
                <circle cx={ecx + 3 * sX} cy={eyeY - 3.5 * sY} r={3 * sP} fill="#FFFFFF" />
              </g>
            );
          })
        : null}
      {glasses > 0.01 ? (
        <g opacity={glasses} transform={`translate(0 ${(1 - glasses) * -60})`}>
          {/* classic shades: a full bar across, two big lenses, one bright glint so it reads at feed size */}
          <path d={`M ${px(-48)} ${eyeY - 12} L ${px(48)} ${eyeY - 12}`} stroke={ink} strokeWidth={5.5} strokeLinecap="round" />
          <path d={`M ${px(-45)} ${eyeY - 14} L ${px(-5)} ${eyeY - 14} L ${px(-9)} ${eyeY + 11} Q ${px(-25)} ${eyeY + 19} ${px(-41)} ${eyeY + 11} Z`} fill="#0D0F1C" stroke={ink} strokeWidth={3} />
          <path d={`M ${px(5)} ${eyeY - 14} L ${px(45)} ${eyeY - 14} L ${px(41)} ${eyeY + 11} Q ${px(25)} ${eyeY + 19} ${px(9)} ${eyeY + 11} Z`} fill="#0D0F1C" stroke={ink} strokeWidth={3} />
          <path d={`M ${px(-36)} ${eyeY + 3} L ${px(-23)} ${eyeY - 9} M ${px(14)} ${eyeY + 3} L ${px(27)} ${eyeY - 9}`} stroke="#ffffff" strokeWidth={3.5} strokeLinecap="round" opacity={0.85} />
        </g>
      ) : null}
    </g>
  );
};

export const Hero: React.FC<{ pose: Pose; shadow?: number; rimId?: string; look?: Look }> = ({ pose, shadow = 1, look = LOOKS.pipHood }) => {
  const j = joints(pose);
  const L = look;
  const pantsColor = L.pants ?? '#2B3044';
  // Two-pass limb helper: pass 1 draws the dark outline, pass 2 draws the interior fill so shoulders & torso merge with zero seam
  const limbOutline = (o: { root: P; mid: P; end: P }, w: number) => {
    const d = `M ${o.root.x} ${o.root.y} L ${o.mid.x} ${o.mid.y} L ${o.end.x} ${o.end.y}`;
    return <path d={d} stroke={L.line} strokeWidth={w + 8} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
  };
  const limbFill = (o: { root: P; mid: P; end: P }, w: number, fill = L.limb) => {
    const d = `M ${o.root.x} ${o.root.y} L ${o.mid.x} ${o.mid.y} L ${o.end.x} ${o.end.y}`;
    return <path d={d} stroke={fill} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
  };
  const limb = (o: { root: P; mid: P; end: P }, w: number, fill = L.limb) => (
    <g>
      {limbOutline(o, w)}
      {limbFill(o, w, fill)}
    </g>
  );
  const shoe = (o: { root: P; mid: P; end: P }) =>
    L.extra === 'glam' ? (
      <g>
        <path
          d={`M ${o.end.x - pose.facing * 12} ${o.end.y - 2} L ${o.end.x - pose.facing * 12} ${o.end.y + 15} L ${o.end.x - pose.facing * 6} ${o.end.y + 15} L ${o.end.x - pose.facing * 4} ${o.end.y + 7} L ${o.end.x + pose.facing * 24} ${o.end.y + 13} Q ${o.end.x + pose.facing * 30} ${o.end.y + 6} ${o.end.x + pose.facing * 14} ${o.end.y - 1} Z`}
          fill={L.shoe}
          stroke={L.line}
          strokeWidth={3.8}
          strokeLinejoin="round"
        />
        <line x1={o.end.x - 7} y1={o.end.y - 4} x2={o.end.x + 7} y2={o.end.y - 4} stroke={L.shoe} strokeWidth={3.5} strokeLinecap="round" />
      </g>
    ) : (
      <ellipse cx={o.end.x + pose.facing * 9} cy={o.end.y + 4} rx={22} ry={11} fill={L.shoe} stroke={L.line} strokeWidth={4} />
    );
  // a mitten along the forearm: palm centered at cy = 6 so it overlaps the round sleeve cap smoothly
  const hand = (o: { mid: P; end: P }, side: 1 | -1, kind: HandKind) => {
    const ang = (Math.atan2(o.end.x - o.mid.x, o.end.y - o.mid.y) * 180) / Math.PI;
    return (
      <g transform={`translate(${o.end.x} ${o.end.y}) rotate(${-ang})`}>
        {kind === 'point' ? (
          <g>
            <ellipse cx={side * 9} cy={5} rx={4.5} ry={6.5} fill={L.hand} stroke={L.line} strokeWidth={3.5} />
            <ellipse cx={0} cy={6} rx={9.5} ry={12} fill={L.hand} stroke={L.line} strokeWidth={3.5} />
          </g>
        ) : (
          <g>
            <ellipse cx={side * 9} cy={5} rx={5} ry={7.5} transform={`rotate(${side * -24} ${side * 9} 5)`} fill={L.hand} stroke={L.line} strokeWidth={3.5} />
            <ellipse cx={0} cy={6} rx={9.5} ry={12} fill={L.hand} stroke={L.line} strokeWidth={3.5} />
          </g>
        )}
      </g>
    );
  };
  const kw = turnWidth(pose.yaw);
  const glamDressD =
    'M -38 -88 Q -20 -104 0 -84 Q 20 -104 38 -88 Q 46 -71 34 -55 Q 25 -48 26 -45 Q 45 -20 42 18 Q 0 25 -42 18 Q -45 -20 -26 -45 Q -25 -48 -34 -55 Q -46 -71 -38 -88 Z';
  const tankBodyD = 'M -40 -110 Q 0 -123 40 -110 L 38 -56 L 35 2 Q 0 11 -35 2 L -38 -56 Z';
  const tankTopD =
    'M -30 -112 L -17 -117 Q 0 -90 17 -117 L 30 -112 Q 25 -88 37 -64 L 35 2 Q 0 11 -35 2 L -37 -64 Q -25 -88 -30 -112 Z';
  const torsoOutline = (
    <g transform={`rotate(${pose.tilt}) translate(${pose.yaw * 6} 0) scale(${kw} 1)`}>
      {L.extra === 'glam' ? (
        <g>
          {/* Bare upper chest / collarbone skin above sweetheart dress neckline */}
          <path d="M -42 -114 Q 0 -122 42 -114 L 38 -80 Q 0 -72 -38 -80 Z" fill={L.skin} stroke={L.line} strokeWidth={8} strokeLinejoin="round" />
          <path d={glamDressD} fill={L.jacket} stroke={L.line} strokeWidth={8} strokeLinejoin="round" />
        </g>
      ) : L.extra === 'tank' ? (
        <path d={tankBodyD} fill={L.skin} stroke={L.line} strokeWidth={8} strokeLinejoin="round" />
      ) : (
        <path d="M -46 -112 Q 0 -124 46 -112 L 40 2 Q 0 12 -40 2 Z" fill={L.jacket} stroke={L.line} strokeWidth={8} strokeLinejoin="round" />
      )}
    </g>
  );
  const torsoFill = (
    <g transform={`rotate(${pose.tilt}) translate(${pose.yaw * 6} 0) scale(${kw} 1)`}>
      {L.extra === 'glam' ? (
        <g>
          <path d="M -42 -114 Q 0 -122 42 -114 L 38 -80 Q 0 -72 -38 -80 Z" fill={L.skin} />
          {/* Spaghetti straps + gold pendant necklace */}
          <line x1={-27} y1={-114} x2={-24} y2={-92} stroke={L.jacket} strokeWidth={4.5} strokeLinecap="round" />
          <line x1={27} y1={-114} x2={24} y2={-92} stroke={L.jacket} strokeWidth={4.5} strokeLinecap="round" />
          <path d="M -18 -111 Q 0 -99 18 -111" stroke={L.accent} strokeWidth={3.2} fill="none" strokeLinecap="round" />
          <circle cx={0} cy={-101} r={4} fill={L.accent} />
          {/* Upper breast cleavage above sweetheart neckline */}
          <path d="M -14 -92 Q -3 -88 0 -79 M 14 -92 Q 3 -88 0 -79 M 0 -86 L 0 -76" stroke={L.line} strokeWidth={2.8} fill="none" strokeLinecap="round" opacity={0.75} />
          <path d={glamDressD} fill={L.jacket} />
          {/* Defined bust cups: highlights, sweetheart rim, and curved underbust contours */}
          <ellipse cx={-18} cy={-74} rx={12} ry={10} fill="#FF6B96" opacity={0.38} />
          <ellipse cx={18} cy={-74} rx={12} ry={10} fill="#FF6B96" opacity={0.38} />
          <path d="M -38 -88 Q -20 -104 0 -84 Q 20 -104 38 -88" stroke={L.line} strokeWidth={3.2} fill="none" strokeLinecap="round" />
          <path d="M -35 -65 Q -19 -50 -3 -62" stroke={L.line} strokeWidth={3.4} fill="none" strokeLinecap="round" />
          <path d="M 3 -62 Q 19 -50 35 -65" stroke={L.line} strokeWidth={3.4} fill="none" strokeLinecap="round" />
          {/* Subtle hourglass side shading & waist shimmer */}
          <path d="M 18 -54 Q 32 -22 30 17 L 41 17 Q 44 -20 26 -45 Z" fill={L.jacketShade} opacity={0.55} />
          <path d="M -25 -47 Q 0 -41 25 -47" stroke={L.accent} strokeWidth={3.5} fill="none" strokeLinecap="round" opacity={0.85} />
        </g>
      ) : L.extra === 'tank' ? (
        <g>
          {/* Bare upper chest and shoulder caps blending cleanly into bare arms */}
          <path d={tankBodyD} fill={L.skin} />
          <path d={tankTopD} fill={L.jacket} stroke={L.line} strokeWidth={3.6} strokeLinejoin="round" />
          <path d="M 23 -66 L 35 -61 L 33 0 Q 22 4 18 3 Z" fill={L.jacketShade} opacity={0.48} />
          <path d="M -17 -114 Q 0 -88 17 -114" stroke={L.accent} strokeWidth={3} fill="none" strokeLinecap="round" />
        </g>
      ) : (
        <>
          <path d="M -46 -112 Q 0 -124 46 -112 L 40 2 Q 0 12 -40 2 Z" fill={L.jacket} />
          {L.extra === 'suit' ? (
            // a white shirt in the V of the jacket and a tie aligned cleanly beneath the neck notch
            <g>
              <path d="M -24 -116 Q 0 -106 24 -116 L 0 -54 Z" fill="#EDE8DE" />
              <path d="M -7 -109 L 7 -109 L 8 -98 L 5 -64 L 0 -56 L -5 -64 L -8 -98 Z" fill={L.accent} />
              <path d="M -26 -116 L 0 -54 M 26 -116 L 0 -54" stroke={L.line} strokeWidth={4} />
            </g>
          ) : (
            <path d="M -22 -118 Q 0 -100 22 -118" stroke={L.accent} strokeWidth={5} fill="none" strokeLinecap="round" />
          )}
        </>
      )}
    </g>
  );
  const px = pose.yaw * 7;
  const earVis = Math.max(0, Math.min(1, (Math.abs(pose.yaw) - 0.22) / 0.25));
  const earSide = pose.yaw > 0 ? -1 : 1;
  const glamBackHair =
    L.extra === 'glam' ? (
      <g transform={`rotate(${pose.tilt}) translate(${pose.yaw * 6} 0) rotate(${pose.headTilt} 0 ${HEAD.y + HEAD.r + 12})`}>
        {/* Long flowing wavy hair rendered BEHIND the shoulders & torso so it never covers the neck or chest */}
        <path
          d={`M -64 ${HEAD.y - 14} A 64 64 0 0 1 64 ${HEAD.y - 14} Q 76 ${HEAD.y + 26} 66 ${HEAD.y + 66} Q 78 ${HEAD.y + 102} 58 ${HEAD.y + 136} Q 36 ${HEAD.y + 148} 24 ${HEAD.y + 124} L -24 ${HEAD.y + 124} Q -36 ${HEAD.y + 148} -58 ${HEAD.y + 136} Q -78 ${HEAD.y + 102} -66 ${HEAD.y + 66} Q -76 ${HEAD.y + 26} -64 ${HEAD.y - 14} Z`}
          fill={L.hair}
          stroke={L.line}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      </g>
    ) : null;
  const head = (
    <g transform={`rotate(${pose.tilt}) translate(${pose.yaw * 6} 0) rotate(${pose.headTilt} 0 ${HEAD.y + HEAD.r + 12})`}>
      {/* Back-hair volume sits BEHIND the neck and head circle so it stays locked to the skull and never overlaps the face */}
      {L.extra === 'glam' ? (
        <g>
          {/* Gold hoop earrings */}
          <circle cx={-58} cy={HEAD.y + 18} r={11} fill="none" stroke={L.accent} strokeWidth={4} />
          <circle cx={58} cy={HEAD.y + 18} r={11} fill="none" stroke={L.accent} strokeWidth={4} />
        </g>
      ) : null}
      {L.extra === 'bob' ? (
        <path
          d={`M -62 ${HEAD.y - 12} A 62 62 0 0 1 62 ${HEAD.y - 12} L 65 ${HEAD.y + 34} Q 65 ${HEAD.y + 46} 50 ${HEAD.y + 46} L -50 ${HEAD.y + 46} Q -65 ${HEAD.y + 46} -65 ${HEAD.y + 34} Z`}
          fill={L.hair}
          stroke={L.line}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : null}
      {L.extra === 'bunches' ? (
        <g>
          {[-1, 1].map((sd) => (
            <g key={sd} transform={`rotate(${pose.sway * 0.5} ${sd * 56} ${HEAD.y - 26})`}>
              <circle cx={sd * 68} cy={HEAD.y - 20} r={22} fill={L.hair} stroke={L.line} strokeWidth={4} />
              <circle cx={sd * 53} cy={HEAD.y - 26} r={7.5} fill={L.accent} />
            </g>
          ))}
        </g>
      ) : null}
      {L.extra === 'curls' ? (
        <g>
          {[-155, -125, -90, -55, -25].map((deg, k) => {
            const a = (deg * Math.PI) / 180;
            return (
              <circle
                key={`bc${k}`}
                cx={Math.cos(a) * 46}
                cy={HEAD.y + Math.sin(a) * 46}
                r={22}
                fill={L.hair}
                stroke={L.line}
                strokeWidth={4}
              />
            );
          })}
        </g>
      ) : null}

      {/* Neck centered on torso spine (pose.yaw * 6) and contoured to tuck smoothly into the collar */}
      {L.extra === 'glam' ? (
        <g>
          <rect x={-13} y={HEAD.y + HEAD.r - 6} width={26} height={26} fill={L.skin} />
          <path d={`M -13 ${HEAD.y + HEAD.r - 6} L -13 ${HEAD.y + HEAD.r + 14} M 13 ${HEAD.y + HEAD.r - 6} L 13 ${HEAD.y + HEAD.r + 14}`} stroke={L.line} strokeWidth={4} strokeLinecap="round" />
        </g>
      ) : (
        <path
          d={`M -13 ${HEAD.y + HEAD.r - 6} L 13 ${HEAD.y + HEAD.r - 6} L 13 -114 Q 0 -106 -13 -114 Z`}
          fill={L.skin}
          stroke={L.line}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      )}
      {earVis > 0.02 && L.extra !== 'glam' && L.extra !== 'bob' ? (
        <ellipse
          cx={earSide * 56}
          cy={HEAD.y + 8}
          rx={8}
          ry={12}
          fill={L.skin}
          stroke={L.line}
          strokeWidth={3.8}
          opacity={earVis}
        />
      ) : null}
      <circle cx={HEAD.x} cy={HEAD.y} r={HEAD.r} fill={L.skin} stroke={L.line} strokeWidth={4} />
      <path d={`M ${HEAD.x + 13} ${HEAD.y + 54} A ${HEAD.r} ${HEAD.r} 0 0 0 ${HEAD.x + 56} ${HEAD.y + 13} A 66 66 0 0 1 ${HEAD.x + 13} ${HEAD.y + 54} Z`} fill={L.skinShade} />

      {/* Facial features sit on the lower/mid face below the hairline */}
      <Face expr={pose.expr} blink={pose.blink} look={pose.look} glasses={pose.glasses} yaw={pose.yaw} ink={L.face} glint={pose.glint} glintColor={pose.glintColor} glam={L.extra === 'glam'} />

      {/* Front hair / bangs render AFTER Face and stay anchored to cx=0 on the r=58 skull so hair is always on the head and never underneath eyebrows */}
      {L.extra === 'bunches' || L.extra === 'bob' || L.extra === 'suit' || L.extra === 'curls' || L.extra === 'glam' ? null : (
        <path d={`M ${px * 0.5 - 8} ${HEAD.y - 56} q 10 -24 28 -16 q -14 2 -12 14 q -8 -8 -16 2 Z`} fill={L.hair} />
      )}
      {L.extra === 'glam' ? (
        <g>
          <path
            d={`M -59 ${HEAD.y + 8} Q -62 ${HEAD.y - 10} -58 ${HEAD.y - 20} A 60 60 0 0 1 58 ${HEAD.y - 20} Q 62 ${HEAD.y - 10} 59 ${HEAD.y + 8} L 52 ${HEAD.y + 2} Q 52 ${HEAD.y - 22} 38 ${HEAD.y - 33} Q ${px + 8} ${HEAD.y - 26} ${px - 14} ${HEAD.y - 42} Q -40 ${HEAD.y - 26} -52 ${HEAD.y + 2} Z`}
            fill={L.hair}
            stroke={L.line}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <path d={`M -34 ${HEAD.y - 44} Q -8 ${HEAD.y - 54} 26 ${HEAD.y - 42}`} stroke="#6E3831" strokeWidth={3.5} fill="none" strokeLinecap="round" opacity={0.75} />
        </g>
      ) : null}
      {L.extra === 'bunches' ? (
        <path
          d={`M -58 ${HEAD.y - 14} A 59 59 0 0 1 58 ${HEAD.y - 14} Q 46 ${HEAD.y - 34} ${px + 14} ${HEAD.y - 30} Q ${px} ${HEAD.y - 42} ${px - 14} ${HEAD.y - 30} Q -46 ${HEAD.y - 34} -58 ${HEAD.y - 14} Z`}
          fill={L.hair}
          stroke={L.line}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : null}
      {L.extra === 'bob' ? (
        <path
          d={`M -59 ${HEAD.y + 16} Q -62 ${HEAD.y - 8} -58 ${HEAD.y - 18} A 59 59 0 0 1 58 ${HEAD.y - 18} Q 62 ${HEAD.y - 8} 59 ${HEAD.y + 16} L 52 ${HEAD.y + 10} Q 53 ${HEAD.y - 18} 44 ${HEAD.y - 30} Q ${px + 12} ${HEAD.y - 27} ${px - 10} ${HEAD.y - 38} Q -42 ${HEAD.y - 28} -52 ${HEAD.y + 10} Z`}
          fill={L.hair}
          stroke={L.line}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : null}
      {L.extra === 'suit' ? (
        <path
          d={`M -58 ${HEAD.y - 14} A 59 59 0 0 1 58 ${HEAD.y - 14} Q 48 ${HEAD.y - 34} ${px + 18} ${HEAD.y - 33} L ${px + 10} ${HEAD.y - 43} L ${px + 4} ${HEAD.y - 33} Q -44 ${HEAD.y - 33} -58 ${HEAD.y - 14} Z`}
          fill={L.hair}
          stroke={L.line}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : null}
      {L.extra === 'curls' ? (
        <g>
          <path
            d={`M -56 ${HEAD.y - 18} A 59 59 0 0 1 56 ${HEAD.y - 18} Q 30 ${HEAD.y - 34} 0 ${HEAD.y - 32} Q -30 ${HEAD.y - 34} -56 ${HEAD.y - 18} Z`}
            fill={L.hair}
          />
          {[-38, -19, 0, 19, 38].map((cx, k) => (
            <circle
              key={`fc${k}`}
              cx={cx + px * 0.35}
              cy={HEAD.y - 42 - (1 - Math.pow(cx / 44, 2)) * 8}
              r={15}
              fill={L.hair}
            />
          ))}
        </g>
      ) : null}
    </g>
  );
  return (
    <g>
      {shadow > 0 ? <ellipse cx={pose.x} cy={pose.y + LEG_LEN * pose.scale + 10} rx={70 * pose.scale} ry={12 * pose.scale} fill="#000" opacity={0.25 * shadow} /> : null}
      <g transform={`translate(${pose.x} ${pose.y}) scale(${pose.scale}) rotate(${pose.spin} 0 -90)`}>
        <g transform={`translate(0 ${LEG_LEN}) scale(${1 + 0.6 * pose.squash} ${1 - pose.squash}) translate(0 ${-LEG_LEN})`}>
          {/* legs and upper/lower arms tuck cleanly behind the torso so shoulder & hip joints never show a seam */}
          {pose.yaw >= 0 ? (
            <>
              {limb(j.legR, 16, pantsColor)}
              {shoe(j.legR)}
              {limb(j.legL, 16, pantsColor)}
              {shoe(j.legL)}
            </>
          ) : (
            <>
              {limb(j.legL, 16, pantsColor)}
              {shoe(j.legL)}
              {limb(j.legR, 16, pantsColor)}
              {shoe(j.legR)}
            </>
          )}
          {glamBackHair}
          {limbOutline(j.armL, 16)}
          {limbOutline(j.armR, 16)}
          {torsoOutline}
          {limbFill(j.armL, 16, L.limb)}
          {limbFill(j.armR, 16, L.limb)}
          {torsoFill}
          {hand(j.armL, 1, pose.handL)}
          {hand(j.armR, -1, pose.handR)}
          {L.extra === 'hood' ? (
            <g transform={`rotate(${pose.tilt}) translate(${pose.yaw * 6} 0) rotate(${pose.headTilt * 0.5} 0 ${HEAD.y + HEAD.r + 12})`}>
              <path d={`M -70 ${HEAD.y + 14} Q -80 ${HEAD.y - 74} 0 ${HEAD.y - 80} Q 80 ${HEAD.y - 74} 70 ${HEAD.y + 14} Q 52 -100 0 -106 Q -52 -100 -70 ${HEAD.y + 14} Z`} fill={L.jacket} stroke={L.line} strokeWidth={4} />
              {(() => {
                const sw = pose.sway * 0.7 - pose.tilt * 0.6;
                return (
                  <g>
                    <path d={`M -12 -108 Q ${-14 + sw * 0.3} -88 ${-16 + sw} -66 M 12 -108 Q ${14 + sw * 0.3} -88 ${16 + sw} -66`} stroke={L.accent} strokeWidth={5} strokeLinecap="round" fill="none" />
                    <circle cx={-16 + sw} cy={-64} r={5} fill={L.accent} />
                    <circle cx={16 + sw} cy={-64} r={5} fill={L.accent} />
                  </g>
                );
              })()}
            </g>
          ) : null}
          {L.extra === 'curls' ? (
            <g transform={`rotate(${pose.tilt}) translate(${pose.yaw * 6} 0)`}>
              <path d="M -46 -110 Q 0 -86 46 -110" stroke="#E06A5A" strokeWidth={8} fill="none" strokeLinecap="round" />
              <rect x={-60} y={-126} width={20} height={32} rx={8} fill="#E06A5A" stroke={L.line} strokeWidth={4} />
              <rect x={40} y={-126} width={20} height={32} rx={8} fill="#E06A5A" stroke={L.line} strokeWidth={4} />
            </g>
          ) : null}
          {head}
        </g>
      </g>
    </g>
  );
};


/** A character is the rig in a costume: <Actor> is the same as <Hero>, named for scenes with more than one person. */
export const Actor = Hero;

/**
 * A walk in profile. `phase` advances about 0.6 a frame for a normal walk; `ground` is the floor height under the hips
 * (a number, or a function of x for stairs and slopes). Leans into the step, bobs the head, bends the elbows, swings
 * loose things (the drawstrings) a beat behind the body.
 */
export const walkPose = (x: number, phase: number, ground: number | ((x: number) => number), scale = 0.9, extra: Partial<Pose> = {}, facing: 1 | -1 = 1): Pose => {
  const s = Math.sin(phase);
  const g = typeof ground === 'number' ? ground : ground(x);
  return {
    ...basePose,
    x,
    y: g - LEG_LEN * scale - Math.abs(Math.cos(phase)) * 7,
    scale,
    facing,
    yaw: facing,
    tilt: 5 * facing,
    headTilt: 2 * Math.sin(phase * 2),
    sway: 10 * Math.sin(phase + 0.8),
    legL: { a: 28 * s, b: -Math.max(0, 40 * Math.sin(phase + 1.2)) },
    legR: { a: -28 * s, b: -Math.max(0, 40 * Math.sin(phase + 1.2 + Math.PI)) },
    // In joints(), armL uses dir = -1 and armR uses dir = +1 (legs use dir = facing).
    // Multiply swing by `facing` for contralateral gait in both directions, and sign the elbow bend
    // (-facing for armL, +facing for armR) so BOTH near and far elbows always bend forward naturally.
    armL: { a: 24 * s * facing, b: -facing * (22 - 8 * s) },
    armR: { a: 24 * s * facing, b: facing * (22 + 8 * s) },
    ...extra,
  };
};

/** Where the feet are for a pose standing at hip y: use it to put a character on a floor (y = floor - feetBelowHips). */
export const feetBelowHips = (scale: number) => LEG_LEN * scale;
