import React, { useEffect, useRef, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender } from "remotion";
import { loadFont as typewriter } from "@remotion/google-fonts/SpecialElite";
import { loadFont as mono } from "@remotion/google-fonts/IBMPlexMono";
import { loadFont as serif } from "@remotion/google-fonts/CormorantGaramond";
import { loadFont as gothic } from "@remotion/google-fonts/Oswald";
import { loadFont as oldPrint } from "@remotion/google-fonts/IMFellEnglish";
import { HEIGHT, SAFE_ZONE_H, SAFE_ZONE_V, WIDTH } from "../../constants";
import { bench, pawtaker, pawtakerClose } from "./pawtaker";
import { OFFICE_LOOKS, type Look, type LookId } from "./looks";
import { renderLook } from "./render";

const LOOKS: Record<LookId, () => Look> = { ...OFFICE_LOOKS, pawtaker, "pawtaker-close": pawtakerClose, bench };
/** captionTop: the profile grid crops covers to 3:4, hiding y < 240, so covers need a lower caption. */
export type StyleStillProps = { look: LookId; samples: number; scale: number; captionTop?: number };

const fell = oldPrint("normal", { weights: ["400"], subsets: ["latin"] }).fontFamily;
const FONTS: Record<LookId, string> = {
  pawtaker: fell,
  "pawtaker-close": fell,
  bench: fell,
  lamplight: typewriter("normal", { weights: ["400"], subsets: ["latin"] }).fontFamily,
  institution: mono("normal", { weights: ["500"], subsets: ["latin"] }).fontFamily,
  candlelit: serif("italic", { weights: ["600"], subsets: ["latin"] }).fontFamily,
  inkblot: gothic("normal", { weights: ["600"], subsets: ["latin"] }).fontFamily,
};
/** Caption treatments: no boxes. The spoken word is marked by light, a rule, or ink. */
const CAPTIONS: Record<LookId, { words: string[]; on: number; style: React.CSSProperties; active: React.CSSProperties }> = {
  lamplight: { words: ["Why", "is", "it", "my", "name?"], on: 4, style: { fontSize: 60, color: "rgba(240,226,200,.72)" }, active: { color: "#ffd9a0", textShadow: "0 0 26px rgba(255,160,70,.75)" } },
  institution: { words: ["Read", "the", "small", "print."], on: 2, style: { fontSize: 54, color: "rgba(226,240,234,.7)", letterSpacing: "-0.02em" }, active: { color: "#fff", borderBottom: "5px solid #d2452f" } },
  candlelit: { words: ["Make", "a", "wish,", "darling."], on: 3, style: { fontSize: 80, color: "rgba(246,224,200,.78)" }, active: { color: "#ffc27d", textShadow: "0 0 30px rgba(255,120,50,.7)" } },
  pawtaker: { words: ["The", "island", "was", "watching."], on: 3, style: { fontSize: 78, color: "#1b2826", textShadow: "0 0 26px rgba(214,228,226,.75)" }, active: { color: "#8e1812", textShadow: "0 0 26px rgba(214,228,226,.75)" } },
  "pawtaker-close": { words: ["He", "wants", "yours."], on: 2, style: { fontSize: 78, color: "#1b2826", textShadow: "0 0 26px rgba(214,228,226,.75)" }, active: { color: "#8e1812", textShadow: "0 0 26px rgba(214,228,226,.75)" } },
  bench: { words: [], on: 0, style: {}, active: {} },
  inkblot: { words: ["DON'T", "SIGN", "ANYTHING"], on: 1, style: { fontSize: 76, color: "#f4f4f4", letterSpacing: "0.03em" }, active: { color: "#e3121d" } },
};

export const StyleStill: React.FC<StyleStillProps> = ({ look, samples, scale, captionTop = SAFE_ZONE_V + 16 }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [handle] = useState(() => delayRender(`Rendering ${look}`, { timeoutInMilliseconds: 900000 }));
  useEffect(() => {
    renderLook(canvas.current!, LOOKS[look](), samples, Math.round(WIDTH * scale), Math.round(HEIGHT * scale))
      .then(() => continueRender(handle)).catch((e) => cancelRender(e));
  }, [handle, look, samples, scale]);
  const c = CAPTIONS[look];
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <canvas ref={canvas} style={{ width: WIDTH, height: HEIGHT }} />
      <div style={{ position: "absolute", top: captionTop, left: SAFE_ZONE_H, right: SAFE_ZONE_H, display: "flex", justifyContent: "center", gap: "0.3em", fontFamily: FONTS[look], lineHeight: 1.15, whiteSpace: "nowrap", textShadow: "0 2px 14px rgba(0,0,0,.85)", ...c.style }}>
        {c.words.map((w, i) => <span key={i} style={i === c.on ? c.active : undefined}>{w}</span>)}
      </div>
    </AbsoluteFill>
  );
};
