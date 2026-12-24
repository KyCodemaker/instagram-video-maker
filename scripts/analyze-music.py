#!/usr/bin/env python3
"""
Analyze background music tracks in public/trending_music/ and maintain
public/trending_music/tracks.json with vetted entry timestamps (startSec),
candidate section boundaries, BPM, loudness stats, and loop guidance.

Why section-boundary + downbeat detection (not peak loudness):
  Picking the loudest 15s window drops into the middle of a chorus/climax.
  Instead, this script computes a multi-scale edge-adaptive Foote checkerboard
  novelty curve over 24-band log-mel features plus RMS/bass step-up contrast,
  snaps candidate section entries onto the nearest beat/downbeat *before* the
  rise, and defaults to the beginning (trimming only dead silence) whenever a
  track already opens near its main energy.

Usage:
  python3 scripts/analyze-music.py                          # analyze all tracks, preserve verified entries
  python3 scripts/analyze-music.py --new-only               # only analyze tracks not yet in tracks.json
  python3 scripts/analyze-music.py --track Foo.mp3          # analyze one track and update tracks.json
  python3 scripts/analyze-music.py --preview Foo.mp3        # render 10s candidate previews to out/music-previews/
  python3 scripts/analyze-music.py --verify Foo.mp3 --start 18.0 [--loop] [--note "chorus drop"]
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import numpy as np
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, find_peaks, sosfiltfilt

SR = 22050
MUSIC_DIR = Path("public/trending_music")
MANIFEST_PATH = MUSIC_DIR / "tracks.json"
PREVIEW_DIR = Path("out/music-previews")


def decode_mono(path: Path, sr: int = SR) -> np.ndarray:
    raw = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-ac",
            "1",
            "-ar",
            str(sr),
            "-f",
            "f32le",
            "-",
        ]
    )
    return np.frombuffer(raw, dtype=np.float32)


def hz_to_mel(hz: np.ndarray | float) -> np.ndarray | float:
    return 2595.0 * np.log10(1.0 + np.asarray(hz) / 700.0)


def mel_to_hz(mel: np.ndarray | float) -> np.ndarray | float:
    return 700.0 * (10.0 ** (np.asarray(mel) / 2595.0) - 1.0)


def make_mel_filterbank(
    sr: int, n_fft: int, n_mels: int = 24, fmin: float = 40.0, fmax: float = 10000.0
) -> np.ndarray:
    freqs = np.fft.rfftfreq(n_fft, 1.0 / sr)
    mels = np.linspace(hz_to_mel(fmin), hz_to_mel(min(fmax, sr * 0.48)), n_mels + 2)
    hz_pts = mel_to_hz(mels)
    bins = np.floor((n_fft + 1) * hz_pts / sr).astype(int)
    fb = np.zeros((n_mels, len(freqs)), dtype=np.float32)
    for m in range(1, n_mels + 1):
        left, center, right = bins[m - 1], bins[m], bins[m + 1]
        if center > left:
            fb[m - 1, left:center] = (np.arange(left, center) - left) / (center - left)
        if right > center:
            fb[m - 1, center:right] = (right - np.arange(center, right)) / (right - center)
    return fb


def pwr_to_db(pwr: np.ndarray | float) -> np.ndarray | float:
    return 10.0 * np.log10(np.maximum(pwr, 1e-12))


def detect_leading_silence(y: np.ndarray, sr: int = SR) -> tuple[float, float]:
    """Return (onsetSec, peakDb). Only trims true silence/near-silence at start."""
    hop = int(0.02 * sr)  # 20ms
    n = len(y) // hop
    if n == 0:
        return 0.0, -60.0
    frames = y[: n * hop].reshape(n, hop)
    pwr = np.mean(frames ** 2, axis=1) + 1e-12
    db = pwr_to_db(pwr)
    peak_db = float(np.max(db))
    thresh_db = max(-48.0, peak_db - 36.0)

    onset_idx = 0
    for i in range(n - 4):
        if db[i] >= thresh_db and np.sum(db[i : i + 5] >= thresh_db - 6.0) >= 3:
            onset_idx = i
            break
    onset_sec = max(0.0, (onset_idx * hop) / sr - 0.04)
    if onset_sec < 0.25:
        onset_sec = 0.0
    return round(onset_sec, 2), round(peak_db, 1)


def detect_trailing_end(
    pwr_10: np.ndarray, duration: float, body_db: float, beat_times: np.ndarray, rec_start: float
) -> float:
    """Trim trailing dead silence or >7dB tail fade-outs so looping never hits 30s of silence."""
    thresh = body_db - 7.5
    # Scan backward in 0.5s steps checking 2s window energy
    last_active = duration
    t = duration - 1.0
    while t > rec_start + 15.0:
        w_db = window_rms_db(pwr_10, max(0.0, t - 1.0), min(duration, t + 1.0))
        if w_db >= thresh:
            last_active = min(duration, t + 0.5)
            break
        t -= 0.5
    if duration - last_active < 2.5:
        return round(duration, 2)
    # Snap slightly forward to a beat if close so loops cut cleanly on the bar/beat
    cands = beat_times[(beat_times >= last_active - 0.3) & (beat_times <= min(duration, last_active + 1.0))]
    if len(cands) > 0:
        last_active = float(cands[0])
    return round(min(duration, last_active), 2)


def compute_features(y: np.ndarray, sr: int = SR) -> dict[str, Any]:
    n_fft = 2048
    hop = 512  # ~23.2ms -> ~43.07 Hz
    fps_feat = sr / hop
    n_frames = 1 + max(0, (len(y) - n_fft) // hop)
    if n_frames < 10:
        raise ValueError("Audio file too short to analyze")

    shape = (n_frames, n_fft)
    strides = (y.strides[0] * hop, y.strides[0])
    windows = np.lib.stride_tricks.as_strided(y, shape=shape, strides=strides)
    hann = np.hanning(n_fft).astype(np.float32)
    spec = np.fft.rfft(windows * hann, axis=1)
    power = (spec.real ** 2 + spec.imag ** 2) / n_fft

    fb = make_mel_filterbank(sr, n_fft, n_mels=24)
    mel = power @ fb.T
    log_mel = np.log1p(1000.0 * mel)

    # Superflux onset strength envelope
    mel_max = maximum_filter1d(log_mel, size=3, axis=1)
    diff = np.maximum(0.0, log_mel[1:] - mel_max[:-1])
    oss = np.concatenate([[0.0], np.sum(diff, axis=1)])
    oss_base = uniform_filter1d(oss, size=int(1.5 * fps_feat), mode="nearest")
    oss = np.maximum(0.0, oss - oss_base)
    if np.max(oss) > 0:
        oss = oss / (np.percentile(oss, 99) + 1e-6)

    # True mean-square power at 10 Hz (0.1s) so RMS windowing matches LUFS energy cleanly
    hop_10 = int(0.1 * sr)
    n_10 = len(y) // hop_10
    y_10 = y[: n_10 * hop_10]
    pwr_10 = np.mean(y_10.reshape(n_10, hop_10) ** 2, axis=1) + 1e-12

    sos_low = butter(4, [30, 160], btype="bandpass", fs=sr, output="sos")
    y_low = sosfiltfilt(sos_low, y_10)
    low_pwr_10 = np.mean(y_low.reshape(n_10, hop_10) ** 2, axis=1) + 1e-12

    sos_mid = butter(4, [300, 3200], btype="bandpass", fs=sr, output="sos")
    y_mid = sosfiltfilt(sos_mid, y_10)
    mid_pwr_10 = np.mean(y_mid.reshape(n_10, hop_10) ** 2, axis=1) + 1e-12

    # 5 Hz (0.2s) log-mel features for Foote novelty
    step_5 = max(1, int(round(0.2 * fps_feat)))
    n_5 = len(log_mel) // step_5
    mel_5 = log_mel[: n_5 * step_5].reshape(n_5, step_5, -1).mean(axis=1)
    mel_5_shape = mel_5 - mel_5.mean(axis=1, keepdims=True)
    norms = np.linalg.norm(mel_5_shape, axis=1, keepdims=True) + 1e-6
    mel_5_norm = mel_5_shape / norms
    dt_5 = step_5 / fps_feat

    return {
        "fps_feat": fps_feat,
        "oss": oss,
        "pwr_10": pwr_10,
        "low_pwr_10": low_pwr_10,
        "mid_pwr_10": mid_pwr_10,
        "mel_5_norm": mel_5_norm,
        "dt_5": dt_5,
    }


def estimate_beats(oss: np.ndarray, fps_feat: float) -> tuple[float, np.ndarray, np.ndarray]:
    """Return (bpm, beat_times_sec, downbeat_times_sec)."""
    n = len(oss)
    ac = np.correlate(oss - np.mean(oss), oss - np.mean(oss), mode="full")[n - 1 :]
    min_lag = int(round(fps_feat * 60.0 / 184.0))
    max_lag = min(len(ac) - 1, int(round(fps_feat * 60.0 / 68.0)))
    if max_lag <= min_lag + 2:
        return 120.0, np.arange(0, n / fps_feat, 0.5), np.arange(0, n / fps_feat, 2.0)

    lags = np.arange(min_lag, max_lag + 1)
    bpms = 60.0 * fps_feat / lags
    prior = np.exp(-0.5 * (np.log2(bpms / 114.0) / 0.55) ** 2)
    best_lag = int(lags[int(np.argmax(ac[lags] * prior))])
    bpm = round(60.0 * fps_feat / best_lag, 1)

    period = best_lag
    cum = np.zeros(n, dtype=np.float64)
    prev = np.full(n, -1, dtype=np.int32)
    tightness = 100.0
    lo_off = max(1, int(round(0.5 * period)))
    hi_off = int(round(1.6 * period))

    for i in range(n):
        best_s = oss[i]
        best_p = -1
        j0 = max(0, i - hi_off)
        j1 = max(0, i - lo_off)
        if j1 > j0:
            js = np.arange(j0, j1)
            pen = -tightness * (np.log((i - js) / period) ** 2)
            cand = cum[js] + pen
            k = int(np.argmax(cand))
            if cand[k] + oss[i] > best_s:
                best_s = float(cand[k] + oss[i])
                best_p = int(js[k])
        cum[i] = best_s
        prev[i] = best_p

    tail_start = max(0, n - int(2.5 * period))
    idx = tail_start + int(np.argmax(cum[tail_start:]))
    beats = []
    while idx >= 0:
        beats.append(idx)
        idx = int(prev[idx])
    beats = np.array(beats[::-1], dtype=np.int32)
    beat_times = beats / fps_feat

    if len(beats) >= 8:
        phase_scores = [float(np.mean(oss[beats[p::4]])) for p in range(4)]
        best_phase = int(np.argmax(phase_scores))
        downbeat_times = beat_times[best_phase::4]
    else:
        downbeat_times = beat_times[::4]

    return bpm, beat_times, downbeat_times


def foote_novelty_adaptive(M: np.ndarray, half_win: int, min_half: int = 10) -> np.ndarray:
    """Edge-adaptive Foote checkerboard novelty so early transitions (3-11s) are never blind."""
    n = len(M)
    nov = np.zeros(n, dtype=np.float32)
    if n < 2 * min_half + 2:
        return nov
    S = M @ M.T
    cache: dict[int, tuple[np.ndarray, float]] = {}

    for t in range(min_half, n - min_half):
        w = min(half_win, t, n - 1 - t)
        if w not in cache:
            g = np.exp(-0.5 * ((np.arange(-w, w) + 0.5) / (w * 0.55)) ** 2)
            sign = np.concatenate([-np.ones(w), np.ones(w)])
            K = np.outer(sign * g, sign * g)
            cache[w] = (K, float(np.sum(np.abs(K)) / 2.0))
        K, k_norm = cache[w]
        patch = S[t - w : t + w, t - w : t + w]
        nov[t] = float(np.sum(patch * K)) / k_norm
    return np.maximum(0.0, nov)


def window_rms_db(pwr_10: np.ndarray, t0: float, t1: float, rate: float = 10.0) -> float:
    i0 = max(0, int(round(t0 * rate)))
    i1 = min(len(pwr_10), int(round(t1 * rate)))
    if i1 <= i0:
        return float(pwr_to_db(pwr_10[min(len(pwr_10) - 1, i0)]))
    return float(pwr_to_db(np.mean(pwr_10[i0:i1])))


def snap_to_entry_beat(
    t_cand: float,
    beat_times: np.ndarray,
    downbeat_times: np.ndarray,
    pwr_10: np.ndarray,
    onset_sec: float,
    search_back: float = 1.0,
    search_fwd: float = 1.0,
) -> tuple[float, bool]:
    """
    Snap a transition peak onto the musical phrase start (preferring a downbeat
    right where energy steps up, never snapping too early into a still-silent
    intro or past the start of the new section into mid-climax).
    """
    lo = max(onset_sec, t_cand - search_back)
    hi = t_cand + search_fwd

    db_cands = downbeat_times[(downbeat_times >= lo) & (downbeat_times <= hi)]
    b_cands = beat_times[(beat_times >= lo) & (beat_times <= hi)]
    pool = [(float(b), True) for b in db_cands]
    if not pool:
        pool = [(float(b), False) for b in b_cands]
    else:
        for b in b_cands:
            if all(abs(float(b) - p[0]) > 0.15 for p in pool):
                pool.append((float(b), False))

    if not pool:
        return round(max(onset_sec, t_cand), 2), False

    best_score = -1e9
    best_choice = (round(t_cand, 2), False)
    for b, is_down in pool:
        prev_short = window_rms_db(pwr_10, b - 1.8, b - 0.08)
        prev_med = window_rms_db(pwr_10, b - 5.0, b - 0.08)
        imm_1s = window_rms_db(pwr_10, b + 0.02, b + 1.2)
        next_short = window_rms_db(pwr_10, b + 0.04, b + 4.5)
        step_immediate = next_short - prev_short
        step_broad = next_short - prev_med
        dist_pen = 0.35 * abs(b - t_cand)
        down_bonus = 0.65 if is_down else 0.0
        # Penalize beats that are still quiet for the next 1.2s (snapped too early)
        early_pen = 1.6 * max(0.0, next_short - imm_1s - 2.5)
        # Penalize beats where energy already jumped beforehand (snapped too late into climax)
        late_pen = 2.0 * max(0.0, 1.5 - step_immediate) if step_broad > 2.5 else 0.0
        score = step_immediate + 0.5 * step_broad + down_bonus - dist_pen - early_pen - late_pen
        if score > best_score:
            best_score = score
            best_choice = (round(max(onset_sec, b), 2), is_down)

    return best_choice


def analyze_track(path: Path) -> dict[str, Any]:
    y = decode_mono(path, SR)
    duration = round(len(y) / SR, 2)
    onset_sec, peak_db = detect_leading_silence(y, SR)
    feats = compute_features(y, SR)

    pwr_10 = feats["pwr_10"]
    low_pwr_10 = feats["low_pwr_10"]
    mid_pwr_10 = feats["mid_pwr_10"]
    mel_5_norm = feats["mel_5_norm"]
    dt_5 = feats["dt_5"]

    bpm, beat_times, downbeat_times = estimate_beats(feats["oss"], feats["fps_feat"])

    # Sustained main-body loudness (80th percentile of 12s RMS windows, ignoring tail fade-out)
    n_10 = len(pwr_10)
    win_12s = [
        window_rms_db(pwr_10, i * 0.1, i * 0.1 + 12.0)
        for i in range(0, max(1, n_10 - 150), 20)
    ]
    body_db = round(float(np.percentile(win_12s, 80)) if win_12s else float(pwr_to_db(np.median(pwr_10))), 1)

    first4_db = round(window_rms_db(pwr_10, onset_sec, min(duration, onset_sec + 4.0)), 1)
    intro12_db = round(window_rms_db(pwr_10, onset_sec, min(duration, onset_sec + 12.0)), 1)
    intro_deficit = round(body_db - intro12_db, 1)
    early_deficit = round(body_db - first4_db, 1)

    # Multi-scale edge-adaptive Foote novelty (3.5s catches early drops at 3-10s; 9s catches chorus boundaries)
    nov_early = foote_novelty_adaptive(mel_5_norm, int(round(3.5 / dt_5)), min_half=int(round(2.0 / dt_5)))
    nov_main = foote_novelty_adaptive(mel_5_norm, int(round(9.0 / dt_5)), min_half=int(round(2.0 / dt_5)))
    nov = 0.50 * (nov_early / (np.max(nov_early) + 1e-6)) + 0.50 * (nov_main / (np.max(nov_main) + 1e-6))

    t_5 = np.arange(len(nov)) * dt_5
    entry_score = np.zeros_like(nov)
    min_remain = min(40.0, duration * 0.35)

    for i, t in enumerate(t_5):
        if t < max(2.4, onset_sec + 1.8) or t > duration - min_remain:
            continue
        prev_w = min(6.0, max(2.0, t - onset_sec))
        prev_db = window_rms_db(pwr_10, t - prev_w, t)
        fwd_8 = window_rms_db(pwr_10, t, min(duration, t + 8.0))
        fwd_db = window_rms_db(pwr_10, t, min(duration, t + 14.0))
        prev_low = window_rms_db(low_pwr_10, t - prev_w, t)
        fwd_low = window_rms_db(low_pwr_10, t, min(duration, t + 9.0))
        prev_mid = window_rms_db(mid_pwr_10, t - prev_w, t)
        fwd_mid = window_rms_db(mid_pwr_10, t, min(duration, t + 9.0))

        delta_e = fwd_8 - prev_db
        delta_low = fwd_low - prev_low
        delta_mid = fwd_mid - prev_mid
        if fwd_8 < body_db - 4.5 and fwd_db < body_db - 4.5:
            continue
        if delta_e < 1.2 and delta_low < 2.5 and nov[i] < 0.45:
            continue
        if delta_e < -0.5:
            continue
        # Score immediate 8s fullness so pre-choruses don't steal energy from a chorus 8s later
        fullness = max(0.0, 1.0 - max(0.0, body_db - fwd_8) / 6.0)
        jump = max(0.0, delta_e) * 0.16 + max(0.0, delta_low) * 0.08 + max(0.0, delta_mid) * 0.06
        entry_score[i] = (float(nov[i]) * (0.55 + 0.45 * fullness) + jump * fullness)

    peaks, _ = find_peaks(entry_score, distance=int(round(6.0 / dt_5)), height=0.22)
    ranked_peaks = sorted(peaks, key=lambda idx: float(entry_score[idx]), reverse=True)

    candidates: list[dict[str, Any]] = [
        {
            "label": "beginning",
            "startSec": onset_sec,
            "isDownbeat": True,
            "first12sDb": intro12_db,
            "deficitFromBodyDb": intro_deficit,
            "remainingSec": round(duration - onset_sec, 1),
            "score": round(max(0.0, 1.0 - max(0.0, intro_deficit) / 10.0), 3),
        }
    ]

    seen_sections: list[float] = []
    for idx in ranked_peaks[:12]:
        t_raw = float(t_5[idx])
        snapped, is_down = snap_to_entry_beat(t_raw, beat_times, downbeat_times, pwr_10, onset_sec)
        if abs(snapped - onset_sec) < 1.8:
            continue
        if any(abs(snapped - st) < 4.5 for st in seen_sections):
            continue
        seen_sections.append(snapped)
        fwd_8 = round(window_rms_db(pwr_10, snapped, min(duration, snapped + 8.0)), 1)
        fwd_15 = round(window_rms_db(pwr_10, snapped, min(duration, snapped + 15.0)), 1)
        prev_6 = round(window_rms_db(pwr_10, max(0.0, snapped - 6.0), snapped), 1)
        jump_db = round(fwd_8 - prev_6, 1)
        rem = round(duration - snapped, 1)
        candidates.append(
            {
                "label": "section-entry",
                "startSec": snapped,
                "isDownbeat": is_down,
                "first8sDb": fwd_8,
                "first15sDb": fwd_15,
                "jumpDb": jump_db,
                "deficitFromBodyDb": round(body_db - fwd_8, 1),
                "remainingSec": rem,
                "score": round(float(entry_score[idx]), 3),
            }
        )
        if len(candidates) >= 6:
            break

    section_cands = [c for c in candidates if c["label"] != "beginning"]

    # Explicit "beginning" bias whenever the opening is already near main-body energy
    if intro_deficit <= 3.5 and early_deficit <= 5.5:
        start_mode = "beginning"
        rec_start = onset_sec
        reason = f"strong-intro (within {intro_deficit:.1f} dB of main groove right from start)"
    elif section_cands:
        # Prefer the EARLIEST transition that achieves sustained main-body energy (not skipping past a 6s-20s drop to a 2nd chorus!)
        full_cands = [
            c
            for c in section_cands
            if c["remainingSec"] >= min(75.0, duration * 0.45) and c["deficitFromBodyDb"] <= 2.5
        ]
        if not full_cands:
            full_cands = [
                c
                for c in section_cands
                if c["remainingSec"] >= min(60.0, duration * 0.40) and c["deficitFromBodyDb"] <= 4.0
            ]
        pool = full_cands if full_cands else section_cands
        # Pick the earliest strong candidate (within 70% of max score in pool, or jump >= 4.0 dB)
        max_sc = max(c["score"] for c in pool)
        earliest_strong = sorted(
            [c for c in pool if c["score"] >= max_sc * 0.68 or c["jumpDb"] >= 4.0],
            key=lambda c: c["startSec"],
        )
        picked = earliest_strong[0] if earliest_strong else sorted(pool, key=lambda c: c["startSec"])[0]

        if early_deficit > 7.5 or intro_deficit > 5.8:
            start_mode = "skip-intro"
            rec_start = picked["startSec"]
            reason = f"quiet-or-slow-intro (-{intro_deficit:.1f} dB intro; earliest full-groove entry at {picked['startSec']}s)"
        else:
            start_mode = "intro-builds"
            if first4_db >= body_db - 6.0 and picked["jumpDb"] < 4.5:
                rec_start = onset_sec
                reason = f"gentle-build (usable intro -{intro_deficit:.1f} dB; optional drop at {picked['startSec']}s)"
            else:
                rec_start = picked["startSec"]
                reason = f"verse-to-drop (-{intro_deficit:.1f} dB intro; +{picked['jumpDb']:.1f} dB entry at {picked['startSec']}s)"
    else:
        start_mode = "beginning"
        rec_start = onset_sec
        reason = "no-strong-later-transition"

    end_sec = detect_trailing_end(pwr_10, duration, body_db, beat_times, rec_start)
    remaining_sec = round(max(0.0, end_sec - rec_start), 1)
    loop_recommended = remaining_sec < 110.0

    for c in candidates:
        if abs(c["startSec"] - rec_start) < 0.05:
            c["recommended"] = True

    return {
        "file": path.name,
        "durationSec": duration,
        "bpm": bpm,
        "peakDb": peak_db,
        "bodyDb": body_db,
        "first4sDb": first4_db,
        "first12sDb": intro12_db,
        "introDeficitDb": intro_deficit,
        "onsetSec": onset_sec,
        "startMode": start_mode,
        "startSec": rec_start,
        "endSec": end_sec,
        "remainingSec": remaining_sec,
        "loopRecommended": loop_recommended,
        "reason": reason,
        "candidates": candidates,
        "verified": False,
    }


def dump_previews(track_path: Path, info: dict[str, Any], preview_len: float = 10.0) -> list[Path]:
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    stem = track_path.stem
    written = []
    for idx, c in enumerate(info.get("candidates", [])):
        ss = float(c["startSec"])
        tag = "REC" if c.get("recommended") else c["label"]
        out_file = PREVIEW_DIR / f"{stem}__cand{idx}_{ss:.2f}s_{tag}.mp3"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-ss",
                f"{ss:.2f}",
                "-t",
                f"{preview_len:.2f}",
                "-i",
                str(track_path),
                "-af",
                "afade=t=out:st=8.5:d=1.5",
                "-codec:a",
                "libmp3lame",
                "-b:a",
                "192k",
                str(out_file),
            ],
            check=True,
        )
        written.append(out_file)
    return written


def load_manifest() -> dict[str, Any]:
    if MANIFEST_PATH.exists():
        return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    return {"version": 1, "tracks": {}}


def save_manifest(data: dict[str, Any]) -> None:
    ordered = {k: data["tracks"][k] for k in sorted(data["tracks"].keys())}
    out = {
        "version": 1,
        "description": "Per-track start cues (startSec -> trimBefore = Math.round(startSec * fps)) for public/trending_music/. Verified entries are preserved across re-analysis.",
        "tracks": ordered,
    }
    MANIFEST_PATH.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser(description="Analyze music tracks and maintain tracks.json start cues.")
    ap.add_argument("--track", help="Analyze only a specific MP3 filename or path in public/trending_music/")
    ap.add_argument("--new-only", action="store_true", help="Only analyze tracks missing from tracks.json")
    ap.add_argument("--include-clips", action="store_true", help="Also analyze *_clip.mp3 files")
    ap.add_argument("--overwrite-verified", action="store_true", help="Allow overwriting entries marked verified=true")
    ap.add_argument("--preview", help="Generate 10s candidate previews in out/music-previews/ for a track")
    ap.add_argument("--verify", help="Mark a track in tracks.json as verified with an explicit --start cue")
    ap.add_argument("--start", type=float, help="Start timestamp in seconds (used with --verify)")
    ap.add_argument("--loop", action="store_true", help="Set loopRecommended=true (used with --verify)")
    ap.add_argument("--note", help="Optional human note for verified cue (used with --verify)")
    args = ap.parse_args()

    manifest = load_manifest()
    tracks_map = manifest.setdefault("tracks", {})

    if args.verify:
        name = Path(args.verify).name
        if args.start is None:
            print("Error: --verify requires --start <seconds>", file=sys.stderr)
            return 1
        entry = tracks_map.get(name)
        if not entry:
            p = MUSIC_DIR / name
            if not p.exists():
                print(f"Track not found: {p}", file=sys.stderr)
                return 1
            entry = analyze_track(p)
        entry["startSec"] = round(float(args.start), 2)
        end_ref = float(entry.get("endSec") or entry["durationSec"])
        entry["remainingSec"] = round(max(0.0, end_ref - entry["startSec"]), 1)
        entry["loopRecommended"] = bool(args.loop or entry["remainingSec"] < 110.0)
        entry["verified"] = True
        entry["startMode"] = "beginning" if entry["startSec"] <= 0.5 else "verified-cue"
        if args.note:
            entry["note"] = args.note
        tracks_map[name] = entry
        save_manifest(manifest)
        print(f"Verified {name}: startSec={entry['startSec']}s, remaining={entry['remainingSec']}s, loop={entry['loopRecommended']}")
        return 0

    if args.preview:
        p = Path(args.preview)
        if not p.exists():
            p = MUSIC_DIR / p.name
        if not p.exists():
            print(f"Track not found: {p}", file=sys.stderr)
            return 1
        info = tracks_map.get(p.name) or analyze_track(p)
        files = dump_previews(p, info)
        print(f"Wrote {len(files)} candidate previews for {p.name}:")
        for f in files:
            print(f"  - {f}")
        return 0

    if args.track:
        p = Path(args.track)
        if not p.exists():
            p = MUSIC_DIR / p.name
        if not p.exists():
            print(f"Track not found: {p}", file=sys.stderr)
            return 1
        targets = [p]
    else:
        targets = sorted(MUSIC_DIR.glob("*.mp3"))
        if not args.include_clips:
            targets = [p for p in targets if not p.name.endswith("_clip.mp3")]

    for p in targets:
        existing = tracks_map.get(p.name)
        if args.new_only and existing is not None:
            continue
        if existing and existing.get("verified") and not args.overwrite_verified:
            print(f"[VERIFIED] {p.name:40s} start={existing['startSec']:5.2f}s (kept)")
            continue
        info = analyze_track(p)
        tracks_map[p.name] = info
        cands_str = ", ".join(f"{c['startSec']:.1f}s" for c in info["candidates"])
        print(
            f"[{info['startMode']:12s}] {p.name:40s} start={info['startSec']:5.2f}s "
            f"(rem={info['remainingSec']:5.1f}s, loop={str(info['loopRecommended']):5s}, "
            f"deficit={info['introDeficitDb']:+5.1f} dB) | cands: [{cands_str}]"
        )

    save_manifest(manifest)
    print(f"\nSaved {len(tracks_map)} track entries to {MANIFEST_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
