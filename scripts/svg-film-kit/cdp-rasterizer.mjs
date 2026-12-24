/**
 * Parallel Persistent Headless Chrome CDP Rasterizer for 12 fps Hand-Drawn SVG Films.
 *
 * SVG filters like feDiffuseLighting (#paperGrain) and mix-blend-mode: multiply render
 * inconsistently in lightweight SVG rasterizers (librsvg/resvg/Sharp). This module drives
 * up to 8 persistent headless Chrome workers over raw WebSocket CDP for exact browser parity.
 *
 * Usage from a film's `scripts/<slug>-svg/render-all.mjs`:
 *   import { parseRenderCliArgs, rasterizeSvgFrames } from '../svg-film-kit/cdp-rasterizer.mjs';
 *   const opts = parseRenderCliArgs({ totalFrames: 900, testFrames30: [15, 60, ...] });
 *   await rasterizeSvgFrames({
 *     outRoot: path.resolve('out/rotoscope-svg/<slug>/master'),
 *     frameIndices: opts.frameIndices,
 *     onlyMissing: opts.onlyMissing,
 *     buildFrameSvg,
 *   });
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { W, H, CHROME_BIN } from '../code-art-style-samples/utils.mjs';

export function parseRenderCliArgs({ totalFrames, testFrames30 = [] } = {}) {
  const args = process.argv.slice(2);
  const isTest = args.includes('--test');
  const onlyMissing = args.includes('--resume');
  const fromIdx = args.includes('--from') ? Number(args[args.indexOf('--from') + 1]) : null;
  const toIdx = args.includes('--to') ? Number(args[args.indexOf('--to') + 1]) : null;
  const explicitFrames = args.includes('--frames')
    ? args[args.indexOf('--frames') + 1]
        .split(',')
        .map((s) => Number(s.trim()))
        .filter(Number.isFinite)
    : null;

  const frameIndices = explicitFrames
    ? explicitFrames
    : fromIdx !== null && toIdx !== null
      ? Array.from({ length: toIdx - fromIdx + 1 }, (_, i) => fromIdx + i)
      : isTest && testFrames30.length > 0
        ? testFrames30.map((f30) => Math.round(f30 / 2.5))
        : Array.from({ length: totalFrames }, (_, i) => i);

  return { isTest, onlyMissing, frameIndices };
}

async function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  let msgId = 1;
  const pending = new Map();
  const eventWaiters = new Map();
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message));
      else resolve(m.result);
    } else if (m.method && eventWaiters.has(m.method)) {
      const list = eventWaiters.get(m.method);
      eventWaiters.delete(m.method);
      for (const fn of list) fn(m.params);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = msgId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const waitEvent = (method, timeoutMs = 15000) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), timeoutMs);
      const list = eventWaiters.get(method) || [];
      list.push((params) => {
        clearTimeout(timer);
        resolve(params);
      });
      eventWaiters.set(method, list);
    });
  return { ws, send, waitEvent };
}

export async function rasterizeSvgFrames({
  outRoot,
  frameIndices,
  buildFrameSvg,
  onlyMissing = false,
  maxWorkers = 8,
  basePort = 9231,
  width = W,
  height = H,
  chromeBin = CHROME_BIN,
}) {
  const svgDir = path.join(outRoot, 'svg');
  const pngDir = path.join(outRoot, 'png');
  fs.mkdirSync(svgDir, { recursive: true });
  fs.mkdirSync(pngDir, { recursive: true });

  console.log(`Generating ${frameIndices.length} standalone hand-drawn SVGs (@ 12 fps)...`);
  const t0 = Date.now();
  for (const idx of frameIndices) {
    const svg = buildFrameSvg(idx);
    const name = `frame_${String(idx).padStart(4, '0')}.svg`;
    fs.writeFileSync(path.join(svgDir, name), svg, 'utf8');
  }
  console.log(`Wrote ${frameIndices.length} SVGs in ${((Date.now() - t0) / 1000).toFixed(2)}s`);

  const toRender = onlyMissing
    ? frameIndices.filter((idx) => !fs.existsSync(path.join(pngDir, `frame_${String(idx).padStart(4, '0')}.png`)))
    : frameIndices;

  if (toRender.length === 0) {
    console.log('All target PNGs already exist!');
    return { svgDir, pngDir, rendered: 0 };
  }

  const numBrowsers = Math.min(maxWorkers, toRender.length);
  console.log(`Launching ${numBrowsers} parallel persistent headless Chrome processes for ${toRender.length} PNGs...`);
  const t1 = Date.now();
  let nextIdx = 0;
  let done = 0;

  async function browserWorker(workerId) {
    const port = basePort + workerId;
    const chrome = spawn(
      chromeBin,
      [
        '--headless',
        '--disable-gpu',
        '--no-sandbox',
        '--hide-scrollbars',
        `--remote-debugging-port=${port}`,
        '--force-device-scale-factor=1',
        `--window-size=${width},${height}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    let tab = null;
    try {
      let pageWsUrl = null;
      for (let attempt = 0; attempt < 50; attempt++) {
        try {
          const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
          const tgt = list.find((t) => t.type === 'page');
          if (tgt?.webSocketDebuggerUrl) {
            pageWsUrl = tgt.webSocketDebuggerUrl;
            break;
          }
        } catch {
          // still booting
        }
        await new Promise((r) => setTimeout(r, 120));
      }
      if (!pageWsUrl) {
        throw new Error(`Worker ${workerId}: failed to connect to Chrome on port ${port}`);
      }

      tab = await connectCdp(pageWsUrl);
      await tab.send('Page.enable');
      await tab.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });

      while (nextIdx < toRender.length) {
        const idx = toRender[nextIdx++];
        const name = `frame_${String(idx).padStart(4, '0')}`;
        const svgPath = path.join(svgDir, `${name}.svg`);
        const pngPath = path.join(pngDir, `${name}.png`);
        const loaded = tab.waitEvent('Page.loadEventFired');
        await tab.send('Page.navigate', { url: `file://${svgPath}` });
        await loaded;
        const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(pngPath, Buffer.from(data, 'base64'));
        done++;
        if (done % 48 === 0 || done === toRender.length) {
          const elapsed = (Date.now() - t1) / 1000;
          console.log(`Rasterized [${done}/${toRender.length}] (${elapsed.toFixed(1)}s, ${(done / elapsed).toFixed(1)} fps)`);
        }
      }
    } finally {
      if (tab) tab.ws.close();
      chrome.kill();
    }
  }

  await Promise.all(Array.from({ length: numBrowsers }, (_, w) => browserWorker(w)));
  console.log(`All ${toRender.length} frames rasterized in ${((Date.now() - t1) / 1000).toFixed(1)}s!`);
  return { svgDir, pngDir, rendered: toRender.length };
}
