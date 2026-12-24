---
name: cinematic-voice-acting
description: Directs, casts, audits, and lip-syncs expressive, authentic human-sounding local voices for stories and character dialogue using Fish Audio Drama 3 (35B MoE), MOSS-VoiceGenerator, FireRedTTS3-Instruct, Qwen3-TTS-1.7B-VoiceDesign, and LiquidAI d1-Omni-2B QA locally via audio.cpp. Use whenever creating narrative stories, emotional shorts, multi-character dialogue, age-specific characters (elderly, children, distinct personas), fixing monotone/robotic/low-energy voices, or building phoneme-matched mouth lip-sync.
---

# Cinematic Voice Acting & Casting (100% Local Offline)

Direct realistic, emotionally acted human voices and phoneme-synced character lip-sync locally (tested on **6 GB VRAM GPU + 32 GB host RAM**, zero API keys, commercial-safe weights).

## 1. When to Use This Skill

- **Expressive Stories, Emotional Shorts & Character Dialogue:** Use this skill (`--voice drama3` by default, paired with `moss-design` / `firered-design` / `qwen3-design` for distinctive ages or personas) whenever the video benefits from acted human delivery or multi-speaker chemistry.
- **Fast Narrations & Explainers:** Whenever you prefer rapid turnaround or punchy narrator delivery, **Chatterbox TTS** (`--voice guy`, `female`, `george`, `genderless`) remains available—choose whichever fits the user's video best.

---

## 2. Commercial-Safe Local Model Stack (`audio.cpp`)

Configure `AUDIOCPP_ROOT` (defaults to `~/.local/share/audio-cpp` on Linux/macOS, or auto-detects `/mnt/c/Users/<win-user>/.local/audio-cpp` on WSL2 when invoking the Windows CUDA build `audiocpp_cli.exe` so it accesses full host RAM; convert Linux paths via `wslpath -w` when calling `.exe`).

| Model | License | Relative Path (under `$AUDIOCPP_ROOT/models/`) | Best Role & Acoustic Notes |
|---|---|---|---|
| **Fish Audio Drama 3 (35B MoE)** | Fish Community (commercial OK under 500k USD/yr) | `Drama-3-GGUF/drama-3-backbone-8bit-F32-routers-experts-Q4_K_S.gguf` | Primary authentic acting: 44.1 kHz full-band (`-90 dB` floor), grounded conversational realism, inline `[acting directions]`, continuous multi-line arcs |
| **MOSS-VoiceGenerator (2.1B)** | Apache 2.0 | `MOSS-VoiceGenerator-GGUF/moss_voicegen_bf16_codec_f16_decode.gguf` | Lived-in textured character casting (frail/weathered elderly voices). Note `~3.8 kHz` codec lowpass—avoid for crisp young/modern leads |
| **FireRedTTS3-Instruct** | Apache 2.0 | `FireRedTTS3-Instruct-GGUF/fireredtts3-instruct-q8_0.gguf` | Structured `voice_design` and neural `acoustic_edit` (aging or warming a clean take without DSP artifacts) |
| **Qwen3-TTS-1.7B-VoiceDesign** | Apache 2.0 | `Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf` | Fast (`<2s`/take) character casting & refs. Watch for `too_hyper` overshoot on upbeat `!` prompts and `-55 dB` room floor |
| **d1-Omni-2B** (QA Judge) | Apache 2.0 | `d1-Omni-2B-GGUF/d1-Omni-2B-Q8_0.gguf` | Primary audio judge (`--family lfm_d1_omni --task cls`, `~0.25s`/clip): catches monotone/robotic delivery, `too_hyper` overacting, and multi-speaker scene chemistry |
| **SAMSONE-356M** (QA Judge) | Apache 2.0 | `Samsone-GGUF/samsone-356m-q8_0.gguf` | Blind natural-language age, tone, emotion, and pause description (`--family samsone --task asr`) |

**Do NOT ship `Breeze TTS 2` outputs** in commercial Reels (non-commercial license). Never clone an identifiable real person without written consent.

### Critical 6 GB VRAM + 32 GB RAM Rules
1. **Run GPU models strictly sequentially**—never launch two GPU models (TTS or QA judges) in parallel on 6 GB VRAM (causes WDDM thrashing/hangs).
2. **Fish Audio Drama 3 optimal flags** (~4.7 GB VRAM, ~18–30s/take after load; uses host RAM for 40 CPU expert layers + CPU codec):
   ```bash
   "$AUDIOCPP_ROOT/bin/audiocpp_cli" \
     --family fish_drama3 --task tts --mode offline --backend cuda --threads 12 \
     --model "$AUDIOCPP_ROOT/models/Drama-3-GGUF/drama-3-backbone-8bit-F32-routers-experts-Q4_K_S.gguf" \
     --session-option fish_drama3.codec_backend=cpu \
     --session-option fish_drama3.context_length=2048 \
     --session-option fish_drama3.reuse_reference_prefill=true \
     --moe-disk-experts false --moe-cpu-expert-layers 40 \
     --request-sequence "<reqs.json>" --out-dir "<out_dir>"
   ```
   *(On WSL2 calling `audiocpp_cli.exe`, convert paths with `wslpath -w` and do not pass `--moe-disk-expert-read-threads > 1`.)*
3. **MOSS-VoiceGenerator**: always pass `--session-option weight_type=q8_0`.
4. **FireRedTTS3-Instruct**: always pass `--session-option fireredtts3.mem_saver=true`.

---

## 3. Directing & Casting Workflow

```
Task Progress:
- [ ] Step 1: Choose engine per character (Drama 3 for grounded human leads; MOSS / Qwen3 / FireRed for elderly or extreme character casting)
- [ ] Step 2: Generate 5–8 seeded takes in ONE --request-sequence session (model loads once; reuse_reference_prefill=true caches voice refs)
- [ ] Step 3: Run python3 scripts/audit-voice-take.py <dir> --d1 --samsone (plus --pair-with <co_speaker.wav> for dialogue scenes)
- [ ] Step 4: Inspect winner spectrogram (--spec) to confirm sweeping melodic harmonic arcs, clean silence valleys, and full bandwidth
- [ ] Step 5: Tune pacing (inter-speaker pauses 0.9–1.35s on emotional turns; gentle atempo=0.84–0.90 if elderly cadence is too brisk)
- [ ] Step 6: Assemble 48 kHz master WAV/MP3 + captions/meta via scripts/generate-voiceover.py (0 pronunciation issues, verified word ends)
- [ ] Step 7: For on-camera dialogue, map spectrogram phoneme boundaries to expressive viseme mouth keyframes
```

### Quick Pipeline Usage (`scripts/generate-voiceover.py`)
Pass `--voice drama3` (or optional `--archetype fictional-story` / `true-story`) for automatic per-speaker voice locking (Line 0 via `tts`, Lines 1..N clone Line 0 via `clon` + `reuse_reference_prefill=true`).

Available presets (`--voice <name>` or per-line `"voice"` in script JSON):
- `drama3` — Fish Audio Drama 3 (pass per-line `"dramaDirection"` or `--drama-direction`)
- `drama3-clone` — Drama 3 zero-shot cloning (`refWav` + exact `refText` + `"dramaDirection"`)
- `drama3-elderly` / `drama3-daniel` — curated character presets (`scripts/voice-refs/elderly_dad.wav`, `warm_daniel.wav`)
- `moss-design` / `firered-design` / `qwen3-design` — character voice design & `acoustic_edit`

### Anti-Monotone & Authenticity Directing Rules (Hard-Won)
1. **Generate consecutive lines by the same character in ONE continuous Drama 3 take** with `[pause]` between beats, then split at the `-75 dB` silence valley. This locks timbre, breath rhythm, and emotional arc far better than independent calls.
2. **Eliminate low-energy / monotone prompt traps**:
   - **Never** stack hushed cues (`[smiling softly]`, `[quiet emotion]`, `[tender, gentle]`) with all-period punctuation (`.`) on warm/conversational characters—this pulls Drama 3 down into flat `90–105 Hz` downward-inflection monotone that still scores `UTMOS 4.5+`.
   - Use **natural spoken punctuation in `ttsText`**: put `!` on genuine greetings, compliments, and celebrations (`"Hey, Dad! Look how sharp you look!"`), and `.` on warm sincere landings (`"Come on in, I made Mom's favorite."`), while keeping exact clean display copy in `text`.
   - Use **concise, alive acting tags** (`[cheerful, warm, smiling genuinely]`, `[loving, smiling, warm conversational energy]`) instead of long hushed prose brackets.
   - **Aim for the Goldilocks energy zone**: audition 5–8 seeds (temperature `0.88–0.95`) and reject BOTH flat/sleepy takes (`too_low`) AND shrill/cartoonish takes (`too_hyper`).
3. **Lock gender & vocal register explicitly**:
   - In native Drama 3 (`--task tts`), unspecified positive tags like `[cheerful, smiling warmly]` default **female** (`Male% ~1%`). Always name gender and age explicitly (`[cheerful 30-year-old American man, warm male voice, smiling genuinely]`) OR use `--task clon` on a clean gender-verified reference.
   - Match the cloning reference's domain to the scene: documentary/explainer refs (`guy.wav`, `ming_guy.wav`) inject narrator prosody into intimate scenes unless carefully audited against `d1-Omni-2B`.
4. **Avoid mid-sentence hesitation tags on short lines**: inline tags like `[voice catching]` or `[soft breath]` can insert awkward `0.35–0.50s` gaps inside a clause (e.g., *"loved... the candles"*). Prefer holistic acting directions at clause starts.
5. **Casting genuinely elderly (75–85+) characters**:
   - Drama 3 tends to smooth and de-age cloned elderly references. Generate frail elderly takes directly in **MOSS-VoiceGenerator** or **Qwen3-TTS-1.7B-VoiceDesign**, and optionally age a clean zero-pause take further with **FireRedTTS3-Instruct `acoustic_edit`**.
   - Avoid youthful adjectives (*"sweet, bright, smiling"*) in elderly prompts—use concrete acoustic cues (*"84-year-old frail widower, weathered raspy voice, soft vocal quaver, wistful affection"*).
   - Target `105–145 Hz` with subtle 4–8 Hz tremor rather than booming `60–75 Hz` bass.
6. **Speed & pitch adjustments**:
   - **Never use DSP pitch shifting** (`rubberband` pitch or `asetrate`)—always re-generate or use neural `acoustic_edit`.
   - For gentle speaking-rate tweaks (e.g., slowing an elderly line), use **WSOLA `ffmpeg -af "atempo=0.86"`** (`0.84–0.92`, never `rubberband` tempo).

---

## 4. Mandatory Multi-Judge Voice QA (`scripts/audit-voice-take.py`)

**Never judge a take by `UTMOS` or `F0 std` alone.** A deadpan `95 Hz` monotone voice can still score `UTMOS 4.53` and `F0 std 25 Hz` while sounding robotic, whereas `UTMOS` unfairly penalizes authentic raspy elderly voices. Always run the full local judge stack (GPU judges run strictly sequentially):

```bash
python3 scripts/audit-voice-take.py /path/to/takes/ --d1 --samsone
python3 scripts/audit-voice-take.py /path/to/takes/ --d1 --pair-with /path/to/co_speaker.wav
python3 scripts/audit-voice-take.py /path/to/winner.wav --spec /tmp/winner_spec.png
```

Pass gates before locking a take into `public/voiceover/`:
- **Transcript (Whisper)**: 0% WER (exact words, crisp plurals/endings, zero hallucinations).
- **No Unnatural Pauses**: `MaxGap <= 0.14s` inside a single clause (script flags `>` `0.14s` with `!`).
- **Authenticity, Monotony & Energy Fit (`--d1`, LiquidAI `d1-Omni-2B`)**:
  - `Mon <= 0.25` (script flags `> 0.25` with `!`; reject monotone takes).
  - `Energy == just_right` (`>= 75%` ok, rejecting both `too_low` monotone AND `too_hyper` cartoonish/shrill takes).
  - `Film >= 3.10 / 4.0`, `Real >= 0.55`.
  - For multi-speaker scenes, audit with `--pair-with <co_speaker.wav>` and require strong `Chem` (`>= 2.45/4`) and `Dist` (`>= 0.90`).
- **Age, Gender & Studio Cleanliness**: Verify `Age`, `Male%`, `F0`, `Floor`, and `SAMSONE` match the character visually. For crisp young/modern leads, prefer `MOS >= 3.6` and clean full-band harmonics on the spectrogram (MOSS's `~3.8 kHz` harmonic ceiling & lower MOS is acceptable only for intentionally weathered/elderly characters).
- **Visual Spectrogram Check**: Open `--spec` PNG with `Read`—verify **sweeping melodic harmonic arcs** across phrases (not flat horizontal bars hugged near DC), clean silence valleys, and zero mid-clause stoppages or glitches.

---

## 5. Phoneme-Matched Hand-Drawn Lip-Sync (On-Camera Dialogue)

Do **not** animate on-camera close-up dialogue with a generic sine-wave oval (`dialogueMouth`). Instead:
1. Export a 7 kHz log spectrogram of the character's final WAV (`--spec /tmp/line_spec.png`) and read exact phoneme timestamps (fricatives `2–7 kHz`, stop-consonant dark slits `/k/ /t/ /p/`, high-F2 wide vowels `/iː/ /eɪ/`, low-F2 rounded `/w/ /ɔː/`, open `/ʌ/ /æ/`).
2. Drive an articulated viseme keyframe table `[tSec, open, width, round, teeth]` with smooth Hermite interpolation (see `interpolateVisemes` in `scripts/svg-film-kit/storybook-kit.mjs`).
3. Render an expressive curved mouth (upper lip anchored to smile curve, lower lip/jaw dropping with `open`, narrow pursed rounding for `/w/` & `/ʃ/`, subtle upper-teeth glint for `/iː/ /eɪ/ /v/ /æ/ /z/`, warm tongue wash on wide vowels, and a subtle chin crease) plus a gentle 1–2° head nod on emotional emphasis words.
4. Build a 4x3 close-up mouth contact sheet across the line and inspect it with `Read` before final render.
