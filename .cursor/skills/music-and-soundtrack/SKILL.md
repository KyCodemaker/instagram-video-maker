---
name: music-and-soundtrack
description: Compose and synthesize original beat-synced background music scores, 23 frame-accurate sound effects, and automatic voiceover-ducked soundtracks in Node.js without external API keys. Use when generating custom music, scores in ABC notation, beat-locked SFX, or ducking background music under voice narration.
---

# Music & Soundtrack Synthesis Engine

Synthesize complete stereo soundtracks (`48 kHz`, mastered to `-14 LUFS`, with automatic `-10 dB` ducking and `2.2 kHz` EQ carving under voiceover speech) in ~1 second using the bundled Node.js audio engine (`lib/sound.js`, `lib/score.js`, `lib/composed.js`, `lib/dsp.js`, `lib/fx.js`, adapted from `huashu-motion`).

## Quick Start CLI (`scripts/generate-soundtrack.mjs`)

1. **List all 13 musical styles, 12 product presets, and 23 SFX types**:
   ```bash
   node scripts/generate-soundtrack.mjs --list
   ```

2. **Generate a beat-synced soundtrack + SFX + automatic voiceover ducking**:
   ```bash
   node scripts/generate-soundtrack.mjs \
     --slug my-reel \
     --style funk \
     --duration 18.5 \
     --voice-meta public/voiceover/my-reel.meta.json
   ```
   Outputs `public/sfx/my-reel-soundtrack.mp3` (and `.wav`).

3. **Generate from a full JSON spec (custom scene markers, drop, SFX hits, or ABC score)**:
   ```bash
   node scripts/generate-soundtrack.mjs --spec path/to/soundtrack.json
   ```

## Available Musical Styles (`--style`)

| Style | Sound & Instrumentation | Best For |
|-------|-------------------------|----------|
| `funk` | Dorian vamp, popping octave bass, clavinet on 16ths, brass stabs (108–120 BPM) | Playful polls, hot takes, consumer app promos |
| `pizzicato` | Pizzicato oom-pah, glockenspiel, finger snaps, light swing | Absurd humor, quirky character skits, "Am I Weird?" |
| `trap` / `trap:phonk` | Sliding 808 sub, rolling 16th hats, snare on 3, dark bells (136–150 BPM) | Standalone aggressive montages (avoid under dense narration; aggressive distortion fights voice clarity) |
| `lofi` | Dusty Rhodes 9ths, swung boom-bap kit, upright bass, vibraphone (78–90 BPM) | Cozy storytime, late-night thoughts, relatable POV |
| `chiptune` | 8-bit pulse-wave arps and lead, triangle bass, noise drums | "Earth v2.026 Patch Notes", RPG character builds, gaming |
| `synthwave` | Driving 80s saw bass eighths, supersaw pads, gated snare, arps | Retro nostalgia, 90s/2000s snack quizzes, sci-fi |
| `cinematic` | String ostinato, taiko drums, horns, braam on the drop | Dramatic "What If" explainers, Zack-D-Films style 3D shorts |
| `mallet` | Marimba, kalimba, e-piano re-voiced every scene | Fast explainers, "Real vs. Fake" blitz |
| `pulse` / `pulse:dark` | Sidechained pad, offbeat synth bass, four-on-the-floor | Tech parodies, data/stat reveals |
| `acoustic` / `acoustic:ukulele` | Strummed guitar/ukulele, claps, stomps, shaker | Upbeat everyday humor |
| `piano` | Felt piano broken chords + strings at the peak | Emotional or dramatic storytelling |
| `ambient` | Slow pads, low drone, glass twinkles | Space, mystery, deep counterfactuals |

## 23 Frame-Accurate Sound Effects (`hits` array)

Each hit in `"hits": [{ "name": "pop", "at": 1.4, "note": 1, "gain": 0.8, "pan": -0.3 }]` is automatically pitched to the musical key and placed so its peak lands on `at` (in seconds):
- **UI & Pop-ins**: `pop` (takes `note: 1..8` to climb the scale!), `tick`, `click`, `type` (`dur`), `count` (`dur`, `ticks`), `shutter`
- **Motion & Cuts**: `whoosh` (`dur`), `whip` (`dur`), `hit` (punchy cut accent), `glitch` (`dur`), `slide` (`dur`)
- **Physical & Cartoon**: `thud`, `boing`, `paper`, `stamp`, `draw` (`dur`)
- **Builds & Payoffs**: `riser` (`dur`, ends on `at`), `reverse` (`dur`, ends on `at`), `impact` (hero slam), `subdrop` (`dur`), `ding` (`note`), `chime`, `sparkle`

## Additional References

- For full composer mode (writing custom multi-instrument ABC notation scores), see [references/sound.md](references/sound.md) and [references/music.md](references/music.md).
- For pacing curves, montage bursts, and energy contour rules, see [references/rhythm.md](references/rhythm.md).
