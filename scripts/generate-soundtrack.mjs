#!/usr/bin/env node
/**
 * Generate a complete stereo soundtrack OR an SFX-only stem + frame-accurate SFX + automatic voiceover ducking.
 *
 * Supports:
 * 1. Trending MP3 / Real Music Mode (`"music": "off"` in spec or `--music off` CLI):
 *    Synthesizes ONLY the 23 frame-accurate pitched SFX into `public/sfx/<slug>-sfx.mp3`, so your Remotion
 *    composition can play a real trending MP3 song (`public/trending_music/*.mp3`) at an
 *    audible, punchy level (`volume={0.32}` during speech, swelling to `0.55` in gaps/drops).
 *
 * 2. Synthesized Score + SFX Mode (default):
 *    Synthesizes both the multi-instrument score and SFX into `public/sfx/<slug>-soundtrack.mp3` at an
 *    audible `-19.5 LUFS` level (with gentle `-3.5 dB` vocal ducking so the music never disappears).
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  LIST,
  mixdown,
  toWav,
  describe,
} from "../.agents/skills/music-and-soundtrack/lib/sound.js";

const argv = process.argv.slice(2);
const hasFlag = (name) => argv.includes(`--${name}`);
const getOpt = (name, fallback = null) => {
  const idx = argv.indexOf(`--${name}`);
  if (idx === -1 || idx + 1 >= argv.length) return fallback;
  return argv[idx + 1];
};

if (hasFlag("list") || hasFlag("help")) {
  console.log(LIST());
  process.exit(0);
}

const specPath = getOpt("spec");
let spec = {};
if (specPath) {
  spec = JSON.parse(fs.readFileSync(path.resolve(specPath), "utf8"));
}

const slug = getOpt("slug", spec.slug || "soundtrack");
const style = getOpt("style", spec.style || "funk");
const product = getOpt("product", spec.product || undefined);
const ending = getOpt("ending", spec.ending || "button");
const drop = getOpt("drop", spec.drop || undefined);
const bpm = getOpt("bpm", spec.bpm ? Number(spec.bpm) : undefined);
const seed = getOpt("seed", spec.seed ?? slug);
const musicOff =
  getOpt("music") === "off" ||
  spec.music === "off" ||
  spec.musicOff === true ||
  hasFlag("sfx-only");
const voiceMetaPath = getOpt("voice-meta", spec.voiceMeta || null);
const abcScorePath = getOpt("abc-file", spec.abcFile || null);
const outDir = path.resolve(getOpt("out-dir", spec.outDir || "public/sfx"));

let voiceWords = [];
let voiceDuration = 0;
if (voiceMetaPath && fs.existsSync(path.resolve(voiceMetaPath))) {
  const vm = JSON.parse(fs.readFileSync(path.resolve(voiceMetaPath), "utf8"));
  voiceWords = (vm.words || []).map((w) => ({
    start: Number(w.start ?? w.startSec ?? 0),
    end: Number(w.end ?? w.endSec ?? 0),
  }));
  voiceDuration = Number(vm.durationInSeconds || 0);
}

const duration = Number(
  getOpt(
    "duration",
    spec.duration || (voiceDuration > 0 ? voiceDuration + 3.5 : 16)
  )
);

const rawScenes = spec.scenes || {
  hook: 0,
  build: Number((duration * 0.25).toFixed(2)),
  reveal: Number((duration * 0.62).toFixed(2)),
  outro: Number(Math.max(0, duration - 3.5).toFixed(2)),
};

const labels = {};
for (const [k, v] of Object.entries(rawScenes)) {
  const key = k.startsWith("scene:") ? k : `scene:${k}`;
  labels[key] = Number(v);
}

const hits = spec.hits || [
  { name: "whoosh", at: 0.15 },
  ...(labels["scene:build"]
    ? [{ name: "pop", at: labels["scene:build"], note: 1 }]
    : []),
  ...(labels["scene:reveal"]
    ? [
        { name: "riser", at: labels["scene:reveal"], dur: 0.9 },
        { name: "impact", at: labels["scene:reveal"] },
      ]
    : []),
  ...(labels["scene:outro"]
    ? [{ name: "chime", at: labels["scene:outro"] + 0.1 }]
    : []),
];

let abcScore = spec.score || null;
if (abcScorePath && fs.existsSync(path.resolve(abcScorePath))) {
  abcScore = fs.readFileSync(path.resolve(abcScorePath), "utf8");
}

const dropTarget =
  drop && labels[`scene:${drop.replace(/^scene:/, "")}`] != null
    ? drop.replace(/^scene:/, "")
    : labels["scene:reveal"] != null && !specPath
      ? "reveal"
      : undefined;

const p0 = {
  id: String(seed),
  duration,
  labels,
  hits,
  music: {
    off: musicOff,
    style: product ? undefined : style,
    product,
    drop: dropTarget,
    ending,
    bpm: bpm ? Number(bpm) : undefined,
    seed,
  },
};

const voiced = voiceWords.length > 0;
const result = mixdown(p0, {
  voiced,
  words: voiceWords,
  musicOff,
  score: abcScore,
});

fs.mkdirSync(outDir, { recursive: true });
const suffix = musicOff ? "sfx" : "soundtrack";
const wavPath = path.join(outDir, `${slug}-${suffix}.wav`);
const mp3Path = path.join(outDir, `${slug}-${suffix}.mp3`);

fs.writeFileSync(wavPath, toWav(result.out2));
execFileSync(
  "ffmpeg",
  [
    "-y",
    "-v",
    "error",
    "-i",
    wavPath,
    "-codec:a",
    "libmp3lame",
    "-b:a",
    "192k",
    mp3Path,
  ],
  { stdio: "pipe" }
);

console.log(
  `${musicOff ? "SFX stem" : "Soundtrack"} generated: ${path.relative(process.cwd(), mp3Path)}`
);
console.log(
  `  Mode: ${musicOff ? "SFX-Only (pair with trending MP3 in Remotion)" : describe(result.p)} | Duration: ${result.p.duration.toFixed(2)}s | Loudness: ${result.finalLufs.toFixed(1)} LUFS | Peak: ${result.peak.toFixed(1)} dBFS`
);
console.log(`  SFX Hits: ${result.hits.length}`);
