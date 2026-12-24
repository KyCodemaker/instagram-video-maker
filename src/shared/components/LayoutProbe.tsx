import React, { useLayoutEffect } from "react";
import { continueRender, delayRender, getInputProps, useCurrentFrame } from "remotion";

// The layout probe behind scripts/audit-frames.mjs. When a render is started with inputProps { layoutAudit: true },
// every frame measures the real on-screen geometry of all SVG <text> (after transforms, camera zoom and clip paths)
// and logs the problems it finds: text outside the 10% safe zone or cut off by the frame edge, text overlapping other
// text, text hidden under an opaque shape drawn on top of it, text spilling out of its own pill or card, and text
// too small to read on a phone. Mark deliberate exceptions with data-audit-ignore on the element or a parent group.

const W = 1080;
const H = 1920;
const SAFE = { x0: 108, x1: 972, y0: 192, y1: 1728 };
const MIN_TEXT_PX = 34;

type Box = { x0: number; y0: number; x1: number; y1: number };
export type LayoutIssue = { type: string; text: string; box: Box; detail?: string };

const area = (b: Box) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
const inter = (a: Box, b: Box): Box => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
const fromRect = (r: DOMRect): Box => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
const round = (b: Box): Box => ({ x0: Math.round(b.x0), y0: Math.round(b.y0), x1: Math.round(b.x1), y1: Math.round(b.y1) });

const effectiveOpacity = (el: Element | null) => {
  let o = 1;
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const v = parseFloat(getComputedStyle(n).opacity);
    if (!Number.isNaN(v)) o *= v;
  }
  return o;
};

/** The screen box of the clip paths on the way up from el (userSpaceOnUse clips, mapped through the referencing CTM). */
const clipBox = (el: Element): Box | null => {
  let box: Box | null = null;
  for (let n: Element | null = el; n && n.tagName.toLowerCase() !== "svg"; n = n.parentElement) {
    const ref = n.getAttribute("clip-path");
    const id = ref?.match(/url\(#([^)]+)\)/)?.[1];
    if (!id) continue;
    const shape = document.getElementById(id)?.firstElementChild as SVGGraphicsElement | null;
    const ctm = (n as SVGGraphicsElement).getScreenCTM?.();
    if (!shape?.getBBox || !ctm) continue;
    const bb = shape.getBBox();
    const pts = [
      [bb.x, bb.y],
      [bb.x + bb.width, bb.y],
      [bb.x, bb.y + bb.height],
      [bb.x + bb.width, bb.y + bb.height],
    ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(ctm));
    const b = { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) };
    box = box ? inter(box, b) : b;
  }
  return box;
};

const isRotated = (el: SVGGraphicsElement) => {
  const m = el.getScreenCTM();
  return !!m && (Math.abs(m.b) > 0.02 || Math.abs(m.c) > 0.02);
};

/** Would this element hide text drawn under it? Soft glows, blends, blurs and see-through shapes don't count. */
const isOccluder = (n: Element) => {
  if (n.closest("[data-audit-ignore]")) return false;
  const tag = n.tagName.toLowerCase();
  if (n instanceof SVGElement) {
    if (["svg", "g", "defs", "clippath", "mask", "text", "tspan", "foreignobject"].includes(tag)) return false;
    if (effectiveOpacity(n) < 0.45) return false;
    for (let p: Element | null = n; p && p.tagName.toLowerCase() !== "svg"; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.mixBlendMode !== "normal") return false;
      const f = p.getAttribute("filter") || cs.filter;
      if (f && f !== "none" && /blur/i.test(f)) return false;
    }
    const cs = getComputedStyle(n);
    const fillOp = parseFloat(cs.fillOpacity || "1");
    if (cs.fill === "none" || fillOp < 0.45) return false;
    return true;
  }
  // HTML: only boxes that paint a background or carry their own text (caption pills) hide what's under them
  const cs = getComputedStyle(n);
  const bg = cs.backgroundColor.match(/rgba?\(([^)]+)\)/)?.[1].split(",").map(Number);
  const bgAlpha = bg ? (bg.length > 3 ? bg[3] : 1) : 0;
  const ownText = [...n.childNodes].some((c) => c.nodeType === 3 && (c.textContent || "").trim());
  return effectiveOpacity(n) >= 0.45 && (bgAlpha >= 0.45 || ownText);
};

export const measureLayout = (): LayoutIssue[] => {
  const issues: LayoutIssue[] = [];
  const items: { el: SVGTextElement; text: string; box: Box; fontPx: number }[] = [];
  for (const el of Array.from(document.querySelectorAll("svg text")) as SVGTextElement[]) {
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text || el.closest("[data-audit-ignore]")) continue;
    if (effectiveOpacity(el) < 0.3) continue;
    const cs = getComputedStyle(el);
    if (cs.fill === "none" && cs.stroke === "none") continue;
    let box = fromRect(el.getBoundingClientRect());
    const clip = clipBox(el);
    if (clip) box = inter(box, clip);
    if (area(box) < 4) continue;
    if (box.x1 < 0 || box.x0 > W || box.y1 < 0 || box.y0 > H) continue;
    const m = el.getScreenCTM();
    const scale = m ? Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) : 1;
    items.push({ el, text, box, fontPx: parseFloat(cs.fontSize) * scale });
  }
  for (const it of items) {
    const b = it.box;
    if (b.x0 < -1 || b.x1 > W + 1 || b.y0 < -1 || b.y1 > H + 1) issues.push({ type: "cut-off-by-frame", text: it.text, box: round(b) });
    else if (b.x0 < SAFE.x0 - 3 || b.x1 > SAFE.x1 + 3 || b.y0 < SAFE.y0 - 3 || b.y1 > SAFE.y1 + 3) issues.push({ type: "outside-safe-zone", text: it.text, box: round(b) });
    if (it.fontPx < MIN_TEXT_PX) issues.push({ type: "text-too-small", text: it.text, box: round(b), detail: `${Math.round(it.fontPx)}px` });
    // hidden under something drawn later
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    const pts = [
      [0.5, 0.5],
      [0.25, 0.35],
      [0.75, 0.35],
      [0.25, 0.65],
      [0.75, 0.65],
    ].map(([u, v]) => [b.x0 + u * w, b.y0 + v * h]);
    let hidden = 0;
    let by = "";
    for (const [x, y] of pts) {
      for (const n of document.elementsFromPoint(x, y)) {
        if (n === it.el || it.el.contains(n)) break;
        if (isOccluder(n)) {
          hidden++;
          by = by || `${n.tagName.toLowerCase()}${n.id ? "#" + n.id : ""}${n.textContent?.trim() ? ` "${n.textContent.trim().slice(0, 30)}"` : ""}`;
          break;
        }
      }
    }
    if (hidden >= 2) issues.push({ type: "hidden-under-shape", text: it.text, box: round(b), detail: by });
    // spilling out of its own pill or card: the largest rect drawn before it in the same group
    const g = it.el.parentElement;
    if (g && !isRotated(it.el)) {
      const rects = Array.from(g.children).filter((c) => c.tagName.toLowerCase() === "rect" && c.compareDocumentPosition(it.el) & Node.DOCUMENT_POSITION_FOLLOWING) as SVGRectElement[];
      const host = rects.map((r) => fromRect(r.getBoundingClientRect())).sort((p, q) => area(q) - area(p))[0];
      const cx = (b.x0 + b.x1) / 2;
      const cy = (b.y0 + b.y1) / 2;
      if (host && cx > host.x0 && cx < host.x1 && cy > host.y0 && cy < host.y1) {
        const pad = 6;
        if (b.x0 < host.x0 + pad || b.x1 > host.x1 - pad || b.y0 < host.y0 + 2 || b.y1 > host.y1 - 2) {
          issues.push({ type: "spills-out-of-box", text: it.text, box: round(b), detail: `box ${JSON.stringify(round(host))}` });
        }
      }
    }
  }
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const c = items[j];
      if (a.el.contains(c.el) || c.el.contains(a.el)) continue;
      const ov = area(inter(a.box, c.box));
      if (ov > 0.12 * Math.min(area(a.box), area(c.box))) {
        issues.push({ type: "text-overlaps-text", text: `${a.text} <> ${c.text}`, box: round(inter(a.box, c.box)) });
      }
    }
  }
  return issues;
};

const Probe: React.FC = () => {
  const frame = useCurrentFrame();
  useLayoutEffect(() => {
    const handle = delayRender(`layout probe frame ${frame}`);
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        continueRender(handle);
      }
    };
    document.fonts.ready.then(() =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          try {
            console.log(`__LAYOUT__${JSON.stringify({ frame, issues: measureLayout() })}`);
          } finally {
            finish();
          }
        }),
      ),
    );
    return finish;
  }, [frame]);
  return null;
};

const cache = new WeakMap<React.ComponentType<object>, React.FC<object>>();

/** Register compositions through this so scripts/audit-frames.mjs can measure them (a no-op in normal renders). */
export const withLayoutProbe = <P extends object>(Comp: React.ComponentType<P>): React.FC<P> => {
  const hit = cache.get(Comp as React.ComponentType<object>);
  if (hit) return hit as React.FC<P>;
  const Wrapped: React.FC<P> = (props) => (
    <>
      <Comp {...props} />
      {(getInputProps() as { layoutAudit?: boolean }).layoutAudit ? <Probe /> : null}
    </>
  );
  Wrapped.displayName = `withLayoutProbe(${Comp.displayName || Comp.name})`;
  cache.set(Comp as React.ComponentType<object>, Wrapped as React.FC<object>);
  return Wrapped;
};
