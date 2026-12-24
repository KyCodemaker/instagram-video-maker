---
name: hand-drawn-svg-film
description: >-
  Master end-to-end director skill for creating hand-drawn 12 fps illustrated SVG
  animated films and Reels (storybook ink-and-watercolor quality): story and shared beat sheet,
  mandatory 3D Three.js blocking pass (for real camera motion, perspective, and
  foreshortening), modular hand-crafted SVG art engine (defaulting to Storybook
  Ink & Watercolor, with Charcoal Noir, Prestige TV Cel, and 1950s Retro UPA
  available), parallel headless Chrome rasterization, cinematic local voice acting
  and phoneme lip-sync, frame-accurate procedural foley SFX and music ducking,
  Remotion compositing, multi-pass visual/motion/audio QA, and universal
  playback-safe H.264/AAC encoding. Use whenever creating a hand-drawn,
  watercolor, ink-and-watercolor, storybook, or rotoscoped SVG animated short or
  Reel, or remastering a video into this illustrated 12 fps SVG pipeline.
---

# Hand-Drawn 12 fps SVG Animated Film Pipeline (`1080×1920`)

Direct and produce cinema-grade, hand-crafted **12 fps illustrated SVG animated shorts and Reels** end-to-end—combining real 3D camera cinematography from a mandatory Three.js blocking pass with bespoke frame-by-frame vector illustration, authentic local voice acting, frame-accurate foley, and stutter-free delivery.

> **Companion Skills Orchestrated by This Pipeline:**
> - **Story, creative direction & safe-zone audits:** [instagram-reel-creator](../instagram-reel-creator/SKILL.md)
> - **Mandatory Phase 1 3D blocking pass:** [threejs-3d-graphics](../threejs-3d-graphics/SKILL.md)
> - **Dialogue acting, casting & phoneme lip-sync:** [cinematic-voice-acting](../cinematic-voice-acting/SKILL.md)
> - **Frame-accurate foley & masking checks:** [procedural-sfx](../procedural-sfx/SKILL.md)
>
> **Deep Reference Guides (read during the corresponding phase):**
> - **Art engine craft & all 4 style specs:** [references/art-engine-craft.md](./references/art-engine-craft.md)
> - **Kinematic rigging, anatomy, layering & QA checklist:** [references/animation-rig-and-qa.md](./references/animation-rig-and-qa.md)

---

## Core Laws (Read Before Writing Any Code)

1. **Always Build the 3D Blocking Pass First:** Never skip straight to flat 2D coding. Build a deterministic Three.js blocking pass (`@remotion/three`) first so every shot has true 3D camera motion (orbit, dolly, push-in, over-the-shoulder angles), receding vanishing lines, spatial depth, and limb foreshortening—and export the exact camera trajectories/landmarks to drive the SVG stage.
2. **Never Auto-Trace 3D Pixels:** Do **not** run pixel vectorizers, k-means quantizers, or Canny edge-tracers over 3D frames. The 3D render is intentionally low-poly blocking; tracing its pixels copies sphere joints, cylinder arms, helmet hair, and harsh CG shading instead of creating hand-drawn art.
3. **Never Discard 3D Perspective for Flat Coded 2D Puppets:** Do **not** throw away the 3D camera angles and staging to build stiff front-facing 2D scenes. Keep the 3D camera frustum, spatial layout, and timing while **re-illustrating every 12 fps frame as a standalone hand-drawn `.svg`**.
4. **Match Canonical Reference Craft on Pass 1:** Do **not** ship a "simplified geometric shapes" first draft (`<rect>`, `<circle>`, `<ellipse>` cutouts) expecting to polish later. Always inspect the target style's visual anchor in `resources/` and `scripts/code-art-style-samples/` first, and build a proper modular art kit (see [references/art-engine-craft.md](./references/art-engine-craft.md)) from the very first scene.
5. **Lock Audio Before Finalizing Character & Dialogue Frames:** Generate and audit voices (`cinematic-voice-acting`) and select the music cue before finalizing dialogue shots so pacing, emotional holds, and phoneme lip-sync match real audio durations.
6. **Verify Scene 1 Before Scaling & Never Rationalize Bugs:** Always render and inspect Scene 1 side-by-side against both the 3D reference and the style anchor before building the remaining scenes. During QA, inspect dense action strips across every complex motion; any flaw noticed is a failure to fix.

---

## The 4 Curated SVG Art Styles

Default to **`ink-watercolor`** unless the user requests another style. Always open the chosen anchor image with `Read` before writing any SVG code.

| Style ID | Status | Visual Anchor | Code Reference | Best For |
|---|---|---|---|---|
| **`ink-watercolor`** | **DEFAULT** | [style_01_ink_watercolor.png](./resources/style_01_ink_watercolor.png) | `scripts/code-art-style-samples/style_01_ink_watercolor.mjs` | Warm human stories, intimate drama, domestic/historical true stories (*Ernest & Celestine* feel) |
| **`charcoal-noir`** | Opt-in | [style_02_charcoal_noir.png](./resources/style_02_charcoal_noir.png) | `scripts/code-art-style-samples/style_02_charcoal_pen_sketch.mjs` | Suspense, mystery, rainy night dramas, emotional tension, dark historical tales |
| **`tv-cel`** | Opt-in | [style_03_tv_cel.png](./resources/style_03_tv_cel.png) | `scripts/code-art-style-samples/style_03_tv_cel_cartoon.mjs` | Expressive character acting, adventure, wonder, cozy sci-fi/fantasy (*Hilda / Gravity Falls* feel) |
| **`retro-upa`** | Opt-in | [style_04_retro_upa.png](./resources/style_04_retro_upa.png) | `scripts/code-art-style-samples/style_04_retro_upa_cartoon.mjs` | Punchy comedic stories, dilemmas, clever loopholes, mid-century/retro stories (*Saul Bass / Mary Blair* feel) |

Overview comparison sheet: [all_4_styles_sheet.png](./resources/all_4_styles_sheet.png).

---

## End-to-End Production Workflow

```text
Task Progress:
- [ ] Phase 0: Script story (instagram-reel-creator laws) + author shared timeline.ts (SHOTS, per-cut timestamps, frame-accurate BEATS)
- [ ] Phase 1: Build & render mandatory 3D blocking pass (threejs-3d-graphics) with clean hideOverlays mode; verify camera, staging & contact
- [ ] Phase 2: Generate & audit voices (cinematic-voice-acting), lock music cue, and map/synthesize frame-accurate foley SFX (procedural-sfx)
- [ ] Phase 3: Build modular 12 fps SVG art kit + Scene 1 first; rasterize via parallel Chrome CDP; verify Scene 1 side-by-side before scaling
- [ ] Phase 4: Build remaining scenes + render --test keyframes across all shots; audit art parity, anatomy, layering & physical continuity
- [ ] Phase 5: Rasterize all 12 fps frames, pack with scripts/pack-12fps-svg.sh, compose Remotion SVG film + overlays + audio
- [ ] Phase 6: Run full QA gate (layout, dense action strips, 1s contact sheets, audio loudness & action-to-SFX sync); fix every issue found
- [ ] Phase 7: Post-encode final MP4 via scripts/encode-delivery.sh (BT.709 yuv420p, 2s GOP, VBV cap, faststart), re-audit, write description
```

### Phase 0 — Story, Shared Timeline & Beat Sheet (`src/videos/<slug>/timeline.ts`)
1. Follow [instagram-reel-creator](../instagram-reel-creator/SKILL.md) for user-directed premise/scripting, high-retention storytelling craft, natural pacing suited to the piece, and clean caption/description hygiene.
2. Create ONE authoritative `src/videos/<slug>/timeline.ts` exported to the 3D scene, the SVG generator, and the Remotion composite:
   - **`SHOTS`**: Authoritative cut boundaries (`start`, `end`, `id`) aligned to exact 5-frame multiples (`f30 = frame12 * 2.5`). **Do NOT put decorative scene/chapter label badges (`"THE DEAL"`, `"JUMP #12"`, `"THE LOOPHOLE"`, etc.) at the top of the screen**—reserve the top safe zone for `<KaraokeCaptions placement="top" fontSize={48} />`. (Only display a strictly increasing story clock during silent/captionless beats when passing time is essential to the plot.)
   - **`BEATS`**: Explicit 30 fps frame numbers for every physical micro-action (footsteps, impacts, ignitions, latches, pickups, placements, knocks, dialogue onsets).

### Phase 1 — Mandatory 3D Blocking Pass (`src/videos/<slug>/`)
Always execute this phase first—even when remastering an existing 2D video that lacks a 3D reference:
1. Follow [threejs-3d-graphics](../threejs-3d-graphics/SKILL.md) (`<ThreeCanvas>`, deterministic `useCurrentFrame()`, `layout="none"` on `<Sequence>`).
2. Treat the 3D build as a **cinematography & staging lightbox** (clean low-poly silhouettes are fine; do not waste time on photoreal PBR textures), but enforce **real spatial physics**:
   - Purposeful 3D camera moves (dolly, orbit, push-in, over-the-shoulder, low/high angles) with clear vanishing lines and safe-zone framing.
   - True 2-bone arm IK and physical prop contact (nothing floating, teleporting, or clipping through furniture/bodies).
   - Structured `evaluateCamera(frame)` and world-space character/prop landmark coordinates that the SVG art kit can project directly into 2D screen space.
3. Expose a clean reference flag (e.g., `hideOverlays?: boolean` while keeping real 3D camera motion ON, `staticCamera={false}`) so reference renders are textless and capture full 3D camera motion.
4. Render the 3D blocking pass (`npx remotion render src/index.ts <Base3DComp> out/<Base3DComp>.mp4 --gl=angle`), generate a contact sheet, and verify camera angles, timing, and staging before starting SVG work.

### Phase 2 — Audio Direction: Voices, Music & Foley Timing
Lock real audio durations before illustrating dialogue shots:
1. **Voices & Lip-Sync:** For stories and character dialogue, follow [cinematic-voice-acting](../cinematic-voice-acting/SKILL.md) (`drama3` + `moss-design`/`firered-design`/`qwen3-design` for distinct ages/personas, `scripts/audit-voice-take.py --d1 --samsone` + `--pair-with` + `--spec`, 0% WER). For on-camera dialogue, read exact phoneme timings from the `--spec` spectrogram to drive an articulated viseme keyframe table `[tSec, open, width, round, teeth]`—never use a generic sine-wave oval.
2. **Music:** Select a fitting track from `public/trending_music/tracks.json` (run `python3 scripts/analyze-music.py --new-only` for new MP3s) or synthesize an original score (`scripts/generate-soundtrack.mjs`), and shape the ducking curve (`trimBefore`, speech ducking, emotional swells, clean outro fade).
3. **Frame-Accurate Foley (`procedural-sfx`):** Synthesize custom foley aligned to every frame in `BEATS` (`public/sfx/<slug>-svg-sfx.{wav,mp3}`). Every discrete stage of a physical action must have its own distinct sound (e.g., matchbox strike vs. candle 1 wick catch vs. candle 2 wick catch), verified against music masking.

### Phase 3 — Modular 12 fps SVG Art Engine & Scene-1-First Gate (`scripts/<slug>-svg/`)
Read [references/art-engine-craft.md](./references/art-engine-craft.md) and [references/animation-rig-and-qa.md](./references/animation-rig-and-qa.md) in full before writing code.
1. **Extract 12 fps 3D Reference Frames** (`f30 = Math.round(frame12 * 30 / 12)`) for Scene 1 (clean, overlay-free 3D render with real camera motion) and inspect a reference contact sheet to study perspective, foreshortening, and low-poly flaws to elevate.
2. **Author `scripts/<slug>-svg/art-kit.mjs`** (importing reusable primitives from `scripts/svg-film-kit/storybook-kit.mjs` & `scripts/code-art-style-samples/utils.mjs`):
   - Mirror the 3D camera projection (`makeCam`, `evaluateCamera(f30)`) so architecture, furniture, and character trajectories track the 3D reference with zero flat-2D drift.
   - Implement full style-faithful primitives (`paperKnockout`, multi-pass `wetWash` + feathered `wcSoft` glazes, variable-width calligraphic `inkRibbonPath`, overshot `inkBox`/`inkQuad` corners, warm `#FAF4E6` paper luminance + `#paperGrain` overlay, gentle 12 fps boil) and dedicated hand-drawn prop/character helpers—zero bare geometric cutouts.
3. **Author `scripts/<slug>-svg/render-all.mjs`** (using `parseRenderCliArgs` & `rasterizeSvgFrames` from `scripts/svg-film-kit/cdp-rasterizer.mjs`):
   - Emit standalone `.svg` files into `out/rotoscope-svg/<slug>/master/svg/frame_NNNN.svg`.
   - Rasterize at `1080×1920` via **parallel persistent headless Chrome CDP workers** (up to 8 workers) for exact SVG filter parity (`feDiffuseLighting`, `mix-blend-mode: multiply`).
   - Support `--test` (4 keyframes per shot), `--from <f12> --to <f12>` (fast single-shot iteration), `--frames <list>`, and `--resume`.
4. **Scene-1-First Verification Gate:** Rasterize Scene 1, build a side-by-side contact sheet (3D reference vs. hand-drawn SVG) plus a dense action strip, inspect with `Read`, and confirm reference-grade style parity and smooth motion before scaling to Shots 2..N.

### Phase 4 — Full Film Illustration & Kinematic Craft
1. Build remaining scene modules (`scripts/<slug>-svg/scenes-*.mjs`) using the shared `art-kit.mjs`, keeping proportions, garment continuity, articulated wrists/hands, grounded walks, front-to-back layering, pivoted hardware, and physical cause-and-effect consistent across every shot (full checklist in [references/animation-rig-and-qa.md](./references/animation-rig-and-qa.md)).
2. Run `--test` first (4 keyframes per shot across the entire film) and visually audit EVERY shot side-by-side against the canonical style anchor (`resources/style_0*.png`) before spending time rasterizing all 12 fps frames.

### Phase 5 — Pack 12 fps Track & Composite in Remotion (`src/videos/<slug>-svg/index.tsx`)
1. Rasterize all 12 fps frames (`frame_0000.png .. frame_NNNN.png`) into `out/rotoscope-svg/<slug>/master/png/` (never put hundreds of raw PNGs inside `public/`).
2. Pack the 12 fps PNG sequence into a crisp 30 fps-held intermediate video (using [scripts/pack-12fps-svg.sh](./scripts/pack-12fps-svg.sh) inside this skill directory, e.g., `.claude/skills/`, `.cursor/skills/`, or `.agents/skills/`):
   ```bash
   bash .claude/skills/hand-drawn-svg-film/scripts/pack-12fps-svg.sh \
     out/rotoscope-svg/<slug>/master/png \
     public/rotoscope/<slug>-story-12fps.mp4
   ```
3. Build `src/videos/<slug>-svg/index.tsx` and register `<CompositionId>Svg` wrapped in `withLayoutProbe` in `src/Root.tsx`:
   - Play the packed track using `<Video muted src={staticFile("rotoscope/<slug>-story-12fps.mp4")} />` from `@remotion/media` (never `<OffthreadVideo>`).
   - Layer subtle vignette/cut-dip transitions, **`<KaraokeCaptions placement="top" fontSize={48} />` in the top safe zone (`SAFE_ZONE_V`, never at the bottom and never competing with useless top scene-label badges)**, dialogue audio, foley SFX stem, and ducked music (`includeMusic` prop). Keep heads and key props framed cleanly below `y ≈ 330` so top captions stay unobstructed.

### Phase 6 — Mandatory Multi-Pass Visual, Motion & Audio QA
A film is **not** done until every check passes (details in [references/animation-rig-and-qa.md](./references/animation-rig-and-qa.md)):
1. **Dense Action-Strip QA:** Generate and inspect consecutive 12 fps strips for every complex interaction (walks, turns, grips, pickups/placements, hinged mechanisms, multi-step cause-and-effect, foreground limbs, close-up lip-sync mouths). Re-render affected ranges with `--from`/`--to` until clean.
2. **Pre-render Audio & Layout Checks:**
   - `python3 scripts/audit-layout.py src/videos/<slug>-svg/index.tsx`
   - `node scripts/audit-frames.mjs <CompositionId> --every 2 --to <lastStoryFrame>` (must exit `0`)
   - `node scripts/audit-audio.mjs <CompositionId> --pre`
3. **Render Raw Remotion Master:**
   ```bash
   npx remotion render src/index.ts <CompositionId> out/<CompositionId>_raw.mp4
   ```
4. **Full Visual & Action-to-SFX Sync Audit:**
   - `node scripts/contact-sheet.mjs --video out/<CompositionId>_raw.mp4 --every 1.0 --cols 6 --rows 3 --size 300` — inspect every sheet with `Read`.
   - Confirm that any animation choreography updated during QA still matches its foley SFX frame-accurately (patch & re-render if a visual micro-action was added or shifted).

### Phase 7 — Mandatory Playback-Safe Delivery Encode & Post Description
Animated `#paperGrain` SVG frames cause Remotion's raw H.264 output to emit deprecated full-range `yuvj420p`, `keyint=250` (8.3s GOP), and uncapped `12+ Mbps` bursts that **stall players every 2–3 seconds**.
1. **Always** run the delivery post-encode script ([scripts/encode-delivery.sh](./scripts/encode-delivery.sh) inside this skill directory) to produce the final `out/<CompositionId>.mp4` (and remove `_raw.mp4` once verified):
   ```bash
   bash .claude/skills/hand-drawn-svg-film/scripts/encode-delivery.sh \
     out/<CompositionId>_raw.mp4 \
     out/<CompositionId>.mp4
   ```
   This converts to universal TV-range BT.709 `yuv420p` (`High@L4.0`), 2-second keyframes (`-g 60 -keyint_min 30 -bf 2`), VBV-capped bitrate (`-maxrate 6M -bufsize 10M`), `192k 48 kHz AAC`, and `-movflags +faststart`, and verifies stream metadata via `ffprobe`.
2. **Final Audio Gate:** Run `node scripts/audit-audio.mjs --video out/<CompositionId>.mp4` — must exit `0` (`-16.0` to `-12.5 LUFS`, peak `<= -0.2 dBFS`, clean speech/music balance).
3. **Post Description:** Save the plain-text Instagram post description (with verified source links when citing real-world facts or stories, plus CTA and hashtags) to `out/descriptions/<CompositionId>.txt`.
