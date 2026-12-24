# Instagram Video Maker Workspace (`AGENTS.md`)

This workspace is a general-purpose AI-agent studio for creating code-animated 9:16 Instagram Reels (`1080×1920`, `30 fps`) in Remotion across any topic, genre, tone, and visual style the user wants — including 2D SVG animation (default when unspecified), Three.js 3D graphics, hand-drawn 12 fps illustrated SVG films, Manim mathematical/scientific animations, Lottie motion graphics, and custom React/Remotion motion design.

It is configured to work seamlessly across **Antigravity IDE**, **Cursor**, and **Claude Code** (`CLAUDE.md` imports `AGENTS.md`, `GEMINI.md` symlinks to `AGENTS.md`).

---

## 1. Core Guidelines & Video Specifications

- **User-Directed Creative Control**:
  - Whoever uses this repo is in charge of the premise, format, genre, target length, tone, POV, visual medium, voice, and music. Always follow the user's creative brief rather than forcing a preset format or niche.
- **Format**: Vertical video, `1080×1920` (9:16 portrait), `30 fps`.
- **Constants**: Import `WIDTH`, `HEIGHT`, `FPS`, `SAFE_ZONE_H`, and `SAFE_ZONE_V` from `src/constants.ts`.
- **Safe Zones (10% Margins)**:
  - Horizontal: `SAFE_ZONE_H = 108px` (content sits between `x = 108` and `x = 972`).
  - Vertical: `SAFE_ZONE_V = 192px` (content sits between `y = 192` and `y = 1728`).
  - Never place text, HUD, or interactive options in the outer 10% margins.
- **Top Captions & No Useless Top Labels**:
  - **Never** put decorative chapter/scene label pills at the top of the screen (e.g., `"PART 1"`, `"SCENE 2"`, `"THE TWIST"`).
  - Whenever a video has voiceover or dialogue, place `<KaraokeCaptions placement="top" fontSize={48} />` in the **top safe zone** (`SAFE_ZONE_V`, `y ≈ 208–308`) instead of the bottom so captions stay completely clear of Instagram's bottom UI/description overlay and leave the lower artwork unobstructed. Keep character heads and key props framed comfortably below `y = 330`.
- **Typography & Visual Hierarchy**:
  - Secondary/helper text (labels, hints, subtitles, "OR"): exactly **36px**.
  - Primary text (titles, options, questions, quotes, hero numbers): **48px+** (minimum **40px**).
  - Less important text must always be strictly smaller than important text nearby.
- **Audio Standards**:
  - Mastered at `-14 LUFS` stereo.
  - Automatic voiceover ducking (`-3.5 dB` to `-10 dB` under narration with `2.2 kHz` EQ carving).

---

## 2. Available Skills & Customizations

Customizations are mirrored under `.agents/` (Antigravity), `.cursor/` (Cursor), and `.claude/` (Claude Code — also invocable via `/<skill-name>`):

- **`instagram-reel-creator`** (`skills/instagram-reel-creator/SKILL.md`):
  Master director skill for planning, scripting, voicing, scoring, animating, auditing, and rendering any 9:16 Instagram Reel from the user's brief (with 5 example archetypes included as optional inspiration).
- **`remotion`** (`skills/remotion/SKILL.md`):
  Remotion best practices, transitions, audio visualization, subtitles, and FFmpeg helpers.
- **`threejs-3d-graphics`** (`skills/threejs-3d-graphics/SKILL.md`):
  Deterministic 3D scenes, procedural 3D characters, props, and simulations using `@remotion/three`.
- **`music-and-soundtrack`** (`skills/music-and-soundtrack/SKILL.md`):
  Synthesizes complete stereo scores and 23 frame-accurate sound effects.
- **`character-and-story-animation`** (`skills/character-and-story-animation/SKILL.md`):
  Lip-synced 2D cartoon characters, stick figure explainers, and contact-sheet QA loops.
- **`procedural-sfx`** (`skills/procedural-sfx/SKILL.md`):
  Frame-accurate procedural sound effect synthesis and mixing via Python (numpy/scipy).
- **`text-to-lottie`** (`skills/text-to-lottie/SKILL.md`):
  Production-ready Lottie JSON animation authoring and Skia Skottie playback.
- **`hand-drawn-svg-film`** (`skills/hand-drawn-svg-film/SKILL.md`):
  Master end-to-end director skill for hand-drawn 12 fps illustrated SVG animated films and Reels: shared `timeline.ts` beat sheet, mandatory Three.js 3D blocking pass first (camera angles, perspective, foreshortening), modular standalone SVG art engine (`scripts/svg-film-kit/storybook-kit.mjs` — Storybook Ink & Watercolor default, plus Charcoal Noir, Prestige TV Cel, and 1950s Retro UPA), parallel headless Chrome CDP rasterization (`scripts/svg-film-kit/cdp-rasterizer.mjs`), `cinematic-voice-acting` + phoneme lip-sync, `procedural-sfx` foley sync, Remotion compositing, dense action-strip QA, and universal BT.709 `yuv420p` delivery encoding.
- **`cinematic-voice-acting`** (`skills/cinematic-voice-acting/SKILL.md`):
  Direct, cast, audit (`scripts/audit-voice-take.py`), and phoneme-lip-sync expressive human voices locally using **Fish Audio Drama 3 (35B MoE)**, **MOSS-VoiceGenerator**, **FireRedTTS3-Instruct**, and **Qwen3-TTS-1.7B-VoiceDesign** via `audio.cpp`. Ideal for narrative stories, emotional shorts, and multi-character dialogue.
- **`manim-animation`** (`skills/manim-animation/SKILL.md`):
  9:16 portrait animations using **Manim Community Edition** (`scripts/manim_kit/reel_scene.py`, `scripts/render-manim.py`, and `<ManimClip />`) for equations, LaTeX `MathTex`, graphs, geometric proofs, vector fields, 3D surfaces, and 3Blue1Brown-style explainers—supporting both full-frame BT.709 `1080×1920 @ 30 fps` MP4s and transparent alpha `.webm` overlays synced to local voiceover metadata.

### Rules
- **Instagram Safe Zones & Layout**:
  - Antigravity rule: `.agents/rules/instagram-mobile-video.md` (glob trigger for `src/videos/**/*.tsx`, `src/shared/scenes/**/*.tsx`)
  - Cursor rule: `.cursor/rules/instagram-mobile-video.mdc`
  - Claude Code path-scoped rule: `.claude/rules/instagram-mobile-video.md` (`paths:` frontmatter for `src/videos/**/*.tsx`, `src/shared/scenes/**/*.tsx`)

---

## 3. Standard Production Workflow & Scripts

When creating a new video, adapt this pipeline to the user's request:

1. **Define the Creative Brief (User-Directed)**:
   - Start from the user's requested topic, format, visual style, target duration, tone, and audio direction.
   - If the user asks for ideas or gives an open-ended prompt, brainstorm concrete options (optionally drawing inspiration from the 5 example archetypes in the `instagram-reel-creator` skill's `formats-and-archetypes.md`, or any other format such as explainers, tutorials, product promos, data stories, or comedy skits) and let the user steer.
2. **Generate Voiceover & Captions (Optional — 100% Local Offline)**:
   ```bash
   python3 scripts/generate-voiceover.py --voice <preset> --script /tmp/<slug>-script.json --slug <slug>
   ```
   - Pick any voice preset that fits the video (or mix voices per line via `"voice": "<preset>"` in the script JSON; run `--list-voices` to inspect all options; skip this step for visual/music-only Reels):
     - **Cinematic voice acting (`audio.cpp`, commercial-safe):** `drama3` (Fish Audio Drama 3 35B MoE, auto voice-locked per speaker), `drama3-clone`, `drama3-elderly`, `drama3-daniel`, `moss-design` (MOSS-VoiceGenerator), `firered-design` (FireRedTTS3-Instruct + `acoustic_edit`), `qwen3-design` (Qwen3-TTS-1.7B-VoiceDesign). See the `cinematic-voice-acting` skill for casting, `scripts/audit-voice-take.py` QA, and phoneme lip-sync.
     - **Fast narration (Chatterbox TTS):** `guy`, `female`, `george`, `genderless`.
     - **Optional additional voices:** Ming-3.0 (`ming-guy`, `ming-george`, `ming-emma`, `ming-charlotte`, `ming-custom`, `ming-clone`) and fast CPU Kokoro (`kokoro-michael`, `kokoro-onyx`, `kokoro-george`).
     - *(Optional convenience shorthand: `--archetype <id>` also maps example archetypes such as `fictional-story`/`true-story` -> `drama3`, `science` -> `female`, and `pick-one-fate`/`unhinged-what-if`/`monkeys-paw-deal` -> `guy`.)*
3. **Synthesize Score & Sound Effects (or Pair with a Music Track)**:
   ```bash
   node scripts/generate-soundtrack.mjs --slug <slug>
   ```
   - Use full score + SFX synthesis for an original royalty-free bed, `--music off` for an SFX-only stem paired with a track from `public/trending_music/` (check cues via `scripts/analyze-music.py` / `public/trending_music/tracks.json`), `procedural-sfx` for custom foley, or `includeMusic={false}` when leaving music off for native Instagram audio.
4. **Develop Composition**:
   - Create scene under `src/videos/<slug>/` using whichever medium fits the user's request (2D SVG via `what-if-engine` or `<ExpressiveCharacter />`, Three.js 3D via `<Stage3D>`, 12 fps hand-drawn SVG via `scripts/svg-film-kit/`, Manim via `python3 scripts/render-manim.py src/videos/<slug>/manim/scene.py MainScene --slug <slug>` + `<ManimClip />`, Lottie, or custom React/Remotion motion graphics).
   - Register composition in `src/Root.tsx` wrapped in `withLayoutProbe(...)`.
5. **Quality Assurance & Visual/Audio Audit**:
   - Pre-render Audio Mix Check: `node scripts/audit-audio.mjs <CompositionName> --pre`
   - Static Layout Audit: `python3 scripts/audit-layout.py src/videos/<slug>/scenes/*.tsx`
   - Whole-Video Frame Layout Audit: `node scripts/audit-frames.mjs <CompositionName> --every 2`
   - Contact Sheet: `node scripts/contact-sheet.mjs --video out/<CompositionName>.mp4`
   - Motion Audit: `node scripts/motion-audit.mjs --video out/<CompositionName>.mp4 --meta public/voiceover/<slug>.meta.json`
   - Post-render Audio Audit: `node scripts/audit-audio.mjs --video out/<CompositionName>.mp4` (add `--no-music` if intentionally music-free)
6. **Render Video**:
   ```bash
   npx remotion render src/index.ts <CompositionName> out/<CompositionName>.mp4
   ```
7. **Write Instagram Post Description**:
   - Save the plain-text Instagram post description (respecting the user's style/CTA/hashtag preferences, and including verified source link(s) whenever citing real-world facts or stories) to `out/descriptions/<CompositionName>.txt` matching the `.mp4` filename.
