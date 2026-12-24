#!/usr/bin/env node
/**
 * Whole-video layout audit, measured in the real browser render instead of guessed from source code.
 *
 * Renders every Nth frame of a composition with inputProps { layoutAudit: true }, which turns on
 * src/shared/components/LayoutProbe.tsx (compositions must be registered with withLayoutProbe in Root.tsx).
 * For every visible SVG <text> it checks, after camera transforms and clip paths:
 *   - outside-safe-zone / cut-off-by-frame : any part beyond the 10% margins (108..972 x 192..1728 px) or the frame
 *   - text-overlaps-text                   : two labels on top of each other
 *   - hidden-under-shape                   : an opaque shape drawn later covers the text (a "+1" under a pill)
 *   - spills-out-of-box                    : text crowding or crossing the edge of its own pill/card
 *   - text-too-small                       : under 34 px on screen
 * Problems are grouped by (type, text) into frame runs. A problem fails the audit (exit code 2) when the text sits
 * still in the bad spot for at least --persist frames; text that is moving while it breaks a rule (an entrance, an
 * exit, a pop-in, a camera move) is listed as an in-motion warning to check in a frame strip.
 *
 * Usage:
 *   node scripts/audit-frames.mjs <CompositionId> [--every 3] [--from 0] [--to <lastFrame>] [--persist 8]
 * Needs network for Google Fonts (run with full network permissions in the sandbox).
 */
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderFrames, selectComposition } from "@remotion/renderer";

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};
const id = argv.find((a) => !a.startsWith("--") && argv[argv.indexOf(a) - 1]?.startsWith("--") !== true);
if (!id) {
  console.error("Usage: node scripts/audit-frames.mjs <CompositionId> [--every 3] [--from 0] [--to N] [--persist 8]");
  process.exit(1);
}
const every = Number(opt("every", 3));
const persist = Number(opt("persist", 8));

const inputProps = { layoutAudit: true };
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id, inputProps });
const from = Number(opt("from", 0));
const to = Math.min(Number(opt("to", composition.durationInFrames - 1)), composition.durationInFrames - 1);

const reports = new Map();
let measured = 0;
await renderFrames({
  composition,
  serveUrl,
  inputProps,
  outputDir: null,
  imageFormat: "none",
  frameRange: [from, to],
  everyNthFrame: every,
  concurrency: null,
  onStart: () => {},
  onFrameUpdate: (n) => {
    if (n % 60 === 0) process.stdout.write(`\r  measured ${n} frames`);
  },
  onBrowserLog: (log) => {
    const i = log.text.indexOf("__LAYOUT__");
    if (i < 0) return;
    const r = JSON.parse(log.text.slice(i + 10));
    reports.set(r.frame, r.issues);
    measured++;
  },
});
process.stdout.write("\n");

// group by (type, text) into runs of consecutive sampled frames
const byKey = new Map();
for (const [frame, issues] of [...reports.entries()].sort((a, b) => a[0] - b[0])) {
  for (const iss of issues) {
    const key = `${iss.type}|${iss.text}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({ frame, ...iss });
  }
}
const runs = [];
for (const [key, hits] of byKey) {
  let cur = null;
  for (const h of hits) {
    if (cur && h.frame - cur.last <= every) {
      cur.last = h.frame;
      cur.hits.push(h);
    } else {
      if (cur) runs.push(cur);
      cur = { key, type: h.type, text: h.text, first: h.frame, last: h.frame, hits: [h], box: h.box, detail: h.detail };
    }
  }
  if (cur) runs.push(cur);
}
// A problem only fails when the text sits still in the bad spot (parked); text sliding through a margin on an entrance,
// exit, pop-in or camera move is reported as an in-motion warning instead.
const center = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
for (const r of runs) {
  r.span = r.last - r.first + every;
  let best = 0;
  for (let i = 0; i < r.hits.length; i++) {
    const [cx, cy] = center(r.hits[i].box);
    let j = i;
    while (j + 1 < r.hits.length) {
      const [nx, ny] = center(r.hits[j + 1].box);
      if (Math.hypot(nx - cx, ny - cy) > 14) break;
      j++;
    }
    const still = r.hits[j].frame - r.hits[i].frame + every;
    if (still > best) {
      best = still;
      r.box = r.hits[i].box;
      r.detail = r.hits[i].detail;
      r.stillFrom = r.hits[i].frame;
    }
  }
  r.still = best;
  delete r.hits;
}
const failing = runs.filter((r) => r.still >= persist).sort((a, b) => a.first - b.first);
const moving = runs.filter((r) => r.still < persist).sort((a, b) => a.first - b.first);

const outDir = path.resolve("out/audit");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `${id}-layout.json`), JSON.stringify({ id, every, from, to, failing, moving }, null, 2));

const fmt = (r) =>
  `  [${r.type}] "${r.text}"  frames ${r.first}-${r.last} (${(r.first / composition.fps).toFixed(2)}s, parked ${r.still}f)  box ${JSON.stringify(r.box)}${r.detail ? `  ${r.detail}` : ""}`;
console.log(`Measured ${measured} frames of ${id} (every ${every} from ${from} to ${to}).`);
if (moving.length) {
  console.log(`\n⚠️  In-motion layout warnings (shorter than ${persist} frames; check the frames in a strip):`);
  for (const r of moving) console.log(fmt(r));
}
if (failing.length) {
  console.log(`\n❌ Frame Layout Audit FAILED with ${failing.length} persistent issue(s):`);
  for (const r of failing) console.log(fmt(r));
  console.log(`\nReport: out/audit/${id}-layout.json`);
  process.exit(2);
}
console.log(`\n✅ Frame Layout Audit PASSED (no persistent safe-zone, overlap, occlusion, box-fit or size issues). Report: out/audit/${id}-layout.json`);
