"""All the sound in the teaser, made from noise and sine waves with numpy only. Writes public/sfx/pawtaker-teaser.wav.
Times are video frames (30 a second) copied from index.tsx, so every sound lands on its picture."""
import os, wave
import numpy as np

SR, FPS, FRAMES = 48000, 30, 240
N = SR * FRAMES // FPS
rng = np.random.default_rng(7)
mix, stems = np.zeros((N, 2)), {}
sec = lambda f: f / FPS
T = lambda d: np.arange(int(d * SR)) / SR


def band(x, lo, hi, soft=0.35):
    """Keep only the pitches between lo and hi, with gentle edges."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    l = np.log2(np.maximum(f, 1))
    g = 1 / (1 + np.exp(-(l - np.log2(lo)) / soft * 4)) / (1 + np.exp((l - np.log2(hi)) / soft * 4))
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def norm(x): return x / (np.abs(x).max() + 1e-9)
def noise(d, lo, hi): return norm(band(rng.standard_normal(int(d * SR)), lo, hi))
def curve(d, pts): t = T(d); return np.interp(t, [p[0] for p in pts], [p[1] for p in pts])


def room(x, d=1.1, wet=0.25, dark=2600):
    """A big damp space: the sound smeared by a fading burst of noise."""
    n = len(x) + int(d * SR)
    ir = band(rng.standard_normal(int(d * SR)), 90, dark) * np.exp(-T(d) * 5.5 / d)
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)
    out = np.zeros(n); out[:len(x)] = x
    return out + wet * norm(y) * np.abs(x).max()


def put(name, x, frame, gain_db, pan=0.0):
    a = int(sec(frame) * SR); s = max(0, -a); x = x[s:]; a = max(0, a); x = x[: N - a]
    g = 10 ** (gain_db / 20); th = (pan + 1) * np.pi / 4
    st = np.stack([x * np.cos(th), x * np.sin(th)], 1) * g * 1.414
    mix[a:a + len(x)] += st; stems.setdefault(name, np.zeros((N, 2)))[a:a + len(x)] += st


# --- jungle at night: insects that stop dead when he starts to show himself
def crickets(d, f0, rate, seed):
    r = np.random.default_rng(seed); t = T(d)
    chirp = np.clip(np.sin(2 * np.pi * rate * t + r.uniform(0, 6)), 0, 1) ** 2 * (0.5 + 0.5 * np.sin(2 * np.pi * 27 * t)) * (np.interp(t, np.linspace(0, d, 12), r.uniform(0.3, 1, 12)))
    return np.sin(2 * np.pi * f0 * t + 2 * np.sin(2 * np.pi * 5 * t)) * chirp
d = sec(FRAMES)
gate = curve(d, [(0, 1), (sec(52), 1), (sec(56), 0), (sec(200), 0), (sec(238), 0.8), (8, 1)])
for i, (f0, rate, pan) in enumerate([(4150, 2.3, -0.7), (4620, 1.7, 0.6), (3650, 3.1, 0.15)]): put("jungle", crickets(d, f0, rate, i) * gate, 0, -31, pan)
put("jungle", noise(d, 250, 1400) * curve(d, [(0, 1), (sec(56), 0.7), (sec(114), 0.4), (sec(164), 0.25), (sec(168), 0.0), (sec(176), 0), (sec(200), 0.6), (8, 1)]), 0, -36)

# --- dread: a low chord that swells under the candles and is cut off when he looks at you
t = T(d); wob = 1 + 0.004 * np.sin(2 * np.pi * 0.31 * t)
drone = sum(a * np.sin(2 * np.pi * np.cumsum(f * wob) / SR + p) for f, a, p in [(55, 1, 0), (82.4, 0.55, 1), (87.3, 0.5, 2), (110.6, 0.4, 3), (164.8, 0.22, 1.5), (174.6, 0.2, 0.4), (220.9, 0.1, 2)])
drone = np.tanh(1.6 * norm(drone))
# phone speakers cannot play deep bass, so every low sound also gets a voice above 250 Hz
drone = norm(drone + 0.55 * norm(band(np.tanh(6 * drone), 260, 900)))
put("dread", drone * curve(d, [(0, 0.12), (sec(9), 0.3), (sec(60), 0.3), (sec(112), 0.95), (sec(114), 0.55), (sec(142), 0.6), (sec(161), 0.75), (sec(164), 0.0), (sec(181), 0.0), (sec(184), 0.42), (sec(225), 0.25), (8, 0.12)]), 0, -13)

# --- the eyes open: a soft low swell
x = noise(1.0, 60, 420) * curve(1.0, [(0, 0), (0.18, 1), (1, 0)]) ** 1.5; put("him", room(x), 2, -13)

# --- footsteps: heel, then the scuff of wet ground. Frames are where index.tsx plants each foot
D, plants = 1.9, []
u = np.linspace(0, 1, 50001); k = np.clip((u - 0.75) / 0.25, 0, 1)
go = np.where(u < 0.75, u, 0.75 + 0.25 * (1 - (1 - k) ** 2) * 0.5 + 0.25 * k * 0.5); ph = D * go / 0.95 * 2 * np.pi
for q in (0.5, 1.5, 2.5, 3.5): plants.append(50 * u[np.searchsorted(ph, q * np.pi)])
plants.append(52.5)
for i, f in enumerate(plants):
    v = rng.uniform(0.85, 1.15); tt = T(0.32)
    heel = np.sin(2 * np.pi * np.cumsum(70 * v + 90 * np.exp(-tt * 60)) / SR) * np.exp(-tt * 26)
    scuff = noise(0.32, 500, 3800) * curve(0.32, [(0, 0), (0.012, 1), (0.05, 0.35), (0.1, 0.5), (0.3, 0)]) ** 1.4
    put("steps", room(norm(0.8 * heel + 0.85 * scuff), 0.7, 0.18), f, -9.5 - 4 * (i == 4), 0.12 * (-1) ** i)

# --- candles: the near three are heard one by one, the rest as a rush of small catches
nf = 33
for i in range(nf):
    f = 63 + 42 * (i / nf) ** 0.8; big = i < 3; dd = 0.55 if big else 0.3
    puff = noise(dd, 110, 1500) * curve(dd, [(0, 0), (0.03, 1), (0.12, 0.45), (dd, 0)]) ** 1.3
    spit = noise(dd, 2500, 9000) * (rng.random(int(dd * SR)) > 0.9985).astype(float); spit = band(spit, 1800, 9000) * np.exp(-T(dd) * 9)
    put("fire", room(norm(puff + 0.35 * norm(spit)), 0.8, 0.2), f - 0.5, (-12 if big else -16) + rng.uniform(-1.5, 1.5), -0.45 if big else rng.uniform(-0.8, 0.8))
crackle = band((rng.random(N) > 0.99985) * rng.uniform(-1, 1, N), 900, 7000)
put("fire", norm(crackle) * curve(d, [(0, 0), (sec(64), 0), (sec(105), 1), (sec(163), 0.9), (sec(166), 0.15), (sec(177), 0.15), (sec(181), 0), (8, 0)]), 0, -20)
put("fire", noise(d, 90, 600) * curve(d, [(0, 0), (sec(64), 0), (sec(108), 1), (sec(161), 0.8), (sec(165), 0.1), (sec(178), 0), (8, 0)]), 0, -29)

# --- hits: the cut to his face, and the cut to the hand
def boom(d, f0, f1, drive=2.2):
    tt = T(d); return np.tanh(drive * np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-tt * 14)) / SR) * np.exp(-tt * 3.4 / d * 1.4)) * curve(d, [(0, 0), (0.004, 1), (d * 0.7, 1), (d, 0)])
put("hits", room(norm(0.75 * boom(1.5, 130, 38) + 1.0 * noise(1.5, 220, 2200) * np.exp(-T(1.5) * 7) + 0.6 * band(boom(1.5, 190, 74, 9), 260, 1200) * 2), 1.6, 0.45), 114, -6)
put("hits", room(norm(boom(0.9, 100, 44) + 0.6 * noise(0.9, 220, 1500) * np.exp(-T(0.9) * 12)), 1.2, 0.3), 142, -11)

# --- his breath: air through a throat the size of a cave, with a rattle in it
def breath(d, shape, lo, hi, rattle):
    tt = T(d); air = noise(d, lo, hi) * 0.7 + noise(d, 90, 260) * 0.8
    chop = 1 - rattle * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(23 + 5 * np.sin(2 * np.pi * 1.3 * tt)) / SR)) ** 3
    grow = np.tanh(3 * sum(np.sin(2 * np.pi * h * np.cumsum(41 + 3 * np.sin(2 * np.pi * 2.1 * tt)) / SR) / h for h in range(1, 9)))
    return norm((air * chop + 0.45 * rattle * band(grow, 60, 700)) * curve(d, shape))
put("him", room(breath(1.0, [(0, 0), (0.55, 1), (0.85, 0.7), (1.0, 0)], 300, 1500, 0.75), 1.3, 0.3), 119, -10)

# --- "yours.": then everything stops while he looks at you. One heartbeat, an indrawn breath
def beat():
    a = boom(0.28, 90, 48, 1.4) + 0.75 * noise(0.28, 180, 650) * np.exp(-T(0.28) * 24) + 0.5 * norm(band(boom(0.28, 170, 95, 8), 250, 700)); y = np.zeros(int(0.7 * SR)); y[:len(a)] += a; s = int(0.2 * SR); y[s:s + len(a)] += 0.65 * a; return norm(y)
put("heart", beat(), 157, -9); put("heart", beat(), 167.5, -8)
put("him", breath(0.32, [(0, 0), (0.27, 1), (0.32, 0)], 700, 3200, 0.2), 167, -17)

# --- he blows the candles out
x = breath(1.1, [(0, 0), (0.07, 1), (0.3, 0.8), (1.1, 0)], 160, 2600, 0.3); put("him", room(x, 1.8, 0.35), 175, -5)
put("hits", room(norm(boom(1.4, 90, 34)), 1.6, 0.3), 180, -9)
for f, g in ((197, -11), (214, -12), (231, -14)): put("heart", beat(), f, g)

# --- finish: loop-safe edges, one overall gain, then a soft ceiling
edge = curve(d, [(0, 0), (0.02, 1), (7.93, 1), (8, 0)])[:, None]
mix *= edge
GAIN = float(os.environ.get("GAIN_DB", "4"))
y = mix * 10 ** (GAIN / 20); c = 0.8
y = np.where(np.abs(y) > 0.55, np.sign(y) * (0.55 + (c - 0.55) * np.tanh((np.abs(y) - 0.55) / (c - 0.55))), y)
out = os.path.join(os.path.dirname(__file__), "../../../public/sfx/pawtaker-teaser.wav"); os.makedirs(os.path.dirname(out), exist_ok=True)
with wave.open(out, "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype("<i2").tobytes())
print("footsteps at frames", [round(p, 1) for p in plants])
db = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
print("loudness per half second (dB):"); print("  time   " + " ".join(f"{i / 2:5.1f}" for i in range(16)))
for k, s in [*stems.items(), ("ALL", y)]: print(f"  {k:7s}" + " ".join(f"{db(s[i * SR // 2:(i + 1) * SR // 2]):5.0f}" for i in range(16)))
