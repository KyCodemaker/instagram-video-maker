#!/usr/bin/env node
/**
 * Motion continuity audit for a rendered video: finds the frames where the picture jumps instead of moving.
 *
 * A pose that snaps when a character switches from a walk cycle to a standing pose, a prop that teleports from one
 * spot to another, a layer swap that pops a character in front of a table, a counter that changes digits with no
 * transition: none of these show in a still, because each frame on its own looks fine. They show as a spike in the
 * frame-to-frame difference: one frame changes far more than its neighbours do. This script measures the mean
 * absolute difference between every pair of consecutive frames, ignores the known cuts, and flags frames whose change
 * is several times the local median. For each flagged frame it writes a strip of the frames around it (labelled with
 * frame numbers) to read and judge: intended punches (a flash, a stamp, a pop-in) are fine; snaps, teleports and pops
 * are bugs to fix. It also writes strips at any frames you name with --at (walk-to-stop, sit-to-stand, hand-offs).
 *
 * Usage:
 *   node scripts/motion-audit.mjs --video out/<Id>.mp4 [--meta public/voiceover/<slug>.meta.json] [--cuts 161,347]
 *                                 [--ratio 3] [--floor 0.6] [--top 24] [--at 400,571] [--to <lastStoryFrame>]
 * --meta adds every voiceover line start as a cut (one shot per line); shot cuts are also auto-detected.
 * Output: out/audit/motion/<Id>-sheet-N.png (5 strips per sheet) and out/audit/motion/<Id>-motion.json
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};
const video = opt("video", null);
if (!video || !fs.existsSync(video)) {
  console.error("Usage: node scripts/motion-audit.mjs --video out/<Id>.mp4 [--meta <meta.json>] [--cuts a,b] [--at a,b]");
  process.exit(1);
}
const id = path.basename(video, path.extname(video));
const ratioMin = Number(opt("ratio", 3));
const floor = Number(opt("floor", 0.6));
const top = Number(opt("top", 24));
const list = (s) => (s ? String(s).split(",").map(Number).filter((n) => Number.isFinite(n)) : []);

const fps = (() => {
  const r = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", video]).toString().trim();
  const [a, b] = r.split("/").map(Number);
  return b ? a / b : a;
})();

// Frame-to-frame change measured per tile, not over the whole picture: a pose snap or a teleporting prop only touches
// a few tiles, and a whole-frame average would dilute it below the noise of everything else that moves smoothly.
// The karaoke caption band is masked, since its word highlight jumps on every word by design.
const GW = 108;
const GH = 192;
const TILE = 12; // 9 x 16 grid of 12 px tiles on the 108 x 192 grey copy
const COLS = GW / TILE;
const ROWS = GH / TILE;
const CAPTION_BAND = [Math.floor(GH * 0.775), Math.ceil(GH * 0.86)];
const raw = execFileSync("ffmpeg", ["-v", "error", "-i", video, "-vf", `scale=${GW}:${GH},format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 30 });
const frameCount = Math.floor(raw.length / (GW * GH));
const tiles = [new Float32Array(COLS * ROWS)]; // tiles[f][t] = mean |frame f - frame f-1| in tile t (0..255)
for (let f = 1; f < frameCount; f++) {
  const a = (f - 1) * GW * GH;
  const b = f * GW * GH;
  const t = new Float32Array(COLS * ROWS);
  for (let y = 0; y < GH; y++) {
    if (y >= CAPTION_BAND[0] && y < CAPTION_BAND[1]) continue;
    for (let x = 0; x < GW; x++) t[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)] += Math.abs(raw[b + y * GW + x] - raw[a + y * GW + x]);
  }
  for (let k = 0; k < t.length; k++) t[k] /= TILE * TILE;
  tiles.push(t);
}
const d = tiles.map((t) => t.reduce((s, v) => s + v, 0) / t.length);
const last = Math.min(frameCount - 1, Number(opt("to", frameCount - 1)));

const cuts = new Set(list(opt("cuts", "")));
const meta = opt("meta", null);
if (meta && fs.existsSync(meta)) for (const ln of JSON.parse(fs.readFileSync(meta, "utf8")).lines || []) cuts.add(ln.startFrame);
for (let f = 1; f <= last; f++) if (d[f] > 28) cuts.add(f); // a whole-picture change is a cut
const nearCut = (f) => [...cuts].some((c) => Math.abs(c - f) <= 1);

// A jump is a tile that changes a lot in one frame while barely changing in the frames around it. Smooth motion spreads
// its change over consecutive frames (so it never qualifies); a snap, teleport or layer pop lands all at once. A
// frame is flagged when at least --min-tiles tiles jump together (one tile alone is usually a blink or a digit).
const minTiles = Number(opt("min-tiles", 2));
const spikes = [];
for (let f = 2; f <= last - 2; f++) {
  if (nearCut(f)) continue;
  const jumped = [];
  for (let k = 0; k < COLS * ROWS; k++) {
    const v = tiles[f][k];
    if (v < floor * 20) continue;
    let near = 0;
    for (const j of [f - 2, f - 1, f + 1, f + 2]) if (!nearCut(j)) near = Math.max(near, tiles[j][k]);
    const ratio = v / Math.max(near, 1);
    if (ratio >= ratioMin) jumped.push({ k, v, ratio });
  }
  if (jumped.length >= minTiles) {
    const score = jumped.reduce((s, j) => s + j.v, 0);
    const cx = jumped.reduce((s, j) => s + (j.k % COLS), 0) / jumped.length;
    const cy = jumped.reduce((s, j) => s + Math.floor(j.k / COLS), 0) / jumped.length;
    spikes.push({
      frame: f,
      tiles: jumped.length,
      score: Math.round(score),
      ratio: Number(Math.max(...jumped.map((j) => j.ratio)).toFixed(1)),
      where: `x${Math.round((cx + 0.5) * (1080 / COLS))} y${Math.round((cy + 0.5) * (1920 / ROWS))}`,
    });
  }
}
// keep the strongest spike of each cluster
spikes.sort((a, b) => b.score - a.score);
const picked = [];
for (const s of spikes) if (!picked.some((p) => Math.abs(p.frame - s.frame) <= 3)) picked.push(s);
const flagged = picked.slice(0, top).sort((a, b) => a.frame - b.frame);
const named = list(opt("at", ""));

const dir = path.resolve("out/audit/motion");
fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) if (f.startsWith(`${id}-`)) fs.rmSync(path.join(dir, f));

/** Frames side by side, each labelled with its frame number (unlabelled if this ffmpeg has no drawtext). */
const strip = (frames, file) => {
  const tiles = (label) =>
    frames
      .map((n, i) => `[0:v]select='eq(n\\,${n})',setpts=PTS-STARTPTS,scale=270:480${label ? `,drawtext=text='f${n}':x=10:y=10:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.65` : ""}[t${i}]`)
      .join(";");
  const stack = `${frames.map((_, i) => `[t${i}]`).join("")}hstack=inputs=${frames.length}`;
  const run = (label) => execFileSync("ffmpeg", ["-v", "error", "-y", "-i", video, "-filter_complex", `${tiles(label)};${stack}`, "-frames:v", "1", file]);
  try {
    run(true);
  } catch {
    run(false);
  }
};

const strips = [];
for (const s of flagged) {
  const frames = [s.frame - 2, s.frame - 1, s.frame, s.frame + 1].filter((n) => n >= 0 && n <= last);
  const file = path.join(dir, `${id}-spike-${s.frame}.png`);
  strip(frames, file);
  strips.push({ ...s, kind: "spike", file, frames });
}
for (const f of named) {
  const frames = [f - 4, f - 2, f, f + 2, f + 4].filter((n) => n >= 0 && n <= last);
  const file = path.join(dir, `${id}-at-${f}.png`);
  strip(frames, file);
  strips.push({ frame: f, kind: "named", file, frames });
}

// stack strips five to a sheet
const sheets = [];
for (let i = 0; i < strips.length; i += 5) {
  const group = strips.slice(i, i + 5);
  const file = path.join(dir, `${id}-sheet-${sheets.length + 1}.png`);
  const inputs = group.flatMap((g) => ["-i", g.file]);
  const w = Math.max(...group.map((g) => g.frames.length)) * 270;
  const pads = group.map((g, k) => `[${k}:v]pad=${w}:480:0:0:color=0x0E0C1E[p${k}]`).join(";");
  const graph = group.length > 1 ? `${pads};${group.map((_, k) => `[p${k}]`).join("")}vstack=inputs=${group.length}` : `[0:v]pad=${w}:480:0:0:color=0x0E0C1E`;
  execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", graph, file]);
  sheets.push({ file, strips: group.map((g) => `${g.kind} f${g.frame}${g.ratio ? ` (x${g.ratio})` : ""}`) });
}

fs.writeFileSync(path.join(dir, `${id}-motion.json`), JSON.stringify({ video, fps, cuts: [...cuts].sort((a, b) => a - b), flagged, named, sheets }, null, 2));
console.log(`Scanned ${last} frame pairs of ${id} at ${fps} fps; ${cuts.size} cuts ignored.`);
if (!flagged.length) console.log("No motion spikes above the threshold.");
for (const s of flagged) console.log(`  jump at f${s.frame} (${(s.frame / fps).toFixed(2)}s) near ${s.where}px: ${s.tiles} tiles changed at once (x${s.ratio} vs the frames around it)`);
for (const sh of sheets) console.log(`Sheet ${path.relative(process.cwd(), sh.file)}: ${sh.strips.join(" | ")}`);
console.log("Read every sheet: a spike is fine only if it is an intended punch (flash, stamp, pop-in, digit change on a hit).");
