# Remotion Code Patterns, Self-Sizing Boxes & Layout Audit

All Instagram Reels live under `src/videos/<kebab-slug>/` and are registered in `src/Root.tsx`. Choose whichever visual medium fits the user's request—2D SVG animation (`src/shared/what-if-engine/` or `<ExpressiveCharacter />`), 3D Three.js (`@remotion/three` / `<Stage3D>`), hand-drawn 12 fps SVG film, Manim (`<ManimClip />`), Lottie, or custom React/Remotion motion graphics. All videos follow the safe-zone, self-sizing HUD, caption, and audit rules below.

---

## 1. Safe Zones, Self-Sizing Boxes & Cognitive Load Budget

Every scene must obey the safe zone rules (`.agents/rules/instagram-mobile-video.md`, `.cursor/rules/instagram-mobile-video.mdc`, or `.claude/rules/instagram-mobile-video.md`):

- **Canvas**: `1080 × 1920`, `30 fps` (`WIDTH`, `HEIGHT`, `FPS` from `src/constants.ts`).
- **Safe Zones (10% margins)**:
  - Horizontal: `SAFE_ZONE_H = 108` (`x: 108..972`, usable width `864px`).
  - Vertical: `SAFE_ZONE_V = 192` (`y: 192..1728`, usable height `1536px`).
  - In `ShotFrame` (`viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice"`), un-zoomed 9:16 screen width is `607.5` SVG units (`x: 656.25..1263.75`) and the 10% safe width is **`486` SVG units (`x: 717..1203`)**.
  - Inside `camT(960, cy, zoom)`, safe width is **`486 / zoom` SVG units** (e.g. at `zoom = 1.22`, max box width is `398` SVG units).
- **Never Let Text Spill Out of Its Box**:
  - Prefer `<ChoiceBadge />`, `<CountdownRing />`, `<HudCard />`, `<Toast />`, `<Tag />`, `<Gauge />`, `<CountUp />`, and `<Dial />` from `src/shared/what-if-engine/`. Every one of those components calls `fitText(...)` to automatically clamp font size and letter spacing or expand its `<rect>` width so text is mathematically guaranteed to fit inside its box with generous padding.
  - **Avoid lazy `<Schematic />`, `<SchBox />`, or `<SchLabel />` blueprint slides in narrative/character scenes** (static grid slides with popping text boxes, arrows, or X/check icons and minimal motion). Animate the living world, character action, or organic cutaway directly instead (or use Manim / Lottie / animated charts when a video specifically calls for equations or data graphics).
  - If you ever draw a custom `<rect>` + `<text>` / `<CountUp>` group, always pass `maxWidth={rectWidth - 48}` to `<CountUp />` or size the `<rect>` using `fitText(...)`, and verify with `python3 scripts/audit-layout.py`.
- **Safe-Zone Coordinates for Choice / Option Lineups**:
  - In an un-zoomed `ShotFrame`, the 9:16 10% horizontal safe zone spans **`x = 717..1203` (`486` SVG units wide, centered at `x = 960`)**.
  - Lay out `2` choices either stacked vertically around `x = 960` (`y ~ 390` and `y ~ 630`) or side-by-side (`x = 838`, `x = 1082`, `<ChoiceBadge maxW={220} />`), or stack `3` compact bays (`PX = 717, PW = 486`) when a 3-way split fits better. Pace `<CountdownRing framesPerStep={...} />` snappily so timers drive urgency instead of dead air.

---

## 2. Prop Grounding, Bespoke Set Design & Hand Attachment Rules

- **Premise-Driven Custom Craft & Spacious Camera Staging Across Videos**:
  - Build **custom SVG environments, multi-panel split-screens, living animated X-ray/microscopic cutaways, creatures, data visuals, or contraptions** tailored to each beat—using stock room sets (`<Bedroom />`, `<Study />`, etc.) only when a beat genuinely belongs there, never recycling generic props or stock poses out of laziness.
  - **Pan & Frame Instead of Cramming:** In `ShotFrame` (`1920×1080` sliced to `1080×1920`), only ~`607.5 / zoom` SVG units appear horizontally at once—so do not pack an entire room, house, or journey into one narrow viewport column. Spread locations and story stations out naturally across world coordinates and pan/push `camT(cx, cy, zoom)` smoothly to keep the active subject cleanly framed with breathing room.
  - **Extend Backgrounds Beyond Every Pan & Zoom:** Whenever `camT` pans, shakes, or zooms out, ensure every continuous layer (sky, horizon, ceiling, back walls, floor slabs, ground terrain, repeating tiles/scenery) spans well past `min(cx) - 400` to `max(cx) + 400` and full vertical frame bounds above the top HUD and below the bottom margin—never letting a room wall or floor cut off abruptly to reveal a blank void.
- **Attaching Held Props to Character Hands**:
  - Never hardcode floating world `(x, y)` coordinates for an object a character is holding! When the character raises or moves their arm via `poseAt`, a hardcoded prop will float next to their elbow.
  - Always compute the exact world position of the character's hand using `joints(pose)` and `toWorld(pose, pt)`:
    ```tsx
    const rHand = toWorld(pose, joints(pose).armR.end);
    <Cookie x={rHand.x} y={rHand.y - 4} s={0.95} />
    ```
- **Grounding Floor & Surface Props, Mechanical Diagrams & Character Stance**:
  - **Real-World Prop Placement**: Place props only on logical horizontal surfaces (shelves, tables, desks, kitchen islands, shopping carts). **Never place stacks of cups, food, or small props on stair treads (`<Stairwell />`)**.
  - **Unified Floor Plane**: Background furniture legs (shelving racks, tables, chairs) must terminate at the **exact same floor `y` coordinate** as the character's feet (`pose.y + 140 * pose.scale`) so furniture never looks like it is floating on a higher step behind the character.
  - **Standing Leg Stance & Locomotion**: In `rig.tsx`, `basePose` sets `legL: { a: 5, b: 0 }, legR: { a: -5, b: 0 }`, which angles both legs inward toward `x = 0` (crossed ankles) in front view. Always pass `legL: { a: -8, b: 0 }, legR: { a: 8, b: 0 }` on front-facing standing characters whose feet are visible. Avoid overriding `armL`/`armR` inside `walkPose` on stairs (`hipGround`), which causes awkward robotic walking; prefer grounded `poseAt` reactions while props pop in on shelves/tables.
  - **Enclosure Containment & Cutaway Realism**: Whenever characters or props sit *inside* an enclosed structure (ship hull, cabin, bunker, elevator, vehicle cutaway), verify interior ceiling clearance mathematically (`pose.y + (HEAD.y - HEAD.r) * pose.scale > ceilY` with visible headroom) and apply an interior `<clipPath>` plus recognizable outer walls/beams so nothing ever protrudes outside exterior hull or roof geometry.
  - **Setting-Matched Time of Day, Lighting & Figure-Ground Contrast:** Choose the lighting register that fits each scene's real setting and tone—whether crisp daylight (`DAY` / `<DaySky />` / `<Clouds />`), warm sunlit interiors, twilight dusk (`<DuskSky />`), clean modern graphics, or night (`<NightSky />`). Maintain strong foreground-to-background contrast across every lighting level.
  - **Mechanical & Structural Completeness:** Every physical contraption, vehicle, or metaphor must render all load-bearing and connecting geometry at matching coordinates (e.g., beams -> chains -> pans on scales; frames, wheels, and ground contact points on vehicles)—never floating fragments.

---

## 3. Verification & Visual Audit Checklist

1. **Voiceover & Pronunciation QA (when voiced)**:
   - `python3 scripts/generate-voiceover.py --slug <slug> --voice <preset> --script /tmp/<slug>-script.json`
   - Runs 100% locally offline across `audio.cpp` (`drama3`, `moss-design`, `firered-design`, `qwen3-design`), Chatterbox (`guy`, `female`, `george`, `genderless`), Ming-3.0 (`ming-*`), and Kokoro (`kokoro-*`), and must output `✅ Pronunciation Audit PASSED`.
2. **Deterministic Box-Overflow & Safe-Zone Audit**:
   - `python3 scripts/audit-layout.py src/videos/<slug>/scenes/*.tsx`
   - Must output `✅ Layout Audit PASSED` with zero text-box overflows and zero em dashes.
3. **Whole-Video Measured Layout & Per-Shot Still Audit (`audit-frames.mjs` + `npx remotion still` + `--crop-boxes` + `Read`)**:
   - Run `node scripts/audit-frames.mjs <PascalName> --every 2` (must exit `0`).
   - Render a still for each shot at the frame where all text/counters/tags are 100% revealed.
   - For shots with HUD cards, telemetry pills, or gauges, run `python3 scripts/audit-layout.py --crop-boxes /tmp/shot.png /tmp/shot_zoom.png` and inspect with `Read` to visually confirm generous padding inside every box.
4. **Audio Mix & Loudness Audit (`scripts/audit-audio.mjs`)**:
   - Pre-render stem check: `node scripts/audit-audio.mjs <CompositionId> --pre`
   - Post-render MP4 check: `node scripts/audit-audio.mjs --video out/<PascalName>.mp4` (add `--no-music` if intentionally music-free)
   - Must output `✅ Audio Audit PASSED` (verifying `-16.0` to `-12.5 LUFS`, `< -0.2 dBFS` peak headroom, and balanced music-to-VO & `500–2500 Hz` midrange levels across all 15s windows).
5. **Final Render, Contact Sheets & Instagram Post Description**:
   - `npx remotion render src/index.ts <PascalName> out/<PascalName>.mp4` -> Renders `out/<PascalName>.mp4`.
   - `node scripts/contact-sheet.mjs --video out/<PascalName>.mp4 --every 1.0 --cols 6 --rows 3 --size 300` -> Generates contact sheets in `out/sheets/`.
   - Inspect every contact sheet with `Read` to confirm the final rendered MP4 is free of visual errors.
   - Write the plain-text Instagram post description (including verified source link(s) whenever citing real-world facts or stories, plus the user's preferred CTA and hashtags) to `out/descriptions/<PascalName>.txt` matching the `.mp4` filename.
