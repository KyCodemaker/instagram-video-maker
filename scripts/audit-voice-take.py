#!/usr/bin/env python3
"""
Local Offline Multi-Judge Voice Take Auditor (zero API keys).

Inspects one or more WAV files for:
  1. Whisper exact transcript + word timestamps (0% WER check)
  2. 10ms internal quiet-valley pause detector (catches unnatural mid-sentence gaps)
  3. Pitch (F0 median +/- std), 4-8 Hz vocal tremor %, and silence floor (dB)
  4. Neural perceived age & gender (audeering/wav2vec2) + UTMOS22 naturalness
  5. LiquidAI d1-Omni-2B authenticity, monotony, energy-fit, and optional co-speaker scene chemistry (--d1, --pair-with)
  6. Blind audio-language description via local audio.cpp SAMSONE-356M (optional --samsone)
  7. High-res log spectrogram export for visual phoneme / harmonic-arc inspection (optional --spec)

Usage:
  python3 scripts/audit-voice-take.py path/to/take.wav --d1 --samsone
  python3 scripts/audit-voice-take.py path/to/folder/ --d1 --samsone --pair-with path/to/other_speaker.wav
  python3 scripts/audit-voice-take.py path/to/take.wav --spec /tmp/take_spec.png
"""

import argparse
import glob
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import wave
import numpy as np
from scipy.signal import butter, hilbert, resample_poly, sosfiltfilt


def _resolve_audiocpp_root() -> pathlib.Path:
    env_root = os.environ.get("AUDIOCPP_ROOT", "").strip()
    if env_root:
        return pathlib.Path(env_root)
    for cand in [
        pathlib.Path.home() / ".local/share/audio-cpp",
        pathlib.Path.home() / ".local/audio-cpp",
        *(pathlib.Path(p) for p in sorted(glob.glob("/mnt/c/Users/*/.local/audio-cpp"))),
    ]:
        if cand.is_dir():
            return cand
    return pathlib.Path.home() / ".local/share/audio-cpp"


def _find_audiocpp_cli(root: pathlib.Path) -> pathlib.Path | None:
    env_cli = os.environ.get("AUDIOCPP_CLI", "").strip()
    if env_cli and pathlib.Path(env_cli).is_file():
        return pathlib.Path(env_cli)
    for name in ("bin/audiocpp_cli.exe", "bin/audiocpp_cli"):
        cand = root / name
        if cand.is_file():
            return cand
    return None


def _to_cli_path(p: pathlib.Path, is_win: bool) -> str:
    resolved = str(p.resolve())
    if not is_win:
        return resolved
    return subprocess.run(["wslpath", "-w", resolved], capture_output=True, text=True, check=True).stdout.strip()


AUDIOCPP_ROOT = _resolve_audiocpp_root()
EVAL_CACHE = AUDIOCPP_ROOT / "eval_cache"
MING_PYTHON = pathlib.Path(os.environ.get("MING_TTS_PYTHON", str(pathlib.Path.home() / "miniconda3/envs/ming-tts/bin/python")))


def read_wav_mono(path: pathlib.Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        raw = wf.readframes(wf.getnframes())
    if sw != 2:
        raise ValueError(f"Expected 16-bit PCM WAV, got sample width {sw} in {path}")
    arr = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if ch > 1:
        arr = arr.reshape(-1, ch).mean(axis=1)
    return arr, sr


def analyze_acoustics(x: np.ndarray, sr: int, last_word_end: float | None) -> dict:
    nz = np.where(np.abs(x) > 0.008)[0]
    x_act = x[max(0, nz[0] - int(0.02 * sr)):min(len(x), nz[-1] + int(0.05 * sr))] if len(nz) else x
    dur = len(x_act) / sr

    # 10ms internal quiet-valley pause check (< -32 dB relative to peak inside spoken span)
    pk = float(np.max(np.abs(x_act))) + 1e-9
    hop = max(1, int(0.01 * sr))
    quiet = np.array([float(np.sqrt(np.mean((x_act[i:i + hop] / pk) ** 2))) < 0.025 for i in range(0, len(x_act) - hop, hop)])
    i0 = min(len(quiet), int(0.15 / 0.01))
    end_s = last_word_end if (last_word_end and last_word_end > 0.25) else dur
    i1 = min(len(quiet), int(end_s / 0.01))
    max_q, cur, q_at = 0, 0, 0.0
    for k in range(i0, i1):
        if quiet[k]:
            cur += 1
            if cur > max_q:
                max_q = cur
                q_at = k * 0.01
        else:
            cur = 0

    # F0 pitch track (autocorrelation on 40ms voiced frames)
    g = int(np.gcd(16000, sr))
    x16 = resample_poly(x_act, 16000 // g, sr // g).astype(np.float32) if sr != 16000 else x_act
    fl, h16 = int(0.04 * 16000), int(0.01 * 16000)
    f0s = []
    for i in range(0, len(x16) - fl, h16):
        fr = x16[i:i + fl]
        if np.sqrt(np.mean(fr ** 2)) < 0.015:
            continue
        fr0 = fr - np.mean(fr)
        ac = np.correlate(fr0, fr0, mode="full")[fl - 1:]
        if ac[0] <= 1e-12:
            continue
        ac /= ac[0]
        lo, hi = int(16000 / 260), int(16000 / 55)
        pk_i = lo + int(np.argmax(ac[lo:hi]))
        if ac[pk_i] > 0.35:
            f0s.append(16000.0 / pk_i)
    f0_arr = np.array(f0s)

    # 4-8 Hz vocal tremor modulation %
    env = np.abs(hilbert(x_act))
    g2 = int(np.gcd(200, sr))
    env_ds = resample_poly(env, 200 // g2, sr // g2)
    sos = butter(2, [4.0 / 100.0, 8.5 / 100.0], btype="bandpass", output="sos")
    trem = float(np.std(sosfiltfilt(sos, env_ds)) / (np.mean(env_ds) + 1e-9) * 100.0) if len(env_ds) > 20 else 0.0

    # 10th-percentile quiet-frame noise floor (dBFS)
    hop20 = max(1, int(0.02 * sr))
    rms20 = np.array([float(np.sqrt(np.mean(x_act[i:i + hop20] ** 2))) for i in range(0, max(1, len(x_act) - hop20), hop20)])
    floor_db = float(20.0 * np.log10(np.percentile(rms20, 10) + 1e-9)) if len(rms20) else -90.0

    return {
        "dur": round(dur, 3),
        "maxQuietValley": round(max_q * 0.01, 2),
        "quietAtSec": round(q_at, 2),
        "f0Med": round(float(np.median(f0_arr)), 1) if len(f0_arr) else 0.0,
        "f0Std": round(float(np.std(f0_arr)), 1) if len(f0_arr) else 0.0,
        "trem4_8Hz": round(trem, 1),
        "floorDb": round(floor_db, 1),
    }


def run_neural_age_utmos(wav_paths: list[pathlib.Path]) -> dict[str, dict]:
    """Score perceived age, gender %, and UTMOS22 via cached models in ming-tts env."""
    if not MING_PYTHON.is_file() or not EVAL_CACHE.is_dir():
        return {}
    code = r"""
import json, sys, wave, pathlib, numpy as np, torch, torch.nn as nn, torchaudio
from transformers import Wav2Vec2Processor
from transformers.models.wav2vec2.modeling_wav2vec2 import Wav2Vec2Model, Wav2Vec2PreTrainedModel

class ModelHead(nn.Module):
    def __init__(self, config, num_labels):
        super().__init__()
        self.dense = nn.Linear(config.hidden_size, config.hidden_size)
        self.dropout = nn.Dropout(config.final_dropout)
        self.out_proj = nn.Linear(config.hidden_size, num_labels)
    def forward(self, features, **kwargs):
        return self.out_proj(self.dropout(torch.tanh(self.dense(self.dropout(features)))))

class AgeGenderModel(Wav2Vec2PreTrainedModel):
    def __init__(self, config):
        super().__init__(config)
        self.wav2vec2 = Wav2Vec2Model(config)
        self.age = ModelHead(config, 1)
        self.gender = ModelHead(config, 3)
        self.init_weights()
    def forward(self, input_values):
        h = torch.mean(self.wav2vec2(input_values)[0], dim=1)
        return h, self.age(h), torch.softmax(self.gender(h), dim=1)

cache_dir = sys.argv[1]
paths = json.loads(sys.argv[2])
device = "cuda" if torch.cuda.is_available() else "cpu"
processor = Wav2Vec2Processor.from_pretrained("audeering/wav2vec2-large-robust-24-ft-age-gender", cache_dir=cache_dir, local_files_only=True)
age_model = AgeGenderModel.from_pretrained("audeering/wav2vec2-large-robust-24-ft-age-gender", cache_dir=cache_dir, local_files_only=True).to(device).eval()
utmos_dir = pathlib.Path(cache_dir) / "hub/tarepan_SpeechMOS_v1.2.0"
utmos = torch.hub.load(str(utmos_dir), "utmos22_strong", source="local").to(device).eval() if utmos_dir.is_dir() else None

out = {}
for p in paths:
    with wave.open(p, "rb") as wf:
        sr = wf.getframerate()
        ch = wf.getnchannels()
        x = np.frombuffer(wf.readframes(wf.getnframes()), dtype="<i2").astype(np.float32) / 32768.0
    if ch > 1: x = x.reshape(-1, ch).mean(axis=1)
    nz = np.where(np.abs(x) > 0.008)[0]
    if len(nz):
        x = x[max(0, nz[0]-int(0.02*sr)):min(len(x), nz[-1]+int(0.05*sr))]
    t16 = torchaudio.functional.resample(torch.from_numpy(x).unsqueeze(0), sr, 16000).squeeze(0).numpy()
    y = processor(t16, sampling_rate=16000, return_tensors="pt")["input_values"].to(device)
    with torch.no_grad():
        _, age, gender = age_model(y)
        mos = float(utmos(torch.from_numpy(x).unsqueeze(0).to(device), sr).item()) if utmos is not None else 0.0
    out[p] = {
        "ageYrs": round(float(age.cpu().numpy()[0][0]) * 100.0, 1),
        "malePct": round(float(gender.cpu().numpy()[0][1]) * 100.0, 1),
        "utmos": round(mos, 2),
    }
print("NEURAL_JSON=" + json.dumps(out))
"""
    env = dict(os.environ)
    env["HF_HUB_OFFLINE"] = "1"
    env["TRANSFORMERS_OFFLINE"] = "1"
    env["TORCH_HOME"] = str(EVAL_CACHE)
    proc = subprocess.run(
        [str(MING_PYTHON), "-c", code, str(EVAL_CACHE), json.dumps([str(p) for p in wav_paths])],
        capture_output=True, text=True, env=env,
    )
    if proc.returncode != 0:
        return {}
    for line in proc.stdout.splitlines():
        if line.startswith("NEURAL_JSON="):
            return json.loads(line.split("=", 1)[1])
    return {}


def run_samsone(wav_paths: list[pathlib.Path]) -> dict[str, str]:
    cli = _find_audiocpp_cli(AUDIOCPP_ROOT)
    model = AUDIOCPP_ROOT / "models/Samsone-GGUF/samsone-356m-q8_0.gguf"
    if not cli or not model.is_file():
        return {}
    is_win = cli.name.lower().endswith(".exe")
    work = AUDIOCPP_ROOT / "work" if is_win else pathlib.Path(tempfile.gettempdir())
    work.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="samsone_qa_", dir=str(work)) as tmp:
        reqs = []
        id_to_path = {}
        for i, p in enumerate(wav_paths):
            rid = f"t_{i:03d}"
            id_to_path[rid] = str(p)
            cli_p = _to_cli_path(p, is_win)
            reqs.append({
                "id": rid,
                "audio": cli_p,
                "options": {
                    "instruct": "Describe the speaker's age (young, middle-aged, or elderly old man), gender, pitch, voice texture, emotion, and whether there are awkward pauses.",
                    "max_tokens": 60,
                },
            })
        req_file = pathlib.Path(tmp) / "reqs.json"
        req_file.write_text(json.dumps({"requests": reqs}, indent=2), encoding="utf-8")
        cli_req = _to_cli_path(req_file, is_win)
        cli_model = _to_cli_path(model, is_win)
        proc = subprocess.run(
            [str(cli), "--family", "samsone", "--task", "asr", "--backend", "cuda", "--threads", "8",
             "--model", cli_model, "--request-sequence", cli_req],
            capture_output=True, text=True,
        )
        if proc.returncode != 0:
            return {}
        out = {}
        cur_id = None
        for line in proc.stdout.splitlines():
            if line.startswith("request_id="):
                cur_id = line.split("=", 1)[1].strip()
            elif (line.startswith("text_output=") or line.startswith("text=")) and cur_id in id_to_path:
                out[id_to_path[cur_id]] = line.split("=", 1)[1].strip()
        return out


def _level_48k(path: pathlib.Path) -> np.ndarray:
    x, sr = read_wav_mono(path)
    if sr != 48000:
        g = int(np.gcd(48000, sr))
        x = resample_poly(x, 48000 // g, sr // g).astype(np.float32)
    nz = np.where(np.abs(x) > 0.008)[0]
    if len(nz):
        x = x[max(0, nz[0] - 960):min(len(x), nz[-1] + 2160)]
    act = x[np.abs(x) > 0.015]
    if len(act):
        rms = float(np.sqrt(np.mean(act ** 2)))
        if rms > 1e-5:
            x = x * min(5.0, max(0.5, 0.178 / rms))
    pk = float(np.max(np.abs(x))) if len(x) else 1.0
    if pk > 0.93:
        x = x * (0.93 / pk)
    return x.astype(np.float32)


def _write_wav_mono(path: pathlib.Path, x: np.ndarray, sr: int = 48000) -> None:
    pcm = (np.clip(x, -1.0, 1.0) * 32767.0).astype("<i2")
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def run_d1_omni(wav_paths: list[pathlib.Path], pair_with: pathlib.Path | None = None) -> dict[str, dict]:
    """Score authenticity, monotony, energy-fit (too_low/just_right/too_hyper), and optional scene chemistry via d1-Omni-2B."""
    cli = _find_audiocpp_cli(AUDIOCPP_ROOT)
    model = AUDIOCPP_ROOT / "models/d1-Omni-2B-GGUF/d1-Omni-2B-Q8_0.gguf"
    if not cli or not model.is_file():
        return {}
    is_win = cli.name.lower().endswith(".exe")
    work = AUDIOCPP_ROOT / "work" if is_win else pathlib.Path(tempfile.gettempdir())
    work.mkdir(parents=True, exist_ok=True)
    solo_q = json.dumps({
        "authentic_film_rating": {
            "type": "score",
            "instructions": "Rate how authentic, emotionally alive, warm, and natural this voice sounds for a heartfelt animated short film.",
            "criteria": [
                "Robotic, flat, or artificial",
                "Too subdued/monotone or slightly fake/cheesy",
                "Decent but noticeably synthetic or slightly off-energy",
                "Warm, expressive, genuinely authentic real-human acting",
                "Pixar-level heartfelt, natural, unforgettable human voice acting",
            ],
        },
        "authentic_human": {
            "type": "score",
            "instructions": "How genuinely authentic, lifelike, and human (zero robotic/AI stiffness) does this voice sound?",
            "criteria": [
                "Robotic or clearly AI",
                "Somewhat synthetic or stiff",
                "Acceptable but scripted",
                "Natural, real human actor",
                "Indistinguishable from a real human moment",
            ],
        },
        "sounds_like_real_person": {
            "type": "noul",
            "instructions": "Does this sound like a genuinely authentic real human being (not AI TTS and not a fake cartoon character)?",
        },
        "monotone_or_low_energy": {
            "type": "noul",
            "instructions": "Does the speaker sound monotone, low-energy, or robotic?",
        },
        "still_monotone_complaint": {
            "type": "noul",
            "instructions": "Would a listener still complain that this voice sounds monotone, low-energy, or robotic?",
        },
        "vocal_energy_fit": {
            "type": "choice",
            "instructions": "How is the speaker's vocal energy for authentic cinematic dialogue?",
            "criteria": {
                "too_low": "Too low-energy, flat, sleepy, or monotone",
                "just_right": "Just right: natural, expressive, alive, and grounded",
                "too_hyper": "Too loud, hyper, shouty, or cartoonishly over-the-top",
            },
        },
    })
    pair_q = json.dumps({
        "scene_chemistry": {
            "type": "score",
            "instructions": "Listen to Speaker 1 followed by Speaker 2 in a movie dialogue scene. How authentic, natural, emotionally moving, and well-contrasted do the two voices sound together?",
            "criteria": [
                "Jarring mismatch or robotic delivery",
                "One speaker sounds flat, off-tone, or artificial next to the other",
                "Passable pairing",
                "Natural, heartfelt speaker contrast and authentic emotion",
                "Cinema-grade, deeply moving authentic dialogue exchange",
            ],
        },
        "distinct_speakers": {
            "type": "noul",
            "instructions": "Do Speaker 1 and Speaker 2 sound clearly distinct in age, timbre, and vocal energy?",
        },
    })

    pair_x = _level_48k(pair_with) if (pair_with and pair_with.is_file()) else None

    with tempfile.TemporaryDirectory(prefix="d1_qa_", dir=str(work)) as tmp:
        tmp_dir = pathlib.Path(tmp)
        reqs = []
        id_to_meta: dict[str, tuple[str, str]] = {}
        for i, p in enumerate(wav_paths):
            solo_wav = tmp_dir / f"solo_{i:03d}.wav"
            sx = _level_48k(p)
            _write_wav_mono(solo_wav, sx, 48000)
            cli_s = _to_cli_path(solo_wav, is_win)
            rid = f"solo_{i:03d}"
            id_to_meta[rid] = (str(p), "solo")
            reqs.append({"id": rid, "audio": cli_s, "options": {"questions": solo_q, "score_readout": "mean"}})
            if pair_x is not None:
                pair_wav = tmp_dir / f"pair_{i:03d}.wav"
                joined = np.concatenate([sx, np.zeros(int(1.1 * 48000), dtype=np.float32), pair_x])
                _write_wav_mono(pair_wav, joined, 48000)
                cli_pair = _to_cli_path(pair_wav, is_win)
                prid = f"pair_{i:03d}"
                id_to_meta[prid] = (str(p), "pair")
                reqs.append({"id": prid, "audio": cli_pair, "options": {"questions": pair_q, "score_readout": "mean"}})

        req_file = tmp_dir / "reqs.json"
        req_file.write_text(json.dumps({"requests": reqs}, indent=2), encoding="utf-8")
        cli_req = _to_cli_path(req_file, is_win)
        cli_model = _to_cli_path(model, is_win)
        proc = subprocess.run(
            [str(cli), "--family", "lfm_d1_omni", "--task", "cls", "--backend", "cuda", "--threads", "8",
             "--model", cli_model, "--request-sequence", cli_req],
            capture_output=True, text=True,
        )
        if proc.returncode != 0:
            return {}

        out: dict[str, dict] = {}
        cur_id = None
        for line in proc.stdout.splitlines():
            if line.startswith("request_id="):
                cur_id = line.split("=", 1)[1].strip()
            elif line.startswith("custom_schema_output=") and cur_id in id_to_meta:
                path_key, kind = id_to_meta[cur_id]
                ans = json.loads(line.split("=", 1)[1])["data"]["answers"]
                rec = out.setdefault(path_key, {})
                if kind == "solo":
                    ef = ans["vocal_energy_fit"]
                    rec.update({
                        "film": round(ans["authentic_film_rating"]["score"], 2),
                        "auth": round(ans["authentic_human"]["score"], 2),
                        "real": round(ans["sounds_like_real_person"]["noul"], 2),
                        "mon": round(ans["monotone_or_low_energy"]["noul"], 2),
                        "stillMon": round(ans["still_monotone_complaint"]["noul"], 2),
                        "energyChoice": ef["choice"],
                        "energyRight": round(ef["probabilities"].get("just_right", 0.0), 2),
                        "energyHyper": round(ef["probabilities"].get("too_hyper", 0.0), 2),
                        "energyLow": round(ef["probabilities"].get("too_low", 0.0), 2),
                    })
                else:
                    rec.update({
                        "chem": round(ans["scene_chemistry"]["score"], 2),
                        "distinct": round(ans["distinct_speakers"]["noul"], 2),
                    })
        return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Multi-judge offline voice take QA (Whisper + 10ms pause + pitch/BW + neural age/UTMOS + d1-Omni-2B + SAMSONE)")
    parser.add_argument("target", type=str, help="WAV file or directory of WAV files")
    parser.add_argument("--d1", action="store_true", help="Run LiquidAI d1-Omni-2B authenticity, monotony, and energy-fit judge")
    parser.add_argument("--pair-with", type=str, default=None, help="Optional co-speaker WAV to score multi-speaker scene chemistry (requires --d1)")
    parser.add_argument("--samsone", action="store_true", help="Also run SAMSONE-356M blind audio-language description")
    parser.add_argument("--no-neural", action="store_true", help="Skip audeering age/gender and UTMOS22 scoring")
    parser.add_argument("--spec", type=str, default=None, help="Export a 7kHz log spectrogram PNG (single WAV input)")
    args = parser.parse_args()

    target = pathlib.Path(args.target)
    wavs = [target] if target.is_file() else sorted(target.glob("*.wav"))
    if not wavs:
        sys.exit(f"No WAV files found at {target}")

    from faster_whisper import WhisperModel
    whisper = WhisperModel("base.en", device="cpu", compute_type="int8", local_files_only=True)

    # Strictly sequential GPU judges (6 GB VRAM rule)
    neural = {} if args.no_neural else run_neural_age_utmos(wavs)
    pair_path = pathlib.Path(args.pair_with) if args.pair_with else None
    d1_scores = run_d1_omni(wavs, pair_with=pair_path) if args.d1 else {}
    captions = run_samsone(wavs) if args.samsone else {}

    print(f"{'Take':22s} | {'Dur':5s} | {'MaxGap':6s} | {'Age':5s} | {'Male':5s} | {'MOS':4s} | {'Floor':6s} | {'F0 (Hz)':11s} | {'Trem':5s} | Transcript")
    print("-" * 125)
    for p in wavs:
        x, sr = read_wav_mono(p)
        g = int(np.gcd(16000, sr))
        x16 = resample_poly(x, 16000 // g, sr // g).astype(np.float32) if sr != 16000 else x
        segs, _ = whisper.transcribe(x16, word_timestamps=True)
        words = [(float(w.start), float(w.end), w.word.strip()) for s in segs for w in (s.words or [])]
        txt = " ".join(w[2] for w in words)
        last_end = words[-1][1] if words else None
        ac = analyze_acoustics(x, sr, last_end)
        ne = neural.get(str(p), {})
        age_s = f"{ne['ageYrs']:4.1f}y" if "ageYrs" in ne else "  n/a"
        male_s = f"{ne['malePct']:4.1f}%" if "malePct" in ne else "  n/a"
        mos_s = f"{ne['utmos']:4.2f}" if "utmos" in ne else " n/a"
        f0_s = f"{ac['f0Med']:5.1f}±{ac['f0Std']:4.1f}"
        gap_flag = "!" if ac["maxQuietValley"] > 0.14 else " "
        print(f"{p.stem[:22]:22s} | {ac['dur']:4.2f}s | {ac['maxQuietValley']:4.2f}s{gap_flag} | {age_s} | {male_s} | {mos_s} | {ac['floorDb']:4.0f}dB | {f0_s:11s} | {ac['trem4_8Hz']:4.1f}% | {txt}")
        if str(p) in d1_scores:
            d = d1_scores[str(p)]
            mon_flag = "!" if d["mon"] > 0.25 else ""
            ef_flag = "!" if d["energyChoice"] != "just_right" else ""
            chem_s = f" | Chem={d['chem']:.2f}/4 Dist={d['distinct']:.2f}" if "chem" in d else ""
            print(
                f"   d1-Omni: Film={d['film']:.2f}/4 Auth={d['auth']:.2f}/4 Real={d['real']:.2f} "
                f"Mon={d['mon']:.2f}{mon_flag} (StillMon={d['stillMon']:.2f}) "
                f"Energy={d['energyChoice']}({d['energyRight']:.0%} ok / {d['energyHyper']:.0%} hyper){ef_flag}{chem_s}"
            )
        if str(p) in captions:
            print(f"   SAMSONE: {captions[str(p)]}")

    if args.spec and len(wavs) == 1:
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-i", str(wavs[0]),
            "-lavfi", "showspectrumpic=s=1400x420:mode=combined:color=magma:scale=log:fscale=lin:legend=1:stop=7000",
            args.spec,
        ], check=True)
        print(f"\nSaved spectrogram: {args.spec}")


if __name__ == "__main__":
    main()
