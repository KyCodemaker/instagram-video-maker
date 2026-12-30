"""All the sound in the teaser, made with numpy only. Writes public/sfx/pawtaker-teaser.wav.
A field in thick mist: mist swallows echo and high notes, so everything here is dry, close and dull, and quiet comes first.
Times are video frames (30 a second) copied from index.tsx, so every sound lands on its picture."""
import os, wave
import numpy as np

SR, FPS, FRAMES = 48000, 30, 240
N, D8 = SR * FRAMES // FPS, FRAMES / FPS
rng = np.random.default_rng(11)
mix, stems = np.zeros((N, 2)), {}
sec = lambda f: f / FPS
T = lambda d: np.arange(int(d * SR)) / SR


def band(x, lo, hi, soft=1.1):
    """Keep the pitches between lo and hi with long, natural slopes (steep ones sound like a radio)."""
    l = np.log2(np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1))
    g = 1 / (1 + np.exp(-(l - np.log2(lo)) / soft * 4)) / (1 + np.exp((l - np.log2(hi)) / soft * 4))
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def norm(x): return x / (np.abs(x).max() + 1e-9)
def noise(d, lo, hi): return norm(band(rng.standard_normal(int(d * SR)), lo, hi))
def curve(d, pts):
    """Volume over time through the given points, eased so nothing starts or stops with a click."""
    t = T(d); p = np.array(pts, float); i = np.clip(np.searchsorted(p[:, 0], t, "right") - 1, 0, len(p) - 2)
    k = np.clip((t - p[i, 0]) / np.maximum(p[i + 1, 0] - p[i, 0], 1e-6), 0, 1); k = k * k * (3 - 2 * k)
    return p[i, 1] + (p[i + 1, 1] - p[i, 1]) * k


def put(name, x, frame, gain_db, pan=0.0):
    a = int(sec(frame) * SR); x = x[: N - a]; th = (pan + 1) * np.pi / 4
    st = np.stack([x * np.cos(th), x * np.sin(th)], 1) * 10 ** (gain_db / 20) * 1.414
    mix[a:a + len(x)] += st; stems.setdefault(name, np.zeros((N, 2)))[a:a + len(x)] += st


# --- mist: slow, low air drifting left and right. No hiss: nothing above about 500 Hz
for pan, seed in ((-0.75, 0), (0.75, 1), (0, 2)):
    t = T(D8); drift = 0.7 + 0.3 * np.sin(2 * np.pi * (seed + 1) / D8 * t + seed * 2.1)
    put("mist", noise(D8, 90, 430) * drift * curve(D8, [(0, 0.8), (sec(60), 0.8), (sec(110), 1), (sec(161), 0.9), (sec(166), 0.3), (sec(176), 0.3), (sec(192), 0.8), (D8, 0.8)]), 0, -20, pan)

# --- dread: a soft low chord, pure tones only, that vanishes when he looks at you
t = T(D8); sway = 1 + 0.003 * np.sin(2 * np.pi * 0.27 * t)
chord = sum(a * (1 + 0.25 * np.sin(2 * np.pi * r * t + p)) * np.sin(2 * np.pi * np.cumsum(f * sway) / SR + p) for f, a, r, p in
            [(55, 0.9, 0.2, 0), (82.4, 0.5, 0.31, 1), (110, 0.5, 0.23, 2), (164.8, 0.32, 0.37, 3), (220, 0.26, 0.29, 1.5), (233.1, 0.2, 0.41, 0.4), (329.6, 0.13, 0.33, 2), (440, 0.05, 0.45, 1)])
put("dread", norm(chord) * curve(D8, [(0, 0.1), (sec(20), 0.22), (sec(62), 0.28), (sec(113), 1), (sec(142), 0.75), (sec(158), 0.8), (sec(165), 0), (sec(182), 0), (sec(196), 0.45), (sec(225), 0.3), (D8, 0.1)]), 0, -12)


# --- footsteps: soft grass that gives, then crunches. A cushion, plus dozens of tiny stems bending under heel, then toe
def grass():
    d = 0.46; out = np.zeros(int(d * SR)); out += 0.5 * noise(d, 90, 300) * curve(d, [(0, 0), (0.03, 1), (0.13, 0.25), (d, 0)])
    out += 0.34 * noise(d, 420, 1900) * curve(d, [(0, 0), (0.035, 0.8), (0.11, 0.3), (0.19, 0.75), (0.3, 0.2), (d, 0)])
    for centre, spread, count in ((0.05, 0.022, 26), (0.2, 0.045, 30)):
        for _ in range(count):
            at = max(0.004, rng.normal(centre, spread)); g = rng.uniform(0.004, 0.013); f = rng.uniform(700, 2600); tt = T(0.05)
            stem = band(rng.standard_normal(len(tt)), f * 0.7, f * 1.4) * np.minimum(tt / 0.0015, 1) * np.exp(-tt / g)
            i = int(at * SR); stem = norm(stem)[: len(out) - i] * rng.uniform(0.08, 0.34); out[i:i + len(stem)] += stem
    return norm(band(out, 80, 2600))
D, u = 1.9, np.linspace(0, 1, 50001); k = np.clip((u - 0.75) / 0.25, 0, 1)
go = np.where(u < 0.75, u, 0.75 + 0.25 * (1 - (1 - k) ** 2) * 0.5 + 0.25 * k * 0.5); ph = D * go / 0.95 * 2 * np.pi
plants = [50 * u[np.searchsorted(ph, q * np.pi)] for q in (0.5, 1.5, 2.5, 3.5)] + [52.5]
for i, f in enumerate(plants): put("steps", grass(), f - 1.2, (-17, -18, -16.5, -18, -22)[i], 0.1 * (-1) ** i)

# --- candles: soft breaths of flame, no crackle
nf = 33
for i in range(nf):
    f = 63 + 42 * (i / nf) ** 0.8; big = i < 3; d = 0.6 if big else 0.42
    put("fire", noise(d, 120, 800 if big else 600) * curve(d, [(0, 0), (0.05, 1), (0.2, 0.35), (d, 0)]), f - 1, (-13 if big else -20) + rng.uniform(-1, 1), -0.4 if big else rng.uniform(-0.7, 0.7))


# --- hits: a padded thud, felt more than heard
def thud(d, f0, f1):
    t = T(d); tone = lambda m: np.sin(2 * np.pi * m * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 16)) / SR)
    return norm((tone(1) + 0.5 * tone(2) + 0.28 * tone(4) * np.exp(-t * 6) + 0.5 * noise(d, 130, 620) * np.exp(-t * 11)) * curve(d, [(0, 0), (0.012, 1), (d * 0.3, 0.4), (d, 0)]))
put("hits", thud(1.5, 105, 42), 114, -6.5); put("hits", thud(0.8, 90, 46), 142, -14)


# --- his breath: slow warm air, close to you
def breath(d, shape, lo, hi):
    t = T(d); air = noise(d, lo, hi) + 0.8 * noise(d, 100, 260); chest = np.sin(2 * np.pi * np.cumsum(58 + 4 * np.sin(2 * np.pi * 1.7 * t)) / SR)
    return norm(air * (1 + 0.15 * np.sin(2 * np.pi * 7 * t)) * curve(d, shape) + 0.22 * (chest + 0.5 * np.sin(2 * np.pi * np.cumsum(np.full(len(t), 116.0)) / SR)) * curve(d, shape))
put("him", breath(1.3, [(0, 0), (0.5, 1), (0.8, 0.7), (1.3, 0)], 180, 750), 117, -11)
put("him", breath(0.42, [(0, 0), (0.32, 1), (0.42, 0)], 300, 1000), 165, -17)
put("him", breath(1.5, [(0, 0), (0.12, 1), (0.45, 0.7), (1.5, 0)], 140, 800), 174, -7)


# --- heartbeat while he looks at you, and again in the dark
def beat(): a = thud(0.3, 78, 50); y = np.zeros(int(0.75 * SR)); y[: len(a)] += a; s = int(0.22 * SR); y[s:s + len(a)] += 0.6 * a; return y
for f, g in ((157, -12), (167.5, -11), (199, -13), (217, -14)): put("heart", beat(), f, g)

mix *= curve(D8, [(0, 0), (0.03, 1), (D8 - 0.06, 1), (D8, 0)])[:, None]
GAIN = float(os.environ.get("GAIN_DB", "5.5")); y = mix * 10 ** (GAIN / 20); c = 0.8
y = np.where(np.abs(y) > 0.6, np.sign(y) * (0.6 + (c - 0.6) * np.tanh((np.abs(y) - 0.6) / (c - 0.6))), y)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../public/sfx/pawtaker-teaser.wav"); os.makedirs(os.path.dirname(out), exist_ok=True)
with wave.open(out, "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype("<i2").tobytes())
print("samples held back by the ceiling: %.2f%%" % (100 * (np.abs(mix * 10 ** (GAIN / 20)) > 0.6).mean()))
db = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
print("loudness per half second (dB)")
for k, s in [*stems.items(), ("ALL", y)]: print(f"  {k:7s}" + " ".join(f"{max(-99, db(s[i * SR // 2:(i + 1) * SR // 2])):4.0f}" for i in range(16)))
