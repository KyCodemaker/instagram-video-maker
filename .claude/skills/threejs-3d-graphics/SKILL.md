---
name: threejs-3d-graphics
description: Build deterministic 3D scenes, procedural 3D cartoon characters and props (Zack D. Films style), 3D simulations, bar races, and WebGL visual effects in Remotion using @remotion/three, Three.js, and React Three Fiber. Use whenever the user asks for a 3D animated video/post/Reel, or whenever a video uses 3D graphics, 3D simulations, 3D objects, or ThreeCanvas (videos are 2D by default unless 3D is requested).
---

# Three.js & 3D Graphics for Remotion Videos

Create frame-deterministic 3D scenes inside Remotion (`1080×1920`, `30 fps`) using `@remotion/three`, `three`, `@react-three/fiber`, and `@react-three/drei`.

## Master Reel Rules Apply to Every 3D Post (`../instagram-reel-creator/SKILL.md`)

Whenever you are creating a 3D Instagram Reel / post, **you MUST also read and follow [../instagram-reel-creator/SKILL.md](../instagram-reel-creator/SKILL.md)** so the 3D video obeys every rule for what makes a great video:
- **Storytelling & Format**: Follow the user's creative brief (topic, genre, format, target duration, tone, and POV) and the universal high-retention craft principles in `../instagram-reel-creator/SKILL.md` (with the 5 example archetypes in `../instagram-reel-creator/formats-and-archetypes.md` available as optional inspiration if the user asks for ideas).
- **Audio Pipeline**: When narrated/voiced, use `scripts/generate-voiceover.py --voice <preset>` (e.g., `drama3` via `cinematic-voice-acting` for expressive storytelling/dialogue, Chatterbox `guy` / `female` / `george` / `genderless` for fast narration & explainers, or optional `ming-*` / `kokoro-*` presets) with `✅ Pronunciation Audit PASSED`; pair with a fitting music track from `public/trending_music/` (calibrating `volume` + `trimBefore` to the track's dynamics + `--music off` SFX stem), a synthesized original score (`node scripts/generate-soundtrack.mjs`), custom `procedural-sfx`, or a music-free cut (`includeMusic={false}`).
- **Safe Zones, Camera Panning, Dark Lighting, Living Cutaways & Enclosure Containment**: Obey the 10% safe zones (`SAFE_ZONE_H = 108`, `SAFE_ZONE_V = 192`), stage wide environments and pan/dolly the camera cleanly onto active focal subjects instead of cramping whole scenes into one static portrait view, ensure skies, walls, floors, and terrain cover every camera angle without exposing blank edges, **never drop into demonstration-style 2D word/symbol pop-in slides or blueprint diagrams** (`<Schematic />`, `<SchBox />`, popping arrows/X marks — animate scientific/rule explanations directly in the living 3D world or as an animated 3D cutaway/simulation), render crisp 2D self-sizing SVG/HTML live telemetry when genuinely needed (never useless decorative scene/chapter labels at the top) and `<KaraokeCaptions placement="top" fontSize={48} />` in the top safe zone on top of `<ThreeCanvas>` when voiced, keeping subjects framed below `y ≈ 330`, ensure dark/night/underwater scenes use fill/rim light so subjects stay legible on mobile without losing mood, keep interior characters/objects contained cleanly inside rooms/hulls/vessels with proper headroom, and avoid em dashes (`—`) in captions by default.
- **Headless WebGL Rendering, Visual Audit & Post Description**: Run `python3 scripts/audit-layout.py`, render per-shot stills and the final MP4 with `--gl=angle` (or `--gl=swangle` if headless GPU context fails), inspect stills + contact sheets (`node scripts/contact-sheet.mjs`) with `Read`, and write the plain-text Instagram post description to `out/descriptions/<CompositionId>.txt` alongside `out/<CompositionId>.mp4`.

## Critical Remotion + Three.js Rules

1. **Always use `<ThreeCanvas width={width} height={height}>` from `@remotion/three`** (or use our drop-in `<Stage3D>` wrapper from `src/shared/components/Stage3D.tsx`).
2. **NEVER use `useFrame()` from `@react-three/fiber`**. Every rotation, position, camera move, and shader uniform MUST be a pure function of Remotion's `useCurrentFrame()`.
3. **Never render small readable text as 3D geometry** (`boxGeometry` or extruded meshes look blurry/unreadable on mobile). Render 3D objects in `<ThreeCanvas>` as the stage/simulation, and layer crisp HTML/SVG UI and `<KaraokeCaptions>` on top in `<AbsoluteFill>`!
4. **Inside `<ThreeCanvas>`, any `<Sequence>` MUST set `layout="none"`**:
   ```tsx
   <Sequence from={60} durationInFrames={120} layout="none">
     <My3DMesh />
   </Sequence>
   ```

## Drop-In `<Stage3D>` Wrapper (`src/shared/components/Stage3D.tsx`)

For instant studio lighting (key, fill, rim, point lights), reflective floor, deterministic floating particles, and smooth camera orbit/push-in:

```tsx
import { Stage3D } from "../../shared/components/Stage3D";

<Stage3D
  background="linear-gradient(160deg, #0f172a 0%, #1e1b4b 50%, #311042 100%)"
  cameraDistance={6.2}
  cameraHeight={0.9}
>
  {/* Put your 3D meshes, characters, physics objects, or 3D bars here */}
</Stage3D>
```

## High-Engagement 3D Video Patterns

1. **Zack D. Films Style 3D Cartoon "What If" Simulations**:
   - Poseable 3D cartoon humans made from `LatheGeometry` torsos, `CapsuleGeometry` limbs, and `SphereGeometry` heads with animated jaws (`setMouth(0..1)`), brows, and 2-bone arm IK.
   - Slow-motion projectile/impact moments with camera shake, glowing particle sparks, and an expanding red force-ripple ring (`TorusGeometry` scaling up while fading opacity).
   - See [references/zach-d-films-3d-explainer.md](references/zach-d-films-3d-explainer.md), [references/human-3d-rig.js](references/human-3d-rig.js), and [references/props-3d.js](references/props-3d.js).
2. **3D Comparison / Tier Tower / Bar Race**:
   - 3D glossy cylinders or rounded pillars growing upward via `spring()` while the camera dollies up to reveal an absurdly tall final pillar towering over the others.
3. **3D Mystery Object / Collectible / Talking Object**:
   - Procedural 3D objects (e.g., a 3D glowing hourglass, a 3D trophy, a 3D bomb with a burning spark fuse, a 3D brain or dice) rotating and reacting to narration beats.

## Detailed Three.js Reference Library

Read only the specific reference file needed for your scene:
- [references/threejs-react-three-fiber.md](references/threejs-react-three-fiber.md) — React Three Fiber 9 & `@react-three/drei` helpers
- [references/threejs-fundamentals.md](references/threejs-fundamentals.md) — Scene graph, cameras, transforms, coordinate math
- [references/threejs-geometry.md](references/threejs-geometry.md) — Built-in geometries, `LatheGeometry`, `ExtrudeGeometry`, `InstancedMesh`, points
- [references/threejs-materials.md](references/threejs-materials.md) — `meshStandardMaterial`, `meshPhysicalMaterial` (clearcoat, transmission/glass), `meshToonMaterial`
- [references/threejs-lighting.md](references/threejs-lighting.md) — Studio 3-point lighting, shadows, environment lighting
- [references/threejs-animation.md](references/threejs-animation.md) — Keyframes, morph targets, skeletal rigs
- [references/threejs-shaders.md](references/threejs-shaders.md) — Custom GLSL `ShaderMaterial` (remember: pass `uTime = frame / fps` from `useCurrentFrame()`)
- [references/threejs-postprocessing.md](references/threejs-postprocessing.md) — Bloom, vignette, depth of field
- [references/zach-d-films-3d-explainer.md](references/zach-d-films-3d-explainer.md) — 3D cartoon explainer shot grammar & [references/human-3d-rig.js](references/human-3d-rig.js) / [references/props-3d.js](references/props-3d.js)
