---
name: instagram-reel-creator
description: Master director skill to plan, script, voice, score, animate, audit, render, and caption code-generated 9:16 Instagram Reels in Remotion across any topic, format, and visual style the user wants (2D SVG, 3D Three.js, hand-drawn 12 fps SVG film, Manim, Lottie, or custom React motion graphics). Use whenever the user asks to make a new Instagram post, Reel, or video, or brainstorm video ideas.
---

# Master Instagram Reel Creator

Direct, voice, score, animate, render, visually audit, and caption high-retention, code-animated 9:16 Instagram Reels (`1080×1920`, `30 fps`) in Remotion. **The user is always in charge of the creative direction** — topic, genre, format, tone, target runtime, POV, visual medium, voice, and music.

---

## 1. User-Directed Creative Brief & General Storytelling Craft

### A. Follow the User's Direction First
- **Start from what the user wants:** Follow the user's requested topic, format, genre, tone, target length, POV, visual style, voice, and music. Never override their brief with a random format roll or rigid niche restrictions.
- **Any genre or format is welcome:** Educational explainers, math/science/Manim visualizations, coding/product demos, tutorials, data stories, comedy skits, quote/typography reels, dramatic narratives, true-story mini-docs, or interactive dilemmas/hypotheticals.
- **When the request is open-ended:** If the user says something broad like *"make a new Reel"* or *"give me some post ideas"* without choosing a topic or format, ask what kind of video they want or pitch a few varied concrete concepts for them to choose from. You can draw optional inspiration from the **5 example format archetypes** in [formats-and-archetypes.md](./formats-and-archetypes.md) (`pick-one-fate`, `unhinged-what-if`, `monkeys-paw-deal`, `fictional-story`, `true-story`) or propose any other format that fits.

### B. Universal High-Retention Craft Principles
Whether the Reel is a narrative story, an explainer, a dilemma, a tutorial, or a product promo, strong pacing and structure keep viewers watching:

1. **Commit to the User's Genre & Audience**:
   - Match voice, vocabulary, and energy directly to what the user is making. Keep entertainment stories visceral, human, and dramatic rather than slipping into an unrequested textbook lecture; keep explainers, tutorials, and demos crisp, concrete, and genuinely illuminating rather than padding them with contrived drama.
2. **Open Strong (`0–3s` Hook)**:
   - Start at the central question, visual surprise, conflict, or clear promise—skip dull throat-clearing.
3. **Continuous Causal Flow (No Disconnected Bullet Lists)**:
   - Connect every beat directly to what came before (`so -> but -> meanwhile -> therefore` for narratives, or a clear step-by-step build for explainers/demos) so each shot inherits the concrete state of the previous shot.
4. **Right-Sized Pacing for the Format**:
   - Let the user's target duration and content depth drive length: snappy `15–45s` for punchy hooks, promos, or quick tips; `45–90s` for focused explainers; `60–130s+` when a rich story earns the runway. Never artificially compress a deep story into a rushed montage, and never pad a punchy concept.
5. **Consistent POV & Internal Logic**:
   - Choose POV intentionally to match the piece (2nd-person `"you"` works naturally for hypotheticals, dilemmas, and tutorials; 1st-person `"I"` or named 3rd-person works naturally for original fiction, documentaries, and case studies). Keep premise rules consistent from start to finish and end cleanly on the payoff.
6. **Genre-Specific Tension (When Applicable)**:
   - When creating a **choice/deal dilemma**, front-load both the reward and the catch and keep the core tradeoff genuinely unsolved rather than erasing it with a trivial loophole.
   - When creating a **twist story or true-story mystery**, hold the reveal until the turn instead of spoiling the punchline in Shot 2, and plant early visual/verbal details that pay off later.
   - See [formats-and-archetypes.md](./formats-and-archetypes.md) for detailed craft notes on the 5 example archetypes.

---

## 2. Audio, Pacing & Music (User-Controlled)

1. **100% Local Offline Voices (`scripts/generate-voiceover.py`, Optional)**:
   - Skip voiceover completely if the user wants a music-only, silent, or text/visual-led Reel.
   - When generating voiceover, pick the preset explicitly via `--voice <preset>` (or per-line `"voice"` inside the script JSON; run `--list-voices` to view all options) to match the user's desired tone:
     - **Cinematic Voice Acting & Multi-Character Dialogue (`cinematic-voice-acting` skill):** `drama3` (Fish Audio Drama 3 35B MoE, auto voice-locked per speaker), `drama3-clone`, `drama3-elderly`, `drama3-daniel`, `moss-design` (MOSS-VoiceGenerator), `firered-design` (FireRedTTS3-Instruct + `acoustic_edit`), `qwen3-design` (Qwen3-TTS-1.7B-VoiceDesign). Run `scripts/audit-voice-take.py` for multi-judge QA and phoneme lip-sync on acted dialogue.
     - **Fast Narration & Explainers (Chatterbox TTS — zero API keys):** `guy` (American male), `female` (expressive female), `george` (British male), `genderless` (androgynous thriller/storyteller).
     - **Optional Additional Voices:** Ming-3.0 (`ming-guy`, `ming-george`, `ming-emma`, `ming-charlotte`, `ming-custom`, `ming-clone`) and fast CPU Kokoro (`kokoro-michael`, `kokoro-onyx`, `kokoro-george`).
     - *(Optional shorthand: `--archetype <id>` still maps example archetypes if you choose to use one.)*
   - Pace inter-line pauses naturally (`~0.50–0.65s` for stories, tighter for punchy shorts) and use Dual-Spelling `"pronunciations"` overrides whenever needed so `faster-whisper` + `espeak-ng --ipa` reports `✅ Pronunciation Audit PASSED`.

2. **Music, SFX & Mix Balance**:
   - Let the user's preference guide the soundtrack:
     - **Local Music Track (`public/trending_music/`):** Pick a fitting track (vocal or instrumental), check its entry/exit cues (`startSec`, `endSec`, `loopRecommended`) in `public/trending_music/tracks.json` (run `python3 scripts/analyze-music.py --new-only` for newly added MP3s, or `--preview` / `--verify` to lock a custom cue), and pass `trimBefore={Math.round(startSec * fps)}` (+ `trimAfter` / `loop` as needed) on `<Audio>`. Pair with an SFX-only stem (`node scripts/generate-soundtrack.mjs --music off`).
     - **Original Royalty-Free Score + SFX (`music-and-soundtrack` skill):** Synthesize a beat-synced stereo score + 23 pitched SFX directly via `node scripts/generate-soundtrack.mjs --slug <slug> --style <style>`.
     - **Custom Procedural Foley (`procedural-sfx` skill):** Synthesize and mix frame-accurate custom sound effects from Python (`numpy`/`scipy`).
     - **Music-Free / Native Instagram Audio:** Expose `includeMusic?: boolean` so a voiceover + SFX (or silent) cut can be exported for pairing with native Instagram music.
   - **Perceptual Mix Target:** Keep music clearly audible yet cleanly tucked beneath narration, let SFX punctuate cuts and physical impacts sharply, and master final stereo MP4s to `-14 LUFS` without clipping. Verify pre-render stem balance and the final MP4 with `node scripts/audit-audio.mjs` (pass `--no-music` if intentionally music-free).

---

## 3. Visual Rules: Medium Selection, Cinematography & Clarity

Choose the visual medium that best fits the user's request (defaulting to **2D SVG animation** when the user doesn't specify a style):
- **2D SVG Animation (`src/shared/what-if-engine/` + bespoke SVG sets/props, or `<ExpressiveCharacter />`)**: Flexible default for stories, explainers, dilemmas, character skits, and visual metaphors.
- **Deterministic Three.js 3D (`threejs-3d-graphics` skill)**: `<ThreeCanvas>` / `<Stage3D>`, frame-deterministic `useCurrentFrame()` transforms, `layout="none"` inside `<Sequence>`, rendered with `--gl=angle` / `--gl=swangle`.
- **Hand-Drawn 12 fps Illustrated SVG Film (`hand-drawn-svg-film` skill)**: Mandatory 3D blocking pass + Storybook Ink & Watercolor (or Charcoal Noir, Prestige TV Cel, Retro UPA) SVG frames rasterized via Chrome CDP.
- **Manim Community Edition (`manim-animation` skill)**: Equations, LaTeX `MathTex`, graphs, geometric proofs, vector fields, 3D surfaces, and 3Blue1Brown-style explainers rendered via `scripts/render-manim.py` into `<ManimClip />` (full-frame or transparent `.webm` overlays).
- **Lottie Motion Graphics (`text-to-lottie` skill)** or **Custom React/Remotion Motion Graphics (`remotion` skill)**: UI microinteractions, typography, logos, charts, lower thirds, and product promos.

### Craft & Kinetic Visual Principles
- **Camera-Led Staging Over Cramped Wide Frames:** Never squeeze an entire room, corridor, or multi-stop journey into the narrow portrait viewport just to keep everything visible at once. Build generous environments across the wider world stage and **pan, track, and push the camera (`camT` / 3D camera)** purposefully onto whichever subject, interaction, or clue carries the current beat.
- **Full-Envelope Background Coverage (No Exposed Edge Voids):** Whenever the camera pans, tracks, shakes, or zooms out, every continuous backdrop and surface (sky, horizon, walls, ceiling, floors, terrain, repeating environmental textures) must extend seamlessly beyond the full camera travel envelope and viewport margins so movement never reveals a blank gap or abruptly ending edge.
- **Premise-Driven Custom Craft (Avoid Stock Recycling):** Build custom environments, split-screens, animated X-ray/microscopic cutaways, live counters, data visuals, and bespoke props directly tailored to the user's video rather than forcing generic stock bedrooms/desks or recycling tired gags.
- **Animate Mechanisms Continuously (No Lazy Pop-In Blueprint Slides in Story Worlds):** In 2D/3D story and character scenes, never fall back to `<Schematic />`, `<SchBox />`, `<SchLabel />`, or flat PowerPoint-style slides where text boxes, arrows, and X/check symbols merely pop into place with minimal animation. Animate the real action, physical cutaway, or dynamic simulation continuously (and when the video specifically calls for mathematical/technical diagrams or data charts, use rich animated **Manim**, **Lottie**, or animated Remotion charts rather than static pop-in boxes).
- **Continuous Multi-Phase Shot Choreography:** Never hold an unchanged static wide frame while narration plays. Keep every shot visually alive through **Phase A -> Phase B internal progressions**, purposeful camera moves, physical action, and cutaways/close-ups that follow the connected beat.
- **Visual Literalness Rule:** Whenever narration names a concrete physical symptom, object, damage, or mechanism, cut to close-up and animate that exact subject directly rather than using generic distant particles or unchanged idle poses.
- **Setting-Matched Lighting & Palette:** Match time-of-day, lighting, and color palette directly to the video's mood and setting—freely using sunlit exteriors (`<DaySky />`), bright everyday interiors, golden hour (`<DuskSky />`), clean modern UI canvases, or moody night scenes (`<NightSky />`). Keep silhouettes and HUD crisp through clear figure-ground luminance contrast.
- **Clean Anatomy, Framing & Continuity:** Route badges/VFX clear of faces; size `<Face>` features comfortably on the head; favor 3/4 turns where both eyes read cleanly instead of ambiguous one-eyed profiles; ensure continuous collar/garment seams and complete structural geometry on vehicles/props; keep enclosed characters safely inside interior ceilings/walls; anchor characters dynamically (`walkAlong`, active reaction poses) rather than stiff standing idles.
- **Top Captions & Zero Useless Top Labels (CRITICAL):** **Never** put decorative scene/chapter label pills at the top of the screen (e.g., `"PART 1"`, `"SCENE 2"`, `"THE TWIST"`). Whenever the video has spoken narration/dialogue, reserve the top safe zone for **`<KaraokeCaptions placement="top" fontSize={48} />`** instead of the bottom so captions stay clear of Instagram's bottom UI/description overlay and leave the lower artwork unobstructed. Frame character heads and key focal props comfortably below `y ≈ 330` so top captions never cover faces.
- **Self-Sizing HUD & Output Discipline:** Use engine HUD components (`<ChoiceBadge />`, `<CountdownRing />`, `<HudCard />`, `<Toast />`, `<Tag />`, `<Gauge />`, `<CountUp />`, `<Dial />`) **outside `camT(...)`** inside `SAFE_ZONE_H` / `SAFE_ZONE_V` only when live telemetry/choices are genuinely needed (never as redundant top chapter labels), avoid em dashes (`—`) in on-screen/caption text by default unless requested, render to `out/<CompositionId>.mp4`, and save the ready-to-post plain-text Instagram description to `out/descriptions/<CompositionId>.txt` (matching the `.mp4` basename; include verified source link(s) whenever citing real-world facts or stories, and respect any CTA/emoji/hashtag style the user wants).

---

## 4. Mandatory Layout, Motion & Visual Audit Phase (Crucial!)

### Why a stills-only audit misses errors
A first cut can pass single-still checks and still ship visible bugs, because:
1. **One still per shot at the "fully revealed" frame never shows a transition.** Pose snaps (walk to stand, sit to walk), feet skating on a time-driven walk cycle, a prop teleporting from the wrong slot, a counter vanishing for one frame, and a HUD card popping are all invisible in any single frame.
2. **Contact sheets every 4 s** sample too sparsely on longer videos, so whole beats go unseen.
3. **`audit-layout.py` only reads the source code.** It never measures in-scene text (signs, labels inside `camT`) against the safe zone, never checks overlap or occlusion, and skips anything computed at runtime.
4. **Flaws that were noticed got rationalized** ("fine, they're backing away"; "acceptable") instead of fixed.

So the audit has five required layers. A video is not done until all five pass (skip any layer only when strictly inapplicable, e.g., `--no-music` on `audit-audio.mjs` for music-free cuts).

1. **Step 6a — Static source pass (`scripts/audit-layout.py`, seconds)**: `python3 scripts/audit-layout.py src/videos/<slug>/scenes/*.tsx` must exit `0`. It catches literal text crowding literal-width boxes and em dashes. It is not a layout pass on its own.
2. **Step 6b — Whole-video measured layout pass (`scripts/audit-frames.mjs`, ~20 s)**:
   ```bash
   node scripts/audit-frames.mjs <CompositionId> --every 2 --to <lastStoryFrame>
   ```
   - Renders every 2nd frame in the real browser with `src/shared/components/LayoutProbe.tsx` enabled. Every composition must be registered as `component={withLayoutProbe(MyVideo)}` in `Root.tsx`. It measures every visible SVG `<text>` after camera, transforms, and clips: **outside-safe-zone / cut-off-by-frame**, **text-overlaps-text**, **hidden-under-shape** (an opaque shape drawn on top), **spills-out-of-box**, and **text-too-small** (< 34 px).
   - It **must exit `0`**. Any problem that stays still for ≥ 8 frames fails. In-motion warnings (entrances, exits, pop-ins, stamp slams, card swaps) are fine only if intentional; verify them in a strip.
   - Fix the layout, never the probe. Move signs and labels inside the margins at every zoom the shot reaches, keep HUD rows clear of scene text, and don't mount hidden text until it comes into view. `data-audit-ignore` is only for deliberate decoration (a scan band), never for silencing a real collision.
3. **Step 6c — Motion continuity pass on the rendered MP4 (`scripts/motion-audit.mjs`, ~30 s)**:
   ```bash
   node scripts/motion-audit.mjs --video out/<CompositionId>.mp4 --meta public/voiceover/<slug>.meta.json \
     --to <lastStoryFrame> --at <every hand-off frame, comma separated>
   ```
   - Compares every pair of consecutive frames tile by tile and flags **jumps**: tiles that change abruptly in one frame while barely changing around them (snaps, teleports, layer pops, vanishes). Writes labelled frame strips to `out/audit/motion/<Id>-sheet-N.png`.
   - **`--at` is mandatory when state switches exist:** list every `t < X ? A : B` that changes motion mode, every `handOff`, prop pick-up/hand-off/landing, layer change, and HUD/card swap. Read every sheet, classify each jump as an intended punch or a bug, fix the bugs, re-render, and re-run until only intended punches remain.
4. **Step 6d — Per-shot stills + 1-second contact sheets (`Read`)**: render a still at each shot's fully revealed frame plus `node scripts/contact-sheet.mjs --video out/<CompositionId>.mp4 --every 1.0 --cols 6 --rows 3 --size 300`, and judge each frame against an explicit pass/fail list. **Any item noticed is a fail to fix, not a judgment call**:
   - **Box fit & no overlap:** words sit inside their borders with margin; badges, rings, HUD cards, and props never collide (2x crops via `python3 scripts/audit-layout.py --crop-boxes in.png out.png`).
   - **Scene accuracy & freshness:** each shot shows exactly what the script/concept calls for, with fresh custom visuals tailored to the video.
   - **No lazy blueprint pop-in slides in story worlds (AUTO-FAIL):** if a narrative/character shot breaks into a `<Schematic />` / `<SchBox />` slide where text boxes, arrows, or X/check icons merely pop in with minimal motion, rebuild it as a living animated scene, cutaway, or dedicated Manim/chart animation.
   - **Composition & Full-Frame Pan Coverage:** no background character or counter parked behind a foreground head; nothing important parked in the outer 10% (entering and exiting is fine); every panned or zoomed frame stays comfortably spacious on the active subject with continuous walls, floors, and skies filling every exposed edge.
   - **Spatial, enclosure & anatomy sanity:** props rest cleanly on horizontal surfaces at the ground plane, standing feet use natural outward splay (`legL: { a: -8, b: 0 }, legR: { a: 8, b: 0 }`), held props bind via `toWorld(pose, joints(pose).armR.end)`, characters inside enclosures stay cleanly beneath ceilings/walls (`<clipPath>` containment), garment/neck/hair silhouettes connect seamlessly without orphaned artifacts, opposing head-vs-torso contortions are avoided, and contrast remains mobile-clear. In 3D, nothing interpenetrates or clips the camera.

5. **Step 6e — Audio mix & loudness audit (`scripts/audit-audio.mjs`, ~3 s)**:
   - Before rendering, run `node scripts/audit-audio.mjs <CompositionId> --pre` to verify your `index.tsx` `volume` / `interpolate(...)` curve across every 15s window (`dLUFS` in `[-11.8, -5.0] dB` and `500–2500 Hz` midrange in `[-15.0, 0.0] dB` relative to stereo-adjusted VO—accounting for mono VO's `+3 dB` stereo sum).
   - On the rendered MP4, run `node scripts/audit-audio.mjs --video out/<CompositionId>.mp4` (or add `--no-music` for intentionally music-free cuts). It **must exit `0`**, confirming `-16.0` to `-12.5 LUFS` overall, peak `<= -0.2 dBFS` (zero clipping), audible speech-gap floor (`-13.5` to `-7.5 dB` vs mix), outro music level (`-9.5` to `-1.5 dB` vs mix), and balanced 15s stem windows.

### Animation continuity rules (write them into the code, then prove them with 6c)
- **No one-frame motion-mode switches.** Going from a walk cycle to standing, seated to standing, standing to walking, or a forward walk to a backward walk must blend over 6–10 frames with `handOff(t, t0, fromFn, toFn, 8)` / `mixPose(a, b, k)` from the engine (`src/shared/what-if-engine/motion.ts`).
- **Walk cycles follow distance, never time.** Use `walkAlong(x0, x1, u, ground, scale)`: the leg phase is distance ÷ (`STRIDE_PER_RAD` 42 × scale). A time-driven phase on a slow move makes the legs pedal in place while the feet skate. **Any change of x on a standing pose is sliding feet**: make the character walk.
- **Turns ease through front view:** blend `yaw` from -1 to 1 through 0 (a `handOff` does it). Never flip `facing` in one frame while visible.
- **Props keep continuity, contact & real action:** moved or placed props maintain physical hand contact through pickup and release (no floating/flying across reach gaps), preserve object permanence and smooth rotations (no mid-gesture spawns or 1-frame angle snaps), visibly update their source/target states, and show tangible multi-stage change plus clear material/silhouette cues during physical actions rather than miming over static shapes.
- **Physically accurate layering, full anatomy & perspective framing:** keep front-to-back draw order consistent across garments (sleeves, tucked clothing), container contents, furniture, and foreground objects; never omit legs behind offset or translucent furniture; and anchor close foreground or over-the-shoulder limbs to the frame edge with natural foreshortening rather than flat side-edge stubs.
- **Seamless joints, stable bends & cohesive posture:** keep shoulder, elbow, and garment silhouettes continuous without seam gaps, overlapping strokes, or sudden joint-bend flips; avoid awkward limb-through-body/prop contortions; and lean torso, waist, and hips cohesively so the body never shears apart.
- **Changing values transition; they never blink:** digits roll odometer-style, cards swap with the engine's `HudSwap` (the old shrinks out, then the new springs in), and nothing restarts a scale-from-0 pop on an element that's already on screen.
- **Head, hair, and facial feature registration:** character hair caps stay anchored to the cranium (`cx = 0, cy = HEAD.y, r = 58`) across all head turns (`yaw`) without translating off the skull circle; back-hair renders behind the head circle, `<Face>` renders on the mid/lower face below the hairline, and front hair/bangs render above `<Face>` while staying above the eyebrows so facial features never draw on top of hair.

Only after 6a–6e all pass, render the final `out/<CompositionId>.mp4` (add `--gl=angle` for 3D videos), re-run 6c and 6e on that final file, write its Instagram post description to `out/descriptions/<CompositionId>.txt`, and deliver.

---

## 5. End-to-End Production Workflow

```
Task Progress:
- [ ] Step 1: Confirm the user's creative brief (topic, format/genre, visual medium, target duration, tone, POV, voice & music preferences; only propose ideas or reference the 5 example archetypes in formats-and-archetypes.md if the user asks for brainstorming)
- [ ] Step 2: Script a cohesive, well-paced beat sheet matching the user's genre and target runtime — opening with an immediate 0–3s hook, continuous causal progression, consistent POV, and an earned payoff
- [ ] Step 3: (If narrated/voiced) Run `python3 scripts/generate-voiceover.py --slug <slug> --voice <preset> --script <scratch>/<slug>-script.json` & verify `✅ Pronunciation Audit PASSED` (plus `scripts/audit-voice-take.py` for acted character dialogue)
- [ ] Step 4: Choose audio/music direction — local track (`public/trending_music/tracks.json`, `scripts/analyze-music.py --new-only` for new MP3s, `trimBefore` + `--music off` SFX stem), synthesized original score (`scripts/generate-soundtrack.mjs`), custom `procedural-sfx`, or music-free (`includeMusic={false}`) — and verify with `node scripts/audit-audio.mjs <CompositionId> --pre`
- [ ] Step 5: Build the composition in `src/videos/<slug>/` using the chosen visual medium (2D SVG, Three.js 3D, 12 fps hand-drawn SVG, Manim, Lottie, or custom Remotion motion graphics), register in `src/Root.tsx` via `withLayoutProbe`, and follow all safe-zone and animation continuity rules
- [ ] Step 6: 6a audit-layout.py -> 6b audit-frames.mjs (must exit 0) -> render -> 6c motion-audit.mjs with --at every hand-off frame (read every sheet) -> 6d per-shot stills + 1 s contact sheets with the pass/fail list -> 6e audit-audio.mjs (must exit 0); fix everything found and repeat
- [ ] Step 7: Render final MP4 to `out/<CompositionId>.mp4` (`--gl=angle` if 3D), re-run 6c and 6e on it, write the plain-text Instagram post description (with verified source link(s) when citing real-world facts/stories) to `out/descriptions/<CompositionId>.txt` (matching the MP4 basename), and deliver both
```
