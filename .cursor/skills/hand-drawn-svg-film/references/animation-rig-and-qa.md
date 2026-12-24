# Kinematic Rigging, Anatomy, Layering & QA Checklist

Style alone does not sell hand-drawn animation. Most post-render fixes in multi-shot illustrated films stem from anatomy, joint continuity, hand grips, layering, and physical cause-and-effect breaking across consecutive frames. Build these guarantees into your art kit and verify every item on dense frame strips.

---

## 1. Proportions, Seamless Joints & Cohesive Posture

- **Consistent Limb-to-Torso Ratios:** Keep upper-arm and forearm lengths strictly proportional to torso height across every shot (resting hands sit naturally near hip level—never stretch arms excessively to bridge a wide reach).
- **Foreshortening & Cohesive Leaning:** When reaching toward or away from the camera, apply believable perspective foreshortening. For distant targets, have the character **step closer or lean cohesively** (moving shoulders, torso, waist, and hips together) instead of elongating limbs or shearing the torso off the pelvis.
- **Continuous Unified Limbs & Sleeves:** Render shoulder -> upper sleeve -> elbow -> forearm -> cuff as a continuous, unified form (e.g., `buildUnifiedBentSleeve` / `renderUnifiedBentArm` + `solveNaturalArm2D` in `scripts/svg-film-kit/storybook-kit.mjs`) with a stable anatomical bend direction so joints never separate, expose white gaps, double-stroke, or flip left-to-right mid-motion.
- **Proportional, Firmly Attached Heads & Necks:** Anchor heads cleanly onto necks across every camera angle (especially seated profiles and wide shots), check head-to-shoulder scale against the canonical style anchor, and ease head/body turns smoothly across multiple frames.
- **Steady Body During Repetitive Hand Actions:** When chopping, stirring, or ironing, keep torso and head grounded with gentle damped rhythm—never jitter or bob the whole character up and down on every stroke.

---

## 2. Articulated Wrists, Proportional Hands & Split-Layer Grips

- **Wrist as a True Joint:** Treat the wrist just like the shoulder and elbow (`computeHandBasis`). Connect the palm seamlessly to the tapered forearm end and align/rotate the hand smoothly along the forearm and grip axis.
- **Proportional Scale & Dynamic Poses:** Size hands naturally relative to the character's head and forearm, and transition hand shapes smoothly across **open reach -> closing wrap -> firm grip -> open release** (never reuse a single static fist when reaching or letting go).
- **Palm/Finger Prop Anchoring:** Anchor held tools and objects inside the palm and curled fingers—never hanging off the wrist or hovering behind the back of the hand.
- **Clean Split-Layer Grips (Zero Double Thumbs!):** When a hand wraps around a handle, utensil, or rim requiring a back layer (behind the prop) and a front layer (fingers/thumb over the prop), partition digits strictly so each finger and the single thumb appear in **only one layer** while preserving true left/right handedness.

---

## 3. Complete Anatomy, Grounded Locomotion & Foreground Framing

- **Draw Full Legs Whenever Possibly Visible:** Never omit legs assuming a table or counter will hide them—especially when furniture is offset, low, or rendered with translucent watercolor washes.
- **Grounded Locomotion (Never Sliding Static Poses):** Whenever a character translates across a room, animate alternating stride, weight lift, hip sway, and aligned body facing rather than sliding a frozen cutout.
- **Believable Over-the-Shoulder / Foreground Limbs:** When a character's arm reaches from near the camera (e.g., opening a door toward the viewer), anchor the shoulder/sleeve naturally to the frame edge with perspective taper and foreshortening—never poke a flat, unforeshortened stub in from the side margin.

---

## 4. Strict Depth Layering, Physical Cause-and-Effect & Mechanisms

- **Painter's Order Discipline:** Audit front-to-back draw order at every overlap:
  - Sleeves/cuffs relative to forearms and torsos (never layer a front-reaching arm behind the chest).
  - Tucked shirts cleanly inside waistbands/belts; belts hugging hips.
  - Liquids/ingredients inside pots, bowls, and glass vessels (clipped cleanly inside rims).
  - Characters behind tables, centerpieces, roses, and foreground props, while reaching arms travel cleanly in front of/around obstacles with **collision-free carry arcs** (never let picked-up objects pass behind the forearm carrying them).
- **Complete Multi-Step Physical Cause-and-Effect:**
  - Never skip a causal step (e.g., an unlit match cannot burst into flame upon touching a candle—show the character holding a matchbox, striking the match into flame first, then carrying the lit match to each wick).
  - Maintain **object permanence and continuous contact** from pickup through carry to placement (no props teleporting, flying across gaps, or snapping 90° in one frame).
  - Give tools and props lifelike scale relative to hands and unmistakable silhouettes/material cues (not just recoloring the same shape to represent a different material).
  - Show tangible progressive state changes during work (food actually slicing into pieces, liquid swirling into puree, wax/flames responding, cloth pressing flat).
- **Physically Driven Mechanisms & Flexible/Tethered Elements:**
  - Couple doors, hinged latch bars, swinging padlock shackles, deadbolts, and lids directly to hand contact along real mechanical pivots—never let hardware pop in/out of existence or slide impossibly.
  - Provide real physical anchors (hooks on doors/walls for coats, plugs/outlets or continuous off-screen routing for power cords).
  - Drive cords, ties, ribbons, flames, and rising steam dynamically with gravity, inertia, and hand motion rather than freezing them rigidly in place.

---

## 5. Multi-Pass Visual, Audio & Playback QA Protocol

Inspect frames via `Read` at every gate—**any flaw you notice is a fail to fix, never rationalize it**:

1. **Gate A — Scene 1 Side-by-Side Parity:** Compare 6–8 frames of Scene 1 directly against the 3D reference AND `resources/style_0*.png` before building Shots 2..N.
2. **Gate B — Whole-Film `--test` Keyframe Audit:** Render 4 keyframes per shot (`node scripts/<slug>-svg/render-all.mjs --test`), assemble contact sheets, and verify every shot hits full reference craft (no bare primitives, balanced paper luminance, safe-zone framing).
3. **Gate C — Dense 12 fps Action Strips:** For EVERY complex action (walks, turns, grips, pickups/placements, mechanisms, multi-step tasks, foreground reaches, close-up lip-sync mouths), pack consecutive 12 fps PNGs into a strip (`ffmpeg` tile filter or contact sheet) and inspect both the strip and full-res hero frames. Re-render only changed shots with `--from`/`--to` until clean.
4. **Gate D — Layout, Frame & Audio Audits:**
   - `python3 scripts/audit-layout.py src/videos/<slug>-svg/index.tsx`
   - `node scripts/audit-frames.mjs <CompositionId> --every 2 --to <lastStoryFrame>` (must exit `0`)
   - `node scripts/audit-audio.mjs <CompositionId> --pre`
   - Render raw MP4, generate 1-second contact sheets (`node scripts/contact-sheet.mjs --video out/<CompositionId>_raw.mp4 --every 1.0 --cols 6 --rows 3 --size 300`), and inspect every sheet.
   - **Action-to-SFX Sync Audit:** Verify every physical visual beat (including any micro-actions added during fixes, like a match strike + each candle ignition) has a distinct, frame-aligned foley event in `public/sfx/<slug>-svg-sfx.wav`.
5. **Gate E — Universal Playback-Safe Encode & Final Audio Verification:**
   - Run `scripts/encode-delivery.sh out/<CompositionId>_raw.mp4 out/<CompositionId>.mp4`.
   - Confirm `ffprobe` reports `yuv420p`, `bt709`, `tv` range, `High@L4.0`, ~2s keyframes (`-g 60`), VBV-capped bitrate, `48000 Hz` stereo AAC, and `moov` atom at front (`+faststart`).
   - Run `node scripts/audit-audio.mjs --video out/<CompositionId>.mp4` (must exit `0`, `-16.0` to `-12.5 LUFS`, peak `<= -0.2 dBFS`).
