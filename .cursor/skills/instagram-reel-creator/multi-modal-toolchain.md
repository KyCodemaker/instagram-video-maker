# Multi-Modal Toolchain: Visual Engines, Voiceover & Audio QA

---

## 1. Visual Pipelines (Choose What Fits the User's Video)

Choose whichever animation stack best fits the user's request (**2D SVG animation** via `src/shared/what-if-engine/` is a versatile default when no visual medium is specified):

- **2D SVG Story Engine (`src/shared/what-if-engine/`) & `<ExpressiveCharacter />`**: 2D-in-perspective SVG animation (`1920×1080` internal world, auto-scaled to `1080×1920` 9:16 via `ShotFrame`).
- **Deterministic Three.js 3D (`threejs-3d-graphics` skill)**: Build 3D scenes, characters, and simulations in `<ThreeCanvas>` / `<Stage3D>` paired with crisp 2D HTML/SVG UI overlays.
- **Hand-Drawn 12 fps Illustrated SVG Film (`hand-drawn-svg-film` skill)**: Mandatory 3D blocking pass + hand-crafted SVG frame engine (`scripts/svg-film-kit/`).
- **Manim Community Edition (`manim-animation` skill)**: Equations, LaTeX, graphs, proofs, and 3D surfaces rendered via `scripts/render-manim.py` and composited via `<ManimClip />`.
- **Lottie (`text-to-lottie` skill)** & **Custom React/Remotion (`remotion` skill)**: UI animations, typography, logos, charts, and promos.

### Custom Story-Specific Sets (2D SVG Engine)
- Build **bespoke custom SVG environments, multi-panel split-screens, creatures, living animated X-ray/microscopic cutaways, and contraptions** by default so visuals accurately match what each shot calls for.
- **Stock sets (`src/shared/what-if-engine/sets/`)**: Pre-existing room sets (`<Bedroom />`, `<Rooftop />`, `<Study />`, `<Classroom />`, `<Kitchen />`, `<Stairwell />`) are fine to use when they genuinely match what should be shown in a shot—avoid reusing the same sets/gags out of laziness.
- **Avoid Lazy Blueprint / Pop-In Slides (`<Schematic />`, `<SchBox />`, `<SchLabel />`) in Story Scenes:** Do **NOT** drop out of a narrative/character scene onto a static blueprint grid where labeled boxes, arrows, and X/check symbols merely pop in with minimal motion. Animate the living story world or a continuously animated physical/anatomical cutaway instead (and when the video specifically calls for mathematical derivations or data visualizations, use **Manim**, **Lottie**, or animated Remotion charts).

### Self-Sizing UI & Telemetry Components (Never Overflow Their Borders)
- **`<ChoiceBadge x={835} y={770} t={t} num={1} label="60S REWIND WATCH" color="#FF8A3D" selected={false} maxW={228} />`**: Self-sizing numbered option pill. Automatically fits `label` inside `maxW`.
- **`<CountdownRing x={960} y={245} t={t} startFrame={36} framesPerStep={21} steps={3} />`**: Snappy countdown ring (tune `framesPerStep` to audio urgency).
- **`<HudCard t={t} eyebrow="..." title="..." stroke="#FF8A3D" />`**: 2-line un-zoomed 9:16 banner card. Automatically scales both text lines and sizes its `<rect>` (`<= 476px`) so text never overflows.
- **`<Toast x={960} y={125} t={t} hold={90} text="..." color="#FF8A3D" />`**: Single-line status pill with auto-fitted font size and padding.
- **`<Tag x={960} y={375} t={t} text="..." mark="check" />`**: Auto-fitted answer/status tag pill.
- **`<Gauge x={780} y={670} w={360} p={...} label="..." />`**: Progress bar gauge that automatically scales `label` and widens its container so `label` never overflows the box.
- **`<CountUp x={0} y={30} t={t} to={...} size={38} suffix="..." maxWidth={336} />`**: Animated counter that automatically clamps its font size so `format(to) + suffix` never exceeds `maxWidth`.

---

## 2. Local Offline Voiceover Standard (`scripts/generate-voiceover.py` — Zero API Keys)

All voiceover generation runs **100% locally offline** (no API keys, no cloud calls). Skip voiceover altogether if the user wants a visual/music-only Reel. Otherwise, choose any voice preset explicitly via `--voice <preset>` or per-line `"voice": "<preset>"` inside the script JSON (all backends can be mixed in one script; run `--list-voices` to inspect every preset):

### Cinematic Voice Acting & Casting Presets (`audio.cpp`, Commercial-Safe)
Best for acted narration, emotional stories, and multi-character dialogue (read the **`cinematic-voice-acting`** skill for casting, `scripts/audit-voice-take.py` QA, and phoneme lip-sync):
- **`drama3`**: Fish Audio Drama 3 (35B MoE, 44.1 kHz) — expressive acted narration & dialogue, auto voice-locked per speaker (`"dramaDirection": "[warm, smiling softly]"`).
- **`drama3-clone`**: Drama 3 zero-shot cloning + inline acting directions (`--ref-wav` + `--ref-text`).
- **`drama3-elderly` / `drama3-daniel`**: Curated character presets (`scripts/voice-refs/elderly_dad.wav`, `warm_daniel.wav`).
- **`moss-design`**: MOSS-VoiceGenerator (Apache 2.0) — lived-in cinematic voice design (`--moss-style` / `"mossInstruction"`).
- **`firered-design`**: FireRedTTS3-Instruct (Apache 2.0) — structured voice design & neural `acoustic_edit` (`--firered-style` / `"fireredInstruction"`, optional `"sourceAudio"`).
- **`qwen3-design`**: Qwen3-TTS-1.7B-VoiceDesign (Apache 2.0) — fast pitch/character voice design (`--qwen-style` / `"qwenInstruction"`).

### Fast Narration Presets (Chatterbox TTS)
Best for snappy narration, explainers, tutorials, hypotheticals, and fast-turnaround Reels:
- **`guy`**: Conversational American male storyteller (`scripts/voice-refs/guy.wav`; default when `--voice` is omitted).
- **`female`**: Expressive female narrator (Chatterbox built-in `conds.pt`).
- **`george`**: British narrative storyteller (`scripts/voice-refs/george_uk.wav`).
- **`genderless`**: Expressive androgynous thriller/storyteller (`scripts/voice-refs/genderless_narrator.wav`).

### Optional Additional Voices
- **Ming-3.0-tts-0.5B (44.1 kHz native)**: `ming-guy`, `ming-george`, `ming-emma`, `ming-charlotte`, `ming-custom`, `ming-clone`.
- **Fast CPU ONNX Kokoro**: `kokoro-michael`, `kokoro-onyx`, `kokoro-george`.
- *(Optional convenience shorthand: `--archetype <id>` also maps example archetypes such as `fictional-story` / `true-story` -> `drama3`, `science` -> `female`, and `pick-one-fate` / `unhinged-what-if` / `monkeys-paw-deal` -> `guy`.)*

```bash
# Acted story or character dialogue (Fish Audio Drama 3):
python3 scripts/generate-voiceover.py --slug my-story --voice drama3 --script /tmp/my-story-script.json

# Fast conversational narration (Chatterbox guy / female / george):
python3 scripts/generate-voiceover.py --slug my-explainer --voice female --script /tmp/my-explainer-script.json

# Audit acted dialogue takes (Whisper + 10ms pause check + neural age/gender + d1-Omni + SAMSONE):
python3 scripts/audit-voice-take.py /path/to/takes/ --d1 --samsone
```

### How Mispronunciations & Captions Work (`DEFAULT_PRONUNCIATION_LEXICON` + `faster-whisper` + `espeak-ng`)
1. **Dual-Spelling Pronunciation Lexicon**:
   - `scripts/generate-voiceover.py` applies `DEFAULT_PRONUNCIATION_LEXICON` (plus any per-line `"pronunciations": {"word": "phonetic-respelling"}` in your script JSON) before synthesis while keeping original display spelling in `public/voiceover/<slug>.captions.json` and `.meta.json`.
   - For example, `"joules"` is spoken as `"jewels"` and `"Okene"` as `"Oh-keh-nay"`, while on-screen captions display `"joules"` and `"Okene"`.
2. **Word-Level Timing Alignment & Automatic Whisper + `espeak-ng` IPA Verification**:
   - `scripts/generate-voiceover.py` runs `faster-whisper` (`base.en`, `word_timestamps=True`) locally to align every display word onto exact spoken timestamps AND compare expected vs. heard `espeak-ng --ipa` phonemes.
   - If any word is mispronounced (`phonemeSimilarity < 0.62`), it prints a `⚠️ PRONUNCIATION AUDIT DETECTED POTENTIAL MISREADS` report and exits with code `2` so you can add `"pronunciations"` and re-run until `✅ Pronunciation Audit PASSED`.

---

## 3. Music & SFX Pipeline (Choose What Fits)

### Option A: Synthesized Royalty-Free Score + SFX (`scripts/generate-soundtrack.mjs`)
```bash
node scripts/generate-soundtrack.mjs --slug my-reel --style funk --duration 30 --voice-meta public/voiceover/my-reel.meta.json
```
Generates a beat-synced stereo score + pitched SFX in `public/sfx/<slug>-soundtrack.mp3` (see `music-and-soundtrack` skill for all 13 styles and 23 SFX hits).

### Option B: Local Music Track (`public/trending_music/`) + SFX-Only Stem (`--music off`)
```bash
node scripts/generate-soundtrack.mjs --spec /tmp/my-reel-sound.json --music off
```
Outputs `public/sfx/<slug>-sfx.mp3` with all your frame-accurate hits (`whoosh`, `pop`, `thud`, `ding`, `chime`, `count`, `boing`, `shutter`, `stamp`).
- **Start Cue Manifest (`public/trending_music/tracks.json` + `scripts/analyze-music.py`):** Check the track's `startSec`, `endSec`, and `candidates` in `public/trending_music/tracks.json` (run `python3 scripts/analyze-music.py --new-only` for newly added MP3s, `--preview <file>` to listen to 10s candidate clips, or `--verify <file> --start <sec>` to lock a verified downbeat). Wire `<Audio src={staticFile("trending_music/...")} trimBefore={Math.round(startSec * fps)} trimAfter={...} loop={...} />` in `index.tsx`.
- **Native Instagram Music Option:** Expose `includeMusic?: boolean` so you can also render `out/<CompositionId>-no-music.mp4` (`Voiceover + SFX` only) whenever the user plans to attach audio natively inside Instagram.

### Option C: Custom Procedural Foley (`procedural-sfx` skill)
Use Python (`numpy`/`scipy`) recipes to synthesize custom material-accurate foley and mix stems frame-accurately under video.

### Mix Balance & Loudness Mastering
Tame wide dynamic swings so music stays clearly audible yet cleanly tucked beneath narration (`scripts/generate-voiceover.py` delivers clean linear-leveled narration). Keep SFX crisp at cut/hit points, avoid bus clipping in Remotion, and master final stereo `.mp4` streams to `-14 LUFS`, verifying measured loudness and balance with `node scripts/audit-audio.mjs` (pass `--no-music` for intentionally music-free renders).
