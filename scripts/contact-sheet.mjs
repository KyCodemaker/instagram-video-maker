#!/usr/bin/env node
/**
 * Build a visual QA contact sheet from a rendered MP4 video.
 * Adapted from claude-motion's review-loop sheet generator.
 *
 * Usage:
 *   node scripts/contact-sheet.mjs --video out/MyVideo.mp4 --every 1.5
 *   node scripts/contact-sheet.mjs --video out/MyVideo.mp4 0.5 2.0 4.5 8.0 12.0 15.0
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v;
};

const videoArg = opt("video", null);
const every = opt("every", "2.0");
const from = Number(opt("from", "0.2"));
const to = opt("to", null);
const cols = Number(opt("cols", "4"));
const rows = Number(opt("rows", "2"));
const size = Number(opt("size", "360"));
let name = opt("name", null);

if (!videoArg || !fs.existsSync(path.resolve(videoArg))) {
  console.error("Usage: node scripts/contact-sheet.mjs --video out/<Video>.mp4 [--every 2.0]");
  process.exit(1);
}

const video = path.resolve(videoArg);
const baseName = path.basename(video, path.extname(video));
name ??= baseName;

const probe = (args) =>
  execFileSync("ffprobe", ["-v", "error", ...args, "-of", "csv=p=0", video])
    .toString()
    .trim();
const duration = Number(probe(["-show_entries", "format=duration"]));

let times = [];
if (argv.length > 0) {
  times = argv.map(Number);
} else {
  const end = to === null ? duration - 0.15 : Number(to);
  const step = Math.max(0.25, Number(every));
  for (let t = from; t <= end + 1e-6; t += step) {
    times.push(Number(t.toFixed(2)));
  }
}

const eps = 0.05;
times = [...new Set(times.map((t) => Math.min(Math.max(t, 0), duration - eps).toFixed(2)))]
  .map(Number)
  .sort((a, b) => a - b);

const sheetsRoot = path.join(path.dirname(video), "sheets");
const tmpDir = path.join(sheetsRoot, `${name}_tiles`);
fs.rmSync(tmpDir, { recursive: true, force: true });
fs.mkdirSync(tmpDir, { recursive: true });

const ffmpeg = (args) =>
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args], { stdio: "pipe" });

let labels = true;
times.forEach((t, i) => {
  const file = path.join(tmpDir, `${String(i).padStart(3, "0")}.png`);
  const scale = `scale=${size}:-2`;
  const label = `drawtext=text='t=${t.toFixed(2)}s':x=12:y=12:fontsize=${Math.round(
    size / 16
  )}:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=6`;
  const grab = (vf) =>
    ffmpeg(["-ss", String(t), "-i", video, "-frames:v", "1", "-vf", vf, file]);
  if (labels) {
    try {
      grab(`${scale},${label}`);
      return;
    } catch {
      labels = false;
    }
  }
  grab(scale);
});

const perSheet = cols * rows;
const sheets = [];
for (let s = 0; s * perSheet < times.length; s++) {
  const out = path.join(sheetsRoot, `${name}-sheet-${s + 1}.png`);
  ffmpeg([
    "-framerate",
    "1",
    "-start_number",
    String(s * perSheet),
    "-i",
    path.join(tmpDir, "%03d.png"),
    "-vf",
    `tile=${cols}x${rows}:padding=8:color=0x1e293b`,
    "-frames:v",
    "1",
    out,
  ]);
  sheets.push(out);
}

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(`Generated ${sheets.length} contact sheet(s) from ${times.length} frames:`);
sheets.forEach((s) => console.log(`  ${s}`));
