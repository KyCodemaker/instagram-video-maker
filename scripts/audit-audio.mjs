#!/usr/bin/env node
/**
 * Audio mix & loudness audit for rendered Instagram Reels and pre-render compositions.
 *
 * Verifies two layers:
 *   1. Final MP4 Mastering (via ffmpeg ebur128 + volumedetect):
 *      - Integrated loudness inside [-16.0, -12.5] LUFS (targeting -14 LUFS)
 *      - Clean peak headroom (max_volume <= -0.2 dBFS, zero clipping)
 *      - Inter-line gap floor relative to mix loudness (when voiceover meta exists)
 *      - Outro music level after narration ends and before fade-out
 *   2. Stem & Section Balance (auto-resolved from src/Root.tsx -> src/videos/<slug>/index.tsx):
 *      - Accounts for Remotion's mono-to-stereo +3.01 dB voiceover boost
 *      - Measures music LUFS & 500-2500 Hz midrange across 15s windows against the
 *        evaluated volume(f) curve (including trimBefore/startFrom, trimAfter & loop)
 *      - Flags quiet intros/bridges (dLUFS < -11.8 or dMid < -15.0 dB) and
 *        overpowering beds (dLUFS > -5.0 or dMid > 0.0 dB)
 *
 * Usage:
 *   node scripts/audit-audio.mjs --video out/MyReel.mp4
 *   node scripts/audit-audio.mjs MyReel
 *   node scripts/audit-audio.mjs MyReel --pre
 *   node scripts/audit-audio.mjs --video out/MyReel-no-music.mp4 --no-music
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const argv = process.argv.slice(2);
const hasFlag = (name) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return false;
  argv.splice(i, 1);
  return true;
};
const opt = (name, fallback = null) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v;
};

const preOnly = hasFlag("pre");
const noMusicFlag = hasFlag("no-music");
const videoArg = opt("video", null);
const indexArg = opt("index", null);
const metaArg = opt("meta", null);
const jsonOutArg = opt("json", null);
const positionalId = argv.find((a) => !a.startsWith("-")) || null;

if (!videoArg && !positionalId) {
  console.error(
    "Usage: node scripts/audit-audio.mjs <CompositionId> [--pre] | --video out/<Id>.mp4 [--meta <meta.json>] [--index <index.tsx>] [--no-music]"
  );
  process.exit(1);
}

// ---------- Thresholds ----------
const TARGET_MP4_LUFS_MIN = -16.0;
const TARGET_MP4_LUFS_MAX = -12.5;
const MAX_PEAK_DB = -0.2;
const STEM_DLUFS_MIN = -11.8;
const STEM_DLUFS_MAX = -5.0;
const STEM_DMID_MIN = -15.0;
const STEM_DMID_MAX = 0.0;
const GAP_REL_MIN = -13.5;
const GAP_REL_MAX = -7.5;
const OUTRO_REL_MIN = -9.5;
const OUTRO_REL_MAX = -1.5;

// ---------- Helpers ----------
const toDb = (lin) => (lin > 0 ? 20 * Math.log10(lin) : -120);
const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function runFfmpeg(args) {
  const res = spawnSync("ffmpeg", ["-nostats", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return (res.stdout || "") + "\n" + (res.stderr || "");
}

function runFfprobe(args) {
  return execFileSync("ffprobe", ["-v", "error", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function measureAudio(filePath, { ss = null, dur = null, withMid = false } = {}) {
  const inArgs = [];
  if (ss != null) inArgs.push("-ss", String(ss));
  if (dur != null) inArgs.push("-t", String(dur));
  inArgs.push("-i", filePath);

  const fc = withMid
    ? "[0:a]asplit=2[a][b];[a]ebur128=framelog=quiet[e];[b]highpass=f=500,lowpass=f=2500,volumedetect[m]"
    : "[0:a]asplit=2[a][b];[a]ebur128=framelog=quiet[e];[b]volumedetect[v]";
  const out = runFfmpeg([
    ...inArgs,
    "-filter_complex",
    fc,
    "-map",
    "[e]",
    "-f",
    "null",
    "-",
    "-map",
    withMid ? "[m]" : "[v]",
    "-f",
    "null",
    "-",
  ]);
  const lufsMatch = out.match(/I:\s*([-\d.]+)\s*LUFS/);
  const lraMatch = out.match(/LRA:\s*([-\d.]+)\s*LU/);
  const meanMatch = out.match(/mean_volume:\s*([-\d.]+)/);
  const maxMatch = out.match(/max_volume:\s*([-\d.]+)/);

  return {
    lufs: lufsMatch ? Number(lufsMatch[1]) : null,
    lra: lraMatch ? Number(lraMatch[1]) : null,
    meanDb: meanMatch ? Number(meanMatch[1]) : null,
    maxDb: maxMatch ? Number(maxMatch[1]) : null,
  };
}

function probeAudioInfo(filePath) {
  const out = runFfprobe([
    "-show_entries",
    "stream=codec_type,channels,sample_rate,nb_frames,r_frame_rate",
    "-show_entries",
    "format=duration",
    "-of",
    "json",
    filePath,
  ]);
  const data = JSON.parse(out);
  const streams = data.streams || [];
  const audio = streams.find((s) => s.codec_type === "audio") || {};
  const video = streams.find((s) => s.codec_type === "video") || {};
  let fps = 30;
  if (video.r_frame_rate) {
    const [a, b] = video.r_frame_rate.split("/").map(Number);
    if (a && b) fps = a / b;
    else if (a) fps = a;
  }
  return {
    duration: Number(data.format?.duration || 0),
    channels: Number(audio.channels || 2),
    sampleRate: Number(audio.sample_rate || 48000),
    fps,
    nbFrames: Number(video.nb_frames || 0),
  };
}

// Remotion-compatible interpolate()
function remotionInterpolate(input, inputRange, outputRange, options = {}) {
  const { extrapolateLeft = "extend", extrapolateRight = "extend" } = options;
  if (inputRange.length !== outputRange.length || inputRange.length < 2) {
    throw new Error("Invalid interpolate ranges");
  }
  const n = inputRange.length;
  if (input <= inputRange[0]) {
    if (extrapolateLeft === "clamp") return outputRange[0];
    if (extrapolateLeft === "identity") return input;
    const t = (input - inputRange[0]) / (inputRange[1] - inputRange[0]);
    return outputRange[0] + t * (outputRange[1] - outputRange[0]);
  }
  if (input >= inputRange[n - 1]) {
    if (extrapolateRight === "clamp") return outputRange[n - 1];
    if (extrapolateRight === "identity") return input;
    const t = (input - inputRange[n - 2]) / (inputRange[n - 1] - inputRange[n - 2]);
    return outputRange[n - 2] + t * (outputRange[n - 1] - outputRange[n - 2]);
  }
  for (let i = 1; i < n; i++) {
    if (input <= inputRange[i]) {
      const span = inputRange[i] - inputRange[i - 1];
      const t = span === 0 ? 1 : (input - inputRange[i - 1]) / span;
      return outputRange[i - 1] + t * (outputRange[i] - outputRange[i - 1]);
    }
  }
  return outputRange[n - 1];
}

// ---------- Composition & AST Resolution ----------
function resolveCompFromRoot(compId) {
  const rootPath = path.resolve("src/Root.tsx");
  if (!fs.existsSync(rootPath)) return null;
  const code = fs.readFileSync(rootPath, "utf8");
  const sf = ts.createSourceFile(rootPath, code, ts.ScriptTarget.Latest, true);

  const imports = new Map();
  const walkImports = (node) => {
    if (ts.isImportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const mod = node.moduleSpecifier.text;
      const nb = node.importClause?.namedBindings;
      if (nb && ts.isNamedImports(nb)) {
        for (const el of nb.elements) {
          imports.set(el.name.text, mod);
        }
      }
      if (node.importClause?.name) {
        imports.set(node.importClause.name.text, mod);
      }
    }
    ts.forEachChild(node, walkImports);
  };
  walkImports(sf);

  let foundCompSym = null;
  const walkComp = (node) => {
    if (foundCompSym) return;
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      if (node.tagName.getText(sf) === "Composition") {
        let idVal = null;
        let compAttr = null;
        for (const prop of node.attributes.properties) {
          if (!ts.isJsxAttribute(prop)) continue;
          const pname = prop.name.getText(sf);
          if (pname === "id" && prop.initializer && ts.isStringLiteral(prop.initializer)) {
            idVal = prop.initializer.text;
          }
          if (pname === "component" && prop.initializer && ts.isJsxExpression(prop.initializer)) {
            compAttr = prop.initializer.expression;
          }
        }
        if (idVal === compId && compAttr) {
          if (ts.isIdentifier(compAttr)) foundCompSym = compAttr.text;
          else if (ts.isCallExpression(compAttr) && compAttr.arguments[0] && ts.isIdentifier(compAttr.arguments[0])) {
            foundCompSym = compAttr.arguments[0].text;
          }
        }
      }
    }
    ts.forEachChild(node, walkComp);
  };
  walkComp(sf);

  if (!foundCompSym || !imports.has(foundCompSym)) return null;
  const rel = imports.get(foundCompSym);
  const base = path.resolve("src", rel);
  for (const cand of [base, `${base}.tsx`, `${base}.ts`, path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

function evalNumericConstsInFile(filePath, env = {}) {
  const code = fs.readFileSync(filePath, "utf8");
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true);
  const out = { ...env };
  const visit = (node) => {
    if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer) {
          const name = decl.name.text;
          const exprText = decl.initializer.getText(sf);
          try {
            const js = ts.transpileModule(exprText, {
              compilerOptions: { target: ts.ScriptTarget.ES2020 },
            }).outputText;
            const val = vm.runInNewContext(js, { ...out, Math });
            if (typeof val === "number" && Number.isFinite(val)) {
              out[name] = val;
            }
          } catch {
            // ignore non-numeric declarations
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

function parseIndexAudio(indexPath, videoInfo) {
  const code = fs.readFileSync(indexPath, "utf8");
  const sf = ts.createSourceFile(indexPath, code, ts.ScriptTarget.Latest, true);
  const dir = path.dirname(indexPath);

  // Resolve imported constants from relative files (e.g. *_STORY_FRAMES)
  let env = {
    fps: videoInfo?.fps || 30,
    durationInFrames: videoInfo?.nbFrames || Math.round((videoInfo?.duration || 0) * (videoInfo?.fps || 30)),
    interpolate: remotionInterpolate,
    Math,
  };

  const walkImports = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const mod = node.moduleSpecifier.text;
      if (mod.startsWith(".")) {
        const base = path.resolve(dir, mod);
        for (const cand of [base, `${base}.tsx`, `${base}.ts`]) {
          if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
            const imported = evalNumericConstsInFile(cand, env);
            const nb = node.importClause?.namedBindings;
            if (nb && ts.isNamedImports(nb)) {
              for (const el of nb.elements) {
                const k = el.propertyName ? el.propertyName.text : el.name.text;
                if (typeof imported[k] === "number") {
                  env[el.name.text] = imported[k];
                }
              }
            }
            break;
          }
        }
      }
    }
    ts.forEachChild(node, walkImports);
  };
  walkImports(sf);

  // Evaluate top-level & component-level numeric constants
  env = evalNumericConstsInFile(indexPath, env);
  if (!env.durationInFrames) {
    const durKey = Object.keys(env).find((k) => k.endsWith("_DURATION") && typeof env[k] === "number");
    if (durKey) env.durationInFrames = env[durKey];
  }
  if (!env.fadeStart && env.durationInFrames) {
    env.fadeStart = Math.max(0, env.durationInFrames - 2 * env.fps);
  }

  // Extract <Audio> tags
  const audios = [];
  const evalExpr = (exprNode) => {
    const raw = exprNode.getText(sf);
    const js = ts.transpileModule(`(${raw})`, {
      compilerOptions: { target: ts.ScriptTarget.ES2020 },
    }).outputText;
    return vm.runInNewContext(js, { ...env });
  };

  const visit = (node, seqFrom = 0) => {
    let nextSeqFrom = seqFrom;
    if (ts.isJsxElement(node)) {
      const tag = node.openingElement.tagName.getText(sf);
      if (tag.endsWith("Sequence")) {
        for (const prop of node.openingElement.attributes.properties) {
          if (ts.isJsxAttribute(prop) && prop.name.getText(sf) === "from" && prop.initializer) {
            try {
              const v = ts.isJsxExpression(prop.initializer)
                ? evalExpr(prop.initializer.expression)
                : Number(prop.initializer.text);
              if (Number.isFinite(v)) nextSeqFrom += v;
            } catch {}
          }
        }
      }
    }

    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      if (node.tagName.getText(sf) === "Audio") {
        let srcRel = null;
        let volVal = 1;
        let startFrom = 0;
        let trimBefore = null;
        let trimAfter = null;
        let loop = false;
        for (const prop of node.attributes.properties) {
          if (!ts.isJsxAttribute(prop)) continue;
          const pname = prop.name.getText(sf);
          if (pname === "loop") {
            if (!prop.initializer) loop = true;
            else if (ts.isJsxExpression(prop.initializer)) {
              try { loop = Boolean(evalExpr(prop.initializer.expression)); } catch {}
            }
          } else if (pname === "src" && prop.initializer && ts.isJsxExpression(prop.initializer)) {
            const expr = prop.initializer.expression;
            if (
              ts.isCallExpression(expr) &&
              expr.expression.getText(sf) === "staticFile" &&
              expr.arguments[0] &&
              ts.isStringLiteral(expr.arguments[0])
            ) {
              srcRel = expr.arguments[0].text;
            }
          } else if (pname === "trimBefore" && prop.initializer && ts.isJsxExpression(prop.initializer)) {
            try {
              const v = evalExpr(prop.initializer.expression);
              if (Number.isFinite(v)) trimBefore = v;
            } catch {}
          } else if ((pname === "trimAfter" || pname === "endAt") && prop.initializer && ts.isJsxExpression(prop.initializer)) {
            try {
              const v = evalExpr(prop.initializer.expression);
              if (Number.isFinite(v) && trimAfter == null) trimAfter = v;
            } catch {}
          } else if (pname === "startFrom" && prop.initializer && ts.isJsxExpression(prop.initializer)) {
            try {
              const v = evalExpr(prop.initializer.expression);
              if (Number.isFinite(v)) startFrom = v;
            } catch {}
          } else if (pname === "volume" && prop.initializer) {
            if (ts.isJsxExpression(prop.initializer)) {
              try {
                volVal = evalExpr(prop.initializer.expression);
              } catch {}
            }
          }
        }
        if (srcRel) {
          const role = srcRel.startsWith("voiceover/")
            ? "voiceover"
            : srcRel.includes("-sfx.")
              ? "sfx"
              : "music";
          const effectiveTrimBefore = trimBefore ?? startFrom;
          audios.push({
            role,
            srcRel,
            filePath: path.resolve("public", srcRel),
            volumeFn: typeof volVal === "function" ? volVal : () => Number(volVal),
            isConstant: typeof volVal !== "function",
            startFrom: effectiveTrimBefore,
            trimBefore: effectiveTrimBefore,
            trimAfter,
            seqFrom: nextSeqFrom,
            loop,
          });
        }
      }
    }
    ts.forEachChild(node, (ch) => visit(ch, nextSeqFrom));
  };
  visit(sf, 0);

  return { env, audios };
}

// ---------- Resolve Inputs ----------
let videoPath = videoArg ? path.resolve(videoArg) : null;
let compId = positionalId;
if (!compId && videoPath) {
  compId = path.basename(videoPath, path.extname(videoPath)).replace(/-no-music$/, "");
}
if (!videoPath && compId && !preOnly) {
  const candidate = path.resolve("out", `${compId}.mp4`);
  if (fs.existsSync(candidate)) videoPath = candidate;
}

if (!preOnly && (!videoPath || !fs.existsSync(videoPath))) {
  console.error(`Rendered video not found: ${videoPath || `out/${compId}.mp4`}`);
  process.exit(1);
}

const isNoMusic = noMusicFlag || (videoPath && /-no-music\.mp4$/i.test(videoPath));
const indexPath = indexArg ? path.resolve(indexArg) : compId ? resolveCompFromRoot(compId) : null;
const videoInfo = videoPath && fs.existsSync(videoPath) ? probeAudioInfo(videoPath) : null;
const parsed = indexPath && fs.existsSync(indexPath) ? parseIndexAudio(indexPath, videoInfo) : null;

let metaPath = metaArg ? path.resolve(metaArg) : null;
if (!metaPath && parsed) {
  const voAudio = parsed.audios.find((a) => a.role === "voiceover");
  if (voAudio) {
    const slug = path.basename(voAudio.srcRel, path.extname(voAudio.srcRel));
    const cand = path.resolve("public/voiceover", `${slug}.meta.json`);
    if (fs.existsSync(cand)) metaPath = cand;
  }
}
const meta = metaPath && fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, "utf8")) : null;

// ---------- Run Audit Checks ----------
const failures = [];
const warnings = [];
const report = {
  composition: compId,
  video: videoPath ? path.relative(process.cwd(), videoPath) : null,
  index: indexPath ? path.relative(process.cwd(), indexPath) : null,
  meta: metaPath ? path.relative(process.cwd(), metaPath) : null,
  noMusic: isNoMusic,
  mp4: null,
  gaps: null,
  outro: null,
  stems: null,
};

console.log(`Audio Audit: ${compId || path.basename(videoPath)}${preOnly ? " (pre-render)" : ""}`);

// 1. Rendered MP4 Checks
if (!preOnly && videoPath) {
  const overall = measureAudio(videoPath);
  report.mp4 = { durationSec: Number(videoInfo.duration.toFixed(2)), ...overall };

  console.log(
    `  MP4 Mastering : ${overall.lufs?.toFixed(2) ?? "?"} LUFS | Peak: ${overall.maxDb?.toFixed(2) ?? "?"} dBFS | LRA: ${overall.lra?.toFixed(2) ?? "?"} LU | Duration: ${videoInfo.duration.toFixed(2)}s`
  );

  if (overall.lufs == null) {
    failures.push("Could not measure integrated loudness (LUFS) on rendered MP4");
  } else if (overall.lufs < TARGET_MP4_LUFS_MIN || overall.lufs > TARGET_MP4_LUFS_MAX) {
    failures.push(
      `MP4 integrated loudness ${overall.lufs.toFixed(2)} LUFS is outside target [${TARGET_MP4_LUFS_MIN}, ${TARGET_MP4_LUFS_MAX}] LUFS`
    );
  }

  if (overall.maxDb == null) {
    failures.push("Could not measure peak level on rendered MP4");
  } else if (overall.maxDb > MAX_PEAK_DB) {
    failures.push(
      `MP4 peak ${overall.maxDb.toFixed(2)} dBFS exceeds ${MAX_PEAK_DB} dBFS (clipping/zero headroom)`
    );
  }

  // Inter-line pause floor & outro check
  if (meta && Array.isArray(meta.lines) && meta.lines.length > 0 && !isNoMusic) {
    const gapValues = [];
    for (let i = 0; i < meta.lines.length - 1; i++) {
      const g0 = meta.lines[i].endSec + 0.08;
      const g1 = meta.lines[i + 1].startSec - 0.05;
      if (g1 - g0 >= 0.25) {
        const m = measureAudio(videoPath, { ss: g0.toFixed(3), dur: (g1 - g0).toFixed(3) });
        if (m.meanDb != null && Number.isFinite(m.meanDb)) gapValues.push(m.meanDb);
      }
    }

    if (gapValues.length >= 2 && overall.lufs != null) {
      const medGap = median(gapValues);
      const relGap = medGap - overall.lufs;
      report.gaps = {
        count: gapValues.length,
        medianDb: Number(medGap.toFixed(2)),
        relativeToMixDb: Number(relGap.toFixed(2)),
      };
      console.log(
        `  MP4 Gap Bed   : median=${medGap.toFixed(1)} dBFS (${relGap.toFixed(1)} dB vs mix, across ${gapValues.length} pauses)`
      );
      if (relGap < GAP_REL_MIN) {
        failures.push(
          `Music bed in speech gaps is too quiet (${relGap.toFixed(1)} dB vs mix; minimum ${GAP_REL_MIN} dB)`
        );
      } else if (relGap > GAP_REL_MAX) {
        failures.push(
          `Music bed in speech gaps is too loud (${relGap.toFixed(1)} dB vs mix; maximum ${GAP_REL_MAX} dB)`
        );
      }
    }

    const lastLine = meta.lines[meta.lines.length - 1];
    const storyEndSec = Number(lastLine.sceneEndSec || lastLine.endSec || 0);
    const fadeStartSec = parsed?.env?.fadeStart
      ? parsed.env.fadeStart / (parsed.env.fps || 30)
      : Math.max(0, videoInfo.duration - 2.0);
    const outroStart = storyEndSec + 0.3;
    const outroDur = fadeStartSec - outroStart;
    if (outroDur >= 0.8 && overall.lufs != null) {
      const outro = measureAudio(videoPath, { ss: outroStart.toFixed(2), dur: outroDur.toFixed(2) });
      if (outro.lufs != null) {
        const relOutro = outro.lufs - overall.lufs;
        report.outro = {
          lufs: outro.lufs,
          relativeToMixDb: Number(relOutro.toFixed(2)),
          window: `${outroStart.toFixed(1)}-${(outroStart + outroDur).toFixed(1)}s`,
        };
        console.log(
          `  MP4 Outro     : ${outro.lufs.toFixed(1)} LUFS (${relOutro.toFixed(1)} dB vs mix, ${report.outro.window})`
        );
        if (relOutro < OUTRO_REL_MIN) {
          failures.push(
            `Outro music is too quiet (${relOutro.toFixed(1)} dB vs mix; minimum ${OUTRO_REL_MIN} dB)`
          );
        } else if (relOutro > OUTRO_REL_MAX) {
          failures.push(
            `Outro music is too loud (${relOutro.toFixed(1)} dB vs mix; maximum ${OUTRO_REL_MAX} dB)`
          );
        }
      }
    }
  }
}

// 2. Stem & Per-Window Music-vs-VO Audit
if (parsed && !isNoMusic) {
  const vo = parsed.audios.find((a) => a.role === "voiceover");
  const mus = parsed.audios.find((a) => a.role === "music");
  if (vo && mus && fs.existsSync(vo.filePath) && fs.existsSync(mus.filePath)) {
    const fps = parsed.env.fps || 30;
    const voInfo = probeAudioInfo(vo.filePath);
    const musInfo = probeAudioInfo(mus.filePath);
    const voRaw = measureAudio(vo.filePath, { withMid: true });

    // Sample VO gain at midpoint of story
    const storyDurSec = meta?.durationInSeconds || voInfo.duration;
    const storyFrames = Math.round(storyDurSec * fps);
    const voGainLin = Math.max(1e-6, Number(vo.volumeFn(Math.floor(storyFrames / 2))));
    const voGainDb = toDb(voGainLin);
    // Remotion duplicates 1ch mono to both L and R (+3.01 dB in EBU R128)
    const monoBoostDb = voInfo.channels === 1 ? 3.01 : 0;
    const voStereoLufs = voRaw.lufs + monoBoostDb + voGainDb;
    const voMidDb = voRaw.meanDb + voGainDb;

    const trimBeforeSec = Math.max(0, (mus.trimBefore ?? mus.startFrom ?? 0) / fps);
    const trimAfterSec =
      mus.trimAfter != null
        ? Math.min(musInfo.duration, mus.trimAfter / fps)
        : musInfo.duration;
    const loopSpan = Math.max(0.5, trimAfterSec - trimBeforeSec);

    // Check tracks.json cue guidance if present
    const manifestPath = path.resolve("public/trending_music/tracks.json");
    if (fs.existsSync(manifestPath) && mus.srcRel.startsWith("trending_music/")) {
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
        const cue = manifest?.tracks?.[path.basename(mus.srcRel)];
        if (cue && cue.startMode === "skip-intro" && Number(cue.startSec) >= 2.0 && trimBeforeSec < 0.5) {
          warnings.push(
            `${path.basename(mus.srcRel)} starts at 0.00s, but tracks.json recommends trimBefore={Math.round(${cue.startSec} * fps)} (${cue.reason || "skip quiet intro"})`
          );
        }
      } catch {}
    }

    const windows = [];
    const winSize = 15;
    for (let s = 0; s < storyDurSec; s += winSize) {
      const len = Math.min(winSize, storyDurSec - s);
      if (len < 3.0) continue;

      // RMS music multiplier across the window frames (accounts for fade-in/out cleanly)
      const f0 = Math.floor(s * fps);
      const f1 = Math.max(f0 + 1, Math.floor((s + len) * fps));
      const samples = 15;
      let sumSq = 0;
      for (let k = 0; k < samples; k++) {
        const fk = Math.round(f0 + ((k + 0.5) / samples) * (f1 - f0));
        const g = Math.max(0, Number(mus.volumeFn(fk)));
        sumSq += g * g;
      }
      const rmsGain = Math.sqrt(sumSq / samples);
      const musGainDb = toDb(Math.max(1e-6, rmsGain));

      // Handle trimBefore/startFrom, trimAfter & loop on music file (@remotion/media loops within [trimBefore, trimAfter])
      const elapsed = Math.max(0, s - mus.seqFrom / fps);
      let ss = mus.loop ? trimBeforeSec + (elapsed % loopSpan) : trimBeforeSec + elapsed;
      if (mus.loop && trimAfterSec - ss < 2.0) ss = trimBeforeSec;
      const segLen = Math.min(len, Math.max(0.5, trimAfterSec - ss));
      if (ss >= trimAfterSec && !mus.loop) {
        warnings.push(`Music track ended before ${s.toFixed(0)}s without loop`);
        continue;
      }

      const musRaw = measureAudio(mus.filePath, { ss: ss.toFixed(2), dur: segLen.toFixed(2), withMid: true });

      const dLufs = musRaw.lufs + musGainDb - voStereoLufs;
      const dMid = musRaw.meanDb + musGainDb - voMidDb;

      windows.push({
        range: `${s.toFixed(0)}-${(s + len).toFixed(0)}s`,
        frames: `${f0}..${f1}`,
        rmsGain: Number(rmsGain.toFixed(3)),
        dLufs: Number(dLufs.toFixed(1)),
        dMid: Number(dMid.toFixed(1)),
      });
    }

    report.stems = {
      voFile: vo.srcRel,
      voChannels: voInfo.channels,
      voStereoLufs: Number(voStereoLufs.toFixed(2)),
      musicFile: mus.srcRel,
      trimBeforeSec: Number(trimBeforeSec.toFixed(2)),
      loop: mus.loop,
      windows,
    };

    console.log(
      `  Stem Balance  : VO=${voStereoLufs.toFixed(1)} LUFS (${voInfo.channels}ch -> stereo) vs ${path.basename(mus.srcRel)} (trimBefore=${trimBeforeSec.toFixed(2)}s${mus.loop ? ", loop" : ""})`
    );
    for (const w of windows) {
      const okLufs = w.dLufs >= STEM_DLUFS_MIN && w.dLufs <= STEM_DLUFS_MAX;
      const okMid = w.dMid >= STEM_DMID_MIN && w.dMid <= STEM_DMID_MAX;
      const tag = okLufs && okMid ? "OK  " : "FAIL";
      console.log(
        `    [${tag}] ${w.range.padStart(8)} (f=${w.frames.padEnd(9)} g=${w.rmsGain.toFixed(2)}): dLUFS=${w.dLufs.toFixed(1).padStart(5)} dB | dMid=${w.dMid.toFixed(1).padStart(5)} dB`
      );
      if (w.dLufs < STEM_DLUFS_MIN) {
        const boostDb = (-8.5 - w.dLufs).toFixed(1);
        failures.push(
          `${w.range} (frames ${w.frames}): music too quiet (${w.dLufs} dB vs stereo VO; floor ${STEM_DLUFS_MIN} dB) — raise volume by ~+${boostDb} dB`
        );
      } else if (w.dLufs > STEM_DLUFS_MAX) {
        failures.push(
          `${w.range} (frames ${w.frames}): music too loud (${w.dLufs} dB vs stereo VO; ceiling ${STEM_DLUFS_MAX} dB)`
        );
      }
      if (w.dMid < STEM_DMID_MIN) {
        failures.push(
          `${w.range} (frames ${w.frames}): music 500-2500 Hz midrange buried (${w.dMid} dB vs VO; floor ${STEM_DMID_MIN} dB)`
        );
      } else if (w.dMid > STEM_DMID_MAX) {
        failures.push(
          `${w.range} (frames ${w.frames}): music 500-2500 Hz midrange clashes with VO (${w.dMid} dB vs VO; ceiling ${STEM_DMID_MAX} dB)`
        );
      }
    }
  } else if (parsed && !mus) {
    warnings.push("No separate music <Audio> stem found in index.tsx; relied on rendered MP4 checks.");
  }
}

// Write JSON report
const outJsonPath = jsonOutArg
  ? path.resolve(jsonOutArg)
  : path.resolve("out/audit", `${compId || "audio"}-audio.json`);
fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
fs.writeFileSync(
  outJsonPath,
  JSON.stringify({ ...report, failures, warnings, passed: failures.length === 0 }, null, 2)
);

for (const w of warnings) console.log(`  WARN: ${w}`);
if (failures.length > 0) {
  console.error(`\n❌ Audio Audit FAILED (${failures.length} issue(s)):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(2);
}

console.log(`\n✅ Audio Audit PASSED (${path.relative(process.cwd(), outJsonPath)})`);
