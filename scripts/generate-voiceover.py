#!/usr/bin/env python3
"""
Generate 100% local, offline voiceover audio (zero API keys) + @remotion/captions word-level JSON
+ scene/line beat metadata with Dual-Spelling Pronunciation Lexicon & Automatic Whisper + espeak-ng IPA Audit.

Select any voice explicitly via `--voice <preset>` (or per-line `"voice": "<preset>"` in script JSON):
  - Fast Narration (Chatterbox TTS on local GPU/CPU):
      "guy"        : Conversational American Male Storyteller (`scripts/voice-refs/guy.wav`; default)
      "george"     : British Narrative Storyteller (`scripts/voice-refs/george_uk.wav`)
      "female"     : Expressive Female Narrator (Chatterbox built-in `conds.pt`)
      "genderless" : Expressive Androgynous Storyteller (`scripts/voice-refs/genderless_narrator.wav`)
  - Cinematic Voice Acting (`audio.cpp`, commercial-safe):
      "drama3", "drama3-clone", "drama3-elderly", "drama3-daniel",
      "moss-design", "firered-design", "qwen3-design"
  - Optional Additional Voices:
      Ming-3.0 (44.1 kHz native): "ming-guy", "ming-george", "ming-emma", "ming-charlotte", "ming-custom", "ming-clone"
      Fast CPU ONNX Kokoro:       "kokoro-michael", "kokoro-onyx", "kokoro-george"

Usage:
  python3 scripts/generate-voiceover.py --slug my-reel --voice guy --text "Wait, do people actually do this?"
  python3 scripts/generate-voiceover.py --slug my-reel --voice drama3 --script script.json
  python3 scripts/generate-voiceover.py --slug my-reel --voice female --script script.json

Script JSON format (either a list of strings/objects, OR {"voice": "...", "lines": [...]}):
[
  {
    "id": "s1_hook",
    "speaker": "narrator",
    "gapAfter": 0.65,
    "text": "Pasting a thirty-gram cookie takes two point seven quadrillion joules.",
    "pronunciations": {
      "joules": "jewels"
    }
  }
]

Outputs (written to public/voiceover/ by default):
  - public/voiceover/<slug>.wav           (48kHz mono PCM_16 WAV, clean linear leveling — zero tanh clipping)
  - public/voiceover/<slug>.mp3           (192kbps MP3 for Remotion <Audio>)
  - public/voiceover/<slug>.captions.json (@remotion/captions Caption[] format with original display spelling)
  - public/voiceover/<slug>.meta.json     (durationInSeconds, durationInFrames, lines[], words[], pronunciationIssues[])
"""

import argparse
import difflib
import glob
import importlib.util
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

SCRIPT_DIR = Path(__file__).resolve().parent
VOICE_REFS_DIR = SCRIPT_DIR / "voice-refs"

SR = 48000
FPS = 30
TARGET_ACTIVE_RMS = 0.178  # -15.0 dBFS clean active speech loudness
MAX_PEAK = 0.93            # -0.63 dBFS clean ceiling (zero tanh saturation)

VOICE_PROFILES: dict[str, dict] = {
    "guy": {
        "backend": "chatterbox",
        "description": "Chatterbox — Conversational American Male Storyteller (default)",
        "ref_wav": str(VOICE_REFS_DIR / "guy.wav"),
        "exaggeration": 0.50,
        "cfg_weight": 0.50,
        "temperature": 0.72,
        "seed": 42,
    },
    "george": {
        "backend": "chatterbox",
        "description": "Chatterbox — British Narrative Storyteller",
        "ref_wav": str(VOICE_REFS_DIR / "george_uk.wav"),
        "exaggeration": 0.50,
        "cfg_weight": 0.50,
        "temperature": 0.72,
        "seed": 42,
    },
    "female": {
        "backend": "chatterbox",
        "description": "Chatterbox — Expressive Female Narrator (built-in conds.pt)",
        "ref_wav": None,  # Uses Chatterbox built-in conds.pt
        "exaggeration": 0.68,
        "cfg_weight": 0.35,
        "temperature": 0.80,
        "seed": 42,
    },
    "genderless": {
        "backend": "chatterbox",
        "description": "Expressive Androgynous Gender-Neutral Thriller Storyteller (Chatterbox conditioned on Drama-3-crafted expressive genderless_narrator.wav)",
        "ref_wav": str(VOICE_REFS_DIR / "genderless_narrator.wav"),
        "exaggeration": 0.65,
        "cfg_weight": 0.34,
        "temperature": 0.78,
        "seed": 42,
    },
    "ming-guy": {
        "backend": "ming",
        "description": "Optional Ming-3.0 0.5B — Conversational American Male Storyteller (locked 06_ming_guy voice)",
        "ming_task": "TTS",
        "ref_wav": str(VOICE_REFS_DIR / "ming_guy.wav"),
        "ref_text": "What actually happens if every shred of friction on Earth vanishes for ten seconds?",
        "cfg": 2.0,
        "sigma": 0.25,
        "temperature": 0.0,
        "max_length": 45,
        "seed": 1895,
    },
    "ming-george": {
        "backend": "ming",
        "description": "Optional Ming-3.0 0.5B — Built-in British Male Storyteller (UK_George, 44.1kHz)",
        "ming_task": "IP",
        "ming_ip": "UK_George",
        "cfg": 2.0,
        "sigma": 0.25,
        "temperature": 0.0,
        "max_length": 45,
        "seed": 1895,
    },
    "ming-emma": {
        "backend": "ming",
        "description": "Optional Ming-3.0 0.5B — Built-in American Female Narrator (US_Emma, 44.1kHz)",
        "ming_task": "IP",
        "ming_ip": "US_Emma",
        "cfg": 2.0,
        "sigma": 0.25,
        "temperature": 0.0,
        "max_length": 45,
        "seed": 1895,
    },
    "ming-charlotte": {
        "backend": "ming",
        "description": "Optional Ming-3.0 0.5B — Built-in British Female Documentary Narrator (UK_Charlotte, 44.1kHz)",
        "ming_task": "IP",
        "ming_ip": "UK_Charlotte",
        "cfg": 2.0,
        "sigma": 0.25,
        "temperature": 0.0,
        "max_length": 45,
        "seed": 1895,
    },
    "ming-custom": {
        "backend": "ming",
        "description": "Optional Ming-3.0 0.5B — Custom Voice Design via --ming-style or per-line 'mingInstruction' (voice-locked per speaker)",
        "ming_task": "FREEFORM",
        "ming_instruction": (
            "Speak in a natural, conversational American male storyteller voice with "
            "engaging energy, crisp diction, and human rhythm."
        ),
        "cfg": 2.0,
        "sigma": 0.25,
        "temperature": 0.0,
        "max_length": 45,
        "seed": 1895,
    },
    "ming-clone": {
        "backend": "ming",
        "description": "Optional Ming-3.0 0.5B — Zero-shot Human Voice Cloning (pass --ref-wav and --ref-text)",
        "ming_task": "TTS",
        "cfg": 2.0,
        "sigma": 0.25,
        "temperature": 0.0,
        "max_length": 45,
        "seed": 1895,
    },
    "drama3": {
        "backend": "audiocpp_drama3",
        "description": "Fish Audio Drama 3 (35B MoE, 44.1kHz, #1 Open-Weights TTS) — Expressive Human Acting & Inline Directions",
        "drama_task": "tts",
        "temperature": 0.90,
        "top_p": 0.90,
        "top_k": 4097,
        "max_tokens": 360,
        "seed": 22,
    },
    "drama3-elderly": {
        "backend": "audiocpp_drama3",
        "description": "Fish Audio Drama 3 (35B MoE) — Authentic Elderly Grandfather (MOSS-cast 71y ref + Drama 3 emotional acting)",
        "drama_task": "clon",
        "ref_wav": str(VOICE_REFS_DIR / "elderly_dad.wav"),
        "ref_text": (
            "Oh, look at this place. You went to all this trouble just for an old man like me. "
            "You know, your mother used to light those same white candles every year before dinner."
        ),
        "drama_direction": "[soft breath] [weathered, raspy old grandfather, voice catching gently with warm nostalgia and quiet wonder]",
        "temperature": 0.95,
        "top_p": 0.90,
        "top_k": 4097,
        "max_tokens": 220,
        "seed": 202,
    },
    "drama3-daniel": {
        "backend": "audiocpp_drama3",
        "description": "Fish Audio Drama 3 (35B MoE) — Warm, Lively Authentic 30s American Male (MOSS-cast ref + expressive Drama 3 acting)",
        "drama_task": "clon",
        "ref_wav": str(VOICE_REFS_DIR / "warm_daniel.wav"),
        "ref_text": (
            "Hey there, take your time coming in, okay? I got everything set up inside just the way you like it. "
            "Come sit down, I made your favorite and I have been looking forward to tonight all week."
        ),
        "drama_direction": "[cheerful, warm, smiling genuinely, warm conversational energy]",
        "temperature": 0.94,
        "top_p": 0.90,
        "top_k": 4097,
        "max_tokens": 300,
        "seed": 606,
    },
    "drama3-clone": {
        "backend": "audiocpp_drama3",
        "description": "Fish Audio Drama 3 (35B MoE) — Zero-shot Expressive Voice Cloning + Acting Directions (--ref-wav & --ref-text)",
        "drama_task": "clon",
        "temperature": 0.90,
        "top_p": 0.90,
        "top_k": 4097,
        "max_tokens": 360,
        "seed": 101,
    },
    "moss-design": {
        "backend": "audiocpp_moss",
        "description": "MOSS-VoiceGenerator (Apache-2.0, Q8_0 GPU) — Cinematic Voice Design from Natural Language Description",
        "moss_instruction": (
            "A warm, natural American storyteller speaking conversationally in a quiet movie scene "
            "with genuine human rhythm and authentic emotional expression."
        ),
        "temperature": 1.5,
        "top_p": 0.6,
        "top_k": 50,
        "seed": 101,
    },
    "qwen3-design": {
        "backend": "audiocpp_qwen3",
        "description": "Qwen3-TTS-12Hz-1.7B-VoiceDesign (Apache-2.0, Q8_0 GPU) — Expressive Age/Character Voice Design",
        "qwen_instruction": (
            "Very old 82-year-old grandpa, gravelly, slightly trembling and breathy old-man voice, "
            "gentle warm nostalgia, speaking softly in one smooth breath."
        ),
        "temperature": 0.9,
        "top_p": 1.0,
        "top_k": 50,
        "seed": 505,
    },
    "firered-design": {
        "backend": "audiocpp_firered",
        "description": "FireRedTTS3-Instruct (Apache-2.0, Q8_0 GPU) — Structured Voice Design & Acoustic Editing",
        "firered_instruction": (
            "A warm, natural American storyteller with expressive human cadence and clear diction."
        ),
        "guidance_scale": 1.8,
        "num_inference_steps": 12,
        "seed": 101,
    },
    "kokoro-michael": {
        "backend": "kokoro",
        "description": "Optional fast CPU ONNX voice (PyKokoro am_michael, en-us)",
        "kokoro_voice": "am_michael",
        "lang": "en-us",
        "speed": 1.0,
    },
    "kokoro-onyx": {
        "backend": "kokoro",
        "description": "Optional fast CPU ONNX deep voice (PyKokoro am_onyx, en-us)",
        "kokoro_voice": "am_onyx",
        "lang": "en-us",
        "speed": 1.0,
    },
    "kokoro-george": {
        "backend": "kokoro",
        "description": "Optional fast CPU ONNX British voice (PyKokoro bm_george, en-gb)",
        "kokoro_voice": "bm_george",
        "lang": "en-gb",
        "speed": 1.0,
    },
}

VOICE_ALIASES: dict[str, str] = {
    "guy": "guy",
    "default": "guy",
    "voice1": "guy",
    "chatterbox-guy": "guy",
    "george": "george",
    "george_uk": "george",
    "george-uk": "george",
    "true-story": "george",
    "true_story": "george",
    "truestory": "george",
    "fictional-story": "george",
    "fictional_story": "george",
    "fictionalstory": "george",
    "ryan_uk": "george",
    "voice5": "george",
    "chatterbox-george": "george",
    "female": "female",
    "science": "female",
    "default-female": "female",
    "chatterbox-female": "female",
    "voice6": "female",
    "aria": "female",
    "genderless": "genderless",
    "androgynous": "genderless",
    "neutral": "genderless",
    "ming": "ming-guy",
    "ming3": "ming-guy",
    "ming-guy": "ming-guy",
    "06_ming_guy": "ming-guy",
    "ming-storyteller": "ming-guy",
    "ming-george": "ming-george",
    "ming-uk-george": "ming-george",
    "uk-george": "ming-george",
    "uk_george": "ming-george",
    "emma": "ming-emma",
    "ming-emma": "ming-emma",
    "ming-us-emma": "ming-emma",
    "us-emma": "ming-emma",
    "us_emma": "ming-emma",
    "ming-female": "ming-emma",
    "charlotte": "ming-charlotte",
    "ming-charlotte": "ming-charlotte",
    "ming-uk-charlotte": "ming-charlotte",
    "uk-charlotte": "ming-charlotte",
    "uk_charlotte": "ming-charlotte",
    "custom": "ming-custom",
    "ming-custom": "ming-custom",
    "ming-freeform": "ming-custom",
    "ming-clone": "ming-clone",
    "drama3": "drama3",
    "drama-3": "drama3",
    "fish-drama3": "drama3",
    "drama3-elderly": "drama3-elderly",
    "elderly-dad": "drama3-elderly",
    "old-man": "drama3-elderly",
    "drama3-daniel": "drama3-daniel",
    "drama3-clone": "drama3-clone",
    "moss": "moss-design",
    "moss-design": "moss-design",
    "moss-voicegen": "moss-design",
    "qwen3": "qwen3-design",
    "qwen3-design": "qwen3-design",
    "qwen3-voicedesign": "qwen3-design",
    "firered": "firered-design",
    "firered-design": "firered-design",
    "fireredtts3": "firered-design",
    "kokoro-michael": "kokoro-michael",
    "kokoro-onyx": "kokoro-onyx",
    "kokoro-george": "kokoro-george",
}

ARCHETYPE_TO_VOICE: dict[str, str] = {
    "true-story": "drama3",
    "true_story": "drama3",
    "fictional-story": "drama3",
    "fictional_story": "drama3",
    "science": "female",
    "pick-one-fate": "guy",
    "unhinged-what-if": "guy",
    "monkeys-paw-deal": "guy",
}

# Built-in Dual-Spelling Lexicon:
# Feeds phonetic respellings to TTS while preserving original display spelling in captions.json and meta.json.
DEFAULT_PRONUNCIATION_LEXICON: dict[str, str] = {
    "joules": "jewels",
    "joule": "jewel",
    "kilojoules": "kilo-jewels",
    "megajoules": "mega-jewels",
    "gigajoules": "giga-jewels",
    "terajoules": "tera-jewels",
    "joaquín": "Wah-keen",
    "joaquin": "Wah-keen",
    "cádiz": "Kuh-deez",
    "cadiz": "Kuh-deez",
    "vallandigham": "Vuh-lan-dig-ham",
    "steininger": "Shty-ninger",
    "kahoot": "Kuh-hoot",
    "meme": "meem",
    "memes": "meems",
    "gif": "ghif",
    "gifs": "ghifs",
    "epitome": "eh-pit-oh-mee",
    "hyperbole": "hy-per-buh-lee",
    "facade": "fuh-sahd",
    "debacle": "duh-bah-kul",
    "cache": "kash",
    "niche": "neesh",
    "nuclear": "noo-klee-er",
    "draught": "draft",
    "colonel": "kernel",
    "corps": "core",
    "coup": "koo",
    "faux": "foe",
    "queue": "kyoo",
    "quinoa": "keen-wah",
    "gyro": "yee-roh",
    "schadenfreude": "shah-den-froy-duh",
    "bourgeois": "boor-zhwah",
    "rendezvous": "rahn-day-voo",
    "okene": "Okenay",
    "centauri": "Centaurai",
    "nebulae": "nebulai",
    "laniakea": "Laniakeha",
}


def resolve_voice_key(voice_arg: str | None, archetype_arg: str | None) -> str:
    if voice_arg:
        low = voice_arg.lower().strip()
        if low in VOICE_ALIASES:
            return VOICE_ALIASES[low]
        if low in VOICE_PROFILES:
            return low
    if archetype_arg:
        low_arch = archetype_arg.lower().strip()
        if low_arch in ARCHETYPE_TO_VOICE:
            return ARCHETYPE_TO_VOICE[low_arch]
    return "guy"


def find_chatterbox_ckpt() -> str:
    env_ckpt = os.environ.get("CHATTERBOX_CKPT")
    if env_ckpt and Path(env_ckpt).is_dir():
        return env_ckpt
    hub_dir = Path.home() / ".cache/huggingface/hub/models--ResembleAI--chatterbox/snapshots"
    if hub_dir.is_dir():
        for snap in sorted(hub_dir.iterdir(), reverse=True):
            if (snap / "t3_cfg.safetensors").exists() and (snap / "s3gen.safetensors").exists():
                return str(snap)
    raise RuntimeError(
        "Offline Chatterbox weights not found under ~/.cache/huggingface/hub/models--ResembleAI--chatterbox/snapshots/. "
        "Set CHATTERBOX_CKPT to the snapshot directory."
    )


def find_ming_paths() -> tuple[str, str, str]:
    """Locate (python_bin, repo_dir, checkpoint_dir) for local offline Ming-3.0-tts-0.5b."""
    py_candidates = [
        os.environ.get("MING_TTS_PYTHON", ""),
        str(Path.home() / "miniconda3/envs/ming-tts/bin/python"),
        str(Path.home() / "anaconda3/envs/ming-tts/bin/python"),
    ]
    py_bin = next((p for p in py_candidates if p and Path(p).is_file()), None)
    if not py_bin:
        raise RuntimeError(
            "Ming-3.0-tts Python environment not found (expected ~/miniconda3/envs/ming-tts/bin/python). "
            "Set MING_TTS_PYTHON if installed elsewhere."
        )

    repo_candidates = [
        os.environ.get("MING_TTS_REPO", ""),
        str(Path.home() / ".local/share/ming-3.0-tts"),
    ]
    repo_dir = next((p for p in repo_candidates if p and (Path(p) / "ming_tts.py").is_file()), None)
    if not repo_dir:
        raise RuntimeError(
            "Ming-3.0-tts repo not found (expected ~/.local/share/ming-3.0-tts/ming_tts.py). "
            "Set MING_TTS_REPO to the cloned inclusionAI/Ming-3.0-tts directory."
        )

    env_ckpt = os.environ.get("MING_TTS_CKPT")
    if env_ckpt and (Path(env_ckpt) / "model.safetensors").exists():
        return py_bin, repo_dir, env_ckpt

    hub_dir = Path.home() / ".cache/huggingface/hub/models--inclusionAI--Ming-3.0-tts-0.5b/snapshots"
    if hub_dir.is_dir():
        for snap in sorted(hub_dir.iterdir(), reverse=True):
            if (snap / "model.safetensors").exists() and (snap / "campplus.onnx").exists():
                return py_bin, repo_dir, str(snap)
    raise RuntimeError(
        "Offline Ming-3.0-tts-0.5b weights not found under "
        "~/.cache/huggingface/hub/models--inclusionAI--Ming-3.0-tts-0.5b/snapshots/. "
        "Set MING_TTS_CKPT to the snapshot directory."
    )


def _to_audiocpp_path(p: str, is_win_exe: bool) -> str:
    if not is_win_exe:
        return str(Path(p).resolve())
    proc = subprocess.run(["wslpath", "-w", str(Path(p).resolve())], capture_output=True, text=True, check=True)
    return proc.stdout.strip()


def _resolve_audiocpp_roots() -> list[Path]:
    """Return candidate audio.cpp install roots (AUDIOCPP_ROOT env var, standard home dirs, and WSL2 Windows dirs)."""
    roots: list[Path] = []
    env_root = os.environ.get("AUDIOCPP_ROOT", "").strip()
    if env_root:
        roots.append(Path(env_root))
    roots.append(Path.home() / ".local/share/audio-cpp")
    roots.append(Path.home() / ".local/audio-cpp")
    for wsl_cand in sorted(glob.glob("/mnt/c/Users/*/.local/audio-cpp")):
        roots.append(Path(wsl_cand))
    deduped: list[Path] = []
    for r in roots:
        if r not in deduped:
            deduped.append(r)
    return deduped


def _audiocpp_work_root(cli_bin: str, is_win: bool) -> Path:
    if not is_win:
        return Path(tempfile.gettempdir())
    # Place temp files next to the Windows audiocpp_cli.exe install root so Windows CUDA can access them directly
    return Path(cli_bin).resolve().parent.parent / "work"


def find_audiocpp_paths(model_kind: str) -> tuple[str, str, bool]:
    """Locate (audiocpp_cli_bin, model_gguf_path, is_windows_exe) for local audio.cpp models."""
    roots = _resolve_audiocpp_roots()
    cli_candidates = [os.environ.get("AUDIOCPP_CLI", "")]
    for root in roots:
        cli_candidates.append(str(root / "bin/audiocpp_cli.exe"))
        cli_candidates.append(str(root / "bin/audiocpp_cli"))
    cli_bin = next((c for c in cli_candidates if c and Path(c).is_file()), None)
    if not cli_bin:
        raise RuntimeError(
            "audio.cpp CLI binary not found. Set AUDIOCPP_ROOT or AUDIOCPP_CLI "
            "(checked ~/.local/share/audio-cpp, ~/.local/audio-cpp, and /mnt/c/Users/*/.local/audio-cpp)."
        )
    is_win = cli_bin.lower().endswith(".exe")

    if model_kind == "drama3":
        model_candidates = [os.environ.get("DRAMA3_GGUF", "")]
        for root in roots:
            model_candidates.append(str(root / "models/Drama-3-GGUF/drama-3-backbone-8bit-F32-routers-experts-Q4_K_S.gguf"))
            model_candidates.append(str(root / "models/Drama-3-GGUF/drama-3-backbone-8bit-experts-Q4_K_S.gguf"))
        model_path = next((m for m in model_candidates if m and Path(m).is_file()), None)
        if not model_path:
            raise RuntimeError(
                "Fish Audio Drama 3 GGUF not found under $AUDIOCPP_ROOT/models/Drama-3-GGUF/. "
                "Set DRAMA3_GGUF or AUDIOCPP_ROOT."
            )
        return cli_bin, model_path, is_win

    if model_kind == "moss":
        model_candidates = [os.environ.get("MOSS_VOICEGEN_GGUF", "")]
        for root in roots:
            model_candidates.append(str(root / "models/MOSS-VoiceGenerator-GGUF/moss_voicegen_bf16_codec_f16_decode.gguf"))
        model_path = next((m for m in model_candidates if m and Path(m).is_file()), None)
        if not model_path:
            raise RuntimeError(
                "MOSS-VoiceGenerator GGUF not found under $AUDIOCPP_ROOT/models/MOSS-VoiceGenerator-GGUF/. "
                "Set MOSS_VOICEGEN_GGUF or AUDIOCPP_ROOT."
            )
        return cli_bin, model_path, is_win

    if model_kind == "qwen3":
        model_candidates = [os.environ.get("QWEN3_VOICEDESIGN_GGUF", "")]
        for root in roots:
            model_candidates.append(str(root / "models/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf"))
        model_path = next((m for m in model_candidates if m and Path(m).is_file()), None)
        if not model_path:
            raise RuntimeError(
                "Qwen3-TTS-12Hz-1.7B-VoiceDesign GGUF not found under "
                "$AUDIOCPP_ROOT/models/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/. "
                "Set QWEN3_VOICEDESIGN_GGUF or AUDIOCPP_ROOT."
            )
        return cli_bin, model_path, is_win

    if model_kind == "firered":
        model_candidates = [os.environ.get("FIRERED_INSTRUCT_GGUF", "")]
        for root in roots:
            model_candidates.append(str(root / "models/FireRedTTS3-Instruct-GGUF/fireredtts3-instruct-q8_0.gguf"))
        model_path = next((m for m in model_candidates if m and Path(m).is_file()), None)
        if not model_path:
            raise RuntimeError(
                "FireRedTTS3-Instruct GGUF not found under "
                "$AUDIOCPP_ROOT/models/FireRedTTS3-Instruct-GGUF/. "
                "Set FIRERED_INSTRUCT_GGUF or AUDIOCPP_ROOT."
            )
        return cli_bin, model_path, is_win

    raise ValueError(f"Unknown audio.cpp model kind: {model_kind!r}")


def run_audiocpp_drama3_jobs(jobs: list[dict]) -> None:
    """Synthesize Fish Audio Drama 3 (35B MoE) lines via audio.cpp with automatic per-speaker voice locking."""
    cli_bin, model_path, is_win = find_audiocpp_paths("drama3")
    work_root = _audiocpp_work_root(cli_bin, is_win)
    work_root.mkdir(parents=True, exist_ok=True)
    run_dir = Path(tempfile.mkdtemp(prefix="drama3_vo_", dir=str(work_root)))

    def _run_batch(batch_jobs: list[dict], task: str, tag: str) -> None:
        if not batch_jobs:
            return
        ref_cache: dict[str, str] = {}
        reqs = []
        for j in batch_jobs:
            req_id = f"line_{j['index']:03d}"
            direction = (j.get("dramaDirection") or "").strip()
            txt = f"{direction} {j['ttsText']}".strip() if direction else j["ttsText"]
            opts = {
                "max_tokens": int(j.get("dramaMaxTokens", 360)),
                "temperature": float(j.get("temperature", 0.90)),
                "top_p": float(j.get("topP", 0.90)),
                "top_k": int(j.get("topK", 4097)),
                "seed": int(j.get("seed", 42)) + int(j["index"]) * 13,
                "text_chunk_size": 400,
            }
            req: dict = {"id": req_id, "text": txt, "options": opts}
            if task == "clon":
                ref_wav = j.get("refWav")
                ref_text = j.get("refText")
                if not ref_wav or not Path(ref_wav).exists():
                    raise FileNotFoundError(f"Drama 3 voice cloning requires an existing --ref-wav (got: {ref_wav!r})")
                if not ref_text:
                    raise ValueError("Drama 3 voice cloning requires --ref-text matching the reference audio transcript.")
                ref_abs = str(Path(ref_wav).resolve())
                if ref_abs not in ref_cache:
                    local_ref = run_dir / f"ref_{len(ref_cache):03d}.wav"
                    shutil.copy2(ref_abs, local_ref)
                    ref_cache[ref_abs] = _to_audiocpp_path(str(local_ref), is_win)
                req["voice_ref"] = ref_cache[ref_abs]
                opts["reference_text"] = ref_text.strip()
            reqs.append(req)

        req_json = run_dir / f"reqs_{tag}.json"
        req_json.write_text(json.dumps({"requests": reqs}, indent=2), encoding="utf-8")
        out_dir = run_dir / f"out_{tag}"
        out_dir.mkdir(exist_ok=True)

        print(f"  [Local TTS] Running Fish Audio Drama 3 (35B MoE, task={task}, {tag}) on {len(batch_jobs)} line(s)...", flush=True)
        cmd = [
            cli_bin,
            "--family", "fish_drama3",
            "--task", task,
            "--mode", "offline",
            "--backend", "cuda",
            "--threads", "12",
            "--model", _to_audiocpp_path(model_path, is_win),
            "--session-option", "fish_drama3.codec_backend=cpu",
            "--session-option", "fish_drama3.context_length=2048",
            "--session-option", "fish_drama3.reuse_reference_prefill=true",
            "--moe-disk-experts", "false",
            "--moe-cpu-expert-layers", "40",
            "--request-sequence", _to_audiocpp_path(str(req_json), is_win),
            "--out-dir", _to_audiocpp_path(str(out_dir), is_win),
        ]
        subprocess.run(cmd, check=True)
        for j in batch_jobs:
            gen_wav = out_dir / f"line_{j['index']:03d}.wav"
            if not gen_wav.exists():
                raise RuntimeError(f"Drama 3 did not produce expected WAV: {gen_wav}")
            shutil.copy2(gen_wav, j["outWav"])

    try:
        # 1. Explicit-reference jobs run directly via --task clon
        clon_jobs = [j for j in jobs if j.get("refWav")]
        # 2. Native jobs without refWav: generate first line per speaker via --task tts,
        #    then voice-lock all subsequent lines of that speaker via --task clon!
        native_jobs = [j for j in jobs if not j.get("refWav")]
        anchor_jobs: list[dict] = []
        followup_jobs: list[dict] = []
        seen_speakers: dict[str, dict] = {}
        for j in native_jobs:
            spk_key = f"{j['voiceKey']}|{j.get('speaker', 'narrator')}"
            if spk_key not in seen_speakers:
                seen_speakers[spk_key] = j
                anchor_jobs.append(j)
            else:
                followup_jobs.append(j)

        if anchor_jobs:
            _run_batch(anchor_jobs, "tts", "anchors")
            for j in followup_jobs:
                spk_key = f"{j['voiceKey']}|{j.get('speaker', 'narrator')}"
                anc = seen_speakers[spk_key]
                j["refWav"] = anc["outWav"]
                j["refText"] = anc["displayText"]
                clon_jobs.append(j)

        if clon_jobs:
            _run_batch(clon_jobs, "clon", "clones")
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)


def run_audiocpp_moss_jobs(jobs: list[dict]) -> None:
    """Synthesize MOSS-VoiceGenerator (Apache-2.0, Q8_0 GPU) lines via audio.cpp."""
    cli_bin, model_path, is_win = find_audiocpp_paths("moss")
    work_root = _audiocpp_work_root(cli_bin, is_win)
    work_root.mkdir(parents=True, exist_ok=True)
    run_dir = Path(tempfile.mkdtemp(prefix="moss_vo_", dir=str(work_root)))

    try:
        reqs = []
        for j in jobs:
            reqs.append({
                "id": f"line_{j['index']:03d}",
                "text": j["ttsText"],
                "options": {
                    "language": "English",
                    "instruct": j.get("mossInstruction") or VOICE_PROFILES["moss-design"]["moss_instruction"],
                    "temperature": float(j.get("temperature", 1.5)),
                    "top_p": float(j.get("topP", 0.6)),
                    "top_k": int(j.get("topK", 50)),
                    "seed": int(j.get("seed", 101)) + int(j["index"]) * 13,
                },
            })
        req_json = run_dir / "reqs.json"
        req_json.write_text(json.dumps({"requests": reqs}, indent=2), encoding="utf-8")
        out_dir = run_dir / "out"
        out_dir.mkdir(exist_ok=True)

        print(f"  [Local TTS] Running MOSS-VoiceGenerator (Q8_0 CUDA) on {len(jobs)} line(s)...", flush=True)
        cmd = [
            cli_bin,
            "--family", "moss_voicegen",
            "--task", "vdes",
            "--mode", "offline",
            "--backend", "cuda",
            "--threads", "8",
            "--model", _to_audiocpp_path(model_path, is_win),
            "--session-option", "weight_type=q8_0",
            "--request-sequence", _to_audiocpp_path(str(req_json), is_win),
            "--out-dir", _to_audiocpp_path(str(out_dir), is_win),
        ]
        subprocess.run(cmd, check=True)
        for j in jobs:
            gen_wav = out_dir / f"line_{j['index']:03d}.wav"
            if not gen_wav.exists():
                raise RuntimeError(f"MOSS-VoiceGenerator did not produce expected WAV: {gen_wav}")
            shutil.copy2(gen_wav, j["outWav"])
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)


def run_audiocpp_qwen3_jobs(jobs: list[dict]) -> None:
    """Synthesize Qwen3-TTS-12Hz-1.7B-VoiceDesign (Apache-2.0, Q8_0 GPU) lines via audio.cpp."""
    cli_bin, model_path, is_win = find_audiocpp_paths("qwen3")
    work_root = _audiocpp_work_root(cli_bin, is_win)
    work_root.mkdir(parents=True, exist_ok=True)
    run_dir = Path(tempfile.mkdtemp(prefix="qwen3_vo_", dir=str(work_root)))

    try:
        reqs = []
        for j in jobs:
            reqs.append({
                "id": f"line_{j['index']:03d}",
                "text": j["ttsText"],
                "options": {
                    "language": "English",
                    "instruct": j.get("qwenInstruction") or VOICE_PROFILES["qwen3-design"]["qwen_instruction"],
                    "temperature": float(j.get("temperature", 0.9)),
                    "top_p": float(j.get("topP", 1.0)),
                    "top_k": int(j.get("topK", 50)),
                    "seed": int(j.get("seed", 505)) + int(j["index"]) * 13,
                },
            })
        req_json = run_dir / "reqs.json"
        req_json.write_text(json.dumps({"requests": reqs}, indent=2), encoding="utf-8")
        out_dir = run_dir / "out"
        out_dir.mkdir(exist_ok=True)

        print(f"  [Local TTS] Running Qwen3-TTS-1.7B-VoiceDesign (Q8_0 CUDA) on {len(jobs)} line(s)...", flush=True)
        cmd = [
            cli_bin,
            "--family", "qwen3_tts",
            "--task", "vdes",
            "--mode", "offline",
            "--backend", "cuda",
            "--threads", "8",
            "--model", _to_audiocpp_path(model_path, is_win),
            "--request-sequence", _to_audiocpp_path(str(req_json), is_win),
            "--out-dir", _to_audiocpp_path(str(out_dir), is_win),
        ]
        subprocess.run(cmd, check=True)
        for j in jobs:
            gen_wav = out_dir / f"line_{j['index']:03d}.wav"
            if not gen_wav.exists():
                raise RuntimeError(f"Qwen3-TTS-VoiceDesign did not produce expected WAV: {gen_wav}")
            shutil.copy2(gen_wav, j["outWav"])
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)


def run_audiocpp_firered_jobs(jobs: list[dict]) -> None:
    """Synthesize FireRedTTS3-Instruct (Apache-2.0, Q8_0 GPU) voice design or acoustic edits via audio.cpp."""
    cli_bin, model_path, is_win = find_audiocpp_paths("firered")
    work_root = _audiocpp_work_root(cli_bin, is_win)
    work_root.mkdir(parents=True, exist_ok=True)
    run_dir = Path(tempfile.mkdtemp(prefix="firered_vo_", dir=str(work_root)))

    try:
        for task, group in [
            ("vdes", [j for j in jobs if not j.get("sourceAudio")]),
            ("tts", [j for j in jobs if j.get("sourceAudio")]),
        ]:
            if not group:
                continue
            reqs = []
            for j in group:
                opts = {
                    "language": "English",
                    "template_name": "acoustic_edit" if j.get("sourceAudio") else "voice_design",
                    "instruct": j.get("fireredInstruction") or VOICE_PROFILES["firered-design"]["firered_instruction"],
                    "num_inference_steps": int(j.get("fireredSteps", 12)),
                    "guidance_scale": float(j.get("fireredCfg", 1.8)),
                    "seed": int(j.get("seed", 101)) + int(j["index"]) * 13,
                }
                req: dict = {"id": f"line_{j['index']:03d}", "text": j["ttsText"], "options": opts}
                if j.get("sourceAudio"):
                    local_src = run_dir / f"src_{j['index']:03d}.wav"
                    shutil.copy2(j["sourceAudio"], local_src)
                    req["audio"] = _to_audiocpp_path(str(local_src), is_win)
                reqs.append(req)
            req_json = run_dir / f"reqs_{task}.json"
            req_json.write_text(json.dumps({"requests": reqs}, indent=2), encoding="utf-8")
            out_dir = run_dir / f"out_{task}"
            out_dir.mkdir(exist_ok=True)

            print(f"  [Local TTS] Running FireRedTTS3-Instruct (Q8_0 CUDA, task={task}) on {len(group)} line(s)...", flush=True)
            cmd = [
                cli_bin,
                "--family", "fireredtts3",
                "--task", task,
                "--mode", "offline",
                "--backend", "cuda",
                "--threads", "8",
                "--session-option", "fireredtts3.mem_saver=true",
                "--model", _to_audiocpp_path(model_path, is_win),
                "--request-sequence", _to_audiocpp_path(str(req_json), is_win),
                "--out-dir", _to_audiocpp_path(str(out_dir), is_win),
            ]
            subprocess.run(cmd, check=True)
            for j in group:
                gen_wav = out_dir / f"line_{j['index']:03d}.wav"
                if not gen_wav.exists():
                    raise RuntimeError(f"FireRedTTS3-Instruct did not produce expected WAV: {gen_wav}")
                shutil.copy2(gen_wav, j["outWav"])
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)


def apply_pronunciation_lexicon(text: str, custom_map: dict[str, str] | None = None) -> str:
    """Replace known tricky words with phonetic respellings for TTS while keeping captions untouched."""
    lexicon = dict(DEFAULT_PRONUNCIATION_LEXICON)
    if custom_map:
        for k, v in custom_map.items():
            lexicon[k.lower().strip()] = "-".join(v.strip().split())

    def repl(match: re.Match) -> str:
        core = match.group(1)
        low = core.lower()
        if low in lexicon:
            return lexicon[low]
        return core

    return re.sub(r"(?<![\wÀ-ÿ])([\wÀ-ÿ]+)(?![\wÀ-ÿ])", repl, text)


def split_tts_chunks(text: str, max_chars: int = 260) -> list[str]:
    """Keep each Chatterbox generation well under T3's 1000-token cap without clipping long lines."""
    clean = " ".join(text.split()).strip()
    if len(clean) <= max_chars:
        return [clean]
    sentences = re.split(r"(?<=[.!?])\s+", clean)
    chunks: list[str] = []
    cur = ""
    for sent in sentences:
        if cur and len(cur) + 1 + len(sent) > max_chars:
            chunks.append(cur)
            cur = sent
        elif not cur:
            cur = sent
        else:
            cur = f"{cur} {sent}"
    if cur:
        chunks.append(cur)
    final_chunks: list[str] = []
    for ch in chunks:
        if len(ch) <= max_chars + 40:
            final_chunks.append(ch)
            continue
        clauses = re.split(r"(?<=[,;:])\s+", ch)
        sub = ""
        for cl in clauses:
            if sub and len(sub) + 1 + len(cl) > max_chars:
                final_chunks.append(sub)
                sub = cl
            elif not sub:
                sub = cl
            else:
                sub = f"{sub} {cl}"
        if sub:
            final_chunks.append(sub)
    return final_chunks or [clean]


def _write_pcm16_wav(path: str, samples_float, sr: int) -> None:
    import numpy as np

    arr = np.asarray(samples_float, dtype=np.float32).squeeze()
    arr = np.clip(arr, -1.0, 1.0)
    pcm = (arr * 32767.0).astype("<i2")
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(sr))
        wf.writeframes(pcm.tobytes())


def _read_pcm16_wav(path: str):
    import numpy as np

    with wave.open(path, "rb") as wf:
        sr = wf.getframerate()
        n = wf.getnframes()
        sw = wf.getsampwidth()
        raw = wf.readframes(n)
    if sw == 2:
        data = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    else:
        import soundfile as sf

        data, sr = sf.read(path, dtype="float32")
    return data.squeeze(), sr


def _find_conda_base() -> Path:
    for cand in [
        os.environ.get("CONDA_BASE", ""),
        str(Path.home() / "miniconda3"),
        str(Path.home() / "anaconda3"),
    ]:
        if cand and Path(cand).is_dir():
            return Path(cand)
    return Path.home() / "miniconda3"


def _wire_py310_site_packages() -> None:
    """Attach cached Python 3.10 packages (torch/chatterbox/pykokoro) when needed by the worker."""
    base = _find_conda_base()
    extra: list[str] = []
    sp310 = base / "lib/python3.10/site-packages"
    if sp310.is_dir():
        extra.append(str(sp310))
    for pat in [
        str(base / "pkgs/*/lib/python3.10/site-packages"),
        str(base / "pkgs/*/site-packages"),
        "/usr/lib/python3/dist-packages",
    ]:
        extra.extend(glob.glob(pat))
    for p in reversed(extra):
        if p not in sys.path:
            sys.path.insert(0, p)

    _orig_find_spec = importlib.util.find_spec
    importlib.util.find_spec = (
        lambda name, *a, **kw: None if name == "torchvision" else _orig_find_spec(name, *a, **kw)
    )


def run_worker_jobs(job_path: str) -> None:
    """Synthesize all requested lines in one persistent local TTS pass and save raw WAVs."""
    _wire_py310_site_packages()
    import numpy as np
    import torch

    payload = json.loads(Path(job_path).read_text(encoding="utf-8"))
    jobs = payload["jobs"]
    needs_cb = any(j["backend"] == "chatterbox" for j in jobs)
    needs_kokoro = any(j["backend"] == "kokoro" for j in jobs)

    cb_model = None
    builtin_conds = None
    conds_cache: dict[tuple[str | None, float], object] = {}

    if needs_cb:
        from chatterbox.tts import ChatterboxTTS

        ckpt = find_chatterbox_ckpt()
        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"  [Local TTS] Loading ChatterboxTTS offline on {device}...", flush=True)
        cb_model = ChatterboxTTS.from_local(ckpt, device=device)
        builtin_conds = cb_model.conds

    kokoro_pipes: dict[str, object] = {}
    if needs_kokoro:
        from pykokoro import GenerationConfig, KokoroPipeline, PipelineConfig

        model_path = Path.home() / ".cache/pykokoro/models/huggingface/v1.0/onnx/model.onnx"
        voices_path = Path.home() / ".cache/pykokoro/voices/huggingface/v1.0/voices.bin.npz"

        def get_kokoro(kvoice: str, lang: str, speed: float):
            key = f"{kvoice}|{lang}|{speed}"
            if key not in kokoro_pipes:
                kokoro_pipes[key] = KokoroPipeline(
                    PipelineConfig(
                        voice=kvoice,
                        model_path=model_path,
                        voices_path=voices_path,
                        provider="cpu",
                        generation=GenerationConfig(
                            speed=speed,
                            lang=lang,
                            pause_mode="auto",
                            pause_clause=0.22,
                            pause_sentence=0.45,
                            pause_variance=0.0,
                        ),
                    )
                )
            return kokoro_pipes[key]

    for j in jobs:
        out_wav = j["outWav"]
        tts_text = j["ttsText"]
        if j["backend"] == "kokoro":
            pipe = get_kokoro(j["kokoroVoice"], j["lang"], float(j.get("speed", 1.0)))
            res = pipe.run(tts_text)
            arr = np.asarray(res.audio, dtype=np.float32).squeeze()
            peak = float(np.max(np.abs(arr))) if arr.size else 1.0
            if peak > 1e-6:
                arr = arr * (0.90 / peak)
            _write_pcm16_wav(out_wav, arr, int(res.sample_rate))
            continue

        assert cb_model is not None
        ref_wav = j.get("refWav")
        exag = float(j["exaggeration"])
        cfg_w = float(j["cfgWeight"])
        temp = float(j["temperature"])
        seed = int(j.get("seed", 42))

        cache_key = (ref_wav, round(exag, 3))
        if cache_key not in conds_cache:
            if ref_wav:
                if not Path(ref_wav).exists():
                    raise FileNotFoundError(f"Missing voice reference WAV: {ref_wav}")
                cb_model.prepare_conditionals(ref_wav, exaggeration=exag)
                conds_cache[cache_key] = cb_model.conds
            else:
                cb_model.conds = builtin_conds
                conds_cache[cache_key] = builtin_conds
        else:
            cb_model.conds = conds_cache[cache_key]

        chunks_text = split_tts_chunks(tts_text)
        parts: list[np.ndarray] = []
        for c_idx, ch_txt in enumerate(chunks_text):
            torch.manual_seed(seed + int(j["index"]) * 13 + c_idx)
            if torch.cuda.is_available():
                torch.cuda.manual_seed_all(seed + int(j["index"]) * 13 + c_idx)
            wav_t = cb_model.generate(
                ch_txt,
                exaggeration=exag,
                cfg_weight=cfg_w,
                temperature=temp,
            )
            seg = wav_t.squeeze(0).detach().cpu().numpy().astype(np.float32)
            parts.append(seg)
            if c_idx < len(chunks_text) - 1:
                parts.append(np.zeros(int(0.18 * cb_model.sr), dtype=np.float32))
        combined = np.concatenate(parts) if len(parts) > 1 else parts[0]
        peak = float(np.max(np.abs(combined))) if combined.size else 1.0
        if peak > 1e-6:
            combined = combined * (0.90 / peak)
        _write_pcm16_wav(out_wav, combined, int(cb_model.sr))


def find_py310_worker_binary() -> tuple[str | None, dict[str, str] | None]:
    """Locate cached Python 3.10 runtime for legacy site-packages if chatterbox isn't in current Python."""
    base = _find_conda_base()
    candidates = sorted(
        glob.glob(str(base / "pkgs/python-3.10*/bin/python3.10")),
        reverse=True,
    )
    if not candidates:
        return None, None
    lib_dirs = [str(base / "lib")]
    lib_dirs.extend(sorted(glob.glob(str(base / "pkgs/libffi-*/lib")), reverse=True))
    env = dict(os.environ)
    old_ld = env.get("LD_LIBRARY_PATH", "")
    env["LD_LIBRARY_PATH"] = ":".join(lib_dirs + ([old_ld] if old_ld else []))
    env["HF_HUB_OFFLINE"] = "1"
    env["TRANSFORMERS_OFFLINE"] = "1"
    return candidates[0], env


def run_ming_worker_jobs(job_path: str) -> None:
    """Synthesize Ming-3.0-tts-0.5b lines in one persistent offline GPU pass with cross-line voice locking."""
    import random
    import numpy as np
    import torch

    payload = json.loads(Path(job_path).read_text(encoding="utf-8"))
    jobs = payload["jobs"]
    repo_dir = payload["mingRepo"]
    ckpt_dir = payload["mingCkpt"]

    if repo_dir not in sys.path:
        sys.path.insert(0, repo_dir)

    from ming_tts import MingTTS

    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    print(f"  [Local TTS] Loading Ming-3.0-tts-0.5b offline on {device}...", flush=True)
    model = MingTTS(ckpt_dir, device=device, text_normalization=True, cache_prompts=True)

    # Cache (anchor_wav_path, anchor_text) per FREEFORM/STYLE voice so Lines 1..N clone Line 0's exact voice via task="TTS"
    style_anchors: dict[tuple[str, str], tuple[str, str]] = {}
    anchor_tmp_dir = Path(tempfile.mkdtemp(prefix="ming_anchors_"))

    def _reseed(base_seed: int, line_idx: int, attempt: int = 0) -> None:
        s = base_seed + line_idx * 13 + attempt * 97
        random.seed(s)
        np.random.seed(s)
        torch.manual_seed(s)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(s)

    def _word_count(t: str) -> int:
        return len(re.findall(r"[A-Za-z0-9]+", t))

    def _synth_checked(synth_kwargs: dict, base_seed: int, line_idx: int, text_for_len: str):
        min_dur_s = max(0.45, _word_count(text_for_len) * 0.16)
        best_arr = None
        for attempt in range(3):
            _reseed(base_seed, line_idx, attempt)
            wav_t = model.synthesize(**synth_kwargs)
            arr = wav_t.squeeze().detach().cpu().float().numpy()
            dur_s = len(arr) / float(model.sample_rate)
            if best_arr is None or len(arr) > len(best_arr):
                best_arr = arr
            if dur_s >= min_dur_s:
                return arr
            print(
                f"  [Local TTS] Ming-3.0 early stop on line {line_idx} ({dur_s:.2f}s < {min_dur_s:.2f}s), retrying ({attempt + 1}/2)...",
                flush=True,
            )
        return best_arr

    try:
        for j in jobs:
            out_wav = j["outWav"]
            tts_text = j["ttsText"]
            task = str(j.get("mingTask", "IP")).upper()
            cfg = float(j.get("mingCfg", 2.0))
            sigma = float(j.get("mingSigma", 0.25))
            temperature = float(j.get("temperature", 0.0))
            max_length = int(j.get("mingMaxLength", 45))
            seed = int(j.get("seed", 1895))
            line_idx = int(j["index"])

            if task == "IP":
                arr = _synth_checked(
                    dict(
                        task="IP",
                        text=tts_text,
                        language_id="en",
                        controls={"ip": j["mingIp"]},
                        use_zero_spk_emb=True,
                        cfg=cfg,
                        sigma=sigma,
                        temperature=temperature,
                        max_length=max_length,
                    ),
                    seed,
                    line_idx,
                    tts_text,
                )
            elif task == "TTS":
                ref_wav = j.get("refWav")
                ref_text = j.get("refText")
                if not ref_wav or not Path(ref_wav).exists():
                    raise FileNotFoundError(f"Ming-3.0 voice cloning requires an existing --ref-wav (got: {ref_wav!r})")
                if not ref_text:
                    raise ValueError("Ming-3.0 voice cloning requires --ref-text matching the reference audio transcript.")
                clean_ref_text = ref_text.strip()
                if clean_ref_text and clean_ref_text[-1] not in ".!?":
                    clean_ref_text += "."
                arr = _synth_checked(
                    dict(
                        task="TTS",
                        text=tts_text,
                        language_id="en",
                        prompt_wav_path=ref_wav,
                        prompt_text=clean_ref_text + " ",
                        use_spk_emb=True,
                        cfg=cfg,
                        sigma=sigma,
                        temperature=temperature,
                        max_length=max_length,
                    ),
                    seed,
                    line_idx,
                    tts_text,
                )
            elif task in ("FREEFORM", "VOICE_DESIGN", "STYLE"):
                instr = j.get("mingInstruction") or ""
                lock_key = (j["voiceKey"], j.get("speaker", "narrator"), instr)
                if lock_key not in style_anchors:
                    # Synthesize the first complete sentence via FREEFORM/VOICE_DESIGN as a clean voice anchor,
                    # then clone that exact speaker via pure task="TTS" for any remaining sentences & all later lines.
                    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", tts_text.strip()) if s.strip()]
                    anchor_sent = sents[0] if sents else tts_text.strip()
                    rest_text = " ".join(sents[1:]).strip() if len(sents) > 1 else ""

                    anchor_kwargs = dict(
                        task="FREEFORM" if task == "FREEFORM" else "VOICE_DESIGN",
                        text=anchor_sent,
                        language_id="en",
                        use_zero_spk_emb=True,
                        cfg=cfg,
                        sigma=sigma,
                        temperature=temperature,
                        max_length=max_length,
                    )
                    if task == "FREEFORM":
                        anchor_kwargs["instruction"] = instr
                    else:
                        anchor_kwargs["controls"] = {"style": instr}

                    anchor_arr = _synth_checked(anchor_kwargs, seed, line_idx, anchor_sent)
                    anchor_wav = str(anchor_tmp_dir / f"anchor_{len(style_anchors)}.wav")
                    _write_pcm16_wav(anchor_wav, anchor_arr, int(model.sample_rate))
                    clean_anchor_txt = anchor_sent.strip()
                    if clean_anchor_txt and clean_anchor_txt[-1] not in ".!?":
                        clean_anchor_txt += "."
                    style_anchors[lock_key] = (anchor_wav, clean_anchor_txt + " ")

                    if rest_text:
                        rest_arr = _synth_checked(
                            dict(
                                task="TTS",
                                text=rest_text,
                                language_id="en",
                                prompt_wav_path=anchor_wav,
                                prompt_text=clean_anchor_txt + " ",
                                use_spk_emb=True,
                                cfg=cfg,
                                sigma=sigma,
                                temperature=temperature,
                                max_length=max_length,
                            ),
                            seed,
                            line_idx + 1000,
                            rest_text,
                        )
                        pause = np.zeros(int(0.14 * model.sample_rate), dtype=np.float32)
                        arr = np.concatenate([anchor_arr, pause, rest_arr])
                    else:
                        arr = anchor_arr
                else:
                    anchor_wav, anchor_txt = style_anchors[lock_key]
                    arr = _synth_checked(
                        dict(
                            task="TTS",
                            text=tts_text,
                            language_id="en",
                            prompt_wav_path=anchor_wav,
                            prompt_text=anchor_txt,
                            use_spk_emb=True,
                            cfg=cfg,
                            sigma=sigma,
                            temperature=temperature,
                            max_length=max_length,
                        ),
                        seed,
                        line_idx,
                        tts_text,
                    )
            else:
                raise ValueError(f"Unsupported Ming-3.0 task: {task!r}")

            _write_pcm16_wav(out_wav, arr, int(model.sample_rate))
    finally:
        shutil.rmtree(anchor_tmp_dir, ignore_errors=True)


def synthesize_batch_local(jobs: list[dict]) -> None:
    """Run synthesis locally offline, routing Drama 3, MOSS, Qwen3, FireRedTTS3, Ming-3.0, and Chatterbox/Kokoro jobs."""
    drama3_jobs = [j for j in jobs if j["backend"] == "audiocpp_drama3"]
    moss_jobs = [j for j in jobs if j["backend"] == "audiocpp_moss"]
    qwen3_jobs = [j for j in jobs if j["backend"] == "audiocpp_qwen3"]
    firered_jobs = [j for j in jobs if j["backend"] == "audiocpp_firered"]
    ming_jobs = [j for j in jobs if j["backend"] == "ming"]
    cb_kokoro_jobs = [j for j in jobs if j["backend"] not in ("ming", "audiocpp_drama3", "audiocpp_moss", "audiocpp_qwen3", "audiocpp_firered")]

    if drama3_jobs:
        run_audiocpp_drama3_jobs(drama3_jobs)

    if moss_jobs:
        run_audiocpp_moss_jobs(moss_jobs)

    if qwen3_jobs:
        run_audiocpp_qwen3_jobs(qwen3_jobs)

    if firered_jobs:
        run_audiocpp_firered_jobs(firered_jobs)

    if ming_jobs:
        py_bin, repo_dir, ckpt_dir = find_ming_paths()
        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as tmp:
            json.dump({"jobs": ming_jobs, "mingRepo": repo_dir, "mingCkpt": ckpt_dir}, tmp, indent=2)
            job_path = tmp.name
        try:
            env = dict(os.environ)
            env["HF_HUB_OFFLINE"] = "1"
            env["TRANSFORMERS_OFFLINE"] = "1"
            subprocess.run(
                [py_bin, str(Path(__file__).resolve()), "--_ming_worker", job_path],
                env=env,
                check=True,
            )
        finally:
            if os.path.exists(job_path):
                os.remove(job_path)

    if cb_kokoro_jobs:
        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as tmp:
            json.dump({"jobs": cb_kokoro_jobs}, tmp, indent=2)
            job_path = tmp.name

        try:
            has_native_cb = importlib.util.find_spec("chatterbox") is not None
            if has_native_cb:
                run_worker_jobs(job_path)
                return

            py310_bin, worker_env = find_py310_worker_binary()
            if py310_bin and worker_env is not None:
                subprocess.run(
                    [py310_bin, str(Path(__file__).resolve()), "--_worker", job_path],
                    env=worker_env,
                    check=True,
                )
                return

            # Fallback: attempt in-process with legacy 3.10 path wiring
            run_worker_jobs(job_path)
        finally:
            if os.path.exists(job_path):
                os.remove(job_path)


def align_words_to_display(display_text: str, whisper_words: list[dict], dur_s: float) -> list[dict]:
    """
    Align every display_text word 1:1 onto Whisper's word-level timestamps so:
    1) Original display spelling, capitalization, hyphenation, numbers, and punctuation are preserved,
    2) Compound spoken numbers/hyphens (e.g. '2013,' <-> 'twenty thirteen', 'four-foot' <-> 'four -foot')
       capture the full merged time range, and
    3) Zero words are ever dropped from captions.json even on ASR misses.
    """
    script_tokens = display_text.split()
    if not script_tokens:
        return []
    if not whisper_words:
        # Fallback proportional spread if ASR returned no word segments
        weights = [max(1, len(t)) for t in script_tokens]
        total_w = sum(weights)
        out = []
        acc = 0.0
        for tok, w in zip(script_tokens, weights):
            s = (acc / total_w) * dur_s
            acc += w
            e = min(dur_s, max(s + 0.04, (acc / total_w) * dur_s))
            out.append({"text": tok, "start": s, "end": e})
        return out

    # First merge sub-tokens in Whisper (like "'s" or "-foot" with no leading space) into prior word
    merged_w: list[dict] = []
    for ww in whisper_words:
        raw_text = ww["raw_text"]
        t_clean = raw_text.strip()
        if not t_clean:
            continue
        is_continuation = merged_w and (
            not raw_text.startswith(" ")
            or t_clean.startswith(("'", "-", "%", ",", ".", "!", "?"))
        )
        if is_continuation:
            merged_w[-1]["text"] += t_clean
            merged_w[-1]["end"] = max(merged_w[-1]["end"], float(ww["end"]))
        else:
            merged_w.append(
                {
                    "text": t_clean,
                    "start": float(ww["start"]),
                    "end": float(ww["end"]),
                }
            )

    norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
    s_norm = [norm(tok) for tok in script_tokens]
    w_norm = [norm(w["text"]) for w in merged_w]

    sm = difflib.SequenceMatcher(a=s_norm, b=w_norm, autojunk=False)
    assigned: list[tuple[float, float] | None] = [None] * len(script_tokens)

    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                assigned[i1 + k] = (merged_w[j1 + k]["start"], merged_w[j1 + k]["end"])
        elif tag == "replace":
            n_s = i2 - i1
            n_w = j2 - j1
            if n_s == n_w:
                for k in range(n_s):
                    assigned[i1 + k] = (merged_w[j1 + k]["start"], merged_w[j1 + k]["end"])
            elif n_s > 0 and n_w > 0:
                span_start = merged_w[j1]["start"]
                span_end = max(span_start + 0.04 * n_s, merged_w[j2 - 1]["end"])
                weights = [max(1, len(s_norm[idx]) or len(script_tokens[idx])) for idx in range(i1, i2)]
                tot = sum(weights)
                cur = span_start
                for idx, wt in zip(range(i1, i2), weights):
                    nxt = cur + (span_end - span_start) * (wt / tot)
                    assigned[idx] = (cur, max(cur + 0.04, nxt))
                    cur = nxt

    # Fill any unmatched ("delete") tokens linearly from neighboring anchored spans
    n = len(assigned)
    i = 0
    while i < n:
        if assigned[i] is not None:
            i += 1
            continue
        j = i
        while j < n and assigned[j] is None:
            j += 1
        lo = assigned[i - 1][1] if i > 0 and assigned[i - 1] is not None else 0.0
        hi = assigned[j][0] if j < n and assigned[j] is not None else dur_s
        if hi <= lo:
            hi = min(dur_s, lo + 0.06 * (j - i))
        weights = [max(1, len(script_tokens[k])) for k in range(i, j)]
        tot = sum(weights)
        cur = lo
        for k, wt in zip(range(i, j), weights):
            nxt = cur + (hi - lo) * (wt / tot)
            assigned[k] = (cur, max(cur + 0.04, nxt))
            cur = nxt
        i = j

    # Guarantee strictly monotonic, valid intervals within [0, dur_s]
    out_words: list[dict] = []
    prev_start = 0.0
    for tok, span in zip(script_tokens, assigned):
        assert span is not None
        s = max(prev_start, min(dur_s - 0.04, span[0]))
        e = min(dur_s, max(s + 0.04, span[1]))
        out_words.append({"text": tok, "start": s, "end": e})
        prev_start = s
    return out_words


def enforce_countdown_spacing(samples, words: list[dict], step_sec: float = 0.65):
    """If a line ends with 'Three, two, one' / '3, 2, 1' and step_sec > 0, pace each count at step_sec."""
    import numpy as np

    if step_sec <= 0:
        return samples, words
    norm_tok = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
    if len(words) < 3:
        return samples, words
    tail3 = [norm_tok(w["text"]) for w in words[-3:]]
    if tail3 not in (["three", "two", "one"], ["3", "2", "1"]):
        return samples, words

    w3, w2, w1 = words[-3], words[-2], words[-1]

    def find_quiet_split(a_start: float, a_end: float, b_start: float, arr) -> int:
        lo = max(0, int(max(a_start + 0.22, a_end - 0.10) * SR))
        hi = min(len(arr) - 1, int((b_start + 0.03) * SR))
        if hi <= lo:
            return max(0, min(len(arr) - 1, int(b_start * SR)))
        win = max(1, int(0.015 * SR))
        seg = np.abs(arr[lo:hi])
        if len(seg) > win:
            env = np.convolve(seg, np.ones(win) / win, mode="valid")
            return lo + int(np.argmin(env)) + win // 2
        return lo + int(np.argmin(seg))

    split1 = find_quiet_split(w3["start"], w3["end"], w2["start"], samples)
    pad1_s = max(0.0, step_sec - (w2["start"] - w3["start"]))
    pad1_n = int(round(pad1_s * SR))
    if pad1_n > 0:
        samples = np.concatenate([samples[:split1], np.zeros(pad1_n, dtype=np.float32), samples[split1:]])
        w3["end"] = min(w3["end"], round(split1 / SR, 3))
        w2["start"] += pad1_s
        w2["end"] += pad1_s
        w1["start"] += pad1_s
        w1["end"] += pad1_s

    split2 = find_quiet_split(w2["start"], w2["end"], w1["start"], samples)
    pad2_s = max(0.0, 2.0 * step_sec - (w1["start"] - w3["start"]))
    pad2_n = int(round(pad2_s * SR))
    if pad2_n > 0:
        samples = np.concatenate([samples[:split2], np.zeros(pad2_n, dtype=np.float32), samples[split2:]])
        w2["end"] = min(w2["end"], round(split2 / SR, 3))
        w1["start"] += pad2_s
        w1["end"] += pad2_s

    return samples, words


def phonemize_words_espeak(text: str) -> list[tuple[str, str]]:
    """Return [(clean_word, ipa_phonemes)] using espeak-ng."""
    norm_text = re.sub(r"(?<=\d),(?=\d)", "", text)
    norm_text = re.sub(r"\$(\d+)", r"\1 dollars", norm_text)
    norm_text = re.sub(r"(\d+)\.(\d+)", lambda m: f"{m.group(1)} point " + " ".join(m.group(2)), norm_text)
    clean_text = re.sub(r"[^\w\s'-]", " ", norm_text)
    words = [w for w in clean_text.split() if w.strip("-'")]
    if not words or not shutil.which("espeak-ng"):
        return []
    out = []
    for w in words:
        proc = subprocess.run(
            ["espeak-ng", "-q", "--ipa", w],
            capture_output=True,
            text=True,
            check=False,
        )
        ipa = re.sub(r"[ˈˌː\s]", "", proc.stdout.strip())
        out.append((w, ipa))
    return out


def analyze_and_audit_lines(
    line_records: list[dict],
) -> tuple[list[dict], list[list[dict]]]:
    """
    Single faster-whisper pass (word_timestamps=True) per synthesized line:
    1) Extracts word timestamps for align_words_to_display(), AND
    2) Performs IPA pronunciation audit against espeak-ng without prompt biasing.
    """
    import numpy as np
    from faster_whisper import WhisperModel
    from scipy.signal import resample_poly

    model = WhisperModel("base.en", device="cpu", compute_type="int8", local_files_only=True)
    issues: list[dict] = []
    per_line_words: list[list[dict]] = []

    for rec in line_records:
        samples_48k = rec["samples"]
        dur_s = len(samples_48k) / SR
        audio_16k = resample_poly(samples_48k, 1, 3).astype("float32")
        segments, _ = model.transcribe(audio_16k, word_timestamps=True)
        seg_list = list(segments)

        raw_whisper_words = []
        for s in seg_list:
            for w in (s.words or []):
                raw_whisper_words.append(
                    {
                        "raw_text": w.word,
                        "start": float(w.start),
                        "end": float(w.end),
                    }
                )

        aligned_words = align_words_to_display(rec["displayText"], raw_whisper_words, dur_s)
        # Refine clause-final word ends that Whisper clips early before acoustic decay (e.g. "anniversary.")
        hop10 = int(0.01 * SR)
        if len(samples_48k) > hop10:
            rms10 = np.array(
                [float(np.sqrt(np.mean(samples_48k[k:k + hop10] ** 2))) for k in range(0, len(samples_48k) - hop10, hop10)]
            )
            for wi, w in enumerate(aligned_words):
                next_start = aligned_words[wi + 1]["start"] if wi + 1 < len(aligned_words) else dur_s
                if next_start - w["end"] > 0.35:
                    k = int(w["end"] / 0.01)
                    k_max = min(len(rms10) - 1, int((next_start - 0.08) / 0.01))
                    last_act = k
                    while k <= k_max and rms10[k] > 0.016:
                        last_act = k
                        k += 1
                    if last_act * 0.01 > w["end"] + 0.04:
                        w["end"] = round(last_act * 0.01, 3)
        per_line_words.append(aligned_words)

        if not rec["audit"]:
            continue

        heard_text = " ".join(s.text.strip() for s in seg_list).strip()
        heard_text = re.sub(r"[/\\|]+", " ", heard_text).strip()

        # Compare against ttsText whenever a pronunciation respelling was explicitly supplied
        expected_ref = rec["ttsText"] if rec["hasPronOverride"] else rec["displayText"]
        exp_pairs = phonemize_words_espeak(expected_ref)
        hrd_pairs = phonemize_words_espeak(heard_text)
        if not exp_pairs:
            continue
        if len(exp_pairs) >= 2 and len(hrd_pairs) < max(1, len(exp_pairs) // 3):
            issues.append(
                {
                    "lineIndex": rec["index"],
                    "lineId": rec["id"],
                    "expectedWords": expected_ref,
                    "expectedIpa": "".join(p[1] for p in exp_pairs),
                    "heardWords": heard_text or "<empty>",
                    "heardIpa": "".join(p[1] for p in hrd_pairs),
                    "phonemeSimilarity": 0.0,
                    "fullExpected": expected_ref,
                    "fullHeard": heard_text,
                }
            )
            continue
        if not hrd_pairs:
            continue

        override_tokens: set[str] = set()
        if rec["hasPronOverride"]:
            disp_norm = {w.lower() for w, _ in phonemize_words_espeak(rec["displayText"])}
            override_tokens = {w.lower() for w, _ in exp_pairs if w.lower() not in disp_norm}

        exp_ipas = [p[1] for p in exp_pairs]
        hrd_ipas = [p[1] for p in hrd_pairs]
        sm = difflib.SequenceMatcher(a=exp_ipas, b=hrd_ipas, autojunk=False)
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag != "replace":
                continue
            exp_chunk_words = [exp_pairs[k][0] for k in range(i1, i2)]
            hrd_chunk_words = [hrd_pairs[k][0] for k in range(j1, j2)]
            exp_chunk_ipa = "".join(exp_ipas[i1:i2])
            hrd_chunk_ipa = "".join(hrd_ipas[j1:j2])
            if not exp_chunk_ipa or not hrd_chunk_ipa:
                continue

            sim = difflib.SequenceMatcher(None, exp_chunk_ipa, hrd_chunk_ipa).ratio()
            max_word_len = max((len(w) for w in exp_chunk_words), default=0)
            if sim < 0.62 and max_word_len >= 4:
                # Explicitly respelled proper nouns / loanwords can yield alternate valid ASR
                # spellings (e.g. "Okenay" -> "Okane"); accept if consonant + coarse syllable shape match.
                if override_tokens and any(w.lower() in override_tokens for w in exp_chunk_words):
                    ipa_vowels = r"[aeiouyæɑɒɔəɛɜɪʊʌɐɨɵœɶʉɯɤʏɘɚɝː]+"
                    exp_cons = re.sub(ipa_vowels, "", exp_chunk_ipa)
                    hrd_cons = re.sub(ipa_vowels, "", hrd_chunk_ipa)
                    exp_coarse = re.sub(ipa_vowels, "V", exp_chunk_ipa)
                    hrd_coarse = re.sub(ipa_vowels, "V", hrd_chunk_ipa)
                    cons_sim = difflib.SequenceMatcher(None, exp_cons, hrd_cons).ratio() if (exp_cons and hrd_cons) else 0.0
                    coarse_sim = difflib.SequenceMatcher(None, exp_coarse, hrd_coarse).ratio()
                    if cons_sim >= 0.75 and coarse_sim >= 0.70:
                        continue
                issues.append(
                    {
                        "lineIndex": rec["index"],
                        "lineId": rec["id"],
                        "expectedWords": " ".join(exp_chunk_words),
                        "expectedIpa": exp_chunk_ipa,
                        "heardWords": " ".join(hrd_chunk_words),
                        "heardIpa": hrd_chunk_ipa,
                        "phonemeSimilarity": round(sim, 3),
                        "fullExpected": expected_ref,
                        "fullHeard": heard_text,
                    }
                )

    return issues, per_line_words


def clean_level_line(samples_48k):
    """Trim silence cleanly, high-pass sub-rumble, level active speech to -15 dBFS, and transparently limit isolated plosive spikes."""
    import numpy as np
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    from scipy.signal import butter, sosfiltfilt

    samples_48k = np.asarray(samples_48k, dtype=np.float32)
    if samples_48k.size > 64:
        sos = butter(2, 65.0 / (SR / 2.0), btype="highpass", output="sos")
        samples_48k = sosfiltfilt(sos, samples_48k).astype(np.float32)

    abs_s = np.abs(samples_48k)
    raw_peak = float(np.max(abs_s)) if abs_s.size else 0.0
    trim_thresh = min(0.008, max(0.002, raw_peak * 0.025))
    idx = np.where(abs_s > trim_thresh)[0]
    if len(idx) > 0:
        lead_pad = int(0.02 * SR)
        tail_pad = int(0.045 * SR)
        s0 = max(0, idx[0] - lead_pad)
        s1 = min(len(samples_48k), idx[-1] + tail_pad)
        samples_48k = samples_48k[s0:s1]

    act_thresh = min(0.015, max(0.004, raw_peak * 0.05))
    active = samples_48k[np.abs(samples_48k) > act_thresh]
    if active.size > 0:
        rms = float(np.sqrt(np.mean(active ** 2)))
        if rms > 1e-5:
            gain = max(0.50, min(5.0, TARGET_ACTIVE_RMS / rms))
            samples_48k = samples_48k * gain

    peak = float(np.max(np.abs(samples_48k))) if samples_48k.size else 1.0
    if peak > MAX_PEAK:
        # Transparent lookahead peak envelope limiter (ducks only brief plosive transients, zero tanh distortion)
        env = maximum_filter1d(np.abs(samples_48k), size=int(0.012 * SR))
        env = uniform_filter1d(env, size=int(0.024 * SR))
        gain_curve = np.minimum(1.0, (MAX_PEAK * 0.995) / np.maximum(env, 1e-6))
        samples_48k = (samples_48k * gain_curve).astype(np.float32)
        peak2 = float(np.max(np.abs(samples_48k)))
        if peak2 > MAX_PEAK:
            samples_48k = samples_48k * (MAX_PEAK / peak2)
    return samples_48k.astype(np.float32)


def run_pipeline(args) -> None:
    if args.list_voices:
        print("Curated 100% Local Voice Presets (zero API keys):")
        for k, prof in VOICE_PROFILES.items():
            print(f"  {k:<18} -> {prof['description']}")
        print("\nOptional Example Archetype Shorthand (--archetype <id>):")
        print("  true-story / fictional-story -> drama3 (Fish Audio Drama 3 35B MoE)")
        print("  science                      -> female (Chatterbox expressive female)")
        print("  pick-one-fate / other        -> guy    (Chatterbox conversational male)")
        print("\nCinematic Voice Acting Presets (local audio.cpp GPU + host RAM):")
        print("  drama3, drama3-elderly, drama3-daniel, drama3-clone, moss-design, qwen3-design, firered-design")
        return

    if not args.slug:
        sys.exit("error: --slug is required (e.g. --slug my-reel)")

    import numpy as np
    from scipy.signal import resample_poly

    raw_lines = []
    script_pronunciations: dict[str, str] = {}
    script_archetype: str | None = None
    script_voice: str | None = None

    if args.script:
        data = json.loads(Path(args.script).read_text(encoding="utf-8"))
        if isinstance(data, dict):
            raw_lines = data.get("lines", [])
            script_pronunciations = data.get("pronunciations", {})
            script_archetype = data.get("archetype")
            script_voice = data.get("voice")
        elif isinstance(data, list):
            raw_lines = data
        else:
            sys.exit("error: --script JSON must be a list of strings/objects or {'lines': [...]}")
    elif args.text:
        raw_lines = [args.text]
    else:
        sys.exit("error: provide either --text '...' or --script path/to/script.json")

    effective_archetype = args.archetype or script_archetype
    default_voice_key = resolve_voice_key(args.voice or script_voice, effective_archetype)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    prepared_lines: list[dict] = []
    with tempfile.TemporaryDirectory(prefix="chatterbox_vo_") as tmp_dir:
        jobs: list[dict] = []
        for i, item in enumerate(raw_lines):
            line_cfg = {"text": item} if isinstance(item, str) else dict(item)
            display_text = line_cfg.get("text", "").strip()
            if not display_text:
                continue

            merged_pron = {**script_pronunciations, **(line_cfg.get("pronunciations") or {})}
            tts_text = line_cfg.get("ttsText") or apply_pronunciation_lexicon(display_text, merged_pron)

            line_voice_raw = None if args.override_voice else line_cfg.get("voice")
            vkey = resolve_voice_key(line_voice_raw, None) if line_voice_raw else default_voice_key
            prof = VOICE_PROFILES[vkey]

            gap_before = float(line_cfg.get("gapBefore", 0.0))
            default_gap = 0.65 if (i == 0 or display_text.endswith(("?", "!"))) else 0.55
            gap_after = float(line_cfg.get("gapAfter", default_gap))
            countdown_step_s = float(line_cfg.get("countdownStepSec", 0.65))

            tmp_wav = str(Path(tmp_dir) / f"line_{i:03d}.wav")
            job = {
                "index": i,
                "id": line_cfg.get("id", f"line_{i}"),
                "speaker": line_cfg.get("speaker", "narrator"),
                "voiceKey": vkey,
                "backend": prof["backend"],
                "displayText": display_text,
                "ttsText": tts_text,
                "hasPronOverride": tts_text != display_text,
                "gapBefore": gap_before,
                "gapAfter": gap_after,
                "countdownStepSec": countdown_step_s,
                "outWav": tmp_wav,
            }
            if prof["backend"] == "chatterbox":
                job.update(
                    {
                        "refWav": line_cfg.get("refWav") or args.ref_wav or prof["ref_wav"],
                        "exaggeration": float(
                            line_cfg.get("exaggeration", args.exaggeration if args.exaggeration is not None else prof["exaggeration"])
                        ),
                        "cfgWeight": float(
                            line_cfg.get("cfgWeight", args.cfg_weight if args.cfg_weight is not None else prof["cfg_weight"])
                        ),
                        "temperature": float(
                            line_cfg.get("temperature", args.temperature if args.temperature is not None else prof["temperature"])
                        ),
                        "seed": int(line_cfg.get("seed", args.seed if args.seed is not None else prof["seed"])),
                    }
                )
            elif prof["backend"] == "ming":
                explicit_style = line_cfg.get("mingInstruction") or args.ming_style
                ming_task = line_cfg.get(
                    "mingTask",
                    "FREEFORM" if explicit_style else prof["ming_task"],
                )
                job.update(
                    {
                        "mingTask": ming_task,
                        "mingIp": line_cfg.get("mingIp", prof.get("ming_ip")),
                        "mingInstruction": explicit_style or prof.get("ming_instruction"),
                        "refWav": line_cfg.get("refWav") or args.ref_wav or prof.get("ref_wav"),
                        "refText": line_cfg.get("refText") or args.ref_text or prof.get("ref_text"),
                        "mingCfg": float(
                            line_cfg.get("mingCfg", args.ming_cfg if args.ming_cfg is not None else prof.get("cfg", 2.0))
                        ),
                        "mingSigma": float(
                            line_cfg.get("mingSigma", args.ming_sigma if args.ming_sigma is not None else prof.get("sigma", 0.25))
                        ),
                        "mingMaxLength": int(
                            line_cfg.get("mingMaxLength", args.ming_max_length if args.ming_max_length is not None else prof.get("max_length", 45))
                        ),
                        "temperature": float(
                            line_cfg.get("temperature", args.temperature if args.temperature is not None else prof.get("temperature", 0.0))
                        ),
                        "seed": int(line_cfg.get("seed", args.seed if args.seed is not None else prof.get("seed", 1895))),
                    }
                )
            elif prof["backend"] == "audiocpp_drama3":
                job.update(
                    {
                        "dramaDirection": line_cfg.get("dramaDirection") or args.drama_direction or prof.get("drama_direction"),
                        "refWav": line_cfg.get("refWav") or args.ref_wav or prof.get("ref_wav"),
                        "refText": line_cfg.get("refText") or args.ref_text or prof.get("ref_text"),
                        "dramaMaxTokens": int(line_cfg.get("maxTokens", prof.get("max_tokens", 360))),
                        "topP": float(line_cfg.get("topP", prof.get("top_p", 0.90))),
                        "topK": int(line_cfg.get("topK", prof.get("top_k", 4097))),
                        "temperature": float(
                            line_cfg.get("temperature", args.temperature if args.temperature is not None else prof.get("temperature", 0.90))
                        ),
                        "seed": int(line_cfg.get("seed", args.seed if args.seed is not None else prof.get("seed", 42))),
                    }
                )
            elif prof["backend"] == "audiocpp_moss":
                job.update(
                    {
                        "mossInstruction": line_cfg.get("mossInstruction") or args.moss_style or prof.get("moss_instruction"),
                        "topP": float(line_cfg.get("topP", prof.get("top_p", 0.6))),
                        "topK": int(line_cfg.get("topK", prof.get("top_k", 50))),
                        "temperature": float(
                            line_cfg.get("temperature", args.temperature if args.temperature is not None else prof.get("temperature", 1.5))
                        ),
                        "seed": int(line_cfg.get("seed", args.seed if args.seed is not None else prof.get("seed", 101))),
                    }
                )
            elif prof["backend"] == "audiocpp_qwen3":
                job.update(
                    {
                        "qwenInstruction": line_cfg.get("qwenInstruction") or args.qwen_style or prof.get("qwen_instruction"),
                        "topP": float(line_cfg.get("topP", prof.get("top_p", 1.0))),
                        "topK": int(line_cfg.get("topK", prof.get("top_k", 50))),
                        "temperature": float(
                            line_cfg.get("temperature", args.temperature if args.temperature is not None else prof.get("temperature", 0.9))
                        ),
                        "seed": int(line_cfg.get("seed", args.seed if args.seed is not None else prof.get("seed", 505))),
                    }
                )
            elif prof["backend"] == "audiocpp_firered":
                job.update(
                    {
                        "fireredInstruction": line_cfg.get("fireredInstruction") or args.firered_style or prof.get("firered_instruction"),
                        "sourceAudio": line_cfg.get("sourceAudio"),
                        "fireredCfg": float(line_cfg.get("guidanceScale", prof.get("guidance_scale", 1.8))),
                        "fireredSteps": int(line_cfg.get("steps", prof.get("num_inference_steps", 12))),
                        "seed": int(line_cfg.get("seed", args.seed if args.seed is not None else prof.get("seed", 101))),
                    }
                )
            else:
                job.update(
                    {
                        "kokoroVoice": prof["kokoro_voice"],
                        "lang": prof["lang"],
                        "speed": float(line_cfg.get("speed", prof["speed"])),
                    }
                )
            jobs.append(job)

        if not jobs:
            sys.exit("error: no non-empty lines to synthesize")

        print(f"Synthesizing {len(jobs)} line(s) locally offline (default voice: {default_voice_key})...", flush=True)
        synthesize_batch_local(jobs)

        for job in jobs:
            raw_sig, raw_sr = _read_pcm16_wav(job["outWav"])
            if raw_sr != SR:
                up = SR // int(np.gcd(SR, raw_sr))
                down = raw_sr // int(np.gcd(SR, raw_sr))
                sig_48k = resample_poly(raw_sig, up, down).astype(np.float32)
            else:
                sig_48k = raw_sig.astype(np.float32)
            sig_48k = clean_level_line(sig_48k)
            prepared_lines.append(
                {
                    **job,
                    "samples": sig_48k,
                    "audit": not args.skip_pronunciation_audit,
                }
            )

    pronunciation_issues, per_line_words = analyze_and_audit_lines(prepared_lines)

    all_samples: list[np.ndarray] = []
    captions: list[dict] = []
    meta_lines: list[dict] = []
    meta_words: list[dict] = []
    cursor_s = 0.0

    for rec, words in zip(prepared_lines, per_line_words):
        samples, words = enforce_countdown_spacing(rec["samples"], words, step_sec=rec.get("countdownStepSec", 0.65))

        gap_before = rec["gapBefore"]
        gap_after = rec["gapAfter"]
        if gap_before > 0:
            all_samples.append(np.zeros(int(round(gap_before * SR)), dtype=np.float32))
            cursor_s += gap_before

        line_dur_s = len(samples) / SR
        line_start_s = cursor_s
        line_end_s = cursor_s + line_dur_s

        for w in words:
            abs_start = round(line_start_s + w["start"], 3)
            abs_end = round(line_start_s + w["end"], 3)
            start_ms = int(round(abs_start * 1000))
            end_ms = int(round(abs_end * 1000))
            prefix = " " if len(captions) > 0 else ""
            captions.append(
                {
                    "text": f"{prefix}{w['text']}",
                    "startMs": start_ms,
                    "endMs": end_ms,
                    "timestampMs": int(round((start_ms + end_ms) / 2)),
                    "confidence": 1.0,
                }
            )
            meta_words.append(
                {
                    "word": w["text"],
                    "start": abs_start,
                    "end": abs_end,
                    "lineIndex": rec["index"],
                    "speaker": rec["speaker"],
                }
            )

        meta_lines.append(
            {
                "index": rec["index"],
                "id": rec["id"],
                "speaker": rec["speaker"],
                "voice": rec["voiceKey"],
                "text": rec["displayText"],
                "ttsText": rec["ttsText"],
                "startSec": round(line_start_s, 3),
                "endSec": round(line_end_s, 3),
                "sceneEndSec": round(line_end_s + gap_after, 3),
                "durationSec": round(line_dur_s, 3),
                "gapAfterSec": round(gap_after, 3),
                "startFrame": int(round(line_start_s * FPS)),
                "endFrame": int(round(line_end_s * FPS)),
                "sceneEndFrame": int(round((line_end_s + gap_after) * FPS)),
            }
        )

        all_samples.append(samples)
        if gap_after > 0:
            all_samples.append(np.zeros(int(round(gap_after * SR)), dtype=np.float32))
        cursor_s = line_end_s + gap_after

    full_audio = np.concatenate(all_samples) if all_samples else np.zeros(SR, dtype=np.float32)
    peak = float(np.max(np.abs(full_audio)))
    if peak > MAX_PEAK:
        full_audio = full_audio * (MAX_PEAK / peak)

    wav_path = out_dir / f"{args.slug}.wav"
    mp3_path = out_dir / f"{args.slug}.mp3"
    captions_path = out_dir / f"{args.slug}.captions.json"
    meta_path = out_dir / f"{args.slug}.meta.json"

    _write_pcm16_wav(str(wav_path), full_audio, SR)
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(wav_path),
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "192k",
            str(mp3_path),
        ],
        check=True,
    )

    total_sec = round(len(full_audio) / SR, 3)
    total_frames = int(np.ceil(total_sec * FPS))

    captions_path.write_text(json.dumps(captions, indent=2), encoding="utf-8")
    meta = {
        "slug": args.slug,
        "fps": FPS,
        "voice": default_voice_key,
        "archetype": effective_archetype,
        "durationInSeconds": total_sec,
        "durationInFrames": total_frames,
        "audioMp3": f"voiceover/{args.slug}.mp3",
        "audioWav": f"voiceover/{args.slug}.wav",
        "captionsJson": f"voiceover/{args.slug}.captions.json",
        "pronunciationIssues": pronunciation_issues,
        "lines": meta_lines,
        "words": meta_words,
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print(f"Voiceover generated: {mp3_path} ({total_sec:.2f}s / {total_frames} frames @ {FPS}fps, voice={default_voice_key})")
    print(f"Captions JSON:       {captions_path} ({len(captions)} words)")
    print(f"Metadata JSON:       {meta_path} ({len(meta_lines)} lines)")
    for ln in meta_lines:
        print(
            f"  [Line {ln['index']} | {ln['id']}] speech {ln['startSec']:5.2f}s-{ln['endSec']:5.2f}s "
            f"(frames {ln['startFrame']:4d}-{ln['endFrame']:4d}, holdUntil {ln['sceneEndFrame']:4d} / {ln['sceneEndSec']:5.2f}s) "
            f"({ln['voice']} / {ln['speaker']}): {ln['text']}"
        )

    if pronunciation_issues:
        print("\n⚠️  PRONUNCIATION AUDIT DETECTED POTENTIAL MISREADS (Whisper + espeak-ng IPA):")
        for iss in pronunciation_issues:
            print(
                f"  - Line {iss['lineIndex']} ({iss['lineId']}): expected {iss['expectedWords']!r} "
                f"(/{iss['expectedIpa']}/) but Whisper heard {iss['heardWords']!r} (/{iss['heardIpa']}/, "
                f"sim={iss['phonemeSimilarity']}).\n"
                f"    Fix: add '\"pronunciations\": {{\"{iss['expectedWords']}\": \"<phonetic-respelling>\"}}' "
                f"to this line in your script JSON (or DEFAULT_PRONUNCIATION_LEXICON)."
            )
        if not args.allow_mispronunciation:
            sys.exit(2)
    elif not args.skip_pronunciation_audit:
        print("✅ Pronunciation Audit PASSED (faster-whisper + espeak-ng IPA round-trip verified all lines).")


def main() -> None:
    parser = argparse.ArgumentParser(description="100% Local Offline TTS (Chatterbox default + optional Ming-3.0) + Remotion Captions + Pronunciation QA")
    parser.add_argument("--slug", type=str, help="Output base filename slug (e.g. my-reel)")
    parser.add_argument("--text", type=str, help="Single narration text string")
    parser.add_argument("--script", type=str, help="Path to JSON script file")
    parser.add_argument(
        "--voice",
        type=str,
        default=None,
        help=(
            "Voice preset: Chatterbox ('guy', 'george', 'female', 'genderless'), "
            "cinematic audio.cpp ('drama3', 'drama3-clone', 'drama3-elderly', 'drama3-daniel', 'moss-design', 'firered-design', 'qwen3-design'), "
            "Ming-3.0 ('ming-guy', 'ming-george', 'ming-emma', 'ming-charlotte', 'ming-custom', 'ming-clone'), "
            "or Kokoro ('kokoro-michael', 'kokoro-onyx', 'kokoro-george')"
        ),
    )
    parser.add_argument(
        "--archetype",
        type=str,
        default=None,
        help="Optional example archetype shorthand ('true-story' / 'fictional-story' -> 'drama3', 'science' -> 'female', others -> 'guy'); --voice takes precedence",
    )
    parser.add_argument(
        "--override-voice",
        action="store_true",
        help="Override any per-line 'voice' fields inside the script JSON with --voice / --archetype",
    )
    parser.add_argument("--ref-wav", type=str, default=None, help="Reference WAV path for voice cloning (drama3-clone, ming-clone, or chatterbox)")
    parser.add_argument("--ref-text", type=str, default=None, help="Exact transcript of --ref-wav (required for drama3-clone / ming-clone)")
    parser.add_argument("--drama-direction", type=str, default=None, help="Bracketed inline acting direction for Fish Audio Drama 3 (e.g. '[warm, smiling softly]')")
    parser.add_argument("--moss-style", type=str, default=None, help="Natural-language character/voice description for MOSS-VoiceGenerator")
    parser.add_argument("--qwen-style", type=str, default=None, help="Natural-language character/voice description for Qwen3-TTS-1.7B-VoiceDesign")
    parser.add_argument("--firered-style", type=str, default=None, help="Natural-language character/edit description for FireRedTTS3-Instruct")
    parser.add_argument("--ming-style", type=str, default=None, help="Natural-language delivery instruction for Ming FREEFORM/VOICE_DESIGN")
    parser.add_argument("--ming-cfg", type=float, default=None, help="Ming-3.0 CFG scale override (default 2.0)")
    parser.add_argument("--ming-sigma", type=float, default=None, help="Ming-3.0 flow-matching sigma override (default 0.25)")
    parser.add_argument("--ming-max-length", type=int, default=None, help="Ming-3.0 max semantic words per fragment (default 45)")
    parser.add_argument("--exaggeration", type=float, default=None, help="Chatterbox expressiveness override")
    parser.add_argument("--cfg-weight", type=float, default=None, help="Chatterbox CFG weight override")
    parser.add_argument("--temperature", type=float, default=None, help="Sampling temperature override")
    parser.add_argument("--seed", type=int, default=None, help="Deterministic RNG seed override")
    parser.add_argument("--rate", type=str, default=None, help="Legacy flag accepted for compatibility (ignored)")
    parser.add_argument("--pitch", type=str, default=None, help="Legacy flag accepted for compatibility (ignored)")
    parser.add_argument("--out-dir", type=str, default="public/voiceover", help="Output directory")
    parser.add_argument("--list-voices", action="store_true", help="List local voice presets")
    parser.add_argument("--skip-pronunciation-audit", action="store_true", help="Skip IPA pronunciation check")
    parser.add_argument("--allow-mispronunciation", action="store_true", help="Warn instead of exiting non-zero on mismatch")
    parser.add_argument("--_worker", type=str, default=None, help=argparse.SUPPRESS)
    parser.add_argument("--_ming_worker", type=str, default=None, help=argparse.SUPPRESS)
    args = parser.parse_args()

    if args._ming_worker:
        run_ming_worker_jobs(args._ming_worker)
        return
    if args._worker:
        run_worker_jobs(args._worker)
        return
    run_pipeline(args)


if __name__ == "__main__":
    main()
